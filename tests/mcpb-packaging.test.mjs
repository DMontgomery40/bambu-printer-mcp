import {trackedMkdtempSync} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import test from "node:test";
import JSZip from "jszip";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";
import { createStubPlugin, withoutBambuSettings } from "./support/native-plugin.mjs";
import { RELEASE_HELPER } from "../scripts/native-release.mjs";
import { MCPB_VERSION, packageMcpb } from "../scripts/package-mcpb.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npmCli = process.env.npm_execpath || fs.realpathSync(path.join(path.dirname(process.execPath), process.platform === "win32" ? "node_modules/npm/bin/npm-cli.js" : "npm"));
const onMac = process.platform === "darwin";
const sha256 = data => createHash("sha256").update(data).digest("hex");

/**
 * The SHA-256 of the helper the archive must contain. Release CI names the one its macOS job built. Elsewhere a Mac
 * builds one into the fixture, and other hosts, which cannot, pack a placeholder.
 */
function releaseHelper(fixture) {
  const expected = process.env.NATIVE_HELPER_SHA256;
  if (expected !== undefined || process.env.MCPB_TEST_ARCHIVE) {
    assert.match(expected ?? "", /^[0-9a-f]{64}$/, "a release archive is checked against the helper its macOS job built: set NATIVE_HELPER_SHA256");
    return expected;
  }
  const helper = path.join(fixture, RELEASE_HELPER);
  // The checkout's own copy can be an old local build.
  fs.rmSync(path.dirname(helper), { recursive: true, force: true });
  if (onMac) {
    execFileSync("/bin/sh", [path.join(fixture, "scripts/build-bambu-native.sh"), "--universal", "--output", helper], { cwd: fixture, timeout: 120_000, stdio: "pipe" });
  } else {
    fs.mkdirSync(path.dirname(helper));
    fs.writeFileSync(helper, "PLACEHOLDER_MACOS_HELPER", { mode: 0o644 });
  }
  return sha256(fs.readFileSync(helper));
}

/** On a Mac the extracted extension prints to H3C internal storage as it is: nothing is built or configured first. */
function assertExtractedHelperPrints(installed, fixture) {
  const helper = path.join(installed, RELEASE_HELPER);
  execFileSync("codesign", ["--verify", "--strict", "--all-architectures", helper], { stdio: "pipe" });
  assert.deepEqual(execFileSync("lipo", ["-archs", helper], { encoding: "utf8" }).trim().split(" ").sort(), ["arm64", "x86_64"]);
  const stub = createStubPlugin(fs.mkdtempSync(path.join(fixture, "stub-")));
  const cwd = fs.mkdtempSync(path.join(fixture, "print-cwd-"));
  const result = spawnSync(process.execPath, [path.join(ROOT, "tests/support/installed-h3c-print.mjs"), installed],
    { cwd, encoding: "utf8", timeout: 60_000, env: { ...withoutBambuSettings(), HOME: cwd, ...stub.env } });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  const printed = JSON.parse(result.stdout.trim().split("\n").at(-1));
  assert.equal(printed.status, "success", printed.error);
  assert.equal(printed.storage, "internal");
  assert.deepEqual(printed.direct, [], "no FTPS or MQTT send");
  assert.ok(printed.updates.includes("native_print result=0"));
  const prints = stub.calls().filter(call => call.startsWith("print "));
  assert.equal(prints.length, 1);
  assert.match(prints[0], /^print internal=1 mapping=\[36,28\]/);
}

