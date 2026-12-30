import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import JSZip from 'jszip';
import { inspectPrintFile } from '../../dist/safety/print-file.js';
import { trackedMkdtemp } from '../support/temp.mjs';

import { header, startup, job, mixedJob, mixedProject, tpuJob, tpuProject } from '../support/h3c.mjs';

async function inspect(text, project, model='h3c') {
  const dir=await trackedMkdtemp(path.join(os.tmpdir(),'bambu-h3c-'));
  const file=path.join(dir,project?'job.gcode.3mf':'job.gcode');
  if(project) {
    const zip=new JSZip();
    zip.file('Metadata/plate_1.gcode',text);
    zip.file('Metadata/project_settings.config',JSON.stringify(project));
    await fs.writeFile(file,await zip.generateAsync({type:'nodebuffer'}));
  } else await fs.writeFile(file,text);
  return inspectPrintFile(file,{model});
}

test('H3C binds hotend groups and variant temperatures to the selected plate, not project defaults',async()=>{
  const project={
    filament_nozzle_map:['1'],
    filament_extruder_variant:['Direct Drive Standard','Direct Drive High Flow','Direct Drive Standard','Direct Drive High Flow'],
    filament_self_index:['1','1','2','2'],
    nozzle_temperature_initial_layer:['220','230','220','230'],
  };
  const result=await inspect(job,project);
  const mixed=job.replace('filament_volume_map = 0,0','filament_volume_map = 0,1')
    .replace('Standard";"Direct Drive Standard','Standard";"Direct Drive High Flow')
    .replace('220,220','220,230');
  await assert.rejects(inspect(mixed,project),/flow/i);
  await assert.rejects(inspect(mixed),/flow/i);
  assert.deepEqual(result.nozzleDiameters,[0.4]);
  assert.deepEqual(result.nozzleFlows,['standard']);
  assert.deepEqual(result.usedFilamentPositions,[0,1]);
  assert.deepEqual(result.filamentNozzleIndices,[0,0]);
  assert.deepEqual(result.filamentNozzleGroups,[1,0]);
  assert.deepEqual(result.rackAutoFeedPositions,[0,1]);
  assert.equal(result.maxNozzleTemperature,240);
  assert.equal(result.maxBedTemperature,55);
  await assert.rejects(inspect(job.replace('220,220','230,220'),project),/contradict/i);
  await assert.rejects(inspect(job.replace('filament_nozzle_map = 1,0',''),project),/map/i);
});

test('H3C auto-feed requires matched selections in a sliced project starting in the machine block', async () => {
  assert.equal((await inspect(job)).rackAutoFeedPositions, undefined);
  for (const edit of [
    job.replace('M620 S0A','M620 S0'), job.replace('M621 S0A','M621 S0'),
    job.replace('M620 S0A','M620 S1A'), job.replace('M621 S0A','M621 S1A'),
    job.replace('\nT0\n','\nT1\n'), job.replace('\nT0\n','\n'), job.replace('\nT0\n','\nT0\nT0\n'),
  ]) {
    assert.equal((await inspect(edit, {})).rackAutoFeedPositions, undefined);
  }
  assert.deepEqual((await inspect(job.replace('M621 S1A','M621 S0A'), {})).rackAutoFeedPositions, [0]);
  for (const earlier of ['T1\nG1 X30 Y30 E9', 'M620 S1A\nT1\nM621 S0A', 'M620 S1A\nT1', 'M621 S1A']) {
    const before = job.replace('M104 I1', earlier + '\nM104 I1');
    assert.deepEqual((await inspect(before, {})).rackAutoFeedPositions, [0], earlier);
  }
  assert.equal((await inspect(job.replace('M620 S0A','T0\nM620 S0A'), {})).rackAutoFeedPositions, undefined);
  assert.deepEqual((await inspect(job + 'M620 S1A\nT1\nM621 S1A\n', {})).rackAutoFeedPositions, [0,1]);
});

