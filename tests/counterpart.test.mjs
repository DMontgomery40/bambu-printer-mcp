import {SaxesParser} from 'saxes';
import {spawnSync} from "node:child_process";
import {trackedMkdtempSync} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import JSZip from "jszip";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { bambuPrintAdvisory, bambuProgress, bambuState, formatHmsCode, hmsUrl, offlineProgress, stageWords, TASK_CANCELLED } from "../dist/counterpart/progress.js";
import { bambuPrinterInfo } from "../dist/counterpart/info.js";
import { makeCounterpart3mf } from "../dist/counterpart/make-3mf.js";
import { MAKE_3MF_OUTPUT_SCHEMA, PRINT_PROGRESS_OUTPUT_SCHEMA, PRINTER_INFO_OUTPUT_SCHEMA } from "../dist/counterpart/schemas.js";
import { SELF_CHECK_OUTPUT_SCHEMA } from "../dist/counterpart/self-check.js";
import { DIAGNOSTICS_OUTPUT_SCHEMA } from "../dist/counterpart/diagnostics.js";
import { BAMBU_STAGES, BAMBU_STAGES_SOURCE } from "../dist/printers/bambu-stages.js";
import { HMS_MESSAGES, HMS_MESSAGES_SOURCE, PRINT_ERROR_MESSAGES } from "../dist/safety/hms-messages.js";
import { HIDDEN_HMS_SOURCE } from "../dist/safety/hidden-hms.js";
import { validatePrinterState } from "../dist/safety/printer-state.js";
import { externalSpools, freshH3c, TPU75A } from "./support/h3c.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const validator = new AjvJsonSchemaValidator();
const validate = (schema, value) => {
  const result = validator.getValidator(schema)(value);
  assert.ok(result.valid, result.errorMessage);
};
const progress = (raw, options = {}) => {
  const result = bambuProgress(raw, { receivedAt: Date.UTC(2026, 10, 1, 12, 0, 0), serial: "01PTEST", model: "p1s", ...options });
  validate(PRINT_PROGRESS_OUTPUT_SCHEMA, result);
  return result;
};

test("gcode_state maps to the counterpart/1 state table", () => {
  for (const [gcodeState, state] of [
    ["IDLE", "idle"], ["PREPARE", "preparing"], ["SLICING", "preparing"], ["RUNNING", "printing"],
    ["PAUSE", "paused"], ["FINISH", "finished"], ["FAILED", "failed"], ["running", "printing"],
    ["INIT", "busy"], ["UNKNOWN", "busy"], [undefined, "busy"], [42, "busy"],
  ]) {
    assert.equal(bambuState({ gcode_state: gcodeState, print_error: 0 }), state, String(gcodeState));
    assert.equal(progress({ gcode_state: gcodeState }).state, state, String(gcodeState));
  }
});

test("a cancelled job is cancelled, from print_error or the X2D fail_reason, and is not a problem", () => {
  for (const raw of [
    { gcode_state: "FAILED", print_error: TASK_CANCELLED, subtask_name: "part" },
    { gcode_state: "FAILED", print_error: 0, fail_reason: TASK_CANCELLED, subtask_name: "part" },
    { gcode_state: "FAILED", print_error: 0, fail_reason: String(TASK_CANCELLED), subtask_name: "part" },
  ]) {
    const result = progress(raw);
    assert.equal(result.state, "cancelled");
    assert.deepEqual(result.problems, []);
    assert.equal(result.job.name, "part");
  }
  // Any other failure stays a failure and keeps its code.
  const failed = progress({ gcode_state: "FAILED", print_error: 0x07008011, subtask_name: "part" });
  assert.equal(failed.state, "failed");
  assert.deepEqual(failed.problems.map(problem => problem.code), ["07008011"]);
  // 0300400C alone, outside FAILED, records a cancel and is never a problem either.
  assert.deepEqual(progress({ gcode_state: "IDLE", print_error: TASK_CANCELLED }).problems, []);
});

test("time left is minutes in the report and seconds in the result; percent and layers pass through", () => {
  const result = progress({ gcode_state: "RUNNING", subtask_name: "bracket", task_id: "0", mc_percent: 37, mc_remaining_time: 42, layer_num: 12, total_layer_num: 140 });
  assert.deepEqual(result.job, { name: "bracket", progress: 37, remainingSec: 2520, totalLayers: 140, layer: 12 });
  assert.equal(result.observedAt, "2026-11-01T12:00:00.000Z");
  // Layers are omitted until the printer knows the total; out-of-range values are dropped.
  assert.deepEqual(progress({ gcode_state: "PREPARE", subtask_name: "bracket", mc_percent: 0, mc_remaining_time: 0, layer_num: 0, total_layer_num: 0 }).job,
    { name: "bracket", progress: 0, remainingSec: 0 });
  assert.deepEqual(progress({ gcode_state: "RUNNING", subtask_name: "bracket", mc_percent: 140, mc_remaining_time: -1 }).job, { name: "bracket" });
});

test("job id is the reported task id unless it is the LAN placeholder 0; idle and busy have no job", () => {
  assert.equal(progress({ gcode_state: "RUNNING", subtask_name: "a", task_id: "0" }).job.id, undefined);
  assert.equal(progress({ gcode_state: "RUNNING", subtask_name: "a", task_id: "1793576906" }).job.id, "1793576906");
  assert.equal(progress({ gcode_state: "RUNNING", subtask_name: "a", task_id: 987 }).job.id, "987");
  // A raw G-code print reports only its file path; job.name is its basename, the jobName the print returned.
  assert.equal(progress({ gcode_state: "RUNNING", subtask_name: "", gcode_file: "cache/a.3mf" }).job.name, "a.3mf");
  assert.equal(progress({ gcode_state: "RUNNING", gcode_file: "/sdcard/cache/checked-1-job.gcode" }).job.name, "checked-1-job.gcode");
  assert.equal(progress({ gcode_state: "RUNNING" }).job, undefined);
  assert.equal(progress({ gcode_state: "IDLE", subtask_name: "last job" }).job, undefined);
  assert.equal(progress({ gcode_state: "INIT", subtask_name: "last job" }).job, undefined);
});

test("stg_cur maps to Bambu Studio's stage words only while the printer reports a stage list", () => {
  assert.equal(BAMBU_STAGES[0], "Printing");
  assert.equal(BAMBU_STAGES[1], "Auto bed leveling");
  assert.equal(BAMBU_STAGES[2], "Heatbed preheating");
  assert.equal(BAMBU_STAGES[7], "Heating nozzle");
  assert.equal(BAMBU_STAGES_SOURCE.studioCommit, HIDDEN_HMS_SOURCE.studioCommit, "stages and HMS tables come from one pinned commit");
  assert.equal(stageWords({ stg_cur: 2, stg: [2, 14, 1] }), "Heatbed preheating");
  assert.equal(stageWords({ stg_cur: 255, stg: [] }), undefined, "idle");
  assert.equal(stageWords({ stg_cur: 2, stg: [] }), undefined, "no stage list, as Bambu Studio shows none");
  assert.equal(stageWords({ stg_cur: -1, stg: [1] }), undefined);
  assert.equal(stageWords({ stg_cur: 900, stg: [1] }), undefined, "unknown stage");
  assert.equal(progress({ gcode_state: "PREPARE", subtask_name: "a", stg_cur: 1, stg: [2, 1] }).job.stage, "Auto bed leveling");
});

test("HMS entries become AAAA_BBBB_CCCC_DDDD problems with severity, Bambu's text and page", () => {
  assert.equal(formatHmsCode("0300180000010003"), "0300_1800_0001_0003");
  assert.equal(hmsUrl("0300180000010003"), "https://e.bambulab.com/index.php?e=0300180000010003&s=device_hms&lang=en");
  const documented = Object.entries(HMS_MESSAGES).find(([, text]) => typeof text === "string");
  const [hex, text] = documented;
  const attr = parseInt(hex.slice(0, 8), 16);
  const problems = progress({ gcode_state: "RUNNING", subtask_name: "a", print_error: 0, hms: [
    { attr, code: parseInt(hex.slice(8), 16) },
    { attr: 0x03001800, code: 0x00010003 },
    { attr: 0x03001800, code: 0x00020003 },
    { attr: 0x03001800, code: 0x00030003 },
    { attr: 0x03001800, code: 0x00040003 },
    { attr: 0x03001800, code: 0x00090003 },
    { attr: 0x03001800, code: 0x00010003 },
  ] }).problems;
  assert.deepEqual(problems[0], { code: formatHmsCode(hex), severity: ["fatal", "error", "warning", "info"][parseInt(hex.slice(8, 12), 16) - 1] ?? "error", message: text, url: hmsUrl(hex) });
  assert.deepEqual(problems.slice(1).map(problem => [problem.code, problem.severity]), [
    ["0300_1800_0001_0003", "fatal"], ["0300_1800_0002_0003", "error"], ["0300_1800_0003_0003", "warning"],
    ["0300_1800_0004_0003", "info"], ["0300_1800_0009_0003", "error"],
  ], "unknown levels fail toward error; repeats are listed once");
  for (const problem of problems) assert.match(problem.message, /\S/);
});

