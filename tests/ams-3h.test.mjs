import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {test} from "node:test";
import {BambuImplementation} from "../dist/printers/bambu.js";
import {buildAmsSlotRequest, amsSlotWireIds} from "../dist/ams-slot.js";
import {decodeToolRack} from "../dist/printers/tool-rack.js";
import {rackZones} from "../dist/ams-3h.js";
import {h3cFeeds} from "../dist/safety/h3c.js";
import {withPrinterOperation} from "../dist/safety/artifact.js";
import {freshH3c} from "./support/h3c.mjs";

const target = ["127.0.0.1", "32XTEST", "TEST_TOKEN"];
const options = {zoneId: 0, temperature: 55, durationHours: 8};

// N10 01.01.03.00 reports drying bays 5 and 7 separately from the seven ambient slots.
// Use synthetic reports and a recording transport throughout.
function rack() {
  const status = freshH3c(), raw = status.raw, unit = raw.ams.ams[0];
  raw.fun2 = "18F833B7F";
  raw.ams.tray_reading_bits = "0";
  const zone = (zone_id, zone_slots) => ({
    zone_id, zone_slots, info: "240002006", dry_time: 0, dry_sf_reason: [],
    temp: "29.1", humidity_raw: "29", dry_setting: {dry_duration: -1, dry_filament: "", dry_temperature: -1},
  });
  const heater = zone(0, [5, 7]), other = zone(1, [0, 1, 2, 3, 4, 6, 8]);
  unit.zone_info = [other, heater];
  const left = {id: "5", print_status: 0}, right = {id: "7", print_status: 0};
  for (const tray of unit.tray) tray.print_status = 0;
  unit.tray.push(left, right);
  const load = tray => {
    Object.assign(tray, {tray_type: "PLA", tray_info_idx: "GFA00", drying_temp: "55"});
    raw.ams.tray_exist_bits = (BigInt("0x" + raw.ams.tray_exist_bits) | (1n << BigInt(28 + Number(tray.id)))).toString(16);
  };
  const commands = [], printer = new BambuImplementation();
  printer.getSafetyStatus = async () => status;
  printer.getPrinter = async () => ({publish: async message => commands.push(message.print)});
  const dry = (action = "start", settings = action === "start" ? options : {}) =>
    printer.setAmsDrying(...target, action, 32, settings);
  return {status, raw, unit, heater, other, left, right, load, printer, commands, dry};
}

test("AMS-3H reports the zone topology, live environment and per-dock counters", () => {
  const {raw, unit, heater} = rack();
  Object.assign(raw.device.nozzle.info[0], {p_t: 3047, c_t: 9, wear: 0});
  const {rackAms: [ams], nozzles} = decodeToolRack(raw);
  assert.deepEqual(ams.zones.map(z => [z.id, z.supportsDrying, z.trays]), [
    [1, false, [28, 29, 30, 31, 32, 34, 36]], [0, true, [33, 35]],
  ]);
  assert.equal(ams.remoteDrying, true);
  const zone = ams.zones[1];
  assert.deepEqual([zone.temperature, zone.humidityPercent, zone.remainingMinutes, zone.dryingState], [29.1, 29, 0, "off"]);
  const dock = nozzles.find(n => n.addrId === 8);
  assert.deepEqual([dock.dockTray, dock.printSeconds, dock.switchCount, dock.wear], [36, 3047, 9, 0]);
  heater.info = "240402026";
  assert.equal(rackZones(unit)[1].dryingState, "drying");
  assert.equal(rackZones(unit)[1].dryingPhase, "heating");
  heater.zone_slots = [5, 7, 99];
  assert.equal(rackZones(unit), undefined);
});

