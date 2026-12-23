import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePrinterState } from '../dist/safety/printer-state.js';
import { BambuImplementation } from '../dist/printers/bambu.js';

import { freshH3c as fresh, unverifiedPetg } from './support/h3c.mjs';

const job = {
  model: 'h3c', useAMS: true, amsMapping: [36], materials: ['PLA'], usedFilamentPositions: [0],
  nozzleDiameters: [0.4], nozzleFlows: ['standard'], filamentNozzleIndices: [0], filamentNozzleGroups: [0], rackAutoFeedPositions: [0],
};
const pair = {
  ...job, amsMapping: [36, 28], materials: ['PLA', 'PLA'], usedFilamentPositions: [0, 1],
  filamentNozzleIndices: [0, 0], filamentNozzleGroups: [1, 0], rackAutoFeedPositions: [0, 1],
};

// Reduced H3C 01.01.03.00 report. The extruder holds dock 8, with PLA Wood in
// its AMS-3H slot and no filament at the nozzle inlet yet.
function readyToLoad() {
  const status = fresh();
  const {raw} = status;
  const rack = raw.device.nozzle;
  Object.assign(rack.info[0], {id: 0, base_type: 0, stat: 0, snow: 0xf7ff, fila_id: ''});
  rack.exist = (rack.exist & ~(1 << 24)) | 1;
  raw.ams_status = 0;
  Object.assign(raw.ams, {tray_reading_bits: '0', tray_read_done_bits: raw.ams.tray_exist_bits});
  Object.assign(raw.ams.ams[0].tray[2], {
    print_status: 0, tray_info_idx: 'GFA16', tray_color: '3F231CFF', tray_diameter: '1.75',
  });
  return status;
}

test('H3C can start with a verified empty inlet on a picked or parked AMS-3H tool', () => {
  const status = readyToLoad();
  assert.deepEqual(validatePrinterState(status, pair), validatePrinterState(fresh(), pair));
  const rack = status.raw.device.nozzle;
  rack.info[0].id = 24;
  rack.exist = (rack.exist & ~1) | (1 << 24);
  Object.assign(rack.info[2], {base_type: 0, stat: 0, snow: 0xffff, fila_id: ''});
  Object.assign(status.raw.ams.ams[0].tray[0], {print_status: 0, tray_diameter: '1.75'});
  assert.deepEqual(validatePrinterState(status, pair), validatePrinterState(fresh(), pair));
});

test('mixed H3C docks are checked by project position even on a subset plate and High Flow must be engaged', () => {
  const request = {...pair,filamentNozzles:[{diameter:0.2,flow:'standard'},{diameter:0.6,flow:'high_flow'}]};
  const status = readyToLoad();
  const rack = status.raw.device.nozzle;
  Object.assign(rack.info[0],{type:'HS00',diameter:'0.2'});
  Object.assign(rack.info[2],{type:'HH01',diameter:'0.6'});
  validatePrinterState(status,request);
  assert.throws(()=>validatePrinterState(status,{...request,amsMapping:[28,36]}),/diameter/);
  const subset = {...request,usedFilamentPositions:[1],amsMapping:[-1,28]};
  validatePrinterState(status,subset);
  rack.info[2].type='HS01';
  assert.throws(()=>validatePrinterState(status,subset),/flow/);
  Object.assign(rack.info[2],{type:'HH01',base_type:0,stat:0,snow:0xffff,fila_id:''});
  Object.assign(status.raw.ams.ams[0].tray[0],{print_status:0,tray_diameter:'1.75'});
  assert.throws(()=>validatePrinterState(status,request),/must be engaged/);
});

