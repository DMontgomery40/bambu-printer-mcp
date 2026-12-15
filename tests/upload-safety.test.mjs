import {trackedMkdtemp} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Client as FTPClient } from "basic-ftp";
import { Client as MCPClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";
import JSZip from "jszip";
import { BambuImplementation } from "../dist/printers/bambu.js";

const credentials = ["127.0.0.1", "01PTESTUPLOAD", "DUMMY"];
const code = (commands = "M104 S220\nM140 S60\nG1 X10 Y10 Z1\n", model = "p1s") =>
  `; printer_model = ${model}\n; nozzle_diameter = 0.4\n; filament_type = PLA\n; filament_colour = #FFFFFF\n${commands}`;

async function directory(t) {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-upload-safety-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

async function artifact(t, contents = code(), name = "job.gcode") {
  const file = path.join(await directory(t), name);
  await fs.writeFile(file, contents);
  return file;
}

async function project(t, plates) {
  const zip = new JSZip();
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "p1s", nozzle_diameter: ["0.4"], filament_type: ["PLA"] }));
  for (const [number, gcode] of plates) {
    zip.file(`Metadata/plate_${number}.gcode`, gcode);
    zip.file(`Metadata/plate_${number}.json`, JSON.stringify({ filament_ids: [0] }));
  }
  return artifact(t, await zip.generateAsync({ type: "nodebuffer" }), "job.3mf");
}

function capturedUpload(raw = {}) {
  const printer = new BambuImplementation(async () => true);
  const uploads = [];
  printer.ftpUpload = async (_host, _token, file, remote) => uploads.push({ file, remote, bytes: await fs.readFile(file) });
  printer.getPrinter = async () => { throw new Error("Upload-only must not issue MQTT mutations"); };
  printer.getSafetyStatus = async () => {
    const now = Date.now();
    return { connected: true, model: "p1s", serial: credentials[1], status: "RUNNING",
      raw: { model: "p1s", gcode_state: "RUNNING", nozzle_diameter: "0.4", print_error: 0, hms: [], ...raw },
      observation: { source: "mqtt", requestedAt: now, receivedAt: now, identitySource: "report" } };
  };
  return { printer, uploads };
}

for (const [description, report] of [
  ["a different live printer model", { model: "h2s" }],
  ["a different live nozzle", { nozzle_diameter: "0.6" }],
  ["an active printer error", { print_error: 1234 }],
]) {
  test(`upload-only refuses ${description} before FTP`, async t => {
    const file = await artifact(t);
    const { printer, uploads } = capturedUpload(report);
    await assert.rejects(printer.uploadFile(...credentials, file, "job.gcode", false, "p1s"), /model|nozzle|error/i);
    assert.deepEqual(uploads, []);
  });
}

test("upload-only checks identity without requiring future AMS slot selection", async t => {
  const file = await project(t, [[1, code()]]);
  const { printer, uploads } = capturedUpload({ ams: { tray_now: "0", ams: [{ id: "0", tray: [{ id: "0", tray_type: "ABS" }] }] }, vt_tray: { tray_type: "ABS" } });
  const result = await printer.uploadFile(...credentials, file, "job.3mf", false, "p1s");
  assert.equal(result.inspected, true);
  assert.equal(result.printRequested, false);
  assert.equal(uploads.length, 1);
});

for (const [name, contents, model] of [
  ["PLA at 400 C", code("M104 S400\n"), "p1s"],
  ["bed at 300 C", code("M140 S300\n"), "p1s"],
  ["a nonfinite nozzle target", code("M104 SNaN\n"), "p1s"],
  ["a job for a different model", code("M104 S220\n", "h2s"), "p1s"],
  ["a missing declared printer model", code(), undefined],
]) {
  test(`upload without printing rejects ${name} before FTP`, async t => {
    const file = await artifact(t, contents);
    const { printer, uploads } = capturedUpload();
    await assert.rejects(printer.uploadFile(...credentials, file, "job.gcode", false, model), /temperature|finite|model|limit/i);
    assert.deepEqual(uploads, []);
  });
}

test("upload-only 3MF inspects every printable plate", async t => {
  const file = await project(t, [[1, code()], [2, code("M104 S400\n")]]);
  const { printer, uploads } = capturedUpload();
  await assert.rejects(printer.uploadFile(...credentials, file, "job.3mf", false, "p1s"), /temperature|limit/i);
  assert.deepEqual(uploads, [], "an unsafe non-default plate must stop the whole upload");
});

