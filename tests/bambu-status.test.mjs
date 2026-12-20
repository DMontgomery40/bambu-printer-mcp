import { getPrinterKey } from "../dist/printers/bambu-connections.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { BambuClient } from "bambu-node";
import { BambuImplementation } from "../dist/printers/bambu.js";

function client(serial = "239TEST") {
  return new BambuClient({ host: "127.0.0.1", serialNumber: serial, accessToken: "test" });
}

async function report(printer, payload) {
  // Exercise the actual patched MQTT parser without connecting to hardware.
  await printer.onMessage(JSON.stringify(payload), `device/${printer.config.serialNumber}/report`);
}

for (const [prefix, model] of [["093", "H2S"], ["094", "H2D"], ["31B", "H2C"], ["32X", "H3C"], ["239", "H2DPRO"], ["22E", "P2S"], ["01P", "P1S"], ["039", "A1"], ["030", "A1M"]]) {
  test(`OTA model detection accepts ${model} (${prefix})`, async () => {
    const printer = client(`${prefix}TEST`);
    await report(printer, { info: { command: "get_version", module: [{ name: "ota", sn: `${prefix}TEST` }] } });
    assert.equal(printer.data.model, model);
    await report(printer, { print: { command: "push_status", gcode_state: "IDLE", nozzle_temper: 27 } });
    assert.equal(printer.status, "IDLE");
    assert.equal(printer.data.nozzle_temper, 27);
  });
}

test("unknown OTA serial preserves the detected identity and continues status updates", async () => {
  for (const knownModel of [undefined, "H2C"]) {
    const printer = client("NEWTEST");
    printer.data.model = knownModel;
    await report(printer, { info: { command: "get_version", module: [{ name: "ota", sn: "NEWTEST" }] } });
    assert.equal(printer.data.model, knownModel);
    await report(printer, { print: { command: "push_status", gcode_state: "IDLE", bed_temper: 25 } });
    assert.equal(printer.data.bed_temper, 25);
  }
});

test("version messages without OTA data preserve identity and do not terminate the listener", async () => {
  const printer = client();
  printer.data.model = "H2C";
  await report(printer, { info: { command: "get_version", module: [{ name: "ams", sn: "AMSTEST" }] } });
  assert.equal(printer.data.model, "H2C");
  assert.equal(printer.data.modules[0].name, "ams");
});

test("unexpected status transitions update status and accept the next report", async () => {
  const printer = client();
  for (const state of ["PAUSE", "FINISH", "IDLE", "FAILED", "PAUSE"]) {
    await report(printer, { print: { command: "push_status", gcode_state: state, nozzle_temper: 30 } });
    assert.equal(printer.status, state);
    assert.equal(printer.data.gcode_state, state);
  }
});

for (const [name, data, expected] of [
  ["P2S CTC temperature", { device: { ctc: { info: { temp: 26 } } } }, 26],
  ["packed CTC current and target temperatures", { device: { ctc: { info: { temp: 3932186 } } } }, 26],
  ["zero CTC temperature before legacy fields", { device: { ctc: { info: { temp: 0 } } }, chamber_temper: 30 }, 0],
  ["legacy chamber temperature", { chamber_temper: 32 }, 32],
  ["legacy frame temperature", { frame_temper: 29 }, 29],
  ["missing temperature", { device: { ctc: null } }, 0],
  ["invalid CTC temperature falls back", { device: { ctc: { info: { temp: -1 } } }, chamber_temper: 31 }, 31],
]) {
  test(`printer status reads ${name}`, async () => {
    const reportData = { gcode_state: "IDLE", model: "P2S", ...data };
    const bambu = new BambuImplementation();
    bambu.printerStore.waitForInitialReport = async () => reportData;
    bambu.getPrinter = async () => ({ data: reportData, publish: async () => {} });

    const status = await bambu.getStatus("127.0.0.1", "TEST_SERIAL", "TEST_TOKEN");
    assert.equal(status.connected, true);
    assert.equal(status.temperatures.chamber, expected);
  });
}