test('H3C auto-feed is only for an idle start with a ready tray and unoccupied matching tool', () => {
  for (const change of [
    {stat: 1}, {stat: 32}, {stat: 64}, {stat: 128}, {stat: 160}, {stat: 512}, {sn: 'N/A'},
    {base_type: 1}, {type: 'HT01'}, {fila_id: 'GFA16'}, {fila_id: undefined},
    {snow: 0xf6ff}, {snow: 0xf700}, {snow: 0x2008}, {snow: undefined},
  ]) {
    const status = readyToLoad();
    Object.assign(status.raw.device.nozzle.info[0], change);
    assert.throws(() => validatePrinterState(status, job), /H3C nozzle/, JSON.stringify(change));
  }
  for (const mutate of [
    raw => raw.device.nozzle.info[1].snow = 0x2008,
    raw => raw.ams_status = 1,
    raw => delete raw.ams_status,
    raw => raw.ams.tray_reading_bits = '1000000000',
    raw => delete raw.ams.tray_reading_bits,
    raw => raw.ams.tray_read_done_bits = '30000000',
    raw => raw.ams.tray_exist_bits = '30000000',
    raw => raw.ams.ams[0].info = '240002007',
    raw => raw.ams.ams[0].tray[2].tray_diameter = '2.85',
    raw => raw.ams.ams[0].tray[2].print_status = 1,
    raw => raw.ams.ams[0].tray[2].tray_info_idx = '',
    raw => delete raw.ams.ams[0].tray[2].tray_type,
    raw => raw.ams.ams[0].tray[2].tray_type = 'ABS',
  ]) {
    const status = readyToLoad();
    mutate(status.raw);
    assert.throws(() => validatePrinterState(status, job), /H3C|contradicts/, String(mutate));
  }
  const paused = readyToLoad();
  paused.raw.gcode_state = 'PAUSE';
  assert.throws(() => validatePrinterState(paused, {...job, requireIdle: false}), /H3C nozzle/);
  assert.throws(() => validatePrinterState(readyToLoad(), {...job, rackAutoFeedPositions: undefined}), /H3C nozzle/);
  assert.throws(() => validatePrinterState(readyToLoad(), {...job, rackAutoFeedPositions: [1]}), /H3C nozzle/);
  assert.throws(() => validatePrinterState(readyToLoad(), {...job, requireLoadedFilament: true}), /H3C|unloaded/);
});

test('H3C recognizes the observed named cancellation and binds it through dispatch', async () => {
  const status = readyToLoad();
  Object.assign(status.raw, {
    gcode_state: 'FAILED', print_type: 'local', fail_reason: '50348044',
    subtask_name: 'previous', gcode_file: 'previous.3mf', task_id: '1',
  });
  assert.equal(validatePrinterState(status, job).model, 'h3c');
  const printer = new BambuImplementation();
  const preflight = await printer.confirmPrintPreflight(status.serial, status, job);
  printer.assertPrintPreflight(status, preflight);
  const tray = status.raw.ams.ams[0].tray[2];
  tray.tray_info_idx = 'GFA00';
  assert.throws(() => printer.assertPrintPreflight(status, preflight), /AMS-3H 9 spool changed/);
  tray.tray_info_idx = 'GFA16';
  tray.tray_color = 'FFFFFF00';
  assert.throws(() => printer.assertPrintPreflight(status, preflight), /AMS-3H 9 spool changed/);
  tray.tray_color = '3F231CFF';
  printer.assertPrintPreflight(status, preflight);
  for (const change of [
    {fail_reason: undefined}, {fail_reason: 0}, {fail_reason: 50348045}, {print_error: 50348044},
    {print_error: null}, {subtask_name: '', gcode_file: ''}, {hms: [{}]}, {queue_total: 1},
    {mc_print_error_code: '1'}, {gcode_state: 'RUNNING'},
  ]) {
    assert.throws(() => validatePrinterState({...status, raw: {...status.raw, ...change}}, job), JSON.stringify(change));
  }
  status.raw.task_id = '2';
  assert.throws(() => printer.assertPrintPreflight(status, preflight), /job changed/);
});

test('H3C resolves the selected AMS-3H slots independently of logical groups and array order', () => {
  const state = validatePrinterState(fresh(), pair);
  assert.deepEqual(state.reportedNozzles, [24, 16].map(index => ({index, diameter: 0.4, type: 'hardenedsteel', flow: 'standard'})));
  assert.deepEqual(state.filaments, [36, 28].map((trayIndex, position) =>
    ({position, material: 'PLA', trayIndex, nozzleMin: 190, nozzleMax: 230})));
  const sparse = validatePrinterState(fresh(), {...pair, amsMapping: [-1, 36], usedFilamentPositions: [1]});
  assert.deepEqual(sparse.reportedNozzles, [state.reportedNozzles[0]]);
  assert.equal(sparse.filaments[0].position, 1);
});

test('H3C checks the original dock address even when the selected hotend has been picked up', () => {
  const status = fresh();
  const rack = status.raw.device.nozzle;
  status.raw.gcode_state = 'PAUSE';
  rack.info[0].id = 0;
  const resume = {...job, requireIdle: false};
  assert.throws(() => validatePrinterState(status, resume), /missing/i);
  rack.exist = (rack.exist & ~(1 << 24)) | 1;
  assert.equal(validatePrinterState(status, resume).reportedNozzles[0].index, 24);
  rack.info[0].addr_id = 0;
  assert.throws(() => validatePrinterState(status, resume), /missing/i);
});

