import {trackedMkdtemp} from './support/temp.mjs';
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { PROPOSE_FILAMENTS_OUTPUT_SCHEMA } from "../dist/counterpart/filaments.js";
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
  // Read again for every report, so a test can change what the printer says to a running server.
  const statusPath = path.join(root, "status.json");
  const report = value => fs.writeFile(statusPath, JSON.stringify(value));
  await report(status);
  const preload = `
    import { readFileSync } from "node:fs";
    import { BambuImplementation } from ${JSON.stringify(printerModule)};
    BambuImplementation.prototype.getSafetyStatus = async () => JSON.parse(readFileSync(${JSON.stringify(statusPath)}, "utf8"));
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
  return { inventory: await read(), read, client, report, expectedProfile, filamentDir, profilesRoot, selectedRoot };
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
  for (const [snow, expected, source] of [[8192, 28, "ams"], [0xf800, 248, "external"], [0xf8ff, null, null], [0xffff, null, null], [undefined, 36, "ams"]]) {
    const raw = { ams, device: { extruder: { state: 2, info: [{ id: 0, snow }] } } };
    const { inventory } = await inventoryFixture(t, {
      binary: "Bambu Studio/bambu-studio.exe", profiles: "Bambu Studio/resources/profiles",
      bambuModel: "h3c", status: { connected: true, model: "H3C", status: "IDLE", raw },
    });
    assert.deepEqual([inventory.current_slot, inventory.current_source], [expected, source]);
    assert.deepEqual(inventory.trays.map(tray => tray.slot), [36, 28]);
  }
});

test("a running MCP finds H3C PLA Wood after Studio is installed at its previously missing path", async t => {
  const {freshH3c} = await import("./support/h3c.mjs");
  const status = freshH3c();
  const tray = Array.from({ length: 9 }, (_, i) => ({ id: String(8 - i), state: 11, tray_info_idx: "GFA16",
    tray_type: "PLA", tray_sub_brands: "PLA Wood", tag_uid: "0123456789AC", tray_color: "995F11FF" }));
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

test("direct inventory uses the same tagged identity as live progress, including dock 7 of an AMS-3H", async t => {
  const colourCodes = [{fila_id:"GFG01", color_code:"P1", fila_color:["#F9C1BD80"], fila_color_name:{en:"Translucent Pink"}}];
  const base = {state:11,tray_type:"PETG",tray_sub_brands:"PETG Translucent",tray_info_idx:"GFG01",tray_color:"F9C1BD80",tray_id_name:"G01-P1"};
  const ams = {tray_now:"6",tray_exist_bits:"c00000000",tray_read_done_bits:"1ff0000000",tray_reading_bits:"0",ams:[{id:"32",tray:[
    {...base,id:"6",tag_uid:"01234567890ABC"},{...base,id:"7"},{...base,id:"8",tag_uid:"01234567890ABD"}]}]};
  const status = {connected:true,model:"H3C",status:"RUNNING",raw:{ams}};
  const {inventory} = await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", override:true,
    status, colourCodes, bambuModel:"h3c"});
  assert.equal(inventory.current_slot,34);
  assert.deepEqual(inventory.trays.map(row=>[row.slot,row.label,row.loaded,row.spool_name]),[
    [34,"AMS-3H 7",true,"Translucent Pink PETG"],[35,"AMS-3H 8",true,"PETG Translucent"],[36,"AMS-3H 9",false,null],
  ]);
});

test("a running MCP drops stale profile matches and colour names when Studio replaces its tree", async t => {
  const tagged = structuredClone(ONE_TRAY);
  tagged.ams.ams[0].tray[0].tag_uid = "0123456789AB";
  const colours = en => [{ fila_id: "GFL99", fila_color: ["#FFFFFFFF"], fila_color_name: { en } }];
  const { inventory, read, filamentDir } = await inventoryFixture(t, {
    binary: "BambuStudio.app/Contents/MacOS/BambuStudio", profiles: "BambuStudio.app/Contents/Resources/profiles",
    status: tagged, colourCodes: colours("White"),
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

test("one HT feeder cannot borrow a name from an invalid local tray or recommend a duplicate", async t => {
  const zero = {id:"0",state:11,tray_type:"PLA",tray_info_idx:"GFL99",tray_color:"000000FF"};
  const other = {id:"1",state:11,tray_type:"PETG",tray_info_idx:"GFG01",tray_id_name:"G01-P1",tray_color:"F9C1BD80",tag_uid:"10203040"};
  const colourCodes = [{fila_id:"GFG01",color_code:"P1",fila_color:["#F9C1BD80"],fila_color_name:{en:"Translucent Pink"}}];
  for (const [tray,wanted] of [[[other, zero],"PLA"], [[{...other,id:"0"},zero],null]]) {
    const ams = {tray_now:"129",ams:[{id:"129",tray}]};
    const status = {connected:true,model:"P1S",status:"IDLE",ams,raw:{ams}};
    const {inventory} = await inventoryFixture(t,{status,colourCodes,binary:"Bambu Studio/bambu-studio.exe",profiles:"Bambu Studio/resources/profiles"});
    assert.deepEqual(inventory.trays.map(row=>[row.slot,row.spool_name]),[[129,wanted]]);
    if (!wanted) {
      assert.equal(inventory.trays[0].loaded,false);
      assert.equal(inventory.recommended,null);
    }
  }
});

test("dual inventory and proposals use the active extruder, never the parked nozzle", async t => {
  const tray = id => ({id, state:11, tray_type:"PLA", tray_info_idx:"GFL99", tray_color:"000000FF"});
  for (const [info,current,both] of [
    [undefined,null,true],
    [[{id:1,snow:0xfe00}],null,true],
    [[{id:1,snow:0xfe00},{id:0,snow:0}],0,true],
    [[{id:1,snow:0xfe00},{id:0,snow:0xff00}],255,true],
    [[{id:1,snow:0xfe00},{id:0,snow:0xff00}],255,false],
  ]) {
    const raw = {device:info ? {extruder:{state:0,info}} : {chamber:{state:0}}, ams:{tray_now:"254",ams:[{id:"0",tray:[tray("0")]}]},vir_slot:both ? [tray("254"),tray("255")] : [tray("255")]};
    const opts = {binary:"Bambu Studio/bambu-studio.exe", profiles:"Bambu Studio/resources/profiles", bambuModel:"h2d",
      status:{connected:true,model:"H2D",status:"IDLE",raw},extraFiles:{"Generic PLA @BBL H2D.json":{name:"Generic PLA @BBL H2D",filament_id:"GFL99"}}};
    const {inventory}=await inventoryFixture(t,opts);
    assert.equal(inventory.current_slot,current);
    const {inventory:proposal}=await inventoryFixture(t,{...opts,tool:"counterpart_propose_filaments",args:{filaments:[],single:{}}});
    if (current === 255 && both) {
      assert.equal(proposal.problems[0].code, "choose-external", "both external holders still need a choice");
      assert.equal(proposal.single.selectedSlot, undefined);
      continue;
    }
    assert.equal(proposal.single.reason === "current", current !== null, proposal.single.note);
    assert.equal(proposal.single.selectedSlot,current ?? 0,proposal.single.note);
  }
});

test("an RFID reread keeps the tray visible without recommending the previous spool", async t => {
  const ams={tray_now:"0", tray_reading_bits:"1", tray_exist_bits:"1", ams:[{id:"0",tray:[
    {id:"0", state:11, tray_info_idx:"GFL99", tray_type:"PLA", tray_color:"000000FF", tag_uid:"0123456789AB"}
  ]}]};
  const opts={binary:"Bambu Studio/bambu-studio.exe",profiles:"Bambu Studio/resources/profiles",
    status:{connected:true,model:"P2S",status:"IDLE",ams,raw:{ams}}};
  const {inventory}=await inventoryFixture(t,opts);
  assert.equal(inventory.recommended,null);
  assert.equal(inventory.trays[0].loaded,false);
  assert.equal(inventory.trays[0].tray_color,null);
  const {inventory:proposal}=await inventoryFixture(t,{...opts,tool:"counterpart_propose_filaments",args:{filaments:[],single:{slot:0}}});
  assert.deepEqual(proposal.trays,[]);
  assert.equal(proposal.unavailable?.[0]?.label, "A1");
  assert.equal(proposal.unavailable[0].colour,undefined);
  assert.equal(proposal.unavailable[0].name,undefined);
});

test("counterpart_propose_filaments reads the live AMS once: Studio's colour names, tray labels, and an AMS-HT as print_3mf numbers it", async t => {
  const status = { connected: true, model: "P2S", status: "IDLE", ams: { ams: [
    { id: "0", tray: [{ id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "000000FF" }, { id: "1", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tag_uid: "0123456789AD", tray_color: "FEC600FF" }] },
    { id: "128", tray: [{ id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tag_uid: "0123456789AE", tray_color: "FFFFFFFF" }] }] } };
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
    diameter:n===0 ? "0.2" : n===2 ? "0.6" : "0.4", type:n===2 ? "HU01" : n===7 ? "HT01" : "HS01", sn:"private-nozzle-"+n})).reverse();
  raw.ams.ams[0].tray = Array.from({length:9},(_,n) => ({id:String(n), state:11, tray_type:n===2?"TPU":"PLA",
    tray_sub_brands:n===8?"PLA Wood":undefined, tray_info_idx:n===8?"GFA16":"GFA00", tray_color:n===8?"3F231CFF":"AB1234FF"}));
  const {inventory} = await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
    status, tool:"counterpart_design_context", args:{}});
  assert.equal(inventory.model,"H3C");
  assert.equal(inventory.inventory,"reported");
  assert.equal(inventory.amsSlots,9);
  assert.equal(inventory.tools.length,9);
  // A TPU285 hotend is fed by its dock's external spool, not the AMS-3H slot beside it.
  assert.deepEqual(inventory.tools.map(p=>p.slot),[28,29,30,31,32,33,34,248,36]);
  assert.equal(inventory.tools[0].diameterMm,0.2);
  assert.equal(inventory.tools[2].diameterMm,0.6);
  assert.equal(inventory.tools[2].flow,"tpuhighflow");
  assert.equal(inventory.tools[7].flow,"tpu285");
  assert.deepEqual(inventory.slicing,{mixedNozzleDiameters:false,sameFlowRequired:true,mixedAmsAndExternal:true});
  assert.equal(inventory.externalHolders,1,"H3C reports its installed TPU285 dock external holder instead of hiding it");
  assert.equal(inventory.loaded.length,9);
  assert.equal(inventory.loaded.at(-1).slot,36);
  assert.equal(inventory.loaded.at(-1).colour,"#3F231C");
  assert.equal(inventory.loaded.at(-1).name,"PLA Wood");
  assert.equal(inventory.loaded.at(-1).filamentId,"GFA16");
  assert.deepEqual(inventory.loaded.map(s=>s.slot),[28,29,30,31,32,33,34,35,36]);
  assert.doesNotMatch(JSON.stringify(inventory),/private-nozzle|32XTEST|profile_path|tokens?|localhost|127\.0\.0\.1/i);
  const {externalSpools, TPU75A} = await import('./support/h3c.mjs');
  for (const [vir_slot, external] of [
    [externalSpools(), []],
    // Dock 1's hotend can't print from its external spool, so only dock 8's is a feed.
    [externalSpools({248:TPU75A, 255:TPU75A}), [{slot:248, feed:"external", label:"8-Ext", filamentId:"GFU06", material:"TPU", colour:"#84C4E3"}]],
  ]) {
    const seen = (await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
      status:{...status, raw:{...raw, vir_slot}}, tool:"counterpart_design_context", args:{}})).inventory;
    assert.deepEqual(seen.loaded.filter(spool => spool.feed === "external"), external);
    assert.equal(seen.loaded.length, 9 + external.length);
    assert.equal(seen.externalHolders, 1);
    assert.equal(seen.slicing.mixedAmsAndExternal, true);
  }
  // Without a TPU285 hotend or external spool, H3C reports zero external holders while keeping mixedAmsAndExternal.
  const noTpuRaw = structuredClone(raw);
  noTpuRaw.device.nozzle.info[1].type = "HS01";
  const withoutTpu = (await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
    status:{...status, raw:noTpuRaw}, tool:"counterpart_design_context", args:{}})).inventory;
  assert.equal(withoutTpu.externalHolders, 0);
  assert.equal(withoutTpu.slicing.mixedAmsAndExternal, true);
  // A 1.75 mm standard dock externally fed with 1.75 mm TPU 90A (slot 249 / 7-Ext) is exposed in tools and loaded.
  const ext175Raw = structuredClone(raw);
  ext175Raw.ams.tray_exist_bits = "13f0000000";
  ext175Raw.ams.ams[0].tray[6] = {id:"6", state:256, print_status:0};
  const dock7 = ext175Raw.device.nozzle.info.find(n => n.addr_id === 6);
  Object.assign(dock7, {snow: (249 << 8) | 0, stat: 161, fila_id: "GFU03"});
  ext175Raw.vir_slot = externalSpools({249: {tray_info_idx:"GFU03", tray_type:"TPU", tray_color:"56B7E6FF", tray_diameter:"1.75"}});
  const ext175 = (await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
    status:{...status, raw:ext175Raw}, tool:"counterpart_design_context", args:{}})).inventory;
  assert.equal(ext175.tools.find(p => p.dock === 7)?.slot, 249);
  assert.equal(ext175.tools.find(p => p.dock === 7)?.flow, "standard");
  assert.deepEqual(ext175.loaded.filter(s => s.feed === "external"), [{slot:249, feed:"external", label:"7-Ext", filamentId:"GFU03", material:"TPU", colour:"#56B7E6"}]);
  assert.equal(ext175.externalHolders, 2, "dock 7 1.75 mm external spool plus dock 8 TPU285 external holder");
  // info is reversed: entries 0–5 are docks 9–4. Only bits 1–2 (abnormal, unknown) make a tool unknown.
  for (const [n, stat] of [161, 1, 162, 163, 164, 165].entries()) raw.device.nozzle.info[n].stat = stat;
  const checked = (await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles", missing:true, bambuModel:"h3c",
    status, tool:"counterpart_design_context", args:{}})).inventory;
  assert.deepEqual(checked.tools.map(p=>p.dock),[1,2,3,8,9]);
  assert.equal(checked.loaded.length,9);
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
  const read = async (per_filament_nozzles=true,rackRules=true,bambuModel="h3c") => (await inventoryFixture(t,{
    binary:"bin/studio",profiles:"profiles",override:true,bambuModel,status,rackRules,extraFiles,
    tool:"counterpart_propose_filaments",args:{filaments:[{index:1},{index:2}],per_filament_nozzles,
      chosen:[{index:1,slot:36},{index:2,slot:28}]},
  })).inventory;
  const proposal = await read();
  assert.deepEqual(proposal.problems,[]);
  assert.deepEqual(proposal.mapping,[{index:1,slot:36},{index:2,slot:28}]);
  const observed = await read(true, true, "");
  assert.deepEqual(observed.mapping, proposal.mapping);
  assert.deepEqual(observed.trays.map(t=>t.nozzle), proposal.trays.map(t=>t.nozzle));
  for (const [slot,diameter,flow] of [[36,0.6,"high_flow"],[28,0.2,"standard"]]) {
    const tray = proposal.trays.find(t=>t.slot===slot);
    assert.deepEqual(tray.nozzle,{diameter,flow});
    assert.ok(tray.profile.endsWith(diameter+" nozzle.json"));
  }
  assert.equal(proposal.sliceDiameter,undefined);
  assert.equal(proposal.processDiameter,0.2);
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
  tools[0].stat = 161;
  assert.deepEqual(portable(await read()), portable(proposal), "bit 0 is information only");
  // 1: an empty High Flow hotend, which the AMS-3H can't load for a print.
  for (tools[0].stat of [1, 162, 164]) assert.equal((await read()).mapping,undefined);
});

test("H3C checks the dock even for legacy or pre-sliced choices with a valid PETG profile", async t => {
  const {unreadPetg} = await import('./support/h3c.mjs');
  const status = unreadPetg();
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
  const tool = status.raw.device.nozzle.info[1];
  for (const args of choices) {
    tool.stat = 4;
    const pending = await read(args);
    assert.ok(!pending.trays.some(t=>t.slot===32));
    assert.equal(pending.problems[0]?.code,"nozzle-mismatch");
    assert.match(pending.problems[0].message,/dock 5.*Bambu Studio/i);
    assert.equal(pending.mapping,undefined);
    tool.stat = 0;
    const verified = await read(args);
    assert.deepEqual(verified.problems,[]);
    assert.ok(verified.trays.some(t=>t.slot===32));
    tool.stat = 1;
    assert.deepEqual(portable(await read(args)), portable(verified), "no re-read is needed for bit 0");
  }
});

test("a dock with the wrong diameter remains visible to the designer but cannot be chosen for a uniform H3C slice", async t => {
  const {freshH3c}=await import('./support/h3c.mjs');
  const status=freshH3c();
  const raw=status.raw;
  raw.device.nozzle.info[0].diameter="0.6";
  for (const tool of raw.device.nozzle.info) tool.fila_id="GFA16";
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
  assert.deepEqual(design.inventory.tools.map(t=>t.dock),[1,2,9],"a tool stays installed when the spool is removed");
});

const BLACK = {index: 1, name: "Body", colour: "#000000", material: "PLA"};
const WHITE = {index: 2, name: "Letters", colour: "#FFFFFF", material: "PLA"};
const YELLOW = {index: 3, name: "Dial", colour: "#FEC600", material: "PLA"};

/** Nine loaded docks behind the real server. Every reply is checked against the schema tools/list publishes. */
async function nineDockServer(t, {docks, stat = 4, extraFiles, change = status => status, bambuModel = "h3c", rackRules = true} = {}) {
  const {nineDocks} = await import("./support/h3c.mjs");
  const tool = "counterpart_propose_filaments", profile = "Bambu PLA Basic @BBL H3C";
  const {client, report} = await inventoryFixture(t, {binary: "bin/studio", profiles: "profiles", override: true, rackRules,
    bambuModel, status: change(nineDocks(docks, stat)), tool, args: {filaments: []},
    extraFiles: extraFiles ?? {[profile + ".json"]: {name: profile, filament_id: "GFA00",
      compatible_printers: ["Bambu Lab H3C 0.4 nozzle"], filament_extruder_variant: ["Direct Drive Standard"]}}});
  const published = (await client.listTools()).tools.find(({name}) => name === tool).outputSchema;
  assert.deepEqual(published, JSON.parse(JSON.stringify(PROPOSE_FILAMENTS_OUTPUT_SCHEMA)));
  const valid = new AjvJsonSchemaValidator().getValidator(published);
  const propose = async args => {
    const reply = await client.callTool({name: tool, arguments: {filaments: [], ...args}});
    assert.notEqual(reply.isError, true, reply.content?.[0]?.text);
    assert.deepEqual(JSON.parse(reply.content[0].text), reply.structuredContent);
    assert.equal(valid(reply.structuredContent).valid, true, valid(reply.structuredContent).errorMessage);
    return reply.structuredContent;
  };
  return {propose, published, valid, report: (docks, edit = status => status, stat = 4) => report(edit(nineDocks(docks, stat)))};
}

const slots = rows => (rows ?? []).map(row => row.slot);
/** A reply without the temporary folder its fixture's profiles live in. */
const portable = answer => JSON.parse(JSON.stringify(answer).replace(/[^"]*bambu-filament-inventory-[^/"]+/g, ""));
/** Everything in a reply that proposes, selects, maps or slices with a spool. */
const offered = ({trays, proposal, mapping = [], single = {}}) => [...slots(trays), ...slots(proposal).filter(slot => slot !== undefined),
  ...slots(mapping), ...[single.proposedSlot, single.selectedSlot].filter(slot => slot !== undefined), ...(single.selection?.amsSlots ?? [])];

test("all nine H3C docks can be chosen when five report unreliable hotend information, as in Bambu Studio", async t => {
  const every = [28, 29, 30, 31, 32, 33, 34, 35, 36], identity = {colour: "#0A2989", material: "PLA", filamentId: "GFA00"};
  const nine = Array.from({length: 9}, (_, i) => ({index: i + 1}));
  const {propose, report} = await nineDockServer(t, {docks: []});
  const requests = [{}, {single: {}}, {single: {preferredMaterial: "PLA"}, per_filament_nozzles: true}, {single: {slot: 32}},
    {single: {}, chosen: [{index: 1, slot: 32, ...identity}]}, {filaments: [BLACK, WHITE, YELLOW]}, {filaments: nine}, {filaments: nine, per_filament_nozzles: true},
    {filaments: [BLACK, WHITE], chosen: [{index: 1, slot: 32, ...identity}, {index: 2, slot: 29}]},
    {filaments: [BLACK, WHITE, YELLOW], painted: [{index: 4, colour: "#0A2989"}, {index: 5, colour: "#00AE42"}]},
    {filaments: [BLACK, WHITE], sliced: true}, {filaments: [BLACK], sliced: true, chosen: [{index: 1, slot: 32, ...identity}]}];
  const reliable = [];
  for (const args of requests) {
    const answer = await propose(args);
    assert.deepEqual(slots(answer.trays), every);
    assert.deepEqual(answer.problems, [], JSON.stringify(args));
    reliable.push(answer);
  }
  assert.deepEqual(slots(reliable[6].mapping).sort(), every);
  // Before, these five were refused until each hotend was re-read. An unread hotend may have no serial either.
  for (const [stat, sn] of [[1, "TEST"], [161, "TEST"], [1, undefined], [161, "N/A"]]) await t.test(`stat ${stat}, serial ${sn}`, async () => {
    await report([0, 2, 4, 5, 7], status => {
      for (const tool of status.raw.device.nozzle.info) if (tool.stat === stat) tool.sn = sn;
      return status;
    }, stat);
    for (const [i, args] of requests.entries()) assert.deepEqual(await propose(args), reliable[i], JSON.stringify(args));
  });
});

test("a stock H3C rack offers every loaded dock except the TPU285 one, which says why", async t => {
  const {stockRack} = await import("./support/h3c.mjs");
  const spools = [["PLA", "GFA00"], ["PLA", "GFA01"], ["PLA", "GFA00"], ["PLA", "GFA01"], ["PETG", "GFG01"], ["TPU-AMS", "GFU02"], ["PETG", "GFG01"], ["PLA", "GFA00"], ["PLA", "GFA16"]];
  const rack = change => {
    const status = stockRack(undefined, change);
    for (const [dock, [tray_type, tray_info_idx]] of spools.entries()) {
      Object.assign(status.raw.ams.ams[0].tray[dock], {tray_type, tray_info_idx});
      const tool = status.raw.device.nozzle.info[dock];
      if (tool.fila_id) tool.fila_id = tray_info_idx;
    }
    return status;
  };
  const {propose, report} = await nineDockServer(t, {change: () => rack(), extraFiles: Object.fromEntries([...new Set(spools.map(([, id]) => id))].map(id =>
    [`${id} @BBL H3C.json`, {name: `${id} @BBL H3C`, filament_id: id, compatible_printers: ["Bambu Lab H3C 0.4 nozzle"], filament_extruder_variant: ["Direct Drive Standard", "Direct Drive High Flow"]}]))});
  const reason = "H3C nozzle at AMS-3H dock 8 is a TPU285 hotend, which only prints 2.85 mm TPU from an external spool. Use another dock for this spool.";
  const usable = [28, 29, 30, 31, 32, 33, 34, 36], plate = count => Array.from({length: count}, (_, i) => ({index: i + 1}));
  for (const args of [{}, {single: {}}, {single: {slot: 33}, per_filament_nozzles: true}, {filaments: plate(8)}, {filaments: plate(8), per_filament_nozzles: true}, {filaments: [BLACK], sliced: true}]) {
    const answer = await propose(args);
    assert.deepEqual(slots(answer.trays), usable);
    assert.deepEqual(answer.unavailable.map(row => [row.slot, row.reason]), [[35, reason]]);
    assert.deepEqual(answer.problems, [], JSON.stringify(args));
    assert.ok(!offered(answer).includes(35));
    for (const tray of answer.trays) assert.equal(path.basename(tray.profile), `${spools[tray.slot - 28][1]} @BBL H3C.json`);
  }
  assert.deepEqual(slots((await propose({filaments: plate(8), per_filament_nozzles: true})).mapping).sort(), usable);
  for (const args of [{single: {slot: 35}}, {filaments: plate(9), per_filament_nozzles: true}]) {
    const {problems, mapping} = await propose(args);
    assert.deepEqual([problems, mapping], [[{code: "nozzle-mismatch", message: reason}], undefined]);
  }
  // With an ordinary hotend in that dock, all nine can be chosen.
  await report([], () => rack({type: "HS01", base_type: 0, snow: 0xf8ff}));
  assert.equal((await propose({filaments: plate(9), per_filament_nozzles: true})).mapping.length, 9);
});

test("an H3C's 2.85 mm external spool is offered with its own hotend and profile, and only to parts that ask for its material", async t => {
  const {fitTpu285, TPU75A} = await import("./support/h3c.mjs");
  const profile = (name, filament_id, flow, diameter) => [`${name} @BBL H3C.json`, {name: `${name} @BBL H3C`, filament_id, compatible_printers: ["Bambu Lab H3C 0.4 nozzle"],
    filament_extruder_variant: ["Direct Drive " + flow], filament_type: [flow === "TPU285" ? "TPU" : "PLA"], filament_diameter: [diameter]}];
  const soft = options => status => fitTpu285(status, 7, options);
  const {propose, report} = await nineDockServer(t, {docks: [], change: soft(), extraFiles: Object.fromEntries([profile("Bambu PLA Basic", "GFA00", "Standard", "1.75"), profile("Bambu TPU 75A", "GFU06", "TPU285", "2.85")])});
  const blue = {index: 2, colour: "#84C4E3"}, ask = {per_filament_nozzles: true};
  const mixed = await propose({...ask, filaments: [BLACK, {...blue, material: "TPU"}]});
  assert.deepEqual([mixed.mapping, mixed.problems], [[{index: 1, slot: 28}, {index: 2, slot: 248}], []]);
  const spool = mixed.trays.find(tray => tray.slot === 248);
  assert.deepEqual([spool.feed, spool.label, spool.nozzle, path.basename(spool.profile)], ["external", "8-Ext · 0.4 mm TPU285", {diameter: 0.4, flow: "tpu285"}, "Bambu TPU 75A @BBL H3C.json"]);
  const byHand = "The external spool 8-Ext isn't in its hotend yet, so the printer may pause until you load it.";
  assert.deepEqual([mixed.mixedFeeds, mixed.trays.flatMap(tray => tray.manualFeedNote ? [[tray.slot, tray.manualFeedNote]] : [])], [true, [[248, byHand]]]);
  // The colour alone never puts a part on soft 2.85 mm TPU. A person still can.
  const byColour = await propose({...ask, filaments: [BLACK, blue], painted: [{index: 3, colour: "#84C4E3"}]});
  assert.deepEqual(byColour.problems, []);
  assert.ok(!slots(byColour.mapping).includes(248));
  assert.match(byColour.proposal[1].note, /is loaded on 8-Ext.* in 2\.85 mm TPU\. Closest here/);
  const picked = await propose({...ask, filaments: [BLACK, blue], chosen: [{index: 1, slot: 28}, {index: 2, slot: 248}]});
  assert.deepEqual(picked.mapping, [{index: 1, slot: 28}, {index: 2, slot: 248}]);
  assert.equal((await propose({...ask, single: {}})).single.selectedSlot, 28);
  // Nobody has loaded this one, so it waits for a person to pick it.
  for (const single of [{feed: "external"}, {material: "TPU"}]) {
    const answer = await propose({...ask, single});
    assert.deepEqual([answer.single.needsChoice, answer.single.selection, answer.mapping, answer.problems.map(({code}) => code), answer.mixedFeeds], [true, undefined, undefined, ["manual-feed"], true]);
    assert.ok(answer.single.note.startsWith(byHand));
    assert.equal(answer.trays.find(tray => tray.slot === 248).manualFeedNote, byHand);
  }
  // print_3mf takes this selection as it is.
  const selection = {material: "TPU", useAms: false, amsSlots: [248], autoMatchAms: false};
  const asked = await propose({...ask, single: {slot: 248}});
  assert.deepEqual([asked.single.needsChoice, asked.single.selection, asked.trays.find(tray => tray.slot === 248).manualFeedNote], [false, selection, byHand]);
  await report([], soft({loaded: true}));
  const loaded = await propose({...ask, single: {feed: "external"}});
  assert.deepEqual([loaded.single.selection, loaded.trays.some(tray => tray.manualFeedNote)], [selection, false]);
  // A uniform Standard slice can't use it, and neither can anything until a person sets its filament.
  for (const [options, args, reason] of [
    [{}, {single: {}}, /8-Ext has a different flow rating/],
    [{spool: {}}, {...ask, single: {}}, /^No filament is set for the external spool 8-Ext\./],
    [{spool: {...TPU75A, tray_info_idx: "GFU01"}}, {...ask, single: {}}, /No compatible TPU profile for 8-Ext.*It needs one for 2\.85 mm filament\./],
    [{stat: 3}, {...ask, single: {}}, /dock 8 is unverified/],
  ]) {
    await report([], soft(options));
    const answer = await propose(args);
    assert.ok(!offered(answer).includes(248));
    assert.match(answer.unavailable.find(row => row.slot === 248).reason, reason);
  }
});

test("an H3C 1.75 mm standard dock exposes its externally loaded TPU 90A (7-Ext / slot 249) for proposals and slicing", async t => {
  const {externalSpools, fitTpu285, TPU75A} = await import("./support/h3c.mjs");
  const TPU90A = {tray_info_idx: "GFU03", tray_type: "TPU", tray_color: "56B7E6FF", tray_diameter: "1.75", nozzle_temp_min: "200", nozzle_temp_max: "240"};
  const profile = (name, filament_id, flow, diameter) => [`${name} @BBL H3C.json`, {name: `${name} @BBL H3C`, filament_id, compatible_printers: ["Bambu Lab H3C 0.4 nozzle"],
    filament_extruder_variant: flow === "TPU285" ? ["Direct Drive TPU285"] : ["Direct Drive Standard", "Direct Drive High Flow"],
    filament_type: [filament_id.startsWith("GFU") ? "TPU" : "PLA"], filament_diameter: [diameter]}];
  const ext7 = ({loaded = true, spool = TPU90A} = {}) => status => {
    fitTpu285(status, 7, {spool: {}});
    status.raw.ams.tray_exist_bits = "13f0000000";
    status.raw.ams.ams[0].tray[5] = {id: "5", state: 11, print_status: 0, tray_info_idx: "GFU02", tray_type: "TPU-AMS", tray_sub_brands: "TPU for AMS", tray_color: "939393FF", tray_diameter: "1.75"};
    status.raw.device.nozzle.info[5].fila_id = "GFU02";
    status.raw.ams.ams[0].tray[6] = {id: "6", print_status: 0, state: 256};
    status.raw.vir_slot = externalSpools({249: spool});
    Object.assign(status.raw.device.nozzle.info[6], loaded
      ? {stat: 161, snow: (249 << 8) | 0, fila_id: spool.tray_info_idx ?? ""}
      : {stat: 1, snow: (249 << 8) | 0xff, fila_id: ""});
    return status;
  };
  const {propose, report} = await nineDockServer(t, {docks: [], change: ext7(), extraFiles: Object.fromEntries([
    profile("Bambu PLA Basic", "GFA00", "Standard", "1.75"),
    profile("Bambu TPU for AMS", "GFU02", "Standard", "1.75"),
    profile("Bambu TPU 90A", "GFU03", "Standard", "1.75"),
    profile("Bambu TPU 75A", "GFU06", "TPU285", "2.85"),
  ])});
  const ask = {per_filament_nozzles: true};
  const listed = await propose({...ask});
  const tray7 = listed.trays.find(tr => tr.slot === 249);
  assert.deepEqual([tray7?.feed, tray7?.label, tray7?.material, tray7?.filamentId, tray7?.colour, tray7?.nozzle, tray7?.manualFeedNote, path.basename(tray7?.profile ?? "")],
    ["external", "7-Ext · 0.4 mm Standard", "TPU", "GFU03", "#56B7E6", {diameter: 0.4, flow: "standard"}, undefined, "Bambu TPU 90A @BBL H3C.json"]);
  // Unset TPU285 dock 8 still stays in unavailable, while 7-Ext is selectable and auto-matched for TPU and graded TPU (e.g. TPU 90A) requests.
  assert.equal(listed.unavailable.find(row => row.slot === 248)?.label, "8-Ext");
  for (const material of ["TPU", "TPU 90A"]) {
    const singleTpu = await propose({...ask, single: {material}});
    assert.deepEqual([singleTpu.single.needsChoice, singleTpu.single.selectedSlot, singleTpu.single.selection],
      [false, 249, {material: "TPU", useAms: false, amsSlots: [249], autoMatchAms: false}], material);
  }
  const singleTpuAms = await propose({...ask, single: {material: "TPU for AMS"}});
  assert.equal(singleTpuAms.single.selectedSlot, 33);
  const mixed = await propose({...ask, filaments: [BLACK, {index: 2, colour: "#56B7E6", material: "TPU"}]});
  assert.deepEqual([mixed.mapping, mixed.problems], [[{index: 1, slot: 28}, {index: 2, slot: 249}], []]);
  // Dual-TPU multi-part 3MF (TPU 90A + TPU-AMS): matches 7-Ext (TPU / GFU03) and AMS-3H 6 (TPU-AMS / GFU02) with no material mismatch.
  const dualTpu = await propose({...ask, filaments: [
    {index: 1, name: "Soft sleeve and three-roll pouch", colour: "#66C7FF", material: "TPU 90A"},
    {index: 2, name: "Frame, rim, strap anchor and pouch spine", colour: "#939393", material: "TPU-AMS"},
  ]});
  assert.deepEqual([dualTpu.mapping, dualTpu.problems], [[{index: 1, slot: 249}, {index: 2, slot: 33}], []]);
  assert.deepEqual(dualTpu.proposal.map(row => [row.slot, row.verdict, row.materialMismatch]), [[249, "same-colour", undefined], [33, "same-colour", undefined]]);
  // A colour-only non-TPU part doesn't falsely call 7-Ext "2.85 mm".
  const byColour = await propose({...ask, filaments: [BLACK, {index: 2, colour: "#56B7E6"}]});
  assert.match(byColour.proposal[1].note, /is loaded on 7-Ext · 0\.4 mm Standard as an external TPU spool\. Closest here/);
  // Unloaded 7-Ext (declared in vir_slot, hotend empty) carries manualFeedNote.
  await report([], ext7({loaded: false}));
  const unloaded = await propose({...ask});
  assert.match(unloaded.trays.find(tr => tr.slot === 249)?.manualFeedNote ?? "", /7-Ext isn't in its hotend yet/);
  // A 2.85 mm spool on standard dock 7 is rejected into unavailable.
  await report([], ext7({loaded: true, spool: TPU75A}));
  const bad285 = await propose({...ask});
  assert.ok(!offered(bad285).includes(249));
  assert.match(bad285.unavailable.find(row => row.slot === 249)?.reason ?? "", /prints only from a TPU285 hotend/);
});

/** Eight AMS-3H docks and dock 8's 2.85 mm external spool, each with a profile. */
async function softNine(t, {soft, ams = {}} = {}) {
  const {fitTpu285} = await import("./support/h3c.mjs");
  const profile = (filament_id, flow, diameter) => [filament_id + ".json", {name: filament_id, filament_id, compatible_printers: ["Bambu Lab H3C 0.4 nozzle"],
    filament_extruder_variant: ["Direct Drive " + flow], filament_type: [filament_id === "GFA00" ? "PLA" : "TPU"], filament_diameter: [diameter]}];
  const {propose} = await nineDockServer(t, {docks: [], extraFiles: Object.fromEntries([profile("GFA00", "Standard", "1.75"), profile("GFU02", "Standard", "1.75"), profile("GFU06", "TPU285", "2.85")]),
    change: status => {
      for (const [dock, spool] of Object.entries(ams)) {
        Object.assign(status.raw.ams.ams[0].tray[dock], spool);
        status.raw.device.nozzle.info[dock].fila_id = spool.tray_info_idx;
      }
      return fitTpu285(status, 7, soft);
    }});
  return args => propose({per_filament_nozzles: true, ...args});
}
const parts = count => Array.from({length: count}, (_, i) => ({index: i + 1}));
const NINE = [28, 29, 30, 31, 32, 33, 34, 36, 248];

test("nine parts on eight AMS-3H spools and a 2.85 mm one wait for a person's choice, which then prints", async t => {
  for (const soft of [{loaded: true}, {}]) {
    const propose = await softNine(t, {soft});
    const answer = await propose({filaments: parts(9)});
    // Nobody asked for soft TPU, so it's not suggested. The other eight are, and only the last part is left to choose.
    assert.deepEqual([slots(answer.proposal), answer.mapping], [[...NINE.slice(0, 8), undefined], undefined]);
    assert.deepEqual(answer.problems, [{code: "choices-incomplete", index: 9,
      message: "Only 2.85 mm TPU on 8-Ext · 0.4 mm TPU285 is left for “Part 9”, and the model doesn’t ask for it there. Choose the spools yourself to print this plate."}]);
    const picked = await propose({filaments: parts(9), chosen: NINE.map((slot, i) => ({index: i + 1, slot}))});
    assert.deepEqual([slots(picked.mapping), picked.problems], [NINE, []]);
    // A part that asks for it completes the plate by itself.
    const asked = await propose({filaments: parts(9).map(part => part.index === 4 ? {...part, material: "TPU"} : part)});
    assert.deepEqual([asked.problems, asked.mapping.find(({index}) => index === 4)], [[], {index: 4, slot: 248}]);
    // The same goes for a painted part. A tenth filament is still one too many.
    assert.deepEqual((await propose({filaments: parts(8), painted: [{index: 9}, {index: 10}]})).problems.map(({code, index}) => [code, index]), [["choices-incomplete", 9], ["nozzle-mismatch", 10]]);
    for (const extra of [{filaments: parts(10)}, {filaments: parts(9), painted: [{index: 10}]}])
      assert.deepEqual((await propose(extra)).problems.map(({code}) => code), ["nozzle-mismatch"]);
  }
});

test("a part that can use either TPU takes the external one when the rest need every AMS-3H spool", async t => {
  const propose = await softNine(t, {soft: {loaded: true}, ams: {5: {tray_type: "TPU", tray_info_idx: "GFU02"}}});
  const ask = count => propose({filaments: parts(count).map(part => part.index === 1 ? {...part, material: "TPU"} : part)});
  const full = await ask(9);
  assert.deepEqual([full.problems, full.mapping[0].slot, slots(full.mapping).sort((a, b) => a - b)], [[], 248, NINE]);
  // With an AMS-3H spool to spare, nothing changes.
  assert.equal((await ask(8)).mapping[0].slot, 33);
});

test("a painted part of an unsliced plate gets a spool that a person must load only when they choose it", async t => {
  const blue = {index: 2, colour: "#84C4E3", material: "TPU"}, body = [{index: 1, slot: 28}], both = [...body, {index: 2, slot: 248}];
  const propose = await softNine(t);
  for (const extra of [{}, {chosen: body}]) {
    const answer = await propose({filaments: [BLACK], painted: [blue], ...extra});
    assert.deepEqual([answer.mapping, answer.problems.map(({code, index}) => [code, index])], [undefined, [["manual-feed", 2]]]);
    assert.match(answer.problems[0].message, /8-Ext isn't in its hotend yet.*choose it for filament 2 to print anyway\.$/);
  }
  const picked = await propose({filaments: [BLACK, blue], chosen: both});
  assert.deepEqual([picked.mapping, picked.problems], [both, []]);
  // A slot this plate never prints needs no spool loaded for it.
  const idle = await propose({filaments: [BLACK], painted: [{...blue, prints: false}]});
  assert.deepEqual([idle.problems, slots(idle.mapping).includes(248)], [[], false]);
  // Loaded, or with the same material in the AMS-3H, nobody has to be asked.
  for (const [options, slot] of [[{soft: {loaded: true}}, 248], [{ams: {5: {tray_type: "TPU", tray_info_idx: "GFU02"}}}, 33]]) {
    const answer = await (await softNine(t, options))({filaments: [BLACK], painted: [blue]});
    assert.deepEqual([answer.mapping, answer.problems], [[...body, {index: 2, slot}], []]);
  }
});

test("a profile slice_stl would refuse for its filament diameter is never offered", async t => {
  const {fitTpu285} = await import("./support/h3c.mjs");
  const custom = (filament_id, flow, filament_diameter, filament_type) => [filament_id + ".json", {name: filament_id, filament_id, compatible_printers: ["Bambu Lab H3C 0.4 nozzle"],
    filament_extruder_variant: ["Direct Drive " + flow], filament_type, ...(filament_diameter === undefined ? {} : {filament_diameter})}];
  const ask = {per_filament_nozzles: true};
  const cases = [
    [["2.85"], true], ["2.85", true], [["2.85", "2.85"], true],
    [undefined, false], [["1.75"], false], [[], false], [[""], false], [["soft"], false], [["Infinity"], false], [["2.85", "1.75"], false],
    [["2.85", "3.00"], false], [["0x42"], false], [["2.85e0"], false], [[["2.85"]], false],
    [["2.85"], false, ["PLA"]], [["2.85"], false, []], [["2.85"], false, null],
  ];
  const profiles = cases.map(([diameter, , material = ["TPU"]], i) => custom("PSOFT" + i, "TPU285", diameter, material));
  const {propose: offer, report} = await nineDockServer(t, {docks: [], extraFiles: Object.fromEntries([custom("GFA00", "Standard"), ...profiles])});
  for (const [i, [diameter, offers]] of cases.entries()) {
    const spool = {tray_info_idx: "PSOFT" + i, tray_type: "TPU", tray_color: "84C4E3FF"};
    await report([], status => fitTpu285(status, 7, {spool, loaded: true}));
    const plate = await offer({...ask, filaments: [BLACK, {index: 2, colour: "#84C4E3", material: "TPU"}]});
    assert.equal(offered(plate).includes(248), offers, JSON.stringify(diameter));
    const single = await offer({...ask, single: {material: "TPU"}});
    assert.equal(single.single.selectedSlot, offers ? 248 : undefined);
    if (!offers) assert.match(plate.unavailable.find(row => row.slot === 248).reason, /It needs one for 2\.85 mm filament\./);
    // PLA whose profile leaves the diameter out keeps Studio's 1.75 mm default.
    assert.ok(offered(plate).includes(28));
  }
  // The other way round: a Standard hotend can't print 2.85 mm filament.
  const {propose} = await nineDockServer(t, {docks: [], extraFiles: Object.fromEntries([custom("GFA00", "Standard", ["2.85"])])});
  assert.deepEqual((await propose({...ask, single: {}})).trays, []);
});

test("uniform H3C slicing never offers a 2.85 mm profile on the Standard path, even without rack rules", async t => {
  const wrong = {name: "PLA Basic", filament_id: "GFA00", filament_diameter: ["2.85"],
    compatible_printers: ["Bambu Lab H3C 0.4 nozzle"], filament_extruder_variant: ["Direct Drive Standard"]};
  for (const rackRules of [false,true]) {
    const {propose} = await nineDockServer(t, {docks:[], rackRules, extraFiles: {"wide.json":wrong}});
    for (const request of [{}, {per_filament_nozzles:false}, {per_filament_nozzles:true}]) {
      assert.deepEqual(offered(await propose({...request, single:{}})), []);
      assert.deepEqual(offered(await propose({...request, filaments:[BLACK]})), []);
    }
    assert.ok(offered(await propose({sliced:true,filaments:[BLACK]})).includes(28), "a sliced file needs no local preset");
  }
  const good = {name:"PLA alternative", filament_id:"GFA00", compatible_printers:wrong.compatible_printers, filament_diameter:["1.75"]};
  const {propose} = await nineDockServer(t,{docks:[], extraFiles:{"wide.json":wrong, "usable.json":good}});
  const single = await propose({single:{}});
  assert.equal(single.trays.length,9);
  assert.ok(single.trays.every(tray => tray.profile.endsWith("usable.json")));
});

test("direct H3C inventory recommends only profiles that slice on the uniform filament path", async t => {
  const {nineDocks} = await import("./support/h3c.mjs");
  const status = nineDocks([]);
  for (const tray of status.raw.ams.ams[0].tray) Object.assign(tray, {tray_type:"TPU", tray_info_idx:"GFU02"});
  const wrong = {name:"Bambu TPU @BBL H3C", filament_id:"GFU02", filament_type:["TPU"], filament_diameter:["2.85"],
    compatible_printers:["Bambu Lab H3C 0.4 nozzle"], filament_extruder_variant:["Direct Drive Standard"]};
  const right = {...wrong, name:"Bambu TPU alternative", filament_diameter:["1.75"]};
  const inventory = async (extraFiles, bambuModel = "h3c") => (await inventoryFixture(t, {
    binary:"bin/studio", profiles:"profiles", override:true, status, bambuModel, extraFiles,
  })).inventory;
  for (const model of ["h3c", ""]) {
    const both = await inventory({"wide.json":wrong, "usable.json":right}, model);
    assert.equal(path.basename(both.recommended.load_filaments), "usable.json");
    assert.ok(both.trays.every(t => t.resolved_profile_path === both.recommended.load_filaments));
  }
  const wide = await inventory({"wide.json":wrong});
  assert.equal(wide.recommended, null);
  assert.equal(wide.load_filaments_all, null);
  assert.equal(wide.summary.loaded_slots, 9);
});

test("direct slicing keeps incompatible spools visible but only recommends matching H3C tools", async t => {
  const {stockRack} = await import("./support/h3c.mjs");
  const status = stockRack([]);
  status.raw.ams.tray_exist_bits = "1800000000"; // AMS slots 35 and 36
  Object.assign(status.raw.ams.ams[0].tray[8], {tray_type:"PETG", tray_info_idx:"GFG01"});
  status.raw.device.nozzle.info[8].fila_id = "GFG01";
  const extraFiles = Object.fromEntries(["GFA00","GFG01"].map(id => [id + ".json", {
    name:id + " @BBL H3C", filament_id:id, filament_diameter:["1.75"], compatible_printers:["Bambu Lab H3C 0.4 nozzle"],
  }]));
  const inventory = async (args = {}) => (await inventoryFixture(t, {binary:"bin/studio", profiles:"profiles",
    override:true, status, bambuModel:"h3c", extraFiles, args})).inventory;
  const two = await inventory();
  assert.deepEqual(two.trays.filter(t => t.loaded).map(t => t.slot), [35,36]);
  assert.equal(two.summary.recommended_slot, 36);
  assert.equal(two.recommended.slot, 36);
  assert.equal(two.load_filaments_all, two.recommended.load_filaments);
  status.raw.ams.tray_exist_bits = "800000000";
  assert.equal((await inventory()).recommended, null);
  status.raw.ams.tray_exist_bits = "1800000000";
  status.raw.device.nozzle.info[8].diameter = "0.6";
  assert.equal((await inventory()).recommended, null);
  Object.assign(status.raw.device.nozzle.info[8], {diameter:"0.4", type:"HH01"});
  assert.equal((await inventory()).recommended, null);
  assert.equal((await inventory({nozzle_volume_type:"high_flow"})).recommended.slot, 36);
});

test("five H3C docks with a genuine fault each stay unavailable for their own reason", async t => {
  const unverified = dock => `H3C nozzle at AMS-3H dock ${dock} is unverified. Re-read that hotend in Bambu Studio, then refresh the spools.`;
  const {propose} = await nineDockServer(t, {docks: [0, 2, 4, 5, 7], stat: 1, change: status => {
    const {holder, nozzle} = status.raw.device;
    nozzle.info[0].stat = 3; // abnormal
    nozzle.info[2].stat = 5; // unknown
    holder.info2 &= ~(1 << (5 + 4)); // dock 5 isn't calibrated
    nozzle.info[5].type = "N/A"; // the type wasn't read
    nozzle.info[7].diameter = undefined; // nor this size
    return status;
  }});
  const reasons = {28: unverified(1), 30: unverified(3), 32: "H3C nozzle at AMS-3H dock 5 is missing, ambiguous or uncalibrated.",
    33: "Cannot verify the nozzle at AMS-3H 6. Check its size and flow.", 35: "Cannot verify the nozzle at AMS-3H 8. Check its size and flow."};
  for (const args of [{}, {single: {}}, {filaments: [BLACK, WHITE]}, {filaments: [BLACK, WHITE], per_filament_nozzles: true}, {filaments: [BLACK, WHITE], sliced: true}]) {
    const answer = await propose(args);
    assert.deepEqual(slots(answer.trays), [29, 31, 34, 36]);
    assert.deepEqual(Object.fromEntries(answer.unavailable.map(({slot, reason}) => [slot, reason])), reasons, JSON.stringify(args));
    assert.deepEqual(answer.problems, []);
  }
  for (const [slot, reason] of Object.entries(reasons)) for (const args of [{single: {slot: +slot}}, {filaments: [{index: 1}], sliced: true, chosen: [{index: 1, slot: +slot}]}]) {
    const answer = await propose(args);
    assert.deepEqual([answer.problems[0].code, answer.problems[0].message, answer.mapping], ["nozzle-mismatch", reason, undefined]);
  }
});

test("nine loaded H3C docks with five unknown hotends all reach the client, and only the four verified ones can be used", async t => {
  const {propose, published, valid, report} = await nineDockServer(t);
  const blocked = [28, 30, 32, 33, 35], usable = [29, 31, 34, 36];
  const identity = {colour: "#0A2989", material: "PLA", filamentId: "GFA00"};
  for (const [name, args, problem] of [
    ["inventory only", {}],
    ["single", {single: {}}],
    ["single, preferred material", {single: {preferredMaterial: "PLA"}, per_filament_nozzles: true}],
    ["explicit single slot", {single: {slot: 32}}, "nozzle-mismatch"],
    ["explicit single identity", {single: {}, chosen: [{index: 1, slot: 32, ...identity}]}, "nozzle-mismatch"],
    ["multi", {filaments: [BLACK, WHITE, YELLOW]}],
    ["multi, a nozzle per filament", {filaments: [BLACK, WHITE, YELLOW], per_filament_nozzles: true}],
    ["multi, explicit", {filaments: [BLACK, WHITE], chosen: [{index: 1, slot: 32, ...identity}, {index: 2, slot: 29}]}, "nozzle-mismatch"],
    ["more colours than verified docks", {filaments: [1, 2, 3, 4, 5].map(index => ({index}))}, "nozzle-mismatch"],
    ["painted", {filaments: [BLACK, WHITE], painted: [{index: 3, colour: "#000000", material: "PLA"}, {index: 4, colour: "#0A2989", material: "PLA"}]}],
    ["painted, too few docks", {filaments: [BLACK, WHITE, YELLOW], painted: [{index: 4, colour: "#0A2989"}, {index: 5, colour: "#00AE42"}]}, "nozzle-mismatch"],
    ["pre-sliced", {filaments: [BLACK, WHITE], sliced: true}],
    ["pre-sliced, explicit", {filaments: [BLACK], sliced: true, chosen: [{index: 1, slot: 32, ...identity}]}, "nozzle-mismatch"],
  ]) await t.test(name, async () => {
    const answer = await propose(args);
    assert.deepEqual(slots(answer.trays), usable);
    assert.deepEqual(slots(answer.unavailable), blocked);
    assert.deepEqual(answer.unavailable.find(({slot}) => slot === 32), {slot: 32, label: "AMS-3H 5", name: "PLA Basic", ...identity, feed: "ams",
      reason: "H3C nozzle at AMS-3H dock 5 is unverified. Re-read that hotend in Bambu Studio, then refresh the spools."});
    assert.deepEqual(offered(answer).filter(slot => !usable.includes(slot)), []);
    assert.equal(answer.problems[0]?.code, problem);
    assert.equal(answer.mapping === undefined, problem !== undefined || name === "inventory only");
    if (problem) assert.equal(answer.single?.profile, undefined);
  });
  await t.test("the published schema lets only an unavailable row leave out what the printer didn't report", async () => {
    const {trays, unavailable} = published.properties;
    assert.deepEqual(Object.keys(unavailable.items.properties), ["slot", "label", "name", "colour", "opacity", "material", "filamentId", "feed", "reason"]);
    assert.deepEqual(unavailable.items.required, ["slot", "label", "feed", "reason"]);
    assert.ok(!published.required.includes("unavailable"));
    const answer = await propose({});
    const without = (row, field) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== field));
    for (const field of Object.keys(unavailable.items.properties)) {
      assert.equal(valid({...answer, unavailable: [without(answer.unavailable[0], field)]}).valid, !unavailable.items.required.includes(field), field);
      if (field !== "reason" && field !== "opacity") assert.equal(valid({...answer, trays: [without(answer.trays[0], field)]}).valid, false, `a selectable spool needs its ${field}`);
    }
    assert.ok(trays.items.required.includes("colour") && trays.items.required.includes("material"));
  });
  await t.test("all blocked", async () => {
    await report([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const args of [{single: {}}, {filaments: [BLACK]}, {filaments: [BLACK, WHITE], painted: [{index: 3}]}, {filaments: [BLACK], sliced: true}]) {
      const answer = await propose(args);
      assert.deepEqual(answer.trays, []);
      assert.deepEqual(slots(answer.unavailable), [28, 29, 30, 31, 32, 33, 34, 35, 36]);
      assert.deepEqual(offered(answer), []);
      assert.equal(answer.problems[0].code, "nozzle-mismatch");
      assert.equal(answer.mapping, undefined);
    }
  });
  await t.test("recovered: the same running server offers a dock once its hotend is read", async () => {
    await report([4]);
    assert.deepEqual(slots((await propose({})).unavailable), [32]);
    await report([]);
    for (const args of [{single: {slot: 32}}, {single: {}, chosen: [{index: 1, slot: 32, ...identity}]},
      {filaments: [BLACK], chosen: [{index: 1, slot: 32, ...identity}]}, {filaments: [BLACK], sliced: true, chosen: [{index: 1, slot: 32, ...identity}]}]) {
      const answer = await propose(args);
      assert.equal(answer.trays.length, 9);
      assert.ok(!("unavailable" in answer));
      assert.deepEqual(answer.problems, []);
      assert.deepEqual(answer.mapping, [{index: 1, slot: 32}]);
    }
  });
});

test("a pre-sliced file whose material isn't loaded says so, even with every tool blocked", async t => {
  const {propose} = await nineDockServer(t, {docks: [0, 1, 2, 3, 4, 5, 6, 7, 8]});
  const PETG = {index: 1, name: "Clip", colour: "#000000", material: "PETG"};
  const missing = await propose({filaments: [PETG], sliced: true});
  assert.deepEqual(missing.problems, [{code: "material-not-loaded", index: 1,
    message: "No PETG spool is loaded for “Clip”, and this file was sliced for PETG. Load one, then try again."}]);
  assert.equal(missing.mapping, undefined);
  assert.equal(missing.unavailable.length, 9);
  // A spool that is loaded but blocked still names its hotend.
  assert.equal((await propose({filaments: [BLACK, {...PETG, index: 2}], sliced: true})).problems[0].code, "nozzle-mismatch");
  assert.equal((await propose({filaments: [BLACK], sliced: true})).problems[0].code, "nozzle-mismatch");
  assert.equal((await propose({filaments: [{index: 1}], sliced: true})).problems[0].code, "nozzle-mismatch", "no material to miss");
});

test("a loaded spool the printer hasn't described stays visible with only what was reported, and can't be chosen", async t => {
  // Presence is the feed sensor's tray_exist_bits. `state` and leftover product fields are not evidence of a spool.
  const {propose, report} = await nineDockServer(t, {docks: [4], change: status => {
    const {ams} = status.raw, tray = ams.ams[0].tray;
    Object.assign(tray[0], {tray_color: ""});
    Object.assign(tray[1], {tray_type: ""});
    Object.assign(tray[2], {tray_type: "", tray_sub_brands: "", tray_info_idx: "", tray_color: "FFFFFF00"}); // as a cleared slot reports it
    Object.assign(tray[3], {tray_info_idx: ""});
    tray[4] = {id: "4"};
    Object.assign(tray[5], {tray_type: "", tray_color: ""});
    ams.tray_exist_bits = "1df0000000"; // dock 6 is empty and keeps old product data
    return status;
  }});
  const reason = missing => `The printer reports a spool here but not its ${missing}. Let it finish reading the spool or set the filament in Bambu Studio, then refresh the spools.`;
  const expected = [
    {slot: 32, label: "AMS-3H 5", feed: "ams", reason: "H3C nozzle at AMS-3H dock 5 is unverified. Re-read that hotend in Bambu Studio, then refresh the spools. "
      + reason("material, colour or filament ID")},
    {slot: 28, label: "AMS-3H 1", feed: "ams", name: "PLA Basic", material: "PLA", filamentId: "GFA00", reason: reason("colour")},
    {slot: 29, label: "AMS-3H 2", feed: "ams", name: "PLA Basic", colour: "#FFFFFF", filamentId: "GFA00", reason: reason("material")},
    {slot: 30, label: "AMS-3H 3", feed: "ams", reason: reason("material, colour or filament ID")},
    {slot: 31, label: "AMS-3H 4", feed: "ams", name: "PLA Basic", colour: "#FEC600", material: "PLA", reason: reason("filament ID")},
  ].sort((a, b) => a.slot - b.slot);
  // With a nozzle per filament a verified dock's label also names its nozzle, as it does in trays.
  const bySlot = rows => rows.map(row => ({...row, label: row.label.split(" · ")[0]})).sort((a, b) => a.slot - b.slot);
  for (const args of [{}, {single: {}}, {filaments: [WHITE]}, {filaments: [WHITE], per_filament_nozzles: true}, {filaments: [WHITE], painted: [{index: 3}]}, {filaments: [WHITE], sliced: true}]) {
    const answer = await propose(args);
    assert.deepEqual(slots(answer.trays), [34, 35, 36], JSON.stringify(args));
    assert.deepEqual(bySlot(answer.unavailable), expected, JSON.stringify(args));
    assert.deepEqual(offered(answer).filter(slot => slot < 34), []);
  }
  for (const {slot} of expected) for (const args of [{single: {slot}}, {filaments: [WHITE], chosen: [{index: 2, slot}]}, {filaments: [WHITE], sliced: true, chosen: [{index: 2, slot}]}]) {
    const answer = await propose(args);
    assert.equal(answer.problems[0].code, "spool-changed");
    assert.equal(answer.mapping, undefined);
  }
  // An undescribed spool may be the material a pre-sliced file needs, so the server can't say none is loaded.
  assert.equal((await propose({filaments: [{index: 1, name: "Clip", material: "PETG"}], sliced: true})).problems[0].message,
    "The printer doesn’t report a PETG spool for “Clip”, and this file was sliced for PETG. Load one, or set the filament of a loaded spool that has no material, then try again.");
  await t.test("only undescribed spools is not an empty rack", async () => {
    const blank = mask => status => {
      status.raw.ams.ams[0].tray = Array.from({length: 9}, (_, id) => ({id: String(id), state: 11}));
      status.raw.ams.tray_exist_bits = mask;
      return status;
    };
    await report([], blank("30000000"));
    const answer = await propose({filaments: [BLACK]});
    assert.deepEqual(slots(answer.unavailable), [28, 29]);
    assert.equal(answer.problems[0].code, "spool-unidentified");
    // No sensor bit, no mask or an unreadable mask: state 11 alone never becomes a loaded spool.
    for (const mask of ["0", undefined, "not hex"]) {
      await report([], blank(mask));
      const empty = await propose({filaments: [BLACK]});
      assert.ok(!("unavailable" in empty), String(mask));
      assert.equal(empty.problems[0].code, "nothing-loaded");
    }
  });
});

test("an undescribed spool in an ordinary AMS or an AMS HT is read from the same presence mask", async t => {
  const blank = id => ({id, state: 11, tray_type: "", tray_info_idx: "", tray_color: "00000000"});
  const pla = {id: "0", state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "FFFFFFFF"};
  const read = async (raw, args = {filaments: []}) => (await inventoryFixture(t, {binary: "bin/studio", profiles: "profiles", override: true,
    tool: "counterpart_propose_filaments", args, status: {connected: true, model: "P2S", status: "IDLE", raw}})).inventory;
  const units = [{id: "0", tray: [pla, blank("1"), blank("2")]}, {id: "129", tray: [blank("0")]}];
  // Studio's GetTrayId: 4 × unit + tray for an AMS, 16 + (unit − 128) for an AMS HT.
  const mixed = await read({ams: {ams: units, tray_exist_bits: (1 | 1 << 1 | 1 << 17).toString(16)}});
  assert.deepEqual(slots(mixed.trays), [0]);
  assert.deepEqual(mixed.unavailable.map(({slot, label, colour, material, filamentId}) => [slot, label, colour, material, filamentId]),
    [[1, "A2", undefined, undefined, undefined], [129, "AMS HT B", undefined, undefined, undefined]]);
  for (const ams of [{ams: units}, {ams: units, tray_exist_bits: "1"},
    // The bit is set, but the report doesn't say which tray it belongs to.
    {ams: [{id: "0", tray: [pla, blank("1"), blank("1")]}], tray_exist_bits: "3"}, {ams: [{id: "0", tray: [pla, blank(undefined)]}], tray_exist_bits: "3"}])
    assert.ok(!("unavailable" in await read({ams})));
  const missingId = {ams: [{id: "0", tray: [{id: "0", state: 11, tray_type: "PLA", tray_color: "FEC600FF"}]}]};
  const partial = await read({ams: missingId}, {filaments: [{index: 1, material: "PLA", colour: "#FEC600"}], sliced: true});
  assert.deepEqual(partial.trays, []);
  assert.equal(partial.mapping, undefined);
  assert.equal(partial.unavailable[0].material, "PLA");
  assert.match(partial.unavailable[0].reason, /filament ID/);
  assert.ok(!("unavailable" in await read({ams: {...missingId, tray_exist_bits: "0"}})));
  // An external holder has no sensor. A reported material is the evidence, as it already is for a complete spool.
  const external = vt_tray => read({ams: {ams: [{id: "0", tray: [pla]}], tray_exist_bits: "1"}, vt_tray});
  assert.deepEqual((await external({id: "254", tray_type: "PETG", tray_color: ""})).unavailable.map(({slot, material, colour}) => [slot, material, colour]), [[254, "PETG", undefined]]);
  assert.ok(!("unavailable" in await external({id: "254", tray_type: "", tray_color: "FFFFFF00"})));
});

test("a spool its sensor sees, with every detail reported, is loaded whatever its state says", async t => {
  const change = mask => status => {
    const {ams} = status.raw;
    delete ams.ams[0].tray[4].state;
    ams.ams[0].tray[5].state = 0;
    ams.tray_exist_bits = mask;
    return status;
  };
  const {propose, report} = await nineDockServer(t, {docks: [], change: change("1ff0000000")});
  for (const args of [{single: {slot: 32}}, {single: {slot: 33}}, {filaments: [{index: 1}], chosen: [{index: 1, slot: 32}]}, {filaments: [{index: 1}], sliced: true, chosen: [{index: 1, slot: 33}]}]) {
    const answer = await propose(args);
    assert.equal(answer.trays.length, 9);
    assert.ok(!("unavailable" in answer));
    assert.deepEqual(answer.problems, []);
    assert.equal(answer.mapping.length, 1);
  }
  // No bit, no mask or an unreadable one: nothing says a spool is there, so it stays out.
  for (const mask of ["1cf0000000", undefined, "not hex"]) {
    await report([], change(mask));
    const answer = await propose({});
    assert.ok(![...slots(answer.trays), ...slots(answer.unavailable)].some(slot => slot === 32 || slot === 33), String(mask));
  }
});

test("every tool agrees that a spool its sensor sees is loaded, and an incomplete one keeps its state rule", async t => {
  const pla = {id: "0", tray_info_idx: "GFL99", tray_type: "PLA", tray_color: "FFFFFFFF"};
  const read = async (tray, tray_exist_bits, ams_id = "0") => (await inventoryFixture(t, {binary: "bin/studio", profiles: "profiles", override: true,
    status: {connected: true, model: "P2S", status: "IDLE", raw: {ams: {ams: [{id: ams_id, tray: [tray]}], tray_exist_bits}}}})).inventory;
  for (const [ams_id, mask] of [["0", "1"], ["128", "10000"]]) for (const state of [undefined, 0]) {
    const inventory = await read({...pla, state}, mask, ams_id);
    assert.deepEqual([inventory.trays[0].loaded, inventory.summary.loaded_slots, inventory.summary.empty_slots], [true, 1, 0]);
    assert.ok(inventory.recommended.load_filaments, "slicing uses the same spool");
    assert.ok(!("present" in inventory.trays[0]));
  }
  for (const [tray, mask] of [[pla, "0"], [pla, undefined], [{...pla, tray_color: ""}, "1"], [{...pla, tray_type: ""}, "1"], [{...pla, tray_info_idx: ""}, "1"]])
    assert.equal((await read(tray, mask)).trays[0].loaded, false);
  assert.equal((await read({...pla, state: 11}, undefined)).trays[0].loaded, true, "a report without a mask still uses state");
  // The last spool's details can outlast it. Once its sensor sees nothing, no state or description makes it loaded.
  for (const ams_id of ["0", "128"]) for (const state of [undefined, 0, 3, 11]) {
    const inventory = await read({...pla, state}, "0", ams_id);
    assert.deepEqual([inventory.trays[0].loaded, inventory.summary.loaded_slots, inventory.summary.empty_slots, inventory.recommended], [false, 0, 1, null]);
    assert.equal(inventory.load_filaments_all, null);
  }
});

test("a spool that left the AMS is never offered or listed, however complete its old details are", async t => {
  const spool = (id, tray_color) => ({id, state: 11, tray_info_idx: "GFL99", tray_type: "PLA", tray_color});
  const status = mask => ({connected: true, model: "P2S", status: "IDLE", raw: {ams: {tray_now: "0", tray_exist_bits: mask,
    ams: [{id: "0", tray: [spool("0", "000000FF"), spool("1", "FFFFFFFF")]}]}}});
  const {client, report} = await inventoryFixture(t, {binary: "bin/studio", profiles: "profiles", override: true, status: status("2"),
    tool: "counterpart_propose_filaments", args: {filaments: []}});
  const propose = async args => (await client.callTool({name: "counterpart_propose_filaments", arguments: {filaments: [], ...args}})).structuredContent;
  for (const args of [{}, {single: {}}, {filaments: [{index: 1, colour: "#000000"}]}, {filaments: [{index: 1, colour: "#000000", material: "PLA"}], sliced: true}]) {
    const answer = await propose(args);
    assert.deepEqual([slots(answer.trays), answer.unavailable, answer.problems], [[1], undefined, []], JSON.stringify(args));
    assert.ok(!offered(answer).includes(0));
  }
  // Nor can an earlier choice bring it back.
  const old = {index: 1, slot: 0, colour: "#000000", material: "PLA", filamentId: "GFL99"};
  for (const args of [{single: {slot: 0}}, {single: {}, chosen: [old]}, {filaments: [{index: 1}], chosen: [old]}]) {
    const {problems, mapping} = await propose(args);
    assert.deepEqual([problems.length, mapping], [1, undefined], JSON.stringify(args));
  }
  await report(status("3"));
  assert.deepEqual(slots((await propose({})).trays), [0, 1]);
});

test("with no spool usable, the message names the tool or the profiles, whichever is missing", async t => {
  const other = {"Other PLA @BBL H3C.json": {name: "Other PLA @BBL H3C", filament_id: "GFL99", compatible_printers: ["Bambu Lab H3C 0.4 nozzle"]}};
  const every = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const requests = [{single: {}}, {single: {}, per_filament_nozzles: true}, {filaments: [BLACK]}, {filaments: [BLACK, WHITE], per_filament_nozzles: true}];
  const codes = async (propose, expected, message) => {
    for (const args of requests) {
      const {problems, mapping, trays} = await propose(args);
      assert.deepEqual([trays, mapping, problems.length, problems[0].code], [[], undefined, 1, expected], JSON.stringify(args));
      assert.match(problems[0].message, message, JSON.stringify(args));
    }
  };
  // The server knows the H3C from its report even when no model is configured.
  for (const bambuModel of ["h3c", ""]) await t.test(`every tool blocked, model "${bambuModel}"`, async t =>
    codes((await nineDockServer(t, {docks: every, bambuModel})).propose, "nozzle-mismatch", /^H3C nozzle at AMS-3H dock 1 is unverified/));
  await t.test("no profiles for any verified tool", async t =>
    codes((await nineDockServer(t, {docks: [], extraFiles: other})).propose, "no-profile", /slicer has no matching filament profiles.*H3C/));
  await t.test("no profiles, and one tool blocked too", async t =>
    codes((await nineDockServer(t, {docks: [4], extraFiles: other})).propose, "no-profile", /slicer has no matching filament profiles.*H3C/));
  await t.test("one tool blocked and the only spool with a profile on it", async t =>
    codes((await nineDockServer(t, {docks: [4], change: status => {
      for (const tray of status.raw.ams.ams[0].tray) if (tray.id !== "4") tray.tray_info_idx = "GFX00";
      return status;
    }})).propose, "nozzle-mismatch", /dock 5 is unverified/));
});

test("a pre-sliced H3C plate needs a verified dock but no slicing profile", async t => {
  const {propose} = await nineDockServer(t, {docks: [4], extraFiles: {"Other PLA @BBL H3C.json": {name: "Other PLA @BBL H3C", filament_id: "GFL99",
    compatible_printers: ["Bambu Lab H3C 0.4 nozzle"]}}});
  const sliced = await propose({filaments: [BLACK, WHITE], sliced: true});
  assert.deepEqual(slots(sliced.trays), [28, 29, 30, 31, 33, 34, 35, 36]);
  assert.deepEqual(slots(sliced.unavailable), [32]);
  assert.deepEqual(sliced.mapping, [{index: 1, slot: 28}, {index: 2, slot: 29}]);
  const editable = await propose({filaments: [BLACK, WHITE]});
  assert.deepEqual(editable.trays, []);
  assert.equal(editable.unavailable.length, 9);
  assert.match(editable.unavailable.find(({slot}) => slot === 28).reason, /^No slicing profile for PLA Basic/);
  assert.match(editable.unavailable.find(({slot}) => slot === 32).reason, /dock 5 is unverified/);
  assert.equal(editable.mapping, undefined);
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

test("an unaddressed row cannot borrow the next spool's sensor or shadow its HT slot", async t => {
  const tray = {id: "0", state: 0, tray_type: "PLA", tray_info_idx: "GFL99", tray_color: "FFFFFFFF"};
  const ams = {tray_exist_bits: "10001", ams: [{id: "0", tray: [{}, tray]}, {id: "128", tray: [{}, tray]}]};
  const status = {connected: true, model: "P1S", status: "IDLE", ams, raw: {ams}};
  const fixture = {binary: "bin/studio", profiles: "profiles", status, bambuModel: "p1s"};
  const {inventory} = await inventoryFixture(t, fixture);
  assert.deepEqual(inventory.trays.map(t => t.slot), [0, 128]);
  const {inventory: proposal} = await inventoryFixture(t, {...fixture, tool: "counterpart_propose_filaments",
    args: {filaments: [{index: 1, material: "PLA"}], sliced: true, chosen: [{index: 1, slot: 128}]}});
  assert.deepEqual(proposal.trays.map(t => t.slot), [0, 128]);
  assert.equal(proposal.unavailable, undefined);
  assert.deepEqual(proposal.mapping, [{index: 1, slot: 128}]);
});
