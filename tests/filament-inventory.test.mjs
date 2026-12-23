import {trackedMkdtemp} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";

const serverEntry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const printerModule = new URL("../dist/printers/bambu.js", import.meta.url).href;

const ONE_TRAY = { connected: true, model: "P2S", status: "IDLE",
  ams: { tray_now: "255", ams: [{ id: "0", tray: [{ id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "FFFFFFFF", remain: -1 }] }] } };

async function inventoryFixture(t, { binary, profiles, slicerType = "bambustudio", override = false, missing = false, invalidDirectory = false, status = ONE_TRAY, colourCodes, tool = "get_printer_filaments", args = {}, extraFiles, bambuModel = "p2s", rackRules = false }) {
  const root = await trackedMkdtemp(path.join(os.tmpdir(), "bambu-filament-inventory-"));
  const client = new Client({ name: "filament-inventory-test", version: "1" });
  t.after(async () => {
    await client.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  const executable = path.join(root, binary);
  const profilesRoot = path.join(root, profiles);
  if (rackRules) {
    const info = path.join(profilesRoot,"../info");
    await fs.mkdir(info,{recursive:true});
    await fs.writeFile(path.join(info,"multi_nozzle_rules.json"),JSON.stringify({
      printer_models:{"Bambu Lab H3C":{"0.2":{},"0.4":{},"0.6":{},"0.8":{}}},
    }));
  }
  const filamentDir = path.join(profilesRoot, "BBL", "filament");
  await fs.mkdir(path.dirname(executable), { recursive: true });
  await fs.writeFile(executable, "fixture executable; must never be launched");
  await fs.mkdir(path.join(profilesRoot, "BBL", "machine"), { recursive: true });
  await fs.mkdir(filamentDir, { recursive: true });
  if (colourCodes) await fs.writeFile(path.join(filamentDir, "filaments_color_codes.json"), JSON.stringify({ data: colourCodes }));
  if (extraFiles) {
    for (const [relativePath, content] of Object.entries(extraFiles)) {
      const target = path.join(filamentDir, relativePath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, JSON.stringify(content));
    }
  } else {
    await fs.writeFile(path.join(filamentDir, "Generic PLA @base.json"), JSON.stringify({ name: "Generic PLA @base", filament_id: "GFL99" }));
    const expectedProfile = path.join(filamentDir, "Generic PLA @BBL P2S.json");
    await fs.writeFile(expectedProfile, JSON.stringify({ name: "Generic PLA @BBL P2S", inherits: "Generic PLA @base" }));
  }
  const expectedProfile = path.join(filamentDir, "Generic PLA @BBL P2S.json");
  if (invalidDirectory) {
    await fs.rm(filamentDir, { recursive: true });
    await fs.writeFile(filamentDir, "not a profile directory");
  }
  const preload = `
    import { BambuImplementation } from ${JSON.stringify(printerModule)};
    BambuImplementation.prototype.getSafetyStatus = async () => (${JSON.stringify(status)});
    BambuImplementation.prototype.getStatus = ${tool === "counterpart_propose_filaments" || tool === "counterpart_design_context"
      ? 'async () => { throw new Error("display reports are stale"); }'
      : 'BambuImplementation.prototype.getSafetyStatus'};
  `;
  const selectedRoot = missing ? path.join(root, "missing-profiles") : profilesRoot;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", `data:text/javascript;base64,${Buffer.from(preload).toString("base64")}`, serverEntry],
    cwd: root,
    env: {
      ...process.env,
      MCP_TRANSPORT: "stdio",
      PRINTER_HOST: "127.0.0.1", BAMBU_PRINTER_HOST: "127.0.0.1",
      BAMBU_SERIAL: "TEST_SERIAL", BAMBU_PRINTER_SERIAL: "TEST_SERIAL",
      BAMBU_TOKEN: "TEST_TOKEN", BAMBU_PRINTER_ACCESS_TOKEN: "TEST_TOKEN",
      BAMBU_MODEL: bambuModel, BAMBU_PRINTER_MODEL: bambuModel,
      SLICER_TYPE: slicerType, SLICER_PATH: executable, BAMBU_STUDIO_PATH: "",
      BAMBU_PROFILES_ROOT: missing || override ? selectedRoot : "",
    },
    stderr: "pipe",
  });
  await client.connect(transport);
  const read = async () => {
    const result = await client.callTool({ name: tool, arguments: args });
    assert.notEqual(result.isError, true, result.content?.[0]?.text);
    return JSON.parse(result.content[0].text);
  };
  return { inventory: await read(), read, expectedProfile, filamentDir, profilesRoot, selectedRoot };
}

