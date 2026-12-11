import {trackedMkdtemp} from './support/temp.mjs';
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { BambuImplementation } from "../dist/printers/bambu.js";

// Mocked printers never report a started job; tests that cover it opt back in.
process.env.BAMBU_DISPATCH_CHECK_MS = "0";

async function capture(t, model, serial, { sparse = false, useAMS = true, suffix = ".gcode.3mf", filamentIds, amsSlots = [1], trays, ftpError } = {}) {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-route-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, `cube${suffix}`);
  const zip = new JSZip();
  const filamentCount = filamentIds ? Math.max(...filamentIds) + 1 : sparse ? 6 : 1;
  const nozzleDiameters = ["h2d", "h2c"].includes(model) ? [0.4, 0.4] : [0.4];
  zip.file("Metadata/plate_1.gcode", `; printer_model = ${model}\n; nozzle_diameter = ${nozzleDiameters.join(";")}\n; filament_type = ${Array(filamentCount).fill("PLA").join(";")}\n${nozzleDiameters.length===2 ? `; filament_map = ${Array(filamentCount).fill(1).join(";")}\n; physical_extruder_map = 1,0\n` : ""}; filament_colour = ${Array(filamentCount).fill("#FFFFFF").join(";")}\nM104 S220\nM140 S60\nG1 X0 Y0\n`);
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: model, nozzle_diameter: nozzleDiameters.map(String), filament_type: Array(filamentCount).fill("PLA") }));
  zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: filamentIds ?? [sparse ? 5 : 0] }));
  await fs.writeFile(file, await zip.generateAsync({ type: "nodebuffer" }));
  const printer = new BambuImplementation(async () => true);
  let uploadedPath;
  const published = [];
  printer.ftpUpload = async (_host, _token, _file, remote) => { if (ftpError) throw ftpError; uploadedPath = remote; };
  printer.getSafetyStatus = async () => {
    const now = Date.now();
    return { connected: true, model, status: "IDLE", serial,
      raw: { ...(nozzleDiameters.length===2 ? {vir_slot:[{id:255,tray_type:"PLA"},{id:254,tray_type:"PLA"}]} : {}), model, gcode_state: "IDLE", nozzle_diameter: "0.4", nozzle_type: "hardened_steel", device: { nozzle: { info: nozzleDiameters.map((diameter, id) => ({ id, diameter, type: "HH01", stat: 0 })) } }, print_error: 0, hms: [], ams: { tray_now: "254", ams: [{ id: "0", tray: trays ?? [{ id: "1", tray_type: "PLA", nozzle_temp_min: "190", nozzle_temp_max: "240" }] }] } },
      observation: { source: "mqtt", requestedAt: now, receivedAt: now, identitySource: "report" } };
  };
  printer.getPrinter = async () => ({ publish: async (message) => { published.push(typeof message === "string" ? JSON.parse(message) : message); } });
  const printing = printer.print3mf("127.0.0.1", serial, "test", {
    projectName: "cube", filePath: file, bambuModel: model,
    nozzleDiameters,
    useAMS, ...(useAMS ? { amsSlots } : {}),
  });
  if (ftpError) {
    const error = await printing.then(() => assert.fail("the upload should fail"), error => error);
    assert.equal(published.length, 0);
    return { error };
  }
  const result = await printing;
  assert.equal(published.length, 1);
  assert.match(path.posix.basename(uploadedPath), /^checked-[a-f0-9-]+-cube(?:\.gcode)?\.3mf$/);
  assert.equal(uploadedPath, `/${result.remoteProjectPath}`);
  return { uploadedPath, remote: result.remoteProjectPath, cmd: published[0].print, result };
}

