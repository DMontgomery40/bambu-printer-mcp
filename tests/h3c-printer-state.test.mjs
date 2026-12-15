import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePrinterState } from '../dist/safety/printer-state.js';

import { freshH3c as fresh } from './support/h3c.mjs';

const job = {
  model: 'h3c', useAMS: true, amsMapping: [36], materials: ['PLA'], usedFilamentPositions: [0],
  nozzleDiameters: [0.4], nozzleFlows: ['standard'], filamentNozzleIndices: [0], filamentNozzleGroups: [0],
};
const pair = {
  ...job, amsMapping: [36, 28], materials: ['PLA', 'PLA'], usedFilamentPositions: [0, 1],
  filamentNozzleIndices: [0, 0], filamentNozzleGroups: [1, 0],
};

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