test("HMS text follows the printer's own table, falls back to the shared text, and hides what Bambu hides", () => {
  const [hex, texts] = Object.entries(HMS_MESSAGES).find(([, value]) => typeof value === "object" && Object.keys(value).some(key => key !== "*"));
  const prefix = Object.keys(texts).find(key => key !== "*");
  const entry = { attr: parseInt(hex.slice(0, 8), 16), code: parseInt(hex.slice(8), 16) };
  assert.equal(progress({ gcode_state: "IDLE", hms: [entry] }, { serial: `${prefix}TEST` }).problems[0].message, texts[prefix]);
  assert.equal(progress({ gcode_state: "IDLE", hms: [entry] }, { serial: "01PTEST" }).problems[0].message, texts["*"], "a P1S has no bundled table");
  // X2D and P2S list 0500-0600-0002-0070 (and P2S lists 0500-0200-0003-000A) without text; Bambu never shows them as faults.
  const hidden = progress({ gcode_state: "IDLE", hms: [{ attr: 0x05000600, code: 0x00020070 }] }, { serial: "20PTEST", model: "x2d" }).problems[0];
  assert.equal(hidden.code, "0500_0600_0002_0070");
  assert.equal(hidden.severity, "info");
  const p2sHidden = progress({ gcode_state: "IDLE", hms: [{ attr: 0x05000600, code: 0x00020070 }, { attr: 0x05000200, code: 0x0003000a }] }, { serial: "22ETEST", model: "p2s" }).problems;
  assert.deepEqual(p2sHidden.map((p) => [p.code, p.severity]), [["0500_0600_0002_0070", "info"], ["0500_0200_0003_000A", "info"]]);
  // Unknown codes and malformed entries are still reported.
  const unknown = progress({ gcode_state: "IDLE", hms: [{ attr: 0x7f7f7f7f, code: 0x00027f7f }, { attr: "x" }] }).problems;
  assert.equal(unknown[0].code, "7F7F_7F7F_0002_7F7F");
  assert.match(unknown[0].message, new RegExp(`no description.*|${HMS_MESSAGES_SOURCE.studioTag}`));
  assert.equal(unknown[1].code, "HMS_MALFORMED");
});

test("print_error becomes 8-digit hex with Bambu's device_error text", () => {
  const [code, text] = Object.entries(PRINT_ERROR_MESSAGES).find(([key, value]) => typeof value === "string" && key !== "0300400C");
  const problem = progress({ gcode_state: "PAUSE", subtask_name: "a", print_error: parseInt(code, 16) }).problems[0];
  assert.deepEqual(problem, { code, severity: "error", message: text });
  assert.equal(progress({ gcode_state: "PAUSE", subtask_name: "a", print_error: 0x500 }).problems[0].code, "00000500");
  assert.deepEqual(progress({ gcode_state: "PAUSE", print_error: 0 }).problems, []);
  assert.equal(PRINT_ERROR_MESSAGES["0300400C"], "The task was canceled.");
});

test("temperatures, chamber sensor and active filament", () => {
  const ams = { tray_now: "1", ams: [
    { id: "0", tray: [{ id: "0", tray_type: "PLA", tray_color: "000000FF" }, { id: "1", tray_type: "PLA", tray_color: "fec600ff" }] },
    { id: "1", tray: [{ id: "0" }, { id: "1" }, { id: "2", tray_type: "PETG", tray_color: "77EDD780" }] },
  ] };
  const p1s = progress({ gcode_state: "IDLE", nozzle_temper: 25.40625, nozzle_target_temper: 0, bed_temper: 21.9, bed_target_temper: 0, chamber_temper: 5, ams });
  assert.deepEqual(p1s.temps, { nozzle: { actual: 25.4, target: 0 }, bed: { actual: 21.9, target: 0 } }, "P1S reports a constant chamber value, so it is omitted");
  assert.deepEqual(p1s.activeFilament, { slot: "1", label: "A2", material: "PLA", color: "#FEC600" });
  assert.deepEqual(progress({ gcode_state: "IDLE", ams: { ...ams, tray_now: "6" } }).activeFilament, { slot: "6", label: "B3", material: "PETG", color: "#77EDD7" });
  assert.deepEqual(progress({ gcode_state: "IDLE", ams: { tray_now: "254" }, vt_tray: { id: "254", tray_type: "PETG", tray_color: "FFFFFFFF" } }).activeFilament,
    { slot: "ext", label: "External", material: "PETG", color: "#FFFFFF" });
  assert.deepEqual(progress({ gcode_state: "IDLE", ams: { tray_now: "254" }, vt_tray: { tray_type: "", tray_color: "FFFFFF00" } }).activeFilament, { slot: "ext" });
  assert.equal(progress({ gcode_state: "IDLE", ams: { tray_now: "255" } }).activeFilament, undefined);
  assert.equal(progress({ gcode_state: "IDLE", chamber_temper: 31.25 }, { model: "x1c" }).temps.chamber, 31.3);
  assert.equal(progress({ gcode_state: "IDLE", device: { ctc: { info: { temp: 3932186 } } } }, { model: "h2d" }).temps.chamber, 26);
  assert.equal(progress({ gcode_state: "IDLE" }).temps, undefined);
});

test("an unreachable printer is offline with no job and no problems", () => {
  const result = offlineProgress(Date.UTC(2026, 10, 1));
  validate(PRINT_PROGRESS_OUTPUT_SCHEMA, result);
  assert.deepEqual(result, { contract: "counterpart/1", observedAt: "2026-11-01T00:00:00.000Z", state: "offline", problems: [] });
});

test("printer info reports the camera transport and controls for each model without printer traffic", () => {
  const server = { name: "bambu-printer-mcp", version: "9.9.9" };
  const cases = [["p1s", "P1S", "bambu-tcp", true], ["a1mini", "A1 Mini", "bambu-tcp", true], ["x1c", "X1C", "rtsp", true],
    ["h2dpro", "H2D Pro", "rtsp", true], ["x2d", "X2D", "rtsp", false], ["h3c", "H3C", "rtsp", false], [undefined, undefined, "none", true]];
  for (const [model, display, camera, gcode] of cases) {
    const info = bambuPrinterInfo({ server, host: "192.0.2.10", serial: "01PTEST", model });
    validate(PRINTER_INFO_OUTPUT_SCHEMA, info);
    assert.equal(info.contract, "counterpart/1");
    assert.deepEqual(info.server, server);
    assert.equal(info.printer.kind, "bambu");
    assert.equal(info.printer.model, display);
    // The model with its maker, as Bambu names it; nothing is composed when the model is unknown (Counterpart #698).
    assert.equal(info.printer.displayName, display && `Bambu Lab ${display}`);
    assert.equal(info.printer.host, "192.0.2.10");
    assert.equal(info.capabilities.camera, camera);
    assert.equal(info.capabilities.gcode, gcode);
    assert.deepEqual([info.capabilities.progress, info.capabilities.layers, info.capabilities.pause, info.capabilities.resume, info.capabilities.cancel, info.capabilities.print3mf, info.capabilities.filaments],
      [true, true, true, true, true, true, "ams"]);
    assert.deepEqual(info.capabilities.slicing, { supports: true, copies: true, orient: true }, "Bambu Studio's CLI takes all three");
  }
  // The capability follows the backend: remote orca-slicer-api makes no copies; PrusaSlicer, Slic3r and Cura take none.
  assert.deepEqual(bambuPrinterInfo({ server, host: "h", slicerType: "orca-slicer-api" }).capabilities.slicing, { supports: true, copies: false, orient: true });
  for (const slicerType of ["prusaslicer", "slic3r", "cura"]) {
    assert.deepEqual(bambuPrinterInfo({ server, host: "h", slicerType }).capabilities.slicing, { supports: false, copies: false, orient: false }, slicerType);
  }
  assert.deepEqual(bambuPrinterInfo({ server, host: "h", slicerType: "orcaslicer" }).capabilities.slicing, { supports: true, copies: true, orient: true });
  assert.equal(bambuPrinterInfo({ server, host: "h", serial: "" }).printer.serial, undefined);
  assert.equal(bambuPrinterInfo({ server, host: "h", model: "a printer nobody makes" }).printer.displayName, undefined);
});

test("the self-check judges installed versions against package.json's exact pins, ^ and ~ ranges", async () => {
  const { meetsDeclared } = await import("../dist/counterpart/self-check.js");
  for (const [version, declared, meets] of [["3.22.21", "3.22.21", true], ["3.22.22", "3.22.21", false], ["1.32.2", "^1.32.2", true], ["1.40.0", "^1.32.2", true],
    ["1.10.0", "^1.32.2", false], ["2.0.0", "^1.32.2", false], ["0.173.1", "^0.173.0", true], ["0.174.0", "^0.173.0", false], ["16.3.9", "~16.3.1", true],
    ["16.4.0", "~16.3.1", false], ["3.22.21-beta.1", "3.22.21", false], ["4.6.8-rc.0", "^4.6.7", false], ["1.0.0", ">=1", undefined]]) assert.equal(meetsDeclared(version, declared), meets, `${version} ${declared}`);
});

// A form the check cannot judge is reported, never passed (Muse P2 on #156/#110).
test("the self-check fails a dependency whose declared version it cannot judge", async () => {
  const { versionProblem } = await import("../dist/counterpart/self-check.js");
  assert.equal(versionProblem("dep", "1.40.0", "^1.32.2"), undefined);
  assert.match(versionProblem("dep", "1.10.0", "^1.32.2"), /needs dep \^1\.32\.2; 1\.10\.0 is installed/);
  for (const declared of [">=1.0.0", "*", "1.x", "^1.2", "latest", "npm:other@1.0.0"]) {
    assert.match(versionProblem("dep", "1.0.0", declared) ?? "", /cannot judge/, declared);
  }
  assert.match(versionProblem("dep", undefined, "^1.0.0"), /an unknown version/);
});

function boxStl(min, max) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const buffer = Buffer.alloc(84 + t.length * 50);
  buffer.writeUInt32LE(t.length, 80);
  t.forEach((triangle, index) => {
    let offset = 84 + index * 50 + 12;
    for (const vertex of triangle) for (const value of v[vertex]) { buffer.writeFloatLE(value, offset); offset += 4; }
  });
  return buffer;
}

function parts(t) {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "counterpart-3mf-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const base = path.join(directory, "base.stl"), top = path.join(directory, "top.stl"), side = path.join(directory, "side.stl");
  fs.writeFileSync(base, boxStl([-10, -10, 5], [10, 10, 15]));
  fs.writeFileSync(top, boxStl([-5, -5, 15], [5, 5, 20]));
  fs.writeFileSync(side, boxStl([10, -2.5, 5], [12.25, 2.5, 7.5]));
  return { directory, base, top, side };
}

async function readModel(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  return { model: await zip.file("3D/3dmodel.model").async("string"), settings: await zip.file("Metadata/model_settings.config").async("string"), names: Object.keys(zip.files) };
}

