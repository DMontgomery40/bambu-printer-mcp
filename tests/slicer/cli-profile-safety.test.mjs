import {SaxesParser} from 'saxes';
import {trackedMkdtemp} from '../support/temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { STLManipulator } from '../../dist/stl/stl-manipulator.js';
import { flattenForCli, detectProfilesRoot } from '../../dist/slicer/profile-flatten.js';

// Exercise profile preparation and the emitted CLI arguments; never run a real slicer.
async function fixture(t, slicerType = 'bambustudio') {
  const root = await trackedMkdtemp(path.join(os.tmpdir(), 'cli-profile-safety-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const profiles = path.join(root, 'BambuStudio.app', 'Contents', 'Resources', 'profiles');
  const bbl = path.join(profiles, 'BBL');
  for (const kind of ['machine', 'process', 'filament']) await fs.mkdir(path.join(bbl, kind), { recursive: true });
  await fs.writeFile(path.join(bbl, 'cli_config.json'), JSON.stringify({
    printer: { 'Bambu Lab SAFETY': { machine_limits: { cli_safe_acceleration_x: '6000,6000' } } },
  }));
  const write = async (kind, value) => {
    const file = path.join(bbl, kind, `${value.name}.json`);
    await fs.writeFile(file, JSON.stringify(value));
    return file;
  };
  await write('machine', { name: 'SAFETY base', nozzle_diameter: ['0.4'], machine_start_gcode: 'GENERIC' });
  await write('machine', { name: 'SAFETY start', machine_start_gcode: 'M620 S0A ; correct machine' });
  const machine = await write('machine', {
    name: 'Bambu Lab SAFETY 0.4 nozzle', inherits: 'SAFETY base', include: ['SAFETY start'],
    default_print_profile: 'SAFETY process', default_filament_profile: ['SAFETY filament'],
  });
  await write('process', { name: 'SAFETY process base', layer_height: '0.2', wall_loops: '2' });
  const processFile = await write('process', { name: 'SAFETY process', inherits: 'SAFETY process base' });
  const filament = await write('filament', { name: 'SAFETY filament', filament_type: ['PLA'], nozzle_temperature: ['220'] });
  const executable = path.join(root, 'BambuStudio.app', 'Contents', 'MacOS', 'BambuStudio');
  const capture = path.join(root, 'args.json');
  await fs.mkdir(path.dirname(executable), { recursive: true });
  const fallback=await new JSZip().file('fixture.txt','fixture output').file('Metadata/plate_1.gcode','; fixture\n').generateAsync({type:'base64'});
  await fs.writeFile(executable, `#!${process.execPath}\nconst fs = require('fs'); const path = require('path'); const args = process.argv.slice(2); fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify(args)); const settings = args.includes('--load-settings') ? args[args.indexOf('--load-settings') + 1].split(';') : []; if (settings[1]) fs.copyFileSync(settings[1], ${JSON.stringify(capture)} + '.process.json'); fs.copyFileSync(args[args.length - 1], ${JSON.stringify(capture)} + '.input'); const custom = args.includes('--load-custom-gcodes') ? args[args.indexOf('--load-custom-gcodes') + 1] : undefined; if (custom) fs.copyFileSync(custom, ${JSON.stringify(capture)} + '.custom.json'); const output = path.join(args[args.indexOf('--outputdir') + 1], args[args.indexOf('--export-3mf') + 1]); const canned = ${JSON.stringify(capture)} + (custom ? '.paused.3mf' : '.sliced.3mf'); if (fs.existsSync(canned)) fs.copyFileSync(canned, output); else fs.writeFileSync(output, Buffer.from(${JSON.stringify(fallback)},'base64'));\n`, { mode: 0o755 });
  const saved = Object.fromEntries(['BAMBU_PROFILES_ROOT', 'BAMBU_SLICER_PROFILE_DIRS', 'BAMBU_CLI_FLATTEN'].map(k => [k, process.env[k]]));
  t.after(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
  process.env.BAMBU_PROFILES_ROOT = profiles;
  process.env.BAMBU_SLICER_PROFILE_DIRS = bbl;
  delete process.env.BAMBU_CLI_FLATTEN;
  const manipulator = new STLManipulator(path.join(root, 'out'));
  const stl = path.join(root, 'model.stl');
  await fs.writeFile(stl, 'fixture STL (only the fake CLI reads it)');
  const slice = (options = {}, profile, input = stl) => manipulator.sliceSTL(input, slicerType, executable, profile, undefined, 'Bambu Lab SAFETY 0.4 nozzle', options);
  const args = async () => JSON.parse(await fs.readFile(capture, 'utf8'));
  const loaded = async () => { const a = await args(); return a[a.indexOf('--load-filaments') + 1].split(';'); };
  const project = async (count) => {
    const zip = new JSZip();
    zip.file('Metadata/project_settings.config', JSON.stringify({ filament_settings_id: Array(count).fill('Foreign @BBL OTHER'), filament_type: Array(count).fill('PLA') }));
    const file = path.join(root, 'project.3mf');
    await fs.writeFile(file, await zip.generateAsync({ type: 'nodebuffer' }));
    return file;
  };
  return { root, profiles, write, machine, processFile, filament, executable, stl, slice, args, loaded, capture, project };
}

for (const slicerType of ['bambustudio', 'orcaslicer', 'orcaslicer-bambulab']) {
  for (const customProcess of [false, true]) {
    test(`${slicerType} rejects a missing machine before execution${customProcess ? ' with a custom process' : ''}`, async t => {
      const f = await fixture(t, slicerType);
      await fs.unlink(f.machine);
      const profile = path.join(f.root, 'custom.json');
      await fs.writeFile(profile, JSON.stringify({ name: 'Custom', layer_height: '0.16' }));
      for (const input of [f.stl, await f.project(1)]) {
        await assert.rejects(f.slice({}, customProcess ? profile : undefined, input), /Printer profile.*SAFETY.*not found/);
        await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
      }
    });
  }

  test(`${slicerType} rejects an omitted machine selection before execution`, async t => {
    const f = await fixture(t, slicerType);
    const manipulator = new STLManipulator(path.join(f.root, 'missing-selection'));
    await assert.rejects(manipulator.sliceSTL(f.stl, slicerType, f.executable, f.processFile), /[Pp]rinter.*required/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });

  test(`${slicerType} cannot borrow a machine from another installation`, async t => {
    const f = await fixture(t, slicerType);
    const selected = path.join(f.root, 'selected-profiles');
    await fs.mkdir(path.join(selected, 'BBL', 'machine'), { recursive: true });
    // The unrelated tree still contains the requested machine.
    process.env.BAMBU_PROFILES_ROOT = selected;
    await assert.rejects(f.slice(), /Printer profile.*SAFETY.*not found/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });

  test(`${slicerType} loads inherited default process and filament profiles`, async t => {
    const f = await fixture(t, slicerType);
    // FULU's P1S leaf inherits these selections from the machine family.
    await f.write('machine', { name: 'SAFETY base', nozzle_diameter: ['0.4'],
      default_print_profile: 'SAFETY process', default_filament_profile: ['SAFETY filament'] });
    await f.write('machine', { name: 'Bambu Lab SAFETY 0.4 nozzle', inherits: 'SAFETY base', include: ['SAFETY start'] });
    await f.slice();
    const args = await f.args();
    const processFile = args[args.indexOf('--load-settings') + 1].split(';')[1];
    assert.equal(JSON.parse(await fs.readFile(processFile, 'utf8')).layer_height, '0.2');
    assert.notEqual(args.indexOf('--load-filaments'), -1, 'inherited defaults must be supplied explicitly');
    assert.deepEqual(JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8')).nozzle_temperature, ['220']);
  });

  test(`${slicerType} keeps machine settings out of custom process and filament profiles`, async t => {
    const f = await fixture(t, slicerType);
    await f.write('machine', { name: 'SAFETY base', nozzle_diameter: ['0.4'], machine_start_gcode: 'GENERIC', printer_model: 'Bambu Lab SAFETY' });
    // Profiles exported from another printer carry that printer's machine settings.
    const foreign = { printer_model: 'Bambu Lab X1 Carbon', nozzle_diameter: ['0.6'], machine_start_gcode: '; FOREIGN START' };
    const custom = path.join(f.root, 'custom.json');
    const customFilament = path.join(f.root, 'custom-filament.json');
    await fs.writeFile(custom, JSON.stringify({ name: 'Custom', from: 'User', wall_loops: '5', ...foreign }));
    await fs.writeFile(customFilament, JSON.stringify({ name: 'Custom PETG', from: 'User', filament_type: ['PETG'], nozzle_temperature: ['250'], ...foreign }));
    const originals = [await fs.readFile(custom, 'utf8'), await fs.readFile(customFilament, 'utf8')];
    await f.slice({ loadFilaments: customFilament }, custom);
    const args = await f.args();
    const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
    const machine = JSON.parse(await fs.readFile(machineFile, 'utf8'));
    assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
    assert.equal(machine.printer_model, 'Bambu Lab SAFETY');
    const config = JSON.parse(await fs.readFile(processFile, 'utf8'));
    const filament = JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8'));
    assert.equal(config.wall_loops, '5', 'process settings are kept');
    assert.deepEqual([filament.name, filament.filament_type, filament.nozzle_temperature], ['Custom PETG', ['PETG'], ['250']], 'filament settings are kept');
    for (const key of Object.keys(foreign)) {
      assert.equal(key in config, false, `${key} must not reach the CLI through the process profile`);
      assert.equal(key in filament, false, `${key} must not reach the CLI through a filament profile`);
    }
    assert.deepEqual([await fs.readFile(custom, 'utf8'), await fs.readFile(customFilament, 'utf8')], originals, "the caller's files are not modified");
  });

  test(`${slicerType} preserves custom dependencies from configured user profile directories`, async t => {
    const f = await fixture(t, slicerType);
    const user = path.join(f.root, 'user-BBL');
    for (const kind of ['process', 'filament']) await fs.mkdir(path.join(user, kind), { recursive: true });
    await fs.writeFile(path.join(user, 'process', 'My process base.json'), JSON.stringify({
      name: 'My process base', inherits: 'SAFETY process', layer_height: '0.12', wall_loops: '5',
    }));
    await fs.writeFile(path.join(user, 'filament', 'My PETG.json'), JSON.stringify({
      name: 'My PETG', inherits: 'SAFETY filament', filament_type: ['PETG'], nozzle_temperature: ['250'], filament_id: 'my-petg',
    }));
    process.env.BAMBU_SLICER_PROFILE_DIRS = user;
    const custom = path.join(f.root, 'custom.json');
    for (const selection of [{ default_filament_profile: ['My PETG'] }, { filament_ids: ['my-petg'] }]) {
      await fs.writeFile(custom, JSON.stringify({ name: 'My custom', inherits: 'My process base', wall_loops: '7', ...selection }));
      await f.slice({}, custom);
      const args = await f.args();
      const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
      assert.equal(JSON.parse(await fs.readFile(machineFile, 'utf8')).machine_start_gcode, 'M620 S0A ; correct machine');
      const config = JSON.parse(await fs.readFile(processFile, 'utf8'));
      assert.equal(config.layer_height, '0.12');
      assert.equal(config.wall_loops, '7');
      assert.deepEqual(JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8')).nozzle_temperature, ['250']);
    }
  });

  test(`${slicerType} cannot resolve missing machine ancestors from user process profiles`, async t => {
    const f = await fixture(t, slicerType);
    const user = path.join(f.root, 'user-BBL');
    await fs.mkdir(path.join(user, 'process'), { recursive: true });
    await fs.copyFile(path.join(f.profiles, 'BBL', 'machine', 'SAFETY base.json'), path.join(user, 'process', 'SAFETY base.json'));
    await fs.unlink(path.join(f.profiles, 'BBL', 'machine', 'SAFETY base.json'));
    process.env.BAMBU_SLICER_PROFILE_DIRS = user;
    await assert.rejects(f.slice(), /SAFETY base.*not found/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });

  for (const invalid of ['null', '{broken', JSON.stringify({ name: 'Bambu Lab OTHER 0.4 nozzle' })]) {
    test(`${slicerType} rejects invalid machine contents: ${invalid}`, async t => {
      const f = await fixture(t, slicerType);
      await fs.writeFile(f.machine, invalid);
      await assert.rejects(f.slice(), /[Pp]rinter profile.*SAFETY/);
      await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
    });
  }

  if (slicerType === 'bambustudio') continue; // Existing tests cover its full preparation path below.

  test(`${slicerType} resolves machine G-code and preserves custom process and every filament slot`, async t => {
    const f = await fixture(t, slicerType);
    await f.write('process', { name: 'SAFETY process base', layer_height: '0.2', layer_gcode: 'G92 E0\n; next layer' });
    const custom = path.join(f.root, 'custom.json');
    await fs.writeFile(custom, JSON.stringify({ name: 'Custom', inherits: 'SAFETY process', wall_loops: '7' }));
    await f.slice({ loadFilaments: f.filament }, custom, await f.project(3));
    const args = await f.args();
    const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
    const machine = JSON.parse(await fs.readFile(machineFile, 'utf8'));
    assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
    assert.equal(machine.cli_safe_acceleration_x, '6000,6000');
    const processConfig = JSON.parse(await fs.readFile(processFile, 'utf8'));
    assert.equal(processConfig.wall_loops, '7');
    assert.equal(processConfig.layer_height, '0.2');
    if (slicerType === 'orcaslicer') {
      // The machine owns the extrusion mode; the process cannot re-enable relative E.
      assert.equal(machine.use_relative_e_distances, '0');
      assert.equal('use_relative_e_distances' in processConfig, false);
      assert.equal(processConfig.layer_gcode, '; next layer');
    }
    assert.equal((await f.loaded()).length, 3);
    for (const file of await f.loaded()) {
      const filament = JSON.parse(await fs.readFile(file, 'utf8'));
      assert.deepEqual(filament.nozzle_temperature, ['220']);
      assert.deepEqual(filament.filament_colour, ['#00AE42']);
    }
  });

  for (const missing of ['SAFETY base.json', 'SAFETY start.json', '../cli_config.json']) {
    test(`${slicerType} rejects missing machine dependency ${missing}`, async t => {
      const f = await fixture(t, slicerType);
      await fs.unlink(path.join(f.profiles, 'BBL', 'machine', missing));
      await assert.rejects(f.slice(), /SAFETY base|SAFETY start|cli_config/);
      await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
    });
  }

  test(`${slicerType} rejects a partial filament list before CLI execution`, async t => {
    const f = await fixture(t, slicerType);
    await assert.rejects(f.slice({ loadFilaments: `${f.filament};${f.filament}` }, undefined, await f.project(3)), /filament.*3|3.*filament/i);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });
}

test('bundled profiles resolve include G-code with flatten flag unset or false', async t => {
  const f = await fixture(t);
  for (const flag of [undefined, 'false']) {
    if (flag === undefined) delete process.env.BAMBU_CLI_FLATTEN; else process.env.BAMBU_CLI_FLATTEN = flag;
    await f.slice();
    const args = await f.args();
    const machine = args[args.indexOf('--load-settings') + 1].split(';')[0];
    assert.equal(JSON.parse(await fs.readFile(machine, 'utf8')).machine_start_gcode, 'M620 S0A ; correct machine');
  }
});

test('missing machine include prevents CLI execution', async t => {
  const f = await fixture(t);
  process.env.BAMBU_CLI_FLATTEN = 'true';
  await fs.unlink(path.join(f.profiles, 'BBL', 'machine', 'SAFETY start.json'));
  await assert.rejects(f.slice(), /includes.*SAFETY start/);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('an unreadable filament is rejected rather than removed from its position', async t => {
  const f = await fixture(t);
  process.env.BAMBU_CLI_FLATTEN = 'true';
  await assert.rejects(f.slice({ loadFilaments: `${f.filament};${path.join(f.root, 'missing.json')}` }), /filament|missing.json/i);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('missing named default filaments are rejected instead of shifting later slots', async t => {
  const f = await fixture(t);
  const machine = JSON.parse(await fs.readFile(f.machine, 'utf8'));
  machine.default_filament_profile = ['SAFETY missing', 'SAFETY filament'];
  await fs.writeFile(f.machine, JSON.stringify(machine));
  await assert.rejects(f.slice(), /filament.*SAFETY missing/i);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('bundled leaf settings come from the selected profile tree', async t => {
  const f = await fixture(t);
  const activeRoot = path.join(f.root, 'selected-profiles');
  await fs.cp(f.profiles, activeRoot, { recursive: true });
  const machinePath = path.join(activeRoot, 'BBL', 'machine', 'Bambu Lab SAFETY 0.4 nozzle.json');
  const machine = JSON.parse(await fs.readFile(machinePath, 'utf8'));
  machine.include = ['SAFETY selected start'];
  await fs.writeFile(machinePath, JSON.stringify(machine));
  await fs.writeFile(path.join(activeRoot, 'BBL', 'machine', 'SAFETY selected start.json'), JSON.stringify({ name: 'SAFETY selected start', machine_start_gcode: 'M620 S0A ; selected tree' }));
  process.env.BAMBU_PROFILES_ROOT = activeRoot;
  await f.slice();
  const args = await f.args();
  const loadedMachine = args[args.indexOf('--load-settings') + 1].split(';')[0];
  assert.equal(JSON.parse(await fs.readFile(loadedMachine, 'utf8')).machine_start_gcode, 'M620 S0A ; selected tree');
});

test('custom process inheritance preserves its overrides while flattening the machine', async t => {
  const f = await fixture(t);
  // A custom preset must not inherit the parent's system provenance along
  // with its settings, whether or not it explicitly declares from: User.
  await f.write('process', { name: 'SAFETY process', from: 'system', inherits: 'SAFETY process base' });
  const profile = path.join(f.root, 'custom-process.json');
  for (const from of [undefined, 'User']) {
    await fs.writeFile(profile, JSON.stringify({ name: 'Custom process', from, inherits: 'SAFETY process', wall_loops: '7' }));
    await f.slice({}, profile);
    const args = await f.args();
    const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
    assert.equal(JSON.parse(await fs.readFile(machineFile, 'utf8')).machine_start_gcode, 'M620 S0A ; correct machine');
    const config = JSON.parse(await fs.readFile(processFile, 'utf8'));
    assert.equal(config.wall_loops, '7');
    assert.equal(config.layer_height, '0.2');
    assert.equal(config.name, 'Custom process');
    assert.equal(config.inherits, 'SAFETY process');
    assert.equal(config.print_settings_id, 'SAFETY process');
  }
});

test('an explicit bundled process retains the same leaf identity as the default preset', async t => {
  const f = await fixture(t);
  await f.write('process', { name: 'SAFETY process', inherits: 'SAFETY process base', wall_loops: '5', layer_height: '0.16' });
  const readProcess = async () => {
    const args = await f.args();
    return JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
  };
  await f.slice();
  const defaultProcess = await readProcess();
  for (const input of [f.stl, await f.project(3)]) {
    await f.slice({ loadFilaments: f.filament }, f.processFile, input);
    const explicitProcess = await readProcess();
    assert.equal(explicitProcess.name, 'SAFETY process');
    assert.equal(explicitProcess.inherits, 'SAFETY process');
    assert.equal(explicitProcess.print_settings_id, 'SAFETY process');
    assert.equal(explicitProcess.wall_loops, '5');
    assert.equal(explicitProcess.layer_height, '0.16');
    // Explicit preparation adds type; preserving provenance must keep that
    // prepared content instead of reloading the original bundled JSON.
    assert.deepEqual(explicitProcess, { ...defaultProcess, type: 'process' });
  }
});

test('standalone custom process and filament settings survive alongside a resolved machine', async t => {
  const f = await fixture(t);
  const profile = path.join(f.root, 'standalone-process.json');
  const filament = path.join(f.root, 'standalone-filament.json');
  await fs.writeFile(profile, JSON.stringify({ name: 'Standalone process', from: 'User', layer_height: '0.12', wall_loops: '9' }));
  await fs.writeFile(filament, JSON.stringify({ name: 'Standalone filament', from: 'User', filament_type: ['PETG'], nozzle_temperature: ['250'] }));
  await f.slice({ loadFilaments: filament }, profile);
  const args = await f.args();
  const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
  assert.equal(JSON.parse(await fs.readFile(machineFile, 'utf8')).machine_start_gcode, 'M620 S0A ; correct machine');
  assert.equal(JSON.parse(await fs.readFile(processFile, 'utf8')).wall_loops, '9');
  assert.deepEqual(JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8')), {
    name: 'Standalone filament', from: 'User', filament_type: ['PETG'], nozzle_temperature: ['250'],
    filament_colour: ['#00AE42'],
  });
});

test('an explicit filament override replaces unresolved defaults in a custom process', async t => {
  const f = await fixture(t);
  const profile = path.join(f.root, 'foreign-defaults.json');
  await fs.writeFile(profile, JSON.stringify({ name: 'Custom process', inherits: 'SAFETY process', default_filament_profile: ['Foreign missing filament'] }));
  await f.slice({ loadFilaments: f.filament }, profile);
  assert.equal((await f.loaded()).length, 1);
});

test('explicit repeated filament paths retain every positional slot', async t => {
  const f = await fixture(t);
  await f.slice({ loadFilaments: `${f.filament};${f.filament};${f.filament}` });
  assert.equal((await f.loaded()).length, 3);
});

test('a single filament override replaces all twelve declared project slots', async t => {
  const f = await fixture(t);
  await f.slice({ loadFilaments: f.filament }, undefined, await f.project(12));
  const loaded = await f.loaded();
  assert.equal(loaded.length, 12);
  for (const file of loaded) assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')).nozzle_temperature, ['220']);
});

test('a partial multi-filament override is rejected before slicing a larger project', async t => {
  const f = await fixture(t);
  await assert.rejects(f.slice({ loadFilaments: `${f.filament};${f.filament}` }, undefined, await f.project(3)), /filament.*3|3.*filament/i);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('include templates resolve inherited and nested settings', async t => {
  const f = await fixture(t);
  await f.write('machine', { name: 'SAFETY nested', inherits: 'SAFETY start', include: ['SAFETY end'] });
  await f.write('machine', { name: 'SAFETY end', machine_end_gcode: 'M104 S0 ; correct end' });
  await f.write('machine', { name: 'Bambu Lab SAFETY 0.4 nozzle', inherits: 'SAFETY base', include: ['SAFETY nested'] });
  const result = await flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') });
  const machine = JSON.parse(await fs.readFile(result.machinePath, 'utf8'));
  assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
  assert.equal(machine.machine_end_gcode, 'M104 S0 ; correct end');
});

test('mixed include and inherits cycles reject instead of retaining generic G-code', async t => {
  const f = await fixture(t);
  await f.write('machine', { name: 'SAFETY start', inherits: 'SAFETY loop' });
  await f.write('machine', { name: 'SAFETY loop', include: ['SAFETY start'] });
  await assert.rejects(flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') }), /cycle/i);
});

test('malformed include references reject instead of retaining generic G-code', async t => {
  const f = await fixture(t);
  for (const include of [42, [42], ['']]) {
    await f.write('machine', { name: 'Bambu Lab SAFETY 0.4 nozzle', inherits: 'SAFETY base', include });
    await assert.rejects(flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') }), /include/i);
  }
});

test('custom overrides inheriting the same parent keep separate immutable output files', async t => {
  const f = await fixture(t);
  const opts = { machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') };
  const first = await flattenForCli({ ...opts, sourceProfiles: { process: { name: 'Custom', inherits: 'SAFETY process', wall_loops: '5' } } });
  const second = await flattenForCli({ ...opts, sourceProfiles: { process: { name: 'Custom', inherits: 'SAFETY process', wall_loops: '9' } } });
  assert.notEqual(first.processPath, second.processPath);
  assert.equal(JSON.parse(await fs.readFile(first.processPath, 'utf8')).wall_loops, '5');
  assert.equal(JSON.parse(await fs.readFile(second.processPath, 'utf8')).wall_loops, '9');
});

for (const [layout, binary, profiles, slicerType = 'bambustudio'] of [
  ['Windows portable', 'portable/BambuStudio.exe', 'portable/resources/profiles'],
  ['Linux prefix', 'prefix/bin/bambu-studio', 'prefix/share/BambuStudio/profiles'],
  ['Orca Linux prefix', 'prefix/bin/orca-slicer', 'prefix/share/OrcaSlicer/profiles', 'orcaslicer'],
  ['FULU Linux prefix', 'prefix/bin/orca-slicer', 'prefix/share/OrcaSlicer/resources/profiles', 'orcaslicer-bambulab'],
  ['Orca macOS bundle', 'OrcaSlicer.app/Contents/MacOS/OrcaSlicer', 'OrcaSlicer.app/Contents/Resources/profiles', 'orcaslicer'],
  ['FULU Windows portable', 'portable/orca-slicer.exe', 'portable/resources/profiles', 'orcaslicer-bambulab'],
]) {
  test(`${layout} profile discovery follows the active executable`, async t => {
    const f = await fixture(t);
    const executable = path.join(f.root, binary);
    const root = path.join(f.root, profiles);
    await fs.mkdir(path.dirname(executable), { recursive: true });
    await fs.copyFile(f.executable, executable);
    await fs.chmod(executable, 0o755);
    await fs.cp(f.profiles, root, { recursive: true });
    delete process.env.BAMBU_PROFILES_ROOT;
    delete process.env.BAMBU_SLICER_PROFILE_DIRS;
    assert.equal(await fs.realpath(detectProfilesRoot(executable, slicerType)), await fs.realpath(root));
    const manipulator = new STLManipulator(path.join(f.root, 'portable-out'));
    await manipulator.sliceSTL(f.stl, slicerType, executable, undefined, undefined, 'Bambu Lab SAFETY 0.4 nozzle');
    const args = await f.args();
    const machineFile = args[args.indexOf('--load-settings') + 1].split(';')[0];
    assert.equal(JSON.parse(await fs.readFile(machineFile, 'utf8')).machine_start_gcode, 'M620 S0A ; correct machine');
  });
}

test('Orca applies absolute extrusion to the machine that owns the extrusion mode and layer G-code', async t => {
  const f = await fixture(t, 'orcaslicer');
  await f.write('machine', { name: 'SAFETY base', nozzle_diameter: ['0.4'], machine_start_gcode: 'GENERIC',
    use_relative_e_distances: '1', layer_change_gcode: 'G92 E0\n; machine layer' });
  // A template carrying another printer's layer G-code must not replace the machine's.
  const custom = path.join(f.root, 'custom.json');
  await fs.writeFile(custom, JSON.stringify({ name: 'Custom', from: 'User', wall_loops: '5', layer_change_gcode: 'G92 E0\n; FOREIGN layer' }));
  for (const profile of [undefined, custom]) {
    await f.slice({}, profile);
    const args = await f.args();
    const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
    const machine = JSON.parse(await fs.readFile(machineFile, 'utf8'));
    assert.equal(machine.use_relative_e_distances, '0');
    assert.equal(machine.layer_change_gcode, '; machine layer');
    assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
    const config = JSON.parse(await fs.readFile(processFile, 'utf8'));
    assert.equal('use_relative_e_distances' in config, false, 'the machine supplies the extrusion mode');
    assert.equal('layer_change_gcode' in config, false, 'the machine supplies layer G-code');
  }
});

for (const [kind, file, reference] of [['process', 'SAFETY process base', 'inherits'], ['machine', 'SAFETY start', 'include']]) {
  test(`a missing ${reference} reference names malformed profile files skipped from the tree`, async t => {
    const f = await fixture(t);
    await fs.writeFile(path.join(f.profiles, 'BBL', kind, `${file}.json`), '{not json');
    await assert.rejects(f.slice(), new RegExp(`${file}.*malformed profile file\\(s\\): ${file}\\.json`));
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });
}

test('nested vendor profiles retain exact process filament and inherited settings', async t => {
  const f = await fixture(t);
  await f.write('filament', { name: 'SAFETY filament base', filament_type: ['PLA'], nozzle_temperature: ['220'] });
  await f.write('filament', { name: 'SAFETY filament', inherits: 'SAFETY filament base', filament_id: 'GFA00' });
  for (const kind of ['process', 'filament']) {
    const dir = path.join(f.profiles, 'BBL', kind);
    const nested = path.join(dir, 'SAFETY', '0.4');
    await fs.mkdir(nested, { recursive: true });
    for (const file of (await fs.readdir(dir)).filter(name => name.endsWith('.json')))
      await fs.rename(path.join(dir, file), path.join(nested, file));
  }
  await f.slice();
  const args = await f.args();
  const processConfig = JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
  assert.equal(processConfig.layer_height, '0.2');
  assert.equal(processConfig.wall_loops, '2');
  const filament = JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8'));
  assert.deepEqual(filament.filament_type, ['PLA']);
  assert.deepEqual(filament.nozzle_temperature, ['220']);
  const custom = path.join(f.root, 'custom.json');
  await fs.writeFile(custom, JSON.stringify({ name: 'Custom', inherits: 'SAFETY process', filament_ids: ['GFA00'] }));
  await f.slice({}, custom);
  assert.deepEqual(JSON.parse(await fs.readFile((await f.loaded())[0], 'utf8')).filament_type, ['PLA']);
});

for (const location of ['nested', 'category root']) {
  test(`vendor discovery cannot borrow a symlinked foreign profile directory at ${location}`, async t => {
    const f = await fixture(t);
    const foreign = path.join(f.root, 'foreign');
    const category = path.join(f.profiles, 'BBL', 'filament');
    await fs.mkdir(foreign);
    await fs.rename(f.filament, path.join(foreign, 'SAFETY filament.json'));
    if (location === 'category root') await fs.rm(category, { recursive: true });
    await fs.symlink(foreign, location === 'nested' ? path.join(category, 'external') : category, 'dir');
    await assert.rejects(f.slice(), /Filament profile.*not found/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });
}

test('installed stock BambuStudio presets keep every default process and filament setting', async t => {
  const installed = '/Applications/BambuStudio.app/Contents/Resources/profiles';
  const machineDir = path.join(installed, 'BBL', 'machine');
  const exists = await fs.access(machineDir).then(() => true, () => false);
  if (!exists) return t.skip('BambuStudio profile tree is not installed');
  const f = await fixture(t);
  process.env.BAMBU_PROFILES_ROOT = installed;
  process.env.BAMBU_SLICER_PROFILE_DIRS = '';
  const presets = [];
  for (const file of (await fs.readdir(machineDir)).filter(name => /^Bambu Lab .* nozzle\.json$/.test(name))) {
    const preset = JSON.parse(await fs.readFile(path.join(machineDir, file), 'utf8'));
    if (preset.instantiation === 'true') presets.push(preset.name);
  }
  assert.ok(presets.length > 0, 'the installed tree lists stock machine presets');
  const errors = t.mock.method(console, 'error', () => {});
  const manipulator = new STLManipulator(path.join(f.root, 'stock'));
  for (const preset of presets) {
    await manipulator.sliceSTL(f.stl, 'bambustudio', f.executable, undefined, undefined, preset);
    const args = await f.args();
    const loaded = [...args[args.indexOf('--load-settings') + 1].split(';'), ...args[args.indexOf('--load-filaments') + 1].split(';')];
    assert.deepEqual(loaded.filter(file => file.includes('_without_machine')), [], `${preset} stock profiles must not lose settings`);
  }
  assert.deepEqual(errors.mock.calls.map(call => String(call.arguments[0])).filter(line => line.includes('machine setting(s)')), []);
});

test('the installed nozzle type replaces every nozzle entry of the machine preset', async t => {
  const f = await fixture(t);
  await f.write('machine', { name: 'SAFETY base', nozzle_diameter: ['0.4', '0.4'], machine_start_gcode: 'GENERIC', nozzle_type: ['stainless_steel', 'stainless_steel'] });
  await f.slice({ nozzleType: 'tungsten_carbide' });
  const args = await f.args();
  const machine = JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[0], 'utf8'));
  assert.deepEqual(machine.nozzle_type, ['tungsten_carbide', 'tungsten_carbide']);
  assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
});

test('an unavailable active profile tree cannot silently slice with printer defaults', async t => {
  const f = await fixture(t);
  const executable = path.join(f.root, 'no-profiles', 'bambu-studio');
  await fs.mkdir(path.dirname(executable));
  await fs.copyFile(f.executable, executable);
  await fs.chmod(executable, 0o755);
  delete process.env.BAMBU_PROFILES_ROOT;
  delete process.env.BAMBU_SLICER_PROFILE_DIRS;
  const manipulator = new STLManipulator(path.join(f.root, 'no-profiles-out'));
  await assert.rejects(manipulator.sliceSTL(f.stl, 'bambustudio', executable, undefined, undefined, 'Bambu Lab SAFETY 0.4 nozzle'), /profile|preset/i);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

for (const [label, config] of [
  ['missing file', undefined],
  ['malformed JSON', '{not json'],
  ['non-object config', 'null'],
  ['missing printer section', '{}'],
  ['malformed printer section', JSON.stringify({ printer: [] })],
  ['missing selected model', JSON.stringify({ printer: { 'Bambu Lab OTHER': { machine_limits: { cli_safe_acceleration_x: '9000,9000' } } } })],
  ['empty selected model', JSON.stringify({ printer: { 'Bambu Lab SAFETY': {} } })],
  ['array selected model', JSON.stringify({ printer: { 'Bambu Lab SAFETY': [] } })],
  ['empty limits', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: {} } } })],
  ['array limits', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: [] } } })],
  ['null limits', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: null } } })],
  ['invalid limit value', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: { cli_safe_acceleration_x: 'oops' } } } })],
  ['negative limit value', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: { cli_safe_acceleration_x: '-1,6000' } } } })],
  ['non-finite limit value', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: { cli_safe_acceleration_x: 'Infinity,6000' } } } })],
  ['non-limit setting', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { machine_limits: { machine_start_gcode: 'wrong machine' } } } })],
  ['malformed downward check', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { downward_check: [] } } })],
  ['empty downward check', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { downward_check: {} } } })],
  ['malformed downward targets', JSON.stringify({ printer: { 'Bambu Lab SAFETY': { downward_check: { 'Bambu Lab SAFETY 0.4 nozzle': [42] } } } })],
]) {
  test(`CLI configuration ${label} prevents slicer execution`, async t => {
    const f = await fixture(t);
    const configPath = path.join(f.profiles, 'BBL', 'cli_config.json');
    if (config === undefined) await fs.unlink(configPath); else await fs.writeFile(configPath, config);
    await assert.rejects(f.slice(), error => {
      assert.match(error.message, /cli_config\.json/);
      assert.match(error.message, /Bambu Lab SAFETY 0\.4 nozzle/);
      return true;
    });
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
  });
}