// Synthetic reports: the H3C's model id N10 and serial prefix 32X come from Bambu Studio's resources/printers/N10.json.
test("printer status names an H3C by serial prefix or reported model id", async () => {
  for (const [reportData, serial] of [[{ gcode_state: "IDLE" }, "32XTEST"], [{ gcode_state: "IDLE", model_id: "N10" }, "ZZZTEST"], [{ gcode_state: "IDLE", model: "H3C" }, "32XTEST"]]) {
    const bambu = new BambuImplementation();
    bambu.printerStore.waitForInitialReport = async () => reportData;
    bambu.getPrinter = async () => ({ data: reportData, publish: async () => {} });
    const status = await bambu.getStatus("127.0.0.1", serial, "TEST_TOKEN");
    assert.equal(status.model, "H3C");
  }
});

// Synthetic reports: the P3C's model id N11 and serial prefix 331 come from Bambu Studio's resources/printers/N11.json.
test("printer status names an P3C by its reported model id, as a display name only", async () => {
  for (const [reportData, serial] of [[{ gcode_state: "IDLE" }, "331TEST"], [{ gcode_state: "IDLE", model_id: "N11" }, "ZZZTEST"], [{ gcode_state: "IDLE", model: "P3C" }, "331TEST"]]) {
    const bambu = new BambuImplementation();
    bambu.printerStore.waitForInitialReport = async () => reportData;
    bambu.getPrinter = async () => ({ data: reportData, publish: async () => {} });
    const status = await bambu.getStatus("127.0.0.1", serial, "TEST_TOKEN");
    assert.equal(status.model, "P3C");
    assert.equal(status.toolRack, undefined, "a sparse P3C report without rack telemetry omits toolRack");
  }
});

// The live P3C report observed on 2026-12-20 contained seven device.nozzle.info entries,
// a calibrated B rack holder and a seven-tray AMS-B unit. Values below are sanitized data.
const P3C_NOZZLE_REPORT = {
  gcode_state: "IDLE", model_id: "N11",
  device: {
    holder: { stat: 0, info: 1, info2: 4069, pos: 2, job: 0, step: [0] },
    nozzle: {
      exist: (1 << 0) | (1 << 16) | (1 << 17) | (1 << 18) | (1 << 19) | (1 << 21) | (1 << 22),
      src_id: 20, tar_id: 20,
      info: [
        { id: 16, addr_id: 0, diameter: 0.4, temp: 38, stat: 160, snow: (33 << 8) | 0, type: "HS01", bind_ams: [33], sn: "P3C-N0", fila_id: "GFA20" },
        { id: 17, addr_id: 1, diameter: 0.4, temp: 38, stat: 160, snow: (33 << 8) | 1, type: "HS01", sn: "P3C-N1", fila_id: "GFA20" },
        { id: 18, addr_id: 2, diameter: 0.4, temp: 37, stat: 161, snow: (33 << 8) | 2, type: "HS01", sn: "P3C-N2", fila_id: "GFA20" },
        { id: 19, addr_id: 3, diameter: 0.4, temp: 37, stat: 161, snow: (33 << 8) | 3, type: "HS01", sn: "P3C-N3", fila_id: "GFA20" },
        { id: 0, addr_id: 4, diameter: 0.4, temp: 14418140, stat: 176, snow: (33 << 8) | 4, type: "HS01", sn: "P3C-N4", fila_id: "GFA20" },
        { id: 21, addr_id: 5, diameter: 0.4, temp: 37, stat: 1, snow: (250 << 8) | 255, type: "HT01", sn: "P3C-N5" },
        { id: 22, addr_id: 6, diameter: 0.4, temp: 37, stat: 1, snow: (249 << 8) | 255, type: "HS01", sn: "P3C-N6" },
      ],
    },
  },
  ams: { ams: [{ id: "33", info: "140001007", tray: [{}, {}, {}, {}, {}, {}, {}] }] },
};