for (const [model, serial] of [["a1", "039TEST"], ["a1mini", "030TEST"]]) {
  test(`${model} uploads .gcode.3mf to SD root and uses project_file`, async (t) => {
    const { uploadedPath, remote, cmd } = await capture(t, model, serial);
    assert.equal(path.posix.dirname(uploadedPath), "/");
    assert.equal(cmd.command, "project_file");
    assert.equal(cmd.url, `file:///sdcard/${remote}`);
    assert.equal(cmd.ams_mapping[0], 1);
  });

  test(`${model} keeps an AMS selection beyond the fifth project filament`, async (t) => {
    const { cmd } = await capture(t, model, serial, { sparse: true });
    assert.deepEqual(cmd.ams_mapping, [-1, -1, -1, -1, -1, 1]);
  });

  test(`${model} normal 3MF uploads to SD root with project_file AMS mapping`, async (t) => {
    const { uploadedPath, remote, cmd } = await capture(t, model, serial, { suffix: ".3mf" });
    assert.equal(path.posix.dirname(uploadedPath), "/");
    assert.equal(cmd.command, "project_file");
    assert.equal(cmd.url, `file:///sdcard/${remote}`);
    assert.equal(cmd.ams_mapping[0], 1);
    assert.equal(cmd.use_ams, true);
  });
}

test("A1 mini display-name alias still routes to SD root project_file", async (t) => {
  const dir = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-route-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "cube.gcode.3mf");
  const zip = new JSZip();
  zip.file("Metadata/plate_1.gcode", "; printer_model = Bambu Lab A1 mini\n; nozzle_diameter = 0.4\n; filament_type = PLA\n; filament_colour = #FFFFFF\nM104 S220\nM140 S60\nG1 X0 Y0\n");
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "Bambu Lab A1 mini", nozzle_diameter: ["0.4"], filament_type: ["PLA"] }));
  zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: [0] }));
  await fs.writeFile(file, await zip.generateAsync({ type: "nodebuffer" }));
  const printer = new BambuImplementation(async () => true);
  let uploadedPath;
  const published = [];
  printer.ftpUpload = async (_host, _token, _file, remote) => { uploadedPath = remote; };
  printer.getSafetyStatus = async () => ({
    connected: true, model: "a1mini", status: "IDLE", serial: "030TEST",
    raw: { model: "a1mini", gcode_state: "IDLE", nozzle_diameter: "0.4", nozzle_type: "hardened_steel", device: { nozzle: { info: [{ id: 0, diameter: 0.4, type: "HH01", stat: 0 }] } }, print_error: 0, hms: [], ams: { tray_now: "254", ams: [{ id: "0", tray: [{ id: "1", tray_type: "PLA", nozzle_temp_min: "190", nozzle_temp_max: "240" }] }] } },
    observation: { source: "mqtt", requestedAt: Date.now(), receivedAt: Date.now(), identitySource: "report" },
  });
  printer.getPrinter = async () => ({ publish: async (message) => { published.push(typeof message === "string" ? JSON.parse(message) : message); } });
  const result = await printer.print3mf("127.0.0.1", "030TEST", "test", {
    projectName: "cube", filePath: file, bambuModel: "Bambu Lab A1 mini", nozzleDiameters: [0.4], useAMS: true, amsSlots: [1],
  });
  assert.equal(path.posix.dirname(uploadedPath), "/");
  assert.equal(published[0].print.command, "project_file");
  assert.equal(published[0].print.url, `file:///sdcard/${result.remoteProjectPath}`);
});

for (const [model, serial] of [["p1s", "01PTEST"], ["p1p", "01STEST"], ["x1c", "00MTEST"], ["x1e", "03WTEST"]]) {
  test(`${model} retains the legacy cache/gcode_file route`, async (t) => {
    const { uploadedPath, remote, cmd } = await capture(t, model, serial, { useAMS: false });
    assert.equal(path.posix.dirname(uploadedPath), "/cache");
    assert.equal(cmd.command, "gcode_file");
    assert.equal(cmd.param, remote);
  });
}

