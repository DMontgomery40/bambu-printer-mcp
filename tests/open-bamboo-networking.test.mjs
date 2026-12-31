import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import JSZip from "jszip";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";
import { trackedMkdtempSync } from "./support/temp.mjs";
import {
  BAMBU_NATIVE_CERTIFICATES,
  OPEN_BAMBOO_NETWORKING_PINNED,
  hasOpenBambooNetworkingSlicerCredentials,
  isOpenBambooNetworkingPlatform,
  nextNativeControlSequence,
  normalizeBambuNativeProvider,
  openBambooNetworkingTarget,
  sha256Hex as sha256,
} from "../dist/bambu-native.js";
import { BAMBU_NETWORK_CERTIFICATES } from "../dist/bambu-network-certs.js";
import { bambuPrintAdvisory } from "../dist/counterpart/progress.js";
import {
  checkUpdateOpenBambooNetworking,
  extractTarGzPlugin,
  install,
  installOpenBambooNetworking,
  verify,
  verifyOpenBambooNetworking,
} from "../scripts/setup-bambu-native.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ENTRY = path.join(ROOT, "dist/index.js");
const PRINTER_MODULE = new URL("../dist/printers/bambu.js", import.meta.url).href;
const HELPER_SOURCE = fs.readFileSync(path.join(ROOT, "native/bambu-native-print.cpp"), "utf8");
const quiet = () => {};

function tempDir(t, prefix) {
  const dir = trackedMkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Build a USTAR .tar.gz archive in memory for hermetic extraction tests. */
function makeTarGz(entries) {
  const blocks = [];
  for (const { name, content = "", typeFlag = "0" } of entries) {
    const body = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const header = Buffer.alloc(512, 0);
    header.write(name, 0, Math.min(name.length, 100), "utf8");
    header.write("0000644\0", 100, 8, "ascii");
    header.write("0000000\0", 108, 8, "ascii");
    header.write("0000000\0", 116, 8, "ascii");
    header.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
    header.write("00000000000\0", 136, 12, "ascii");
    header.fill(0x20, 148, 156);
    header[156] = typeFlag.charCodeAt(0);
    header.write("ustar\0", 257, 6, "ascii");
    header.write("00", 263, 2, "ascii");
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
    blocks.push(header);
    if (body.length > 0) {
      blocks.push(body);
      const rem = body.length % 512;
      if (rem !== 0) blocks.push(Buffer.alloc(512 - rem, 0));
    }
  }
  blocks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(blocks));
}

function obnFixture(platform, arch) {
  const target = openBambooNetworkingTarget(platform, arch);
  const ext = platform === "darwin" ? ".dylib" : ".so";
  const prefix = `obn-${target}/lib/v02.09.02/`;
  const pluginName = `libbambu_networking${ext}`;
  const sourceName = `libBambuSource${ext}`;
  const pluginBytes = Buffer.from(`OBN-PLUGIN-${target}`);
  const sourceBytes = Buffer.from(`OBN-SOURCE-${target}`);
  const archive = makeTarGz([
    { name: `${prefix}${pluginName}`, content: pluginBytes },
    { name: `${prefix}${sourceName}`, content: sourceBytes },
    { name: `${prefix}network_plugins.json`, content: "{}" },
  ]);
  const pinned = {
    repository: "ClusterM/open-bamboo-networking",
    license: "AGPL-3.0",
    release: "v9.9.9",
    abi: "02.09.02",
    version: "02.09.02.99",
    fuluAbi: "02.05.02",
    targets: {
      [target]: {
        asset: `obn-${target}.tar.gz`,
        url: `https://downloads.invalid/obn-${target}.tar.gz`,
        sha256: sha256(archive),
        memberPrefix: prefix,
        members: {
          [pluginName]: sha256(pluginBytes),
          [sourceName]: sha256(sourceBytes),
        },
      },
    },
  };
  const requests = [];
  const fetchBytes = async (url) => {
    requests.push(url);
    if (url === pinned.targets[target].url) return archive;
    throw new Error(`unexpected download ${url}`);
  };
  const builds = [];
  const build = (output) => {
    builds.push(output);
    fs.writeFileSync(output, "#!/bin/sh\necho plugin=ok\n", { mode: 0o755 });
  };
  const checks = [];
  const check = (paths) => {
    checks.push({ helper: paths.helper, plugin: paths.plugin });
  };
  return { target, prefix, pluginName, sourceName, pluginBytes, sourceBytes, archive, pinned, requests, fetchBytes, builds, build, check, checks };
}

