import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BambuImplementation } from '../dist/printers/bambu.js';
import { CANCELLED_JOB_MODELS, TASK_CANCELLED, validatePrinterState } from '../dist/safety/printer-state.js';

const serial = '20PCANCELTEST';
const canceled = (overrides = {}) => ({
  model: 'x2d', gcode_state: 'FAILED', print_error: 0, fail_reason: '50348044', hms: [],
  gcode_file: 'cache/previous.3mf', subtask_name: 'previous', task_id: '1', subtask_id: '0', job_id: '0',
  nozzle_diameter: ['0.4', '0.4'], vir_slot: [{ id: 255, tray_type: 'PETG' }, { id: 254, tray_type: 'PLA' }],
  ...overrides,
});
const fresh = raw => ({
  connected: true, model: raw.model, serial, status: raw.gcode_state, raw: structuredClone(raw),
  observation: { source: 'mqtt', requestedAt: Date.now() - 1, receivedAt: Date.now(), identitySource: 'report' },
});
const requirements = { model: 'x2d', nozzleDiameters: [0.4, 0.4], materials: ['PETG'], useAMS: false, amsMapping: [255], filamentNozzleIndices: [0] };
const inspection = { ...requirements, maxNozzleTemperature: 250, maxBedTemperature: 70, maxChamberTemperature: 0, sha256: 'a'.repeat(64) };

test('only the exact clean X2D cancellation qualifies as terminal', () => {
  assert.doesNotThrow(() => validatePrinterState(fresh(canceled()), requirements));
  for (const overrides of [
    { fail_reason: undefined }, { fail_reason: null }, { fail_reason: '' }, { fail_reason: 0 },
    { fail_reason: 0x0300400d }, { print_error: 123 }, { print_error: TASK_CANCELLED }, { print_error: null },
    { subtask_name: '', gcode_file: '' }, { gcode_state: 'PAUSE' }, { gcode_state: 'RUNNING' },
    { hms: [{ attr: 1, code: 0x20001 }] }, { hms: undefined },
    { model: 'h2d' }, { nozzle_diameter: ['0.6', '0.4'] }, { vir_slot: [{ id: 255, tray_type: 'PLA' }] },
  ]) assert.throws(() => validatePrinterState(fresh(canceled(overrides)), requirements), JSON.stringify(overrides));
  assert.throws(() => validatePrinterState(fresh(canceled({ gcode_state: 'RUNNING' })), requirements),
    error => /not safely idle/.test(error.message) && error.code === 'printer-not-ready', 'a busy printer refuses with a stable code');
  const stale = fresh(canceled());
  stale.observation.requestedAt -= 60_000;
  assert.throws(() => validatePrinterState(stale, requirements), /fresh|stale/);
});

// H2C (serial prefix 31B) after a Stop sent through this server: gcode_state FAILED,
// print_error 0, fail_reason "50348044" (0300400C), the stopped job's name and file.
test('the exact clean H2C cancellation qualifies as terminal', () => {
  const h2c = overrides => ({ ...fresh(canceled({ model: 'h2c', ...overrides })), serial: '31BCANCELTEST' });
  const required = { ...requirements, model: 'h2c' };
  assert.doesNotThrow(() => validatePrinterState(h2c(), required));
  for (const overrides of [
    { fail_reason: undefined }, { fail_reason: 0 }, { fail_reason: 0x0300400d }, { print_error: 123 }, { print_error: TASK_CANCELLED },
    { subtask_name: '', gcode_file: '' }, { gcode_state: 'RUNNING' }, { hms: [{ attr: 1, code: 0x20001 }] },
  ]) assert.throws(() => validatePrinterState(h2c(overrides), required), JSON.stringify(overrides));
});