test("AMS-3H start names the zone, never rotates spools, and only confirms matching telemetry", async () => {
  const {dry, commands, heater, load, right, printer, status} = rack();
  load(right);
  printer.getSafetyStatus = async () => {
    if (commands.length) Object.assign(heater, {
      info: "240402026", dry_time: 479, dry_setting: {dry_duration: 8, dry_filament: "PLA", dry_temperature: 55},
    });
    return status;
  };
  assert.equal((await dry()).confirmed, true);
  assert.deepEqual(commands, [{
    command: "ams_filament_drying", sequence_id: commands[0].sequence_id, ams_id: 32, zone_id: 0, mode: 1,
    filament: "PLA", temp: 55, duration: 8, humidity: 0, rotate_tray: false, cooling_temp: 65, close_power_conflict: false,
  }]);
});

test("AMS-3H stop bypasses an outstanding operation and cancels a queued start", async () => {
  const {dry, commands, left, load} = rack();
  load(left);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const busy = withPrinterOperation(target[0], target[1], () => hold);
  await new Promise(resolve => setImmediate(resolve));
  const pending = assert.rejects(dry(), /cancelled/);
  const stop = dry("stop");
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(commands.map(command => command.mode), [0]);
  } finally {
    release();
    await Promise.all([busy, pending, stop]);
  }
  assert.equal(commands.length, 1);
});

test("an unconfirmed AMS-3H start is never repeated, stop remains available with an error", async () => {
  const {dry, commands, raw, left, load} = rack();
  load(left);
  assert.equal((await dry()).status, "unconfirmed");
  raw.print_error = 11;
  await dry("stop");
  assert.equal(commands.length, 2);
  assert.deepEqual(commands[1], {
    command: "ams_filament_drying", sequence_id: commands[1].sequence_id, ams_id: 32, mode: 0, filament: "",
    temp: 0, duration: 0, humidity: 0, rotate_tray: false, cooling_temp: 0, close_power_conflict: false,
  });
});

test("AMS-3H surfaces a matching refusal and never treats an accepted command as a state change", async () => {
  const {dry, load, left, printer, commands} = rack();
  load(left);
  const client = new EventEmitter();
  client.publish = async ({print}) => {
    commands.push(print);
    const answer = (id, failed) => client.emit("rawMessage", "report", JSON.stringify({print: {
      command: print.command, sequence_id: id, result: failed ? "fail" : "success", err_code: failed ? 83935308 : 0,
    }}));
    answer("unrelated", true);
    answer(print.sequence_id, commands.length === 1);
  };
  printer.getPrinter = async () => client;
  await assert.rejects(dry(), /0500C04C.*currently drying/);
  assert.equal((await dry()).confirmed, false);
  assert.equal(client.listenerCount("rawMessage"), 0);
  assert.equal(commands.length, 2);
});

test("AMS-3H timer changes cannot confirm a start or stop during heater checks", async () => {
  const {dry, commands, load, left, right, heater, printer, status} = rack();
  load(left);
  load(right);
  const settings = {zoneId: 0, temperature: 45, durationHours: 1};
  // On the N10 the clock started before dry_setting populated. A stop then zeroed
  // the clock while the firmware still reported Checking / Heating and reason 6.
  printer.getSafetyStatus = async () => {
    if (commands.length === 1) heater.dry_time = 60;
    if (commands.length === 2) Object.assign(heater, {
      dry_setting: {dry_duration: 1, dry_temperature: 45, dry_filament: "PLA"},
      dry_sf_reason: [6], info: "240402016", dry_time: 0,
    });
    return status;
  };
  assert.equal((await dry("start", settings)).confirmed, false);
  const stop = await dry("stop");
  assert.equal(stop.confirmed, false);
  assert.deepEqual([stop.zone.dryingState, stop.zone.dryingPhase, stop.zone.remainingMinutes],
    ["checking", "heating", 0]);
  await assert.rejects(dry("start", settings), /busy/);
  assert.deepEqual(commands.map(c => c.mode), [1, 0]);
  heater.info = "240402006"; // Even an off state conflicts with an active heating phase.
  assert.equal((await dry("stop")).confirmed, false);
  heater.info = "240002006";
  heater.dry_sf_reason = [];
  assert.equal((await dry("stop")).confirmed, true);
});