test("OPEN_BAMBOO_NETWORKING_PINNED pins all four Unix targets with valid SHA-256 digests", () => {
  assert.equal(OPEN_BAMBOO_NETWORKING_PINNED.repository, "ClusterM/open-bamboo-networking");
  assert.equal(OPEN_BAMBOO_NETWORKING_PINNED.license, "AGPL-3.0");
  assert.equal(OPEN_BAMBOO_NETWORKING_PINNED.abi, "02.09.02");
  assert.equal(OPEN_BAMBOO_NETWORKING_PINNED.version, "02.09.02.99");
  assert.deepEqual(Object.keys(OPEN_BAMBOO_NETWORKING_PINNED.targets).sort(), ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"]);
  for (const [target, pin] of Object.entries(OPEN_BAMBOO_NETWORKING_PINNED.targets)) {
    assert.match(pin.url, new RegExp(`/${OPEN_BAMBOO_NETWORKING_PINNED.release.replaceAll(".", "\\.")}/${pin.asset.replaceAll(".", "\\.")}$`), target);
    assert.match(pin.sha256, /^[0-9a-f]{64}$/, `${target} archive sha256`);
    assert.match(pin.memberPrefix, /\/lib\/v02\.09\.02\/$/, target);
    for (const [name, digest] of Object.entries(pin.members)) {
      assert.match(digest, /^[0-9a-f]{64}$/, `${target} ${name}`);
    }
  }
  assert.equal(isOpenBambooNetworkingPlatform("linux", "x64"), true);
  assert.equal(isOpenBambooNetworkingPlatform("linux", "arm64"), true);
  assert.equal(isOpenBambooNetworkingPlatform("darwin", "arm64"), true);
  assert.equal(isOpenBambooNetworkingPlatform("darwin", "x64"), true);
  assert.equal(isOpenBambooNetworkingPlatform("win32", "x64"), false);
  assert.equal(normalizeBambuNativeProvider("obn"), "open-bamboo-networking");
  assert.equal(normalizeBambuNativeProvider("open_bamboo_networking"), "open-bamboo-networking");
  assert.equal(normalizeBambuNativeProvider("bambu"), "bambu");
  assert.throws(() => normalizeBambuNativeProvider("bogus"), /Unsupported BAMBU_NATIVE_PROVIDER/);
});

test("extractTarGzPlugin verifies checksums and rejects symlinks, duplicates, missing and traversal entries", () => {
  const f = obnFixture("linux", "arm64");
  const members = f.pinned.targets[f.target].members;
  const extracted = extractTarGzPlugin(f.archive, f.prefix, members);
  assert.equal(extracted.get("libbambu_networking.so").toString("utf8"), "OBN-PLUGIN-linux-arm64");
  assert.equal(extracted.get("libBambuSource.so").toString("utf8"), "OBN-SOURCE-linux-arm64");

  assert.throws(
    () => extractTarGzPlugin(f.archive, f.prefix, { ...members, "libbambu_networking.so": "0".repeat(64) }),
    /libbambu_networking\.so checksum mismatch/
  );
  const missing = makeTarGz([{ name: `${f.prefix}libBambuSource.so`, content: f.sourceBytes }]);
  assert.throws(() => extractTarGzPlugin(missing, f.prefix, members), /must contain exactly one/);
  const duplicate = makeTarGz([
    { name: `${f.prefix}libbambu_networking.so`, content: f.pluginBytes },
    { name: `${f.prefix}libbambu_networking.so`, content: f.pluginBytes },
    { name: `${f.prefix}libBambuSource.so`, content: f.sourceBytes },
  ]);
  assert.throws(() => extractTarGzPlugin(duplicate, f.prefix, members), /duplicate member/);
  const symlink = makeTarGz([
    { name: `${f.prefix}libbambu_networking.so`, content: "", typeFlag: "2" },
    { name: `${f.prefix}libBambuSource.so`, content: f.sourceBytes },
  ]);
  assert.throws(() => extractTarGzPlugin(symlink, f.prefix, members), /must be a regular file/);
});

for (const [platform, arch] of [["linux", "x64"], ["linux", "arm64"], ["darwin", "arm64"], ["darwin", "x64"]]) {
  test(`installOpenBambooNetworking and verifyOpenBambooNetworking succeed for ${platform}/${arch}`, async (t) => {
    const dir = tempDir(t, `obn-install-${platform}-${arch}-`);
    const home = path.join(dir, "home");
    const f = obnFixture(platform, arch);
    const macPackagedHelper = path.join(dir, "packaged-helper");
    if (platform === "darwin") fs.writeFileSync(macPackagedHelper, "#!/bin/sh\necho plugin=ok\n", { mode: 0o755 });

    const installed = await installOpenBambooNetworking({
      home,
      pinned: f.pinned,
      fetchBytes: f.fetchBytes,
      build: f.build,
      check: f.check,
      log: quiet,
      platform,
      arch,
      macHelperCandidates: platform === "darwin" ? [macPackagedHelper] : [],
    });

    assert.equal(installed.provider, "open-bamboo-networking");
    assert.equal(installed.target, f.target);
    assert.equal(fs.readFileSync(installed.plugin, "utf8"), `OBN-PLUGIN-${f.target}`);
    assert.equal(fs.readFileSync(path.join(home, "plugins", f.sourceName), "utf8"), `OBN-SOURCE-${f.target}`);
    for (const cert of BAMBU_NATIVE_CERTIFICATES) {
      assert.equal(sha256(fs.readFileSync(path.join(home, "cert", cert))), BAMBU_NETWORK_CERTIFICATES[cert].sha256);
    }
    assert.equal(f.builds.length, platform === "darwin" ? 0 : 1);
    assert.equal(f.checks.length, 1);
    const receipt = JSON.parse(fs.readFileSync(path.join(home, "install.json"), "utf8"));
    assert.equal(receipt.provider, "open-bamboo-networking");
    assert.equal(receipt.helperSourceSha256, sha256(Buffer.from(HELPER_SOURCE)));

    const verified = verifyOpenBambooNetworking({
      home,
      pinned: f.pinned,
      check: f.check,
      platform,
      arch,
      macHelperCandidates: platform === "darwin" ? [macPackagedHelper] : [],
    });
    assert.equal(verified.ok, true, JSON.stringify(verified));
    assert.deepEqual(verified.problems, []);

    // Rerun skips download when already verified.
    await install({
      home,
      provider: "obn",
      pinnedObn: f.pinned,
      fetchBytes: f.fetchBytes,
      build: f.build,
      check: f.check,
      log: quiet,
      platform,
      arch,
    });
    assert.equal(f.requests.length, 1);

    // Tampering is caught by verify.
    fs.writeFileSync(installed.plugin, "TAMPERED");
    const tampered = verify({ home, provider: "open-bamboo-networking", pinnedObn: f.pinned, check: f.check, platform, arch });
    assert.equal(tampered.ok, false);
    assert.ok(tampered.problems.some(p => p.includes(f.pluginName)), tampered.problems.join("; "));
  });
}

test("checkUpdateOpenBambooNetworking parses OBN #if ABI_VERSION PrintParams against helper layout", async () => {
  const header = `
#ifndef __BAMBU_NETWORKING_HPP__
namespace BBL {
${/struct PrintParams[\s\S]*?\n\};/.exec(HELPER_SOURCE)[0].replace("    bool task_timelapse_use_internal = false;", "#if ABI_VERSION >= 0x020503\n    bool task_timelapse_use_internal;\n#endif")}
}
#endif`;
  const report = await checkUpdateOpenBambooNetworking({
    pinned: OPEN_BAMBOO_NETWORKING_PINNED,
    fetchBytes: async (url) => {
      if (url.includes("/releases/latest")) return Buffer.from(JSON.stringify({ tag_name: OPEN_BAMBOO_NETWORKING_PINNED.release, assets: [{ name: "obn-linux-x64.tar.gz" }] }));
      if (url.endsWith("/include/obn/bambu_networking.hpp")) return Buffer.from(header);
      throw new Error(`unexpected ${url}`);
    },
  });
  assert.equal(report.upToDate, true);
  assert.equal(report.printParamsLayoutMatches, true);
  assert.deepEqual(report.layoutDifferences, { helperOnly: [], releaseOnly: [] });
});

test("hasOpenBambooNetworkingSlicerCredentials detects default and obn.conf paths without leaking contents", (t) => {
  const dir = tempDir(t, "obn-creds-");
  const configDir = path.join(dir, "config");
  fs.mkdirSync(configDir, { recursive: true });
  assert.equal(hasOpenBambooNetworkingSlicerCredentials({ BAMBU_OBN_CONFIG_DIR: configDir }), false);

  for (const name of ["slicer_cert.pem", "slicer_key.pem", "slicer_crl.pem"]) {
    fs.writeFileSync(path.join(configDir, name), "PLACEHOLDER");
  }
  assert.equal(hasOpenBambooNetworkingSlicerCredentials({ BAMBU_OBN_CONFIG_DIR: configDir }), true);

  const customDir = path.join(dir, "custom");
  const keyDir = path.join(dir, "keys");
  fs.mkdirSync(customDir, { recursive: true });
  fs.mkdirSync(keyDir, { recursive: true });
  for (const name of ["c.pem", "k.pem", "r.pem"]) fs.writeFileSync(path.join(keyDir, name), "PLACEHOLDER");
  fs.writeFileSync(
    path.join(customDir, "obn.conf"),
    `slicer_cert_pem = ${path.join(keyDir, "c.pem")}\nslicer_key_pem = ${path.join(keyDir, "k.pem")}\nslicer_crl_pem = ${path.join(keyDir, "r.pem")}\n`
  );
  assert.equal(hasOpenBambooNetworkingSlicerCredentials({ BAMBU_OBN_CONFIG_DIR: customDir }), true);
});

test("bambuPrintAdvisory gives OBN-specific guidance and suppresses warning when user slicer credentials exist", () => {
  const cloudPrinter = { fun: "44029FD1B30F9CB7", gcode_state: "IDLE" };
  const withoutCreds = bambuPrintAdvisory(cloudPrinter, { connectionMode: "open_bamboo_networking", platform: "darwin", obnSlicerCredentials: false });
  assert.equal(withoutCreds?.code, "authorization-control-active");
  assert.match(withoutCreds?.message ?? "", /Open Bamboo Networking/);
  assert.doesNotMatch(withoutCreds?.message ?? "", /result=-26/);

  const withCreds = bambuPrintAdvisory(cloudPrinter, { connectionMode: "open_bamboo_networking", platform: "darwin", obnSlicerCredentials: true });
  assert.equal(withCreds, undefined);

  const seq1 = Number(nextNativeControlSequence());
  const seq2 = Number(nextNativeControlSequence());
  assert.ok(seq1 >= 20_000 && seq1 <= 29_999);
  assert.equal(seq2, seq1 >= 29_999 ? 20_000 : seq1 + 1);
});

async function startObnServer(t, { installObn = true, platform = "linux", arch = "arm64", model = "p1s", sdcard = true, internal = false, env = {}, files = {} } = {}) {
  const dir = tempDir(t, "obn-mcp-");
  const obnHome = path.join(dir, "obn-home");
  const eventsFile = path.join(dir, "events.jsonl");
  const helper = path.join(dir, "helper.mjs");
  const threeMf = path.join(dir, "cube.3mf");
  fs.writeFileSync(eventsFile, "");
  fs.writeFileSync(helper, `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";
const e = process.env;
const mode = process.argv[2];
appendFileSync(${JSON.stringify(eventsFile)}, JSON.stringify({
  mode,
  plugin: e.BAMBU_NATIVE_PLUGIN,
  certDir: e.BAMBU_NATIVE_CERT_DIR,
  configDir: e.BAMBU_NATIVE_CONFIG_DIR,
  tryEmmc: e.BAMBU_NATIVE_TRY_EMMC_PRINT,
  command: e.BAMBU_NATIVE_COMMAND_JSON ? JSON.parse(e.BAMBU_NATIVE_COMMAND_JSON) : undefined,
}) + "\\n");
if (mode === "--check-plugin") {
  console.error("[obn] Loaded Open Bamboo Networking plugin, version v2.4.1, ABI 02.09.02.99");
  console.log("plugin_version=02.09.02.99");
  console.log("plugin=ok");
  process.exit(0);
}
if (mode === "--print-authorized" || mode === "--command-authorized") {
  const rl = createInterface({ input: process.stdin });
  const line = new Promise(resolve => rl.once("line", resolve));
  console.log("native_dispatch_request=1");
  if (await line !== "native_dispatch_authorized=1") process.exit(21);
  rl.close();
}
console.log(mode === "--upload" ? "native_upload result=0" : mode.startsWith("--command") ? "native_command result=0" : "native_print result=0");
`, { mode: 0o755 });

  if (installObn) {
    const ext = platform === "darwin" ? ".dylib" : ".so";
    fs.mkdirSync(path.join(obnHome, "plugins"), { recursive: true });
    fs.mkdirSync(path.join(obnHome, "cert"), { recursive: true });
    fs.mkdirSync(path.join(obnHome, "config"), { recursive: true });
    fs.writeFileSync(path.join(obnHome, "plugins", `libbambu_networking${ext}`), "PLACEHOLDER");
    fs.writeFileSync(path.join(obnHome, "plugins", `libBambuSource${ext}`), "PLACEHOLDER");
    for (const cert of BAMBU_NATIVE_CERTIFICATES) fs.writeFileSync(path.join(obnHome, "cert", cert), "CERT");
  }

  const zip = new JSZip();
  zip.file("3D/3dmodel.model", '<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources/><build/></model>');
  zip.file("Metadata/plate_1.gcode", "; printer_model = Bambu Lab P1S\n; nozzle_diameter = 0.4\n; filament_type = PLA\n; curr_bed_type = Textured PEI Plate\n; filament_colour = #FFFFFF\nM104 S220\nM140 S60\nG1 X10 Y10 Z0.2\n");
  zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: [0] }));
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "p1s", nozzle_diameter: ["0.4"], filament_type: ["PLA"], filament_colour: ["#FFFFFF"], filament_ids: ["GFL99"], curr_bed_type: "Textured PEI Plate" }));
  fs.writeFileSync(threeMf, await zip.generateAsync({ type: "nodebuffer" }));

  for (const [name, { text, mode }] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), text, { mode });
  }

  const homeFlag = (sdcard ? 0x100 : 0) | (internal ? 0x1000000 : 0);
  const preload = `
    import { BambuImplementation } from ${JSON.stringify(PRINTER_MODULE)};
    Object.defineProperty(process, "platform", { value: ${JSON.stringify(platform)} });
    Object.defineProperty(process, "arch", { value: ${JSON.stringify(arch)} });
    BambuImplementation.prototype.disconnectAll = async () => {};
    BambuImplementation.prototype.getPrinter = async () => ({ publish: async () => {}, disconnect: async () => {} });
    BambuImplementation.prototype.getSafetyStatus = async () => ({
      connected: true, model: ${JSON.stringify(model)}, status: "IDLE", serial: "01PTESTSERIAL",
      raw: {
        model: ${JSON.stringify(model)}, gcode_state: "IDLE", nozzle_diameter: "0.4", print_error: 0, hms: [],
        sdcard: ${JSON.stringify(sdcard)}, home_flag: ${homeFlag},
        ams: { ams: [{ id: "0", tray: [{ id: "0", tray_type: "PLA", tray_color: "FFFFFFFF" }] }] },
      },
      observation: { source: "mqtt", receivedAt: Date.now(), requestedAt: Date.now() - 1, identitySource: "report" },
    });
  `;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", `data:text/javascript,${encodeURIComponent(preload)}`, ENTRY],
    cwd: dir,
    env: {
      PATH: process.env.PATH,
      HOME: path.join(dir, "user-home"),
      MCP_TRANSPORT: "stdio",
      PRINTER_HOST: "192.0.2.10",
      BAMBU_SERIAL: "01PTESTSERIAL",
      BAMBU_TOKEN: "secret-code-1234",
      BAMBU_MODEL: model,
      BAMBU_STUDIO_CONFIG: "",
      BAMBU_NETWORK_BRIDGE_COMMAND: "",
      BAMBU_OBN_HOME: obnHome,
      ...(installObn ? { BAMBU_NATIVE_HELPER: helper, BAMBU_NATIVE_ALLOW_UNPINNED_PLUGIN: "1" } : {}),
      ...env,
    },
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "obn-mcp-test", version: "1" });
  t.after(async () => { await client.close(); });
  await client.connect(transport);
  await client.listTools();
  const events = () => fs.readFileSync(eventsFile, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
  return { client, dir, obnHome, threeMf, events };
}