test("counterpart_make_3mf writes one assembly with one part per STL and each part's filament", async t => {
  const f = parts(t);
  const out = path.join(f.directory, "assembly.3mf");
  const result = await makeCounterpart3mf({ out_path: out, parts: [{ stl_path: f.base, name: "Body" }, { stl_path: f.top, name: "Lid & <cap>" }, { stl_path: f.side, name: "Tab", filament: 2 }] });
  validate(MAKE_3MF_OUTPUT_SCHEMA, result);
  assert.deepEqual(result, { contract: "counterpart/1", path: fs.realpathSync(out), objects: 1, filaments: 2, parts: [
    { name: "Body", stl_path: f.base, filament: 1, triangles: 12 }, { name: "Lid & <cap>", stl_path: f.top, filament: 2, triangles: 12 }, { name: "Tab", stl_path: f.side, filament: 2, triangles: 12 }] });
  const { model, settings, names } = await readModel(out);
  assert.deepEqual(names.filter(name => !name.endsWith("/")).sort(), ["3D/3dmodel.model", "Metadata/model_settings.config", "[Content_Types].xml", "_rels/.rels"]);
  // Object count: three mesh parts, one assembly referencing them, one build item.
  assert.equal((model.match(/<mesh>/g) ?? []).length, 3);
  assert.equal((model.match(/<component objectid="\d+"\/>/g) ?? []).length, 3);
  assert.equal((model.match(/<item /g) ?? []).length, 1);
  assert.match(model, /<object id="4" type="model">\s*<components>/);
  assert.match(model, /<item objectid="4" /);
  // Meshes are indexed: eight shared vertices per box, never a triangle soup.
  assert.equal((model.match(/<vertex /g) ?? []).length, 24);
  assert.equal((settings.match(/<part id="\d" subtype="normal_part">/g) ?? []).length, 3);
  assert.deepEqual([...settings.matchAll(/<part id="(\d)"[\s\S]*?key="name" value="([^"]*)"[\s\S]*?key="extruder" value="(\d+)"/g)].map(match => match.slice(1)),
    [["1", "Body", "1"], ["2", "Lid &amp; &lt;cap&gt;", "2"], ["3", "Tab", "2"]]);
});

test("counterpart_make_3mf keeps parts' relative positions with one shared plate transform", async t => {
  const f = parts(t);
  const out = path.join(f.directory, "assembly.3mf");
  await makeCounterpart3mf({ out_path: out, parts: [{ stl_path: f.base, name: "Body" }, { stl_path: f.side, name: "Tab" }] });
  const { model } = await readModel(out);
  // Exact source coordinates, including a non-integer one.
  assert.match(model, /<vertex x="12\.25" y="-2\.5" z="7\.5"\/>/);
  assert.match(model, /<vertex x="-10" y="-10" z="5"\/>/);
  // Footprint x -10..12.25 and y -10..10 centred on the default 256 mm plate; the lowest point (z 5) on the bed.
  const transform = /<item objectid="3" transform="([^"]+)"/.exec(model)[1].split(" ").map(Number);
  assert.deepEqual(transform, [1, 0, 0, 0, 1, 0, 0, 0, 1, 128 - 1.125, 128, -5]);
});

test("Print Together keeps independent STL origins, scale and spool groups on one H3C plate", async t => {
  const f = parts(t);
  const {client, tools} = await server(t, {BAMBU_MODEL:"h3c", BAMBU_SERIAL:"32XFIXTURE"});
  const info = (await client.callTool({name:"counterpart_printer_info",arguments:{configured_only:true}})).structuredContent;
  assert.equal(info.capabilities.plateLayout,true);
  assert.equal(info.capabilities.plateFilamentLimit,9);
  assert.deepEqual(tools.find(tool => tool.name === "counterpart_make_3mf").inputSchema.properties.layout.enum, ["assembly","plate"]);
  const out = path.join(f.directory,"plate.3mf");
  const files = [f.top, f.base, f.side];
  const before = files.map(file => fs.readFileSync(file));
  const input = files.map((stl_path,i) => ({stl_path, name:["Clip", "Brown & blue", "Foot"][i], filament:[1,2,1][i]}));
  const made = await client.callTool({name:"counterpart_make_3mf",arguments:{out_path:out, layout:"plate", parts:input}});
  assert.ok(!made.isError, made.content[0].text);
  assert.equal(made.structuredContent.objects,3);
  assert.equal(made.structuredContent.filaments,2);
  assert.deepEqual(made.structuredContent.parts.map(({triangles,...p}) => p), input);
  const {model} = await readModel(out);
  const translations = [...model.matchAll(/<item objectid="(\d+)" transform="([^"]+)"/g)].map(([,id,matrix],i) => {
    assert.equal(Number(id),i+4);
    const values = matrix.split(" ").map(Number);
    assert.deepEqual(values.slice(0,9), [1,0,0,0,1,0,0,0,1]);
    return values.slice(9);
  });
  assert.equal(translations.length,3);
  const boxes = translations.map(([x,y,z],i) => {
    const [x0,y0,z0,w,d] = [[-5,-5,15,10,10],[-10,-10,5,20,20],[10,-2.5,5,2.25,5]][i];
    assert.equal(z+z0,0);
    const b = {left:x+x0, front:y+y0, right:x+x0+w, back:y+y0+d};
    assert.ok(b.left >= 6 && b.front >= 6 && b.right <= 324 && b.back <= 314);
    return b;
  });
  for (const [i,a] of boxes.entries()) for (const b of boxes.slice(i+1))
    assert.ok(a.right+8 <= b.left || b.right+8 <= a.left || a.back+8 <= b.front || b.back+8 <= a.front);
  const read = (await client.callTool({name:"list_3mf_plates",arguments:{three_mf_path:out}})).structuredContent;
  assert.equal(read.plate_count,1);
  assert.deepEqual(read.plates[0].parts.map(p => [p.name,p.filament]),input.map(p => [p.name,p.filament]));
  assert.deepEqual(read.plates[0].build_items,[0,1,2]);
  assert.deepEqual(read.plates[0].filaments.map(p=>p.index),[1,2]);
  assert.deepEqual(files.map(file => fs.readFileSync(file)),before);
});

test("Print Together handles nine independent tools and shared groups. An unsafe or impossible layout writes nothing",async t=>{
  const f=parts(t);
  const item={stl_path:f.base,name:"Box"};
  const out_path=path.join(f.directory,"rejected.3mf");
  const attempt=(parts,model="h3c")=>makeCounterpart3mf({out_path,layout:"plate",parts},model);
  await assert.rejects(attempt([item,item],"p3c"), /configured printable Bambu Lab/);
  await assert.rejects(attempt([item,item],""), /configured printable Bambu Lab/);
  const p1sOut = path.join(f.directory, "p1s-plate.3mf");
  const p1sPlate = await makeCounterpart3mf({out_path:p1sOut,layout:"plate",parts:[item,{...item,filament:2}]}, "p1s");
  assert.equal(p1sPlate.objects, 2);
  const p1sModel = (await readModel(p1sOut)).model;
  for (const match of p1sModel.matchAll(/<item objectid="\d+" transform="([^"]+)"/g)) {
    const x = Number(match[1].split(" ")[9]);
    assert.ok(x >= 18 + 6, `P1S plate keeps clear of 18 mm front-left exclude strip plus margin (got x=${x})`);
  }
  await assert.rejects(attempt([item]), /two projects/);
  await assert.rejects(attempt([item,{...item,filament:3}]), /gaps/);
  await assert.rejects(attempt(Array(10).fill(item)), /nine docks/);
  await assert.rejects(attempt(Array(65).fill({...item,filament:1})), /64/);
  for (const [dimensions,failure] of [[[0,10,10],/three-dimensional/],[[325,10,10],/too large/],[[10,10,326],/too large/],[[310,300,5],/full size/]]) {
    fs.writeFileSync(f.top,boxStl([0,0,0],dimensions));
    await assert.rejects(attempt([item,{...item,stl_path:f.top}]),failure);
    assert.equal(fs.existsSync(out_path),false);
  }
  const many=Array.from({length:64},(_,i)=>({...item,name:"Part "+i,filament:i%9+1}));
  const result=await attempt(many);
  assert.equal(result.filaments,9);
  const {model}=await readModel(out_path);
  const transforms=[...model.matchAll(/<item objectid="\d+" transform="([^"]+)"/g)].map(m=>m[1].split(" ").map(Number).slice(9));
  assert.equal(transforms.length,64);
  for(const [i,[x,y,z]] of transforms.entries()){
    assert.ok(x>=16 && x<=314 && y>=16 && y<=304 && z===-5);
    for(const [xx,yy] of transforms.slice(i+1)) assert.ok(Math.abs(xx-x)>=28 || Math.abs(yy-y)>=28);
  }
  await assert.rejects(attempt(many),/already exists/);
});

test("design context keeps configured limits offline without exposing host, serial or a fictitious loaded inventory", async t => {
  const { client } = await server(t,{BAMBU_MODEL:"a1mini",BAMBU_SERIAL:"030FIXTURE",MCP_HTTP_JSON_RESPONSE:"0"});
  const result = await client.callTool({name:"counterpart_design_context",arguments:{configured_only:true}});
  assert.equal(result.structuredContent.inventory,"unknown");
  assert.equal(result.structuredContent.model,"A1 Mini");
  assert.deepEqual(result.structuredContent.volumeMm,[180,180,180]);
  assert.equal(result.structuredContent.maxC.bed,80);
  assert.doesNotMatch(result.content[0].text,/030FIXTURE|printer-secret|127\.0\.0\.1|loaded|tools/);
  const info = (await client.callTool({name:"counterpart_printer_info",arguments:{}})).structuredContent;
  assert.equal(info.capabilities.plateLayout, true);
  assert.equal(info.capabilities.plateFilamentLimit, undefined);
});

