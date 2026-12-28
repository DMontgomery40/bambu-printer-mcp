import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePrinterState } from '../dist/safety/printer-state.js';
import { BambuImplementation } from '../dist/printers/bambu.js';

import { externalSpools, fitTpu285, freshH3c as fresh, nineDocks, stockRack, TPU75A, unreadPetg } from './support/h3c.mjs';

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

test('an engaged H3C feed still needs a completed RFID read on that dock', () => {
  for (const mask of [{tray_reading_bits:'1000000000'}, {tray_reading_bits:'0', tray_read_done_bits:'0'}]) {
    const status = fresh();
    status.raw.ams.ams[0].tray.find(t=>String(t.id)==='8').tag_uid = '0102030405060708';
    Object.assign(status.raw.ams,mask);
    assert.throws(() => validatePrinterState(status, job), /reading|engaged/);
  }
});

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
    {stat: 2}, {stat: 3}, {stat: 4}, {stat: 5}, {stat: 6}, {stat: 7}, {stat: 9}, {stat: 32}, {stat: 33}, {stat: 64}, {stat: 128}, {stat: 129},
    {stat: 160}, {stat: 161}, {stat: 512}, {stat: 513}, {stat: undefined}, {stat: '1'}, {sn: 'N/A'},
    {stat: 1, type: 'N/A'}, {stat: 1, diameter: undefined}, {stat: 1, base_type: 1},
    {base_type: 1}, {type: 'HT01'}, {fila_id: undefined}, {fila_id: 123},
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
  // The same report while the printer still shows "The task was canceled."
  assert.equal(validatePrinterState({...status, raw: {...status.raw, print_error: 50348044}}, job).model, 'h3c');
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
    {fail_reason: undefined}, {fail_reason: 0}, {fail_reason: 50348045}, {print_error: 50348045},
    {print_error: 50348044, fail_reason: 0}, {print_error: 50348044, hms: [{}]}, {print_error: 50348044, subtask_name: '', gcode_file: ''},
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
    assert.throws(() => validatePrinterState(fresh(), {...job, ...change}), /H3C|material|unloaded|external spool/i, JSON.stringify(change));
  }
  for (const change of [{amsMapping: [36, 36]}, {filamentNozzleGroups: [1, 1]}]) {
    assert.throws(() => validatePrinterState(fresh(), {...pair, ...change}), /distinct AMS-3H tray/i);
  }
});

test('H3C starts from a hotend whose information is marked unreliable, and names the dock of an abnormal or unknown one', () => {
  const status = unreadPetg();
  const hotend = status.raw.device.nozzle.info[1];
  const mount = {...job, amsMapping:[32], materials:['PETG']};
  const unread = validatePrinterState(status, mount);
  hotend.stat = 0;
  assert.deepEqual(unread, validatePrinterState(status, mount));
  for (hotend.stat of [2, 3, 4, 5, 6, 7])
    assert.throws(() => validatePrinterState(status, mount), {code:'printer-not-ready', message:/dock 5.*Bambu Studio/i}, String(hotend.stat));
});

test('H3C stat bit 0 changes nothing for an engaged or an empty tool, with or without a serial', async () => {
  // A person is asked nothing: this printer has no way to answer, so any prompt would throw.
  const printer = new BambuImplementation();
  const picked = {...job, amsMapping: [28]}, all = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const every = {...pair, amsMapping: all.map(dock => 28 + dock), materials: all.map(() => 'PLA'), usedFilamentPositions: all,
    filamentNozzleIndices: all.map(() => 0), filamentNozzleGroups: all, rackAutoFeedPositions: all};
  for (const [reliable, unreliable] of [[160, 161], [0, 1]]) {
    const expected = validatePrinterState(nineDocks(all, reliable), every);
    assert.equal(expected.reportedNozzles.length, 9);
    for (const sn of ['TEST', undefined, '', 'N/A']) {
      const status = nineDocks(all, unreliable);
      for (const tool of status.raw.device.nozzle.info) tool.sn = sn;
      assert.deepEqual(validatePrinterState(status, every), expected, `${unreliable} ${sn}`);
      printer.assertPrintPreflight(status, await printer.confirmPrintPreflight(status.serial, status, {...every, maxNozzleTemperature: 220}));
      // Picked up, the tool moves to id 0 and keeps its dock address.
      status.raw.device.nozzle.info[0].id = 0;
      status.raw.device.nozzle.exist = 0x1fe0001;
      assert.equal(validatePrinterState(status, picked).reportedNozzles[0].index, 16);
    }
  }
  const paused = nineDocks(all, 161);
  paused.raw.gcode_state = 'PAUSE';
  assert.equal(validatePrinterState(paused, {...picked, requireIdle: false}).reportedNozzles[0].index, 16);
});