for (const [name, options] of [
  ["Windows installation", { binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles" }],
  ["macOS bundle", { binary: "BambuStudio.app/Contents/MacOS/BambuStudio", profiles: "BambuStudio.app/Contents/Resources/profiles" }],
  ["Linux installation", { binary: "prefix/bin/bambu-studio", profiles: "prefix/share/BambuStudio/profiles" }],
  ["selected Orca installation", { binary: "OrcaSlicer/OrcaSlicer.exe", profiles: "OrcaSlicer/resources/profiles", slicerType: "orcaslicer" }],
  ["explicit profile root", { binary: "selected/bambu-studio.exe", profiles: "custom profiles", override: true }],
]) {
  test(`filament inventory resolves profiles from the ${name}`, async t => {
    const { inventory, expectedProfile } = await inventoryFixture(t, options);
    assert.equal(inventory.summary.loaded_slots, 1);
    assert.equal(inventory.summary.resolved_profile_slots, 1);
    assert.equal(await fs.realpath(inventory.trays[0].resolved_profile_path), await fs.realpath(expectedProfile));
    assert.equal(inventory.trays[0].profile_resolution, "model");
    assert.equal(inventory.trays[0].tray_color, "FFFFFFFF");
    assert.equal(inventory.recommended.load_filaments, inventory.trays[0].resolved_profile_path);
  });
}

test("H3C inventory prefers the active dock or unload over a stale local tray", async t => {
  const tray = id => ({ id, state: 11, tray_info_idx: "GFL99", tray_type: "PLA" });
  const ams = { tray_now: "8", ams: [{ id: "32", tray: [tray("8"), tray("0")] }] };
  for (const [snow, expected] of [[8192, 28], [0xffff, null], [undefined, 36]]) {
    const raw = { ams, device: { extruder: { state: 2, info: [{ id: 0, snow }] } } };
    const { inventory } = await inventoryFixture(t, {
      binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles",
      bambuModel: "h3c", status: { connected: true, model: "H3C", status: "IDLE", raw },
    });
    assert.equal(inventory.current_slot, expected);
    assert.deepEqual(inventory.trays.map(tray => tray.slot), [36, 28]);
  }
});

test("a running MCP finds H3C PLA Wood after Studio is installed at its previously missing path", async t => {
  const {freshH3c} = await import("./support/h3c.mjs");
  const status = freshH3c();
  const tray = Array.from({ length: 9 }, (_, i) => ({ id: String(8 - i), state: 11, tray_info_idx: "GFA16",
    tray_type: "PLA", tray_sub_brands: "PLA Wood", tray_color: "995F11FF" }));
  status.raw.ams.ams[0].tray = tray;
  status.raw.ams.tray_exist_bits = "1ff0000000";
  Object.assign(status.raw.device.nozzle, {exist: 0x1ff0000, hc: 0x1ff, info: tray.map(({id}) => ({
    id: 16 + Number(id), addr_id: Number(id), stat: 160, snow: 8192 + Number(id), fila_id: "GFA16",
    sn: "TEST" + id, type: "HS01", diameter: "0.4",
  }))});
  const { inventory, read, profilesRoot, selectedRoot } = await inventoryFixture(t, {
    binary: "bin/bambu-studio", profiles: "staged", missing: true, bambuModel: "h3c",
    status,
    tool: "counterpart_propose_filaments", args: { filaments: [], single: { slot: 33 } },
    colourCodes: [{ fila_id: "GFA16", fila_color: ["#995F11FF"], fila_color_name: { en: "Clay Brown" } }],
    extraFiles: {
      "Bambu PLA Wood @base.json": { name: "Bambu PLA Wood @base", filament_id: "GFA16", instantiation: "false" },
      "Bambu PLA Wood @BBL H3C.json": { name: "Bambu PLA Wood @BBL H3C", inherits: "Bambu PLA Wood @base",
        compatible_printers: ["Bambu Lab H3C 0.4 nozzle"] },
    },
  });
  assert.equal(inventory.problems[0].code, "no-profile");
  assert.match(inventory.problems[0].message, /loaded spools.*profiles for H3C/);
  assert.equal(inventory.problems[0].message, inventory.single.note);
  await fs.rename(profilesRoot, selectedRoot);
  const installed = await read();
  assert.deepEqual(installed.problems, []);
  assert.deepEqual(installed.single.selection.amsSlots, [33]);
  assert.equal(installed.trays.length, 9);
  const selected = installed.trays.find(t => t.slot === 33);
  assert.equal(selected.label, "AMS-3H 6");
  assert.equal(selected.name, "Clay Brown PLA Wood");
  const expected = path.join(selectedRoot, "BBL", "filament", "Bambu PLA Wood @BBL H3C.json");
  assert.equal(await fs.realpath(installed.single.profile), await fs.realpath(expected));
});

test("a running MCP drops stale profile matches and colour names when Studio replaces its tree", async t => {
  const colours = en => [{ fila_id: "GFL99", fila_color: ["#FFFFFFFF"], fila_color_name: { en } }];
  const { inventory, read, filamentDir } = await inventoryFixture(t, {
    binary: "BambuStudio.app/Contents/MacOS/BambuStudio", profiles: "BambuStudio.app/Contents/Resources/profiles",
    colourCodes: colours("White"),
  });
  assert.equal(inventory.summary.resolved_profile_slots, 1);
  assert.equal(inventory.trays[0].spool_name, "White PLA");
  await fs.rename(filamentDir, filamentDir + ".old");
  await fs.mkdir(path.join(filamentDir, "Vendor"), { recursive: true });
  await fs.writeFile(path.join(filamentDir, "filaments_color_codes.json"), JSON.stringify({ data: colours("Jade White") }));
  const leaf = path.join(filamentDir, "Vendor", "PLA.json");
  const preset = printer => JSON.stringify({ name: "Vendor PLA", filament_id: "GFL99", compatible_printers: [printer] });
  await fs.writeFile(leaf, preset("Bambu Lab P1S 0.4 nozzle"));
  const replaced = await read();
  assert.equal(replaced.trays[0].resolved_profile_path, null);
  assert.equal(replaced.trays[0].spool_name, "Jade White PLA");
  await fs.writeFile(leaf, preset("Bambu Lab P2S 0.4 nozzle") + "\n");
  assert.equal(await fs.realpath((await read()).trays[0].resolved_profile_path), await fs.realpath(leaf));
  await fs.unlink(leaf);
  assert.equal((await read()).trays[0].resolved_profile_path, null);
});

test("filament inventory does not borrow profiles when its explicit root is missing", async t => {
  const { inventory } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles", missing: true,
  });
  assert.equal(inventory.summary.loaded_slots, 1);
  assert.equal(inventory.summary.resolved_profile_slots, 0);
  assert.equal(inventory.trays[0].resolved_profile_path, null);
  assert.equal(inventory.recommended, null);
});