test("design context bounds unreachable live reads and still returns configured volume and thermal limits", async t => {
  const { client } = await server(t, {
    BAMBU_MODEL: "p1s",
    BAMBU_SERIAL: "01PFIXTURE",
    PRINTER_HOST: "192.0.2.1",
    BAMBU_TOKEN: "test-token",
    DESIGN_CONTEXT_LIVE_MS: "250",
    MCP_HTTP_JSON_RESPONSE: "0",
  });
  const started = Date.now();
  const result = await client.callTool({ name: "counterpart_design_context", arguments: {} });
  const elapsed = Date.now() - started;
  assert.ok(!result.isError, result.content?.[0]?.text);
  assert.ok(elapsed < 2500, `expected bounded live fallback, took ${elapsed}ms`);
  assert.equal(result.structuredContent.inventory, "unknown");
  assert.equal(result.structuredContent.model, "P1S");
  assert.deepEqual(result.structuredContent.volumeMm, [256, 256, 256]);
  assert.equal(result.structuredContent.maxC.nozzle, 300);
  assert.equal(result.structuredContent.maxC.bed, 100);
});

test("H3C unsliced proposal never reuses an assigned tray for painted slots", async () => {
  const { proposeFilaments } = await import("../dist/counterpart/filaments.js");
  const trays = [
    { slot: 28, label: "Dock 1", name: "Black PLA", colour: "#000000", material: "PLA", filamentId: "GFA00", feed: "ams", sliceable: true, profile: "/p.json" },
    { slot: 29, label: "Dock 2", name: "White PLA", colour: "#FFFFFF", material: "PLA", filamentId: "GFA00", feed: "ams", sliceable: true, profile: "/p.json" },
  ];
  const distinct = proposeFilaments({
    trays, printerModel: "h3c",
    filaments: [{ index: 1, name: "Body", colour: "#000000", material: "PLA" }],
    painted: [{ index: 2, colour: "#000000", material: "PLA" }],
  });
  assert.equal(distinct.problems.length, 0);
  assert.deepEqual(distinct.mapping, [{ index: 1, slot: 28 }, { index: 2, slot: 29 }]);

  const shortage = proposeFilaments({
    trays: [trays[0]], printerModel: "h3c",
    filaments: [{ index: 1, name: "Body", colour: "#000000", material: "PLA" }],
    painted: [{ index: 2, colour: "#000000", material: "PLA" }],
  });
  assert.equal(shortage.mapping, undefined);
  assert.equal(shortage.problems[0]?.code, "insufficient-spools");

  const unusedPainted = proposeFilaments({
    trays, printerModel: "h3c",
    filaments: [{ index: 1, name: "Body", colour: "#000000", material: "PLA" }],
    painted: [
      { index: 2, colour: "#FFFFFF", material: "PLA", prints: false },
      { index: 3, colour: "#FFFFFF", material: "PLA", prints: true },
    ],
  });
  assert.equal(unusedPainted.problems.length, 0);
  assert.deepEqual(unusedPainted.mapping?.find(row => row.index === 1), { index: 1, slot: 28 });
  assert.deepEqual(unusedPainted.mapping?.find(row => row.index === 3), { index: 3, slot: 29 });
});

test("counterpart_make_3mf refuses overwrites, missing directories, bad parts and unknown arguments", async t => {
  const f = parts(t);
  const existing = path.join(f.directory, "existing.3mf");
  fs.writeFileSync(existing, "keep");
  const part = { stl_path: f.base, name: "Body" };
  await assert.rejects(makeCounterpart3mf({ out_path: existing, parts: [part] }), /already exists/);
  assert.equal(fs.readFileSync(existing, "utf8"), "keep");
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "missing", "a.3mf"), parts: [part] }), /parent directory/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.stl"), parts: [part] }), /\.3mf/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [] }), /1 to 64/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [{ ...part, filament: 0 }] }), /filament/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [{ ...part, colour: "red" }] }), /accepts only/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [{ stl_path: f.base }] }), /name/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [part], arrange: true }), /accepts only/);
  const broken = path.join(f.directory, "broken.stl");
  fs.writeFileSync(broken, Buffer.alloc(84));
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [{ stl_path: broken, name: "Broken" }] }), /no valid finite triangle mesh/);
  await assert.rejects(makeCounterpart3mf({ out_path: path.join(f.directory, "a.3mf"), parts: [{ stl_path: path.join(f.directory, "none.stl"), name: "None" }] }), /does not exist/);
  assert.deepEqual(fs.readdirSync(f.directory).filter(name => name.endsWith(".3mf")).sort(), ["existing.3mf"], "nothing is left behind");
});

async function server(t, env = {}, files = {}) {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "counterpart-mcp-"));
  for (const [name, { text, mode }] of Object.entries(files)) fs.writeFileSync(path.join(directory, name), text, { mode });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(root, "dist/index.js")],
    cwd: directory,
    env: { ...process.env, MCP_TRANSPORT: "stdio", BAMBU_MODEL: "p1s", BAMBU_PRINTER_MODEL: "", PRINTER_HOST: "127.0.0.1", BAMBU_PRINTER_HOST: "",
      BAMBU_SERIAL: "01PTESTSERIAL", BAMBU_PRINTER_SERIAL: "", BAMBU_TOKEN: "printer-secret-never-returned", ...env },
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "counterpart-tests", version: "1" });
  t.after(async () => { await client.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  await client.connect(transport);
  // Listing caches each outputSchema, so callTool below validates structuredContent like the companion does.
  const { tools } = await client.listTools();
  return { client, tools, directory };
}

test("per-filament nozzles require a supported H3C Studio project with complete choices", async t => {
  const f = parts(t);
  const file = path.join(f.directory, "model.3mf");
  await makeCounterpart3mf({out_path:file, parts:[{stl_path:f.base,name:"Body"},{stl_path:f.top,name:"Lid",filament:2}]});
  const {client} = await server(t, {SLICER_TYPE:"bambustudio", SLICER_PATH:process.execPath, BAMBU_MODEL:"h3c"});
  const nozzle = {diameter:0.2,flow:"standard"};
  const args = {stl_path:file, filament_nozzles:[nozzle,nozzle], use_printer_filaments:false};
  for (const [change,reason] of [
    [{stl_path:f.base}, /H3C 3MF/],
    [{nozzle_volume_type:"Standard"}, /either filament_nozzles/],
    [{filament_nozzles:[{...nozzle,flow:"high_flow"}]}, /Use Standard/],
    [{}, /compatible filament profile/],
    [{load_filaments:"a;b;c"}, /one profile per H3C/],
    [{load_filaments:"a",slice_plate:0}, /Select one H3C plate/],
  ]) {
    const result = await client.callTool({name:"slice_stl",arguments:{...args,...change}});
    assert.ok(result.isError);
    assert.match(result.content[0].text,reason);
  }
});

const studio = process.env.H3C_STUDIO_EXECUTABLE;
test("Studio slices two joined parts of one assembly with different H3C diameters and flows", {skip:!studio}, async t => {
  const f = parts(t);
  const file = path.join(f.directory,"joined.3mf");
  await makeCounterpart3mf({out_path:file,parts:[
    {stl_path:f.base,name:"Base"},{stl_path:f.side,name:"Fine tab",filament:2},
  ]});
  // Studio itself creates bamboo_model directly under the OS temporary directory.
  const scratch = trackedMkdtempSync(path.join(os.tmpdir(),"counterpart-studio-"));
  const {client} = await server(t, {SLICER_TYPE:"bambustudio",SLICER_PATH:studio,BAMBU_MODEL:"h3c",BAMBU_SERIAL:"32XTEST",
    TMPDIR:scratch, TMP:scratch, TEMP:scratch, HOME:scratch, BAMBU_PROFILES_ROOT:""});
  t.after(() => fs.rmSync(scratch,{recursive:true,force:true}));
  const profiles = path.resolve(path.dirname(studio),"../Resources/profiles/BBL/filament");
  const files = ["0.6","0.2"].map(size=>path.join(profiles,"Bambu PLA Basic @BBL H3C "+size+" nozzle.json"));
  const args = {stl_path:file, filament_nozzles:[{diameter:0.6,flow:"high_flow"},{diameter:0.2,flow:"standard"}],
    nozzle_diameter:"0.4",load_filaments:files.join(";"),use_printer_filaments:false};
  const result = await client.callTool({name:"slice_stl",arguments:args});
  assert.ok(!result.isError,result.content[0].text);
  const zip = await JSZip.loadAsync(fs.readFileSync(result.structuredContent.path));
  const info = await zip.file("Metadata/slice_info.config").async("string");
  assert.match(info,/<filament id="1"[^>]*group_id="0" nozzle_diameter="0.60" volume_type="High Flow"/);
  assert.match(info,/<filament id="2"[^>]*group_id="1" nozzle_diameter="0.20" volume_type="Standard"/);
  const gcode = await zip.file("Metadata/plate_1.gcode").async("string");
  assert.match(gcode,/^T0$/m);
  assert.match(gcode,/^T1$/m);
  for (const nozzle_diameter of ["0.2", "0.4"]) {
    const detail = await client.callTool({name:"slice_stl",arguments:{...args,nozzle_diameter,quality:"draft"}});
    assert.ok(!detail.isError,detail.content[0].text);
    const detailZip = await JSZip.loadAsync(fs.readFileSync(detail.structuredContent.path));
    const detailGcode = await detailZip.file("Metadata/plate_1.gcode").async("string");
    assert.equal(detailGcode.match(/^; layer_height = (.*)$/m)?.[1].trim(),"0.14");
  }
  const single = await client.callTool({name:"slice_stl",arguments:{...args,stl_path:f.base,nozzle_diameter:"0.6",
    filament_nozzles:args.filament_nozzles.slice(0,1),load_filaments:files[0]}});
  assert.ok(!single.isError,single.content[0].text);
  const singleZip = await JSZip.loadAsync(fs.readFileSync(single.structuredContent.path));
  assert.match(await singleZip.file("Metadata/slice_info.config").async("string"),
    /<filament id="1"[^>]*group_id="0" nozzle_diameter="0.60" volume_type="High Flow"/);
  const incompatible = await client.callTool({name:"slice_stl",arguments:{...args,load_filaments:files.reverse().join(";")}});
  assert.ok(incompatible.isError);
  assert.match(incompatible.content[0].text,/compatible/);
});

test("Studio slices 2.85 mm TPU 75A on the TPU285 hotend, alone and beside a Standard body, and 85A on a 1.75 mm one", {skip:!studio}, async t => {
  const f = parts(t);
  const scratch = trackedMkdtempSync(path.join(os.tmpdir(),"counterpart-studio-"));
  const {client} = await server(t, {SLICER_TYPE:"bambustudio",SLICER_PATH:studio,BAMBU_MODEL:"h3c",BAMBU_SERIAL:"32XTEST",
    TMPDIR:scratch, TMP:scratch, TEMP:scratch, HOME:scratch, BAMBU_PROFILES_ROOT:""});
  t.after(() => fs.rmSync(scratch,{recursive:true,force:true}));
  const profiles = path.resolve(path.dirname(studio),"../Resources/profiles/BBL/filament");
  const profile = name => path.join(profiles,name+".json");
  const [soft, firm, body] = ["Bambu TPU 75A(2.85mm) @BBL H3C","Bambu TPU 85A @BBL H3C","Bambu PETG Basic @BBL H3C"].map(profile);
  const tpu285 = {diameter:0.4,flow:"tpu285"}, standard = {diameter:0.4,flow:"standard"};
  const joined = path.join(f.directory,"tpu.3mf");
  await makeCounterpart3mf({out_path:joined,parts:[{stl_path:f.base,name:"Body"},{stl_path:f.side,name:"Contact",filament:2}]});
  const slice = async (stl_path, load_filaments, filament_nozzles, nozzle_diameter = "0.4") => {
    const result = await client.callTool({name:"slice_stl",arguments:{stl_path,load_filaments,nozzle_diameter,use_printer_filaments:false,...(filament_nozzles && {filament_nozzles})}});
    if (result.isError) return {refused:result.content[0].text};
    const zip = await JSZip.loadAsync(fs.readFileSync(result.structuredContent.path));
    const gcode = await zip.file("Metadata/plate_1.gcode").async("string");
    return {info:await zip.file("Metadata/slice_info.config").async("string"),
      header:Object.fromEntries([...gcode.matchAll(/^; ([a-z_]+) = (.*)$/gm)].map(([,key,value])=>[key,value.trim()]))};
  };
  const alone = await slice(f.side, soft, [tpu285]);
  assert.match(alone.info,/<filament id="1" tray_info_idx="GFU06"[^>]*nozzle_diameter="0.40" volume_type="TPU285"/);
  assert.deepEqual(["nozzle_volume_type","filament_volume_map","filament_diameter","print_extruder_variant"].map(key=>alone.header[key]),
    ["TPU285","4","2.85",'"Direct Drive TPU285"']);
  const beside = await slice(joined, [body,soft].join(";"), [standard,tpu285]);
  assert.match(beside.info,/<filament id="1"[^>]*volume_type="Standard"/);
  assert.match(beside.info,/<filament id="2" tray_info_idx="GFU06"[^>]*volume_type="TPU285"/);
  const wide = await slice(f.side, profile("Bambu TPU 75A(2.85mm) @BBL H3C 0.6 nozzle"), [{...tpu285,diameter:0.6}], "0.6");
  assert.match(wide.info,/nozzle_diameter="0.60" volume_type="TPU285"/);
  const ordinary = await slice(f.side, firm, [standard]);
  assert.match(ordinary.info,/<filament id="1" tray_info_idx="GFU04"[^>]*volume_type="Standard"/);
  assert.equal(ordinary.header.filament_diameter,"1.75");
  for (const nozzles of [undefined,[standard]]) assert.match((await slice(f.side, soft, nozzles)).refused,/2\.85 mm TPU.*tpu285/);
  assert.match((await slice(f.side, firm, [tpu285])).refused,/1\.75 mm filament/);
});

test("counterpart tools declare outputSchemas and return structuredContent with the same JSON as text", async t => {
  const { client, tools } = await server(t, { MCP_HTTP_JSON_RESPONSE: "0" });
  for (const [name, schema] of [["counterpart_printer_info", PRINTER_INFO_OUTPUT_SCHEMA], ["counterpart_print_progress", PRINT_PROGRESS_OUTPUT_SCHEMA], ["counterpart_make_3mf", MAKE_3MF_OUTPUT_SCHEMA]]) {
    assert.deepEqual(tools.find(tool => tool.name === name)?.outputSchema, JSON.parse(JSON.stringify(schema)), name);
  }
  const slice = tools.find(tool => tool.name === "slice_stl").inputSchema.properties;
  assert.deepEqual([slice.layer_height.type, slice.wall_loops.type, slice.sparse_infill_density.type], ["number", "integer", "string"]);
  // structuredContent is required even with JSON responses turned off.
  const info = await client.callTool({ name: "counterpart_printer_info", arguments: {} });
  assert.equal(info.isError, undefined);
  assert.deepEqual(JSON.parse(info.content[0].text), info.structuredContent);
  assert.equal(tools.find(tool => tool.name === "counterpart_printer_info").inputSchema.properties.configured_only.type, "boolean");
  const installed = await client.callTool({ name: "counterpart_printer_info", arguments: { configured_only: true } });
  assert.deepEqual(installed.structuredContent, info.structuredContent);
  assert.equal(info.structuredContent.printer.model, "P1S");
  assert.equal(info.structuredContent.printer.displayName, "Bambu Lab P1S");
  assert.equal(info.structuredContent.printer.serial, "01PTESTSERIAL");
  assert.equal(info.structuredContent.server.version, JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version);
  assert.doesNotMatch(info.content[0].text, /printer-secret/);
});

// What auto-update reads (Counterpart #644): package.json's counterpart field before downloading, then the
// initialize version and counterpart_self_check from the updated server.
test("package.json's counterpart field names the contract, one sentence of notes and the auto-update choice", () => {
  const { counterpart } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(counterpart).sort(), ["autoUpdate", "contract", "notes"]);
  assert.equal(counterpart.contract, "counterpart/1");
  assert.equal(typeof counterpart.autoUpdate, "boolean");
  assert.match(counterpart.notes, /^[A-Z][^\n]*[.!]$/);
  assert.equal(counterpart.notes.split(/[.!?](?:\s|$)/).filter(Boolean).length, 1, "one sentence");
});