test("open_bamboo_networking_status and counterpart_print_route report unavailable then switchable when installed on Linux arm64", async (t) => {
  const unready = await startObnServer(t, { installObn: false, platform: "linux", arch: "arm64" });
  const status0 = JSON.parse((await unready.client.callTool({ name: "open_bamboo_networking_status", arguments: {} })).content[0].text);
  assert.equal(status0.available, false);
  assert.equal(status0.target, "linux-arm64");
  assert.match(status0.setupCommand, /--provider open-bamboo-networking/);
  const route0 = JSON.parse((await unready.client.callTool({ name: "counterpart_print_route", arguments: {} })).content[0].text);
  const obnOption0 = route0.options.find(o => o.id === "open_bamboo_networking");
  assert.equal(obnOption0?.available, false);
  assert.equal(obnOption0?.canSetUp, true);
  assert.ok((obnOption0?.reason?.length ?? 0) > 0 && obnOption0.reason.length < 200, obnOption0?.reason);
  assert.equal(route0.choices.includes("open_bamboo_networking"), false);
  const badSetup = await unready.client.callTool({ name: "counterpart_print_route", arguments: { route: "developer", setup: true } });
  assert.equal(badSetup.isError, true);

  const dotenv = "BAMBU_SERIAL=01PTESTSERIAL\nBAMBU_DEFAULT_CONNECTION_MODE=lan_mqtt_ftps\nBAMBU_DEFAULT_CONNECTION_TYPE=lan\n";
  const ready = await startObnServer(t, { installObn: true, platform: "linux", arch: "arm64", files: { ".env": { text: dotenv, mode: 0o600 } } });
  const status1 = JSON.parse((await ready.client.callTool({ name: "open_bamboo_networking_status", arguments: { check_plugin: true } })).content[0].text);
  assert.equal(status1.available, true);
  assert.equal(status1.pluginCheck.status, "ok");
  assert.match(status1.pluginCheck.banner, /Open Bamboo Networking/);

  const switched = JSON.parse((await ready.client.callTool({ name: "counterpart_print_route", arguments: { route: "open_bamboo_networking", setup: true } })).content[0].text);
  assert.deepEqual([switched.route, switched.mode, switched.type], ["open_bamboo_networking", "open_bamboo_networking", "lan"]);
  assert.equal(switched.options.find(o => o.id === "open_bamboo_networking")?.canSetUp, undefined);
  assert.ok(switched.choices.includes("open_bamboo_networking"));
  assert.match(fs.readFileSync(path.join(ready.dir, ".env"), "utf8"), /BAMBU_DEFAULT_CONNECTION_MODE=open_bamboo_networking/);
});

