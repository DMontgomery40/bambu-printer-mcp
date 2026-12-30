import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import JSZip from "jszip";
import { proposeFilaments } from "../dist/counterpart/filaments.js";
import { inspectSlicedPlate } from "../dist/counterpart/sliced-plate.js";
import { fitTpu285, freshH3c, job, mixedJob, mixedProject, TPU75A, tpuJob, tpuProject } from "./support/h3c.mjs";
import { StdioClientTransport } from "./support/stdio.mjs";
import { trackedMkdtemp } from "./support/temp.mjs";

const serverEntry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const printerModule = new URL("../dist/printers/bambu.js", import.meta.url).href;
const fakeFuluHost = fileURLToPath(new URL("./fixtures/fake-fulu-host.mjs", import.meta.url));
const WHITE = "#FFFFFF", BLACK = "#000000";

/** AMS-3H docks holding engaged Bambu PLA Basic, each with its own fixed tool. `stat: 0` is an empty hotend, ready to load. */
function rack(docks) {
  const status = freshH3c();
  const { ams, device } = status.raw;
  const bits = (offset) => docks.reduce((sum, { dock }) => sum + 2 ** (offset + dock), 0);
  ams.tray_exist_bits = ams.tray_read_done_bits = bits(28).toString(16);
  ams.tray_reading_bits = "0";
  status.raw.ams_status = 0;
  ams.ams[0].tray = docks.map(({ dock, color, sku = "GFA00", material = "PLA" }) => ({ id: String(dock), state: 11, print_status: 0, tray_diameter: "1.75", tray_type: material, tray_info_idx: sku,
    tray_color: color.slice(1) + "FF", nozzle_temp_min: "190", nozzle_temp_max: "230" }));
  Object.assign(device.nozzle, { exist: bits(16), hc: 256 | bits(0), info: docks.map(({ dock, diameter = "0.4", type = "HS01", stat = 160, sku = "GFA00", fila = sku }) => ({
    id: 16 + dock, addr_id: dock, base_type: 0, stat, snow: stat ? 8192 + dock : (255 - dock) << 8 | 255, fila_id: stat ? fila : "", sn: "TEST" + dock, type, diameter })) });
  return status;
}

/** A sliced plate as Studio 02.09.02.65 saves it (bbs_3mf.cpp writes slice_info's filament ids from 1). */
async function sliced(dir, { gcode = job, project = {}, colors = [WHITE, BLACK], skus = ["GFA00", "GFA00"], plate = [0, 1], diameter = "0.4" } = {}) {
  const zip = new JSZip();
  zip.file("3D/3dmodel.model", '<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources/><build/></model>');
  zip.file("Metadata/plate_1.gcode", "; curr_bed_type = Textured PEI Plate\n" + gcode.replace("nozzle_diameter = 0.4\n", `nozzle_diameter = ${diameter}\n`));
  zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: plate }));
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "Bambu Lab H3C", nozzle_diameter: [diameter], filament_map: ["1", "1"],
    filament_type: ["PLA", "PLA"], filament_ids: ["GFA00", "GFA00"], filament_colour: colors, curr_bed_type: "Textured PEI Plate", ...project }));
  zip.file("Metadata/slice_info.config", `<?xml version="1.0" encoding="UTF-8"?>\n<config><plate><metadata key="index" value="1"/>${plate.map(i =>
    `<filament id="${i + 1}" tray_info_idx="${skus[i]}" type="${project.filament_type?.[i] ?? "PLA"}"${colors[i] ? ` color="${colors[i]}"` : ""} used_m="1.00" used_g="3.00" group_id="${i}"/>`).join("")}</plate></config>`);
  const file = path.join(dir, "imported.gcode.3mf");
  await fs.writeFile(file, await zip.generateAsync({ type: "nodebuffer" }));
  return file;
}
const mixed = { gcode: mixedJob, project: mixedProject };
// The same project's plate that prints only filament 1 (0.6 mm High Flow).
const second = { ...mixed, plate: [1], gcode: mixedJob.replace("M650.1 S0", "M650.1 S1").replace("M104 I0 S140", "M104 I1 S140")
  .replaceAll("F623.628 H0.4", "F997.805 H0.6").replace("V10.3938", "V16.6301")
  .replace("M620 S0A\nT0\nM621 S0A", "M620 S1A\nT1\nM621 S1A").replace(/(G1 X20 Y20 E1\n)[^]*?M621 S1A\n/, "$1") };

/** The real MCP server and dispatch checks. Only the printer's reports and network endpoints are stand-ins. `afterMatch`: the later reports, in order. The last one repeats. */
async function server(t, status, { file: plate, args = {}, afterMatch, env = {} } = {}) {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-h3c-auto-match-"));
  const log = path.join(dir, "events.jsonl"), slicer = path.join(dir, "bambu-studio");
  await fs.writeFile(log, "");
  await fs.writeFile(slicer, `#!/bin/sh\necho '{"action":"slicer"}' >> '${log}'\nexit 1\n`, { mode: 0o755 });
  const preload = `
    import { appendFileSync, readFileSync } from "node:fs";
    import { createHash } from "node:crypto";
    import { BambuImplementation } from ${JSON.stringify(printerModule)};
    const record = event => appendFileSync(${JSON.stringify(log)}, JSON.stringify(event) + "\\n");
    const reports = ${JSON.stringify([status, ...[afterMatch ?? []].flat()])};
    const report = async () => ({ ...(reports.length > 1 ? reports.shift() : reports[0]), observation: { source: "mqtt", requestedAt: Date.now(), receivedAt: Date.now() } });
    const cached = async () => { throw new Error("An H3C match needs a fresh report"); };
    Object.assign(BambuImplementation.prototype, { getStatus: ${status.model === "h3c" ? "cached" : "report"}, getSafetyStatus: report,
      ftpUpload: async (_host, _token, file) => record({ action: "upload", sha256: createHash("sha256").update(readFileSync(file)).digest("hex") }),
      getPrinter: async () => ({ publish: async payload => record({ action: "publish", print: payload.print }) }) });
  `;
  const client = new Client({ name: "h3c-auto-match-test", version: "1" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath, cwd: dir, stderr: "pipe",
    args: ["--import", `data:text/javascript;base64,${Buffer.from(preload).toString("base64")}`, serverEntry],
    env: { ...process.env, MCP_TRANSPORT: "stdio", BAMBU_DISPATCH_CHECK_MS: "0", BAMBU_MODEL: "", BAMBU_PRINTER_MODEL: "",
      PRINTER_HOST: "127.0.0.1", BAMBU_PRINTER_HOST: "127.0.0.1", BAMBU_SERIAL: status.serial, BAMBU_PRINTER_SERIAL: status.serial,
      BAMBU_TOKEN: "TEST_TOKEN", BAMBU_PRINTER_ACCESS_TOKEN: "TEST_TOKEN", SLICER_TYPE: "bambustudio", SLICER_PATH: slicer, BAMBU_STUDIO_PATH: "", ...env },
  }));
  const file = await sliced(dir, plate);
  const sha256 = createHash("sha256").update(await fs.readFile(file)).digest("hex");
  const call = (name, extra) => client.callTool({ name, arguments: { three_mf_path: file, ...args, ...extra } });
  return { sha256, file,
    propose: async (filaments, extra) => {
      const reply = await client.callTool({ name: "counterpart_propose_filaments", arguments: { filaments, sliced: true, sliced_project: { three_mf_path: file, plate_index: 0 }, ...extra } });
      return reply.isError ? reply : reply.structuredContent;
    },
    print: extra => call("print_3mf", { bambu_model: "h3c", bed_type: "textured_plate", auto_match_ams: true, ...extra }),
    resolve: async extra => { const result = await call("resolve_3mf_ams_slots", extra); return result.isError ? result : JSON.parse(result.content[0].text); },
    events: async () => (await fs.readFile(log, "utf8")).split("\n").filter(Boolean).map(JSON.parse) };
}