test("counterpart_self_check reports each runtime dependency and the bambu-node patch, and the server's version is the package's", async t => {
  const { client, tools } = await server(t);
  const { version, dependencies } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(client.getServerVersion().version, version, "initialize reports the package version");
  assert.deepEqual(tools.find(tool => tool.name === "counterpart_self_check")?.outputSchema, JSON.parse(JSON.stringify(SELF_CHECK_OUTPUT_SCHEMA)));
  const result = await client.callTool({ name: "counterpart_self_check", arguments: {} });
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  const { contract, server: info, ok, checks } = result.structuredContent;
  assert.deepEqual([contract, info.version, ok], ["counterpart/1", version, true], JSON.stringify(checks.filter(check => !check.ok)));
  assert.deepEqual(checks.map(check => check.name), ["package", ...Object.keys(dependencies), "bambu-node patch"]);
  assert.ok(checks.every(check => check.ok));
  assert.equal(checks.find(check => check.name === "bambu-node").version, dependencies["bambu-node"], "the pinned version is the one loaded");
});

const NO_BRIDGE = { BAMBU_NETWORK_BRIDGE_COMMAND: undefined, FULU_BAMBU_NETWORK_BRIDGE_COMMAND: undefined, PJARCZAK_BAMBU_BRIDGE_COMMAND: undefined };

test("counterpart_diagnostics says accessCodeSet from every place this server reads the code, and never returns it", async t => {
  const code = "dummy-access-7731";
  // dotenv never overrides the environment, so the .env cases clear both names there.
  const unset = { BAMBU_TOKEN: undefined, BAMBU_PRINTER_ACCESS_TOKEN: undefined };
  const cases = [
    ["BAMBU_TOKEN in the environment", { BAMBU_TOKEN: code }, {}],
    ["BAMBU_PRINTER_ACCESS_TOKEN in the environment", { ...unset, BAMBU_PRINTER_ACCESS_TOKEN: code }, {}],
    ["BAMBU_TOKEN in .env", unset, { ".env": { text: `BAMBU_TOKEN=${code}\n`, mode: 0o600 } }],
    ["BAMBU_PRINTER_ACCESS_TOKEN in .env", unset, { ".env": { text: `BAMBU_PRINTER_ACCESS_TOKEN=${code}\n`, mode: 0o600 } }],
  ];
  for (const [label, env, files] of cases) {
    const { client } = await server(t, { ...NO_BRIDGE, ...env }, files);
    const bundle = (await client.callTool({ name: "counterpart_diagnostics", arguments: {} })).structuredContent;
    const printers = JSON.parse(bundle.files.find(file => file.name === "printers.json").content).printers;
    assert.deepEqual(printers.map(p => p.accessCodeSet), [true], label);
    assert.ok(!JSON.stringify(bundle).includes(code), `${label}: the code leaked`);
  }
  // A name this server does not read: false, a note that names it, and its value still redacted.
  const { client } = await server(t, { ...NO_BRIDGE, ...unset, BAMBU_PRINTER_ACCESS_CODE: code });
  const bundle = (await client.callTool({ name: "counterpart_diagnostics", arguments: {} })).structuredContent;
  assert.deepEqual(JSON.parse(bundle.files.find(file => file.name === "printers.json").content).printers.map(p => p.accessCodeSet), [false]);
  assert.ok(bundle.notes.some(note => /BAMBU_PRINTER_ACCESS_CODE is set, but this server reads the access code only from BAMBU_TOKEN/.test(note)), bundle.notes.join("\n"));
  assert.ok(!JSON.stringify(bundle).includes(code), "the unread code leaked");
});
const ROUTE_ENV = { ...NO_BRIDGE, BAMBU_DEFAULT_CONNECTION_MODE: undefined, BAMBU_DEFAULT_CONNECTION_TYPE: undefined };
const WITH_BRIDGE = { ...ROUTE_ENV, BAMBU_NETWORK_BRIDGE_COMMAND: "/usr/bin/true" };
const route = async (client, args = {}) => JSON.parse((await client.callTool({ name: "counterpart_print_route", arguments: args })).content[0].text);

