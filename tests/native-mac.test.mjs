import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bambuNativeMacPaths } from "../dist/bambu-native.js";
import { createStubPlugin, withoutBambuSettings } from "./support/native-plugin.mjs";
import { trackedMkdtempSync } from "./support/temp.mjs";

// The helper is really compiled and run here, against a stand-in plug-in that has no network code.
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BUILD = path.join(ROOT, "scripts/build-bambu-native.sh");
const onMac = { skip: process.platform !== "darwin" && "requires macOS" };
const job = file => ({ BAMBU_NATIVE_HOST: "127.0.0.1", BAMBU_NATIVE_SERIAL: "32XTEST", BAMBU_NATIVE_ACCESS_CODE: "DUMMY",
  BAMBU_NATIVE_FILE: file, BAMBU_NATIVE_CONFIRM: "1", BAMBU_NATIVE_UPLOAD_CONFIRM: "1", BAMBU_NATIVE_COMMAND_CONFIRM: "1",
  BAMBU_NATIVE_COMMAND_JSON: JSON.stringify({ print: { command: "stop", sequence_id: "1" } }) });

let shared;
function fixture() {
  if (shared) return shared;
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-native-mac-"));
  const helper = path.join(directory, "release/bambu-native-print"), file = path.join(directory, "job.3mf");
  execFileSync("/bin/sh", [BUILD, "--universal", "--output", helper], { cwd: directory, timeout: 120_000, stdio: "pipe" });
  fs.writeFileSync(file, "never read by the stand-in plug-in");
  const stub = createStubPlugin(directory, { archs: ["arm64", "x86_64"] });
  const run = (mode, env = {}, command = [helper]) => {
    stub.clear();
    return spawnSync(command[0], [...command.slice(1), mode], { encoding: "utf8", timeout: 30_000, input: "native_dispatch_authorized=1\n",
      env: { ...withoutBambuSettings(), HOME: directory, ...stub.env, ...job(file), ...env } });
  };
  return shared = { directory, helper, file, stub, run };
}

test("macOS uses Studio's own plug-in, settings and certificates, each with its own setting", () => {
  const defaults = bambuNativeMacPaths({ HOME: "/Users/a" }, () => false);
  assert.deepEqual(defaults, {
    plugin: "/Users/a/Library/Application Support/BambuStudio/plugins/libbambu_networking.dylib",
    configDir: "/Users/a/Library/Application Support/BambuStudio",
    certDir: "/Applications/BambuStudio.app/Contents/Resources/cert",
    certFile: "slicer_base64.cer",
  });
  const connect = "/Applications/Bambu Connect.app/Contents/Resources/app.asar.unpacked/plugins/plugins-mac/libbambu_networking.dylib";
  assert.deepEqual(bambuNativeMacPaths({ HOME: "/Users/a" }, file => file === connect), { ...defaults, plugin: connect },
    "an installed Bambu Connect keeps supplying the plug-in, as the helper has always chosen");
  assert.deepEqual(bambuNativeMacPaths({ HOME: "/Users/a", BAMBU_NATIVE_PLUGIN: "/p.dylib", BAMBU_NATIVE_CONFIG_DIR: "/config",
    BAMBU_NATIVE_CERT_DIR: "/cert", BAMBU_NATIVE_CERT_FILE: "own.cer" }, () => true),
  { plugin: "/p.dylib", configDir: "/config", certDir: "/cert", certFile: "own.cer" });
  assert.deepEqual(bambuNativeMacPaths({ HOME: "/Users/a", BAMBU_NATIVE_PLUGIN: "", BAMBU_NATIVE_CONFIG_DIR: "" }, () => false), defaults);
});

