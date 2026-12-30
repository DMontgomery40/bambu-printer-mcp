import {trackedMkdtempSync} from './support/temp.mjs';
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import JSZip from "jszip";
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";

// Mocked printers never report a started job; tests that cover it opt back in.
process.env.BAMBU_DISPATCH_CHECK_MS = "0";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failure = "Required Bambu machine profile is missing nozzle_volume_type; select a matching machine and filament profile.";

async function start(t, { nativeResult, sliceSucceeds = false, sliceStalls = false, realSlice = false, slicerType = 'bambustudio', elicitDelayMs = 0, elicitation = true, confirmation = true, afterPublish, pushAfterPublish = false, env = {} } = {}) {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-auto-slice-"));
  const log = path.join(directory, "calls.jsonl");
  const elicitLog = path.join(directory, "elicitations.jsonl");
  const profile = path.join(directory, "process.json");
  fs.writeFileSync(profile, "{}");
  const profilesRoot = path.join(directory, 'profiles');
  fs.mkdirSync(path.join(profilesRoot, 'BBL', 'machine'), { recursive: true });
  const executable = path.join(directory, 'slicer');
  fs.writeFileSync(executable, `#!${process.execPath}\nrequire('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({action: 'cli'}) + '\\n');\n`, { mode: 0o755 });
  const makeProject = async (name, { sliced = false, checksumOnly = false } = {}) => {
    const zip = new JSZip();
    zip.file("3D/3dmodel.model", '<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>');
    if (sliced) {
      zip.file("Metadata/plate_1.gcode", "; printer_model = p1s\n; nozzle_diameter = 0.4\n; filament_type = PLA\n; filament_colour = #FFFFFF\n; curr_bed_type = Textured PEI Plate\nM104 S220\nM140 S60\nG1 X0 Y0\n");
      zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "p1s", nozzle_diameter: ["0.4"], filament_type: ["PLA"], curr_bed_type: "Textured PEI Plate" }));
      zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: [0] }));
    }
    if (checksumOnly) zip.file("Metadata/plate_1.gcode.md5", "12345678901234567890123456789012");
    const file = path.join(directory, name);
    fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
    return file;
  };
  const slicedOutput = await makeProject("auto-sliced.gcode.3mf", { sliced: true });
  const preload = path.join(directory, "boundaries.mjs");
  fs.writeFileSync(preload, `
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { STLManipulator } from ${JSON.stringify(pathToFileURL(path.join(root, "dist/stl/stl-manipulator.js")).href)};
import { BambuImplementation } from ${JSON.stringify(pathToFileURL(path.join(root, "dist/printers/bambu.js")).href)};
import { SlicerStalled } from ${JSON.stringify(pathToFileURL(path.join(root, "dist/refusal.js")).href)};
import { Server } from ${JSON.stringify(pathToFileURL(path.join(root, "node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js")).href)};
const log = (event) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(event) + '\\n');
const elicitInput = Server.prototype.elicitInput;
Server.prototype.elicitInput = function (params, options) {
  fs.appendFileSync(${JSON.stringify(elicitLog)}, JSON.stringify({ timeout: options?.timeout, message: params?.message }) + '\\n');
  return elicitInput.call(this, params, options);
};
${realSlice ? '' : `STLManipulator.prototype.sliceSTLWithResult = async function (file, _type, _path, _profile, _progress, _preset, options) {
  if (!(options?.signal instanceof AbortSignal)) throw new Error("automatic slicing lost the request signal");
  log({ action: 'slice', file, ...(options?.nozzleType ? { nozzleType: options.nozzleType } : {}), ...(options?.pauseAtLayers ? { pauseAtLayers: options.pauseAtLayers, slicePlate: options.slicePlate } : {}) });
  ${sliceSucceeds ? `return {path:${JSON.stringify(slicedOutput)},slicer_result:${JSON.stringify(nativeResult)}};` : sliceStalls ? `throw new SlicerStalled('Bambu Studio stopped slicing; nothing was sent to the printer.');` : `throw new Error(${JSON.stringify(failure)});`}
};`}
BambuImplementation.prototype.ftpUpload = async function (_host, _token, file, remote) { log({ action: 'upload', file, remote, sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex') }); };
let published = false;
BambuImplementation.prototype.getPrinter = async function () {
  log({ action: 'connection' });
  const printer = new EventEmitter();
  printer.publish = async (payload) => {
    published = true;
    log({ action: 'publish', payload });
    // A real printer pushes its next report on its own; the watcher must not poll for it.
    ${pushAfterPublish ? `setTimeout(() => printer.emit('rawMessage', 'device/TEST_SERIAL/report', Buffer.from(JSON.stringify({ print: ${JSON.stringify(afterPublish ?? {})} }))), 100);` : ""}
  };
  return printer;
};
BambuImplementation.prototype.getStatus = async function () { log({ action: 'status' }); throw new Error('Unexpected printer status read'); };
BambuImplementation.prototype.getSafetyStatus = async function () {
  log({action:'safety-status'});
  const now=Date.now();
  return {connected:true,model:'p1s',status:'IDLE',serial:'TEST_SERIAL',
    raw:{model:'p1s',gcode_state:'IDLE',nozzle_diameter:'0.4',print_error:0,hms:[],...(published ? ${JSON.stringify(afterPublish ?? {})} : {})},
    observation:{source:'mqtt',requestedAt:now,receivedAt:now,identitySource:'report'}};
};
`);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", preload, path.join(root, "dist/index.js")],
    cwd: directory,
    env: {
      ...process.env, MCP_TRANSPORT: "stdio", BAMBU_MODEL: "p1s", BAMBU_PRINTER_HOST: "127.0.0.1", BAMBU_PRINTER_SERIAL: "TEST_SERIAL", BAMBU_SERIAL: "TEST_SERIAL", BAMBU_PRINTER_ACCESS_TOKEN: "TEST_TOKEN", BAMBU_TOKEN: "TEST_TOKEN",
      BAMBU_CLIENT_CERT: "/nonexistent", BAMBU_CLIENT_KEY: "/nonexistent",
      BAMBU_TEMPLATE_3MF: "", BAMBU_TEMPLATE_3MF_PATH: "", BAMBU_SLICER_PROFILE: "", BAMBU_SLICER_TYPE: "bambustudio",
      SLICER_TYPE: slicerType, SLICER_PATH: executable, BAMBU_PROFILES_ROOT: profilesRoot, BAMBU_SLICER_PROFILE_DIRS: "",
      BAMBU_CONFIRMATION_TIMEOUT_MS: "", ...env,
    },
    stderr: "pipe",
  });
  const client = new Client({ name: "auto-slice-tests", version: "1" }, { capabilities: elicitation ? { elicitation: { form: {} } } : {} });
  if (elicitation) client.setRequestHandler(ElicitRequestSchema, async () => {
    // A person may take a while to walk to the printer before answering.
    await new Promise((resolve) => setTimeout(resolve, elicitDelayMs));
    return { action: "accept", content: { confirmed: confirmation } };
  });
  t.after(async () => { await client.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  await client.connect(transport);
  return {
    makeProject,
    slicedOutput,
    events: () => fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse) : [],
    elicitations: () => fs.existsSync(elicitLog) ? fs.readFileSync(elicitLog, "utf8").trim().split("\n").map(JSON.parse) : [],
    print: (file, extra = {}) => client.callTool({ name: "print_3mf", arguments: { three_mf_path: file, bambu_model: "p1s", slicer_type: slicerType, slicer_profile: profile, bed_type: "textured_plate", use_ams: false, ...extra } }),
    cancel: () => client.callTool({ name: "cancel_print", arguments: {} }),
    clear: () => client.callTool({ name: "clear_hms_errors", arguments: {} }),
    slice: (file) => client.callTool({ name: "slice_stl", arguments: { stl_path: file, bambu_model: "p1s", slicer_profile: profile, use_printer_filaments: false, bed_type: "textured_plate" } }),
    sliceWithoutModel: (file) => client.callTool({ name: "slice_stl", arguments: { stl_path: file, slicer_profile: profile, use_printer_filaments: false, bed_type: "textured_plate" } }),
  };
}