test("counterpart_print_route reads the route and changes it in the running server and its .env", async t => {
  const dotenv = "# printer\nBAMBU_SERIAL=01PTESTSERIAL\nBAMBU_DEFAULT_CONNECTION_MODE=bambu_network\nBAMBU_DEFAULT_CONNECTION_TYPE=lan\nBAMBU_REQUIRE_X=1\n";
  const { client, directory } = await server(t, WITH_BRIDGE, { ".env": { text: dotenv, mode: 0o600 } });
  const read = await route(client);
  assert.deepEqual([read.route, read.mode, read.type, read.savedTo], ["lan", "bambu_network", "lan", null]);
  assert.deepEqual(read.choices, ["lan", "cloud", "developer"]);
  assert.deepEqual(read.options.map(option => [option.id, option.label, option.available]),
    [["lan", "Local network", true], ["cloud", "Bambu Cloud", true], ["developer", "Local network, Developer Mode", true], ["open_bamboo_networking", "Open Bamboo Networking", false]]);
  assert.match(read.options[0].controls, /authenticated connection.*Pause, Resume and Stop/);
  assert.match(read.options[2].controls, /Developer Mode/);

  const cloud = await route(client, { route: "cloud" });
  assert.deepEqual([cloud.route, cloud.mode, cloud.type], ["cloud", "bambu_network", "cloud"]);
  const file = path.join(fs.realpathSync(directory), ".env");
  assert.equal(fs.realpathSync(cloud.savedTo), file);
  assert.equal(fs.readFileSync(file, "utf8"), dotenv.replace("CONNECTION_TYPE=lan", "CONNECTION_TYPE=cloud"), "only the route line changes");
  assert.equal(fs.statSync(file).mode & 0o777, 0o600, "the file keeps its permissions");
  assert.equal((await route(client)).route, "cloud", "the running server uses the new route");

  // Developer Mode is the direct LAN route; choosing the local network again goes back through FULU.
  const developer = await route(client, { route: "developer" });
  assert.deepEqual([developer.route, developer.mode, developer.type], ["developer", "lan_mqtt_ftps", "lan"]);
  assert.match(fs.readFileSync(file, "utf8"), /BAMBU_DEFAULT_CONNECTION_MODE=lan_mqtt_ftps\nBAMBU_DEFAULT_CONNECTION_TYPE=lan/);
  assert.deepEqual([(await route(client, { route: "lan" })).mode, (await route(client)).type], ["bambu_network", "lan"]);
  assert.equal(fs.readFileSync(file, "utf8"), dotenv);
});

test("counterpart_print_route without FULU's bridge: only Developer Mode can be chosen, and no .env is created", async t => {
  const { client, directory } = await server(t, { ...ROUTE_ENV, BAMBU_DEFAULT_CONNECTION_MODE: "lan_mqtt_ftps" });
  const read = await route(client);
  assert.deepEqual([read.route, read.mode, read.type], ["developer", "lan_mqtt_ftps", "lan"]);
  assert.deepEqual(read.choices, ["developer"]);
  assert.match(read.options.find(option => option.id === "cloud").reason, /BAMBU_NETWORK_BRIDGE_COMMAND/);
  for (const unavailable of ["cloud", "lan"]) {
    const refused = await client.callTool({ name: "counterpart_print_route", arguments: { route: unavailable } });
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /isn't available here.*BAMBU_NETWORK_BRIDGE_COMMAND/);
  }
  assert.equal((await route(client)).mode, "lan_mqtt_ftps", "a refused change keeps the route");
  assert.equal(fs.existsSync(path.join(directory, ".env")), false);
  const refused = await client.callTool({ name: "counterpart_print_route", arguments: { route: "wifi" } });
  assert.equal(refused.isError, true);
});

test("H3C offers LAN, Cloud, and Developer routes with a bridge, and only Developer Mode without one", async t => {
  for (const env of [
    { ...WITH_BRIDGE, BAMBU_MODEL: "h3c", BAMBU_DEFAULT_CONNECTION_MODE: "bambu_native" },
    { ...WITH_BRIDGE, BAMBU_MODEL: "", BAMBU_PRINTER_MODEL: "", BAMBU_SERIAL: "32XTEST" },
  ]) {
    const { client } = await server(t, env);
    assert.deepEqual((await route(client)).choices, ["lan", "cloud", "developer"]);
    const cloud = await route(client, { route: "cloud" });
    assert.deepEqual([cloud.route, cloud.mode, cloud.type], ["cloud", "bambu_network", "cloud"]);
    const lan = await route(client, { route: "lan" });
    assert.deepEqual([lan.route, lan.mode, lan.type], ["lan", "bambu_network", "lan"]);
    const dev = await route(client, { route: "developer" });
    assert.deepEqual([dev.route, dev.mode, dev.type], ["developer", "lan_mqtt_ftps", "lan"]);
  }
  const { client: noBridge } = await server(t, { ...ROUTE_ENV, BAMBU_MODEL: "h3c", BAMBU_DEFAULT_CONNECTION_MODE: "bambu_native" });
  assert.deepEqual((await route(noBridge)).choices, ["developer"]);
  const refused = await noBridge.callTool({ name: "counterpart_print_route", arguments: { route: "cloud" } });
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /BAMBU_NETWORK_BRIDGE_COMMAND/);
});

test("counterpart_print_route keeps an X2D native setup as its local network", async t => {
  const { client } = await server(t, { ...ROUTE_ENV, BAMBU_MODEL: "x2d", BAMBU_DEFAULT_CONNECTION_MODE: "bambu_native" });
  const read = await route(client);
  assert.deepEqual([read.route, read.mode, read.type], ["lan", "bambu_native", "lan"]);
  assert.deepEqual(read.choices, ["lan", "developer"]);
  if (process.platform === "darwin") {
    assert.match(read.options.find(option => option.id === "lan").controls, /LAN Only and Developer Mode/);
  }
  assert.equal((await route(client, { route: "lan" })).mode, "bambu_native");
});

test("an X2D on its implicit native route can choose the local network, and comes back to native after Developer Mode", async t => {
  // Codex review on #99: the route tool used to pass the unresolved defaults, and Developer Mode overwrote native.
  for (const env of [{ ...ROUTE_ENV, BAMBU_MODEL: "x2d" }, { ...WITH_BRIDGE, BAMBU_MODEL: "x2d", BAMBU_DEFAULT_CONNECTION_MODE: "bambu_native" }]) {
    const { client } = await server(t, env);
    const read = await route(client);
    assert.deepEqual([read.route, read.mode], ["lan", "bambu_native"]);
    assert.equal((await route(client, { route: "lan" })).mode, "bambu_native");
    assert.equal((await route(client, { route: "developer" })).mode, "lan_mqtt_ftps");
    assert.ok((await route(client)).choices.includes("lan"), "the native local route is still offered");
    assert.equal((await route(client, { route: "lan" })).mode, "bambu_native", "and choosing it returns to native");
  }
});

test("counterpart errors are text only, so an MCP client's outputSchema check cannot hide them", async t => {
  const { client, directory } = await server(t);
  const result = await client.callTool({ name: "counterpart_make_3mf", arguments: { out_path: path.join(directory, "missing", "a.3mf"), parts: [{ stl_path: "x.stl", name: "x" }] } });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent, undefined);
  assert.match(result.content[0].text, /parent directory/);
  // Other tools keep their structured error for existing clients.
  const other = await client.callTool({ name: "lay_flat", arguments: {} });
  assert.equal(other.isError, true);
  assert.equal(other.structuredContent.status, "error");
});

test("lay_flat returns the STL path as its only text and says in structuredContent that it laid the model flat", async t => {
  const { client, directory } = await server(t);
  const input = path.join(directory, "standing.stl");
  fs.writeFileSync(input, boxStl([0, 0, 0], [2, 20, 30]));
  const result = await client.callTool({ name: "lay_flat", arguments: { stl_path: input } });
  assert.equal(result.isError, undefined);
  assert.equal(result.content.length, 1);
  assert.equal(result.content[0].text, result.structuredContent.path);
  assert.equal(result.structuredContent.laid_flat, true);
  assert.notEqual(result.structuredContent.path, input);
  assert.match(result.structuredContent.message, /600\.0 mm² of bed contact/);
});

test("counterpart_print_progress reports an unreachable printer as offline within its bound", { timeout: 30_000 }, async t => {
  // Nothing listens on port 8883 here; the MQTT client keeps retrying, which must not hold the call.
  const { client } = await server(t);
  const started = Date.now();
  const result = await client.callTool({ name: "counterpart_print_progress", arguments: {} }, undefined, { timeout: 20_000 });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.state, "offline");
  assert.deepEqual(result.structuredContent.problems, []);
  assert.ok(Date.now() - started < 15_000, "bounded");
});

test("an AMS-HT tray is addressed by its unit id, as Bambu Studio's V1 parser does", () => {
  const ams = { tray_now: "128", ams: [{ id: "0", tray: [{ id: "0", tray_type: "PLA" }] }, { id: "128", tray: [{ id: "0", tray_type: "PETG-HF", tray_color: "112233FF" }] }] };
  assert.deepEqual(progress({ gcode_state: "RUNNING", ams }).activeFilament, { slot: "128", label: "AMS HT A", material: "PETG-HF", color: "#112233" });
});

test("H3C progress follows the active dock through a colour change", () => {
  const options = {serial: "32XTEST", model: "h3c"};
  const ams = {tray_now: "8", ams: [{id: "32", tray: [
    {id: "0", tray_type: "PLA", tray_color: "000000FF"},
    {id: "8", tray_type: "PLA", tray_color: "FFFFFFFF"},
  ]}]};
  const raw = {gcode_state: "RUNNING", ams};
  assert.deepEqual(progress(raw, options).activeFilament, {slot: "36", label: "AMS-3H 9", material: "PLA", color: "#FFFFFF"});
  const current = snow => progress({...raw, device: {extruder: {state: 2, info: [{id: 0, snow}]}}}, options).activeFilament;
  assert.deepEqual(current(8192), {slot: "28", label: "AMS-3H 1", material: "PLA", color: "#000000"});
  assert.equal(current(0xffff), undefined);
  assert.equal(current(8201), undefined);
  // An external spool is known by its dock, set or not. The slot byte 0xff means none is in.
  raw.vir_slot = externalSpools({248: TPU75A});
  assert.deepEqual(current(0xf800), {slot: "248", label: "8-Ext", material: "TPU", color: "#84C4E3"});
  assert.deepEqual(current(0xff00), {slot: "255"});
  assert.equal(current(0xf8ff), undefined);
  assert.equal(current(0xf600), undefined);
});