test("AMS-3H needs positive time even when a drying report matches the requested settings", async () => {
  const {dry, load, left, heater, printer, status, commands} = rack();
  load(left);
  printer.getSafetyStatus = async () => {
    if (commands.length) Object.assign(heater, {
      info: "240402026", dry_time: 0, dry_setting: {dry_duration: 8, dry_filament: "PLA", dry_temperature: 55},
    });
    return status;
  };
  assert.equal((await dry()).confirmed, false);
  assert.equal(commands.length, 1);
});

test("AMS-3H refuses unknown, conflicting or unsafe conditions before publishing", async () => {
  const empty = rack();
  await assert.rejects(empty.dry(), /empty/);
  assert.equal(empty.commands.length, 0);
  for (const alter of [
    s => s.raw.fun2 = "0", s => s.raw.gcode_state = "RUNNING", s => s.raw.queue_total = 1,
    s => s.raw.ams.tray_reading_bits = "1", s => s.heater.dry_sf_reason = [0], s => delete s.heater.info,
    s => s.heater.dry_time = 1, s => s.heater.zone_slots = [5, 5], s => s.heater.zone_id = 1,
    s => s.right.print_status = 2, s => s.left.drying_temp = "50", s => s.right.tray_type = "PLA",
    s => s.left.tray_type = "unknown", s => s.raw.ams.tray_exist_bits = "0", s => s.unit.info = "7",
    s => {s.load(s.right); s.right.tray_type = "ABS";}, s => s.status.model = "h2c",
  ]) {
    const s = rack();
    s.load(s.left);
    alter(s);
    await assert.rejects(s.dry(), Error, String(alter));
    assert.equal(s.commands.length, 0);
  }
  const s = rack();
  s.load(s.left);
  for (const change of [{temperature: 56}, {temperature: 44}, {durationHours: 0}, {durationHours: 73},
                        {durationHours: 1.5}, {zoneId: 1}, {zoneId: undefined}])
    await assert.rejects(s.dry("start", {...options, ...change}), /AMS-3H|temperature/);
  await assert.rejects(s.dry("stop", options), /whole unit/);
  await assert.rejects(s.printer.setAmsDrying(...target, "start", 0, options), /AMS-3H/);
  assert.equal(s.commands.length, 0);
});

test("AMS-3H local slot 8 maps to tray 36 for declarations and stays local for RFID", async () => {
  const {commands, printer, other, raw} = rack();
  const request = buildAmsSlotRequest({ams_id: 32, tray_id: 8, clear: true});
  assert.deepEqual(amsSlotWireIds(request.target, "H3C"), {ams_id: 32, slot_id: 8, tray_id: 8, report_tray: 36});
  assert.throws(() => amsSlotWireIds(request.target, "H2C"), /AMS-3H/);
  await printer.setAmsSlot(...target, request, {readBackMs: 0});
  await printer.rereadAmsRfid(...target, 32, 8);
  assert.deepEqual(commands.map(p => [p.command, p.ams_id, p.slot_id]), [
    ["ams_filament_setting", 32, 8], ["ams_get_rfid", 32, 8],
  ]);
  assert.equal(commands[1].mode, 0);
  await assert.rejects(printer.rereadAmsRfid(...target, 32, 36), /slot_id/);
  other.info = "240402026";
  await assert.rejects(printer.rereadAmsRfid(...target, 32, 8), /idle/);
  await assert.rejects(printer.setAmsSlot(...target, request), /idle/);
  assert.throws(() => h3cFeeds(raw, {
    model: "h3c", useAMS: true, amsMapping: [36], materials: ["PLA"], nozzleDiameters: [0.4],
    nozzleFlows: ["standard"], filamentNozzleIndices: [0], filamentNozzleGroups: [0],
  }), /busy or unknown drying zone/);
  assert.equal(commands.length, 2);
});