test("filament inventory remains available when slicer configuration is invalid", async t => {
  const { inventory } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles", slicerType: "invalid-slicer",
  });
  assert.equal(inventory.summary.loaded_slots, 1);
  assert.equal(inventory.summary.resolved_profile_slots, 0);
  assert.equal(inventory.trays[0].resolved_profile_path, null);
});

test("filament inventory remains available when the profile directory cannot be read", async t => {
  const { inventory } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles", invalidDirectory: true,
  });
  assert.equal(inventory.summary.loaded_slots, 1);
  assert.equal(inventory.summary.resolved_profile_slots, 0);
  assert.equal(inventory.trays[0].resolved_profile_path, null);
  assert.equal(inventory.recommended, null);
});

test("counterpart_propose_filaments reads the live AMS once: Studio's colour names, tray labels, and an AMS-HT as print_3mf numbers it", async t => {
  const status = { connected: true, model: "P2S", status: "IDLE", ams: { ams: [
    { id: "0", tray: [{ id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "000000FF" }, { id: "1", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "FEC600FF" }] },
    { id: "128", tray: [{ id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "FFFFFFFF" }] }] } };
  const colourCodes = [{ fila_id: "GFL99", fila_color: ["#FEC600FF"], fila_color_name: { en: "Sunflower Yellow" } }, { fila_id: "GFL99", fila_color: ["#FFFFFFFF"], fila_color_name: { en: "Jade White" } },
    { fila_id: "GFA05", fila_color: ["#FFFFFFFF"], fila_color_name: { en: "White" } }];
  const { inventory: proposal } = await inventoryFixture(t, { binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles", status, colourCodes,
    tool: "counterpart_propose_filaments", args: { filaments: [{ index: 1, colour: "#000000", material: "PLA" }, { index: 2, colour: "#FFFFFF", material: "PLA" }] } });
  assert.deepEqual(proposal.trays.map(tray => [tray.slot, tray.label, tray.name]),
    [[0, "A1", "PLA"], [1, "A2", "Sunflower Yellow PLA"], [128, "AMS HT A", "Jade White PLA"]], "128, never 512: print_3mf takes the AMS-HT unit id");
  assert.deepEqual(proposal.mapping, [{ index: 1, slot: 0 }, { index: 2, slot: 128 }]);
  assert.ok(proposal.trays.every(tray => tray.profile), "each spool carries the profile slice_stl takes");
});