// H2D (serial prefix 094, firmware 01.03.00.00, #200) after a user-stopped job:
// gcode_state FAILED, print_error 0, fail_reason 50348044 (0x0300400C), the stopped
// job's subtask_name, and optionally a hidden H2D notice such as 0C00-0100-0002-001B.
test('the exact clean H2D cancellation qualifies as terminal', () => {
  assert.deepEqual([...CANCELLED_JOB_MODELS].sort(), ['h2c', 'h2d', 'h3c', 'p2s', 'x1c', 'x2d']);
  const h2d = overrides => ({
    ...fresh(canceled({ model: 'h2d', serial: '094CANCELTEST', ...overrides })),
    serial: '094CANCELTEST',
    observedSerial: '094CANCELTEST',
  });
  const required = { ...requirements, model: 'h2d' };
  assert.doesNotThrow(() => validatePrinterState(h2d(), required));
  assert.doesNotThrow(() => validatePrinterState(
    h2d({ gcode_file: '', fail_reason: 50348044, hms: [{ attr: 0x0c000100, code: 0x0002001b }] }),
    required,
  ), 'H2D stopped job with numeric fail_reason 50348044 and hidden notice 0C00-0100-0002-001B passes');
  for (const overrides of [
    { fail_reason: undefined }, { fail_reason: 0 }, { fail_reason: 0x0300400d }, { print_error: 123 }, { print_error: TASK_CANCELLED },
    { subtask_name: '', gcode_file: '' }, { gcode_state: 'PAUSE' }, { gcode_state: 'RUNNING' },
    { hms: [{ attr: 1, code: 0x20001 }] }, { hms: undefined },
    { nozzle_diameter: ['0.6', '0.4'] }, { vir_slot: [{ id: 255, tray_type: 'PLA' }] },
  ]) assert.throws(() => validatePrinterState(h2d(overrides), required), JSON.stringify(overrides));
  const stale = h2d();
  stale.observation.requestedAt -= 60_000;
  assert.throws(() => validatePrinterState(stale, required), /fresh|stale/);
});

// P2S (serial prefix 22E, #210) after a user-stopped job: gcode_state FAILED,
// print_error 50348044 (0x0300400C), fail_reason "50348044" (0x0300400C), the
// stopped job's subtask_name, and optionally hidden P2S notices.
test('the exact clean P2S cancellation qualifies as terminal', async () => {
  const p2sSerial = '22ECANCELTEST';
  const p2s = (overrides = {}) => ({
    connected: true, model: 'p2s', serial: p2sSerial, observedSerial: p2sSerial, status: overrides.gcode_state ?? 'FAILED',
    raw: structuredClone({
      model: 'p2s', serial: p2sSerial, gcode_state: 'FAILED',
      print_error: TASK_CANCELLED, fail_reason: '50348044', hms: [],
      gcode_file: '', subtask_name: 'previous-p2s-job', task_id: '7', subtask_id: '0', job_id: '0',
      nozzle_diameter: '0.4', vt_tray: { tray_type: 'PLA' },
      ...overrides,
    }),
    observation: { source: 'mqtt', requestedAt: Date.now() - 1, receivedAt: Date.now(), identitySource: 'report' },
  });
  const required = { model: 'p2s', nozzleDiameters: [0.4], materials: ['PLA'], useAMS: false };
  assert.doesNotThrow(() => validatePrinterState(p2s(), required));
  assert.doesNotThrow(() => validatePrinterState(
    p2s({ print_error: 0, fail_reason: 50348044, hms: [{ attr: 0x05000100, code: 0x00020003 }] }),
    required,
  ), 'P2S stopped job with print_error 0 and hidden 22E notice passes');
  assert.doesNotThrow(() => validatePrinterState(
    p2s({ hms: [{ attr: 0x05000100, code: 0x00020003 }, { attr: 0x05000100, code: 0x00020008 }] }),
    required,
  ), 'P2S stopped job with print_error 0x0300400C and two hidden 22E notices passes');
  for (const overrides of [
    { fail_reason: undefined }, { fail_reason: null }, { fail_reason: '' }, { fail_reason: 0 }, { fail_reason: 0x0300400d },
    { print_error: undefined }, { print_error: null }, { print_error: 123 }, { print_error: 0x03008013 },
    { subtask_name: '', gcode_file: '' }, { gcode_state: 'PAUSE' }, { gcode_state: 'RUNNING' },
    { hms: [{ attr: 1, code: 0x20001 }] }, { hms: [{ attr: 0x05000100, code: 0x0001000a }] }, { hms: undefined },
    { nozzle_diameter: '0.6' }, { vt_tray: { tray_type: 'PETG' } },
  ]) assert.throws(() => validatePrinterState(p2s(overrides), required), JSON.stringify(overrides));
  const stale = p2s();
  stale.observation.requestedAt -= 60_000;
  assert.throws(() => validatePrinterState(stale, required), /fresh|stale/);

  const implementation = new BambuImplementation(async () => true);
  const preflight = await implementation.confirmPrintPreflight(p2sSerial, p2s(), {
    ...required, maxNozzleTemperature: 220, maxBedTemperature: 60, maxChamberTemperature: 0, sha256: 'b'.repeat(64),
  });
  assert.doesNotThrow(() => implementation.assertPrintPreflight(p2s(), preflight));
  assert.throws(() => implementation.assertPrintPreflight(p2s({ subtask_name: 'other-job' }), preflight), /job changed during preflight/i);
});

