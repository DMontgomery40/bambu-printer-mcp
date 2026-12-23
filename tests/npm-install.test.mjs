import {trackedMkdtempSync} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";
import { RELEASE_HELPER } from "../scripts/native-release.mjs";
import { createStubPlugin, withoutBambuSettings } from "./support/native-plugin.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npmCli = process.env.npm_execpath || fs.realpathSync(path.join(path.dirname(process.execPath), process.platform === "win32" ? "node_modules/npm/bin/npm-cli.js" : "npm"));

function npm(args, cwd) {
  return execFileSync(process.execPath, [npmCli, ...args], {
    cwd, encoding: "utf8", timeout: 120_000, maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, npm_config_ignore_scripts: "false" },
  });
}

function assertPatchedParser(packageRoot) {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { createRequire } from "node:module";
    import { pathToFileURL } from "node:url";
    const require = createRequire(process.argv[1] + "/package.json");
    try {
      assert.ok(require("semver").satisfies(require("mqtt/package.json").version, ">=5.17.0 <6"), "the server's own MQTT minimum must survive parent deduplication");
      const { BambuClient, PrinterModel, GCodeFileCommand, PushAllCommand, GetVersionCommand } = await import(pathToFileURL(require.resolve("bambu-node")));
      for (const [prefix, model] of [["31B", "H2C"], ["32X", "H3C"], ["094", "H2D"], ["093", "H2S"], ["239", "H2DPRO"], ["22E", "P2S"], ["039", "A1"], ["030", "A1M"]]) {
        assert.equal(PrinterModel[model], model);
        const printer = new BambuClient({ host: "127.0.0.1", serialNumber: prefix + "TEST", accessToken: "test" });
        await printer.onMessage(JSON.stringify({ info: { command: "get_version", module: [{ name: "ota", sn: prefix + "TEST" }] } }), "test/report");
        assert.equal(printer.data.model, model);
        for (const state of ["PAUSE", "FINISH", "IDLE"]) {
          await printer.onMessage(JSON.stringify({ print: { command: "push_status", gcode_state: state } }), "test/report");
          assert.equal(printer.status, state);
        }
      }
      for (const command of [new PushAllCommand(), new GetVersionCommand(), new GCodeFileCommand({ fileName: "test.gcode" })]) {
        let published;
        await command.invoke({ publish: async (payload) => { published = JSON.parse(JSON.stringify(payload)); } });
        assert.match(Object.values(published)[0].sequence_id, /^[0-9]+$/, "installed commands must send string sequence IDs, including fresh safety requests");
      }
      console.log("Installed parser and command patches verified without printer connections");
    } catch (error) { console.error(error.message); process.exitCode = 1; }
  `, packageRoot], { encoding: "utf8", timeout: 20_000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
}

/** counterpart_self_check's result from an installed package, without starting the server. */
function installedSelfCheck(packageRoot) {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    const fs = await import("node:fs");
    const { pathToFileURL } = await import("node:url");
    const { selfCheck } = await import(pathToFileURL(process.argv[1] + "/dist/counterpart/self-check.js"));
    const { name, version } = JSON.parse(fs.readFileSync(process.argv[1] + "/package.json", "utf8"));
    console.log(JSON.stringify(await selfCheck({ name, version })));
  `, packageRoot], { encoding: "utf8", timeout: 20_000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
}

const onMac = process.platform === "darwin";
const helperIn = (packageRoot) => path.join(packageRoot, RELEASE_HELPER);

/**
 * The tarball the publish workflow makes: this checkout plus the helper macOS CI built. Where that helper has not been
 * staged, a Mac builds one into a copy of the package, so a test never writes to the checkout's release path.
 */
