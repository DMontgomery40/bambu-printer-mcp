import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { BambuImplementation } from '../dist/printers/bambu.js';
import { mergeBambuReport } from '../dist/printers/report-merge.js';
import { StdioClientTransport } from './support/stdio.mjs';
import { trackedMkdtempSync } from './support/temp.mjs';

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

test('transient mid-switch read failures keep polling and report unconfirmed if they persist', async () => {
  const { client, select } = setup();
  let reads = 0;
  let published = 0;
  client.getPrinter = async () => ({ publish: async () => { published++; } });
  client.getSafetyStatus = async () => {
    reads++;
    if (reads === 1) {
      return {
        model: 'H3C', observation: { source: 'mqtt', requestedAt: 1, receivedAt: 2 },
        raw: { ipcam: { current_liveview: 5, support_liveview_cams: [4, 5] } },
      };
    }
    if (reads === 2) {
      return {
        model: 'H3C', observation: { source: 'mqtt', requestedAt: 1, receivedAt: 2 },
        raw: { ipcam: { current_liveview: -1, support_liveview_cams: [4, 5] } },
      };
    }
    return {
      model: 'H3C', observation: { source: 'mqtt', requestedAt: 1, receivedAt: 2 },
      raw: { ipcam: { current_liveview: 4, support_liveview_cams: [4, 5] } },
    };
  };
  assert.deepEqual(await select('main'), { active: 'main', changed: true });
  assert.equal(published, 1);
  assert.equal(reads, 3);

  let persistentReads = 0;
  let persistentPublished = 0;
  client.getPrinter = async () => ({ publish: async () => { persistentPublished++; } });
  client.getSafetyStatus = async () => {
    persistentReads++;
    if (persistentReads === 1) {
      return {
        model: 'H3C', observation: { source: 'mqtt', requestedAt: 1, receivedAt: 2 },
        raw: { ipcam: { current_liveview: 5, support_liveview_cams: [4, 5] } },
      };
    }
    throw new Error('Timed out waiting for a fresh MQTT safety report');
  };
  await assert.rejects(select('main'), /unconfirmed/);
  assert.equal(persistentPublished, 1);
});

test('partial ipcam deltas preserve live camera metadata and non-H3C status omits camera', async () => {
  const merged = mergeBambuReport(
    { gcode_state: 'IDLE', ipcam: { current_liveview: 5, support_liveview_cams: [4, 5] } },
    { ipcam: { resolution: '1080p' } },
  );
  assert.deepEqual(merged.ipcam, { current_liveview: 5, support_liveview_cams: [4, 5], resolution: '1080p' });

  const client = new BambuImplementation();
  const data = { gcode_state: 'IDLE', ipcam: { current_liveview: 5, support_liveview_cams: [4, 5] } };
  client.printerStore.waitForInitialReport = async () => data;
  client.getPrinter = async () => ({ data, publish: async () => {} });
  const p1s = await client.getStatus('127.0.0.1', '01PTEST', 'dummy', { compact: true });
  assert.equal(p1s.camera, undefined);

  const contradictory = { gcode_state: 'IDLE', ipcam: { current_liveview: 5, support_liveview_cams: [4] } };
  client.printerStore.waitForInitialReport = async () => contradictory;
  client.getPrinter = async () => ({ data: contradictory, publish: async () => {} });
  const h3cBad = await client.getStatus('127.0.0.1', '32XTEST', 'dummy', { compact: true });
  assert.equal(h3cBad.camera, undefined);
});

test('MCP camera_select returns structuredContent on success and refuses invalid or status-only calls without traffic', async t => {
  const dir = trackedMkdtempSync(path.join(os.tmpdir(), 'camera-select-mcp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
  const bambuHref = new URL('../dist/printers/bambu.js', import.meta.url).href;
  const preload = path.join(dir, 'fixture.mjs');
  fs.writeFileSync(preload, `import { BambuImplementation } from ${JSON.stringify(bambuHref)};
const original = BambuImplementation.prototype.cameraSelect;
BambuImplementation.prototype.cameraSelect = async function(host, serial, token, camera) {
  if (host === 'select-fixture') return { active: String(camera), changed: true };
  return original.call(this, host, serial, token, camera);
};`);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', preload, entry],
    cwd: dir,
    env: {
      ...process.env,
      MCP_TRANSPORT: 'stdio',
      PRINTER_HOST: '127.0.0.1',
      BAMBU_SERIAL: '32XTEST',
      BAMBU_TOKEN: 'dummy',
      BAMBU_MODEL: 'h3c',
    },
    stderr: 'pipe',
  });
  transport.stderr?.on('data', () => {});
  const client = new Client({ name: 'camera-select-mcp-test', version: '1' });
  t.after(async () => { await client.close(); await transport.close(); });
  await client.connect(transport);

  const ok = await client.callTool({ name: 'camera_select', arguments: { host: 'select-fixture', camera: 'birdseye' } });
  assert.equal(ok.isError, undefined);
  assert.deepEqual(ok.structuredContent, { active: 'birdseye', changed: true });

  const invalid = await client.callTool({ name: 'camera_select', arguments: { camera: 'wide' } });
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent, undefined);

  const statusOnly = await client.callTool({ name: 'camera_select', arguments: { bambu_serial: '33100A000000001', camera: 'main' } });
  assert.equal(statusOnly.isError, true);
  assert.equal(statusOnly.structuredContent, undefined);
  assert.match(statusOnly.content[0].text, /status only/i);
});