// X1C (serial prefix 00M, firmware 01.12.01.00) after a user-canceled job and a
// clean_print_error: gcode_state FAILED, print_error 0, fail_reason "50348044"
// (0x0300400C), hms [], gcode_file "/data/Metadata/plate_1.gcode", the canceled
// job's subtask_name, print_type "".
test('the exact clean X1C cancellation qualifies as terminal', async () => {
  const x1cSerial = '00MCANCELTEST00';
  const x1c = (overrides = {}) => ({
    connected: true, model: 'x1c', serial: x1cSerial, observedSerial: x1cSerial, status: overrides.gcode_state ?? 'FAILED',
    raw: structuredClone({
      model: 'x1c', serial: x1cSerial, gcode_state: 'FAILED',
      print_error: 0, fail_reason: '50348044', hms: [], print_type: '',
      gcode_file: '/data/Metadata/plate_1.gcode', subtask_name: 'checked-previous-x1c-job',
      task_id: '9', subtask_id: '0', job_id: '0',
      nozzle_diameter: '0.4', vt_tray: { tray_type: 'PLA' },
      ...overrides,
    }),
    observation: { source: 'mqtt', requestedAt: Date.now() - 1, receivedAt: Date.now(), identitySource: 'report' },
  });
  const required = { model: 'x1c', nozzleDiameters: [0.4], materials: ['PLA'], useAMS: false };
  assert.doesNotThrow(() => validatePrinterState(x1c(), required));
  assert.doesNotThrow(() => validatePrinterState(x1c({ fail_reason: 50348044 }), required), 'numeric fail_reason');
  for (const overrides of [
    { fail_reason: undefined }, { fail_reason: null }, { fail_reason: '' }, { fail_reason: 0 }, { fail_reason: 0x0300400d },
    { print_error: undefined }, { print_error: null }, { print_error: 123 }, { print_error: TASK_CANCELLED },
    { subtask_name: '', gcode_file: '' }, { gcode_state: 'PAUSE' }, { gcode_state: 'RUNNING' },
    { hms: [{ attr: 1, code: 0x20001 }] }, { hms: [{ attr: 0x05000100, code: 0x00020003 }] }, { hms: undefined },
    { nozzle_diameter: '0.6' }, { vt_tray: { tray_type: 'PETG' } },
  ]) assert.throws(() => validatePrinterState(x1c(overrides), required), JSON.stringify(overrides));
  const stale = x1c();
  stale.observation.requestedAt -= 60_000;
  assert.throws(() => validatePrinterState(stale, required), /fresh|stale/);

  const implementation = new BambuImplementation(async () => true);
  const preflight = await implementation.confirmPrintPreflight(x1cSerial, x1c(), {
    ...required, maxNozzleTemperature: 220, maxBedTemperature: 60, maxChamberTemperature: 0, sha256: 'c'.repeat(64),
  });
  assert.doesNotThrow(() => implementation.assertPrintPreflight(x1c(), preflight));
  assert.throws(() => implementation.assertPrintPreflight(x1c({ subtask_name: 'other-job' }), preflight), /job changed during preflight/i);
});

test('the same canceled report from models without hardware evidence stays blocked', () => {
  for (const [model, prefix, nozzles] of [['h2dpro', '239', ['0.4', '0.4']], ['h2s', '093', ['0.4']], ['p1s', '01P', ['0.4']]]) {
    for (const print_error of [0, TASK_CANCELLED]) {
      const status = { ...fresh(canceled({ model, print_error, nozzle_diameter: nozzles })), serial: `${prefix}CANCELTEST` };
      const required = { ...requirements, model, nozzleDiameters: nozzles.map(Number) };
      assert.throws(() => validatePrinterState(status, required), /Printer state FAILED is not safely idle/, `${model} (${print_error})`);
    }
  }
});

