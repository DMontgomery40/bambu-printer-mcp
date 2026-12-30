import test from 'node:test';
import assert from 'node:assert/strict';
import { BambuImplementation } from '../dist/printers/bambu.js';

function setup(current = 5, available = [4, 5]) {
  const client = new BambuImplementation();
  const sent = [];
  client.getSafetyStatus = async () => ({
    model: 'H3C', observation: { source: 'mqtt', requestedAt: 1, receivedAt: 2 },
    raw: { ipcam: { current_liveview: current, support_liveview_cams: available } }
  });
  client.getPrinter = async () => ({ publish: async message => {
    sent.push(message);
    current = message.camera.camera_id;
  }});
  const select = camera => client.cameraSelect('localhost', '32XTEST', 'dummy', camera);
  return { client, sent, select };
}

test('select a live camera, confirm it and avoid duplicate writes', async () => {
  const { client, sent, select } = setup();
  let closed = 0;
  client.cameraStreamStop = () => { closed++; };
  assert.deepEqual(await select('main'), { active: 'main', changed: true });
  assert.deepEqual(await select('main'), { active: 'main', changed: false });
  assert.deepEqual(await select('birdseye'), { active: 'birdseye', changed: true });
  assert.equal(closed, 2);
  assert.deepEqual(sent.map(m => m.camera.camera_id), [4, 5]);
  assert.ok(sent.every(m => m.camera.command === 'change_liveview_cam_idx'));
});

test('refuse invalid, unavailable, stale and status-only camera selections', async () => {
  const { client, sent, select } = setup(4, [4]);
  await assert.rejects(select('birdseye'));
  await assert.rejects(select('other'));
  const read = setup().client.getSafetyStatus;
  for (const override of [{stale:true}, {model:'P3C'}, {raw:{}}, {observation:undefined}]) {
    client.getSafetyStatus = async () => ({...await read(), ...override});
    await assert.rejects(select('main'));
  }
  assert.equal(sent.length, 0);
});
test('a publish alone cannot confirm a switch', async () => {
  const {client, select} = setup();
  let calls = 0;
  client.getPrinter = async () => ({publish: async () => { calls++; }});
  await assert.rejects(select('main'), /unconfirmed/);
  assert.equal(calls, 1);
});

test('full and compact H3C status expose known lenses only', async () => {
  for (const compact of [false, true]) {
    const client = new BambuImplementation();
    const data = { gcode_state: 'IDLE', ipcam: { current_liveview: 5, support_liveview_cams: [5, 99, 4] } };
    client.printerStore.waitForInitialReport = async () => data;
    client.getPrinter = async () => ({ data, publish: async () => {} });
    const status = await client.getStatus('127.0.0.1', '32XTEST', 'dummy', { compact });
    assert.deepEqual(status.camera, { active: 'birdseye', available: ['main', 'birdseye'] });
  }
});