const HF06 = { diameter: "0.6", type: "HH01" };
for (const [name, plate, docks, slots] of [
  ["mixed 0.4 Standard and 0.6 High Flow", mixed,
    [{ dock: 0, color: BLACK }, { dock: 1, color: WHITE, ...HF06 }, { dock: 4, color: BLACK, ...HF06 }, { dock: 8, color: WHITE }], [36, 32]],
  ["a subset plate that prints only the 0.6 High Flow filament", second,
    [{ dock: 0, color: BLACK }, { dock: 4, color: BLACK, ...HF06 }], [32]],
  ["same diameter, different flow", {}, [{ dock: 0, color: WHITE, type: "HH01" }, { dock: 1, color: BLACK }, { dock: 8, color: WHITE }], [36, 29]],
  ["same flow, different diameter", {}, [{ dock: 0, color: WHITE, diameter: "0.6" }, { dock: 1, color: BLACK }, { dock: 8, color: WHITE }], [36, 29]],
  ["a uniform TPU High Flow slice", { gcode: job.replace("nozzle_volume_type = Standard", "nozzle_volume_type = TPU High Flow").replaceAll("Direct Drive Standard", "Direct Drive TPU High Flow")
    .replace("filament_volume_map = 0,0", "filament_volume_map = 3,3") },
    [{ dock: 0, color: WHITE }, { dock: 1, color: BLACK, type: "HU01" }, { dock: 8, color: WHITE, type: "HU01" }], [36, 29]],
  ["a slice that names no colours", { ...mixed, colors: [undefined, undefined], project: { ...mixedProject, filament_colour: [WHITE, BLACK] } },
    [{ dock: 0, color: BLACK, ...HF06 }, { dock: 8, color: WHITE }], [36, 28]],
]) {
  test(`H3C auto-match sends each spool to the tool it was sliced for: ${name}`, async t => {
    const run = await server(t, rack(docks), { file: plate });
    const resolved = await run.resolve();
    assert.equal(resolved.status, "matched", JSON.stringify(resolved));
    assert.deepEqual(resolved.ams_slots, slots);
    const result = await run.print();
    assert.notEqual(result.isError, true, result.content?.[0]?.text);
    const [upload, publish, ...rest] = await run.events();
    assert.deepEqual(rest, []);
    // The imported slice is sent byte for byte; the slicer never runs.
    assert.deepEqual(upload, { action: "upload", sha256: run.sha256 });
    assert.equal(publish.print.command, "project_file");
    const used = plate.plate ?? [0, 1];
    assert.deepEqual(publish.print.ams_mapping, [0, 1].map(i => used.includes(i) ? slots[used.indexOf(i)] : -1));
  });
}

for (const [name, plate, docks, missing, message] of [
  ["no dock has the sliced diameter and flow", mixed,
    [{ dock: 0, color: BLACK, diameter: "0.6" }, { dock: 1, color: BLACK, type: "HH01" }, { dock: 8, color: WHITE }],
    [[1, "no_loaded_match"]], /GFA00 \(0\.6 mm high flow\)/],
  ["the only spool is on another tool", second, [{ dock: 0, color: BLACK }], [[1, "no_loaded_match"]], /GFA00 \(0\.6 mm high flow\)/],
  ["the sliced colour is only on another tool", second,
    [{ dock: 0, color: BLACK }, { dock: 4, color: "#C12E1F", ...HF06 }], [[1, "color_mismatch"]], /GFA00 \(0\.6 mm high flow\)/],
  ["both filaments need the one fitting dock", { colors: [WHITE, WHITE] },
    [{ dock: 0, color: WHITE, type: "HH01" }, { dock: 8, color: WHITE }], [[1, "exhausted"]], /GFA00 \(0\.4 mm standard\)/],
  ["the fitting dock's tool is unreliable", { plate: [0] }, [{ dock: 0, color: WHITE, stat: 164 }, { dock: 8, color: WHITE, diameter: "0.6" }],
    [[0, "no_loaded_match"]], /GFA00 \(0\.4 mm standard\).*AMS-3H dock 1 is unverified/],
]) {
  test(`H3C auto-match never substitutes a spool or tool: ${name}`, async t => {
    const run = await server(t, rack(docks), { file: plate });
    const resolved = await run.resolve();
    assert.equal(resolved.status, "missing", JSON.stringify(resolved));
    assert.deepEqual(resolved.missing.map(m => [m.filament_position, m.reason]), missing);
    const result = await run.print();
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /auto_match_ams/);
    assert.match(result.content[0].text, message);
    assert.equal(result.structuredContent.printOutcome, "not-sent");
    assert.deepEqual(await run.events(), []);
  });
}

for (const [change, replacement] of [
  ["another colour", { color: "#FF0000" }],
  ["a different filament ID", { sku: "GFA01" }],
  ["an incomplete colour", { color: "#" }],
]) test("automatic H3C matching binds the selected spool through initial preflight: " + change, async t => {
  const first = { dock: 0, color: BLACK }, second = { dock: 1, color: WHITE };
  const afterMatch = rack([{ ...first, ...replacement }, second]);
  const run = await server(t, rack([first, second]), { afterMatch });
  const refused = await run.print();
  assert.equal(refused.isError, true);
  assert.equal(refused.structuredContent.printOutcome, "not-sent");
  assert.match(refused.content[0].text, /AMS-3H 1 spool changed/);
  assert.deepEqual(await run.events(), []);
});

test("no AMS-3H dock is offered, matched or accepted for a TPU285 plate", async t => {
  // Dock 7 has a TPU285 hotend of the right size, and the AMS-3H's 1.75 mm spool beside it matches in colour and product.
  const run = await server(t, rack([{ dock: 0, color: WHITE }, { dock: 4, color: BLACK, material: "TPU", sku: "GFU06", diameter: "0.6" }, { dock: 7, color: BLACK, material: "TPU", sku: "GFU06", diameter: "0.6", type: "HT01" }]),
    { file: { gcode: tpuJob, project: tpuProject, skus: tpuProject.filament_ids } });
  const proposal = await run.propose([{ index: 1, colour: WHITE }, { index: 2, colour: BLACK }]);
  assert.equal(proposal.mapping, undefined, JSON.stringify(proposal));
  assert.equal((await run.resolve()).status, "missing");
  for (const [args, reason] of [
    [{}, /could not find loaded AMS trays.*TPU285/],
    [{ auto_match_ams: undefined, ams_slots: [28, 35] }, /dock 8 is a TPU285 hotend, which only prints 2\.85 mm TPU from an external spool/],
    [{ auto_match_ams: undefined, ams_slots: [28, 32] }, /flow variant is unknown or does not match/],
  ]) {
    const result = await run.print(args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.match(result.content[0].text, reason);
  }
  assert.deepEqual(await run.events(), []);
});

test("an explicit H3C mapping to the wrong tool still stops at the dispatch check", async t => {
  const run = await server(t, rack([{ dock: 0, color: BLACK }, { dock: 4, color: BLACK, ...HF06 }, { dock: 8, color: WHITE }]), { file: mixed });
  const result = await run.print({ auto_match_ams: undefined, ams_slots: [36, 28] });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /nozzle 16 diameter does not match the job \(0\.6 mm\)/);
  assert.deepEqual(await run.events(), []);
});

test("other printers still match by product and colour alone", async t => {
  const tray = (id, color) => ({ id, state: 11, tray_type: "PLA", tray_info_idx: "GFA00", tray_color: color + "FF" });
  const run = await server(t, { connected: true, model: "p1s", serial: "01PTEST", raw: { nozzle_diameter: "0.4" },
    ams: { tray_now: "255", ams: [{ id: "0", tray: [tray("0", "000000"), tray("1", "FFFFFF")] }] } }, { file: mixed });
  const resolved = await run.resolve();
  assert.deepEqual([resolved.status, resolved.ams_slots], ["matched", [1, 0]]);
});