test("p1s normal 3MF retains cache/ project_file AMS mapping", async (t) => {
  const { uploadedPath, remote, cmd } = await capture(t, "p1s", "01PTEST", { suffix: ".3mf" });
  assert.equal(path.posix.dirname(uploadedPath), "/cache");
  assert.equal(cmd.command, "project_file");
  assert.equal(cmd.url, `file:///sdcard/${remote}`);
  assert.equal(cmd.ams_mapping[0], 1);
  assert.equal(cmd.use_ams, true);
});

test("P2S external spool uses the new payload without requiring AMS mapping", async (t) => {
  const { uploadedPath, remote, cmd } = await capture(t, "p2s", "22ETEST", { useAMS: false });
  assert.equal(path.posix.dirname(uploadedPath), "/cache");
  assert.equal(cmd.command, "project_file");
  assert.equal(cmd.url, `ftp:///${remote}`);
  assert.equal(cmd.use_ams, false);
});

for (const [model, serial] of [["h2s", "093TEST"], ["h2d", "094TEST"], ["h2c", "TESTH2C"]]) {
  test(`${model} retains the root project_file route and positional AMS payload`, async (t) => {
    const { uploadedPath, remote, cmd } = await capture(t, model, serial);
    assert.equal(path.posix.dirname(uploadedPath), "/");
    assert.equal(cmd.command, "project_file");
    assert.equal(cmd.url, `ftp:///${remote}`);
    assert.deepEqual(cmd.ams_mapping, [1]);
    assert.deepEqual(cmd.ams_mapping2, [{ ams_id: 0, slot_id: 1 }]);
  });
}

for (const [model, serial, expectedCommand] of [
  ["p1s", "01PTEST", "gcode_file"],
  ["a1", "039TEST", "project_file"],
  ["a1mini", "030TEST", "project_file"],
  ["h2s", "093TEST", "project_file"],
  ["h2d", "094TEST", "project_file"],
  ["h2c", "TESTH2C", "project_file"],
]) {
  test(`${model} preserves external-spool dispatch with a declared material`, async (t) => {
    const { uploadedPath, remote, cmd } = await capture(t, model, serial, { useAMS: false });
    assert.equal(cmd.command, expectedCommand);
    if (expectedCommand === "project_file") {
      assert.equal(cmd.use_ams, false);
      if (model === "a1" || model === "a1mini") {
        assert.equal(path.posix.dirname(uploadedPath), "/");
        assert.equal(cmd.url, `file:///sdcard/${remote}`);
      }
    }
  });
}

// counterpart/1: print_3mf returns what it sent, so a progress report can be matched to this print.
for (const [model, serial, command] of [["p1s", "01PTEST", "project_file"], ["a1", "039TEST", "project_file"], ["a1mini", "030TEST", "project_file"], ["h2s", "093TEST", "project_file"], ["p2s", "22ETEST", "project_file"]]) {
  test(`${model} print_3mf returns the subtask name and task id it sent`, async (t) => {
    const { cmd, result } = await capture(t, model, serial, { suffix: ".3mf", useAMS: model !== "p2s" });
    assert.equal(cmd.command, command);
    assert.equal(result.subtaskName, cmd.subtask_name);
    assert.match(result.subtaskName, /^checked-[a-f0-9-]+-cube$/);
    if (["h2s", "p2s"].includes(model)) {
      assert.notEqual(cmd.task_id, "0");
      assert.equal(result.taskId, cmd.task_id);
    } else {
      assert.equal(cmd.task_id, "0", "LAN project_file on P1/X1/A1 sends no task id");
      assert.equal(result.taskId, undefined);
    }
  });
}

test("a pre-sliced gcode.3mf sent as a G-code file returns no subtask name it cannot vouch for", async (t) => {
  const { cmd, result } = await capture(t, "p1s", "01PTEST", { useAMS: false });
  assert.equal(cmd.command, "gcode_file");
  assert.equal(result.subtaskName, undefined);
  assert.equal(result.taskId, undefined);
});