for (const slicerType of ['bambustudio', 'orcaslicer', 'orcaslicer-bambulab', 'fulu-orca', 'orca-studio']) {
  test(`${slicerType} real profile gate stops MCP slicing and auto-print before external side effects`, async t => {
    const server = await start(t, { realSlice: true, slicerType });
    const project = await server.makeProject('missing-machine.3mf');
    for (const call of [server.slice, server.print]) {
      const result = await call(project);
      assert.equal(result.isError, true);
      assert.match(result.content?.[0]?.text || '', /Printer profile.*Bambu Lab P1S 0\.4 nozzle.*not found/);
      assert.deepEqual(server.events(), [], 'missing machine must stop CLI launch, connection, upload, and print dispatch');
    }
  });
}

for (const checksumOnly of [false, true]) {
  test(`print_3mf preserves auto-slice errors before upload${checksumOnly ? " when only a gcode checksum is present" : ""}`, async (t) => {
    const server = await start(t);
    const project = await server.makeProject("unsliced.3mf", { checksumOnly });
    const result = await server.print(project);
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.message, failure);
    assert.deepEqual(server.events(), [{ action: "slice", file: project }], "a failed slice must never upload or contact the printer");
  });
}

// A slicer that waits on a dialog during print_3mf's auto-slice stopped before anything reached the printer, so the
// error must say structuredContent.printOutcome "not-sent" (bambu-printer-mcp #129): Counterpart reads that field,
// never the slicer-waiting-on-dialog code (#137). Skipped until printOutcome is on main; whichever of #129 and #137
// merges second makes it run, and it must pass then.
const { printOutcome: printOutcomeOnMain } = await import(pathToFileURL(path.join(root, "dist/refusal.js")).href);
test("print_3mf reports a slicer that waits on a dialog as not sent", {
  skip: typeof printOutcomeOnMain !== "function" && "structuredContent.printOutcome is not on main yet (bambu-printer-mcp #129)",
}, async (t) => {
  const server = await start(t, { sliceStalls: true });
  const project = await server.makeProject("unsliced.3mf");
  const result = await server.print(project);
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.code, "slicer-waiting-on-dialog");
  assert.equal(result.structuredContent.printOutcome, "not-sent", JSON.stringify(result.structuredContent));
  assert.deepEqual(server.events(), [{ action: "slice", file: project }], "nothing reached the printer");
});