test("printer status decodes the P3C seven-nozzle report through the shared tool-rack decoder", async () => {
  const bambu = new BambuImplementation();
  bambu.printerStore.waitForInitialReport = async () => P3C_NOZZLE_REPORT;
  bambu.getPrinter = async () => ({ data: P3C_NOZZLE_REPORT, publish: async () => {} });
  const { model, toolRack } = await bambu.getStatus("127.0.0.1", "331TEST", "TEST_TOKEN");
  assert.equal(model, "P3C");
  assert.match(toolRack.source, /P3C.*DevNozzleSystem V2/);
  assert.deepEqual(toolRack.holder, { status: "idle", job: 0, steps: [0], type: "B", calibrated: true });
  assert.equal(toolRack.sourceId, 20);
  assert.equal(toolRack.targetId, 20);
  assert.equal(toolRack.nozzles.length, 7);
  assert.deepEqual(toolRack.nozzles[0], {
    id: 16, nozzleId: 0, onRack: true, addrId: 0, dockCalibrated: true, present: true,
    diameter: 0.4, type: "HS01", temperature: { actual: 38, target: 0 }, filamentLoaded: true,
    feedingSlot: { amsId: 33, slotId: 0 }, boundAms: [33], serial: "P3C-N0", filamentId: "GFA20",
  });
  assert.deepEqual(toolRack.nozzles[4], {
    id: 0, nozzleId: 0, onRack: false, addrId: 4, dockCalibrated: true, present: true,
    diameter: 0.4, type: "HS01", temperature: { actual: 220, target: 220 }, filamentLoaded: true,
    feedingSlot: { amsId: 33, slotId: 4 }, serial: "P3C-N4", filamentId: "GFA20",
  });
  assert.equal(toolRack.nozzles[5].type, "HT01");
  assert.equal(toolRack.nozzles[5].filamentLoaded, false);
  assert.equal(toolRack.nozzles[5].feedingSlot, undefined);
  assert.equal(toolRack.nozzles.every(entry => !Object.hasOwn(entry, "dockTray")), true);
  assert.deepEqual(toolRack.rackAms, [{ id: "33", type: "AMS-B", trays: 7 }]);

  // P3C never emits H3C-only AMS-3H drying zones, remoteDrying, or dockTray mappings even when unit 32 carries zone_info.
  const { decodeToolRack } = await import("../dist/printers/tool-rack.js");
  const unit32Report = {
    fun2: "18F833B7F",
    device: { nozzle: { info: [{ id: 16, addr_id: 0 }] } },
    ams: {
      ams: [{
        id: "32", info: "e06", tray: [{}, {}, {}],
        zone_info: [{ zone_id: 0, zone_slots: [5, 7], info: "240002006", dry_time: 0, dry_sf_reason: [], temp: "29.1", humidity_raw: "29" }],
      }],
    },
  };
  const h3cUnit32 = decodeToolRack(unit32Report, "h3c");
  assert.equal(h3cUnit32.rackAms[0].remoteDrying, true);
  assert.equal(h3cUnit32.rackAms[0].zones.length, 1);
  assert.equal(h3cUnit32.nozzles[0].dockTray, 28);
  const p3cUnit32 = decodeToolRack(unit32Report, "p3c");
  assert.deepEqual(p3cUnit32.rackAms, [{ id: "32", type: "AMS-3H", trays: 3 }]);
  assert.equal(Object.hasOwn(p3cUnit32.rackAms[0], "zones"), false);
  assert.equal(Object.hasOwn(p3cUnit32.rackAms[0], "remoteDrying"), false);
  assert.equal(Object.hasOwn(p3cUnit32.nozzles[0], "dockTray"), false);
});

// Synthetic report shaped as Bambu Studio 02.09.01.70 parses it (DevNozzleRack/DevNozzleSystem/DevFilaSystem); no H3C
// report has been captured. info2 = calibrated (bit 0) | rack type A (bits 1-4 = 1) | docks 0 and 2 calibrated (bits 5, 7).
const H3C_RACK_REPORT = {
  gcode_state: "IDLE", model_id: "N10",
  device: {
    holder: { stat: 9, job: 1, step: [1, 2, "x"], info2: 1 | (1 << 1) | (1 << 5) | (1 << 7), pos: 2 },
    nozzle: { exist: (1 << 0) | (1 << 16), info: [
      { id: 0, addr_id: 2, diameter: 0.4, type: "HS01", temp: (220 << 16) | 215, stat: 1 << 5, snow: (6 << 8) | 3, bind_ams: [6, 99], sn: "NZ0", fila_id: "GFL99", color_m: "#FF0000FF" },
      { id: 16, addr_id: 0, diameter: "0.2", type: "HH01", temp: 0, stat: 0, snow: 0xffff },
      { id: 17, addr_id: 1, diameter: 0.6, stat: 2 << 6 },
      { addr_id: 4 },
      { id: "18", addr_id: 3 },
    ] },
  },
  ams: { ams: [ { id: "6", info: "e06", tray: [{ id: "0" }, { id: "1" }, { id: "2" }] }, { id: "0", info: "1001", tray: [{ id: "0" }] } ] },
};