test('declared machine limits override profile values and report validated config', async t => {
  const f = await fixture(t);
  const machine = JSON.parse(await fs.readFile(f.machine, 'utf8'));
  machine.cli_safe_acceleration_x = '9999,9999';
  await fs.writeFile(f.machine, JSON.stringify(machine));
  const result = await flattenForCli({ machineLeaf: machine.name, processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') });
  assert.equal(JSON.parse(await fs.readFile(result.machinePath, 'utf8')).cli_safe_acceleration_x, '6000,6000');
  assert.equal(result.meta.cliConfigValidated, true);
  assert.equal(result.meta.cliOverlayApplied, true);
});

test('an explicit missing model cannot borrow limits from its preset name', async t => {
  const f = await fixture(t);
  const machine = JSON.parse(await fs.readFile(f.machine, 'utf8'));
  machine.printer_model = 'Bambu Lab UNKNOWN';
  await fs.writeFile(f.machine, JSON.stringify(machine));
  await assert.rejects(f.slice(), /model "Bambu Lab UNKNOWN".*selected model is absent/);
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('custom machines using BBL includes still require the model CLI configuration', async t => {
  const f = await fixture(t);
  await fs.unlink(path.join(f.profiles, 'BBL', 'cli_config.json'));
  await assert.rejects(flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out'),
    sourceProfiles: { machine: { name: 'Custom included machine', from: 'User', include: ['SAFETY start'], printer_model: 'Bambu Lab SAFETY' } },
  }), /cli_config\.json/);
});

test('official P1S and H2D config shapes without machine limits remain valid', async t => {
  const f = await fixture(t);
  for (const model of ['Bambu Lab P1S', 'Bambu Lab H2D']) {
    const leaf = `${model} 0.4 nozzle`;
    await f.write('machine', { name: leaf, printer_model: model, nozzle_diameter: ['0.4'], machine_start_gcode: 'model start' });
    // Official BBL configurations declare only downward_check for these models.
    await fs.writeFile(path.join(f.profiles, 'BBL', 'cli_config.json'), JSON.stringify({
      printer: { [model]: { downward_check: { [leaf]: ['Bambu Lab A1 0.4 nozzle'] } } },
    }));
    const result = await flattenForCli({ machineLeaf: leaf, processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') });
    assert.equal(result.meta.cliConfigValidated, true);
    assert.equal(result.meta.cliOverlayApplied, false);
  }
});

test('standalone custom machine settings do not require a bundled CLI configuration', async t => {
  const f = await fixture(t);
  await fs.unlink(path.join(f.profiles, 'BBL', 'cli_config.json'));
  const result = await flattenForCli({ machineLeaf: 'Standalone custom', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out'),
    sourceProfiles: { machine: { name: 'Standalone custom', from: 'User', nozzle_diameter: ['0.4'], cli_safe_acceleration_x: '5000,5000' } },
  });
  assert.equal(JSON.parse(await fs.readFile(result.machinePath, 'utf8')).cli_safe_acceleration_x, '5000,5000');
  assert.equal(result.meta.cliConfigValidated, false);
  assert.equal(result.meta.cliOverlayApplied, false);
});

test('custom machines inheriting BBL settings still require the model CLI configuration', async t => {
  const f = await fixture(t);
  await fs.unlink(path.join(f.profiles, 'BBL', 'cli_config.json'));
  await assert.rejects(flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out'),
    sourceProfiles: { machine: { name: 'Custom inherited machine', from: 'User', inherits: 'Bambu Lab SAFETY 0.4 nozzle' } },
  }), /cli_config\.json/);
});

// BambuStudio CLI crashes when a slice uses a filament slot that has no colour entry.
test('every flattened filament slot carries exactly one colour', async t => {
  const f = await fixture(t);
  const opts = { machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament', 'SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') };
  const colours = async (result) => Promise.all(result.filamentPaths.map(async p => JSON.parse(await fs.readFile(p, 'utf8')).filament_colour));
  assert.deepEqual(await colours(await flattenForCli(opts)), [['#00AE42'], ['#00AE42']]);
  assert.deepEqual(await colours(await flattenForCli({ ...opts, filamentColours: ['#161616', '#C12E1F'] })), [['#161616'], ['#C12E1F']]);
  const own = await flattenForCli({ ...opts, sourceProfiles: { filaments: [{ name: 'Mine', inherits: 'SAFETY filament', filament_colour: ['#123456'] }, undefined] } });
  assert.deepEqual(await colours(own), [['#123456'], ['#00AE42']]);
  await assert.rejects(flattenForCli({ ...opts, filamentColours: ['#161616'] }), /1 filament colours.*2 filament slots/);
  await assert.rejects(flattenForCli({ ...opts, filamentColours: ['#161616', 'red'] }), /Invalid filament colour "red"/);
});

test('input 3MF project colours reach the flattened filament slots', async t => {
  const f = await fixture(t);
  process.env.BAMBU_CLI_FLATTEN = 'true';
  const zip = new JSZip();
  zip.file('Metadata/project_settings.config', JSON.stringify({ filament_settings_id: ['A', 'B'], filament_type: ['PLA', 'PLA'], filament_colour: ['#FFFFFF', '#9B9EA0'] }));
  const project = path.join(f.root, 'colours.3mf');
  await fs.writeFile(project, await zip.generateAsync({ type: 'nodebuffer' }));
  await f.slice({ loadFilaments: f.filament }, undefined, project);
  const loaded = await f.loaded();
  assert.deepEqual(await Promise.all(loaded.map(async p => JSON.parse(await fs.readFile(p, 'utf8')).filament_colour)), [['#FFFFFF'], ['#9B9EA0']]);
  // An explicit list wins over the project's colours.
  await f.slice({ loadFilaments: f.filament, filamentColours: ['#161616', '#C12E1F'] }, undefined, project);
  assert.deepEqual(await Promise.all((await f.loaded()).map(async p => JSON.parse(await fs.readFile(p, 'utf8')).filament_colour)), [['#161616'], ['#C12E1F']]);
});

test('standalone filament overrides receive positional colours without replacing their settings', async t => {
  const f = await fixture(t);
  const filament = path.join(f.root, 'custom-filament.json');
  const original = { name: 'My PETG', from: 'User', inherits: '', filament_settings_id: ['My PETG'],
    filament_type: ['PETG'], nozzle_temperature: ['250'], filament_colour: ['#123456'] };
  await fs.writeFile(filament, JSON.stringify(original));
  await f.slice({ loadFilaments: filament, filamentColours: ['#161616', '#FFFFFF'] }, undefined, await f.project(2));
  const loaded = await f.loaded();
  assert.equal(loaded.length, 2);
  assert.notEqual(loaded[0], loaded[1]);
  for (const [i, colour] of ['#161616', '#FFFFFF'].entries()) {
    assert.deepEqual(JSON.parse(await fs.readFile(loaded[i], 'utf8')), { ...original, filament_colour: [colour] });
  }
  assert.deepEqual(JSON.parse(await fs.readFile(filament, 'utf8')), original);
});

test('saved project prime tower positions survive slicing unless the process explicitly overrides them', async t => {
  const f = await fixture(t);
  await f.write('machine', { name: 'SAFETY start', nozzle_diameter: ['0.4', '0.4'],
    extruder_printable_area: ['0x0,256x0,256x256,0x256', '20.5x0,256x0,256x256,20.5x256'] });
  const zip = new JSZip();
  zip.file('Metadata/project_settings.config', JSON.stringify({ filament_type: ['PLA'],
    wipe_tower_x: ['160', '170'], wipe_tower_y: ['100', '110'] }));
  const project = path.join(f.root, 'saved-tower.3mf');
  await fs.writeFile(project, await zip.generateAsync({ type: 'nodebuffer' }));
  const readProcess = async () => {
    const args = await f.args();
    return JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
  };
  await f.slice({}, undefined, project);
  let config = await readProcess();
  assert.deepEqual([config.wipe_tower_x, config.wipe_tower_y], [['160', '170'], ['100', '110']]);
  const processFile = path.join(f.root, 'tower-process.json');
  await fs.writeFile(processFile, JSON.stringify({ name: 'Custom process', inherits: 'SAFETY process',
    wipe_tower_x: ['120'], wipe_tower_y: ['140'] }));
  await f.slice({}, processFile, project);
  config = await readProcess();
  assert.deepEqual([config.wipe_tower_x, config.wipe_tower_y], [['120'], ['140']]);
});

test('standalone process receives tower placement without replacing custom settings', async t => {
  const f = await fixture(t);
  await f.write('machine', { name: 'SAFETY start', nozzle_diameter: ['0.4', '0.4'],
    extruder_printable_area: ['0x0,256x0,256x256,0x256', '20.5x0,256x0,256x256,20.5x256'] });
  const processFile = path.join(f.root, 'standalone-process.json');
  const original = { name: 'My process', from: 'User', inherits: '', layer_height: '0.12', wall_loops: '9' };
  await fs.writeFile(processFile, JSON.stringify(original));
  await f.slice({}, processFile);
  const args = await f.args();
  const config = JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
  assert.deepEqual(config, { ...original, type: 'process', wipe_tower_x: ['35.5'], wipe_tower_y: ['206'] });
  assert.deepEqual(JSON.parse(await fs.readFile(processFile, 'utf8')), original);
});

test('every plate gets its own prime tower position', async t => {
  // Studio keeps one position per plate and puts a plate without one at x 15, y 220. That is off an A1 mini's 180 mm
  // bed, and on an H2D out of the right nozzle's reach. Real slices of both failed on plate 2.
  const f = await fixture(t);
  await f.write('filament', { name: 'SAFETY filament', filament_type: ['PLA'], nozzle_temperature: ['220'] });
  await f.write('machine', { name: 'SAFETY start', machine_start_gcode: 'M620 S0A ; correct machine', printable_area: ['0x0', '180x0', '180x180', '0x180'] });
  const part = { minX: 60, maxX: 120, minY: 60, maxY: 120 };
  const result = await flattenForCli({ machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament', 'SAFETY filament'],
    profilesRoot: f.profiles, tempDir: path.join(f.root, 'out'), plateFootprints: async () => [[part], [part]] });
  const p = JSON.parse(await fs.readFile(result.processPath, 'utf8'));
  assert.equal(p.wipe_tower_x.length, 2);
  for (const y of p.wipe_tower_y) assert.ok(Number(y) + 35 <= 180, `tower at y ${y} on a 180 mm bed`);
});

test('multi-nozzle machines get a prime tower every nozzle can reach', async t => {
  const f = await fixture(t);
  const opts = { machineLeaf: 'Bambu Lab SAFETY 0.4 nozzle', processLeaf: 'SAFETY process', filamentLeaves: ['SAFETY filament'], profilesRoot: f.profiles, tempDir: path.join(f.root, 'out') };
  const tower = async (result) => {
    const p = JSON.parse(await fs.readFile(result.processPath, 'utf8'));
    return [p.wipe_tower_x, p.wipe_tower_y];
  };
  // Single-nozzle machines keep the CLI default position.
  assert.deepEqual(await tower(await flattenForCli(opts)), [undefined, undefined]);

  // X2D/H2D shape: the second nozzle cannot reach x < 20.5, where the default tower (x=15) sits.
  await f.write('machine', { name: 'SAFETY start', machine_start_gcode: 'M620 S0A ; correct machine', nozzle_diameter: ['0.4', '0.4'],
    extruder_printable_area: ['0x0,256x0,256x256,0x256', '20.5x0,256x0,256x256,20.5x256'] });
  const [x, y] = await tower(await flattenForCli(opts));
  assert.ok(Number(x[0]) >= 20.5 + 15, `tower x ${x} must clear the second nozzle's edge`);
  assert.ok(Number(y[0]) + 35 <= 256 - 15, `tower y ${y} must fit on the bed`);

  // An explicit process position is the user's choice and is preserved.
  const explicit = await flattenForCli({ ...opts, sourceProfiles: { process: { name: 'Custom', inherits: 'SAFETY process', wipe_tower_x: ['165'], wipe_tower_y: ['200'] } } });
  assert.deepEqual(await tower(explicit), [['165'], ['200']]);

  // Nozzle areas that leave no room for the tower stop preparation.
  await f.write('machine', { name: 'SAFETY start', machine_start_gcode: 'M620 S0A ; correct machine',
    extruder_printable_area: ['0x0,60x0,60x256,0x256', '40x0,256x0,256x256,40x256'] });
  await assert.rejects(flattenForCli(opts), /reachable by every nozzle/);
  // Without a prime tower there is nothing to place.
  const noTower = await flattenForCli({ ...opts, sourceProfiles: { process: { name: 'No tower', inherits: 'SAFETY process', enable_prime_tower: '0' } } });
  assert.deepEqual(await tower(noTower), [undefined, undefined]);
});

// OrcaSlicer 2.4.2's CLI segfaults (PartPlate::check_outside needs the GUI Plater) when
// --scale or --rotate-x/-y sink an object below the bed while arranging, and rejects
// --repetitions for one STL; matrix-tested on the Linux build, crash also seen on macOS.
const SAMPLE_CUBE = new URL('../../test/sample_cube.stl', import.meta.url);
function stlBounds(buffer) {
  const points = [];
  if (buffer.subarray(0, 5).toString('ascii').toLowerCase() === 'solid' && buffer.includes('facet')) {
    for (const match of buffer.toString('ascii').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) points.push(match.slice(1, 4).map(Number));
  } else {
    for (let i = 0, count = buffer.readUInt32LE(80); i < count; i++) {
      for (let v = 0; v < 3; v++) points.push([0, 1, 2].map(axis => buffer.readFloatLE(84 + i * 50 + 12 + v * 12 + axis * 4)));
    }
  }
  return [0, 1, 2].map(axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis])));
}