test('H3C rejects incomplete and conflicting rack declarations',async()=>{
  for(const [from,to] of [
    ['filament_nozzle_map = 1,0','filament_nozzle_map = 1'],
    ['filament_nozzle_map = 1,0','filament_nozzle_map = 1,9'],
    ['physical_extruder_map = 0','physical_extruder_map = 1'],
    ['filament_map = 1,1','filament_map = 1,2'],
    ['nozzle_volume_type = Standard',''],
    ['filament_volume_map = 0,0','filament_volume_map = 0,1'],
    ['filament_volume_map = 0,0',''],
    ['Standard";"Direct Drive Standard','Standard";"Direct Drive High Flow'],
  ]) await assert.rejects(inspect(job.replace(from,to)),/map|extruder|flow/i,to);
  await assert.rejects(inspect(job+'; filament_nozzle_map = 0,1\n'),/contradict/i);
  for(const project of [
    {multi_nozzle_diameter_mode:'1'},
    {extruder_nozzle_count:['8']},
    {extruder_nozzle_diameter:[...Array(8).fill('0.4'),'0.6']},
    {extruder_nozzle_volume_type:[...Array(8).fill('Standard'),'High Flow']},
  ]) await assert.rejects(inspect(job,project),/uniform/i);
});

test('H3C verifies a mixed rack, outgoing and incoming flush diameters and every heater ceiling',async()=>{
  const result = await inspect(mixedJob,mixedProject);
  assert.deepEqual(result.filamentNozzles,[{diameter:0.4,flow:'standard'},{diameter:0.6,flow:'high_flow'}]);
  assert.deepEqual(result.nozzleDiameters,[0.4]);
  for (const [from,to] of [
    ['L0 H0.4','L0 H0.6'], ['L0 H0.6','L0 H0.4'], ['L0 H0.6','L0'],
    ['L0 H0.6 T240','L0 H0.6 T360'], ['L0 H0.6 T240 P220','L0 H0.6 T240 P270'],
    ['M104 I1 S220','M104 I1 S261'], ['filament_volume_map = 0,1','filament_volume_map = 0,0'],
    ['Direct Drive High Flow','Direct Drive Standard'], ['filament_diameter_map = 0.4;0.6','filament_diameter_map = 0.6;0.4'],
    ['nozzle_volume_type = Standard','nozzle_volume_type = Unknown'],
    ['extruder_nozzle_count = 2','extruder_nozzle_count = 1'], ['filament_nozzle_map = 0,1','filament_nozzle_map = 0,0'],
  ]) {
    assert.ok(mixedJob.includes(from),from);
    await assert.rejects(inspect(mixedJob.replace(from,to),mixedProject),/Print safety/,to);
  }
  for (const change of [
    {filament_nozzle_map:['0']}, {extruder_nozzle_volume_type:['High Flow','Standard']},
    {extruder_nozzle_diameter:['0.6','0.4']}, {multi_nozzle_diameter_mode:undefined},
    {filament_diameter_map:['0.4','0.4']}, {filament_volume_map:['0','0']}, {extruder_nozzle_slot:['8','0']},
  ]) await assert.rejects(inspect(mixedJob,{...mixedProject,...change}),/H3C/);
  await assert.rejects(inspect(mixedJob),/H3C/);
  await assert.rejects(inspect(mixedJob.replaceAll('0.6','0.2'),{
    ...mixedProject,filament_diameter_map:['0.4','0.2'],extruder_nozzle_diameter:['0.4','0.2']}),/unsupported H3C diameter/);
});

test('H3C reads a TPU285 hotend only from a plate sliced for it with 2.85 mm filament',async()=>{
  const result = await inspect(tpuJob,tpuProject);
  assert.deepEqual(result.filamentNozzles,[{diameter:0.4,flow:'standard'},{diameter:0.6,flow:'tpu285'}]);
  for (const [from,to] of [
    ['filament_diameter = 1.75,2.85','filament_diameter = 1.75,1.75'], ['; filament_diameter = 1.75,2.85\n',''],
    ['filament_volume_map = 0,4','filament_volume_map = 0,3'], ['filament_volume_map = 0,4','filament_volume_map = 0,0'],
    ['Direct Drive TPU285','Direct Drive Standard'], ['Standard,TPU285','Standard,TPU High Flow'],
  ]) {
    assert.ok(tpuJob.includes(from),from);
    await assert.rejects(inspect(tpuJob.replace(from,to),tpuProject),/H3C/,to);
  }
  // Studio's CLI writes this, and exits 0, when nothing asks for the TPU285 hotend: 2.85 mm filament on a Standard one.
  const unasked = '; filament_diameter = 2.85,2.85\n' + job.replaceAll('Direct Drive Standard','Direct Drive TPU285');
  await assert.rejects(inspect(unasked,{filament_extruder_variant:['Direct Drive TPU285','Direct Drive TPU285'],
    filament_self_index:['1','2'], nozzle_temperature_initial_layer:['220','220']}),/contradict/);
});