test("printer status decodes an H3C's tool rack, nozzles and AMS-3H as Bambu Studio reads them", async () => {
  const bambu = new BambuImplementation();
  bambu.printerStore.waitForInitialReport = async () => H3C_RACK_REPORT;
  bambu.getPrinter = async () => ({ data: H3C_RACK_REPORT, publish: async () => {} });
  const { model, toolRack } = await bambu.getStatus("127.0.0.1", "32XTEST", "TEST_TOKEN");
  assert.equal(model, "H3C");
  assert.match(toolRack.source, /compared with a live H3C report/);
  assert.deepEqual(toolRack.holder, { status: "pick-hotend", job: 1, steps: [1, 2], type: "A", calibrated: true },
    "a directly connected rack reports no position");
  assert.deepEqual(toolRack.nozzles, [
    { id: 0, nozzleId: 0, onRack: false, addrId: 2, dockCalibrated: true, present: true, diameter: 0.4, type: "HS01", temperature: { actual: 215, target: 220 },
      filamentLoaded: true, feedingSlot: { amsId: 6, slotId: 3 }, boundAms: [6], serial: "NZ0", filamentId: "GFL99", colour: "#FF0000FF" },
    { id: 16, nozzleId: 0, onRack: true, addrId: 0, dockCalibrated: true, present: true, diameter: 0.2, type: "HH01", temperature: { actual: 0, target: 0 }, filamentLoaded: false },
    { id: 17, nozzleId: 1, onRack: true, addrId: 1, dockCalibrated: false, present: false, diameter: 0.6, filamentLoaded: true },
  ], "entries without an integer id are skipped; a rack nozzle keeps its own id apart from its dock address; bound AMS ids the report doesn't list are dropped");
  assert.deepEqual(toolRack.rackAms, [{ id: "6", type: "AMS-3H", trays: 3 }], "only rack AMS units, with the trays they report");
});