test("the release helper is universal, signed, executable and runs on macOS 11", onMac, () => {
  const { helper } = fixture();
  assert.equal(fs.statSync(helper).mode & 0o777, 0o755);
  assert.deepEqual(execFileSync("lipo", ["-archs", helper], { encoding: "utf8" }).trim().split(" ").sort(), ["arm64", "x86_64"]);
  execFileSync("codesign", ["--verify", "--strict", "--all-architectures", helper], { stdio: "pipe" });
  // The hardened runtime would refuse to load Bambu's plug-in, which another team signs.
  const { stderr } = spawnSync("codesign", ["-dv", helper], { encoding: "utf8" });
  assert.match(stderr, /Identifier=bambu-printer-mcp\.native-print/);
  assert.doesNotMatch(stderr, /flags=.*runtime/);
  for (const arch of ["arm64", "x86_64"]) {
    assert.match(execFileSync("otool", ["-arch", arch, "-l", helper], { encoding: "utf8" }), /minos 11\.0/, arch);
  }
  assert.deepEqual(fs.readdirSync(path.dirname(helper)), ["bambu-native-print"], "no partial build is left beside it");
});

test("a universal build is refused where it cannot be made", { skip: process.platform === "win32" && "POSIX script" }, () => {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-native-universal-"));
  const output = path.join(directory, "out/helper");
  const failed = spawnSync("/bin/sh", [BUILD, "--universal", "--output", output], { encoding: "utf8", env: { ...process.env, CXX: "false" } });
  assert.notEqual(failed.status, 0);
  if (process.platform !== "darwin") assert.match(failed.stderr, /--universal requires macOS/);
  assert.equal(fs.existsSync(output), false);
});

for (const version of ["02.08.02.60", "02.08.03.52", "02.08.04.57", "02.09.01.54", "02.09.02.50"]) {
  test(`the helper accepts Studio plug-in ${version}`, onMac, () => {
    const checked = fixture().run("--check-plugin", { STUB_PLUGIN_VERSION: version });
    assert.equal(checked.status, 0, checked.stderr);
    assert.equal(checked.stdout, `plugin_version=${version}\nplugin=ok\n`);
  });
}

// Published headers give 02.08.01 and older a shorter PrintParams; nothing is known about versions after 02.09.02.
for (const version of ["02.08.01.52", "02.07.01.51", "02.09.03.50", "03.08.02.60", "02.08.020", ""]) {
  test(`the helper refuses plug-in version "${version}" before it creates an agent`, onMac, () => {
    const { run, stub } = fixture();
    for (const mode of ["--check-plugin", "--print-authorized", "--upload"]) {
      const refused = run(mode, { STUB_PLUGIN_VERSION: version });
      assert.equal(refused.status, 1, `${mode}: ${refused.stdout}`);
      assert.match(refused.stderr, /^native_error=.*networking plug-in.*02\.08\.02/, mode);
      assert.doesNotMatch(refused.stdout, /native_dispatch_request|plugin=ok/, mode);
      assert.deepEqual(stub.calls(), [], `${mode} reached the plug-in`);
    }
  });
}

test("a version check never holds back a stop, and the existing opt-in still accepts another plug-in", onMac, () => {
  const { run, stub } = fixture();
  const stop = run("--command", { STUB_PLUGIN_VERSION: "02.09.03.50" });
  assert.equal(stop.status, 0, stop.stderr);
  assert.ok(stub.calls().some(call => call.includes('"command":"stop"')));
  const accepted = run("--check-plugin", { STUB_PLUGIN_VERSION: "02.09.03.50", BAMBU_NATIVE_ALLOW_UNPINNED_PLUGIN: "1" });
  assert.equal(accepted.status, 0, accepted.stderr);
});