test('H3C prints from every dock of a stock rack but the TPU285 one, for its own reason', () => {
  const spools = [['PLA', 'GFA00'], ['PLA', 'GFA01'], ['PLA', 'GFA00'], ['PLA', 'GFA01'], ['PETG', 'GFG01'], ['TPU-AMS', 'GFU02'], ['PETG', 'GFG01'], ['PLA', 'GFA00'], ['PLA', 'GFA16']];
  const rack = change => {
    const status = stockRack(undefined, change);
    for (const [dock, [tray_type, tray_info_idx]] of spools.entries()) {
      Object.assign(status.raw.ams.ams[0].tray[dock], {tray_type, tray_info_idx});
      const tool = status.raw.device.nozzle.info[dock];
      if (tool.fila_id) tool.fila_id = tray_info_idx;
    }
    return status;
  };
  const on = dock => ({...job, amsMapping: [27 + dock], materials: [spools[dock - 1][0]]});
  for (const dock of [1, 2, 3, 4, 5, 6, 7, 9])
    assert.deepEqual(validatePrinterState(rack(), on(dock)).reportedNozzles.map(({index, flow}) => [index, flow]), [[15 + dock, 'standard']]);
  // Read or unread, engaged, even faulty: re-reading it can't help, so the message never asks for that. A TPU285 job can't use this feed either.
  for (const change of [{}, {stat: 0}, {stat: 160}, {stat: 161}, {stat: 3}, {base_type: 0}, {type: 'HT00'}, {snow: 0xf8ff}, {snow: 0x2007, stat: 160, fila_id: 'GFA00'}])
    for (const nozzleFlows of [['standard'], ['tpu285']])
      assert.throws(() => validatePrinterState(rack(change), {...on(8), nozzleFlows}), /H3C nozzle at AMS-3H dock 8 is a TPU285 hotend, which only prints 2\.85 mm TPU from an external spool\./, JSON.stringify(change));
  // Another hotend can take its place.
  assert.equal(validatePrinterState(rack({type: 'HS01', base_type: 0, snow: 0xf8ff}), on(8)).reportedNozzles[0].index, 23);
});

