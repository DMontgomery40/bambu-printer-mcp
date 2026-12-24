import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import JSZip from "jszip";
import { isBambuNativePlatform } from "../dist/bambu-native.js";
import { createFakeNativeHome, macNativeEnv, UNPINNED_PLUGIN_ENV } from "./fixtures/native-home.mjs";
import { fitTpu285, freshH3c, job, mixedJob, mixedProject, tpuJob, tpuProject } from "./support/h3c.mjs";
import { trackedMkdtemp } from "./support/temp.mjs";

const supported = { skip: !isBambuNativePlatform() };

// Exercise real 3MF inspection, fresh-state checks and native authorization. Only the
// helper and the printer's network endpoints are stand-ins.
// `external`: the second filament is 2.85 mm TPU, from the external spool of a TPU285 hotend at that dock.
async function fixture(t, { storage = {}, options = {}, atDispatch, beforeTransfer, response = "success", mixed = false, unread = false, external, loaded = false } = {}) {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-h3c-internal-"));
  const filePath = path.join(dir, "rack.gcode.3mf");
  const zip = new JSZip();
  zip.file("Metadata/plate_2.gcode", "; filament_colour = #995F11;#F0F1F280\n" + (external !== undefined ? tpuJob.replace("filament_type = PLA;PLA", "filament_type = PLA;TPU") : mixed ? mixedJob : job));
  zip.file("Metadata/plate_2.json", JSON.stringify({ filament_ids: [0, 1] }));
  zip.file("Metadata/project_settings.config", JSON.stringify({
    ...(external !== undefined ? tpuProject : mixed ? mixedProject : {}),
    printer_model: "Bambu Lab H3C", nozzle_diameter: ["0.4"], filament_map: ["1", "1"],
    filament_type: ["PLA", "PLA"], filament_ids: ["GFA16", "GFL99"], filament_colour: ["#995F11", "#F0F1F280"],
    ...(external !== undefined ? { filament_type: ["PLA", "TPU"], filament_ids: ["GFA16", "GFU06"], filament_diameter: ["1.75", "2.85"] } : {}),
  }));
  // Compare byte-identical jobs even when the two transfers cross a ZIP timestamp boundary.
  zip.forEach((_, entry) => { entry.date = new Date("2020-01-01T00:00:00Z"); });
  const bytes = await zip.generateAsync({ type: "nodebuffer" });
  await fs.writeFile(filePath, bytes);

  const log = path.join(dir, "events.jsonl");
  const helper = path.join(dir, "helper.mjs");
  await fs.writeFile(log, "");
  await fs.writeFile(helper, `#!/usr/bin/env node
import { appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
const record = event => appendFileSync(${JSON.stringify(log)}, JSON.stringify(event) + "\\n");
const e = process.env;
record({ mode: process.argv[2], file: e.BAMBU_NATIVE_FILE, config: e.BAMBU_NATIVE_CONFIG_FILE,
  sha256: createHash("sha256").update(readFileSync(e.BAMBU_NATIVE_FILE)).digest("hex"),
  internal: e.BAMBU_NATIVE_TRY_EMMC_PRINT, plate: e.BAMBU_NATIVE_PLATE_INDEX, useAMS: e.BAMBU_NATIVE_USE_AMS,
  mapping: e.BAMBU_NATIVE_AMS_MAPPING, mapping2: e.BAMBU_NATIVE_AMS_MAPPING2, info: e.BAMBU_NATIVE_AMS_MAPPING_INFO,
  nozzleMapping: e.BAMBU_NATIVE_NOZZLE_MAPPING, nozzles: e.BAMBU_NATIVE_NOZZLES_INFO });
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
console.log("native_dispatch_request=1");
if ((await lines.next()).value !== "native_dispatch_authorized=1") process.exit(3);
record({ authorized: true, pid: process.pid });
if (${JSON.stringify(response)} === "crash") process.exit(1);
if (${JSON.stringify(response)} === "no-receipt") process.exit(0);
if (${JSON.stringify(response)} === "pending") {
  process.on("SIGTERM", () => { record({ stopped: true }); process.exit(1) });
  setInterval(() => {}, 1000);
  await new Promise(() => {});
}
console.log("native_print result=0");
process.exit(0);
`, { mode: 0o755 });

  const nativeHome = createFakeNativeHome(dir);
  const env = {
    HOME: dir, BAMBU_STUDIO_CONFIG: "", BAMBU_RESUME_STATE_DIR: path.join(dir, "resume"),
    COUNTERPART_RECORD_DIR: path.join(dir, "records"), BAMBU_DISPATCH_CHECK_MS: "0",
    BAMBU_NATIVE_HOME: nativeHome, BAMBU_NATIVE_HELPER: helper, ...UNPINNED_PLUGIN_ENV,
    BAMBU_NATIVE_PLUGIN: "", BAMBU_NATIVE_CERT_DIR: "", BAMBU_NATIVE_CERT_FILE: "", BAMBU_NATIVE_CONFIG_DIR: "",
    ...(process.platform === "darwin" ? macNativeEnv(nativeHome) : {}),
  };
  const previous = Object.fromEntries(Object.keys(env).map(name => [name, process.env[name]]));
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  Object.assign(process.env, env);
  const { BambuImplementation } = await import("../dist/printers/bambu.js");
  const printer = new BambuImplementation();
  const events = async () => (await fs.readFile(log, "utf8")).split("\n").filter(Boolean).map(JSON.parse);
  const direct = [];
  printer.ftpUpload = async () => direct.push("upload");
  printer.getPrinter = async () => ({ publish: async () => direct.push("publish") });
  let reads = 0;
  printer.getSafetyStatus = async () => {
    ++reads;
    const status = freshH3c();
    if (mixed) Object.assign(status.raw.device.nozzle.info[2],{diameter:'0.6',type:'HH01'});
    Object.assign(status.raw, { sdcard: false, home_flag: 0, fun2: "1", ...storage });
    const { tray } = status.raw.ams.ams[0];
    Object.assign(tray[2], { tray_info_idx: "GFA16", tray_color: "3F231CFF" });
    status.raw.device.nozzle.info[0].fila_id = "GFA16";
    tray[0].tray_color = "161616FF";
    if (external !== undefined) fitTpu285(status, external, { diameter: "0.6", loaded });
    if (unread) for (const tool of status.raw.device.nozzle.info) Object.assign(tool, { stat: tool.stat | 1, sn: undefined });
    if ((await events()).length) atDispatch?.(status.raw);
    else {
      if (reads === 2) beforeTransfer?.(status.raw);
      await fs.writeFile(filePath, "source changed after inspection");
    }
    return status;
  };
  const print = () => printer.print3mf("127.0.0.1", "32XTEST", "DUMMY", {
    projectName: "rack", filePath, bambuModel: "h3c", plateIndex: 1, nozzleDiameters: [0.4],
    useAMS: true, amsSlots: [36, external === undefined ? 28 : 255 - external], ...options,
  });
  return { print, events, direct, filePath, bytes, printer };
}