// A binary STL box from (0,0,0) to the given size, so orientation is visible in its bounds.
function boxStl([x, y, z]) {
  const v = [[0,0,0],[x,0,0],[x,y,0],[0,y,0],[0,0,z],[x,0,z],[x,y,z],[0,y,z]];
  const faces = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const buffer = Buffer.alloc(84 + faces.length * 50);
  buffer.writeUInt32LE(faces.length, 80);
  faces.forEach((face, i) => face.forEach((corner, k) => v[corner].forEach((value, axis) => buffer.writeFloatLE(value, 84 + i * 50 + 12 + k * 12 + axis * 4))));
  return buffer;
}

for (const slicerType of ['orcaslicer', 'orcaslicer-bambulab']) {
  // Orca adds each --rotate* to the object's Euler angles, so it rotates about X, then Y, then Z
  // regardless of argument order; a 10x20x30 box tells the orders apart.
  test(`${slicerType} rotates an STL mesh in OrcaSlicer's X, Y, Z order`, async t => {
    const f = await fixture(t, slicerType);
    await fs.writeFile(f.stl, boxStl([10, 20, 30]));
    for (const [options, bounds] of [[{ rotate: 90, rotateX: 90 }, [30, 10, 20]], [{ rotateX: 90, rotateY: 90 }, [20, 30, 10]], [{ scale: 2, rotateY: 90 }, [60, 40, 20]]]) {
      await f.slice({ ...options, arrange: true });
      const args = await f.args();
      assert.deepEqual(stlBounds(await fs.readFile(f.capture + '.input')).map(size => Math.round(size * 1000) / 1000), bounds, JSON.stringify(options));
      await assert.rejects(fs.access(args.at(-1)), { code: 'ENOENT' }, 'the temporary mesh is removed after slicing');
    }
  });

  test(`${slicerType} applies STL scale and tilts to the mesh instead of the crashing CLI flags`, async t => {
    const f = await fixture(t, slicerType);
    await fs.copyFile(SAMPLE_CUBE, f.stl);
    await f.slice({ scale: 4, rotate: 90, rotateX: 90, arrange: true, repetitions: 3 });
    const args = await f.args();
    for (const flag of ['--scale', '--rotate', '--rotate-x', '--rotate-y', '--repetitions']) assert.equal(args.includes(flag), false, flag);
    assert.deepEqual(args.slice(args.indexOf('--clone-objects'), args.indexOf('--clone-objects') + 2), ['--clone-objects', '3']);
    const input = args.at(-1);
    assert.notEqual(input, f.stl, 'the original STL is not modified');
    const transformedBytes = await fs.readFile(f.capture + '.input');
    assert.equal(transformedBytes.length, 84 + transformedBytes.readUInt32LE(80) * 50, 'transformMeshForCli writes binary STL');
    assert.deepEqual(stlBounds(transformedBytes).map(size => Math.round(size * 1000) / 1000), [40, 40, 40]);
    assert.deepEqual(stlBounds(await fs.readFile(f.stl)).map(size => Math.round(size)), [10, 10, 10]);

    // A Z rotation alone is safe and keeps its flag.
    await f.slice({ rotate: 45 });
    const zOnly = await f.args();
    assert.equal(zOnly.at(-1), f.stl);
    assert.deepEqual(zOnly.slice(zOnly.indexOf('--rotate'), zOnly.indexOf('--rotate') + 2), ['--rotate', '45']);
  });

  test(`${slicerType} refuses 3MF transforms that crash its CLI while arranging and conflicting STL copies`, async t => {
    const f = await fixture(t, slicerType);
    const project = await f.project(1);
    for (const options of [{ scale: 2, arrange: true }, { rotateX: 45, arrange: true }, { rotateY: 30, arrange: true }]) {
      await assert.rejects(f.slice(options, undefined, project), /OrcaSlicer's CLI crashes when scale above 1, rotate_x or rotate_y moves a 3MF object below the bed while arranging/);
      await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
    }
    await fs.copyFile(SAMPLE_CUBE, f.stl);
    await assert.rejects(f.slice({ repetitions: 2, cloneObjects: '2' }), /either repetitions or clone_objects/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
    // Without arrange the 3MF keeps the CLI flags and its own --repetitions.
    await f.slice({ scale: 2, arrange: false, repetitions: 2 }, undefined, project);
    const args = await f.args();
    assert.deepEqual(args.slice(args.indexOf('--scale'), args.indexOf('--scale') + 2), ['--scale', '2']);
    assert.deepEqual(args.slice(args.indexOf('--repetitions'), args.indexOf('--repetitions') + 2), ['--repetitions', '2']);
  });
}

test('BambuStudio keeps transforms, defaults --ensure-on-bed on scale/tilt, and clones STL copies while slicing all plates', async t => {
  const f = await fixture(t, 'bambustudio');
  await f.slice({ scale: 4, rotate: 90, rotateX: 90, rotateY: 30, arrange: true, repetitions: 3 });
  const args = await f.args();
  for (const [flag, value] of [['--scale', '4'], ['--rotate', '90'], ['--rotate-x', '90'], ['--rotate-y', '30'], ['--clone-objects', '3'], ['--slice', '0']]) {
    assert.deepEqual(args.slice(args.indexOf(flag), args.indexOf(flag) + 2), [flag, value]);
  }
  assert.equal(args.includes('--ensure-on-bed'), true, 'scale/tilt defaults --ensure-on-bed on Bambu Studio');
  assert.equal(args.at(-1), f.stl);
  assert.equal(args.includes('--repetitions'), false, 'Bambu rejects repetitions greater than one with slice-all');
});

test('BambuStudio auto-enables --ensure-on-bed for scale, rotate_x and rotate_y unless explicitly disabled', async t => {
  const f = await fixture(t, 'bambustudio');
  const project = await f.project(1);
  for (const [label, opts, file] of [
    ['STL scale < 1', { scale: 0.5, orient: false, arrange: true }, f.stl],
    ['STL scale > 1', { scale: 2 }, f.stl],
    ['STL rotateX', { rotateX: 90 }, f.stl],
    ['STL rotateY', { rotateY: 45 }, f.stl],
    ['3MF scale < 1', { scale: 0.5, orient: false, arrange: true }, project],
    ['3MF rotateX', { rotateX: 90 }, project],
  ]) {
    await f.slice(opts, undefined, file);
    assert.equal((await f.args()).includes('--ensure-on-bed'), true, `${label} must add --ensure-on-bed`);
  }
  for (const [label, opts, file] of [
    ['explicit ensureOnBed: false', { scale: 0.5, ensureOnBed: false }, f.stl],
    ['Z-rotation only', { rotate: 90 }, f.stl],
    ['no-op scale 1', { scale: 1 }, f.stl],
    ['no transform', { orient: false, arrange: true }, f.stl],
  ]) {
    await f.slice(opts, undefined, file);
    assert.equal((await f.args()).includes('--ensure-on-bed'), false, `${label} must not add --ensure-on-bed`);
  }
});

test('BambuStudio rejects two competing STL copy counts and preserves selected-plate 3MF repetitions', async t => {
  const f = await fixture(t, 'bambustudio');
  await assert.rejects(f.slice({repetitions: 2, cloneObjects: '3'}), /either repetitions or clone_objects/);
  const project = await f.project(1);
  await f.slice({repetitions: 2, slicePlate: 1}, undefined, project);
  const args = await f.args();
  assert.deepEqual(args.slice(args.indexOf('--repetitions'), args.indexOf('--repetitions') + 2), ['--repetitions', '2']);
  assert.equal(args.includes('--clone-objects'), false);
});

test('a Bambu-style CLI failure names its reason from a fresh result.json or its exit code', async t => {
  const f = await fixture(t, 'orcaslicer');
  await fs.copyFile(SAMPLE_CUBE, f.stl);
  const failing = path.join(f.root, 'failing-orca');
  await fs.writeFile(failing, `#!${process.execPath}
const fs = require('fs'); const path = require('path'); const args = process.argv.slice(2);
if (process.env.FAKE_RESULT_JSON) fs.writeFileSync(path.join(args[args.indexOf('--outputdir') + 1], 'result.json'), process.env.FAKE_RESULT_JSON);
console.error('Errors'); process.exit(206);
`, { mode: 0o755 });
  const manipulator = new STLManipulator(path.join(f.root, 'out'));
  const slice = () => manipulator.sliceSTL(f.stl, 'orcaslicer', failing, undefined, undefined, 'Bambu Lab SAFETY 0.4 nozzle', {});
  t.after(() => { delete process.env.FAKE_RESULT_JSON; });

  process.env.FAKE_RESULT_JSON = JSON.stringify({ return_code: -52, error_string: 'Some objects are located over the boundary of the heated bed.' });
  await assert.rejects(slice(), /the slicer exited with code 206 \(Some objects are located over the boundary of the heated bed\. \[-52\]\)/);

  // macOS writes no result.json; an earlier run's must not be reused. Each slice has its own folder, removed when the
  // slice fails, so this run's reason comes from its own exit code.
  delete process.env.FAKE_RESULT_JSON;
  assert.deepEqual(await fs.readdir(path.join(f.root, 'out', 'slices')), [], "the failed slice's folder is gone");
  await assert.rejects(slice(), /the slicer exited with code 206 \(a plate is empty or has no object fully inside it; arrange the model or place it on the plate \[-50\]\)/);
});

// slice_stl layer_height / wall_loops / sparse_infill_density (PRD §8.4): a process override over the resolved presets.
const overrides = { layer_height: '0.12', wall_loops: '4', sparse_infill_density: '25%' };
for (const slicerType of ['bambustudio', 'orcaslicer', 'orcaslicer-bambulab']) {
  test(`${slicerType} writes print-sheet settings over the resolved process preset only`, async t => {
    const f = await fixture(t, slicerType);
    await f.write('process', { name: 'SAFETY process base', layer_height: '0.2', wall_loops: '2', sparse_infill_density: '15%', top_shell_layers: '5' });
    await f.slice({ processOverrides: overrides });
    const args = await f.args();
    const [machineFile, processFile] = args[args.indexOf('--load-settings') + 1].split(';');
    const processProfile = JSON.parse(await fs.readFile(processFile, 'utf8'));
    assert.deepEqual([processProfile.layer_height, processProfile.wall_loops, processProfile.sparse_infill_density], ['0.12', '4', '25%']);
    assert.equal(processProfile.top_shell_layers, '5', 'other inherited process values are kept');
    const machine = JSON.parse(await fs.readFile(machineFile, 'utf8'));
    assert.equal(machine.machine_start_gcode, 'M620 S0A ; correct machine');
    assert.equal(machine.layer_height, undefined, 'the machine preset is not changed');
    // Without the arguments the preset's own values are used.
    await f.slice();
    const plain = await f.args();
    const plainProcess = JSON.parse(await fs.readFile(plain[plain.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
    assert.deepEqual([plainProcess.layer_height, plainProcess.wall_loops, plainProcess.sparse_infill_density], ['0.2', '2', '15%']);
  });
}

test('print-sheet settings override a custom process profile without losing its own values', async t => {
  const f = await fixture(t);
  const custom = path.join(f.root, 'custom.json');
  await fs.writeFile(custom, JSON.stringify({ name: 'Custom', from: 'User', inherits: 'SAFETY process', wall_loops: '5', brim_width: '7' }));
  const original = await fs.readFile(custom, 'utf8');
  await f.slice({ processOverrides: { wall_loops: '3' } }, custom);
  const args = await f.args();
  const processProfile = JSON.parse(await fs.readFile(args[args.indexOf('--load-settings') + 1].split(';')[1], 'utf8'));
  assert.deepEqual([processProfile.wall_loops, processProfile.brim_width, processProfile.layer_height], ['3', '7', '0.2']);
  assert.equal(await fs.readFile(custom, 'utf8'), original, 'the user\'s profile file is not modified');
});

test('Cura and legacy Slic3r reject print-sheet settings before execution', async t => {
  const f = await fixture(t);
  const manipulator = new STLManipulator(path.join(f.root, 'other'));
  for (const slicerType of ['slic3r', 'cura']) {
    await assert.rejects(manipulator.sliceSTL(f.stl, slicerType, f.executable, undefined, undefined, undefined, { processOverrides: overrides }), /Bambu-compatible slicer/);
  }
  await assert.rejects(fs.access(f.capture), { code: 'ENOENT' });
});

test('print-sheet arguments are validated and written in Bambu Studio string forms', async () => {
  const { parseProcessOverrides } = await import('../../dist/slicer/process-overrides.js');
  const { validateRemoteSliceOptions } = await import('../../dist/slicer/remote-slicer.js');
  assert.deepEqual(parseProcessOverrides({ layer_height: 0.28, wall_loops: 6, sparse_infill_density: ' 40 % ' }, 0.4),
    { layer_height: '0.28', wall_loops: '6', sparse_infill_density: '40%' });
  assert.deepEqual(parseProcessOverrides({ layer_height: 0.2 }, 0.4), { layer_height: '0.2' });
  assert.equal(parseProcessOverrides({}, 0.4), undefined);
  for (const bad of [{ layer_height: 0 }, { layer_height: 0.5 }, { layer_height: '0.2' }, { wall_loops: 2.5 }, { wall_loops: -1 },
    { sparse_infill_density: '15' }, { sparse_infill_density: '150%' }, { sparse_infill_density: 15 }]) {
    assert.throws(() => parseProcessOverrides(bad, 0.4), /layer_height|wall_loops|sparse_infill_density/, JSON.stringify(bad));
  }
  // The remote API slices the uploaded process preset, which carries the override.
  assert.doesNotThrow(() => validateRemoteSliceOptions({ processOverrides: { wall_loops: '3' } }));
});

test('support arguments are validated and written in Bambu Studio string forms', async () => {
  const { parseProcessOverrides, SUPPORT_TYPES } = await import('../../dist/slicer/process-overrides.js');
  assert.deepEqual(parseProcessOverrides({ enable_support: true, support_type: 'tree(auto)', support_threshold_angle: 35 }, 0.4),
    { enable_support: '1', support_type: 'tree(auto)', support_threshold_angle: '35' });
  assert.deepEqual(parseProcessOverrides({ enable_support: false }, 0.4), { enable_support: '0' });
  assert.deepEqual([...SUPPORT_TYPES], ['normal(auto)', 'tree(auto)', 'normal(manual)', 'tree(manual)']);
  for (const bad of [{ enable_support: 1 }, { enable_support: 'true' }, { support_type: 'tree' }, { support_type: 'organic' },
    { support_threshold_angle: 91 }, { support_threshold_angle: -1 }, { support_threshold_angle: 30.5 }]) {
    assert.throws(() => parseProcessOverrides(bad, 0.4), /enable_support|support_type|support_threshold_angle/, JSON.stringify(bad));
  }
});

// Files Bambu Studio 02.08.02.61 wrote itself (macOS CLI, 20 mm cube, Nov 6 2026): a project whose
// Metadata/custom_gcode_per_layer.xml holds a colour change at 0.6 mm and a pause at 1.0 mm (layer 5),
// and the CLI's own output after slice_stl added a pause before layer 8 (1.6 mm).
const STUDIO = (name) => new URL(`../fixtures/studio-02.08.02.61/${name}`, import.meta.url);
async function studioProject(f, plates = 1) {
  const designer = await JSZip.loadAsync(await fs.readFile(STUDIO('designer-colour-change-and-pause.3mf')));
  const zip = new JSZip();
  for (const [name, entry] of Object.entries(designer.files)) {
    // The fake CLI never reads the input; only the files this server reads before slicing are kept.
    if (entry.dir || /^Metadata\/(project_settings\.config|plate_\d+\.gcode(\.md5)?)$/.test(name)) continue;
    zip.file(name, await entry.async('nodebuffer'));
  }
  if (plates > 1) {
    const settings = await designer.file('Metadata/model_settings.config').async('string');
    const plate = /<plate>[\s\S]*?<\/plate>/.exec(settings)[0];
    zip.file('Metadata/model_settings.config', settings.replace(plate, plate + '\n  ' + plate.replace('key="plater_id" value="1"', 'key="plater_id" value="2"')));
  }
  // What the CLI writes: G-code for every plate it sliced, under that plate's number.
  const sliced = async (name, to) => {
    const output = await JSZip.loadAsync(await fs.readFile(STUDIO(name)));
    for (let n = 2; n <= plates; n++) output.file(`Metadata/plate_${n}.gcode`, await output.file('Metadata/plate_1.gcode').async('nodebuffer'));
    await fs.writeFile(to, await output.generateAsync({ type: 'nodebuffer' }));
  };
  const file = path.join(f.root, `designer-${plates}.3mf`);
  await fs.writeFile(file, await zip.generateAsync({ type: 'nodebuffer' }));
  await sliced('designer-colour-change-and-pause.3mf', f.capture + '.sliced.3mf');
  await sliced('paused-output.3mf', f.capture + '.paused.3mf');
  return file;
}
const customGcodes = async (f) => JSON.parse(await fs.readFile(f.capture + '.custom.json', 'utf8'));

test('a pause request keeps the colour change and pause Bambu Studio saved in the project', async t => {
  const f = await fixture(t);
  const input = await studioProject(f);
  await f.slice({ pauseAtLayers: [8], slicePlate: 1 }, undefined, input);
  const info = await customGcodes(f);
  assert.equal(info.mode, 'SingleExtruder');
  assert.deepEqual(info.gcodes.map(g => [g.type, Number(g.print_z.toFixed(4)), g.color]),
    [['ColorChange', 0.6, '#FF0000'], ['PausePrint', 1, ''], ['PausePrint', 1.6, '']]);
  assert.equal((await f.args())[(await f.args()).indexOf('--slice') + 1], '1');
});

test('without a pause request the CLI keeps the project\'s own custom G-codes, so none are passed', async t => {
  const f = await fixture(t);
  const input = await studioProject(f);
  await f.slice({}, undefined, input);
  assert.equal((await f.args()).includes('--load-custom-gcodes'), false);
});

test('pauses on a multi-plate project need one plate, or the other plates would lose their own', async t => {
  const f = await fixture(t);
  const input = await studioProject(f, 2);
  for (const options of [{ pauseAtLayers: [8] }, { pauseAtLayers: [8], slicePlate: 0 }]) {
    await assert.rejects(f.slice(options, undefined, input), /one plate at a time/);
    await assert.rejects(fs.access(f.capture), { code: 'ENOENT' }, 'refused before any slice');
  }
  // Plate 2 has no entries of its own in the project; only the requested pause is passed.
  await f.slice({ pauseAtLayers: [8], slicePlate: 2 }, undefined, input);
  assert.deepEqual((await customGcodes(f)).gcodes.map(g => [g.type, Number(g.print_z.toFixed(4))]), [['PausePrint', 1.6]]);
});

test('a project with several plates keeps its layout, and a plate that comes out empty is an error', async t => {
  const f = await fixture(t);
  const input = await studioProject(f, 2);
  const arrange = async () => { const a = await f.args(); return a[a.indexOf('--arrange') + 1]; };
  await f.slice({ slicePlate: 1 }, undefined, input);
  assert.equal(await arrange(), '0');
  await f.slice({ slicePlate: 0 }, undefined, input);
  assert.equal(await arrange(), '0');
  // The CLI can exit 0 with a project that lists its plates and holds no G-code for the one asked for.
  await fs.copyFile(input, f.capture + '.sliced.3mf');
  await assert.rejects(f.slice({ slicePlate: 2, bedType: 'cool_plate' }, undefined, input), /no G-code for plate 2/);
  // Nor may another plate's G-code pass for it.
  await fs.copyFile(STUDIO('designer-colour-change-and-pause.3mf'), f.capture + '.sliced.3mf');
  await assert.rejects(f.slice({ slicePlate: 2, bedType: 'textured_plate' }, undefined, input), /no G-code for plate 2/);
});

test('supertack_plate reaches the CLI as Bambu Studio\'s own "Supertack Plate" bed type', async t => {
  // curr_bed_type's enum key (Bambu Studio 02.08.02.61 PrintConfig.cpp:437-445). A real slice with it on Nov 6
  // wrote plate_1.json bed_type supertack_plate and heated the bed to the SuperTack temperature.
  for (const [bed, key] of [['supertack_plate', 'Supertack Plate'], ['engineering_plate', 'Engineering Plate']]) {
    const f = await fixture(t);
    await f.slice({ bedType: bed });
    assert.equal(JSON.parse(await fs.readFile(f.capture + '.process.json', 'utf8')).curr_bed_type, key);
  }
});

test('sliced 3MF XML escapes quoted compatibility lists before return and cache restore',async t=>{
  const {parseStringPromise}=await import('xml2js');
  const f=await fixture(t);
  const zip=new JSZip();
  zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
  zip.file('3D/3dmodel.model','<?xml version="1.0"?><model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources/><build/></model>');
  const original='"Bambu Lab X1 Carbon 0.4 nozzle";"A & B <printer>"';
  zip.file('Metadata/model_settings.config',`<?xml version="1.0"?><config>\n <object id="1">\n <metadata key="compatible_printers" value="${original}"/>\n <metadata key="name" value="Already &amp; valid"/>\n </object>\n</config>`);
  const gcode='M83\nG1 X1 Y1 E1\n';zip.file('Metadata/plate_1.gcode',gcode);
  await fs.writeFile(f.capture+'.sliced.3mf',await zip.generateAsync({type:'nodebuffer'}));
  for(let i=0;i<2;i++){
    const result=await f.slice();const produced=await JSZip.loadAsync(await fs.readFile(typeof result==='string'?result:result.path));
    for(const entry of Object.values(produced.files)){
      if(entry.dir)continue;const text=await entry.async('string');
      if(/\.(?:xml|model|rels)$/i.test(entry.name)||(/\.config$/i.test(entry.name)&&text.trimStart().startsWith('<'))){assert.doesNotThrow(()=>new SaxesParser().write(text).close(),entry.name);await assert.doesNotReject(parseStringPromise(text),entry.name);}
    }
    const settings=await parseStringPromise(await produced.file('Metadata/model_settings.config').async('string'));
    assert.equal(settings.config.object[0].metadata[0].$.value,original);
    assert.equal(settings.config.object[0].metadata[1].$.value,'Already & valid');
    assert.equal(await produced.file('Metadata/plate_1.gcode').async('string'),gcode);
  }
});

test('Prusa CLI loads print and filament INIs in order and writes same-name jobs separately',async t=>{
  const f=await fixture(t,'prusaslicer');
  const profile=path.join(f.root,'print.ini'),filament=path.join(f.root,'filament.ini');
  await fs.writeFile(profile,"perimeters = 5\nbinary_gcode = 1\nfilament_type = ABS\n");
  await fs.writeFile(filament,"filament_type = PLA\nnozzle_diameter = 0.4\nperimeter_speed = 105\n");
  await fs.writeFile(f.executable,"#!"+process.execPath+"\n"+
    "const fs=require('node:fs');const args=process.argv.slice(2);"+
    "fs.writeFileSync("+JSON.stringify(f.capture)+",JSON.stringify(args));"+
    "fs.writeFileSync(args[args.indexOf('--output')+1],'; generated by PrusaSlicer\\nM83\\nG1 X0 Y0\\n;TYPE:Ironing\\nG1 X9 Y0 E.1\\n');\n",{mode:0o755});
  const opts={loadFilaments:filament,processOverrides:{process_intent:JSON.stringify({goals:["smooth-top","shell-strength"],trial:"flat-60"})}};
  const first=await f.slice(opts,profile);
  const args=await f.args();
  assert.deepEqual(args.slice(3,7),["--load",profile,"--load",filament]);
  assert.ok(args.includes("--no-binary-gcode"));
  assert.equal(args[args.indexOf("--perimeters")+1],"5");
  assert.equal(args[args.indexOf("--perimeter-speed")+1],"80");
  const second=await f.slice(opts,profile);
  assert.notEqual(first,second);
  assert.equal(await fs.readFile(first,"utf8"),await fs.readFile(second,"utf8"));
  await assert.rejects(f.slice({loadFilaments:filament+";"+filament},profile),/one .ini/);
  await assert.rejects(f.slice({loadFilaments:"unsupported.json"},profile),/one .ini/);
});