test('H3C rejects missing, conflicting or unreliable hardware even if legacy scalar metadata matches', () => {
  for (const change of [
    {id: 23}, {addr_id: 0}, {sn: ''}, {sn: 'N/A'}, {stat: 162}, {stat: 163}, {stat: 164}, {stat: 165}, {stat: 166}, {stat: 167}, {stat: 32}, {stat: 33},
    {stat: 96}, {stat: 97}, {stat: 672}, {stat: 673}, {stat: 161, fila_id: 'GFB00'}, {stat: 161, type: 'N/A'}, {stat: 161, diameter: 0.6}, {snow: 8192}, {fila_id: ''}, {fila_id: 'GFB00'}, {type: 'HT01'},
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

test('H3C dispatch strictly requires ams_status === 0 for empty docks even when gcode_state is RUNNING', async () => {
  const { h3cFeed, checkedH3cDock } = await import('../dist/safety/h3c.js');
  const status = readyToLoad();
  // Unreliable bit 0 set on empty auto-feed dock 8 (slot 36) while AMS is busy during a print.
  status.raw.device.nozzle.info[0].stat = 1;
  status.raw.ams_status = 768;

  // When IDLE with non-zero ams_status, preview still blocks the empty dock.
  status.raw.gcode_state = 'IDLE';
  assert.equal(h3cFeed(status.raw, 36, checkedH3cDock(status.raw, 36)), undefined);

  // When RUNNING with non-zero ams_status, preview allows the idle empty dock...
  status.raw.gcode_state = 'RUNNING';
  assert.equal(h3cFeed(status.raw, 36, checkedH3cDock(status.raw, 36)), 'empty');
  // ...while dispatch (validatePrinterState / h3cFeeds) still refuses it.
  assert.throws(() => validatePrinterState(status, { ...job, rackAutoFeedPositions: [0], requireIdle: false }), /engaged|ready to load/i);
});

test('unloaded H3C dock retaining a previous filament ID in nozzle.fila_id stays ready to auto-feed', async () => {
  const { h3cFeed, checkedH3cDock } = await import('../dist/safety/h3c.js');
  const status = readyToLoad();
  // Real H3C firmware keeps the previously printed filament ID (e.g. GFA16 PLA Wood) in nozzle.fila_id
  // after unloading (stat: 0, snow: 0xf7ff) and swapping in a different spool (e.g. GFL96 PLA Silk).
  status.raw.device.nozzle.info[0].fila_id = 'GFA16';
  status.raw.device.nozzle.info[0].color_m = '3F231CFF';
  status.raw.ams.ams[0].tray[2].tray_info_idx = 'GFL96';
  status.raw.ams.ams[0].tray[2].tray_type = 'PLA';
  assert.equal(h3cFeed(status.raw, 36, checkedH3cDock(status.raw, 36)), 'empty');
  validatePrinterState(status, job);

  // Engaged docks still strictly reject a nozzle.fila_id mismatch against the tray.
  status.raw.device.nozzle.info[0].stat = 160;
  status.raw.device.nozzle.info[0].snow = (32 << 8) | 8;
  assert.equal(h3cFeed(status.raw, 36, checkedH3cDock(status.raw, 36)), undefined);
  assert.throws(() => validatePrinterState(status, job), /different filaments|engaged/i);
});

// One 2.85 mm TPU filament, sliced for a 0.4 mm TPU285 hotend. The file loads it, as Studio's own slices do.
const soft = {
  model: 'h3c', useAMS: true, amsMapping: [248], materials: ['TPU'], filamentTypes: ['TPU'], usedFilamentPositions: [0],
  nozzleDiameters: [0.4], nozzleFlows: ['tpu285'], nozzleTypes: ['hardened_steel'], filamentNozzles: [{diameter: 0.4, flow: 'tpu285'}],
  filamentNozzleIndices: [0], filamentNozzleGroups: [0], rackAutoFeedPositions: [0],
  projectFilaments: [{type: 'TPU', filamentId: 'GFU06', colour: '#84C4E3'}],
};
const map = (tray, change) => ({...soft, amsMapping: [tray], ...change});

test('a TPU285 hotend prints from the external spool of its own dock', () => {
  for (const dock of [0, 1, 4, 7, 8]) for (const loaded of [false, true]) {
    const checked = validatePrinterState(fitTpu285(fresh(), dock, {loaded}), map(255 - dock));
    assert.deepEqual(checked.reportedNozzles, [{index: 16 + dock, diameter: 0.4, type: 'hardenedsteel', flow: 'tpu285'}]);
    assert.deepEqual([checked.filaments[0].material, checked.filaments[0].trayIndex], ['TPU', 255 - dock]);
  }
  // Picked up by the extruder, it takes id 0 and keeps its dock.
  const picked = fitTpu285(fresh(), 7, {loaded: true, id: 0});
  picked.raw.device.nozzle.exist &= ~(1 << 23);
  assert.equal(validatePrinterState(picked, soft).filaments[0].trayIndex, 248);
});

test('an external spool needs nothing from the AMS-3H, and an AMS-3H spool on the same plate still does', () => {
  const both = {...soft, amsMapping: [28, 248], materials: ['PLA', 'TPU'], filamentTypes: ['PLA', 'TPU'], usedFilamentPositions: [0, 1], nozzleFlows: ['standard'],
    filamentNozzles: [{diameter: 0.4, flow: 'standard'}, {diameter: 0.4, flow: 'tpu285'}], filamentNozzleIndices: [0, 0], filamentNozzleGroups: [0, 1], rackAutoFeedPositions: [0, 1],
    projectFilaments: [{type: 'PLA', filamentId: 'GFA00', colour: '#FFFFFF'}, soft.projectFilaments[0]]};
  assert.deepEqual(validatePrinterState(fitTpu285(fresh(), 7), both).filaments.map(f => f.trayIndex), [28, 248]);
  for (const change of [raw => { delete raw.ams; }, raw => { raw.ams.ams[0].zone_info[1].dry_time = 60; }]) {
    const status = fitTpu285(fresh(), 7);
    change(status.raw);
    assert.equal(validatePrinterState(status, soft).filaments[0].trayIndex, 248);
    assert.throws(() => validatePrinterState(status, both), /AMS/);
  }
  assert.throws(() => validatePrinterState(fitTpu285(fresh(), 7), {...both, amsMapping: [248, 248]}), /one distinct AMS-3H tray or external spool/);
});

test('an external spool is taken as 2.85 mm only from its filament, never ruled out by the placeholder diameter', () => {
  const accepts = (spool, change) => validatePrinterState(fitTpu285(fresh(), 7, {spool}), map(248, change));
  accepts({...TPU75A, tray_diameter: '1.75'});
  accepts({...TPU75A, tray_info_idx: 'GFU97'});
  // A person's own preset is known from the file, whose profile was checked, or from a diameter the printer reports.
  accepts({...TPU75A, tray_info_idx: 'P1234567'}, {projectFilaments: [{type: 'TPU', filamentId: 'P1234567', colour: ''}]});
  accepts({...TPU75A, tray_info_idx: 'P1234567', tray_diameter: '2.85'});
  for (const diameter of ['Infinity', '2.85e12', '0x42', ['2.85'], 'NaN', -2.85])
    assert.throws(() => accepts({...TPU75A, tray_info_idx: 'P1234567', tray_diameter: diameter}), /isn't known to be 2\.85 mm/);
  assert.throws(() => accepts({...TPU75A, tray_info_idx: 'P1234567'}), /isn't known to be 2\.85 mm/);
});

for (const [name, setup, change, reason] of [
  ['no filament is set', {spool: {}}, {}, /No filament is set for the external spool 8-Ext/],
  ['the spool is 1.75 mm TPU', {spool: {...TPU75A, tray_info_idx: 'GFU01'}}, {}, /GFU01.*isn't known to be 2\.85 mm/],
  ['the spool is another material', {spool: {...TPU75A, tray_type: 'PLA'}}, {}, /material PLA in slot 248 contradicts/],
  ['the external spool belongs to a dock with an unset standard hotend', {}, {amsMapping: [255]}, /No filament is set for the external spool 1-Ext/],
  ['a 2.85 mm external spool sits on a standard 1.75 mm hotend', {type: 'HS01'}, {}, /8-Ext is set to 2\.85 mm TPU \(GFU06\), which prints only from a TPU285 hotend/],
  ['the external spool belongs to an empty dock', {}, {amsMapping: [250]}, /dock 6 is missing/],
  ['the plate was sliced for another flow', {}, {filamentNozzles: [{diameter: 0.4, flow: 'standard'}]}, /flow variant/],
  ['the plate was sliced for another size', {}, {filamentNozzles: [{diameter: 0.6, flow: 'tpu285'}]}, /diameter does not match/],
  ['the hotend is another material type', {type: 'HT00'}, {}, /type is unknown or does not match/],
  ['the hotend is abnormal', {stat: 3}, {}, /dock 8 is unverified/],
  ['the hotend is empty and the file does not load it', {}, {rackAutoFeedPositions: []}, /must hold the external spool 8-Ext/],
  ['the hotend is empty on resume', {}, {requireIdle: false}, /must hold the external spool 8-Ext/],
  ['the filament is only partly in', {stat: 32}, {}, /must hold the external spool 8-Ext/],
  ['the engagement is suspect', {stat: 96}, {}, /must hold the external spool 8-Ext/],
  ['the hotend holds an AMS-3H spool', {stat: 160, snow: 0x2007}, {}, /must hold the external spool 8-Ext/],
  ['the hotend holds a different filament', {loaded: true, fila_id: 'GFU97'}, {}, /must hold the external spool 8-Ext/],
]) test('an external spool is refused when ' + name, () => {
  validatePrinterState(fitTpu285(fresh(), 7), soft);
  assert.throws(() => validatePrinterState(fitTpu285(fresh(), 7, setup), {...soft, ...change}), reason);
});

test('the 1.75 mm AMS-3H spool beside a TPU285 hotend is still refused, whatever it is called', () => {
  const status = fitTpu285(nineDocks(), 7);
  assert.equal(validatePrinterState(status, soft).filaments[0].trayIndex, 248);
  for (const spool of [{}, {...TPU75A, tray_diameter: '2.85'}]) {
    Object.assign(status.raw.ams.ams[0].tray[7], spool);
    assert.throws(() => validatePrinterState(status, map(35)), /dock 8 is a TPU285 hotend, which only prints 2\.85 mm TPU from an external spool/);
  }
});

test('an external spool must have exactly one entry in the report', () => {
  for (const slots of [undefined, [], externalSpools().filter(slot => slot.id !== '248'), [...externalSpools({248: TPU75A}), {id: 248, ...TPU75A}]]) {
    const status = fitTpu285(fresh(), 7);
    status.raw.vir_slot = slots;
    assert.throws(() => validatePrinterState(status, soft), /no single entry for the external spool 8-Ext/);
  }
});

test('a standard 1.75 mm H3C hotend prints 1.75 mm TPU from its dock external spool (e.g. 7-Ext / slot 249)', () => {
  const TPU90A = {tray_info_idx: 'GFU03', tray_type: 'TPU', tray_color: '56B7E6FF', tray_diameter: '1.75', nozzle_temp_min: '200', nozzle_temp_max: '240'};
  const tpu175 = {
    model: 'h3c', useAMS: true, amsMapping: [249], materials: ['TPU'], filamentTypes: ['TPU'], usedFilamentPositions: [0],
    nozzleDiameters: [0.4], nozzleFlows: ['standard'], nozzleTypes: ['hardened_steel'], filamentNozzles: [{diameter: 0.4, flow: 'standard'}],
    filamentNozzleIndices: [0], filamentNozzleGroups: [0], rackAutoFeedPositions: [0],
    projectFilaments: [{type: 'TPU', filamentId: 'GFU03', colour: '#56B7E6'}],
  };
  for (const loaded of [false, true]) {
    const status = nineDocks();
    status.raw.ams.tray_exist_bits = '13f0000000';
    status.raw.ams.ams[0].tray[6] = {id: '6', print_status: 0, state: 256};
    status.raw.vir_slot = externalSpools({249: TPU90A});
    Object.assign(status.raw.device.nozzle.info[6], loaded
      ? {stat: 161, snow: (249 << 8) | 0, fila_id: 'GFU03', color_m: '474747FF'}
      : {stat: 1, snow: (249 << 8) | 0xff, fila_id: ''});
    const checked = validatePrinterState(status, tpu175);
    assert.deepEqual(checked.reportedNozzles, [{index: 22, diameter: 0.4, type: 'hardenedsteel', flow: 'standard'}]);
    assert.deepEqual([checked.filaments[0].material, checked.filaments[0].trayIndex], ['TPU', 249]);
  }
  // A 2.85 mm spool on a standard 1.75 mm dock is refused.
  const bad = nineDocks();
  bad.raw.vir_slot = externalSpools({249: TPU75A});
  Object.assign(bad.raw.device.nozzle.info[6], {stat: 161, snow: (249 << 8) | 0, fila_id: 'GFU06'});
  assert.throws(() => validatePrinterState(bad, tpu175), /7-Ext is set to 2\.85 mm TPU \(GFU06\), which prints only from a TPU285 hotend/);

  // Two distinct hotend groups cannot use both the AMS-3H tray and the external spool of the same physical dock.
  const dualFeedSameDock = nineDocks();
  dualFeedSameDock.raw.ams_status = 0;
  Object.assign(dualFeedSameDock.raw.ams, {tray_reading_bits: '0', tray_read_done_bits: dualFeedSameDock.raw.ams.tray_exist_bits});
  Object.assign(dualFeedSameDock.raw.ams.ams[0].tray[6], {print_status: 0, tray_info_idx: 'GFA00', tray_type: 'PLA', tray_diameter: '1.75'});
  dualFeedSameDock.raw.vir_slot = externalSpools({249: TPU90A});
  Object.assign(dualFeedSameDock.raw.device.nozzle.info[6], {base_type: 0, stat: 1, snow: (249 << 8) | 0xff, fila_id: ''});
  assert.throws(() => validatePrinterState(dualFeedSameDock, {
    ...tpu175,
    amsMapping: [34, 249],
    materials: ['PLA', 'TPU'],
    filamentTypes: ['PLA', 'TPU'],
    usedFilamentPositions: [0, 1],
    filamentNozzles: [{diameter: 0.4, flow: 'standard'}, {diameter: 0.4, flow: 'standard'}],
    filamentNozzleIndices: [0, 0],
    filamentNozzleGroups: [0, 1],
    rackAutoFeedPositions: [0, 1],
    projectFilaments: [{type: 'PLA', filamentId: 'GFA00', colour: '#FFFFFF'}, {type: 'TPU', filamentId: 'GFU03', colour: '#56B7E6'}],
  }), /one distinct AMS-3H tray or external spool on its own dock/);
});