for (const entry of [
  "Metadata/plate_01.gcode",
  "Metadata/plate_2.GCODE",
  "Metadata/Plate_2.gcode",
  "metadata/plate_2.gcode",
  "Metadata/extra.gcode",
  "Objects/plate_2.gcode",
  "plate_2.gcode",
  "Metadata/plate_0.gcode",
  "Metadata/plate_9007199254740993.gcode",
]) {
  test(`upload-only refuses noncanonical printable entry ${entry}`, async t => {
    const file = await project(t, [[1, code()]]);
    const zip = await JSZip.loadAsync(await fs.readFile(file));
    zip.file(entry, code("M104 S400\n"), { createFolders: false });
    await fs.writeFile(file, await zip.generateAsync({ type: "nodebuffer" }));
    const { printer, uploads } = capturedUpload();
    await assert.rejects(printer.uploadFile(...credentials, file, "job.3mf", false, "p1s"), /noncanonical.*gcode/i);
    assert.deepEqual(uploads, [], "every executable archive entry must be identified and inspected exactly before upload");
  });
}

test("upload-only refuses an unsliced 3MF", async t => {
  const file = await project(t, []);
  const { printer, uploads } = capturedUpload();
  await assert.rejects(printer.uploadFile(...credentials, file, "job.3mf", false, "p1s"), /slice|plate|printable/i);
  assert.deepEqual(uploads, []);
});

test("upload-only cannot bypass inspection by mismatching printable extensions", async t => {
  const file = await artifact(t, code("M104 S400\n"), "opaque.bin");
  const { printer, uploads } = capturedUpload();
  await assert.rejects(printer.uploadFile(...credentials, file, "job.gcode", false, "p1s"), /extension|format|gcode|printable/i);
  assert.deepEqual(uploads, []);
});

for (const type of ["gcode", "3mf", "txt"]) {
  test(`safe ${type} upload uses a unique remote name and private copy`, async t => {
    const file = type === "3mf" ? await project(t, [[1, code()], [3, code()]]) : await artifact(t, type === "gcode" ? code() : "non-printing text", `job.${type}`);
    const expected = await fs.readFile(file);
    const { printer, uploads } = capturedUpload();
    const first = await printer.uploadFile(...credentials, file, `job.${type}`, false, type === "txt" ? undefined : "p1s");
    const second = await printer.uploadFile(...credentials, file, first.remotePath, false, type === "txt" ? undefined : "p1s");
    assert.equal(first.status, "success");
    assert.equal(first.printRequested, false);
    assert.match(first.remotePath, new RegExp(`^cache/checked-[a-f0-9-]+-job\\.${type}$`));
    assert.notEqual(second.remotePath, first.remotePath, "even a caller-supplied checked filename must not overwrite an earlier job");
    assert.equal(uploads.length, 2);
    assert.equal(uploads[0].remote, `/${first.remotePath}`);
    assert.notEqual(uploads[0].file, file);
    assert.deepEqual(uploads[0].bytes, expected);
  });
}

