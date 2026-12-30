import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const distDir = process.env.SLICE_TEST_DIST
  ? path.resolve(process.env.SLICE_TEST_DIST)
  : path.resolve(path.dirname(new URL(import.meta.url).pathname), '../dist');

const {
  sliceCacheKey,
  restoreSlice,
  keepSlice,
  cachedSliceOrMiss,
  cacheMissResult,
  recipeOnlyResult,
  recordRemoteSliceRecipe,
} = await import(pathToFileURL(path.join(distDir, 'slicer/slice-cache.js')).href);
const { validateRemoteSliceOptions } = await import(
  pathToFileURL(path.join(distDir, 'slicer/remote-slicer.js')).href
);

async function makeTempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeExec(filePath, content) {
  await fs.writeFile(filePath, content, { mode: 0o755 });
}

test('recipe_only probe, SLICE_CACHE=off, unwritable cache, and eviction preserve identical local slice_recipe', async () => {
  const root = await makeTempDir('bambu-slice-recipe-');
  const prevCache = process.env.SLICE_CACHE;
  const prevDir = process.env.SLICE_CACHE_DIR;
  const prevEntries = process.env.SLICE_CACHE_ENTRIES;
  try {
    const cacheDir = path.join(root, 'cache');
    process.env.SLICE_CACHE = 'on';
    process.env.SLICE_CACHE_DIR = cacheDir;
    process.env.SLICE_CACHE_ENTRIES = '1';

    // Non-script native-like stub binary (no #! header)
    const bin = path.join(root, 'slicer-bin');
    await writeExec(bin, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 1, 2, 3, 4]));
    const stlA = path.join(root, 'alpha.stl');
    const stlACopy = path.join(root, 'renamed-copy.stl');
    const stlB = path.join(root, 'beta.stl');
    await fs.writeFile(stlA, 'solid a\nendsolid a\n');
    await fs.writeFile(stlACopy, 'solid a\nendsolid a\n');
    await fs.writeFile(stlB, 'solid b\nendsolid b\n');
    const profile = path.join(root, 'process.json');
    await fs.writeFile(profile, JSON.stringify({ layer_height: '0.20' }));

    const makeRun = (input, outDir) => ({
      command: bin,
      args: ['--slice', '0', '--outputdir', outDir, '--export-3mf', 'out.3mf', '--load-settings', profile, input],
      outputs: [path.join(outDir, 'out.3mf')],
      locations: [outDir],
    });

    // 1. recipe_only: true resolves recipe and throws SliceCacheMiss without writing cache.
    const probeOnly = { only: true };
    const missed = await cachedSliceOrMiss(sliceCacheKey(makeRun(stlA, path.join(root, 'out1')), probeOnly));
    assert.equal(missed, undefined);
    assert.ok(probeOnly.result);
    assert.match(probeOnly.result.sha256, /^[0-9a-f]{64}$/);
    assert.equal(probeOnly.result.scope, 'local');
    assert.equal(recipeOnlyResult(probeOnly.result).structuredContent.slice_recipe.sha256, probeOnly.result.sha256);

    // 2. Identical bytes at a different source path produce the exact same recipe sha256.
    const probeCopy = { only: true };
    await cachedSliceOrMiss(sliceCacheKey(makeRun(stlACopy, path.join(root, 'out2')), probeCopy));
    assert.equal(probeCopy.result?.sha256, probeOnly.result.sha256);

    // 3. Normal slice + keepSlice + eviction by B -> cache_miss still carries identical slice_recipe.
    const outA = path.join(root, 'outA');
    await fs.mkdir(outA, { recursive: true });
    await fs.writeFile(path.join(outA, 'out.3mf'), 'sliced-a');
    const probeNormal = { only: false };
    const keyA = await sliceCacheKey(makeRun(stlA, outA), probeNormal);
    assert.equal(keyA, probeOnly.result.sha256);
    assert.deepEqual(probeNormal.result, probeOnly.result);
    await keepSlice(keyA, makeRun(stlA, outA));

    // Evict A by caching B with SLICE_CACHE_ENTRIES=1
    const outB = path.join(root, 'outB');
    await fs.mkdir(outB, { recursive: true });
    await fs.writeFile(path.join(outB, 'out.3mf'), 'sliced-b');
    const keyB = await sliceCacheKey(makeRun(stlB, outB), { only: false });
    assert.notEqual(keyB, keyA);
    await keepSlice(keyB, makeRun(stlB, outB));

    const outA2 = path.join(root, 'outA2');
    const probeAfterEvict = { only: false };
    const keyAfterEvict = await sliceCacheKey(makeRun(stlA, outA2), probeAfterEvict);
    assert.equal(keyAfterEvict, keyA);
    assert.equal(await restoreSlice(keyAfterEvict, makeRun(stlA, outA2)), false);
    const missPayload = cacheMissResult(probeAfterEvict.result);
    assert.equal(missPayload.structuredContent.cache_miss, true);
    assert.equal(missPayload.structuredContent.slice_recipe?.sha256, probeOnly.result.sha256);

    // 4. SLICE_CACHE=off still computes exact same recipe, returns undefined cacheKey, does not populate cache.
    process.env.SLICE_CACHE = 'off';
    const disabledDir = path.join(root, 'disabled-cache');
    process.env.SLICE_CACHE_DIR = disabledDir;
    const probeOff = { only: false };
    const keyOff = await sliceCacheKey(makeRun(stlA, path.join(root, 'outOff')), probeOff);
    assert.equal(keyOff, undefined);
    assert.deepEqual(probeOff.result, probeOnly.result);
    await assert.rejects(() => fs.stat(disabledDir));

    // 5. In-place profile edit changes recipe sha256.
    await fs.writeFile(profile, JSON.stringify({ layer_height: '0.16' }));
    const probeEdited = { only: true };
    await cachedSliceOrMiss(sliceCacheKey(makeRun(stlA, path.join(root, 'outEdit')), probeEdited));
    assert.notEqual(probeEdited.result?.sha256, probeOnly.result.sha256);

    // 6. Changing postprocessing extra (e.g. pauseAtLayers) changes recipe sha256 on first pass.
    const probePause5 = { only: true, extra: { pauseAtLayers: [5] } };
    const probePause10 = { only: true, extra: { pauseAtLayers: [10] } };
    await cachedSliceOrMiss(sliceCacheKey(makeRun(stlA, path.join(root, 'outP1')), probePause5));
    await cachedSliceOrMiss(sliceCacheKey(makeRun(stlA, path.join(root, 'outP2')), probePause10));
    assert.notEqual(probePause5.result?.sha256, probePause10.result?.sha256);
    assert.notEqual(probePause5.result?.sha256, probeEdited.result?.sha256);
  } finally {
    if (prevCache === undefined) delete process.env.SLICE_CACHE; else process.env.SLICE_CACHE = prevCache;
    if (prevDir === undefined) delete process.env.SLICE_CACHE_DIR; else process.env.SLICE_CACHE_DIR = prevDir;
    if (prevEntries === undefined) delete process.env.SLICE_CACHE_ENTRIES; else process.env.SLICE_CACHE_ENTRIES = prevEntries;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('wrapper script policy: pure exec binary is local; all non-pure/launcher/unresolved/execute-only forms are session (never undefined, never cached)', async () => {
  const root = await makeTempDir('bambu-slice-wrapper-');
  const prevCache = process.env.SLICE_CACHE;
  const prevDir = process.env.SLICE_CACHE_DIR;
  try {
    process.env.SLICE_CACHE = 'on';
    process.env.SLICE_CACHE_DIR = path.join(root, 'cache');
    const realBin = path.join(root, 'real-slicer');
    await writeExec(realBin, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 1]));
    const stl = path.join(root, 'part.stl');
    await fs.writeFile(stl, 'solid p\nendsolid p\n');

    // 1. Pure `exec "<real-binary>" "$@"` -> scope: "local", hashes target binary, invalidates on update.
    const pureWrapper = path.join(root, 'pure-wrapper.sh');
    await writeExec(pureWrapper, `#!/bin/sh\n# pure linux wrapper\nexec "${realBin}" "$@"\n`);
    const runPure = { command: pureWrapper, args: ['--slice', '0', stl], outputs: [path.join(root, 'o.3mf')] };
    const probe1 = { only: false };
    const key1 = await sliceCacheKey(runPure, probe1);
    assert.ok(key1);
    assert.equal(probe1.result?.scope, 'local');

    await writeExec(realBin, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 2, 99]));
    const probe2 = { only: false };
    const key2 = await sliceCacheKey(runPure, probe2);
    assert.ok(key2);
    assert.equal(probe2.result?.scope, 'local');
    assert.notEqual(key2, key1);
    assert.notEqual(probe2.result?.sha256, probe1.result?.sha256);

    // 2. All non-pure / interpreter / launcher / unresolved-target forms -> scope: "session", cacheKey: undefined, deterministic sha256!
    const sessionLaunchers = [
      ['opaque-var.sh', `#!/bin/sh\nexec "$DYNAMIC_SLICER" "$@"\n`],
      ['cd-relative.sh', `#!/bin/sh\ncd /nonexistent-dir\nexec ./missing-slicer "$@"\n`],
      ['missing-target.sh', `#!/bin/sh\nexec "/nonexistent/path/to/slicer" "$@"\n`],
      ['env-wrapper.sh', `#!/bin/sh\nexec /usr/bin/env "${realBin}" "$@"\n`],
      ['node-wrapper.sh', `#!/bin/sh\nexec "${process.execPath}" "${path.join(root, 'stub.mjs')}" "$@"\n`],
      ['sh-wrapper.sh', `#!/bin/sh\nexec /bin/sh "${pureWrapper}" "$@"\n`],
      ['if-wrapper.sh', `#!/bin/sh\nif true; then :; fi\nexec "${realBin}" "$@"\n`],
      ['source-wrapper.sh', `#!/bin/sh\n. "${path.join(root, 'env.sh')}"\nexec "${realBin}" "$@"\n`],
      ['logging-wrapper.sh', `#!/bin/sh\necho run >> "$LOG_FILE"\nexec "${realBin}" "$@"\n`],
      ['flatpak-wrapper.sh', `#!/bin/sh\nexec flatpak run com.bambulab.BambuStudio "$@"\n`],
    ];
    for (const [name, content] of sessionLaunchers) {
      const script = path.join(root, name);
      await writeExec(script, content);
      const pA = { only: false };
      const pB = { only: true };
      const kA = await sliceCacheKey({ command: script, args: ['--slice', '0', stl], outputs: [path.join(root, `${name}.3mf`)] }, pA);
      await cachedSliceOrMiss(sliceCacheKey({ command: script, args: ['--slice', '0', stl], outputs: [path.join(root, `${name}2.3mf`)] }, pB));
      assert.equal(kA, undefined, `${name} must not be cached on disk`);
      assert.equal(pA.result?.scope, 'session', `${name} must have scope "session"`);
      assert.match(pA.result?.sha256 ?? '', /^[0-9a-f]{64}$/, `${name} must return a valid recipe sha256`);
      assert.equal(pA.result?.sha256, pB.result?.sha256, `${name} must be deterministic across calls`);
    }

    // 3. Execute-only binary (chmod 0o111) -> scope: "session", never undefined!
    const execOnly = path.join(root, 'exec-only-bin');
    await fs.writeFile(execOnly, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 7, 7]));
    await fs.chmod(execOnly, 0o111);
    try {
      const pExec = { only: false };
      const kExec = await sliceCacheKey({ command: execOnly, args: ['--slice', '0', stl], outputs: [path.join(root, 'eo.3mf')] }, pExec);
      assert.equal(kExec, undefined);
      assert.equal(pExec.result?.scope, 'session');
      assert.match(pExec.result?.sha256 ?? '', /^[0-9a-f]{64}$/);
    } finally {
      await fs.chmod(execOnly, 0o755);
    }

    // 4. Mid-slice profile edit race (#7): keepSlice refuses to save if profile changed while slicing.
    const raceProfile = path.join(root, 'race.ini');
    await fs.writeFile(raceProfile, 'layer_height = 0.2\n');
    const outRace = path.join(root, 'race.3mf');
    await fs.writeFile(outRace, 'sliced-output');
    const raceRun = { command: realBin, args: ['--load', raceProfile, '--output', outRace, stl], outputs: [outRace] };
    const raceKey = await sliceCacheKey(raceRun, { only: false });
    assert.ok(raceKey);
    await fs.writeFile(raceProfile, 'layer_height = 0.3\n');
    await keepSlice(raceKey, raceRun);
    assert.equal(await restoreSlice(raceKey, { ...raceRun, outputs: [path.join(root, 'race2.3mf')] }), false);
  } finally {
    if (prevCache === undefined) delete process.env.SLICE_CACHE; else process.env.SLICE_CACHE = prevCache;
    if (prevDir === undefined) delete process.env.SLICE_CACHE_DIR; else process.env.SLICE_CACHE_DIR = prevDir;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('controlled staged --datadir (Orca BBL.opc) normalizes temp dir names, detects edits, and rejects symlinks / uncontrolled dirs', async () => {
  const root = await makeTempDir('bambu-slice-datadir-');
  const prevCache = process.env.SLICE_CACHE;
  try {
    process.env.SLICE_CACHE = 'on';
    const bin = path.join(root, 'orca-bin');
    await writeExec(bin, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 9, 9]));
    const stl = path.join(root, 'part.stl');
    await fs.writeFile(stl, 'solid p\nendsolid p\n');

    const stage1 = path.join(root, 'orca-cli-rand111');
    const stage2 = path.join(root, 'orca-cli-rand999');
    for (const dir of [stage1, stage2]) {
      await fs.mkdir(path.join(dir, 'user', 'default', 'process'), { recursive: true });
      await fs.writeFile(path.join(dir, 'user', 'default', 'process', 'p.json'), '{"layer_height":"0.2"}');
    }

    const run1 = { command: bin, args: ['--datadir', stage1, stl], outputs: [path.join(root, 'o1.3mf')], stagedDirs: [stage1] };
    const run2 = { command: bin, args: ['--datadir', stage2, stl], outputs: [path.join(root, 'o2.3mf')], stagedDirs: [stage2] };
    const p1 = { only: false };
    const p2 = { only: false };
    const k1 = await sliceCacheKey(run1, p1);
    const k2 = await sliceCacheKey(run2, p2);
    assert.ok(k1);
    assert.equal(k1, k2);
    assert.equal(p1.result?.scope, 'local');
    assert.equal(p1.result?.sha256, p2.result?.sha256);

    // Editing a file inside staged dir changes the recipe sha256.
    await fs.writeFile(path.join(stage2, 'user', 'default', 'process', 'p.json'), '{"layer_height":"0.12"}');
    const p3 = { only: false };
    const k3 = await sliceCacheKey(run2, p3);
    assert.notEqual(k3, k1);

    // Uncontrolled directory (not in stagedDirs) is never scanned.
    const pUncontrolled = { only: false };
    const kUncontrolled = await sliceCacheKey({ command: bin, args: ['--datadir', stage1, stl], outputs: [path.join(root, 'o3.3mf')] }, pUncontrolled);
    assert.equal(kUncontrolled, undefined);
    assert.equal(pUncontrolled.result, undefined);

    // Symlink inside staged dir is rejected (fail-closed).
    await fs.symlink(stl, path.join(stage1, 'evil-link.json'));
    const pLink = { only: false };
    const kLink = await sliceCacheKey(run1, pLink);
    assert.equal(kLink, undefined);
    assert.equal(pLink.result, undefined);
  } finally {
    if (prevCache === undefined) delete process.env.SLICE_CACHE; else process.env.SLICE_CACHE = prevCache;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('remote orca-slicer-api ignores internal options and records deterministic session recipe without HTTP POST', async () => {
  const root = await makeTempDir('bambu-slice-remote-');
  try {
    // validateRemoteSliceOptions must ignore internal probe, cacheOnly, insertMaps.
    assert.equal(validateRemoteSliceOptions({ slicePlate: 1, cacheOnly: true, insertMaps: true, probe: { only: true } }), 1);

    const stlA = path.join(root, 'a.stl');
    const stlB = path.join(root, 'b-same.stl');
    const machine = path.join(root, 'machine.json');
    const proc = path.join(root, 'process.json');
    const filament = path.join(root, 'filament.json');
    await fs.writeFile(stlA, 'solid r\nendsolid r\n');
    await fs.writeFile(stlB, 'solid r\nendsolid r\n');
    await fs.writeFile(machine, '{"printer_model":"P1S"}');
    await fs.writeFile(proc, '{"layer_height":"0.2"}');
    await fs.writeFile(filament, '{"filament_type":["PLA"]}');

    const p1 = { only: true };
    const p2 = { only: true };
    await recordRemoteSliceRecipe(p1, {
      endpoint: 'https://slicer.example.com/api',
      inputPath: stlA,
      machinePath: machine,
      processPath: proc,
      filamentPaths: [filament],
      options: { slicePlate: 1, bedType: 'textured_plate' },
    });
    await recordRemoteSliceRecipe(p2, {
      endpoint: 'https://slicer.example.com/api',
      inputPath: stlB,
      machinePath: machine,
      processPath: proc,
      filamentPaths: [filament],
      options: { slicePlate: 1, bedType: 'textured_plate' },
    });
    assert.equal(p1.result?.scope, 'session');
    assert.match(p1.result?.sha256 ?? '', /^[0-9a-f]{64}$/);
    assert.equal(p1.result?.sha256, p2.result?.sha256);

    // Editing remote process profile changes recipe sha256.
    await fs.writeFile(proc, '{"layer_height":"0.16"}');
    const p3 = { only: true };
    await recordRemoteSliceRecipe(p3, {
      endpoint: 'https://slicer.example.com/api',
      inputPath: stlA,
      machinePath: machine,
      processPath: proc,
      filamentPaths: [filament],
      options: { slicePlate: 1, bedType: 'textured_plate' },
    });
    assert.notEqual(p3.result?.sha256, p1.result?.sha256);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('STLManipulator end-to-end: recipe_only never launches slicer, matches fresh/cached/SLICE_CACHE=off/unwritable cache, and remote recipe_only makes 0 HTTP requests', async () => {
  const { STLManipulator } = await import(pathToFileURL(path.join(distDir, 'stl/stl-manipulator.js')).href);
  const root = await makeTempDir('bambu-stl-e2e-');
  const prevCache = process.env.SLICE_CACHE;
  const prevDir = process.env.SLICE_CACHE_DIR;
  const prevUrl = process.env.SLICER_API_URL;
  const prevProfiles = process.env.BAMBU_PROFILES_ROOT;
  try {
    const cacheDir = path.join(root, 'cache');
    process.env.SLICE_CACHE = 'on';
    process.env.SLICE_CACHE_DIR = cacheDir;

    // Stub slicer (non-#! wrapper? No, wrapper script calling node stub or direct script!
    // Use a shell wrapper calling node so we test wrapper + real execution!)
    const launchLog = path.join(root, 'launches.log');
    const stubJs = path.join(root, 'stub-slicer.mjs');
    await fs.writeFile(stubJs, `
      import fs from 'node:fs';
      import path from 'node:path';
      fs.appendFileSync(${JSON.stringify(launchLog)}, 'run\\n');
      const args = process.argv.slice(2);
      const outIdx = args.indexOf('--output');
      if (outIdx >= 0 && args[outIdx + 1]) {
        fs.mkdirSync(path.dirname(args[outIdx + 1]), { recursive: true });
        fs.writeFileSync(args[outIdx + 1], '; generated gcode\\nG28\\n');
      }
    `);
    // Direct exec wrapper pointing to node binary is resolvable (scope: "local"),
    // wait: node binary is realpath-resolvable, and stubJs is passed as an arg in the wrapper ->
    // Wait: exec "/.../node" "/.../stub.mjs" "$@" hashes node binary too!
    const stubSlicer = path.join(root, 'stub-slicer.sh');
    await writeExec(stubSlicer, `#!/bin/sh\nexec "${process.execPath}" "${stubJs}" "$@"\n`);

    const stl = path.join(root, 'cube.stl');
    await fs.writeFile(stl, 'solid cube\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid cube\n');
    const ini = path.join(root, 'prusa.ini');
    await fs.writeFile(ini, 'layer_height = 0.2\n');

    const manip = new STLManipulator(path.join(root, 'tmp'));

    // 1. recipe_only: true -> 0 slicer launches, returns deterministic session slice_recipe (node script wrapper is session-scoped)
    const probeRecipe = { only: true };
    const missed = await cachedSliceOrMiss(manip.sliceSTLWithResult(stl, 'prusaslicer', stubSlicer, ini, undefined, undefined, { probe: probeRecipe }));
    assert.equal(missed, undefined);
    assert.ok(probeRecipe.result);
    assert.equal(probeRecipe.result.scope, 'session');
    await assert.rejects(() => fs.stat(launchLog), 'recipe_only must never launch the slicer');

    // 2. Fresh slice -> 1 launch, exact same slice_recipe (not cached on disk because session-scoped)
    const probeFresh = { only: false };
    const fresh = await manip.sliceSTLWithResult(stl, 'prusaslicer', stubSlicer, ini, undefined, undefined, { probe: probeFresh });
    assert.ok(fresh.path);
    assert.deepEqual(probeFresh.result, probeRecipe.result);
    assert.equal((await fs.readFile(launchLog, 'utf8')).trim().split('\n').length, 1);

    // 3. Second slice with session-scoped interpreter wrapper -> runs slicer (2 launches, never stale disk cache), exact same slice_recipe
    const probeSecond = { only: false };
    const second = await manip.sliceSTLWithResult(stl, 'prusaslicer', stubSlicer, ini, undefined, undefined, { probe: probeSecond });
    assert.ok(second.path);
    assert.deepEqual(probeSecond.result, probeRecipe.result);
    assert.equal((await fs.readFile(launchLog, 'utf8')).trim().split('\n').length, 2);

    // 4. SLICE_CACHE=off -> runs slicer (3 launches) and still returns exact same slice_recipe
    process.env.SLICE_CACHE = 'off';
    const probeOff = { only: false };
    const offOut = await manip.sliceSTLWithResult(stl, 'prusaslicer', stubSlicer, ini, undefined, undefined, { probe: probeOff });
    assert.ok(offOut.path);
    assert.deepEqual(probeOff.result, probeRecipe.result);
    assert.equal((await fs.readFile(launchLog, 'utf8')).trim().split('\n').length, 3);

    // 5. Unwritable cache dir (a regular file where cache dir should be) -> still succeeds & returns exact same slice_recipe
    const unwritable = path.join(root, 'not-a-dir');
    await fs.writeFile(unwritable, 'block');
    process.env.SLICE_CACHE = 'on';
    process.env.SLICE_CACHE_DIR = unwritable;
    const probeUnwritable = { only: false };
    const unwritableOut = await manip.sliceSTLWithResult(stl, 'prusaslicer', stubSlicer, ini, undefined, undefined, { probe: probeUnwritable });
    assert.ok(unwritableOut.path);
    assert.deepEqual(probeUnwritable.result, probeRecipe.result);

    // 6. Remote orca-slicer-api with recipe_only: true -> records session recipe BEFORE POST (0 HTTP requests!)
    const fakeProfiles = path.join(root, 'profiles');
    const bblRoot = path.join(fakeProfiles, 'BBL');
    await fs.mkdir(path.join(bblRoot, 'machine'), { recursive: true });
    await fs.mkdir(path.join(bblRoot, 'process'), { recursive: true });
    await fs.mkdir(path.join(bblRoot, 'filament'), { recursive: true });
    const machFile = path.join(bblRoot, 'machine', 'Bambu Lab P1S 0.4 nozzle.json');
    const procFile = path.join(bblRoot, 'process', '0.20mm Standard @BBL X1C.json');
    const filaFile = path.join(bblRoot, 'filament', 'Generic PLA @BBL X1C.json');
    await fs.writeFile(path.join(bblRoot, 'cli_config.json'), JSON.stringify({ printer: { 'Bambu Lab P1S': { machine_limits: { cli_safe_speed_x: '500' } } } }));
    await fs.writeFile(machFile, JSON.stringify({ type: 'machine', name: 'Bambu Lab P1S 0.4 nozzle', printer_model: 'Bambu Lab P1S', nozzle_diameter: ['0.4'] }));
    await fs.writeFile(procFile, JSON.stringify({ type: 'process', name: '0.20mm Standard @BBL X1C', layer_height: '0.2', curr_bed_type: 'Textured PEI Plate' }));
    await fs.writeFile(filaFile, JSON.stringify({ type: 'filament', name: 'Generic PLA @BBL X1C', filament_type: ['PLA'], filament_colour: ['#FFFFFF'] }));
    process.env.BAMBU_PROFILES_ROOT = fakeProfiles;
    process.env.SLICER_API_URL = 'http://127.0.0.1:1/unreachable-remote-slicer';

    const probeRemote = { only: true };
    const remoteMissed = await cachedSliceOrMiss(manip.sliceSTLWithResult(
      stl, 'orca-slicer-api', '', procFile, undefined, 'Bambu Lab P1S 0.4 nozzle',
      { loadFilaments: filaFile, slicePlate: 1, probe: probeRemote },
    ));
    assert.equal(remoteMissed, undefined);
    assert.ok(probeRemote.result);
    assert.equal(probeRemote.result.scope, 'session');
    assert.match(probeRemote.result.sha256, /^[0-9a-f]{64}$/);
  } finally {
    if (prevCache === undefined) delete process.env.SLICE_CACHE; else process.env.SLICE_CACHE = prevCache;
    if (prevDir === undefined) delete process.env.SLICE_CACHE_DIR; else process.env.SLICE_CACHE_DIR = prevDir;
    if (prevUrl === undefined) delete process.env.SLICER_API_URL; else process.env.SLICER_API_URL = prevUrl;
    if (prevProfiles === undefined) delete process.env.BAMBU_PROFILES_ROOT; else process.env.BAMBU_PROFILES_ROOT = prevProfiles;
    await fs.rm(root, { recursive: true, force: true });
  }
});
test('wrapper recipes only persist for literal exec with exact argument forwarding', async t => {
  const root = await makeTempDir('slice-forward-');
  t.after(() => fs.rm(root, {recursive:true, force:true}));
  const bin=path.join(root,'slicer');
  const stl=path.join(root,'geometry.stl');
  await fs.writeFile(stl,'solid p\nendsolid p\n');
  const elf=Buffer.from([127,69,76,70,0,0,1]);
  await writeExec(bin,elf);
  await writeExec(path.join(root,'python3.12'),elf);
  for (const [name,shell,recipe] of [
    ['dropped','/bin/sh','"'+bin+'"'],
    ['joined','/bin/sh','"'+bin+'" "$*"'],
    ['unquoted','/bin/sh','"'+bin+'" $@'],
    ['relative','/bin/sh','./slicer "$@"'],
    ['foreign','/usr/bin/python3','"'+bin+'" "$@"'],
    ['interpreter','/bin/sh','"'+path.join(root,'python3.12')+'" "$@"'],
  ]) {
    const wrapper=path.join(root,name+'.sh');
    await writeExec(wrapper,'#!'+shell+'\nexec '+recipe+'\n');
    const probe={only:false};
    const key=await sliceCacheKey({command:wrapper,args:['--slice',stl],outputs:[path.join(root,'out.gcode')]},probe);
    assert.equal(key,undefined,name);
    assert.equal(probe.result?.scope,'session',name);
  }
});