function packRelease(fixture) {
  const pack = (cwd, directory) => {
    fs.mkdirSync(directory);
    const [packed] = JSON.parse(npm(["pack", "--ignore-scripts", "--json", "--pack-destination", directory], cwd));
    return { files: packed.files, tarball: path.join(directory, packed.filename) };
  };
  const checkout = pack(ROOT, path.join(fixture, "checkout-pack"));
  if (!onMac || fs.existsSync(helperIn(ROOT))) return checkout;
  const tree = path.join(fixture, "release-tree");
  fs.mkdirSync(tree);
  execFileSync("tar", ["-xzf", checkout.tarball, "-C", tree, "--strip-components", "1"]);
  fs.copyFileSync(path.join(ROOT, ".gitignore"), path.join(tree, ".gitignore"));
  execFileSync("/bin/sh", [path.join(tree, "scripts/build-bambu-native.sh"), "--universal", "--output", helperIn(tree)], { cwd: fixture, timeout: 120_000, stdio: "pipe" });
  // An ordinary local build sits where build:native puts it, and must stay out of the package.
  fs.writeFileSync(path.join(tree, "native/bambu-native-print"), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
  return pack(tree, path.join(fixture, "release-pack"));
}

let stub;
/** Print to an H3C without a USB drive from a fresh process started outside the package. */
function installedH3cPrint(packageRoot, cwd) {
  stub.clear();
  const result = spawnSync(process.execPath, [path.join(ROOT, "tests/support/installed-h3c-print.mjs"), packageRoot],
    { cwd, encoding: "utf8", timeout: 60_000, env: { ...withoutBambuSettings(), HOME: cwd, ...stub.env } });
  assert.equal(result.status, 0, result.stderr);
  return { ...JSON.parse(result.stdout.trim().split("\n").at(-1)), calls: stub.calls() };
}

/** On a Mac the installed package prints to H3C internal storage as it is: nothing is built or configured first. */
function assertPackagedHelper(packageRoot, cwd, mode = 0o755) {
  const helper = helperIn(packageRoot);
  if (!onMac && !fs.existsSync(helperIn(ROOT))) return assert.equal(fs.existsSync(helper), false);
  assert.equal(fs.statSync(helper).mode & 0o777, mode, "npm keeps the helper executable");
  if (!onMac) return;
  execFileSync("codesign", ["--verify", "--strict", "--all-architectures", helper], { stdio: "pipe" });
  assert.equal(fs.existsSync(path.join(packageRoot, "native/bambu-native-print")), false);
  const printed = installedH3cPrint(packageRoot, cwd);
  assert.equal(printed.status, "success", printed.error);
  assert.equal(printed.storage, "internal");
  assert.deepEqual(printed.direct, [], "no FTPS or MQTT send");
  assert.ok(printed.updates.includes("native_print result=0"));
  assert.equal(printed.calls.filter(call => call.startsWith("print ")).length, 1);
  assert.match(printed.calls.find(call => call.startsWith("print ")), /^print internal=1 mapping=\[36,28\]/);
}

function assertNativePackage(packageRoot, cwd) {
  assert.ok(fs.existsSync(path.join(packageRoot, "native/bambu-native-print.cpp")));
  assert.ok(fs.existsSync(path.join(packageRoot, "native/bambu-native-mac.cpp")));
  assert.ok(fs.existsSync(path.join(packageRoot, "scripts/build-bambu-native.sh")));
  assert.ok(fs.existsSync(path.join(packageRoot, "scripts/setup-bambu-native.mjs")));
  assert.equal(fs.existsSync(path.join(packageRoot, "native/bambu-native-print")), false, "a developer's binary must not ship");
  if (process.platform !== "darwin" && process.platform !== "linux") return;
  execFileSync("/bin/sh", [path.join(packageRoot, "scripts/build-bambu-native.sh")], { cwd, timeout: 60000, stdio: "pipe" });
  // Linux routes only through the setup-managed install; the compile above is the package check.
  if (process.platform !== "darwin") return;
  // Resolve from the installed module while launched outside the package; no printer connections.
  execFileSync(process.execPath, ["--input-type=module", "-e", `
    const { pathToFileURL } = await import('node:url');
    const { assertBambuNativeAvailable } = await import(pathToFileURL(process.argv[1] + '/dist/bambu-native.js'));
    assertBambuNativeAvailable();
  `, packageRoot], { cwd, timeout: 20000, stdio: "pipe", env: { ...withoutBambuSettings(), ...stub.env } });
}

function assertIdempotent(packageRoot, cwd) {
  const require = createRequire(path.join(packageRoot, "package.json"));
  const dependency = path.dirname(require.resolve("bambu-node/package.json"));
  const targets = ["dist/index.js", "dist/index.d.ts"].map((name) => path.join(dependency, name));
  const before = targets.map((name) => fs.readFileSync(name));
  execFileSync(process.execPath, [path.join(packageRoot, "scripts/install-patches.mjs")], { cwd, stdio: "pipe" });
  targets.forEach((name, index) => assert.deepEqual(fs.readFileSync(name), before[index], "re-running postinstall must not change an already patched dependency"));
  assertPatchedParser(packageRoot);
  assertNativePackage(packageRoot, cwd);
  return { dependency, targets };
}

test("published tarball patches the resolved dependency and prints natively from local, global, npm-exec and staged installs", { timeout: 420_000 }, async (t) => {
  const fixture = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-npm-install-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const { files, tarball } = packRelease(fixture);
  if (onMac) stub = createStubPlugin(fs.mkdtempSync(path.join(fixture, "stub-")));
  for (const file of files) {
    assert.doesNotMatch(file.path, /studio-control|launch-bambu|call-bambu|cgevent|LOCAL-X2D|local-x2d/, "machine-local adapters must not ship");
  }
  const local = path.join(fixture, "local");
  const global = path.join(fixture, "global");
  const execCwd = path.join(fixture, "exec-cwd");
  fs.mkdirSync(execCwd);
  fs.writeFileSync(path.join(execCwd, "user-config.json"), "DO_NOT_CHANGE");

  await t.test("local dependency install with older parent dependencies and a hoisted bambu-node", () => {
    npm(["install", "--prefix", local, "--no-audit", "--no-fund", "--save-exact", "mqtt@5.16.0", "proxy-addr@2.0.7"], fixture);
    npm(["install", "--prefix", local, "--no-audit", "--no-fund", tarball], fixture);
    const parentRequire = createRequire(path.join(local, "package.json"));
    assert.equal(parentRequire("mqtt/package.json").version, "5.16.0", "the consumer's explicit dependency remains unchanged");
    assert.equal(parentRequire("proxy-addr/package.json").version, "2.0.7", "transitive upgrades remain the consumer's choice");
    const packageRoot = path.join(local, "node_modules/bambu-printer-mcp");
    const require = createRequire(path.join(packageRoot, "package.json"));
    assert.equal(fs.realpathSync(require.resolve("bambu-node/package.json")), fs.realpathSync(path.join(local, "node_modules/bambu-node/package.json")));
    assertPatchedParser(packageRoot);
    assertPackagedHelper(packageRoot, execCwd);
    const { targets } = assertIdempotent(packageRoot, execCwd);
    // What the app reads before and after an update (Counterpart #644): the npm metadata and the installed self-check.
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8")).counterpart,
      JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).counterpart);
    const installed = installedSelfCheck(packageRoot);
    assert.equal(installed.ok, true, JSON.stringify(installed.checks.filter(check => !check.ok)));
    assert.deepEqual(installed.checks.find(check => check.name === "bambu-node"), { name: "bambu-node", ok: true, version: "3.22.21" });
    assert.equal(installed.checks.find(check => check.name === "bambu-node patch").ok, true);
    const declarations = fs.readFileSync(targets[1]);
    fs.writeFileSync(targets[0], "incompatible dependency contents\n");
    const broken = installedSelfCheck(packageRoot);
    assert.equal(broken.ok, false, "a broken bambu-node fails the self-check");
    assert.deepEqual(broken.checks.filter(check => !check.ok).map(check => check.name), ["bambu-node", "bambu-node patch"]);
    const failed = spawnSync(process.execPath, [path.join(packageRoot, "scripts/install-patches.mjs")], { cwd: execCwd, encoding: "utf8" });
    assert.notEqual(failed.status, 0, "incompatible patches must fail installation");
    assert.match(failed.stderr, /Unable to apply.*bambu-node/i);
    assert.deepEqual(fs.readFileSync(targets[1]), declarations, "failed preflight must not partially patch other files");
  });

  await t.test("global install with dependencies nested under the package", () => {
    npm(["install", "--global", "--prefix", global, "--no-audit", "--no-fund", tarball], fixture);
    const globalModules = npm(["root", "--global", "--prefix", global], fixture).trim();
    const packageRoot = path.join(globalModules, "bambu-printer-mcp");
    assertPatchedParser(packageRoot);
    assertPackagedHelper(packageRoot, execCwd);
    assertIdempotent(packageRoot, execCwd);
  });

  await t.test("npm exec installs and patches its cached package", () => {
    const cache = path.join(fixture, "npm-cache");
    const output = npm(["exec", "--yes", "--cache", cache, `--package=${tarball}`, "--", "node", "-e", 'console.log("NPM_EXEC_PATH=" + process.env.PATH)'], execCwd);
    const execPath = output.split(/\r?\n/).find((line) => line.startsWith("NPM_EXEC_PATH="))?.slice("NPM_EXEC_PATH=".length);
    assert.ok(execPath, output);
    const bin = execPath.split(path.delimiter).find((entry) => entry.startsWith(cache) && path.basename(entry) === ".bin");
    assert.ok(bin, "npm exec must use the isolated cache installation");
    const packageRoot = path.join(path.dirname(bin), "bambu-printer-mcp");
    assertPatchedParser(packageRoot);
    assertPackagedHelper(packageRoot, execCwd);
    assertIdempotent(packageRoot, execCwd);
  });

  await t.test("Counterpart's staged update replaces a copy that has no helper", { skip: process.platform === "win32" && "POSIX install" }, () => {
    // Its own npm arguments and moves (scan-to-make services/companion/src/printing/mcp-updates.ts), with its private umask.
    const prefix = path.join(fixture, "counterpart printers/bambu"), staging = path.join(prefix, ".counterpart-update-1");
    const live = path.join(prefix, "lib/node_modules/bambu-printer-mcp"), staged = path.join(staging, "lib/node_modules/bambu-printer-mcp"), kept = path.join(staging, "previous");
    const install = (to) => execFileSync("/bin/sh", ["-c", 'umask 077; exec "$@"', "sh", process.execPath, npmCli, "install", "--global", "--prefix", to,
      "--allow-scripts=bambu-printer-mcp", "--ignore-scripts=false", "--foreground-scripts", "--loglevel=notice", tarball], { cwd: execCwd, timeout: 120_000, stdio: "pipe" });
    install(prefix);
    fs.rmSync(helperIn(live), { force: true });
    if (onMac) {
      // What 1.1.125 did: refused before anything reached the printer.
      const refused = installedH3cPrint(live, execCwd);
      assert.equal(refused.code, "printer-upload-failed");
      assert.match(refused.error, /native helper is missing from this copy of bambu-printer-mcp/);
      assert.deepEqual([refused.direct, refused.calls], [[], []]);
    }
    install(staging);
    fs.renameSync(live, kept);
    fs.renameSync(staged, live);
    fs.rmSync(staging, { recursive: true });
    assertPackagedHelper(live, execCwd, 0o700);
  });
  assert.equal(fs.readFileSync(path.join(execCwd, "user-config.json"), "utf8"), "DO_NOT_CHANGE");
});