test("tool-rack decoding keeps unknown values unknown and reads an AB rack's position", async () => {
  const { decodeToolRack } = await import("../dist/printers/tool-rack.js");
  assert.equal(decodeToolRack({ gcode_state: "IDLE" }), undefined);
  assert.equal(decodeToolRack(null), undefined);
  // Synthetic inputs below, shaped by Bambu Studio's parsers; none is a captured report.
  assert.deepEqual(decodeToolRack({ device: { holder: { stat: 99 } } }).holder,
    { status: "unknown", job: 0, steps: [], type: "unknown", calibrated: "unknown" });
  assert.deepEqual(decodeToolRack({ device: { holder: { stat: -1, info: 0, pos: 3 } } }).holder,
    { status: "unknown", job: 0, steps: [], type: "AB", calibrated: false, position: "centre" });
  assert.deepEqual(decodeToolRack({ device: { holder: { stat: "9", info2: "3" } } }).holder,
    { status: "unknown", job: 0, steps: [], type: "unknown", calibrated: "unknown" }, "numeric strings are not integers, as Studio's get<int> reads them");
  const undocumented = decodeToolRack({ device: { holder: { info2: 15 << 1, pos: 1 }, nozzle: { info: [{ id: 2, stat: 1 << 5 }] } } });
  assert.equal(undocumented.holder.type, "unknown", "an undocumented rack type stays unknown");
  assert.equal(Object.hasOwn(undocumented.holder, "position"), false, "Studio reads no position from a rack type above AB");
  assert.equal(undocumented.nozzles[0].filamentLoaded, true, "and reads filament presence as a directly connected rack");
  const sparse = decodeToolRack({ device: { nozzle: { info: [{ id: 1, stat: 1 << 5 }] } } });
  assert.equal(sparse.holder, undefined);
  assert.deepEqual(sparse.nozzles, [{ id: 1, nozzleId: 1, onRack: false }], "filament presence is read only on a directly connected rack");
  const virtualExternal = decodeToolRack({ device: { nozzle: { info: [{ id: 16, snow: (255 << 8) | 0 }] } } });
  assert.deepEqual(virtualExternal.nozzles[0].feedingSlot, { amsId: 255, slotId: 0 }, "AMS id 255 is a valid virtual external tray when slot 0 is reported");
  const wideId = decodeToolRack({ device: { holder: { info2: 0xffffffff }, nozzle: { exist: 0xffffffff, src_id: -1, tar_id: -1, info: [{ id: 32, addr_id: 27 }] } } });
  assert.equal(Object.hasOwn(wideId.nozzles[0], "present"), false, "presence bits above 31 are not inferred from a 32-bit field");
  assert.equal(Object.hasOwn(wideId.nozzles[0], "dockCalibrated"), false, "dock calibration bits above 31 are not inferred from a 32-bit field");
  assert.equal(Object.hasOwn(wideId, "sourceId"), false, "negative src_id sentinels are omitted");
  assert.equal(Object.hasOwn(wideId, "targetId"), false, "negative tar_id sentinels are omitted");
  assert.deepEqual(decodeToolRack({ ams: { ams: [{ id: "1", info: "zz" }, { info: "6", tray: [{}] }, { id: "2", info: "7", tray: [] }] } }).rackAms,
    [{ id: "2", type: "AMS-B", trays: 0 }], "a unit without an id is skipped");
});

test("printer status leaves other printers' reports without a toolRack, even with a rack", async () => {
  for (const reportData of [{ ...H3C_RACK_REPORT, model_id: "O1C2" }, { ...H3C_RACK_REPORT, model_id: "C12" }]) {
    const bambu = new BambuImplementation();
    bambu.printerStore.waitForInitialReport = async () => reportData;
    bambu.getPrinter = async () => ({ data: reportData, publish: async () => {} });
    const status = await bambu.getStatus("127.0.0.1", "01PTEST", "TEST_TOKEN");
    assert.equal(Object.hasOwn(status, "toolRack"), false, reportData.model_id);
  }
});

// A sparse "hello" push (model/modules) precedes the full status. On a busy host the
// full push arrived after the fixed 500 ms settle and get_printer_status reported UNKNOWN.
test("printer status waits for the full report that follows a sparse first push", async () => {
  const bambu = new BambuImplementation();
  const store = bambu.printerStore;
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  setTimeout(() => store.updateReportSnapshot(key, { model: "P1S", modules: [] }), 10);
  setTimeout(() => store.updateReportSnapshot(key, { gcode_state: "IDLE", nozzle_temper: 27 }), 800);
  const started = Date.now();
  const report = await store.waitForInitialReport("127.0.0.1", "01PTEST", "test", 3000);
  assert.equal(report.gcode_state, "IDLE");
  assert.equal(report.model, "P1S");
  assert.ok(Date.now() - started < 2000, "returns once the full status has merged");

  const silent = new BambuImplementation().printerStore;
  setTimeout(() => silent.updateReportSnapshot(key, { model: "P1S" }), 10);
  const sparse = await silent.waitForInitialReport("127.0.0.1", "01PTEST", "test", 300);
  assert.deepEqual(sparse, { model: "P1S" }, "a printer that never sends the full status still returns within the bound");
});

// counterpart_print_progress reads the cached MQTT report (PRD §8.3): no printer traffic on a held session.
function heldSession(bambu, key, report, ageMs = 0) {
  const store = bambu.printerStore;
  const published = [];
  const printer = { publish: async (message) => { published.push(message); } };
  store.printers.set(key, printer);
  store.updateReportSnapshot(key, report);
  store.reportTimes.set(key, Date.now() - ageMs);
  return { store, printer, published };
}