test("H3C without USB hands the selected plate, checked bytes and both rack mappings to internal storage", supported, async t => {
  const { print, events, direct, filePath, bytes } = await fixture(t);
  const result = await print();
  assert.equal(result.storage, "internal");
  assert.deepEqual(direct, []);
  const [start, ...rest] = await events();
  assert.equal(rest.length, 1);
  assert.equal(rest[0].authorized, true);
  assert.equal(start.mode, "--print-authorized");
  assert.notEqual(start.file, filePath);
  assert.equal(start.config, start.file);
  assert.equal(start.sha256, createHash("sha256").update(bytes).digest("hex"));
  assert.equal(start.plate, "2");
  assert.equal(start.internal, "true");
  assert.equal(start.useAMS, "true");
  assert.deepEqual(JSON.parse(start.mapping), [36, 28]);
  assert.deepEqual(JSON.parse(start.mapping2), [{ ams_id: 32, slot_id: 8 }, { ams_id: 32, slot_id: 0 }]);
  assert.deepEqual(JSON.parse(start.info), [
    { ams: 36, targetColor: "3F231CFF", filamentId: "GFA16", filamentType: "PLA", nozzleId: 1, sourceColor: "#995F11FF" },
    { ams: 28, targetColor: "161616FF", filamentId: "GFL99", filamentType: "PLA", nozzleId: 1, sourceColor: "#F0F1F280" },
  ]);
  assert.equal(start.nozzleMapping, "");
  assert.equal(start.nozzles, "[]");
});

test("H3C sends the same job from hotends whose information is marked unreliable", supported, async t => {
  const sent = async options => {
    const run = await fixture(t, options);
    await run.print();
    assert.deepEqual(run.direct, []);
    const [{ file, config, ...start }, authorized] = await run.events();
    assert.equal(authorized.authorized, true);
    return start;
  };
  assert.deepEqual(await sent({ unread: true }), await sent({}));
});