test("both halves of the release helper hand the plug-in a complete print", onMac, t => {
  const { run, stub, helper } = fixture();
  for (const arch of ["arm64", "x86_64"]) {
    if (spawnSync("arch", [`-${arch}`, "/usr/bin/true"]).status !== 0) { t.diagnostic(`this Mac cannot run ${arch}`); continue; }
    const printed = run("--print-authorized", { BAMBU_NATIVE_AMS_MAPPING: "[36,28]", BAMBU_NATIVE_TRY_EMMC_PRINT: "true" }, ["arch", `-${arch}`, helper]);
    assert.equal(printed.status, 0, printed.stderr);
    assert.match(printed.stdout, /native_print result=0/);
    assert.ok(stub.calls().includes("print internal=1 mapping=[36,28] host=127.0.0.1 last=[]"), stub.calls().join("\n"));
  }
});

/** Run one exported call as macOS in a fresh process; the platform is only mocked away from a Mac. */
function asMac(expression, env) {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    Object.defineProperty(process, "platform", { value: "darwin" });
    const native = await import(${JSON.stringify(pathToFileURL(path.join(ROOT, "dist/bambu-native.js")).href)});
    const target = { host: "127.0.0.1", serial: "20PTEST", token: "DUMMY" };
    try { console.log(JSON.stringify({ value: await (${expression}) ?? null })); }
    catch (error) { console.log(JSON.stringify({ error: error.message })); }
  `], { encoding: "utf8", timeout: 30_000, env: { ...withoutBambuSettings(), ...env } });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim().split("\n").at(-1));
}

test("macOS names the missing piece before a native print, and still sends a stop", { skip: process.platform === "win32" && "POSIX helper" }, () => {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-native-mac-files-"));
  const helper = path.join(directory, "helper"), certDir = path.join(directory, "cert"), configDir = path.join(directory, "config");
  const plugin = path.join(directory, "libbambu_networking.dylib"), notExecutable = path.join(directory, "plain");
  fs.writeFileSync(helper, `#!/bin/sh\necho "native_command result=0"\n`, { mode: 0o755 });
  fs.mkdirSync(certDir); fs.mkdirSync(configDir);
  for (const file of [plugin, notExecutable, path.join(certDir, "printer.cer"), path.join(certDir, "slicer_base64.cer")]) fs.writeFileSync(file, "PLACEHOLDER");
  const env = { HOME: directory, BAMBU_NATIVE_HELPER: helper, BAMBU_NATIVE_PLUGIN: plugin, BAMBU_NATIVE_CERT_DIR: certDir, BAMBU_NATIVE_CONFIG_DIR: configDir };
  const available = overrides => asMac("native.assertBambuNativeAvailable()", { ...env, ...overrides });
  assert.deepEqual(available({}), { value: null });
  const missing = path.join(directory, "missing");
  for (const [name, value, message] of [
    ["BAMBU_NATIVE_PLUGIN", missing, /networking plug-in is not installed at .*missing.*BAMBU_NATIVE_PLUGIN/],
    ["BAMBU_NATIVE_CERT_DIR", missing, /certificate slicer_base64\.cer is missing from .*missing.*BAMBU_NATIVE_CERT_DIR/],
    ["BAMBU_NATIVE_CERT_FILE", "other.cer", /certificate other\.cer is missing/],
    ["BAMBU_NATIVE_CONFIG_DIR", missing, /settings folder .*missing.*BAMBU_NATIVE_CONFIG_DIR/],
    ["BAMBU_NATIVE_HELPER", missing, /BAMBU_NATIVE_HELPER .*missing.* not an executable file/],
    ["BAMBU_NATIVE_HELPER", notExecutable, /BAMBU_NATIVE_HELPER .*plain.* not an executable file/],
  ]) assert.match(available({ [name]: value }).error ?? "", message, `${name}=${value}`);
  // macOS has no second route for these: a missing certificate must not stop them from being tried.
  const stop = asMac(`native.sendCommandWithBambuNative({ ...target, messageJson: '{"print":{"command":"stop","sequence_id":"1"}}' })`,
    { ...env, BAMBU_NATIVE_CERT_DIR: missing, BAMBU_NATIVE_CONFIG_DIR: missing });
  assert.equal(stop.value?.status, "success", stop.error);
});