test('H3C only accepts verified, explicit, one-to-one plate hotend groups and dock addresses', () => {
  for (const change of [
    {useAMS: false}, {amsMapping: undefined, verifyMaterials: false}, {amsMapping: [0]}, {amsMapping: [37]},
    {amsMapping: [254]}, {amsMapping: ['36']}, {filamentNozzleGroups: undefined}, {filamentNozzleGroups: [9]},
    {filamentNozzleIndices: [1]}, {usedNozzleIndices: [0]}, {nozzleFlows: undefined}, {nozzleDiameters: [0.4, 0.4]},
    {usedFilamentPositions: []}, {requireLoadedFilament: true},
  ]) {
    assert.throws(() => validatePrinterState(fresh(), {...job, ...change}), /H3C|material|unloaded/i, JSON.stringify(change));
  }
  for (const change of [{amsMapping: [36, 36]}, {filamentNozzleGroups: [1, 1]}]) {
    assert.throws(() => validatePrinterState(fresh(), {...pair, ...change}), /distinct AMS-3H tray/i);
  }
});

test('H3C identifies the user-facing dock on an unverified hotend and requires a good read before start', () => {
  const status = unverifiedPetg();
  const mount = {...job, amsMapping:[32], materials:['PETG']};
  assert.throws(() => validatePrinterState(status, mount), {code:'printer-not-ready', message:/dock 5.*Bambu Studio/i});
  status.raw.device.nozzle.info[1].stat = 0;
  assert.doesNotThrow(() => validatePrinterState(status, mount));
});

test('H3C rejects missing, conflicting or unreliable hardware even if legacy scalar metadata matches', () => {
  for (const change of [
    {id: 23}, {addr_id: 0}, {sn: ''}, {sn: 'N/A'}, {stat: 161}, {stat: 162}, {stat: 164}, {stat: 32},
    {stat: 96}, {stat: 672}, {snow: 8192}, {fila_id: ''}, {fila_id: 'GFB00'}, {type: 'HT01'},
    {type: 'HH01'}, {type: 'HS01?'}, {diameter: '0.4mm'}, {diameter: 0.6},
  ]) {
    const status = fresh();
    status.raw.nozzle_diameter = '0.4';
    Object.assign(status.raw.device.nozzle.info[0], change);
    assert.throws(() => validatePrinterState(status, job), /nozzle/i, JSON.stringify(change));
  }
  const status = fresh();
  status.raw.device.nozzle.info[2].type = 'HS00';
  assert.throws(() => validatePrinterState(status, {...pair, nozzleTypes: ['hardened_steel']}), /nozzle 16 type/i);
  assert.throws(() => validatePrinterState(status, {...job, materials: ['ABS'], verifyMaterials: false}), /contradicts/i);
});

test('H3C refuses gaps in rack calibration, presence, tray binding and fresh printer safety state', () => {
  for (const mutate of [
    raw => delete raw.device.holder,
    raw => raw.device.holder.stat = 1,
    raw => raw.device.holder.job = 1,
    raw => raw.device.holder.info2 &= ~(1 << 13),
    raw => raw.device.holder.info2 &= ~2,
    raw => raw.device.nozzle.state |= 1,
    raw => raw.device.nozzle.state |= 16,
    raw => raw.device.nozzle.exist &= ~(1 << 17),
    raw => delete raw.device.nozzle.state,
    raw => delete raw.ams.ams[0].zone_info,
    raw => raw.device.nozzle.info[1].snow = 8200,
    raw => raw.device.nozzle.hc &= ~(1 << 8),
    raw => raw.device.nozzle.exist &= ~(1 << 24),
    raw => raw.device.nozzle.info.push({...raw.device.nozzle.info[0]}),
    raw => raw.device.nozzle.info[1].id = 24,
    raw => raw.ams.ams_exist_bits = '0',
    raw => raw.ams.tray_exist_bits = '30000000',
    raw => raw.ams.tray_exist_bits = 'not hex',
    raw => raw.ams.ams[0].info = '0',
    raw => raw.ams.ams[0].id = '0',
    raw => raw.ams.ams.push({...raw.ams.ams[0]}),
    raw => raw.ams.ams[0].tray[0].id = '8',
    raw => delete raw.ams.ams[0].tray[2].tray_type,
    raw => raw.queue_total = 1,
    raw => raw.mc_print_error_code = '1',
    raw => raw.print_error = 1,
    raw => raw.hms = [{}],
    raw => raw.gcode_state = 'RUNNING',
    raw => raw.modules[0].product_name = 'Bambu Lab H2C',
    raw => delete raw.modules[0].sn,
  ]) {
    const status = fresh();
    mutate(status.raw);
    assert.throws(() => validatePrinterState(status, job), /H3C|identity|error|idle/i, String(mutate));
  }
  const stale = fresh();
  stale.observation.requestedAt -= 60000;
  assert.throws(() => validatePrinterState(stale, job), /stale/i);
});