test('H3C checks the filament size and material in both directions, including the non-TPU285 tool',async()=>{
  const firstOnly = tpuJob.split('M104 I1 S220')[0].replace('PLA;TPU','TPU;TPU').replace('1.75,2.85','2.85,2.85');
  await assert.rejects(inspect(firstOnly,{...tpuProject,filament_type:['TPU','TPU'],filament_diameter:['2.85','2.85']}),/diameter|2\.85/);
  await assert.rejects(inspect(tpuJob,{...tpuProject,filament_diameter:['1.75','1.75']}),/diameter/);
  await assert.rejects(inspect(tpuJob.replace('PLA;TPU','PLA;PLA'),{...tpuProject,filament_type:['PLA','PLA']}),/TPU/);
  for (const size of ['Infinity','NaN','0','-2.85','']) {
    await assert.rejects(inspect(tpuJob.replace('1.75,2.85','1.75,'+size),{...tpuProject,filament_diameter:['1.75',size]}),/diameter|2\.85/);
  }
  await assert.rejects(inspect('; filament_diameter = 2.85,1.75\n'+job),/diameter|2\.85/);
  await assert.rejects(inspect(job,{filament_diameter:['1.75','2.85']}),/diameter|2\.85/);
  await assert.doesNotReject(inspect(job));
  await assert.doesNotReject(inspect('; filament_diameter = 1.75,1.75\n'+job));
});

test('H3C does not accept a 0.2 mm TPU285 nozzle, even on a uniform rack',async()=>{
  const uniform = '; filament_diameter = 2.85,2.85\n' + job.replace('PLA;PLA','TPU;TPU')
    .replaceAll('Standard','TPU285').replace('filament_volume_map = 0,0','filament_volume_map = 4,4');
  await assert.doesNotReject(inspect(uniform));
  await assert.rejects(inspect(uniform.replace('nozzle_diameter = 0.4','nozzle_diameter = 0.2').replaceAll('H0.4','H0.2')),/TPU285|diameter/);
});

test('H3C accepts an empty selected diameter list only for a uniform size with a complete flow map',async()=>{
  const project = {...mixedProject, multi_nozzle_diameter_mode:undefined, extruder_nozzle_diameter:['0.4','0.4'],
    filament_diameter_map:['0.4','0.4']};
  const text = mixedJob.replace('; multi_nozzle_diameter_mode = 1\n','')
    .replace('filament_diameter_map = 0.4;0.6','filament_diameter_map = ;')
    .replace('extruder_nozzle_diameter = 0.4,0.6','extruder_nozzle_diameter = 0.4,0.4')
    .replace('L0 H0.6','L0 H0.4');
  assert.deepEqual((await inspect(text,project)).filamentNozzles,
    [{diameter:0.4,flow:'standard'},{diameter:0.4,flow:'high_flow'}]);
  await assert.rejects(inspect(text.replace('filament_diameter_map = ;','filament_diameter_map = ;0.4'),project),/diameter map/);
  await assert.rejects(inspect(text,{...project,filament_volume_map:['0','0']}),/filament_volume_map/);
});