// An H2C refuses every STOR under cache/ with "553 Could not create file." and accepts the
// same bytes at the FTP root, where print_3mf lands its project.
test("upload-only puts a bare filename at the FTP root on H2-series printers", async t => {
  const h2c = ["127.0.0.1", "31BTESTUPLOAD", "DUMMY"];
  const now = Date.now();
  const file = await artifact(t, "; printer_model = Bambu Lab H2C\n; nozzle_diameter = 0.4;0.4\n; filament_type = PLA\nM104 S220\nM140 S60\nG1 X10 Y10 Z1\n");
  const { printer, uploads } = capturedUpload();
  printer.getSafetyStatus = async () => ({ connected: true, model: "h2c", serial: h2c[1], status: "RUNNING",
    raw: { model: "h2c", gcode_state: "RUNNING", nozzle_diameter: ["0.4", "0.4"], print_error: 0, hms: [] },
    observation: { source: "mqtt", requestedAt: now, receivedAt: now, identitySource: "report" } });
  const bare = await printer.uploadFile(...h2c, file, "job.gcode", false, "h2c");
  assert.match(bare.remotePath, /^\/checked-[a-f0-9-]+-job\.gcode$/, "a root path is returned as /<name>");
  assert.equal(uploads[0].remote, bare.remotePath);
  const notes = await printer.uploadFile(...h2c, await artifact(t, "notes", "notes.txt"), "notes.txt", false);
  assert.match(notes.remotePath, /^\/checked-[a-f0-9-]+-notes\.txt$/, "an H2C serial alone selects the root for a file without a model");
  const explicit = await printer.uploadFile(...h2c, file, "cache/job.gcode", false, "h2c");
  assert.match(explicit.remotePath, /^cache\/checked-[a-f0-9-]+-job\.gcode$/, "an explicit directory is kept");
  const native = [];
  const viaNative = await printer.uploadFile(...h2c, file, "job.gcode", false, "h2c", async (_snapshot, destination) => { native.push(destination); });
  assert.match(viaNative.remotePath, /^cache\/checked-[a-f0-9-]+-job\.gcode$/, "the native uploader's destination is unchanged");
  assert.deepEqual(native, [viaNative.remotePath]);
  const other = capturedUpload();
  const p1s = await other.printer.uploadFile(...credentials, await artifact(t), "job.gcode", false, "p1s");
  assert.match(p1s.remotePath, /^cache\/checked-[a-f0-9-]+-job\.gcode$/, "P1S keeps cache/");
  const x2d = await other.printer.uploadFile("127.0.0.1", "20PTESTUPLOAD", "DUMMY", await artifact(t, "notes", "notes.txt"), "notes.txt", false, "x2d");
  assert.match(x2d.remotePath, /^cache\/checked-[a-f0-9-]+-notes\.txt$/, "X2D keeps cache/");
});

test("start_print_job reads /<name> from the FTP root on H2-series printers and a bare name from cache/", async () => {
  const printer = new BambuImplementation(async () => true);
  const downloads = [];
  printer.ftpDownload = async (_host, _token, remote) => { downloads.push(remote); throw new Error("stop after download"); };
  for (const [serial, model, name] of [["31BTESTSTART", "h2c", "/job.gcode"], ["31BTESTSTART", "h2c", "job.gcode"],
    ["01PTESTSTART", "p1s", "/job.gcode"]]) {
    await assert.rejects(printer.startJob("127.0.0.1", serial, "DUMMY", name, model), /stop after download/);
  }
  assert.deepEqual(downloads, ["job.gcode", "cache/job.gcode", "cache/job.gcode"]);
  for (const [serial, model] of [["32XTESTSTART", "h3c"], ["32XTESTSTART", "p1s"], ["01PTESTSTART", "h3c"]]) {
    await assert.rejects(printer.startJob("127.0.0.1", serial, "DUMMY", "/job.gcode", model), /H3C requires a matching sliced 3MF/);
  }
  assert.equal(downloads.length, 3, "H3C remote G-code start refuses before downloading over FTPS");
});

function fakeFtp(t, entries, listError, { listByPath, uploadErrors = [], sendError } = {}) {
  const events = [];
  let uploadAttempt = 0;
  t.mock.method(FTPClient.prototype, "access", async options => { events.push({ action: "access", options }); });
  t.mock.method(FTPClient.prototype, "list", async remote => {
    events.push({ action: "list", remote });
    if (listByPath && Object.hasOwn(listByPath, remote)) {
      const value = listByPath[remote];
      if (value instanceof Error) throw value;
      return value;
    }
    if (listError) throw listError;
    return entries;
  });
  t.mock.method(FTPClient.prototype, "send", async command => {
    events.push({ action: "send", command });
    if (sendError) throw sendError;
    return { code: 257, message: "257 created" };
  });
  t.mock.method(FTPClient.prototype, "ensureDir", async () => {
    assert.fail("ftpUpload must not use CWD-mutating ensureDir");
  });
  t.mock.method(FTPClient.prototype, "uploadFrom", async (stream, remote) => {
    const attempt = uploadAttempt++;
    const err = uploadErrors[attempt];
    if (err) {
      events.push({ action: "upload-error", remote, code: err.code });
      throw err;
    }
    const chunks = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    events.push({ action: "upload", remote, bytes: Buffer.concat(chunks) });
  });
  const printer = new BambuImplementation();
  printer.waitForTlsSession = async () => {};
  return { printer, events };
}