test("progress reads a held session's cached report without connecting or sending a command", async () => {
  const bambu = new BambuImplementation();
  const { published } = heldSession(bambu, getPrinterKey("127.0.0.1", "01PTEST", "test"), { gcode_state: "RUNNING", mc_percent: 12 });
  bambu.getPrinter = async () => { throw new Error("must not connect"); };
  const before = Date.now();
  const report = await bambu.readProgressReport("127.0.0.1", "01PTEST", "test");
  assert.equal(report.raw.mc_percent, 12);
  assert.ok(report.receivedAt <= before && before - report.receivedAt < 1000, "observedAt is when the report arrived");
  assert.deepEqual(published, []);
});

test("a quiet printer's stale report is refreshed with PushAll at most once per interval", async () => {
  const bambu = new BambuImplementation();
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  const { store, printer, published } = heldSession(bambu, key, { gcode_state: "IDLE" }, 600_000);
  bambu.getPrinter = async () => printer;
  setTimeout(() => store.updateReportSnapshot(key, { gcode_state: "IDLE", nozzle_temper: 26 }), 350);
  const read = () => bambu.readProgressReport("127.0.0.1", "01PTEST", "test");
  const [refreshed, concurrent] = await Promise.all([read(), read()]);
  assert.equal(refreshed.raw.nozzle_temper, 26);
  assert.equal(concurrent.raw.nozzle_temper, 26);
  assert.equal(published.length, 1, "one pushall");
  store.reportTimes.set(key, Date.now() - 600_000);
  const again = await bambu.readProgressReport("127.0.0.1", "01PTEST", "test");
  assert.equal(published.length, 1, "no second pushall within the interval");
  assert.equal(again.raw.nozzle_temper, 26, "the cached report is still served, with its own time");
});

test("progress returns no report within its bound when the printer never answers", async () => {
  const bambu = new BambuImplementation();
  // An unreachable printer's MQTT connect retries forever.
  bambu.getPrinter = () => new Promise(() => {});
  const started = Date.now();
  assert.equal(await bambu.readProgressReport("127.0.0.1", "01PTEST", "test", 200), null);
  assert.ok(Date.now() - started < 1000);
});

test("a cold progress read connects, asks once, and returns the first full report", async () => {
  const bambu = new BambuImplementation();
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  const store = bambu.printerStore;
  const published = [];
  const printer = { publish: async (message) => { published.push(message); } };
  bambu.getPrinter = async () => {
    store.printers.set(key, printer);
    setTimeout(() => store.updateReportSnapshot(key, { gcode_state: "FINISH", subtask_name: "part" }), 50);
    return printer;
  };
  const report = await bambu.readProgressReport("127.0.0.1", "01PTEST", "test", 5000);
  assert.equal(report.raw.gcode_state, "FINISH");
  assert.equal(published.length, 1);
});

test("a stale refresh whose publish never completes still returns the cached report within the bound", async () => {
  const bambu = new BambuImplementation();
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  const { printer } = heldSession(bambu, key, { gcode_state: "RUNNING", mc_percent: 40 }, 600_000);
  // MQTT disconnected after connecting: the queued publish never settles.
  printer.publish = () => new Promise(() => {});
  bambu.getPrinter = async () => printer;
  const started = Date.now();
  const report = await bambu.readProgressReport("127.0.0.1", "01PTEST", "test", 200);
  assert.equal(report.raw.mc_percent, 40, "the stale report keeps its own observedAt");
  assert.ok(Date.now() - started < 1000);
});