test("MCPB archive preserves runtime and licenses without local secrets or pruning developer dependencies", { timeout: 420_000 }, async (t) => {
  const fixture = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-mcpb-test-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const name of ["package.json", "package-lock.json", "manifest.json", "dist", "src", "patches", "native", "LICENSE", "README.md"]) {
    fs.cpSync(path.join(ROOT, name), path.join(fixture, name), { recursive: true });
  }
  // The bundle is built from the checkout's installed dependencies, which packaging must not change.
  fs.cpSync(path.join(ROOT, "node_modules"), path.join(fixture, "node_modules"), { recursive: true, verbatimSymlinks: true });
  fs.mkdirSync(path.join(fixture, "scripts"));
  fs.copyFileSync(path.join(ROOT, "scripts/install-patches.mjs"), path.join(fixture, "scripts/install-patches.mjs"));
  fs.copyFileSync(path.join(ROOT, "scripts/build-bambu-native.sh"), path.join(fixture, "scripts/build-bambu-native.sh"));
  fs.copyFileSync(path.join(ROOT, "scripts/setup-bambu-native.mjs"), path.join(fixture, "scripts/setup-bambu-native.mjs"));
  const helperSha256 = releaseHelper(fixture);
  for (const name of ["native/local-secret.txt", "native/bambu-native-print", `${RELEASE_HELPER}.tmp.1`, "bambu certs/embedded-key.pem", "bambu-mcp-config.json", "temp/private-model.stl", ".env.production", "unrelated.txt", "node_modules/typescript/developer-marker"]) {
    const destination = path.join(fixture, name);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, "PRIVATE_PACKAGING_SENTINEL");
  }
  fs.writeFileSync(path.join(fixture, "CONTRIBUTORS.md"), "Packaging test contributor\n");
  const beforePackage = fs.readFileSync(path.join(fixture, "package.json"), "utf8");
  const beforeLock = fs.readFileSync(path.join(fixture, "package-lock.json"), "utf8");
  const outputPath = path.join(fixture, "test.mcpb");
  // Release CI runs this same test against the Linux-built asset on other hosts.
  if (process.env.MCPB_TEST_ARCHIVE) fs.copyFileSync(process.env.MCPB_TEST_ARCHIVE, outputPath);
  else await packageMcpb({ root: fixture, outputPath, quiet: true, helperSha256 });

  const archive = await JSZip.loadAsync(fs.readFileSync(outputPath));
  // A single release asset must also start on hosts other than the packaging runner.
  const lock = JSON.parse(beforeLock);
  for (const target of ["darwin-arm64", "darwin-x64", "win32-arm64", "win32-x64", "linux-arm64", "linux-x64", "linuxmusl-arm64", "linuxmusl-x64"]) {
    const name = `@img/sharp-${target}`;
    const metadata = archive.file(`node_modules/${name}/package.json`);
    assert.ok(metadata, `missing native camera runtime for ${target}`);
    const pkg = JSON.parse(await metadata.async("string"));
    assert.equal(pkg.version, lock.packages[`node_modules/${name}`].version);
    assert.ok(archive.file(`node_modules/${name}/${pkg.exports["./sharp.node"].replace(/^\.\//, "")}`));
    assert.ok(Object.keys(archive.files).some(file => file.startsWith(`node_modules/${name}/`) && file.endsWith(".node")), `missing native binary for ${target}`);
    for (const dependency of Object.keys(pkg.optionalDependencies ?? {})) {
      const dependencyMetadata = archive.file(`node_modules/${dependency}/package.json`);
      assert.ok(dependencyMetadata, `missing ${target} shared library`);
      const library = JSON.parse(await dependencyMetadata.async("string"));
      assert.equal(library.version, lock.packages[`node_modules/${dependency}`].version);
      assert.ok(archive.file(`node_modules/${dependency}/${library.exports["./binary"].replace(/^\.\//, "")}`));
    }
  }
  for (const name of ["manifest.json", "package.json", "dist/index.js", "src/index.ts", "patches/bambu-node+3.22.21.patch", "scripts/build-bambu-native.sh", "scripts/setup-bambu-native.mjs", "native/bambu-native-print.cpp", "native/bambu-native-mac.cpp", "LICENSE", "README.md", "CONTRIBUTORS.md", "THIRD-PARTY-NOTICES.md", "node_modules/sharp/LICENSE"]) {
    assert.ok(archive.file(name), `missing release file: ${name}`);
  }
  const notices = await archive.file("THIRD-PARTY-NOTICES.md").async("string");
  for (const name of ["mqtt", "bambu-node", "three", "basic-ftp", "jszip"]) assert.match(notices, new RegExp(`^## ${name} \\d`, "m"), `missing license notice: ${name}`);
  const bundled = Object.keys(archive.files).filter(name => /^node_modules\/(?:mqtt|bambu-node|three|basic-ftp|jszip|patch-package)\//.test(name));
  assert.deepEqual(bundled, [], "bundled dependencies must not ship a second time");
  for (const name of Object.keys(archive.files)) {
    assert.doesNotMatch(name, /studio-control|launch-bambu|call-bambu|cgevent|LOCAL-X2D|local-x2d/);
    assert.doesNotMatch(name, /^(?:bambu certs\/|bambu-mcp-config\.json|temp\/|\.env|unrelated\.txt|node_modules\/typescript\/)/);
  }
  assert.deepEqual(Object.keys(archive.files).filter(name => name.startsWith("native/")).sort(),
    ["native/bambu-native-mac.cpp", "native/bambu-native-print.cpp", RELEASE_HELPER], "only the sources and the release helper ship, never a local build");
  const packedHelper = archive.file(RELEASE_HELPER);
  assert.equal(sha256(await packedHelper.async("nodebuffer")), helperSha256, "the archive carries exactly the helper macOS built");
  // mcpb records file modes only when it packs on a POSIX host, as the release workflow does.
  if (process.env.MCPB_TEST_ARCHIVE || process.platform !== "win32") assert.equal(packedHelper.unixPermissions & 0o777, 0o755, "the archive marks the helper executable");
  assert.equal(fs.readFileSync(path.join(fixture, "node_modules/typescript/developer-marker"), "utf8"), "PRIVATE_PACKAGING_SENTINEL");
  assert.equal(fs.readFileSync(path.join(fixture, "package.json"), "utf8"), beforePackage);
  assert.equal(fs.readFileSync(path.join(fixture, "package-lock.json"), "utf8"), beforeLock);
  const manifest = JSON.parse(await archive.file("manifest.json").async("string"));
  assert.equal(manifest.version, JSON.parse(beforePackage).version);

  const installed = path.join(fixture, "installed-extension");
  if (process.platform === "win32") {
    for (const [name, entry] of Object.entries(archive.files)) {
      if (entry.dir) continue;
      const destination = path.join(installed, name);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, await entry.async("nodebuffer"));
    }
  } else {
    // mcpb's own unpacker restores file modes; the server refuses a helper that is not executable.
    execFileSync(process.execPath, [npmCli, "exec", "--yes", `--package=@anthropic-ai/mcpb@${MCPB_VERSION}`, "--", "mcpb", "unpack", outputPath, installed],
      { cwd: fixture, timeout: 120_000, maxBuffer: 16 * 1024 * 1024, stdio: "pipe" });
    assert.equal(fs.statSync(path.join(installed, RELEASE_HELPER)).mode & 0o777, 0o755, "the extracted helper is executable");
  }
  if (onMac) assertExtractedHelperPrints(installed, fixture);
  const launchDirectory = path.join(fixture, "extension-host-cwd");
  fs.mkdirSync(launchDirectory);
  const imageSize = execFileSync(process.execPath, ["--input-type=commonjs", "-e", `
    const sharp = require('sharp');
    sharp({create: {width: 32, height: 18, channels: 3, background: '#245678'}})
      .jpeg().toBuffer().then(bytes => sharp(bytes).metadata())
      .then(info => process.stdout.write(JSON.stringify([info.width, info.height])))
      .catch(error => { console.error(error); process.exitCode = 1; });
  `], {cwd: installed, encoding: "utf8", timeout: 15000});
  assert.deepEqual(JSON.parse(imageSize), [32, 18], "the extracted native camera runtime must encode and decode");
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(installed, manifest.server.entry_point)],
    cwd: launchDirectory,
    env: {
      PATH: process.env.PATH || "", MCP_TRANSPORT: "stdio", PRINTER_HOST: "127.0.0.1",
      BAMBU_MODEL: "p1s", BAMBU_SERIAL: "", BAMBU_TOKEN: "", TEMP_DIR: "",
      BAMBU_CLIENT_CERT: path.join(fixture, "no-client-cert"),
      BAMBU_CLIENT_KEY: path.join(fixture, "no-client-key"),
    },
    stderr: "pipe",
  });
  const client = new Client({ name: "mcpb-package-test", version: "1.0.0" });
  try {
    await client.connect(transport);
    assert.equal(client.getServerVersion()?.name, "bambu-printer-mcp");
    assert.ok((await client.listTools()).tools.some((tool) => tool.name === "print_3mf"));
    const self = await client.callTool({ name: "counterpart_self_check", arguments: {} });
    assert.notEqual(self.isError, true, JSON.stringify(self));
    assert.equal(self.structuredContent?.ok, true, JSON.stringify(self.structuredContent));
    assert.equal(fs.existsSync(path.join(launchDirectory, "temp")), false, "extension startup must not create a cwd-relative temp directory");
  } finally {
    await client.close();
  }
});

test("npm version updates the extension manifest without requiring a Git checkout", (t) => {
  const fixture = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-mcpb-version-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture, "scripts"));
  fs.copyFileSync(path.join(ROOT, "scripts/sync-manifest-version.mjs"), path.join(fixture, "scripts/sync-manifest-version.mjs"));
  fs.writeFileSync(path.join(fixture, "package.json"), JSON.stringify({
    name: "mcpb-version-test", version: "1.2.3", type: "module",
    scripts: { version: "node scripts/sync-manifest-version.mjs" },
  }));
  fs.writeFileSync(path.join(fixture, "manifest.json"), JSON.stringify({ version: "1.2.3" }));
  execFileSync(process.execPath, [npmCli, "version", "patch", "--no-git-tag-version"], { cwd: fixture, stdio: "pipe" });
  assert.equal(JSON.parse(fs.readFileSync(path.join(fixture, "package.json"))).version, "1.2.4");
  assert.equal(JSON.parse(fs.readFileSync(path.join(fixture, "manifest.json"))).version, "1.2.4");
});