test("a two-filament assembly maps each project filament to its chosen AMS slot", async (t) => {
  // The plate counterpart_make_3mf + slice_stl produce: filaments 0 and 1 used on plate 1.
  const trays = [0, 1, 2].map((id) => ({ id: String(id), tray_type: "PLA", nozzle_temp_min: "190", nozzle_temp_max: "240" }));
  const p1s = await capture(t, "p1s", "01PTEST", { suffix: ".3mf", filamentIds: [0, 1], amsSlots: [2, 0], trays });
  assert.equal(p1s.cmd.command, "project_file");
  // P1/X1/A1 project_file keeps its legacy five-entry positional mapping.
  assert.deepEqual(p1s.cmd.ams_mapping, [2, 0, -1, -1, -1]);
  const h2s = await capture(t, "h2s", "093TEST", { suffix: ".3mf", filamentIds: [0, 1], amsSlots: [2, 0], trays });
  assert.deepEqual(h2s.cmd.ams_mapping, [2, 0]);
  assert.deepEqual(h2s.cmd.ams_mapping2, [{ ams_id: 0, slot_id: 2 }, { ams_id: 0, slot_id: 0 }]);
});

// basic-ftp rejects a refused STOR with an FTPError carrying the reply code.
function ftpRefusal(code, text) {
  return Object.assign(new Error(`${code} ${text}`), { name: "FTPError", code });
}

test("an X1C FTPS upload refused with 553 suggests the opt-in native route", async (t) => {
  const { error } = await capture(t, "x1c", "00MTEST", { useAMS: false, ftpError: ftpRefusal(553, "Could not create file.") });
  assert.equal(error.code, "printer-upload-failed");
  assert.match(error.message, /did not reach the printer \(553 Could not create file\.\)\. No print was started\./);
  assert.match(error.message, /connection_mode: "bambu_native"/);
  assert.match(error.message, /npm run build:native/);
});

for (const [model, serial, ftpError] of [
  ["p1s", "01PTEST", ftpRefusal(553, "Could not create file.")],
  ["x1c", "00MTEST", ftpRefusal(550, "Permission denied.")],
  ["x1c", "00MTEST", new Error("Timeout (data socket)")],
]) {
  test(`${model} upload failure "${ftpError.message}" names no native route`, async (t) => {
    const { error } = await capture(t, model, serial, { useAMS: false, ftpError });
    assert.equal(error.code, "printer-upload-failed");
    assert.doesNotMatch(error.message, /bambu_native/);
  });
}

test("an X1C upload-only FTPS refusal with 553 suggests the opt-in native route", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bambu-route-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "notes.txt");
  await fs.writeFile(file, "hello\n");
  for (const [model, hinted] of [["x1c", true], ["p1s", false]]) {
    const printer = new BambuImplementation(async () => true);
    printer.getSafetyStatus = async () => ({ model });
    printer.ftpUpload = async () => { throw ftpRefusal(553, "Could not create file."); };
    const error = await printer.uploadFile("127.0.0.1", "TEST", "test", file, "notes.txt", false, model)
      .then(() => assert.fail("the upload should fail"), error => error);
    assert.match(error.message, /^553 Could not create file\./);
    assert.equal(error.code, 553, "the FTP error itself is preserved");
    if (hinted) assert.match(error.message, /connection_mode: "bambu_native"/);
    else {
      assert.doesNotMatch(error.message, /bambu_native/);
      assert.match(error.message, /SD card or USB drive/i);
    }
  }
});

test("P2S 553 refusal hints at storage mount or restart without suggesting bambu_native", async (t) => {
  const { error } = await capture(t, "p2s", "22ETEST", { useAMS: false, ftpError: ftpRefusal(553, "Could not create file.") });
  assert.equal(error.code, "printer-upload-failed");
  assert.doesNotMatch(error.message, /bambu_native/);
  assert.match(error.message, /SD card or USB drive/i);
  assert.match(error.message, /printer restart/i);
});