test('H3C setup, probing and hotend changes retain independent heater and filament checks',async()=>{
  assert.equal((await inspect(job)).maxNozzleTemperature,240);
  for(const [from,to] of [
    ['M650.1 S0','M650.1 S2'], ['M650.1 S0','M650.1 S0\nM650.1 S1'],
    ['G34 M4','G34 M4 M104 S400'], ['SYNC R0','SYNC R1'], ['M190 D55','M190 D121'],
    ['G37.3','G37.3 T400'], ['G37.2 R','G37.2 R1'], ['A57 B52','A57 B51'], ['H0.4','H0.6'],
    ['H180','H181'], ['T140','T141'], ['U140','U141'], ['Q1','Q2'], ['J1','J2'],
    ['I0 S140','I1 S140'], ['S140 A L2','S140 A L1'], ['S140 A L2','S141 A L2'],
    ['S0 T1','S1 T1'], ['S0 G','S1 G'], ['I1 S220','I2 S220'], ['I1 S220','I1 S261'],
    ['N0 W','N1 W'], ['N0 W','N-0 W'], ['N0 W','N0.0 W'], ['N0 W','N0 W C'], ['N0 W','N0 W1'], ['N0 C','N0 C1'],
    ['I0 S0 N0 C','I0 S261 N0 C'], ['T240 P220','T261 P220'],
  ]) await assert.rejects(inspect(job.replace(from,to)),/temperature|target|parameter|position|unsupported|contradict|nozzle|limit/i,to);
});

// Studio 02.09.02.65 WipeTower.cpp format_line_M109, written where two neighbouring prime tower layers differ in material.
test('H3C accepts the prime tower interface wait only for the filament that is printing',async()=>{
  const enter=' ;Wipe tower interface layer enter\n', wait='M109 I1 S240 N0'+enter;
  assert.equal((await inspect(job+wait+'M104 I1 S220 N0 C ;Wipe tower interface layer leave restore\n')).maxNozzleTemperature,240);
  assert.equal((await inspect(job+wait.replace('S240','S255'))).maxNozzleTemperature,255);
  for(const change of ['M109 I0 S240 N0','M109 I2 S240 N0','M109 I1 S261 N0','M109 I1 S400 N0','M109 I1 N0','M109 I1 S240',
    'M109 I1 S240 N1','M109 I1 S240 N-0','M109 I1 S240 N0.0','M109 I1 S240 N0 W','M109 I1 S240 N0 C','M109 I1 S240 N0 T0',
    'M109 I1 R240 N0','M109 I1 S240 R240 N0','M109 I S240 N0'])
    await assert.rejects(inspect(job+change+enter),/unsupported|position|temperature|limit|parameter/i,change);
  await assert.rejects(inspect(header+'M109 I1 S240 N0'+enter),/unsupported/i,'no filament is selected yet');
  await assert.rejects(inspect(header.replace('H3C','P1S')+wait,undefined,'p1s'),/unsupported|parameter/i);
});

test('H3C startup forms cannot be replayed after deposition, outside the block or on another printer',async()=>{
  for(const prefix of ['; EXECUTABLE_BLOCK_START\n','; LAYER_CHANGE\n','G1 X2 Y3 E1\n'])
    await assert.rejects(inspect(header+prefix+startup),/unsupported|multiple/i);
  for(const command of ['G34 M7','G34 M6 F84000 D1','M650.1 S0','G37 O2 M2 T140 U140 H180 Q1','M104 I0 S140','M104 T0 S225 N0 W','M190 D55','SYNC R0 T600'])
    await assert.rejects(inspect(job+command+'\n'),/unsupported/i,command);
  const other=header.replace('H3C','P1S');
  for(const command of ['G34 M7','M104 S0 G','G34 M4','M104 I1 S220 N0 W','G37 O2 M2 T140 U140 H180 Q1'])
    await assert.rejects(inspect(other+command+'\n',undefined,'p1s'),/unsupported|multiple|parameter/i,command);
});

test('H3C accepts only the exact G34 M7 self-test in startup',async()=>{
  const marker='G34 M6 F84000 D1';
  assert.ok(job.includes(marker));
  const withCommand=cmd=>job.replace(marker,cmd+'\n'+marker);
  for(const ok of ['G34 M7','G34 M7 ; brake hall sensor selfcheck','G34\tM7'])
    await inspect(withCommand(ok));
  await assert.rejects(inspect(header+'G34 M7\n'+startup),/multiple commands/i,'before executable startup');
  for(const cmd of ['G34 M7 G1 X1','G34 M7 M104 S250','G34 M7 D1','G34 M7.0','G34 M70','G34 m7'])
    await assert.rejects(inspect(withCommand(cmd)),/multiple commands/i,cmd);
});