test("a model hint that contradicts the connected H3C is refused, not matched without its tools", async t => {
  const run = await server(t, rack([{ dock: 0, color: BLACK }, { dock: 8, color: WHITE }]));
  const result = await run.resolve({ bambu_model: "h2c" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /model does not match/);
});

const BODY = { index: 1, name: "Body", colour: WHITE, material: "PLA" }, LID = { index: 2, name: "Lid", colour: BLACK, material: "PLA" };
const slotsOf = rows => (rows ?? []).map(row => row.slot);
const choose = (...picks) => ({ chosen: picks.map((slot, i) => ({ index: i + 1, slot })) });
// Docks: 1 black and 9 white on 0.4 Standard, 2 white and 5 black on 0.6 High Flow, 3 on 0.4 High Flow, 4 PETG on 0.4 Standard.
const MIXED_RACK = [{ dock: 0, color: BLACK }, { dock: 1, color: WHITE, ...HF06 }, { dock: 2, color: WHITE, type: "HH01" },
  { dock: 3, color: WHITE, material: "PETG", sku: "GFG00" }, { dock: 4, color: BLACK, ...HF06 }, { dock: 8, color: WHITE }];

test("a proposal for a sliced H3C file suggests and accepts only docks its parts were sliced for, and they print", async t => {
  const run = await server(t, rack(MIXED_RACK), { file: mixed });
  const proposed = await run.propose([BODY, LID]);
  assert.deepEqual(proposed.problems, []);
  assert.deepEqual(proposed.proposal.map(row => [row.index, row.slot, row.verdict]), [[1, 36, "same-colour"], [2, 32, "same-colour"]]);
  assert.deepEqual(proposed.mapping, [{ index: 1, slot: 36 }, { index: 2, slot: 32 }]);
  // A dock that fits either part can be chosen. One that fits neither says why.
  assert.deepEqual(slotsOf(proposed.trays), [28, 29, 32, 36]);
  assert.deepEqual(proposed.unavailable.map(({ slot, reason }) => [slot, reason]), [
    [30, "AMS-3H 3 holds PLA on a 0.4 mm high flow nozzle. This sliced plate needs PLA on 0.4 mm standard or PLA on 0.6 mm high flow."],
    [31, "AMS-3H 4 holds PETG on a 0.4 mm standard nozzle. This sliced plate needs PLA on 0.4 mm standard or PLA on 0.6 mm high flow."],
  ]);

  // Another colour on the right nozzle is the person's to choose, and what is accepted here passes the dispatch check.
  const swapped = await run.propose([BODY, LID], choose(28, 29));
  assert.deepEqual([swapped.problems, slotsOf(swapped.mapping)], [[], [28, 29]]);
  for (const { mapping } of [proposed, swapped]) {
    const result = await run.print({ auto_match_ams: undefined, ams_mapping: slotsOf(mapping) });
    assert.notEqual(result.isError, true, result.content?.[0]?.text);
    assert.deepEqual((await run.events()).at(-1).print.ams_mapping, slotsOf(mapping));
  }

  for (const [picks, code, index, message] of [
    [[29, 32], "nozzle-mismatch", 1, /^AMS-3H 2 has a 0\.6 mm high flow nozzle, but “Body” was sliced for 0\.4 mm standard\./],
    [[36, 28], "nozzle-mismatch", 2, /^AMS-3H 1 has a 0\.4 mm standard nozzle, but “Lid” was sliced for 0\.6 mm high flow\./],
    [[30, 32], "nozzle-mismatch", 1, /^AMS-3H 3 holds PLA on a 0\.4 mm high flow nozzle/],
    [[31, 32], "sliced-material", 1, /“Body” was sliced for PLA/],
  ]) {
    const answer = await run.propose([BODY, LID], choose(...picks));
    assert.deepEqual([answer.problems[0].code, answer.problems[0].index, answer.mapping], [code, index, undefined], String(picks));
    assert.match(answer.problems[0].message, message);
  }

  // The file decides, not the request: its materials, and exactly the filaments its plate prints.
  assert.deepEqual((await run.propose([{ index: 1 }, { ...LID, material: "PETG" }])).mapping, [{ index: 1, slot: 28 }, { index: 2, slot: 32 }]);
  assert.deepEqual((await run.propose([BODY], { painted: [{ index: 2, colour: BLACK, prints: false }] })).mapping, proposed.mapping);
  for (const filaments of [[BODY], [BODY, LID, { index: 3 }], [BODY, BODY, LID]]) {
    const answer = await run.propose(filaments);
    assert.deepEqual([answer.problems.map(p => p.code), answer.mapping], [["sliced-filaments"], undefined]);
    assert.ok(answer.proposal.every(row => row.verdict === "none" && row.slot === undefined));
  }
});

test("a sliced H3C proposal keeps the file's hotend groups", async t => {
  const plain = [{ dock: 0, color: WHITE }, { dock: 1, color: BLACK }, { dock: 8, color: WHITE }];
  const apart = await server(t, rack(plain));
  // Two nozzles: two docks, the closest colours first whatever the order.
  assert.deepEqual((await apart.propose([{ ...BODY, colour: undefined }, { ...LID, colour: WHITE }])).mapping, [{ index: 1, slot: 29 }, { index: 2, slot: 28 }]);
  const reused = await apart.propose([BODY, { ...LID, colour: WHITE }], choose(28, 28));
  assert.deepEqual([reused.problems.map(p => [p.code, p.index]), reused.mapping], [[["reused-spool", 2]], undefined]);
  // A painted part takes a dock of its own, never the one a chosen spool holds.
  assert.deepEqual((await apart.propose([BODY], { painted: [{ index: 2, colour: WHITE }], ...choose(36) })).mapping, [{ index: 1, slot: 36 }, { index: 2, slot: 28 }]);

  const together = await server(t, rack(plain), { file: { gcode: job.replace("filament_nozzle_map = 1,0", "filament_nozzle_map = 0,0") } });
  const shared = await together.propose([BODY, LID]);
  assert.equal(shared.mapping[0].slot, shared.mapping[1].slot);
  assert.match(shared.proposal.find(row => row.verdict === "closest").note, /this sliced plate can’t print this part from there/);
  const split = await together.propose([BODY, LID], choose(28, 29));
  assert.deepEqual([split.problems.map(p => [p.code, p.index]), split.mapping], [[["shared-nozzle", 2]], undefined]);
  const print = await together.print({ auto_match_ams: undefined, ams_mapping: slotsOf(shared.mapping) });
  assert.notEqual(print.isError, true, print.content?.[0]?.text);
});

for (const [name, docks, code, message] of [
  ["no dock has its nozzle", [{ dock: 0, color: BLACK }, { dock: 8, color: WHITE }], "nozzle-mismatch",
    "“Lid” was sliced for PLA on a 0.6 mm high flow nozzle, and no verified dock has both. Load PLA on a 0.6 mm high flow dock, then try again."],
  ["the dock that may fit is unverified", [{ dock: 4, color: BLACK, ...HF06, stat: 164 }, { dock: 8, color: WHITE }], "nozzle-mismatch",
    "“Lid” was sliced for PLA on a 0.6 mm high flow nozzle, and no verified dock has both. H3C nozzle at AMS-3H dock 5 is unverified. Re-read that hotend in Bambu Studio, then refresh the spools."],
  ["its material isn't loaded", [{ dock: 8, color: WHITE, material: "PETG", sku: "GFG00" }], "material-not-loaded",
    "No PLA spool is loaded for “Body”, and this file was sliced for PLA. Load one, then try again."],
]) {
  test(`a sliced H3C proposal says why a part can't print: ${name}`, async t => {
    const run = await server(t, rack(docks), { file: mixed });
    const answer = await run.propose([BODY, LID]);
    assert.deepEqual(answer.problems.map(p => [p.code, p.message]), [[code, message]]);
    assert.equal(answer.mapping, undefined);
    assert.ok(answer.proposal.some(row => row.verdict === "none"));
    assert.deepEqual(await run.events(), []);
  });
}

test("a second dock is asked for when one nozzle must serve two hotend groups", async t => {
  const run = await server(t, rack([{ dock: 0, color: WHITE, type: "HH01" }, { dock: 8, color: WHITE }]));
  const answer = await run.propose([BODY, LID]);
  assert.deepEqual(answer.problems, [{ code: "insufficient-spools", index: 2,
    message: "“Lid” was sliced for PLA on a 0.4 mm standard nozzle, and every dock that fits prints another part. Load PLA on another 0.4 mm standard dock, then try again." }]);
});

test("sliced_project reports a file that can't print and refuses a malformed request", async t => {
  const run = await server(t, rack(MIXED_RACK), { file: mixed });
  const answer = await run.propose([BODY, LID], { sliced_project: { three_mf_path: run.file, plate_index: 4 } });
  assert.deepEqual(answer.problems.map(p => p.code), ["sliced-file"]);
  assert.match(answer.problems[0].message, /selected plate 5 has no printable/);
  assert.equal(answer.mapping, undefined);
  assert.ok(answer.trays.length);
  for (const extra of [{ sliced: false }, { sliced: undefined }, { sliced_project: null }, { sliced_project: { three_mf_path: run.file } },
    { sliced_project: { three_mf_path: run.file, plate_index: "0" } }, { sliced_project: { three_mf_path: run.file, plate_index: -1 } },
    { sliced_project: { three_mf_path: run.file, plate_index: 0, plate: 1 } }]) {
    const result = await run.propose([BODY, LID], extra);
    assert.equal(result.isError, true, JSON.stringify(extra));
    assert.match(result.content[0].text, /Invalid sliced_project/);
  }
  assert.equal((await run.propose([BODY, LID], { sliced_project: { three_mf_path: run.file + ".gone.3mf", plate_index: 0 } })).isError, true);
});

test("the file's exact material is required, and other printers keep their matching", async t => {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-sliced-plate-"));
  const file = await sliced(dir, { gcode: job.replace("filament_type = PLA;PLA","filament_type = PLA-CF;PLA"), project: { filament_type: ["PLA-CF", "PLA"] } });
  const tool = { diameterMm: 0.4, flow: "standard" };
  const plate = await inspectSlicedPlate({ path: file, plateIndex: 0 }, "h3c", new Map([[28, tool], [29, tool]]));
  assert.deepEqual(plate.parts.map(({ index, material }) => [index, material]), [[1, "PLA-CF"], [2, "PLA"]]);
  const tray = (slot, material, colour = BLACK) => ({ slot, label: String(slot), name: material, colour, material, filamentId: "GFA00", feed: "ams", sliceable: true });
  const filaments = [{ index: 1, colour: BLACK }, { index: 2, colour: BLACK }];
  const slotFor = (trays, slicedPlate) => slotsOf(proposeFilaments({ trays, filaments, sliced: true, slicedPlate }).mapping);
  assert.deepEqual(slotFor([tray(28, "PLA"), tray(29, "PLA-CF")], plate), [29, 28]);
  // No fixed tools: two filaments of one colour may share a spool, as before, but only in the file's materials.
  const parts = [{ index: 1, material: "PETG" }, { index: 2, material: "PETG" }];
  assert.deepEqual(slotFor([tray(0, "PLA"), tray(1, "PETG", WHITE)], { parts }), [1, 1]);
});

// Both filaments print from hotend group 0.
const sharedJob = job.replace("filament_nozzle_map = 1,0", "filament_nozzle_map = 0,0");
for (const [name, plate, docks, expected] of [
  ["identical filaments", { colors: [WHITE, WHITE] }, [{ dock: 0, color: WHITE }, { dock: 8, color: WHITE }], [28, 28]],
  ["the one colour either names", { colors: [undefined, WHITE], project: { filament_colour: [WHITE, WHITE] } }, [{ dock: 0, color: BLACK }, { dock: 8, color: WHITE }], [36, 36]],
  ["two colours and two spools", {}, [{ dock: 0, color: WHITE }, { dock: 8, color: BLACK }], [[0, "color_mismatch"], [1, "color_mismatch"]]],
  ["two products", { skus: ["GFA00", "GFA01"] }, [{ dock: 0, color: WHITE }, { dock: 8, color: BLACK, sku: "GFA01" }], [[0, "no_loaded_match"], [1, "no_loaded_match"]]],
]) {
  test(`H3C auto-match gives filaments that share a hotend one dock: ${name}`, async t => {
    const run = await server(t, rack(docks), { file: { gcode: sharedJob, ...plate } });
    const resolved = await run.resolve(), printed = await run.print();
    if (Array.isArray(expected[0])) {
      assert.deepEqual(resolved.missing.map(m => [m.filament_position, m.reason]), expected);
      assert.equal(printed.isError, true);
      return assert.deepEqual(await run.events(), []);
    }
    assert.deepEqual([resolved.status, resolved.ams_slots, slotsOf(resolved.matches)], ["matched", expected, expected]);
    assert.notEqual(printed.isError, true, printed.content?.[0]?.text);
    assert.deepEqual((await run.events()).at(-1).print.ams_mapping, expected);
  });
}

// PLA-CF and PLA share a temperature family, but the sliced material types are distinct.
for (const [material, sku] of [["PETG", "GFG00"], ["PLA-CF", "GFA50"]]) test(`PLA and ${material} parts that share a hotend are never given one dock`, async t => {
  const run = await server(t, rack([{ dock: 0, color: WHITE }, { dock: 1, color: BLACK, material, sku }]), {
    file: { gcode: sharedJob.replace("filament_type = PLA;PLA", `filament_type = PLA;${material}`), project: { filament_type: ["PLA", material] }, skus: ["GFA00", sku] } });
  const painted = [{ index: 2, colour: BLACK, material }];
  for (const [filaments, extra] of [[[BODY], { painted, ...choose(28) }], [[BODY], { painted }], [[BODY, LID], {}], [[BODY, LID], choose(28, 28)], [[BODY, LID], choose(28, 29)]]) {
    const answer = await run.propose(filaments, extra);
    assert.equal(answer.mapping, undefined, JSON.stringify(extra));
    assert.deepEqual(answer.problems, [{ code: "sliced-file",
      message: `This sliced file can’t be printed as it is: filaments 1 and 2 share one nozzle but were sliced for PLA and ${material}. Slice the model again with a nozzle for each.` }]);
  }
  assert.deepEqual((await run.resolve()).missing.map(m => m.reason), ["no_loaded_match", "no_loaded_match"]);
  const printed = await run.print();
  assert.match(printed.content[0].text, new RegExp(`GFA00 \\(0\\.4 mm standard, sharing one hotend with ${sku}\\)`));
  const manual = await run.print({ auto_match_ams: undefined, ams_slots: [28, 28] });
  assert.match(manual.content[0].text, material === "PETG"
    ? /Reported material PLA in slot 28 contradicts declared PETG/
    : /Reported material PLA in slot 28 does not match the sliced filament PLA-CF/);
  assert.deepEqual(await run.events(), []);
});

test("a drying pair stays visible while both proposal and dispatch use the idle zone", async t => {
  const status = rack([{dock: 5, color: WHITE}, {dock: 0, color: WHITE}, {dock: 8, color: BLACK}]);
  status.raw.ams.ams[0].zone_info[0].dry_time = 10;
  const run = await server(t, status);
  const answer = await run.propose([BODY, LID]);
  assert.match(answer.unavailable.find(spool => spool.slot === 33).reason, /drying zone/);
  assert.deepEqual(slotsOf(answer.mapping), [28, 36]);
  assert.deepEqual((await run.resolve()).ams_slots, [28, 36]);
  const automatic = await run.print();
  assert.notEqual(automatic.isError, true, automatic.content?.[0]?.text);
  assert.deepEqual((await run.events()).at(-1).print.ams_mapping, [28, 36]);
});

test("a chosen dock is checked against every part its hotend prints", () => {
  const nozzle = { diameter: 0.4, flow: "standard" }, tool = { diameterMm: 0.4, flow: "standard" };
  const tray = (slot, material) => ({ slot, label: String(slot), name: material, colour: WHITE, material, filamentId: "GFA00", feed: "ams", sliceable: true });
  for (const material of ["PLA", "PETG", "PLA-CF"]) {
    const answer = proposeFilaments({ trays: [tray(28, "PLA"), tray(29, material)], sliced: true, filaments: [BODY], painted: [{ index: 2 }], ...choose(28),
      slicedPlate: { tools: new Map([[28, tool], [29, tool]]), parts: [{ index: 1, material: "PLA", group: 0, nozzle }, { index: 2, material, group: 0, nozzle }] } });
    assert.deepEqual([slotsOf(answer.mapping), answer.problems.length], material === "PLA" ? [[28, 28], 0] : [[], 1], material);
  }
});

test("a nozzle type the sliced file declares must be the dock's", async t => {
  const declared = value => ({ plate: [0, 1], colors: [WHITE, WHITE], gcode: `; nozzle_type = ${value}\n` + job, project: { nozzle_type: [value] } });
  const docks = [{ dock: 0, color: WHITE }, { dock: 1, color: WHITE, type: "HS00" }, { dock: 8, color: WHITE, type: "HS00" }];
  const run = await server(t, rack(docks), { file: declared("stainless_steel") });
  const lid = { ...LID, colour: WHITE };
  assert.deepEqual((await run.resolve()).ams_slots, [29, 36]);
  const proposed = await run.propose([BODY, lid]);
  assert.deepEqual([proposed.problems, slotsOf(proposed.mapping)], [[], [29, 36]]);
  assert.deepEqual(proposed.unavailable.map(({ slot, reason }) => [slot, reason]),
    [[28, "AMS-3H 1 holds PLA on a 0.4 mm standard hardened steel nozzle. This sliced plate needs PLA on 0.4 mm standard stainless steel."]]);
  assert.equal((await run.propose([BODY, lid], choose(28, 36))).problems[0].code, "nozzle-mismatch");
  // The dispatch check has always refused that dock; what is matched now passes it.
  assert.match((await run.print({ auto_match_ams: undefined, ams_slots: [28, 36] })).content[0].text, /type is unknown or does not match/);
  assert.deepEqual(await run.events(), []);
  const printed = await run.print();
  assert.notEqual(printed.isError, true, printed.content?.[0]?.text);
  assert.deepEqual((await run.events()).at(-1).print.ams_mapping, [29, 36]);

  const other = await server(t, rack(docks), { file: declared("tungsten_carbide") });
  assert.match((await other.print()).content[0].text, /GFA00 \(0\.4 mm standard tungsten carbide\)/);
  assert.equal((await other.propose([BODY, lid])).mapping, undefined);
});

// Partly fed (bit 5 without engagement), holding another filament, or an empty High Flow hotend, which the AMS-3H can't load.
for (const [name, bad, plate = {}] of [
  ["partly fed", { stat: 33 }], ["partly fed, information reliable", { stat: 32 }], ["loaded with another filament", { fila: "GFA16" }],
  ["an empty High Flow hotend", { stat: 0, type: "HH01" }, { gcode: job.replace("nozzle_volume_type = Standard", "nozzle_volume_type = High Flow")
    .replaceAll("Direct Drive Standard", "Direct Drive High Flow").replace("filament_volume_map = 0,0", "filament_volume_map = 1,1") }],
]) {
  test(`a dock dispatch would refuse never wins over a usable one: ${name}`, async t => {
    const tool = bad.type ? { type: bad.type } : {};
    const run = await server(t, rack([{ dock: 0, color: WHITE, ...bad }, { dock: 1, color: BLACK, ...tool }, { dock: 8, color: WHITE, ...tool }]), { file: plate });
    // Sent to that dock, the same file is refused.
    assert.match((await run.print({ auto_match_ams: undefined, ams_slots: [28, 29] })).content[0].text, /must be engaged|different filaments/);
    assert.deepEqual(await run.events(), []);
    assert.deepEqual((await run.resolve()).ams_slots, [36, 29]);
    const proposed = await run.propose([BODY, LID]);
    assert.deepEqual([proposed.problems, slotsOf(proposed.mapping), slotsOf(proposed.unavailable)], [[], [36, 29], [28]]);
    const printed = await run.print();
    assert.notEqual(printed.isError, true, printed.content?.[0]?.text);
    assert.deepEqual((await run.events()).at(-1).print.ams_mapping, [36, 29]);

    const only = await server(t, rack([{ dock: 0, color: WHITE, ...bad }, { dock: 1, color: BLACK, ...tool }]), { file: plate });
    const reason = "The hotend at AMS-3H 1 is neither loaded with this spool nor empty and ready to load it. Load this spool into it on the printer, then refresh the spools.";
    const blocked = await only.propose([BODY, LID], choose(28, 29));
    assert.deepEqual([blocked.problems, blocked.mapping, blocked.unavailable[0].reason], [[{ code: "nozzle-mismatch", index: 1, message: reason }], undefined, reason]);
    assert.ok((await only.print()).content[0].text.includes(reason));
    assert.deepEqual(await only.events(), []);
  });
}

test("an empty hotend is used only by a file that loads it, and after an equal one that is loaded", async t => {
  const docks = [{ dock: 0, color: WHITE, stat: 0 }, { dock: 1, color: BLACK, stat: 0 }];
  const run = await server(t, rack(docks));
  assert.deepEqual([slotsOf((await run.propose([BODY, LID])).mapping), (await run.resolve()).ams_slots], [[28, 29], [28, 29]]);
  const printed = await run.print();
  assert.notEqual(printed.isError, true, printed.content?.[0]?.text);
  const spare = await server(t, rack([...docks, { dock: 8, color: WHITE }]));
  assert.deepEqual([slotsOf((await spare.propose([BODY, LID])).mapping), (await spare.resolve()).ams_slots], [[36, 29], [36, 29]]);

  // Without Studio's M620/M621 bracket around T1, nothing shows that filament 2 is loaded.
  const file = { gcode: job.replace("M620 S1A\nM650.11 A57 B52\nT1\n", "T1\n").replace("M621 S1A\n", "") };
  const unfed = await server(t, rack(docks), { file });
  const reason = "The hotend at AMS-3H 2 is empty, and this sliced file doesn’t load it. Load its spool on the printer, then try again.";
  assert.equal((await unfed.propose([BODY, LID], choose(28, 29))).problems[0].message, reason);
  assert.ok((await unfed.print()).content[0].text.includes(reason));
  assert.deepEqual(await unfed.events(), []);
  const loaded = await server(t, rack([...docks, { dock: 4, color: BLACK }]), { file });
  assert.deepEqual([slotsOf((await loaded.propose([BODY, LID])).mapping), (await loaded.resolve()).ams_slots], [[28, 32], [28, 32]]);
  // The one loaded dock is left for the part that needs it.
  const same = await server(t, rack([{ dock: 0, color: WHITE, stat: 0 }, { dock: 1, color: WHITE }]), { file: { ...file, colors: [WHITE, WHITE] } });
  assert.deepEqual([slotsOf((await same.propose([BODY, { ...LID, colour: WHITE }])).mapping), (await same.resolve()).ams_slots], [[28, 29], [28, 29]]);
  const sent = await same.print();
  assert.notEqual(sent.isError, true, sent.content?.[0]?.text);
});

test("automatic assignment reserves the engaged tool for the part that cannot load a spool", async t => {
  const file = { gcode: job.replace("M620 S1A\nM650.11 A57 B52\nT1\n", "T1\n").replace("M621 S1A\n", ""), colors: [WHITE, WHITE] };
  const run = await server(t, rack([{ dock: 0, color: WHITE, stat: 0 }, { dock: 1, color: WHITE }]), { file });
  assert.deepEqual((await run.resolve()).ams_slots, [28, 29]);
  const sent = await run.print();
  assert.notEqual(sent.isError, true, sent.content?.[0]?.text);
  assert.deepEqual((await run.events())[1].print.ams_mapping, [28, 29]);
});

test("an interactive proposal can suggest a close colour that an automatic send must not substitute", async t => {
  const file = { gcode: job.replace("M620 S1A\nM650.11 A57 B52\nT1\n", "T1\n").replace("M621 S1A\n", ""), colors: [WHITE, WHITE] };
  const run = await server(t, rack([{ dock: 0, color: "#FAFAFA", stat: 0 }, { dock: 1, color: WHITE }]), { file });
  assert.deepEqual(slotsOf((await run.propose([BODY, { ...LID, colour: WHITE }])).mapping), [28, 29]);
  assert.equal((await run.resolve()).status, "missing");
  assert.equal((await run.print()).structuredContent.printOutcome, "not-sent");
  assert.deepEqual(await run.events(), []);
});

test("header-only PLA-CF keeps its type for proposals, automatic matching and direct dispatch", async t => {
  const gcode = job.replace("filament_type = PLA;PLA", "filament_type = PLA;PLA-CF");
  const status = rack([{dock: 0, color: WHITE}, {dock: 1, color: BLACK}]);
  const header = await server(t, status, {file: {gcode, project:{filament_type:undefined}}});
  assert.equal((await header.propose([BODY,LID])).mapping, undefined);
  assert.equal((await header.resolve()).missing.length, 1);
  const manual = await header.print({auto_match_ams:undefined, ams_slots:[28,29]});
  assert.match(manual.content[0].text, /does not match the sliced filament PLA-CF/);
  assert.deepEqual(await header.events(), []);
  const disagree = await server(t, status, {file: {gcode}});
  const proposal = await disagree.propose([BODY,LID]);
  assert.match(proposal.problems[0].message, /contradictory filament material/);
  const mismatch = await disagree.print({auto_match_ams:undefined, ams_slots:[28,29]});
  assert.match(mismatch.content[0].text, /contradictory filament material/);
  assert.deepEqual(await disagree.events(), []);
});

for (const [name, alter] of [
  ["unreported zone", raw => raw.ams.ams[0].zone_info[1].zone_slots.shift()],
  ["AMS busy", raw => { raw.ams_status = 1; }],
  ["AMS reading", raw => { raw.ams.tray_reading_bits = "10000000"; }],
  ["missing spool colour", raw => { delete raw.ams.ams[0].tray[0].tray_color; }],
]) test("H3C skips an ineligible dock for an engaged alternative: " + name, async t => {
  const status = rack([{dock:0, color:WHITE, stat: name.startsWith("AMS") ? 0 : 160}, {dock:1, color:BLACK}, {dock:8, color:WHITE}]);
  alter(status.raw);
  const run = await server(t, status);
  const proposal = await run.propose([BODY,LID]);
  assert.ok(proposal.unavailable.some(spool => spool.slot === 28));
  assert.deepEqual(slotsOf(proposal.mapping), [36,29]);
  assert.deepEqual((await run.resolve()).ams_slots, [36,29]);
  const posted = await run.print();
  assert.notEqual(posted.isError, true, posted.content?.[0]?.text);
  assert.deepEqual((await run.events()).at(-1).print.ams_mapping, [36,29]);
});

test("automatic resolution never aliases an invalid HT slot to its occupied neighbour", async t => {
  const tray = (id, color) => ({ id, state: 11, tray_type: "PLA", tray_info_idx: "GFA00", tray_color: color + "FF" });
  const run = await server(t, {connected:true, model:"p1s", serial:"01PTEST", raw:{nozzle_diameter:"0.4"},
    ams:{tray_now:"255",ams:[{id:"128",tray:[tray("1","FFFFFF")]},{id:"0",tray:[tray("0","000000"),tray("1","FFFFFF")]}]}}, {file:mixed});
  assert.deepEqual((await run.resolve()).ams_slots, [1,0]);
});

test("H3C keeps idle empty auto-feed docks visible in proposals while another dock is printing, and names a loading dock accurately", async t => {
  // Mirrors a live 9-dock H3C rack during an active print (gcode_state RUNNING, ams_status 768):
  // docks 1,3,5,7,9 engaged (dock 7 picked up at id 0 and actively printing), docks 2,4,6 empty auto-feed (stat 1), dock 8 TPU285.
  const status = rack([
    { dock: 0, color: "#5B6579", stat: 160 },
    { dock: 1, color: "#C2E189", stat: 0 },
    { dock: 2, color: "#FEC600", stat: 160 },
    { dock: 3, color: "#E8DBB7", stat: 0 },
    { dock: 4, color: "#77EDD7", stat: 160 },
    { dock: 5, color: "#939393", stat: 0 },
    { dock: 6, color: "#F9C1BD", stat: 176 },
    { dock: 7, color: "#FF6A13", stat: 0, type: "HT01" },
    { dock: 8, color: "#3F231C", stat: 160 },
  ]);
  status.raw.gcode_state = "RUNNING";
  status.raw.ams_status = 768;
  // Unreliable bit 0 set on empty auto-feed docks as H3C 01.01.03.00 reports them; picked dock 7 at id 0.
  for (const d of [1, 3, 5]) status.raw.device.nozzle.info[d].stat = 1;
  status.raw.device.nozzle.info[7].base_type = 1;
  status.raw.device.nozzle.info[7].snow = (255 - 7) << 8;
  status.raw.device.nozzle.info[6].id = 0;
  status.raw.device.nozzle.exist = (status.raw.device.nozzle.exist & ~(1 << 22)) | 1;
  status.raw.ams.ams[0].tray[6].print_status = 1;

  const run = await server(t, status);
  const proposal = await run.propose([]);
  // All 8 Standard docks (1..7 and 9) remain available for preview; only TPU285 dock 8 is unavailable.
  assert.deepEqual(proposal.trays.map(tr => tr.slot), [28, 29, 30, 31, 32, 33, 34, 36]);
  assert.deepEqual(proposal.unavailable?.map(tr => tr.slot), [35]);
  assert.match(proposal.unavailable[0].reason, /TPU285/);

  // While the active dock is transiently mid-feed (bit 5 set without engagement), it reports feeding/printing rather than unloaded.
  const loading = structuredClone(status);
  loading.raw.device.nozzle.info[6].stat = 32;
  const runLoading = await server(t, loading);
  const loadingProposal = await runLoading.propose([]);
  assert.deepEqual(loadingProposal.trays.map(tr => tr.slot), [28, 29, 30, 31, 32, 33, 36]);
  const dock7 = loadingProposal.unavailable.find(tr => tr.slot === 34);
  assert.ok(dock7, "loading dock stays visible in unavailable");
  assert.match(dock7.reason, /currently feeding or printing/);

  // Dispatch still refuses empty docks while ams_status !== 0.
  assert.match((await run.print({ auto_match_ams: undefined, ams_slots: [29, 31] })).content[0].text, /not ready|busy|engaged|print/i);
  assert.deepEqual(await run.events(), []);
});

// White PLA on a 0.4 mm Standard hotend, and blue 2.85 mm TPU on a 0.6 mm TPU285 one.
const BLUE = "#84C4E3";
const soft = {gcode: tpuJob, skus: tpuProject.filament_ids, colors: [WHITE, BLUE], project: tpuProject};
// Only the TPU part prints, and the file loads it first.
const softOnly = { ...soft, plate: [1], gcode: soft.gcode.replace("M650.1 S0", "M650.1 S1").replace("M104 I0 S140", "M104 I1 S140")
  .replaceAll("F623.628 H0.4", "F997.805 H0.6").replace("V10.3938", "V16.6301")
  .replace("M620 S0A\nT0\nM621 S0A", "M620 S1A\nT1\nM621 S1A").replace(/(G1 X20 Y20 E1\n)[^]*?M621 S1A\n/, "$1") };
/** White PLA at dock 1, and at another dock black AMS-3H PLA beside a 0.6 mm TPU285 hotend and its external spool. */
const softRack = (dock = 7, change) => fitTpu285(rack([{ dock: dock ? 0 : 4, color: WHITE }, { dock, color: BLACK }]), dock, { diameter: "0.6", ...change });
/** The same blue TPU at docks 8 and 9, loaded only at dock 9 unless `first`. */
const twoSoftDocks = (first = false) => {
  const status = softRack(7, { loaded: first }), { vir_slot } = status.raw;
  fitTpu285(status, 8, { diameter: "0.6", loaded: !first });
  status.raw.vir_slot = vir_slot.map(spool => spool.id === "247" ? { ...spool, ...TPU75A } : spool);
  return status;
};
const none = { ams_id: 255, slot_id: 255 };

for (const [name, file, dock, args, wire] of [
  ["AMS-3H and external spools together", soft, 7, {}, { ams_mapping: [28, 248], ams_mapping2: [{ ams_id: 32, slot_id: 0 }, { ams_id: 248, slot_id: 0 }], use_ams: true }],
  // Studio leaves the two IDs it uses on other printers out of the flat mapping, and counts only those as external.
  ["AMS-3H and dock 1's external spool together", soft, 0, {}, { ams_mapping: [32, -1], ams_mapping2: [{ ams_id: 32, slot_id: 4 }, { ams_id: 255, slot_id: 0 }], use_ams: true }],
  ["dock 8's external spool alone", softOnly, 7, {}, { ams_mapping: [-1, 248], ams_mapping2: [none, { ams_id: 248, slot_id: 0 }], use_ams: true }],
  ["dock 9's external spool alone", softOnly, 8, {}, { ams_mapping: [-1, 247], ams_mapping2: [none, { ams_id: 247, slot_id: 0 }], use_ams: true }],
  ["dock 2's external spool alone", softOnly, 1, {}, { ams_mapping: [-1, -1], ams_mapping2: [none, { ams_id: 254, slot_id: 0 }], use_ams: false }],
  ["dock 1's external spool alone", softOnly, 0, {}, { ams_mapping: [-1, -1], ams_mapping2: [none, { ams_id: 255, slot_id: 0 }], use_ams: false }],
  ["an explicit slot", softOnly, 7, { auto_match_ams: undefined, ams_slots: [248] }, { ams_mapping: [-1, 248], ams_mapping2: [none, { ams_id: 248, slot_id: 0 }], use_ams: true }],
  ["an explicit slot from a client that calls it no AMS", softOnly, 7, { auto_match_ams: undefined, ams_slots: [248], use_ams: false },
    { ams_mapping: [-1, 248], ams_mapping2: [none, { ams_id: 248, slot_id: 0 }], use_ams: true }],
  ["an explicit project mapping", soft, 7, { auto_match_ams: undefined, ams_mapping: [28, 248] }, { ams_mapping: [28, 248], ams_mapping2: [{ ams_id: 32, slot_id: 0 }, { ams_id: 248, slot_id: 0 }], use_ams: true }],
]) test("a TPU285 plate is sent as Bambu Studio sends it: " + name, async t => {
  // Studio's own mapping leaves out a spool that a person must load, so that one is named here.
  const byHand = { auto_match_ams: undefined, ams_slots: file === soft ? [dock ? 28 : 32, 255 - dock] : [255 - dock] };
  await Promise.all([false, true].map(async loaded => {
    const run = await server(t, softRack(dock, { loaded }), { file, env: {BAMBU_STUDIO_CONFIG: ""} });
    const result = await run.print(loaded || "auto_match_ams" in args ? args : byHand);
    assert.notEqual(result.isError, true, result.content?.[0]?.text);
    const [upload, publish, ...rest] = await run.events();
    assert.deepEqual(rest, []);
    assert.deepEqual(upload, { action: "upload", sha256: run.sha256 });
    const { ams_mapping, ams_mapping2, use_ams } = publish.print;
    assert.deepEqual({ ams_mapping, ams_mapping2, use_ams }, wire);
    // Studio warns that an unloaded external spool may pause the print, and sends it.
    const reply = JSON.parse(result.content[0].text);
    assert.equal(reply.calibration.resolved.auto_flow_cali, file === softOnly ? 0 : 2);
    assert.equal(publish.print.flow_cali, 0);
    assert.deepEqual(reply.manualFeedSlots, loaded ? undefined : [255 - dock]);
    assert.equal(new RegExp(`${dock + 1}-Ext isn't in its hotend yet`).test(reply.message), !loaded);
  }));
});

test("auto-match takes only the external spool the plate was sliced for", async t => {
  await Promise.all([
    [{}, /GFU06 \(0\.6 mm TPU285.*No filament is set for the external spool 8-Ext/],
    [{ ...TPU75A, tray_info_idx: "GFU97" }, /GFU06 \(0\.6 mm TPU285/],
    [{ ...TPU75A, tray_info_idx: "GFU01" }, /GFU06 \(0\.6 mm TPU285/],
  ].map(async ([spool, reason]) => {
    const run = await server(t, softRack(7, { spool }), { file: soft });
    assert.equal((await run.resolve()).status, "missing");
    const refused = await run.print();
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, reason);
    assert.equal(refused.structuredContent.printOutcome, "not-sent");
    assert.deepEqual(await run.events(), []);
  }));
});

for (const [name, change, reason] of [
  ["another 2.85 mm filament", { spool: { ...TPU75A, tray_info_idx: "GFU97" } }, /8-Ext spool changed/],
  ["another colour", { spool: { ...TPU75A, tray_color: "000000FF" } }, /8-Ext spool changed/],
  ["no filament", { spool: {} }, /No filament is set for the external spool 8-Ext/],
  ["an ordinary hotend", { type: "HS01" }, /8-Ext is set to 2\.85 mm TPU \(GFU06\), which prints only from a TPU285 hotend/],
]) test("an external spool is bound from the match to the print: " + name, async t => {
  const run = await server(t, softRack(7, { loaded: true }), { file: soft, afterMatch: softRack(7, { loaded: true, ...change }) });
  const refused = await run.print();
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, reason);
  assert.equal(refused.structuredContent.printOutcome, "not-sent");
  assert.deepEqual(await run.events(), []);
});

test("auto-match leaves a spool that only a person can load to that person", async t => {
  const run = await server(t, softRack(), { file: soft });
  const answer = await run.resolve();
  assert.deepEqual([answer.status, answer.missing.map(({ filament_position, reason, slot }) => [filament_position, reason, slot])], ["missing", [[1, "manual_feed", 248]]]);
  const refused = await run.print();
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /GFU06 \(0\.6 mm TPU285\)\. The external spool 8-Ext isn't in its hotend yet.*choose it yourself: slot 248 in ams_slots/);
  assert.equal(refused.structuredContent.printOutcome, "not-sent");
  assert.deepEqual(await run.events(), []);
  // A loaded one of the same filament is matched instead.
  const both = await server(t, twoSoftDocks(), { file: soft });
  assert.deepEqual((await both.resolve()).ams_slots, [28, 247]);
  assert.notEqual((await both.print()).isError, true);
});

for (const [name, later, manual] of [
  ["pulled out", [{ loaded: true }, {}], [248]],
  ["loaded", [{}, { loaded: true }], undefined],
]) test("the result says what the last report before the print command shows: the spool was " + name + " during the upload", async t => {
  const [first, last] = later.map(change => softRack(7, change));
  const run = await server(t, first, { file: soft, afterMatch: [first, last] });
  const result = await run.print({ auto_match_ams: undefined, ams_slots: [28, 248] });
  assert.notEqual(result.isError, true, result.content?.[0]?.text);
  assert.deepEqual((await run.events()).map(({ action }) => action), ["upload", "publish"]);
  const reply = JSON.parse(result.content[0].text);
  assert.deepEqual(reply.manualFeedSlots, manual);
  assert.equal(/8-Ext isn't in its hotend yet/.test(reply.message), !!manual);
});

for (const [when, reports, events] of [
  ["before the upload", [{}], []],
  ["during the upload", [{ loaded: true }, { loaded: true }, {}], ["upload"]],
]) test(`auto-match never turns into hand feeding: the external spool left its hotend ${when}`, async t => {
  const run = await server(t, softRack(7, { loaded: true }), { file: soft, afterMatch: reports.map(change => softRack(7, change)) });
  // Agreeing to load a spool by hand is for one the person chose.
  const refused = await run.print({ expected_spools: [{ ...expected[1], manualFeed: true }] });
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /8-Ext isn't in its hotend yet.*Load it first, or choose it yourself: slot 248 in ams_slots/);
  assert.deepEqual([refused.structuredContent.printOutcome, refused.structuredContent.code], ["not-sent", "printer-not-ready"]);
  assert.deepEqual((await run.events()).map(({ action }) => action), events);
});

test("a chosen external spool is sent for hand feeding unless the person was told it wouldn't need any", async t => {
  const loaded = { loaded: true };
  await Promise.all([
    // Never told: refused in whichever report first shows it.
    [false, [{}], undefined, []],
    [false, [loaded, {}], undefined, []],
    [false, [loaded, loaded, {}], undefined, ["upload"]],
    [false, [loaded], [], ["upload", "publish"]],
    // Told, or a client that doesn't say: Studio's warning, and the print is sent.
    [true, [{}], [248], ["upload", "publish"]],
    [true, [loaded], [], ["upload", "publish"]],
    [undefined, [loaded, loaded, {}], [248], ["upload", "publish"]],
  ].map(async ([manualFeed, reports, manual, events]) => {
    const [first, ...later] = reports.map(change => softRack(7, change)), label = JSON.stringify([manualFeed, reports]);
    const run = await server(t, first, { file: soft, afterMatch: later });
    const result = await run.print({ ...chosen, expected_spools: [{ ...expected[0], manualFeed: false }, { ...expected[1], manualFeed }] });
    assert.equal(!!result.isError, !manual, label + result.content?.[0]?.text);
    assert.deepEqual((await run.events()).map(({ action }) => action), events, label);
    if (manual) return assert.deepEqual(JSON.parse(result.content[0].text).manualFeedSlots ?? [], manual, label);
    assert.match(result.content[0].text, /8-Ext isn't in its hotend yet.*It was ready when you chose it/);
    assert.deepEqual([result.structuredContent.printOutcome, result.structuredContent.code], ["not-sent", "printer-not-ready"]);
  }));
});

const expected = [{ index: 1, slot: 28, colour: WHITE, material: "PLA", filamentId: "GFA00" }, { index: 2, slot: 248, colour: BLUE, material: "TPU", filamentId: "GFU06" }];
const chosen = { auto_match_ams: undefined, ams_slots: [28, 248], expected_spools: expected };
test("print_3mf stops when a chosen spool changed after the last recheck", async t => {
  const black = { tray_info_idx: "GFU97", tray_type: "TPU", tray_color: "000000FF" };
  await Promise.all([
    // Without expected_spools the swap can't be known, so existing clients keep what they had.
    [{ expected_spools: undefined }, [black], undefined, 1],
    [{}, [TPU75A], undefined, 1],
    [{ ams_slots: undefined, ams_mapping: [28, 248] }, [TPU75A], undefined, 1],
    [{}, [black], /chosen for filament 2 changed/, 0],
    [{ ams_slots: undefined, ams_mapping: [28, 248] }, [black], /chosen for filament 2 changed/, 0],
    [{}, [{ ...TPU75A, tray_color: "000000FF" }], /chosen for filament 2 changed/, 0],
    [{}, [{ ...TPU75A, tray_info_idx: "GFU97" }], /chosen for filament 2 changed/, 0],
    [{}, [{ ...TPU75A, tray_color: undefined }], /chosen for filament 2 changed/, 0],
    // During the upload.
    [{}, [TPU75A, TPU75A, black], /spool.* changed/, 1],
  ].map(async ([change, spools, reason, uploads]) => {
    const [first, ...later] = spools.map(spool => softRack(7, { spool }));
    const run = await server(t, first, { file: soft, afterMatch: later });
    const result = await run.print({ ...chosen, ...change });
    assert.equal(!!result.isError, !!reason, result.content?.[0]?.text);
    if (reason) {
      assert.match(result.content[0].text, reason);
      assert.equal(result.structuredContent.printOutcome, "not-sent");
    }
    assert.deepEqual((await run.events()).map(({ action }) => action), [...uploads ? ["upload"] : [], ...reason ? [] : ["publish"]]);
  }));
});

test("expected_spools covers only what the plate prints, and never contradicts the mapping", async t => {
  const only = await server(t, softRack(), { file: softOnly });
  // Filament 1 isn't on this plate, so its spool can be anything.
  const unused = { ...expected[0], slot: 30, colour: "#123456", filamentId: "GFA99" };
  for (const expected_spools of [[unused, expected[1]], [{ ...expected[1], colour: "#84c4e3FF", material: "tpu" }], [unused], []])
    assert.notEqual((await only.print({ ...chosen, ams_slots: [248], expected_spools })).isError, true, JSON.stringify(expected_spools));
  const run = await server(t, softRack(), { file: soft });
  const { index, ...unnumbered } = expected[1];
  for (const [expected_spools, reason] of [
    [[expected[0], { ...expected[1], slot: 247 }], /has filament 2 in slot 247, but this print takes it from slot 248/],
    ...[null, {}, "248", [null], [unnumbered], [expected[1], expected[1]], [{ ...expected[1], index: 0 }], [{ ...expected[1], slot: "248" }], [{ ...expected[1], colour: "84C4E3" }],
      [{ ...expected[1], material: " " }], [{ ...expected[1], filamentId: undefined }], [{ ...expected[1], manualFeed: null }], [{ ...expected[1], manualFeed: "false" }]].map(value => [value, /Invalid expected_spools/]),
  ]) {
    const refused = await run.print({ ...chosen, expected_spools });
    assert.equal(refused.isError, true, JSON.stringify(expected_spools));
    assert.match(refused.content[0].text, reason);
  }
  assert.deepEqual(await run.events(), []);
});

test("an explicit mapping can't send a plate to the wrong feed", async t => {
  const run = await server(t, softRack(), { file: soft });
  for (const [ams_slots, reason, extra] of [
    [[28, 35], /dock 8 is a TPU285 hotend, which only prints 2\.85 mm TPU from an external spool/],
    [[28, 28], /one distinct AMS-3H tray or external spool/],
    [[248, 28], /contradicts declared PLA|flow variant|diameter does not match/],
    [[28, 255], /one distinct AMS-3H tray or external spool on its own dock/],
    [[28, 246], /247–255/],
    [[28, 256], /247–255/],
    [[28, 248], /maps an AMS-3H tray, so it can't be sent with use_ams: false/, { use_ams: false }],
  ]) {
    const refused = await run.print({ auto_match_ams: undefined, ams_slots, ...extra });
    assert.equal(refused.isError, true, JSON.stringify(ams_slots));
    assert.match(refused.content[0].text, reason);
  }
  assert.deepEqual(await run.events(), []);
});

test("a sliced plate's proposal can mix AMS-3H and external spools, and says when one still has to be loaded", async t => {
  const parts = [{ index: 1, colour: WHITE }, { index: 2, colour: BLUE }];
  const run = await server(t, softRack(), { file: soft });
  const proposal = await run.propose(parts);
  assert.deepEqual([proposal.mapping, proposal.problems], [[{ index: 1, slot: 28 }, { index: 2, slot: 248 }], []]);
  const spool = proposal.trays.find(tray => tray.slot === 248);
  assert.deepEqual([spool.label, spool.feed, spool.material, spool.filamentId], ["8-Ext", "external", "TPU", "GFU06"]);
  assert.equal(proposal.mixedFeeds, true);
  // The note belongs to the spool, so it stays right whichever one is chosen.
  assert.match(spool.manualFeedNote, /^The external spool 8-Ext isn't in its hotend yet, so the printer may pause until you load it\.$/);
  assert.equal(proposal.trays.find(tray => tray.slot === 28).manualFeedNote, undefined);
  assert.equal(proposal.proposal[1].note, undefined);
  assert.match(proposal.unavailable.find(tray => tray.slot === 35).reason, /dock 8 is a TPU285 hotend/);
  const identity = slot => { const { colour, material, filamentId } = proposal.trays.find(tray => tray.slot === slot); return { slot, colour, material, filamentId }; };
  const chosen = await run.propose(parts, { chosen: [{ index: 1, ...identity(28) }, { index: 2, ...identity(248) }] });
  assert.deepEqual([chosen.mapping, chosen.problems], [proposal.mapping, []]);
  const loaded = await (await server(t, softRack(7, { loaded: true }), { file: soft })).propose(parts);
  assert.equal(loaded.trays.find(tray => tray.slot === 248).manualFeedNote, undefined);
});

test("a loaded external spool is suggested before an equal one that a person must load, which keeps its note when chosen", async t => {
  const parts = [{ index: 1, colour: WHITE }, { index: 2, colour: BLUE }];
  await Promise.all([[false, 247, 248], [true, 248, 247]].map(async ([first, ready, byHand]) => {
    const run = await server(t, twoSoftDocks(first), { file: soft });
    const proposal = await run.propose(parts);
    assert.deepEqual(proposal.mapping, [{ index: 1, slot: 28 }, { index: 2, slot: ready }]);
    const picked = await run.propose(parts, { chosen: [{ index: 1, slot: 28 }, { index: 2, slot: byHand }] });
    assert.deepEqual([picked.mapping, picked.problems], [[{ index: 1, slot: 28 }, { index: 2, slot: byHand }], []]);
    assert.deepEqual(picked.trays.filter(tray => tray.manualFeedNote).map(tray => tray.slot), [byHand]);
  }));
});

test("a painted part of a sliced plate gets a spool that a person must load only when they choose it", async t => {
  const body = { index: 1, colour: WHITE }, paint = { index: 2, colour: BLUE }, both = [{ index: 1, slot: 28 }, { index: 2, slot: 248 }];
  const run = await server(t, softRack(), { file: soft });
  for (const extra of [{}, { chosen: [{ index: 1, slot: 28 }] }]) {
    const answer = await run.propose([body], { painted: [paint], ...extra });
    assert.deepEqual([answer.mapping, answer.problems.map(({ code, index }) => [code, index])], [undefined, [["manual-feed", 2]]]);
    assert.match(answer.problems[0].message, /^A painted part of this model needs 8-Ext .*8-Ext isn't in its hotend yet.*Load it first, or choose it for filament 2 to print anyway\.$/);
  }
  const picked = await run.propose([body, paint], { chosen: both });
  assert.deepEqual([picked.mapping, picked.problems], [both, []]);
  const loaded = await (await server(t, softRack(7, { loaded: true }), { file: soft })).propose([body], { painted: [paint] });
  assert.deepEqual([loaded.mapping, loaded.problems], [both, []]);
  const other = await (await server(t, twoSoftDocks(), { file: soft })).propose([body], { painted: [paint] });
  assert.deepEqual([other.mapping, other.problems], [[both[0], { index: 2, slot: 247 }], []]);
});

test("a sliced plate's proposal explains an external spool it can't use", async t => {
  const parts = [{ index: 1, colour: WHITE }, { index: 2, colour: BLUE }];
  await Promise.all([
    [{}, /^No filament is set for the external spool 8-Ext\. .*refresh the spools\.$/],
    [{ ...TPU75A, tray_info_idx: "GFU01" }, /GFU01.*isn't known to be 2\.85 mm/],
  ].map(async ([spool, reason]) => {
    const proposal = await (await server(t, softRack(7, { spool }), { file: soft })).propose(parts);
    assert.equal(proposal.mapping, undefined);
    assert.match(proposal.unavailable.find(tray => tray.slot === 248).reason, reason);
    assert.equal(proposal.problems.length, 1);
  }));
});

test("H3C prints mixed AMS-3H and external spools over Bambu Cloud and authenticated LAN (bambu_network)", async t => {
  const { externalSpools } = await import("./support/h3c.mjs");
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-h3c-cloud-"));
  const bridgeLog = path.join(dir, "fulu.jsonl");
  const quote = s => `'${String(s).replace(/'/g, "'\\''")}'`;
  const bridgeEnv = {
    BAMBU_NETWORK_BRIDGE_COMMAND: `${quote(process.execPath)} ${quote(fakeFuluHost)}`,
    BAMBU_NETWORK_CONFIG_DIR: path.join(dir, "config"),
    PJARCZAK_BAMBU_PLUGIN_DIR: path.join(dir, "plugins"),
    FAKE_FULU_LOG: bridgeLog,
    FAKE_FULU_LOGGED_IN: "1",
  };
  const TPU90A = { tray_info_idx: "GFU03", tray_type: "TPU", tray_color: "56B7E6FF", tray_diameter: "1.75", nozzle_temp_min: "200", nozzle_temp_max: "240" };
  const makeStatus = () => {
    const status = rack([{ dock: 5, color: "#939393", sku: "GFU02", material: "TPU-AMS" }, { dock: 6, color: "#56B7E6", sku: "GFU03", material: "TPU" }]);
    // Simulate real H3C in Cloud/Authorization Control mode (bit 29 set) with no USB drive and internal eMMC support.
    status.raw.fun = "14021FD1BB0F9CB3";
    status.raw.fun2 = "19F833B7F";
    status.raw.sdcard = false;
    status.raw.home_flag = -1066965872;
    status.raw.ams.tray_exist_bits = status.raw.ams.tray_read_done_bits = (1n << 33n).toString(16);
    status.raw.ams.ams[0].tray = [status.raw.ams.ams[0].tray[0], { id: "6", print_status: 0, state: 256 }];
    status.raw.vir_slot = externalSpools({ 249: TPU90A });
    Object.assign(status.raw.device.nozzle.info[1], { stat: 161, snow: (249 << 8) | 0, fila_id: "GFU03" });
    return status;
  };
  const dualTpuPlate = {
    gcode: job.replace("filament_type = PLA;PLA", "filament_type = TPU;TPU-AMS"),
    colors: ["#66C7FF", "#939393"],
    skus: ["GFU03", "GFU02"],
    project: { filament_type: ["TPU", "TPU-AMS"], filament_ids: ["GFU03", "GFU02"], filament_colour: ["#66C7FF", "#939393"] },
  };

  // Cloud route: no USB drive -> goes straight to net.start_print with H3C ams_mapping2, ams_mapping_info, and nozzles_info.
  const cloudRun = await server(t, makeStatus(), { file: dualTpuPlate, env: bridgeEnv });
  const cloudRes = await cloudRun.print({ connection_mode: "bambu_network", connection_type: "cloud", auto_match_ams: undefined, ams_slots: [249, 33] });
  assert.notEqual(cloudRes.isError, true, cloudRes.content?.[0]?.text);
  const cloudPayload = JSON.parse(cloudRes.content[0].text);
  assert.equal(cloudPayload.bridgeMethod, "net.start_print");
  assert.equal(cloudPayload.useAMS, true);
  assert.deepEqual(JSON.parse(cloudPayload.params.ams_mapping), [249, 33]);
  assert.deepEqual(JSON.parse(cloudPayload.params.ams_mapping2), [{ ams_id: 249, slot_id: 0 }, { ams_id: 32, slot_id: 5 }]);
  assert.deepEqual(JSON.parse(cloudPayload.params.ams_mapping_info).map(e => [e.ams, e.targetColor, e.filamentId]), [
    [249, "56B7E6FF", "GFU03"],
    [33, "939393FF", "GFU02"],
  ]);
  assert.equal(cloudPayload.params.nozzles_info, "[]");
  assert.equal(cloudPayload.params.task_use_ams, true);

  // Authenticated LAN route: no USB drive + internalPrintingSupported -> sets try_emmc_print: true on net.start_local_print.
  const lanRun = await server(t, makeStatus(), { file: dualTpuPlate, env: bridgeEnv });
  const lanRes = await lanRun.print({ connection_mode: "bambu_network", connection_type: "lan", auto_match_ams: undefined, ams_slots: [249, 33] });
  assert.notEqual(lanRes.isError, true, lanRes.content?.[0]?.text);
  const lanPayload = JSON.parse(lanRes.content[0].text);
  assert.equal(lanPayload.bridgeMethod, "net.start_local_print");
  assert.equal(lanPayload.params.try_emmc_print, true);
  assert.deepEqual(JSON.parse(lanPayload.params.ams_mapping2), [{ ams_id: 249, slot_id: 0 }, { ams_id: 32, slot_id: 5 }]);

  // Spool swap before dispatch is caught on bambu_network too.
  const swapped = makeStatus();
  swapped.raw.vir_slot = externalSpools({ 249: { ...TPU90A, tray_color: "000000FF" } });
  const swapRun = await server(t, makeStatus(), { file: dualTpuPlate, env: bridgeEnv, afterMatch: [makeStatus(), swapped] });
  const swapRes = await swapRun.print({ connection_mode: "bambu_network", connection_type: "cloud", auto_match_ams: undefined, ams_slots: [249, 33] });
  assert.equal(swapRes.isError, true);
  assert.match(swapRes.content[0].text, /7-Ext spool changed/);
});