test("FTP creates missing /cache with absolute MKD and retries once after a 553 on a freshly formatted drive", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { code: 553 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": [], "/": [{ name: "timelapse", isDirectory: true }] },
    uploadErrors: [refusal],
  });
  await printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode");
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error", "list", "send", "upload"]);
  assert.equal(events[1].remote, "/cache");
  assert.equal(events[3].remote, "/");
  assert.equal(events[4].command, "MKD /cache");
  assert.equal(events[5].remote, "/cache/checked-new.gcode");
  assert.deepEqual(events[5].bytes, await fs.readFile(file));
});

test("FTP creates missing /cache when LIST /cache fails with 550 and root confirms cache is absent", async t => {
  const file = await artifact(t);
  const missing = Object.assign(new Error("550 Failed to open directory."), { code: 550 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": missing, "/": [{ name: "timelapse", isDirectory: true }] },
  });
  await printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode");
  assert.deepEqual(events.map(e => e.action), ["access", "list", "list", "send", "upload"]);
  assert.equal(events[3].command, "MKD /cache");
  assert.equal(events[4].remote, "/cache/checked-new.gcode");
});

test("FTP fails closed when LIST /cache returns 550 while /cache exists in root", async t => {
  const file = await artifact(t);
  const denied = Object.assign(new Error("550 Permission denied."), { code: 550 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": denied, "/": [{ name: "cache", isDirectory: true }] },
  });
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode"), error => error === denied);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "list"]);
});

test("FTP does not issue MKD or retry when 553 occurs with /cache already present", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { code: 553 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": [], "/": [{ name: "cache", isDirectory: true }] },
    uploadErrors: [refusal],
  });
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode"), error => error === refusal);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error", "list"]);
});

test("FTP reports missing cache/ and failed MKD while preserving code 553 when storage refuses writes", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { name: "FTPError", code: 553 });
  const mkdRefusal = Object.assign(new Error("550 Create directory operation failed."), { code: 550 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": [], "/": [{ name: "timelapse", isDirectory: true }] },
    uploadErrors: [refusal],
    sendError: mkdRefusal,
  });
  const error = await printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode")
    .then(() => assert.fail("expected upload refusal"), err => err);
  assert.equal(error.code, 553);
  assert.equal(error.name, "FTPError");
  assert.equal(error.cause, refusal);
  assert.match(error.message, /^553 Could not create file\./);
  assert.match(error.message, /no cache\/ folder and refused to create it/i);
  assert.match(error.message, /restart the printer/i);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error", "list", "send"]);
});

test("FTP treats uppercase CACHE directory on FAT/exFAT as existing without issuing MKD", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { code: 553 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": [], "/": [{ name: "CACHE", isDirectory: true }] },
    uploadErrors: [refusal],
  });
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode"), error => error === refusal);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error", "list"]);
});

test("FTP reports a regular file named cache blocking /cache creation without issuing MKD", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { code: 553 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/cache": [], "/": [{ name: "cache", isDirectory: false, isSymbolicLink: false }] },
    uploadErrors: [refusal],
  });
  const error = await printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode")
    .then(() => assert.fail("expected upload refusal"), err => err);
  assert.equal(error.code, 553);
  assert.match(error.message, /file named cache at the root/i);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error", "list"]);
});

test("FTP does not create arbitrary non-cache directories on 553", async t => {
  const file = await artifact(t);
  const refusal = Object.assign(new Error("553 Could not create file."), { code: 553 });
  const { printer, events } = fakeFtp(t, [], undefined, {
    listByPath: { "/custom": [], "/": [] },
    uploadErrors: [refusal],
  });
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/custom/checked-new.gcode"), error => error === refusal);
  assert.deepEqual(events.map(e => e.action), ["access", "list", "upload-error"]);
});

test("FTP refuses an existing destination without issuing STOR", async t => {
  const file = await artifact(t);
  const { printer, events } = fakeFtp(t, [{ name: "CURRENT.GCODE" }]);
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/cache/current.gcode"), /exist|overwrite/i);
  assert.equal(events.some(event => event.action === "upload"), false);
});