test("progress polls of an unreachable printer share one read and send one PushAll when it returns", async () => {
  const bambu = new BambuImplementation();
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  const store = bambu.printerStore;
  const published = [];
  const printer = { publish: async (message) => { published.push(message); } };
  let connect;
  let connects = 0;
  const connected = new Promise((resolve) => { connect = resolve; });
  bambu.getPrinter = () => { connects++; return connected; };
  for (let poll = 0; poll < 4; poll++) assert.equal(await bambu.readProgressReport("127.0.0.1", "01PTEST", "test", 30), null);
  assert.equal(connects, 1, "expired polls do not start more reads");
  store.printers.set(key, printer);
  connect(printer);
  setTimeout(() => store.updateReportSnapshot(key, { gcode_state: "IDLE" }), 50);
  const report = await bambu.readProgressReport("127.0.0.1", "01PTEST", "test", 5000);
  assert.equal(report.raw.gcode_state, "IDLE");
  assert.equal(published.length, 1, "one PushAll for all the expired polls");

  // A printer that already pushed its full status while connecting is not asked again.
  const quiet = new BambuImplementation();
  const quietPublished = [];
  const quietPrinter = { publish: async (message) => { quietPublished.push(message); } };
  quiet.getPrinter = async () => {
    quiet.printerStore.printers.set(key, quietPrinter);
    quiet.printerStore.updateReportSnapshot(key, { gcode_state: "RUNNING" });
    return quietPrinter;
  };
  assert.equal((await quiet.readProgressReport("127.0.0.1", "01PTEST", "test", 5000)).raw.gcode_state, "RUNNING");
  assert.deepEqual(quietPublished, []);
});

// A P1S's first pushes of a new job carried its name and layer count before its layer number, so the merged report
// read the previous job's last layer against the new total ("315/150") for one poll (Counterpart #702).
test("a new job's first reports show no layer until it reports one, not the previous job's last layer", async () => {
  const { bambuProgress } = await import("../dist/counterpart/progress.js");
  const bambu = new BambuImplementation();
  const store = bambu.printerStore;
  const printer = client("01PTEST");
  const key = getPrinterKey("127.0.0.1", "01PTEST", "test");
  store.watchReports(printer, "127.0.0.1", "01PTEST", key);
  // As over MQTT: the raw message first, then bambu-node's own merge and its dataUpdate.
  const push = async (print) => {
    const payload = { print: { command: "push_status", ...print } };
    printer.emit("rawMessage", "device/01PTEST/report", Buffer.from(JSON.stringify(payload)));
    await report(printer, payload);
  };
  const job = () => bambuProgress(store.getCachedReport("127.0.0.1", "01PTEST", "test"), { receivedAt: Date.now(), serial: "01PTEST", model: "p1s" }).job;
  await push({ gcode_state: "RUNNING", subtask_name: "bracket", total_layer_num: 315, layer_num: 314, mc_percent: 99 });
  await push({ layer_num: 315 });
  assert.equal(job().layer, 315, "a delta of the same job keeps its layer");
  await push({ gcode_state: "FINISH", mc_percent: 100 });
  assert.equal(job().layer, 315, "the finished job keeps its last layer");
  await push({ gcode_state: "PREPARE", subtask_name: "hook", total_layer_num: 150 });
  assert.equal(printer.data.layer_num, 315, "bambu-node's own merge still holds the old layer");
  // No layer, percentage or remaining time until the new job reports its own (the same in mcp-3D-printer-server).
  assert.deepEqual([job().name, job().layer, job().progress, job().remainingSec, job().totalLayers], ["hook", undefined, undefined, undefined, 150]);
  await push({ gcode_state: "RUNNING", layer_num: 1 });
  assert.deepEqual([job().layer, job().totalLayers], [1, 150]);
});