test("V2 reports take the active extruder's packed temperature and loaded filament, with the legacy fallback", () => {
  const pack = (low, high) => (high * 65536) + low;
  const ams = { tray_now: "255", ams: [{ id: "0", tray: [{ id: "0" }, { id: "1", tray_type: "PLA", tray_color: "FF0000FF" }] }, { id: "1", tray: [{ id: "0" }, { id: "1" }, { id: "2", tray_type: "ABS", tray_color: "0000FFFF" }] }] };
  const vir_slot = [{ id: "255", tray_type: "PLA", tray_color: "FFFFFFFF" }, { id: "254", tray_type: "PETG", tray_color: "00FF00FF" }];
  const report = (current, snows) => ({
    gcode_state: "RUNNING", nozzle_temper: 99, nozzle_target_temper: 99, ams, vir_slot,
    device: { extruder: { state: 2 | (current << 4), info: [{ id: 0, temp: pack(212, 220), snow: snows[0] }, { id: 1, temp: pack(25, 0), snow: snows[1] }] } },
  });
  // Right (main) nozzle 0 printing from AMS 1 slot 2.
  const right = progress(report(0, [(1 << 8) | 2, 0xffff]), { serial: "094TEST", model: "h2d" });
  assert.deepEqual(right.temps.nozzle, { actual: 212, target: 220 });
  assert.deepEqual(right.activeFilament, { slot: "6", label: "B3", material: "ABS", color: "#0000FF" });
  // Left (deputy) nozzle 1 on its external spool.
  const left = progress(report(1, [(0 << 8) | 1, (254 << 8) | 0]), { serial: "094TEST", model: "h2d" });
  assert.deepEqual(left.temps.nozzle, { actual: 25, target: 0 });
  assert.deepEqual(left.activeFilament, { slot: "254", label: "Left external", material: "PETG", color: "#00FF00" });
  // Nothing loaded on the active nozzle.
  assert.equal(progress(report(1, [(0 << 8) | 1, 0xffff]), { serial: "094TEST", model: "h2d" }).activeFilament, undefined);
  // A single-nozzle V2 printer's external spool is "ext"; dual-nozzle X2D names the nozzle's slot.
  assert.deepEqual(progress({ ...report(0, [(255 << 8) | 0]), vir_slot: [{ id: "254", tray_type: "TPU" }] }, { serial: "093TEST", model: "h2s" }).activeFilament, { slot: "ext", label: "External", material: "TPU" });
  assert.deepEqual(progress(report(0, [(255 << 8) | 0]), { serial: "20PTEST", model: "x2d" }).activeFilament, { slot: "255", label: "Right external", material: "PLA", color: "#FFFFFF" });
  // Without device.extruder, the legacy fields are used.
  assert.deepEqual(progress({ gcode_state: "RUNNING", nozzle_temper: 205, nozzle_target_temper: 210, ams: { ...ams, tray_now: "1" } }).temps.nozzle, { actual: 205, target: 210 });
});

test("H3C describes a detached tool from bundled tables and falls back to the selected Studio installation for unbundled codes", (t) => {
  // Bundled 32X table describes a real detached tool even without Bambu Studio installed.
  const bundledStatus = freshH3c();
  bundledStatus.raw.hms = [{attr: 0x1a000700, code: 0x0002005b}];
  assert.match(progress(bundledStatus.raw, {model:"h3c", serial:bundledStatus.serial}).problems[0].message, /PrintTool 7 fell off the Rack/);

  // Unbundled H3C codes still fall back to the selected Studio installation's resources before its first GUI launch.
  const dir = trackedMkdtempSync(path.join(os.tmpdir(), "studio-h3c-hms-"));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const resources = path.join(dir, "BambuStudio.app", "Contents", "Resources");
  const hms = path.join(resources, "hms");
  fs.mkdirSync(hms, {recursive: true});
  fs.mkdirSync(path.join(resources, "profiles", "BBL", "machine"), {recursive: true});
  const table = text => JSON.stringify({data: {device_hms: {en: [{ecode: "1A0007000002FF5B", intro: text}]}}});
  fs.writeFileSync(path.join(hms, "hms_en_32X.json"), table("Fixture: put tool 7 back in its dock."));
  fs.writeFileSync(path.join(hms, "hms_en_31B.json"), table("Other model."));
  for (const [key,value] of Object.entries({
    BAMBU_STUDIO_CONFIG: path.join(dir, "settings", "BambuStudio.conf"),
    SLICER_TYPE: "bambustudio", SLICER_PATH: path.join(resources, "..", "MacOS", "BambuStudio"), BAMBU_PROFILES_ROOT: "",
  })) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    process.env[key] = value;
  }
  const status = freshH3c();
  status.raw.hms = [{attr: 0x1a000700, code: 0x0002ff5b}];
  const problem = () => progress(status.raw, {model:"h3c", serial:status.serial}).problems[0];
  assert.equal(problem().severity, "error");
  assert.match(problem().message, /put tool 7/);
  const verify = () => validatePrinterState(status, {model:"h3c", nozzleDiameters:[], verifyMaterials:false});
  assert.throws(verify, /1A00-0700-0002-FF5B.*put tool 7/);
  // Empty or absent text is never permission to print, or to borrow another model's message.
  fs.writeFileSync(path.join(hms, "hms_en_32X.json"), table(""));
  assert.doesNotMatch(problem().message, /put tool 7|Other model/);
  assert.throws(verify, /1A00-0700-0002-FF5B/);
});

test("an HMS or print_error code missing from the bundled tables uses the user's own Bambu Studio download, by serial prefix", (t) => {
  // Bambu Studio keeps its downloaded tables in an hms folder next to BambuStudio.conf. Fixture text, not Bambu's.
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "studio-hms-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, "hms"));
  const table = (hms, errors) => JSON.stringify({ data: { device_hms: { en: hms, ver: 1 }, device_error: { en: errors, ver: 1 } }, result: 0, ver: 1 });
  fs.writeFileSync(path.join(directory, "hms", "hms_en_01P.json"), table([{ ecode: "03000D0000020001", intro: "Fixture P1S heatbed text" }], [{ ecode: "0E010001", intro: "Fixture P1S error text" }]));
  fs.writeFileSync(path.join(directory, "hms", "hms_en.json"), table([{ ecode: "0C00FFFF0001FFFE", intro: "Fixture generic text" }, { ecode: "03000D0000020001", intro: "Generic text that the prefix table overrides" }], []));
  const raw = { gcode_state: "FAILED", print_error: 0x0e010001, hms: [{ attr: 0x03000d00, code: 0x00020001 }, { attr: 0x0c00ffff, code: 0x0001fffe }] };
  const previous = process.env.BAMBU_STUDIO_CONFIG;
  t.after(() => { if (previous === undefined) delete process.env.BAMBU_STUDIO_CONFIG; else process.env.BAMBU_STUDIO_CONFIG = previous; });

  process.env.BAMBU_STUDIO_CONFIG = path.join(directory, "BambuStudio.conf");
  const messages = Object.fromEntries(progress(raw).problems.map((problem) => [problem.code, problem.message]));
  assert.deepEqual(messages, {
    "0E010001": "Fixture P1S error text",
    "0300_0D00_0002_0001": "Fixture P1S heatbed text",
    "0C00_FFFF_0001_FFFE": "Fixture generic text",
  });
  // Another printer's serial skips the P1S table and uses only hms_en.json.
  const x1 = Object.fromEntries(progress(raw, { serial: "00MTEST", model: "x1c" }).problems.map((problem) => [problem.code, problem.message]));
  assert.equal(x1["0300_0D00_0002_0001"], "Generic text that the prefix table overrides");
  assert.match(x1["0E010001"], /has no description/);

  // Bambu Studio 2.9+ stores server-pushed tables under hms/cloud/ and bundled copies under hms/local/.
  fs.mkdirSync(path.join(directory, "hms", "cloud"), { recursive: true });
  fs.mkdirSync(path.join(directory, "hms", "local"), { recursive: true });
  fs.writeFileSync(path.join(directory, "hms", "hms_en_22E.json"), table([{ ecode: "0500FFFF0003FF0E", intro: "Legacy P2S text" }], []));
  fs.writeFileSync(path.join(directory, "hms", "local", "hms_en_22E.json"), table([{ ecode: "0500FFFF0003FF0D", intro: "Local P2S wifi error" }, { ecode: "0500FFFF0003FF0E", intro: "Local 2.9 P2S text" }], []));
  fs.writeFileSync(path.join(directory, "hms", "cloud", "hms_en_22E.json"), table([{ ecode: "0500FFFF0003FF0D", intro: "Cloud P2S wifi error" }], []));
  const p2sCloud = Object.fromEntries(progress({
    gcode_state: "IDLE",
    print_error: 0,
    hms: [{ attr: 0x0500ffff, code: 0x0003ff0d }, { attr: 0x0500ffff, code: 0x0003ff0e }],
  }, { serial: "22ETEST", model: "p2s" }).problems.map((problem) => [problem.code, problem.message]));
  assert.equal(p2sCloud["0500_FFFF_0003_FF0D"], "Cloud P2S wifi error");
  assert.equal(p2sCloud["0500_FFFF_0003_FF0E"], "Local 2.9 P2S text");

  process.env.BAMBU_STUDIO_CONFIG = "";
  assert.match(progress(raw).problems.find((problem) => problem.code === "0300_0D00_0002_0001").message, /has no description/);
});