test("filament inventory resolves P1S shared X1C/nozzle profiles via compatible_printers instead of uninstantiable @base (#198)", async t => {
  const status = {
    connected: true, model: "P1S", status: "IDLE",
    ams: {
      tray_now: "0",
      ams: [{
        id: "0",
        tray: [
          { id: "0", state: 11, tray_info_idx: "GFG60", tray_type: "PETG", tray_sub_brands: "PolyLite PETG", tray_color: "FFFFFFFF" },
          { id: "1", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "000000FF" },
          { id: "2", state: 11, tray_info_idx: "GFL00", tray_type: "PLA", tray_sub_brands: "PolyLite PLA", tray_color: "FF0000FF" },
          { id: "3", state: 11, tray_info_idx: "GFB61", tray_type: "ASA", tray_sub_brands: "PolyLite ASA", tray_color: "0000FFFF" },
        ],
      }],
    },
  };
  const extraFiles = {
    "PolyLite PETG @base.json": { name: "PolyLite PETG @base", filament_id: "GFG60", instantiation: "false" },
    "PolyLite PETG @BBL X1C.json": {
      name: "PolyLite PETG @BBL X1C", inherits: "PolyLite PETG @base", instantiation: "true",
      filament_max_volumetric_speed: ["11.5"],
      compatible_printers: ["Bambu Lab X1 Carbon 0.4 nozzle", "Bambu Lab P1S 0.4 nozzle", "Bambu Lab P1S 0.6 nozzle", "Bambu Lab P1S 0.8 nozzle"],
    },
    "PolyLite PETG @BBL X1C 0.2 nozzle.json": {
      name: "PolyLite PETG @BBL X1C 0.2 nozzle", inherits: "PolyLite PETG @BBL X1C", instantiation: "true",
      compatible_printers: ["Bambu Lab X1 Carbon 0.2 nozzle", "Bambu Lab P1S 0.2 nozzle"],
    },
    "PolyLite PETG @BBL P1P.json": {
      name: "PolyLite PETG @BBL P1P", inherits: "PolyLite PETG @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1P 0.4 nozzle", "Bambu Lab P1P 0.6 nozzle"],
    },
    "Generic PLA @base.json": { name: "Generic PLA @base", filament_id: "GFL99", instantiation: "false" },
    "Generic PLA.json": {
      name: "Generic PLA", inherits: "Generic PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab X1 Carbon 0.4 nozzle", "Bambu Lab P1S 0.4 nozzle", "Bambu Lab P1S 0.6 nozzle"],
    },
    "Generic PLA @0.2 nozzle.json": {
      name: "Generic PLA @0.2 nozzle", inherits: "Generic PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab X1 Carbon 0.2 nozzle", "Bambu Lab P1S 0.2 nozzle"],
    },
    "PolyLite PLA @base.json": { name: "PolyLite PLA @base", filament_id: "GFL00", instantiation: "false" },
    "PolyLite PLA @BBL X1C.json": {
      name: "PolyLite PLA @BBL X1C", inherits: "PolyLite PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab X1 Carbon 0.4 nozzle", "Bambu Lab P1S 0.4 nozzle", "Bambu Lab P1S 0.6 nozzle"],
    },
    "PolyLite ASA @base.json": { name: "PolyLite ASA @base", filament_id: "GFB61", instantiation: "false" },
    "PolyLite ASA @BBL X1C.json": {
      name: "PolyLite ASA @BBL X1C", inherits: "PolyLite ASA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab X1 Carbon 0.4 nozzle", "Bambu Lab P1S 0.4 nozzle", "Bambu Lab P1S 0.6 nozzle"],
    },
  };

  const { inventory } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe",
    profiles: "Bambu Studio/resources/profiles",
    bambuModel: "p1s",
    status,
    extraFiles,
    args: { bambu_model: "p1s", nozzle_diameter: "0.6" },
  });

  assert.deepEqual(
    inventory.trays.map(tray => path.basename(tray.resolved_profile_path)),
    [
      "PolyLite PETG @BBL X1C.json",
      "Generic PLA.json",
      "PolyLite PLA @BBL X1C.json",
      "PolyLite ASA @BBL X1C.json",
    ]
  );
  for (const tray of inventory.trays) {
    assert.equal(tray.profile_resolution, "exact-model-nozzle");
    assert.equal(tray.match_confidence, "high");
    assert.ok(tray.profile_candidates.every(p => !p.endsWith("@base.json")), `no @base candidate for ${tray.tray_info_idx}`);
  }
  assert.equal(path.basename(inventory.recommended.load_filaments), "PolyLite PETG @BBL X1C.json");

  // 0.2 mm nozzle must follow multi-hop inheritance and choose nozzle-compatible profiles over bare "Generic PLA".
  const { inventory: inventory02 } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe",
    profiles: "Bambu Studio/resources/profiles",
    bambuModel: "p1s",
    status,
    extraFiles,
    args: { bambu_model: "p1s", nozzle_diameter: "0.2" },
  });
  assert.equal(path.basename(inventory02.trays[0].resolved_profile_path), "PolyLite PETG @BBL X1C 0.2 nozzle.json");
  assert.equal(path.basename(inventory02.trays[1].resolved_profile_path), "Generic PLA @0.2 nozzle.json");
});