test("a report merge restarts the progress only when a different job starts without its own", async () => {
  const { mergeBambuReport } = await import("../dist/printers/report-merge.js");
  const finished = { gcode_state: "FINISH", subtask_name: "a", gcode_file: "/sdcard/a.gcode", total_layer_num: 40, layer_num: 40, mc_percent: 100, mc_remaining_time: 0 };
  const progress = (report) => [report.layer_num, report.mc_percent, report.mc_remaining_time];
  assert.equal(mergeBambuReport(undefined, { layer_num: 12 }).layer_num, 12, "the first report is taken as it is");
  assert.deepEqual(progress(mergeBambuReport(finished, { nozzle_temper: 30 })), [40, 100, 0], "an idle delta keeps the last job's progress");
  assert.deepEqual(progress(mergeBambuReport(finished, { gcode_state: "PREPARE" })), [undefined, undefined, undefined], "a start after a finished job drops its progress");
  for (const field of ["layer_num", "mc_percent", "mc_remaining_time"]) {
    assert.equal(Object.hasOwn(mergeBambuReport(finished, { gcode_state: "PREPARE" }), field), false, `${field} is left out until the new job reports it`);
  }
  assert.deepEqual(progress(mergeBambuReport(finished, { gcode_state: "PREPARE", mc_remaining_time: 95 })), [undefined, undefined, 95], "what the new job sent is kept");
  assert.equal(mergeBambuReport(finished, { gcode_file: "/sdcard/b.gcode" }).layer_num, undefined, "another file is another job");
  assert.equal(mergeBambuReport(finished, { task_id: "77" }).layer_num, 40, "a job id the report never had names no other job");
  assert.equal(mergeBambuReport({ ...finished, task_id: "76" }, { task_id: "77" }).layer_num, undefined);
  assert.equal(mergeBambuReport(finished, { subtask_name: "b", total_layer_num: 10, layer_num: 3 }).layer_num, 3, "a full report's own layer wins");
  assert.equal(mergeBambuReport({ ...finished, gcode_state: "PAUSE" }, { gcode_state: "RUNNING" }).layer_num, 40, "a resume is the same job");
  // A job resumed after FAILED, or one whose layer count is revised, is the same job (Muse P2 on #156/#110).
  const failed = { ...finished, gcode_state: "FAILED" };
  assert.deepEqual(progress(mergeBambuReport(failed, { gcode_state: "RUNNING" })), [40, 100, 0], "a resume after FAILED keeps its progress");
  assert.equal(mergeBambuReport(failed, { gcode_state: "PREPARE" }).layer_num, undefined, "a new start after FAILED prepares first");
  assert.equal(mergeBambuReport(failed, { gcode_state: "RUNNING", subtask_name: "b" }).layer_num, undefined, "another job after FAILED");
  assert.equal(mergeBambuReport({ ...finished, gcode_state: "RUNNING" }, { total_layer_num: 41 }).layer_num, 40, "a revised layer count is the same job");
  // Placeholders name no job: a total of 0 before slicing, an empty file, LAN's task_id "0".
  const running = { gcode_state: "RUNNING", subtask_name: "a", gcode_file: "/sdcard/a.gcode", task_id: "0", total_layer_num: 0, layer_num: 7 };
  for (const update of [{ total_layer_num: 150 }, { gcode_file: "" }, { task_id: "123" }, { subtask_name: " " }]) {
    assert.equal(mergeBambuReport(running, update).layer_num, 7, JSON.stringify(update));
  }
});

test("a returned P1S model id takes precedence over a stale rack printer serial for display", async () => {
  const printer = new BambuImplementation();
  printer.getPrinter = async () => ({data: {gcode_state:"IDLE", model_id:"C12", model:"H3C", device:{holder:{stat:9}}}, publish:async()=>{}});
  const status = await printer.getStatus("127.0.0.1", "32XTEST", "TEST_TOKEN");
  assert.equal(status.model, "P1S");
  assert.equal(status.toolRack, undefined);
});

test("a stale P1S camera setting never opens a camera on a status-only target", async () => {
  const printer = new BambuImplementation();
  const options = {bambuModel:"p1s", timeoutMs:50};
  for (const serial of ["331TEST"]) {
    assert.throws(() => printer.cameraStreamStart("127.0.0.1", serial, "TEST_TOKEN", options), /status only/i);
    await assert.rejects(printer.cameraSnapshot("127.0.0.1", serial, "TEST_TOKEN", options), /status only/i);
  }
});

test("a returned device model and P2S id also take precedence over a stale monitoring serial for display", async () => {
  for (const [data, name] of [[{device:{devModel:"C12"}}, "P1S"], [{model_id:"N7"}, "P2S"], [{device:{dev_model:"N11"}}, "P3C"]]) {
    const printer = new BambuImplementation();
    printer.getPrinter = async () => ({data: {gcode_state:"IDLE", ...data}, publish:async()=>{}});
    const status = await printer.getStatus("127.0.0.1", "32XTEST", "TEST_TOKEN");
    assert.equal(status.model, name);
    assert.equal(status.toolRack, undefined);
  }
});