test("FTP fails closed when destination listing cannot establish absence", async t => {
  const file = await artifact(t);
  const { printer, events } = fakeFtp(t, [], new Error("directory unavailable"));
  await assert.rejects(printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode"), /directory unavailable/);
  assert.equal(events.some(event => event.action === "upload"), false);
});

test("FTP retains the exact checked path after confirming it is unused", async t => {
  const file = await artifact(t);
  const { printer, events } = fakeFtp(t, [{ name: "other.gcode" }]);
  await printer.ftpUpload(credentials[0], credentials[2], file, "/cache/checked-new.gcode");
  assert.deepEqual(events.map(event => event.action), ["access", "list", "upload"]);
  assert.equal(events[1].remote, "/cache");
  assert.equal(events[2].remote, "/cache/checked-new.gcode");
  assert.deepEqual(events[2].bytes, await fs.readFile(file));
});

// basic-ftp reuses these options for every TLS data connection. Without the
// host, Node sends SNI "localhost" there, and printers requiring TLS session
// reuse (X2D) answer "522 session reuse required" to every transfer.
test("FTP TLS options carry the printer host for data-channel session reuse", async t => {
  const file = await artifact(t);
  const { printer, events } = fakeFtp(t, []);
  await printer.ftpUpload("192.168.0.175", credentials[2], file, "/cache/checked-host.gcode");
  const { options } = events.find(event => event.action === "access");
  assert.equal(options.host, "192.168.0.175");
  assert.equal(options.secure, "implicit");
  assert.equal(options.secureOptions.host, "192.168.0.175");
});

for (const tool of ["upload_file", "upload_gcode"]) {
  test(`${tool} inspects uploads without printing through the public handler`, async t => {
    const dir = await directory(t);
    const log = path.join(dir, "uploads.jsonl");
    const preload = path.join(dir, "boundaries.mjs");
    await fs.writeFile(preload, `
      import fs from 'node:fs';
      import {BambuImplementation} from ${JSON.stringify(new URL("../dist/printers/bambu.js", import.meta.url).href)};
      BambuImplementation.prototype.ftpUpload=async (_host,_token,file,remote)=>fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({remote,bytes:fs.readFileSync(file,'utf8')})+'\\n');
      BambuImplementation.prototype.getPrinter=async()=>{throw new Error('Upload-only must not dispatch MQTT mutations');};
      BambuImplementation.prototype.getSafetyStatus=async()=>{
        const now=Date.now();return {connected:true,model:'p1s',serial:'01PTESTUPLOAD',status:'RUNNING',
          raw:{model:'p1s',gcode_state:'RUNNING',nozzle_diameter:'0.4',print_error:0,hms:[]},
          observation:{source:'mqtt',requestedAt:now,receivedAt:now,identitySource:'report'}};
      };
    `);
    const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", preload, fileURLToPath(new URL("../dist/index.js", import.meta.url))], cwd: dir, stderr: "pipe", env: {
      ...process.env, MCP_TRANSPORT: "stdio", BAMBU_MODEL: "", BAMBU_PRINTER_MODEL: "", BAMBU_PRINTER_HOST: credentials[0], BAMBU_PRINTER_SERIAL: credentials[1], BAMBU_PRINTER_ACCESS_TOKEN: credentials[2],
    } });
    const client = new MCPClient({ name: "upload-safety", version: "1" });
    t.after(() => client.close());
    await client.connect(transport);
    for (const unsafe of [true, false]) {
      const contents = code(unsafe ? "M104 S400\n" : undefined);
      const file = await artifact(t, contents);
      const result = await client.callTool({ name: tool, arguments: {
        filename: "existing.gcode", bambu_model: "p1s",
        ...(tool === "upload_file" ? { file_path: file, print: false } : { gcode: contents }),
      } });
      if (unsafe) {
        assert.equal(result.isError, true);
        assert.match(result.content?.[0]?.text ?? "", /temperature|limit/i);
        await assert.rejects(fs.access(log), { code: "ENOENT" });
      } else {
        assert.notEqual(result.isError, true, result.content?.[0]?.text);
        const response = result.structuredContent ?? JSON.parse(result.content[0].text);
        assert.equal(response.inspected, true);
        assert.equal(response.printRequested, false);
        assert.match(response.remotePath, /^cache\/checked-[a-f0-9-]+-existing\.gcode$/);
        const upload = JSON.parse((await fs.readFile(log, "utf8")).trim());
        assert.equal(upload.remote, `/${response.remotePath}`);
        assert.equal(upload.bytes, contents);
      }
    }
  });
}