test("filament inventory ranks multiple compatible_printers matches by model code, nozzle, and shortest name, including subdirectories", async t => {
  const status = {
    connected: true, model: "P1S", status: "IDLE",
    ams: {
      tray_now: "0",
      ams: [{
        id: "0",
        tray: [
          { id: "0", state: 11, tray_info_idx: "GFM01", tray_type: "PLA", tray_color: "FFFFFFFF" },
          { id: "1", state: 11, tray_info_idx: "GFP01", tray_type: "PA", tray_color: "000000FF" },
          { id: "2", state: 11, tray_info_idx: "GFS01", tray_type: "PLA", tray_color: "FF0000FF" },
        ],
      }],
    },
  };
  const extraFiles = {
    "Test Brand PLA @base.json": { name: "Test Brand PLA @base", filament_id: "GFM01", instantiation: "false" },
    "Test Brand PLA @BBL X1C.json": {
      name: "Test Brand PLA @BBL X1C", inherits: "Test Brand PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1S 0.6 nozzle"],
    },
    "Test Brand PLA @BBL P1S.json": {
      name: "Test Brand PLA @BBL P1S", inherits: "Test Brand PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1S 0.6 nozzle"],
    },
    "Polymaker/Fiberon PA6-GF @base.json": { name: "Fiberon PA6-GF @base", filament_id: "GFP01", instantiation: "false" },
    "Polymaker/Fiberon PA6-GF @BBL X1C.json": {
      name: "Fiberon PA6-GF @BBL X1C", inherits: "Fiberon PA6-GF @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1S 0.6 nozzle"],
    },
    "Short Name PLA @base.json": { name: "Short Name PLA @base", filament_id: "GFS01", instantiation: "false" },
    "Short Name PLA Silk @BBL X1C.json": {
      name: "Short Name PLA Silk @BBL X1C", inherits: "Short Name PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1S 0.6 nozzle"],
    },
    "Short Name PLA @BBL X1C.json": {
      name: "Short Name PLA @BBL X1C", inherits: "Short Name PLA @base", instantiation: "true",
      compatible_printers: ["Bambu Lab P1S 0.6 nozzle"],
    },
  };

  const { inventory } = await inventoryFixture(t, {
    binary: "Bambu Studio/bambu-studio.exe",
    profiles: "Bambu Studio/resources/profiles",
    bambuModel: "p1s",
    status,
    extraFiles,
    args: { bambu_model: "p1s", nozzle_diameter: "0.60" },
  });

  assert.deepEqual(
    inventory.trays.map(tray => path.basename(tray.resolved_profile_path)),
    [
      "Test Brand PLA @BBL P1S.json",
      "Fiberon PA6-GF @BBL X1C.json",
      "Short Name PLA @BBL X1C.json",
    ]
  );
});