test("print_3mf uploads only the generated file after successful auto-slicing", async (t) => {
  const server = await start(t, { sliceSucceeds: true });
  const project = await server.makeProject("unsliced.3mf");
  const result = await server.print(project);
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  const events = server.events();
  assert.deepEqual(events[0], { action: "slice", file: project });
  assert.equal(events.filter((event) => event.action === "upload").length, 1);
  const upload = events.find((event) => event.action === "upload");
  assert.notEqual(upload.file, project);
  assert.notEqual(upload.file, server.slicedOutput, "dispatch must upload a private checked copy");
  assert.equal(upload.sha256, createHash("sha256").update(fs.readFileSync(server.slicedOutput)).digest("hex"), "only generated, inspected bytes may be uploaded");
  assert.equal(events.filter((event) => event.action === "publish").length, 1);
});

test("print_3mf starts without a prompt; the Print button in the client is the yes", async (t) => {
  const server = await start(t, { sliceSucceeds: true, confirmation: false });
  const result = await server.print(await server.makeProject("unsliced.3mf"));
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.deepEqual(server.elicitations(), [], "an ordinary print must not ask for confirmation");
  assert.equal(server.events().filter((event) => event.action === "publish").length, 1);
});

test("human hardware confirmation waits ten minutes by default instead of the SDK's 60 seconds", async (t) => {
  const server = await start(t, { elicitDelayMs: 500 });
  const result = await server.clear();
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.ok(server.elicitations().length > 0, "clearing hardware errors must ask for human confirmation");
  assert.deepEqual([...new Set(server.elicitations().map((call) => call.timeout))], [600000]);
  assert.equal(server.events().filter((event) => event.action === "publish").length, 1);
});

for (const invalid of ["3000000000", "999", "3600001", "10.5", "soon"]) {
  test(`an out-of-range confirmation timeout (${invalid}) falls back to ten minutes`, async (t) => {
    // Node clamps timer delays above 2^31-1 ms to 1 ms, which would time out every prompt at once.
    const server = await start(t, { elicitDelayMs: 200, env: { BAMBU_CONFIRMATION_TIMEOUT_MS: invalid } });
    const result = await server.clear();
    assert.equal(result.isError, undefined, result.content?.[0]?.text);
    assert.deepEqual([...new Set(server.elicitations().map((call) => call.timeout))], [600000]);
  });
}

test("a late confirmation answered within the configured timeout still clears", async (t) => {
  const server = await start(t, { elicitDelayMs: 1000, env: { BAMBU_CONFIRMATION_TIMEOUT_MS: "5000" } });
  const result = await server.clear();
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.deepEqual([...new Set(server.elicitations().map((call) => call.timeout))], [5000]);
  assert.equal(server.events().filter((event) => event.action === "publish").length, 1);
});

test("an unanswered confirmation is reported as a timeout, not as missing elicitation support", async (t) => {
  const server = await start(t, { elicitDelayMs: 2500, env: { BAMBU_CONFIRMATION_TIMEOUT_MS: "1000" } });
  const result = await server.clear();
  assert.equal(result.isError, true);
  const message = JSON.stringify(result.content);
  assert.match(message, /No hardware confirmation within 1 second\(s\); nothing was sent to the printer/);
  assert.doesNotMatch(message, /does not support|requires an MCP client with elicitation/);
  assert.deepEqual(server.events().filter((event) => event.action === "publish"), [], "a timed-out confirmation must not dispatch");
});