test('every XML part of counterpart and charm 3MF output parses with quoted attribute values',async t=>{
 const {parseStringPromise}=await import('xml2js');const f=parts(t);
 const name='Lid "A" & <B>\tinner\nline 😀';
 const out=path.join(f.directory,'plate "Q" & <one>.3mf');
 await makeCounterpart3mf({out_path:out,parts:[{stl_path:f.base,name}]});
 const check=async file=>{
  const zip=await JSZip.loadAsync(fs.readFileSync(file));let count=0;
  for(const entry of Object.values(zip.files)){
   if(entry.dir)continue;const text=await entry.async('string');
   if(/\.(?:xml|model|rels)$/i.test(entry.name)||(/\.config$/i.test(entry.name)&&text.trimStart().startsWith('<'))){assert.doesNotThrow(()=>new SaxesParser().write(text).close(),entry.name);await assert.doesNotReject(parseStringPromise(text),entry.name);count++;}
  }
  assert.equal(count,4);return zip;
 };
 const zip=await check(out);const settings=await parseStringPromise(await zip.file('Metadata/model_settings.config').async('string'));
 assert.equal(settings.config.object[0].part[0].metadata[0].$.value,name);
 const a=path.join(f.directory,'body "A" & <B>.stl'), c=path.join(f.directory,'cap "C" & <D>.stl');fs.copyFileSync(f.base,a);fs.copyFileSync(f.top,c);
 const template=path.join(f.directory,'template.3mf');fs.writeFileSync(template,await new JSZip().file('Metadata/project_settings.config','{}').generateAsync({type:'nodebuffer'}));
 const target=path.join(f.directory,'charm.3mf');
 const result=spawnSync(process.execPath,[new URL('../scripts/build-charm-3mf.mjs',import.meta.url).pathname,'--stl-a',a,'--stl-b',c,'--template',template,'--out',target],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);await check(target);
});

test("counterpart_diagnostics returns this server's redacted bundle within max_bytes, and leaves the plug-in logs out", async t => {
  const config = trackedMkdtempSync(path.join(os.tmpdir(), "diagnostics-config-"));
  t.after(() => fs.rmSync(config, { recursive: true, force: true }));
  const bridgeDir = path.join(config, "bambu-network");
  fs.mkdirSync(path.join(bridgeDir, "log"), { recursive: true });
  const access = "39af81c2";
  fs.writeFileSync(path.join(bridgeDir, "control-trace.log"), [
    JSON.stringify({ at: "2026-11-14T10:00:00Z", step: "send", command: "pause", code: 0 }),
    `{"step":"connect","url":"mqtts://bblp:${access}@192.168.1.20:8883","password":"${access}"}`,
    "Authorization: Bearer cloudtoken-abc123 for tester@example.com Cookie: sid=cookie-xyz",
    JSON.stringify({ at: "2026-11-14T10:00:01Z", step: "delivered", command: "pause", heldMs: 120 }),
  ].join("\n") + "\n");
  fs.writeFileSync(path.join(bridgeDir, "log", "debug_network.log"), `plugin ticket=${"x".repeat(10)} api_key=pluginkey-77 serial 01PTESTSERIAL\n`.repeat(20_000));
  const env = { ...NO_BRIDGE, BAMBU_TOKEN: access, BAMBU_NETWORK_CONFIG_DIR: bridgeDir, BAMBU_NATIVE_HOME: path.join(config, "native"), LAN_PASSWORD: "lanpass-4411", BAMBU_CLOUD_EMAIL: "owner@example.org" };
  const { client, tools } = await server(t, env);
  assert.deepEqual(tools.find(tool => tool.name === "counterpart_diagnostics")?.outputSchema, JSON.parse(JSON.stringify(DIAGNOSTICS_OUTPUT_SCHEMA)));
  const info = await client.callTool({ name: "counterpart_printer_info", arguments: {} });
  assert.equal(info.structuredContent.capabilities.diagnostics, true, "advertised in the counterpart/1 capabilities");

  // A failed call with a secret argument: its error is recorded, the argument's value never returned.
  const failed = await client.callTool({ name: "counterpart_make_3mf", arguments: { parts: [], bambu_token: "argsecret-5566" } });
  assert.equal(failed.isError, true);

  const maxBytes = 200_000;
  const result = await client.callTool({ name: "counterpart_diagnostics", arguments: { max_bytes: maxBytes } });
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  const bundle = result.structuredContent;
  const { name, version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.deepEqual([bundle.package, bundle.version], [name, version]);
  const names = bundle.files.map(file => file.name);
  assert.deepEqual(names, ["server.json", "printers.json", "settings.json", "slicer.json", "cad.json", "tool-errors.log", "server-stderr.log"]);
  // Other programs write the plug-in and native helper logs, and they can hold secrets this server cannot recognise.
  assert.ok(bundle.notes.some(note => /fulu\) and native helper logs are not included/.test(note)), bundle.notes.join("\n"));
  assert.ok(names.every(file => !path.isAbsolute(file) && !file.split("/").includes("..")));
  const size = bundle.files.reduce((sum, file) => sum + Buffer.byteLength(file.name) + Buffer.byteLength(file.content), 0) + bundle.notes.reduce((sum, note) => sum + Buffer.byteLength(note), 0);
  assert.ok(size <= maxBytes, `${size} > ${maxBytes}`);
  assert.equal(JSON.parse(bundle.files.find(file => file.name === "settings.json").content).BAMBU_TOKEN, "[set]");

  const text = JSON.stringify(bundle);
  for (const secret of [access, "cloudtoken-abc123", "tester@example.com", "cookie-xyz", "pluginkey-77", "lanpass-4411", "owner@example.org", "argsecret-5566", "printer-secret-never-returned"]) {
    assert.ok(!text.includes(secret), `${secret} leaked`);
  }
  const printers = JSON.parse(bundle.files.find(file => file.name === "printers.json").content).printers;
  assert.deepEqual(printers.map(p => [p.id, p.serial, p.model, p.accessCodeSet, p.firmware]), [["01PTESTSERIAL", "01PTESTSERIAL", "p1s", true, "unknown"]]);
  assert.match(bundle.files.find(file => file.name === "tool-errors.log").content, /counterpart_make_3mf: /);

  const other = await client.callTool({ name: "counterpart_diagnostics", arguments: { printer: "01POTHER" } });
  assert.deepEqual(JSON.parse(other.structuredContent.files.find(file => file.name === "printers.json").content).printers, []);
  assert.ok(other.structuredContent.notes.some(note => /No configured printer is 01POTHER/.test(note)));
  const mine = await client.callTool({ name: "counterpart_diagnostics", arguments: { printer: "127.0.0.1" } });
  assert.equal(JSON.parse(mine.structuredContent.files.find(file => file.name === "printers.json").content).printers.length, 1);

  const tooBig = await client.callTool({ name: "counterpart_diagnostics", arguments: { max_bytes: 8_388_609 } });
  assert.equal(tooBig.isError, true);
});

test("status-only identities cannot inherit the previous printer's capabilities (#892)", () => {
  for (const [serial, model, name] of [["331TEST", "h2c", "P3C"], ["", "Bambu Lab P3C", "P3C"]]) {
    const info = bambuPrinterInfo({server: {name: "test", version: "1"}, host: "127.0.0.1", serial, model, slicerType: "bambustudio"});
    validate(PRINTER_INFO_OUTPUT_SCHEMA, info);
    assert.equal(info.capabilities.camera, "none");
    const {printer, capabilities: c} = info;
    assert.equal(printer.displayName, "Bambu Lab " + name);
    assert.equal(printer.model, name);
    assert.deepEqual([c.print3mf, c.gcode, c.resume, c.pause, c.filaments], [false, false, false, false, "none"]);
    assert.deepEqual([c.cancel, c.progress, c.layers], [true, true, true]);
    assert.deepEqual(c.slicing, {supports: false, copies: false, orient: false});
  }
});

test("counterpart_print_progress emits printAdvisory for authorization-control-active routes without polluting problems", () => {
  const cloudX2d = { gcode_state: "IDLE", fun: "44029FD1B30F9CB7", fun2: "10000B7B77", cfg: "4810057DA99", home_flag: -1066969960 };
  const devX2d = { gcode_state: "IDLE", fun: "40029FD1930F9CB7", cfg: "4D10457D299", home_flag: -1066969665 };

  // macOS bambu_native + cloud X2D (fun bit 29 set) emits a clear pre-print advisory and leaves problems[] empty.
  const macNative = progress(cloudX2d, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_native", platform: "darwin" });
  assert.equal(macNative.state, "idle");
  assert.deepEqual(macNative.problems, []);
  assert.equal(macNative.printAdvisory?.code, "authorization-control-active");
  assert.match(macNative.printAdvisory?.message ?? "", /result=-26/);
  assert.match(macNative.printAdvisory?.message ?? "", /LAN Only Mode and Developer Mode/);
  assert.match(macNative.printAdvisory?.message ?? "", /bambu_connect/);

  // Direct LAN MQTT (lan_mqtt_ftps) + authorization control active emits an advisory on any OS.
  const lanDirect = progress(cloudX2d, { serial: "01PTEST", model: "P1S", connectionMode: "lan_mqtt_ftps", platform: "linux" });
  assert.deepEqual(lanDirect.problems, []);
  assert.equal(lanDirect.printAdvisory?.code, "authorization-control-active");
  assert.match(lanDirect.printAdvisory?.message ?? "", /direct LAN MQTT/);

  // Developer Mode on (fun bit 29 clear), Linux native, FULU bridge, Bambu Connect, status-only (no mode), or missing fun emit no advisory.
  for (const [label, raw, opts] of [
    ["LAN+Dev X2D on macOS native", devX2d, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_native", platform: "darwin" }],
    ["cloud X2D on Linux native", cloudX2d, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_native", platform: "linux" }],
    ["cloud X2D on FULU bridge", cloudX2d, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_network", platform: "darwin" }],
    ["cloud X2D on Bambu Connect", cloudX2d, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_connect", platform: "darwin" }],
    ["cloud X2D with omitted connectionMode (status-only)", cloudX2d, { serial: "331TEST", model: "P3C", platform: "darwin" }],
    ["missing fun bitfield", { gcode_state: "IDLE" }, { serial: "20PTEST", model: "X2D", connectionMode: "bambu_native", platform: "darwin" }],
  ]) {
    const res = progress(raw, opts);
    assert.equal(res.printAdvisory, undefined, label);
    assert.equal(bambuPrintAdvisory(raw, opts), undefined, label);
  }
});