test("design inventory preserves all nine dock identities, sizes and products independent of local profile availability", async t => {
  const {freshH3c} = await import('./support/h3c.mjs');
  const status = freshH3c(), raw = status.raw;
  raw.device.nozzle.exist = 0x1ff0000;
  raw.ams.tray_exist_bits = "1ff0000000";
  raw.device.nozzle.hc = 511;
  raw.device.nozzle.info = Array.from({length:9},(_,n) => ({...raw.device.nozzle.info[0], id:16+n, addr_id:n, snow:8192+n,
    diameter:n===0 ? "0.2" : n===2 ? "0.6" : "0.4", type:n===2 ? "HU01" : "HS01", sn:"private-nozzle-"+n})).reverse();
  raw.ams.ams[0].tray = Array.from({length:9},(_,n) => ({id:String(n), state:11, tray_type:n===2?"TPU":"PLA",
    tray_sub_brands:n===8?"PLA Wood":undefined, tray_info_idx:n===8?"GFA16":"GFA00", tray_color:n===8?"3F231CFF":"AB1234FF"}));
  const {inventory} = await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
    status, tool:"counterpart_design_context", args:{}});
  assert.equal(inventory.model,"H3C");
  assert.equal(inventory.inventory,"reported");
  assert.equal(inventory.amsSlots,9);
  assert.equal(inventory.tools.length,9);
  assert.deepEqual(inventory.tools.map(p=>p.slot),[28,29,30,31,32,33,34,35,36]);
  assert.equal(inventory.tools[0].diameterMm,0.2);
  assert.equal(inventory.tools[2].diameterMm,0.6);
  assert.equal(inventory.tools[2].flow,"tpuhighflow");
  assert.deepEqual(inventory.slicing,{mixedNozzleDiameters:false,sameFlowRequired:true});
  assert.equal(inventory.loaded.length,9);
  assert.equal(inventory.loaded.at(-1).slot,36);
  assert.equal(inventory.loaded.at(-1).colour,"#3F231C");
  assert.equal(inventory.loaded.at(-1).name,"PLA Wood");
  assert.doesNotMatch(JSON.stringify(inventory),/private-nozzle|32XTEST|profile_path|tokens?|localhost|GFA16|127\.0\.0\.1/i);
});

test("design context distinguishes an A1 mini with no AMS, a partial report and a stale or mismatched report", async t => {
  const raw={ams:{ams:[], ams_exist_bits:"0"}, nozzle_type:"stainless_steel", nozzle_diameter:"0.4",
    vt_tray:{tray_type:"PETG",tray_color:"00CCDDFF"}};
  const read = async (patch={}) => (await inventoryFixture(t,{binary:"bin/studio",profiles:"profiles",bambuModel:"a1mini",
    status:{connected:true, model:"A1 Mini",raw,observation:{source:"mqtt",receivedAt:Date.now()},...patch},
    tool:"counterpart_design_context",args:{}})).inventory;
  const single = await read();
  assert.equal(single.amsSlots,0);
  assert.equal(single.externalHolders,1);
  assert.deepEqual(single.volumeMm,[180,180,180]);
  assert.equal(single.tools[0].diameterMm,0.4);
  assert.equal(single.loaded[0].feed,"external");
  assert.equal(single.loaded[0].material,"PETG");
  assert.equal(single.loaded[0].colour,"#00CCDD");
  const partial = await read({raw:{ams:{tray_now:"255"}}});
  assert.equal(partial.inventory,"partial");
  assert.equal(partial.amsSlots,undefined);
  assert.equal(partial.tools,undefined);
  for (const patch of [{observation:{source:"mqtt",receivedAt:Date.now()-300_000}}, {model:"P1S"}]) {
    const unknown = await read(patch);
    assert.equal(unknown.inventory,"unknown");
    assert.equal(unknown.loaded,undefined);
    assert.equal(unknown.tools,undefined);
  }
});