test("an unanswered printer-model prompt is reported as a timeout", async (t) => {
  const server = await start(t, { elicitDelayMs: 2500, env: { BAMBU_MODEL: "", BAMBU_CONFIRMATION_TIMEOUT_MS: "1000" } });
  const result = await server.sliceWithoutModel(await server.makeProject("unsliced.3mf"));
  assert.equal(result.isError, true);
  const message = JSON.stringify(result.content);
  assert.match(message, /No printer model was selected within 1 second\(s\); nothing was sent to the printer/);
  assert.doesNotMatch(message, /does not support elicitation/);
  assert.deepEqual(server.events(), [], "no slice, connection, or dispatch without a model");
});

test("a client without elicitation is still told it cannot confirm, not that it timed out", async (t) => {
  const server = await start(t, { elicitation: false, env: { BAMBU_CONFIRMATION_TIMEOUT_MS: "1000" } });
  const cleared = JSON.stringify((await server.clear()).content);
  assert.match(cleared, /requires an MCP client with elicitation support/);
  assert.doesNotMatch(cleared, /No hardware confirmation within/);
  assert.deepEqual(server.events().filter((event) => event.action === "publish"), [], "an unconfirmed clear must not dispatch");
});

test("a client without elicitation is told to configure the printer model", async (t) => {
  const server = await start(t, { elicitation: false, env: { BAMBU_MODEL: "" } });
  const result = await server.sliceWithoutModel(await server.makeProject("unsliced.3mf"));
  assert.equal(result.isError, true);
  assert.match(JSON.stringify(result.content), /does not support elicitation.*BAMBU_MODEL/);
  assert.deepEqual(server.events(), []);
});

test("print_3mf auto-slices for the installed nozzle type", async (t) => {
  const server = await start(t, { sliceSucceeds: true });
  const project = await server.makeProject("unsliced.3mf");
  const result = await server.print(project, { nozzle_type: "hardened_steel" });
  assert.equal(result.isError, undefined, result.content?.[0]?.text);
  assert.deepEqual(server.events()[0], { action: "slice", file: project, nozzleType: "hardened_steel" });
});

test("print_3mf reports what the printer did after the command, including firmware rejection", async (t) => {
  // HMS 0500-0500-0001-0007 as reported by a real P1S on firmware 01.08.05+ without Developer Mode.
  const rejected = { hms: [{ attr: 0x05000500, code: 0x00010007, action: 0, timestamp: 1790665533 }] };
  for (const [name, afterPublish, expectation] of [
    ["firmware rejects the unsigned command", rejected, /rejected the print command.*0500-0500-0001-0007.*Developer Mode/s],
    ["printer starts", { gcode_state: "PREPARE" }, "started"],
    ["no acknowledgement", {}, "unconfirmed"],
  ]) for (const [route, project] of [
    // An auto-sliced .gcode.3mf starts with gcode_file; a sliced .3mf project starts with project_file.
    ["gcode_file", (server) => server.makeProject("unsliced.3mf")],
    ["project_file", (server) => server.makeProject("direct.3mf", { sliced: true })],
  ]) for (const pushAfterPublish of expectation === "unconfirmed" ? [false] : [true, false]) {
    await t.test(`${route}: ${name} (${pushAfterPublish ? "pushed report" : "one report after the window"})`, async (t) => {
      const server = await start(t, { sliceSucceeds: true, afterPublish, pushAfterPublish, env: { BAMBU_DISPATCH_CHECK_MS: "2000" } });
      const result = await server.print(await project(server));
      const events = server.events();
      const published = events.filter((event) => event.action === "publish");
      assert.equal(published.length, 1);
      assert.equal(published[0].payload.print.command, route);
      const reportsAfter = events.slice(events.findIndex((event) => event.action === "publish")).filter((event) => event.action === "safety-status");
      assert.equal(reportsAfter.length, pushAfterPublish ? 0 : 1, "no pushall polling after the command");
      if (expectation instanceof RegExp) {
        assert.equal(result.isError, true);
        assert.match(result.structuredContent.message, expectation);
        assert.match(result.structuredContent.message, /clear_hms_errors/);
        assert.equal(result.structuredContent.retryable, false);
        assert.match(result.structuredContent.suggestion, /Retrying unchanged repeats this refusal/);
        assert.equal(result.structuredContent.code, "printer-command-rejected", "clients act on the code, not the HMS wording");
      } else {
        assert.equal(result.isError, undefined, result.content?.[0]?.text);
        const body = JSON.parse(result.content[0].text);
        assert.equal(body.dispatch, expectation);
        assert.doesNotMatch(result.content[0].text, /sent successfully/);
        if (expectation === "unconfirmed") assert.match(body.message, /has not reported starting/);
      }
    });
  }
});