test("H3C stops before native dispatch when a hotend turns abnormal", supported, async t => {
  const run = await fixture(t, { unread: true, atDispatch: raw => { raw.device.nozzle.info[2].stat |= 2; } });
  await assert.rejects(run.print(), /dock 1 is unverified/);
  assert.equal((await run.events()).some(event => event.authorized), false);
  assert.deepEqual(run.direct, []);
});

test("mixed H3C file keeps both physical mappings through native authorization", supported, async t => {
  const run = await fixture(t,{mixed:true});
  await run.print();
  assert.deepEqual(JSON.parse((await run.events())[0].mapping),[36,28]);
  assert.deepEqual(run.direct,[]);
});

for (const [dock, flat] of [[7, 248], [0, -1]]) test(`H3C sends dock ${dock + 1}'s external spool beside an AMS-3H one through internal storage`, supported, async t => {
  const run = await fixture(t, { external: dock });
  const result = await run.print(), tray = 255 - dock;
  assert.deepEqual([result.useAMS, result.amsMapping, result.manualFeedSlots], [true, [36, tray], [tray]]);
  assert.match(result.message, /may pause until you load it/);
  const [start, authorized] = await run.events();
  assert.equal(authorized.authorized, true);
  assert.equal(start.useAMS, "true");
  assert.deepEqual(JSON.parse(start.mapping), [36, flat]);
  assert.deepEqual(JSON.parse(start.mapping2), [{ ams_id: 32, slot_id: 8 }, { ams_id: tray, slot_id: 0 }]);
  // Studio names the real tray here even when the flat mapping can't.
  assert.deepEqual(JSON.parse(start.info)[1], { ams: tray, targetColor: "84C4E3FF", filamentId: "GFU06", filamentType: "TPU", nozzleId: 1, sourceColor: "#F0F1F280" });
  assert.deepEqual(run.direct, []);
});

test("the native route reports hand feeding from its last report, and checks the chosen spools in every one", supported, async t => {
  const expectedSpools = [{ index: 2, slot: 248, colour: "#84C4E3", material: "TPU", filamentId: "GFU06" }];
  const loaded = await fixture(t, { external: 7, options: { expectedSpools }, atDispatch: raw => { fitTpu285({ raw }, 7, { diameter: "0.6", loaded: true }); } });
  assert.equal((await loaded.print()).manualFeedSlots, undefined);
  assert.deepEqual((await loaded.events()).map(event => !!event.authorized), [false, true]);
  const other = await fixture(t, { external: 7, options: { expectedSpools: [{ ...expectedSpools[0], filamentId: "GFU97" }] } });
  await assert.rejects(other.print(), /chosen for filament 2 changed/);
  assert.deepEqual(await other.events(), []);
});

test("the native route stops when a spool that needed no hand feeding has to be loaded before its last report", supported, async t => {
  const expectedSpools = [{ index: 2, slot: 248, colour: "#84C4E3", material: "TPU", filamentId: "GFU06", manualFeed: false }];
  const matchedRack = new Map([[36, { filamentId: "GFA16", rgb: "3F231C" }], [248, { filamentId: "GFU06", rgb: "84C4E3" }]]);
  for (const [options, reason] of [[{ expectedSpools }, /It was ready when you chose it/], [{ matchedRack }, /choose it yourself: slot 248/]]) {
    const run = await fixture(t, { external: 7, loaded: true, options, atDispatch: raw => { fitTpu285({ raw }, 7, { diameter: "0.6" }); } });
    await assert.rejects(run.print(), reason);
    assert.deepEqual((await run.events()).map(event => !!event.authorized), [false]);
    assert.deepEqual(run.direct, []);
  }
});

test("H3C stops before native dispatch when the external spool's filament is cleared", supported, async t => {
  const run = await fixture(t, { external: 7, atDispatch: raw => { Object.assign(raw.vir_slot[1], { tray_info_idx: "", tray_type: "" }); } });
  await assert.rejects(run.print(), /No filament is set for the external spool 8-Ext/);
  assert.equal((await run.events()).some(event => event.authorized), false);
  assert.deepEqual(run.direct, []);
});

for (const [field, value] of [['type','HS01'],['diameter','0.4']]) {
  test(`mixed H3C rechecks nozzle ${field} before native dispatch`, supported, async t => {
    const run = await fixture(t,{mixed:true,atDispatch:raw => {raw.device.nozzle.info[2][field]=value;}});
    await assert.rejects(run.print(),/nozzle.*(flow|diameter)/i);
    assert.equal((await run.events()).some(event=>event.authorized),false);
    assert.deepEqual(run.direct,[]);
  });
}