test("H3C proposes a separate profile and nozzle for each dock only when the client and Studio support it", async t => {
  const {freshH3c}=await import('./support/h3c.mjs');
  const status = freshH3c();
  const tools = status.raw.device.nozzle.info;
  Object.assign(tools[0],{diameter:"0.6",type:"HH01"});
  Object.assign(tools[2],{diameter:"0.2",type:"HS00"});
  status.raw.ams.ams[0].tray = [8,0].map(id=>({id:String(id),state:11,tray_type:"PLA",tray_info_idx:"GFA00",tray_color:"FFFFFFFF"}));
  const extraFiles = Object.fromEntries(["0.2","0.4","0.6"].map(size=>{
    const name = "Bambu PLA Basic @BBL H3C "+size+" nozzle";
    return [name+".json",{name,filament_id:"GFA00",compatible_printers:["Bambu Lab H3C "+size+" nozzle"],
      include:["rack-template"]}];
  }));
  extraFiles["template.json"] = {name:"rack-template",inherits:"rack-flows"};
  const variants = ["Direct Drive Standard","Direct Drive High Flow"];
  extraFiles["flows.json"] = {name:"rack-flows",filament_extruder_variant:variants};
  const read = async (per_filament_nozzles=true,rackRules=true) => (await inventoryFixture(t,{
    binary:"bin/studio",profiles:"profiles",override:true,bambuModel:"h3c",status,rackRules,extraFiles,
    tool:"counterpart_propose_filaments",args:{filaments:[{index:1},{index:2}],per_filament_nozzles,
      chosen:[{index:1,slot:36},{index:2,slot:28}]},
  })).inventory;
  const proposal = await read();
  assert.deepEqual(proposal.problems,[]);
  assert.deepEqual(proposal.mapping,[{index:1,slot:36},{index:2,slot:28}]);
  for (const [slot,diameter,flow] of [[36,0.6,"high_flow"],[28,0.2,"standard"]]) {
    const tray = proposal.trays.find(t=>t.slot===slot);
    assert.deepEqual(tray.nozzle,{diameter,flow});
    assert.ok(tray.profile.endsWith(diameter+" nozzle.json"));
  }
  assert.equal(proposal.sliceDiameter,undefined);
  const single = async () => (await inventoryFixture(t,{
    binary:"bin/studio",profiles:"profiles",override:true,bambuModel:"h3c",status,rackRules:true,extraFiles,
    tool:"counterpart_propose_filaments",args:{filaments:[],single:{},per_filament_nozzles:true},
  })).inventory;
  const menu = await single();
  assert.deepEqual(menu.trays.map(t=>t.nozzle),[{diameter:0.6,flow:"high_flow"},{diameter:0.2,flow:"standard"}]);
  variants.pop();
  assert.deepEqual((await single()).trays.map(t=>t.slot),[28]);
  assert.equal((await read()).mapping,undefined);
  variants.push("Direct Drive High Flow");
  for (const args of [[false,true],[true,false]]) assert.equal((await read(...args)).mapping,undefined);
  tools[2].type = "HH01";
  const invalid = await read();
  assert.equal(invalid.mapping,undefined);
  assert.deepEqual(invalid.trays.map(t=>t.slot),[36]);
  tools[2].type = "HS00";
  tools[0].stat = 1;
  assert.equal((await read()).mapping,undefined);
});

test("H3C checks the dock even for legacy or pre-sliced choices with a valid PETG profile", async t => {
  const {unverifiedPetg} = await import('./support/h3c.mjs');
  const status = unverifiedPetg();
  const name = "Bambu PETG Translucent @BBL H3C";
  const read = async args => (await inventoryFixture(t, {
    binary:"bin/studio", profiles:"profiles", override:true, bambuModel:"h3c", status, rackRules:true,
    tool:"counterpart_propose_filaments", args,
    extraFiles:{[name+".json"]:{name,filament_id:"GFG01",compatible_printers:["Bambu Lab H3C 0.4 nozzle"],
      filament_extruder_variant:["Direct Drive Standard"]}},
  })).inventory;
  const choices = [{filaments:[],single:{slot:32}}, {filaments:[],single:{slot:32},per_filament_nozzles:true},
    {filaments:[{index:1,material:"PETG"}],sliced:true},
    {filaments:[{index:1,material:"PETG"}],sliced:true,chosen:[{index:1,slot:32}]}];
  for (const args of choices) {
    const pending = await read(args);
    assert.ok(!pending.trays.some(t=>t.slot===32));
    assert.equal(pending.problems[0]?.code,"nozzle-mismatch");
    assert.match(pending.problems[0].message,/dock 5.*Bambu Studio/i);
    assert.equal(pending.mapping,undefined);
  }
  status.raw.device.nozzle.info[1].stat=0;
  for (const args of choices) {
    const verified = await read(args);
    assert.deepEqual(verified.problems,[]);
    assert.ok(verified.trays.some(t=>t.slot===32));
  }
});