test("a stop during the dispatch check is not reported as a started print", async (t) => {
  const server = await start(t, { sliceSucceeds: true, afterPublish: {}, env: { BAMBU_DISPATCH_CHECK_MS: "10000" } });
  const printing = server.print(await server.makeProject("direct.3mf", { sliced: true }));
  while (!server.events().some((event) => event.action === "publish")) await new Promise((resolve) => setTimeout(resolve, 50));
  const stopped = await server.cancel();
  assert.equal(stopped.isError, undefined, stopped.content?.[0]?.text);
  const started = Date.now();
  const result = await printing;
  assert.ok(Date.now() - started < 5000, "the stop ends the watch early");
  assert.equal(result.isError, true);
  assert.match(result.structuredContent.message, /stop or heater-off request arrived after the print command was sent/);
  assert.doesNotMatch(JSON.stringify(result.content), /accepted and started/);
});

for (const extension of ["3mf", "gcode.3mf"]) {
  test(`print_3mf keeps the direct already-sliced .${extension} path`, async (t) => {
    const server = await start(t);
    const project = await server.makeProject(`prepared.${extension}`, { sliced: true });
    const result = await server.print(project);
    assert.equal(result.isError, undefined, result.content?.[0]?.text);
    const events = server.events();
    assert.equal(events.some((event) => event.action === "slice"), false);
    const upload = events.find((event) => event.action === "upload");
    assert.notEqual(upload.file, project, "already-sliced projects still require a private checked copy");
    assert.equal(upload.sha256, createHash("sha256").update(fs.readFileSync(project)).digest("hex"));
    assert.equal(events.filter((event) => event.action === "publish").length, 1);
  });
}

test('an accepted but unchecked hardware form explains missing confirmation and never dispatches', async t => {
  const server=await start(t,{confirmation:false});
  const result=await server.clear();
  assert.equal(result.isError,true);
  assert.match(JSON.stringify(result.content),/checkbox|not checked/i);
  assert.doesNotMatch(JSON.stringify(result.content),/elicitation support|unavailable/i);
  assert.deepEqual(server.events().filter(event=>['upload','publish'].includes(event.action)),[]);
});

test("print_3mf slices a requested pause on the plate being printed", async (t) => {
  // The CLI carries custom G-code for one plate only (Bambu Studio 02.08.02.61 BambuStudio.cpp:2224-2233),
  // and a multi-plate project refuses pauses without one, so the chosen plate goes with the pause.
  const server = await start(t, { sliceSucceeds: true });
  await server.print(await server.makeProject("unsliced.3mf"), { plate_index: 1, pause_at_layers: [3] });
  const slice = server.events().find(event => event.action === "slice");
  assert.deepEqual([slice?.pauseAtLayers, slice?.slicePlate], [[3], 2]);
});

test("print_3mf reviews only new slicer warnings. A decline or an unavailable relay never dispatches",async t=>{
  const warning="A floating cantilever remains. Change orientation or enable supports.";
  const nativeResult={return_code:0,sliced_plates:[{id:1,warning_message:warning}]};
  for(const [elicitation,confirmation] of [[true,false],[false,false],[true,true]]){
    const server=await start(t,{sliceSucceeds:true,nativeResult,elicitation,confirmation});
    const result=await server.print(await server.makeProject("unsliced.3mf"));
    assert.deepEqual(server.elicitations().map(e=>e.message),elicitation?[warning]:[]);
    const actions=server.events().map(e=>e.action);
    assert.equal(actions.filter(a=>a==="slice").length,1);
    if(confirmation){
      assert.equal(result.isError,undefined,result.content?.[0]?.text);
      assert.equal(actions.filter(a=>a==="publish").length,1);
    }else{
      assert.equal(result.isError,true);
      assert.equal(result.structuredContent.code,"slicer-warning");
      assert.equal(result.structuredContent.printOutcome,"not-sent");
      assert.deepEqual(result.structuredContent.slicer_result,nativeResult);
      assert.equal(result.structuredContent.slicer_report.failed,false);
      assert.deepEqual(actions,["slice"]);
    }
  }
});