for (const [change, atDispatch, reason] of [
  ["a newly mounted USB drive", raw => { raw.home_flag = 1 << 8; }, /storage changed/i],
  ["loss of internal printing support", raw => { raw.fun2 = "0"; }, /internal printing/i],
  ["changed wood colour", raw => { raw.ams.ams[0].tray[2].tray_color = "FFFFFFFF"; }, /spool changed/i],
  ["authorization control starts", raw => { raw.fun = "20000000"; }, /authorization control/i],
  ["missing storage report", raw => { delete raw.home_flag; delete raw.sdcard; }, /storage changed/i],
]) test(`H3C refuses native authorization after ${change} without retrying over FTPS`, supported, async t => {
  const { print, events, direct } = await fixture(t, { atDispatch });
  await assert.rejects(print(), reason);
  assert.deepEqual((await events()).map(e => e.mode), ["--print-authorized"]);
  assert.deepEqual(direct, []);
});

for (const [state, storage, reason] of [
  ["no USB or internal printing support", { fun2: "0" }, /USB.*internal printing/i],
  ["a read-only USB drive", { sdcard: true, home_flag: 3 << 8 }, /read-only/i],
  ["an abnormal USB drive in the newer report", { cfg: "0", fun: "0", stat: "0", aux: "2000" }, /abnormal/i],
  ["an unrecognized storage report", { sdcard: "false", home_flag: null }, /USB storage state/i],
  ["a malformed internal capability", { fun2: "1xyz" }, /internal printing/i],
  ["authorization control", { fun: "20000000" }, /authorization control/i],
]) test(`H3C with ${state} fails before any transfer`, supported, async t => {
  const { print, events, direct } = await fixture(t, { storage });
  await assert.rejects(print(), reason);
  assert.deepEqual(await events(), []);
  assert.deepEqual(direct, []);
});

test("H3C keeps FTPS and MQTT when a USB drive is ready even with internal support", supported, async t => {
  const { print, events, direct } = await fixture(t, { storage: { sdcard: true, home_flag: 1 << 8 } });
  await print();
  assert.deepEqual(await events(), []);
  assert.deepEqual(direct, ["upload", "publish"]);
});

test("H3C chooses internal storage from Studio's newer flags over a stale ready USB flag", supported, async t => {
  const { print, direct } = await fixture(t, { storage: { sdcard: true, home_flag: 256, cfg: "1", fun: "0", stat: "0", aux: "0" } });
  assert.equal((await print()).storage, "internal");
  assert.deepEqual(direct, []);
});

test("H3C freezes the storage decision before starting the plug-in", supported, async t => {
  const { print, events, direct } = await fixture(t, { beforeTransfer: raw => { raw.home_flag = 256; } });
  await assert.rejects(print(), /storage changed/i);
  assert.deepEqual(await events(), []);
  assert.deepEqual(direct, []);
});

for (const response of ["crash", "no-receipt"]) test(`H3C never retries uncertain native dispatch (${response})`, supported, async t => {
  const { print, events, direct } = await fixture(t, { response });
  await assert.rejects(print(), /uncertain|may have accepted/i);
  assert.equal((await events()).filter(e => e.authorized).length, 1);
  assert.deepEqual(direct, []);
});

for (const command of ["stop", "heater-off"]) test(`H3C ${command} retires a pending internal print before sending the control`, supported, async t => {
  const { printer, print, events, direct } = await fixture(t, { response: "pending" });
  const pending = print();
  const rejected = assert.rejects(pending, /cancelled|interrupted/i);
  const deadline = Date.now() + 5000;
  while (!(await events()).some(e => e.authorized)) {
    if (Date.now() > deadline) assert.fail("fake helper did not reach its dispatch boundary");
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  let controlled = false;
  const dispatch = async () => {
    const log = await events();
    const { pid } = log.find(e => e.authorized);
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
    controlled = true;
    return { status: "success" };
  };
  if (command === "stop") await printer.cancelJob("127.0.0.1", "32XTEST", "DUMMY", dispatch);
  else await printer.setTemperature("127.0.0.1", "32XTEST", "DUMMY", "bed", 0, "h3c", undefined, 0.4, dispatch);
  await rejected;
  assert.equal(controlled, true);
  assert.deepEqual(direct, []);
});