test("a dock with the wrong diameter remains visible to the designer but cannot be chosen for a uniform H3C slice", async t => {
  const {freshH3c}=await import('./support/h3c.mjs');
  const status=freshH3c();
  const raw=status.raw;
  raw.device.nozzle.info[0].diameter="0.6";
  raw.ams.ams[0].tray = [8,0].map(id => ({id:String(id),state:11,tray_type:"PLA",tray_info_idx:"GFA16",tray_color:"3F231CFF"}));
  const read=async args => (await inventoryFixture(t, {binary:"bin/studio",profiles:"profiles",override:true,bambuModel:"h3c",status,
    tool:"counterpart_propose_filaments",args,
    extraFiles:{"Bambu PLA Wood @base.json":{name:"Bambu PLA Wood @base",filament_id:"GFA16",instantiation:"false"},
      "Bambu PLA Wood @BBL H3C.json":{name:"Bambu PLA Wood @BBL H3C",inherits:"Bambu PLA Wood @base",compatible_printers:["Bambu Lab H3C 0.4 nozzle"]}}})).inventory;
  const auto=await read({filaments:[],single:{}});
  assert.deepEqual(auto.trays.map(t=>t.slot),[28]);
  const explicit=await read({filaments:[],single:{slot:36}});
  assert.equal(explicit.problems[0].code,"nozzle-mismatch");
  assert.match(explicit.problems[0].message,/AMS-3H 9.*0\.6 mm.*0\.4 mm/);
  const groups=[{index:1},{index:2}];
  const layout=await read({filaments:groups});
  assert.equal(layout.problems[0].code,"nozzle-mismatch");
  assert.equal(layout.mapping,undefined);
  const sliced=await read({filaments:groups,sliced:true});
  assert.equal(sliced.trays.length,2,"a pre-sliced plate carries its own nozzle requirements");
  raw.device.nozzle.info[0].diameter="0.4";
  for (const type of ["HU01","HH01","HB01"]) {
    raw.device.nozzle.info[0].type=type;
    const proposal=await read({filaments:groups});
    assert.equal(proposal.problems[0].code,"nozzle-mismatch");
    assert.match(proposal.problems[0].message,/AMS-3H 9.*flow.*Standard/);
    assert.deepEqual(proposal.trays.map(t=>t.slot),[28]);
  }
  raw.device.nozzle.info[0].type="HH01";
  assert.deepEqual((await read({filaments:[],single:{},nozzle_volume_type:"high_flow"})).trays.map(t=>t.slot),[36]);
  raw.device.nozzle.info[0].type="HS01";
  raw.ams.tray_exist_bits="10000000";
  assert.deepEqual((await read({filaments:groups,sliced:true})).trays.map(t=>t.slot),[28],"a retained product on an empty dock is not selectable");
  const design=await inventoryFixture(t,{binary:"bin/studio",profiles:"profiles",bambuModel:"h3c",
    status, tool:"counterpart_design_context",args:{}});
  assert.deepEqual(design.inventory.loaded.map(t=>t.slot),[28]);
  assert.equal(design.inventory.tools.length,2,"a tool stays installed when the spool is removed");
});

test("dual external holders and active versus parked H2C tools stay distinct in a design pass",async t=>{
  const raw={ams:{ams:[]},vir_slot:[
    {id:254,tray_type:"PETG",tray_color:"000000FF"},{id:255,tray_type:"TPU",tray_color:"AA0000FF"}],
    device:{nozzle:{exist:0x10003,info:[
      {id:1,diameter:"0.2",type:"HS00",stat:0},{id:0,diameter:"0.4",type:"HH01",stat:0},
      {id:16,diameter:"0.6",type:"HS05",stat:0},{id:17,diameter:"0.8",type:"HS01",stat:1},
    ]}}};
  const {inventory}=await inventoryFixture(t,{binary:"bin/studio",profiles:"profiles",bambuModel:"h2c",
    status:{connected:true,model:"H2C",raw,observation:{source:"mqtt",receivedAt:Date.now()}},tool:"counterpart_design_context",args:{}});
  assert.equal(inventory.externalHolders,2);
  assert.deepEqual(inventory.loaded.map(s=>[s.slot,s.label,s.material]),[[254,"Left external","PETG"],[255,"Right external","TPU"]]);
  assert.deepEqual(inventory.tools.map(t=>[t.id,t.diameterMm,t.flow]),[[0,0.4,"highflow"],[1,0.2,"standard"],[16,0.6,"standard"]]);
  assert.ok(inventory.tools.every(t=>t.slot===undefined),"only a direct rack ties one spool to one dock");
});