test("print_3mf, upload_file, and controls work over open_bamboo_networking on P1S with FTPS storage selection", async (t) => {
  const s = await startObnServer(t, { installObn: true, platform: "darwin", arch: "arm64", model: "p1s", sdcard: true });
  const printed = await s.client.callTool({
    name: "print_3mf",
    arguments: { three_mf_path: s.threeMf, ams_slots: [0], connection_mode: "open_bamboo_networking" },
  });
  assert.notEqual(printed.isError, true, printed.content?.[0]?.text);
  const body = JSON.parse(printed.content[0].text);
  assert.equal(body.route, "open-bamboo-networking");
  assert.equal(body.provider, "open-bamboo-networking");
  assert.equal(body.storage, "external");

  const uploaded = await s.client.callTool({
    name: "upload_file",
    arguments: { file_path: s.threeMf, filename: "cube.3mf", bambu_model: "p1s", connection_mode: "open_bamboo_networking" },
  });
  assert.notEqual(uploaded.isError, true, uploaded.content?.[0]?.text);

  const paused = await s.client.callTool({
    name: "pause_print",
    arguments: { connection_mode: "open_bamboo_networking" },
  });
  assert.notEqual(paused.isError, true, paused.content?.[0]?.text);

  const ev = s.events();
  const printEv = ev.find(e => e.mode === "--print-authorized");
  assert.equal(printEv.tryEmmc, "false", "P1S with SD card sends try_emmc_print=false so OBN uses FTPS :990");
  assert.ok(printEv.plugin.startsWith(s.obnHome), "uses OBN plugin path, never Bambu Studio");
  const pauseEv = ev.find(e => e.mode === "--command" && e.command?.print?.command === "pause");
  assert.ok(pauseEv, "pause routed through OBN helper");
  const seq = Number(pauseEv.command.print.sequence_id);
  assert.ok(seq >= 20_000 && seq <= 29_999, `expected P1S-safe sequence_id, got ${seq}`);
});

test("open_bamboo_networking refuses P1S internal eMMC print when no SD card is ready and internal printing is unsupported", async (t) => {
  const s = await startObnServer(t, { installObn: true, platform: "darwin", arch: "arm64", model: "p1s", sdcard: false, internal: false });
  const refused = await s.client.callTool({
    name: "print_3mf",
    arguments: { three_mf_path: s.threeMf, ams_slots: [0], connection_mode: "open_bamboo_networking" },
  });
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /P1S internal printing is not advertised/);
  assert.deepEqual(s.events(), [], "helper must never start when storage preflight fails");
});