test('a canceled job adds no plate prompt', async t => {
  const messages = [];
  const implementation = new BambuImplementation(async message => { messages.push(message); return false; });
  await implementation.confirmPrintPreflight(serial, fresh(canceled()), inspection);
  assert.equal(messages.length, 0);
});

test('bed clearance stays bound to the canceled task across confirmation and dispatch', async () => {
  const implementation = new BambuImplementation(async () => true);
  const preflight = await implementation.confirmPrintPreflight(serial, fresh(canceled()), inspection);
  assert.doesNotThrow(() => implementation.assertPrintPreflight(fresh(canceled()), preflight));
  for (const overrides of [{ task_id: '2' }, { subtask_name: 'other' }, { job_id: '2' }, { subtask_id: '2' }, { gcode_file: 'cache/other.3mf' }]) {
    assert.throws(() => implementation.assertPrintPreflight(fresh(canceled(overrides)), preflight), /job changed during preflight/i);
  }
  const idle = await implementation.confirmPrintPreflight(serial, fresh(canceled({ gcode_state: 'IDLE' })), inspection);
  assert.throws(() => implementation.assertPrintPreflight(fresh(canceled()), idle), /job changed during preflight/i);
});

for (const native of [false, true]) test(`error-clear confirmation rejects a job switch while the prompt is open (${native ? 'native' : 'MQTT'})`, async () => {
  const report = canceled();
  const sent = [];
  const implementation = new BambuImplementation(async message => {
    assert.match(message, /Current job: previous/);
    report.task_id = '2';
    report.subtask_name = 'other-job';
    return true;
  });
  implementation.getSafetyStatus = async () => fresh(report);
  implementation.getPrinter = async () => ({ publish: async message => sent.push(message) });
  await assert.rejects(implementation.clearHmsErrors('127.0.0.1', serial, 'DUMMY', native ? async (active, beforeDispatch) => {
    await beforeDispatch(); active(); sent.push('native');
  } : undefined), /job changed/);
  assert.deepEqual(sent, []);
});

test('error-clear guard rejects a changed job at the native helper dispatch boundary', async () => {
  const report = canceled();
  let sent = false;
  const implementation = new BambuImplementation(async () => true);
  implementation.getSafetyStatus = async () => fresh(report);
  await assert.rejects(implementation.clearHmsErrors('127.0.0.1', serial, 'DUMMY', async (active, beforeDispatch) => {
    report.task_id = '2';
    await beforeDispatch(); active(); sent = true;
  }), /job changed/);
  assert.equal(sent, false);
});

for (const model of ['p1s', 'x2d']) for (const change of ['job', 'errors', 'unchanged']) {
  test(`MQTT error clearing rechecks ${change} after connection acquisition (${model})`, async () => {
    const report = {
      gcode_state: 'PAUSE', gcode_file: 'cache/previous.3mf', subtask_name: 'previous',
      task_id: '1', subtask_id: '0', job_id: '0', print_error: 123, hms: [],
    };
    const sent = [];
    const connecting = Promise.withResolvers();
    const connected = Promise.withResolvers();
    const implementation = new BambuImplementation(async () => true);
    implementation.getSafetyStatus = async () => ({ model, raw: structuredClone(report) });
    implementation.getPrinter = async () => {
      connecting.resolve();
      await connected.promise;
      return { publish: async message => sent.push(message) };
    };
    const clearing = implementation.clearHmsErrors('127.0.0.1', serial, 'DUMMY');
    await connecting.promise;
    if (change === 'job') {
      report.task_id = '2';
      report.subtask_name = 'other-job';
    } else if (change === 'errors') report.print_error = 456;
    connected.resolve();
    if (change === 'unchanged') {
      const result = await clearing;
      assert.equal(result.status, 'still_present', 'the simulated printer kept the code after dispatch');
      assert.deepEqual(result.remaining_codes, ['print_error:123']);
      assert.deepEqual(sent, [{ print: { command: 'clean_print_error', sequence_id: '0' } }]);
    } else {
      await assert.rejects(clearing, change === 'job' ? /job changed/ : /errors changed/);
      assert.deepEqual(sent, []);
    }
  });
}
