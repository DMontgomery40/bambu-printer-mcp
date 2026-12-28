import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { StdioClientTransport } from "./support/stdio.mjs";

import {
  colourWithOpacity,
  compileCustomFilamentProfile,
  discoverFilamentPresets,
  extractFilamentSettings,
  FILAMENT_PRESETS_OUTPUT_SCHEMA,
  filamentOpacity,
  normalizeFilamentColour,
  validateCustomFilamentSpec,
} from "../dist/slicer/filament-presets.js";
import { colourDistance, proposeFilaments } from "../dist/counterpart/filaments.js";
import { STLManipulator } from "../dist/stl/stl-manipulator.js";
import { detectProfilesRoot } from "../dist/slicer/profile-flatten.js";
import { inspectPrintFile } from "../dist/safety/print-file.js";
import { checkExpectedSpool } from "../dist/safety/expected-spools.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const validator = new AjvJsonSchemaValidator();
const STUDIO_APP = "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio";
const H3C_STUDIO_APP = path.join(os.homedir(), "Applications", "BambuStudio-H3C.app", "Contents", "MacOS", "BambuStudio");

function writeCubeStl(filePath, size = 12) {
  const s = size;
  const tris = [
    [[0, 0, 0], [s, s, 0], [s, 0, 0]], [[0, 0, 0], [0, s, 0], [s, s, 0]],
    [[0, 0, s], [s, 0, s], [s, s, s]], [[0, 0, s], [s, s, s], [0, s, s]],
    [[0, 0, 0], [s, 0, 0], [s, 0, s]], [[0, 0, 0], [s, 0, s], [0, 0, s]],
    [[0, s, 0], [s, s, s], [s, s, 0]], [[0, s, 0], [0, s, s], [s, s, s]],
    [[0, 0, 0], [0, 0, s], [0, s, s]], [[0, 0, 0], [0, s, s], [0, s, 0]],
    [[s, 0, 0], [s, s, 0], [s, s, s]], [[s, 0, 0], [s, s, s], [s, 0, s]],
  ];
  const lines = ["solid cube"];
  for (const [a, b, c] of tris) {
    lines.push("  facet normal 0 0 0", "    outer loop");
    for (const v of [a, b, c]) lines.push(`      vertex ${v[0]} ${v[1]} ${v[2]}`);
    lines.push("    endloop", "  endfacet");
  }
  lines.push("endsolid cube\n");
  fs.writeFileSync(filePath, lines.join("\n"));
}

test("normalizeFilamentColour and filamentOpacity preserve opaque, translucent, and clear accurately", () => {
  assert.equal(normalizeFilamentColour("5B6579FF"), "#5B6579");
  assert.equal(normalizeFilamentColour("#5b6579"), "#5B6579");
  assert.equal(normalizeFilamentColour("77EDD780"), "#77EDD780");
  assert.equal(normalizeFilamentColour("#f9c1bd80"), "#F9C1BD80");
  assert.equal(normalizeFilamentColour("FFFFFF00"), "#00000000");
  assert.equal(normalizeFilamentColour("00000000"), "#00000000");
  assert.equal(normalizeFilamentColour("not-a-color"), null);

  assert.equal(filamentOpacity("5B6579FF", "Blue Gray PLA Basic"), "opaque");
  assert.equal(filamentOpacity("77EDD780", "Translucent Teal PETG Translucent"), "translucent");
  assert.equal(filamentOpacity("F9C1BD80", "Translucent Pink"), "translucent");
  assert.equal(filamentOpacity("00000000", "PETG Translucent Clear"), "clear");
  assert.equal(filamentOpacity("#FFFFFF", "Bambu PETG Translucent"), "translucent");
  assert.equal(filamentOpacity("#FFFFFF", "Generic PETG Clear"), "clear");

  assert.equal(colourWithOpacity("#77EDD7", "translucent"), "#77EDD780");
  assert.equal(colourWithOpacity("#77EDD760", "translucent"), "#77EDD760");
  assert.equal(colourWithOpacity("#77EDD780", "opaque"), "#77EDD7");
  assert.equal(colourWithOpacity("#77EDD7", "clear"), "#00000000");
});

test("colourDistance keeps Clear distinct from jet Black and spool-change validation detects opacity swaps", () => {
  assert.equal(colourDistance("#00000000", "#00000000"), 0);
  assert.ok(colourDistance("#00000000", "#000000") > 0.5, "Clear must not match jet Black");
  assert.ok(colourDistance("#00000000", "#FFFFFF") > 0.5);

  const trays = [
    { slot: 0, label: "A1", name: "Black PLA", colour: "#000000", material: "PLA", filamentId: "GFA00", feed: "ams", sliceable: true, profile: "/tmp/pla.json" },
    { slot: 1, label: "A2", name: "Clear PETG", colour: "#00000000", opacity: "clear", material: "PETG", filamentId: "GFG01", feed: "ams", sliceable: true, profile: "/tmp/petg.json" },
    { slot: 2, label: "A3", name: "Translucent Teal PETG", colour: "#77EDD780", opacity: "translucent", material: "PETG", filamentId: "GFG01", feed: "ams", sliceable: true, profile: "/tmp/petg.json" },
  ];

  // Choosing Clear #00000000 matches slot 1, not Black slot 0.
  const clearProposal = proposeFilaments({
    trays,
    filaments: [{ index: 1, colour: "#00000000", material: "PETG" }],
  });
  assert.equal(clearProposal.proposal[0]?.slot, 1);
  assert.equal(clearProposal.proposal[0]?.verdict, "same-colour");

  // Re-validating chosen Clear #00000000 against slot 0 (Black #000000) MUST report spool-changed.
  const swappedToBlack = proposeFilaments({
    trays: [{ ...trays[0], material: "PETG", filamentId: "GFG01" }],
    filaments: [{ index: 1, colour: "#00000000", material: "PETG" }],
    chosen: [{ index: 1, slot: 0, colour: "#00000000", material: "PETG", filamentId: "GFG01" }],
  });
  assert.equal(swappedToBlack.problems[0]?.code, "spool-changed");

  // Re-validating chosen Translucent Teal #77EDD780 against Opaque Teal #77EDD7 MUST report spool-changed.
  const swappedToOpaque = proposeFilaments({
    trays: [{ ...trays[2], colour: "#77EDD7", opacity: undefined }],
    filaments: [{ index: 1, colour: "#77EDD780", material: "PETG" }],
    chosen: [{ index: 1, slot: 2, colour: "#77EDD780", material: "PETG", filamentId: "GFG01" }],
  });
  assert.equal(swappedToOpaque.problems[0]?.code, "spool-changed");

  // Single-spool validation also refuses Clear vs Black swap.
  const singleSwapped = proposeFilaments({
    trays: [{ ...trays[0], material: "PETG", filamentId: "GFG01" }],
    filaments: [],
    single: {},
    chosen: [{ index: 1, slot: 0, colour: "#00000000", material: "PETG", filamentId: "GFG01" }],
  });
  assert.equal(singleSwapped.problems[0]?.code, "spool-changed");

  // Dispatch expected_spools verification accepts opaque #RRGGBB == #RRGGBBFF and translucent matches,
  // and catches opaque-vs-translucent and Clear-vs-Black swaps.
  checkExpectedSpool([{ index: 1, slot: 34, colour: "#F9C1BD80", material: "PETG", filamentId: "GFG01" }], 0, 34,
    { tray_color: "F9C1BD80", tray_type: "PETG", tray_info_idx: "GFG01" }, false);
  checkExpectedSpool([{ index: 1, slot: 28, colour: "#84C4E3FF", material: "TPU", filamentId: "GFU00" }], 0, 28,
    { tray_color: "84C4E3", tray_type: "TPU", tray_info_idx: "GFU00" }, false);
  assert.throws(() => checkExpectedSpool([{ index: 1, slot: 34, colour: "#F9C1BD80", material: "PETG", filamentId: "GFG01" }], 0, 34,
    { tray_color: "F9C1BDFF", tray_type: "PETG", tray_info_idx: "GFG01" }, false), /changed or could not be verified/);
  assert.throws(() => checkExpectedSpool([{ index: 1, slot: 34, colour: "#00000000", material: "PETG", filamentId: "GFG01" }], 0, 34,
    { tray_color: "000000FF", tray_type: "PETG", tray_info_idx: "GFG01" }, false), /changed or could not be verified/);
});

test("validateCustomFilamentSpec enforces per-model hardware ceilings and parameter invariants", () => {
  // Valid P1S spec
  validateCustomFilamentSpec({
    name: "Inland Translucent PETG",
    material: "PETG",
    colour: "#77EDD780",
    opacity: "translucent",
    settings: {
      nozzleTempInitial: 255,
      nozzleTemp: 250,
      nozzleTempMin: 230,
      nozzleTempMax: 260,
      bedTempTexturedInitial: 75,
      bedTempTextured: 70,
      flowRatio: 0.96,
      maxVolumetricSpeed: 10,
      fanMinSpeed: 10,
      fanMaxSpeed: 40,
    },
  }, "p1s");

  // A1 mini bed ceiling is 80C; 95C MUST be refused.
  assert.throws(() => validateCustomFilamentSpec({
    name: "Hot ABS",
    material: "ABS",
    settings: { bedTempTextured: 95 },
  }, "a1mini"), /bedTempTextured/);

  // P1S nozzle ceiling is 300C; 320C MUST be refused (while H3C allows up to 350C).
  assert.throws(() => validateCustomFilamentSpec({
    name: "Ultra Hot PA",
    material: "PA",
    settings: { nozzleTemp: 320 },
  }, "p1s"), /nozzleTemp/);
  validateCustomFilamentSpec({
    name: "Ultra Hot PA",
    material: "PA",
    settings: { nozzleTemp: 320, nozzleTempMax: 330 },
  }, "h3c");

  // Min > Max refused
  assert.throws(() => validateCustomFilamentSpec({
    name: "Bad Range",
    material: "PLA",
    settings: { nozzleTempMin: 240, nozzleTempMax: 210 },
  }, "p1s"), /nozzleTempMin/);

  // Fan min > max refused
  assert.throws(() => validateCustomFilamentSpec({
    name: "Bad Fan",
    material: "PLA",
    settings: { fanMinSpeed: 80, fanMaxSpeed: 40 },
  }, "p1s"), /fanMinSpeed/);
});

test("discoverFilamentPresets and compileCustomFilamentProfile resolve system + user presets and preserve multi-variant arrays", async t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-presets-unit-"));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

  const bblFilament = path.join(scratch, "profiles", "BBL", "filament");
  const userFilament = path.join(scratch, "user-filaments");
  fs.mkdirSync(bblFilament, { recursive: true });
  fs.mkdirSync(userFilament, { recursive: true });

  fs.writeFileSync(path.join(bblFilament, "fdm_filament_common.json"), JSON.stringify({
    type: "filament",
    name: "fdm_filament_common",
    instantiation: "false",
    filament_diameter: ["1.75"],
    filament_density: ["1.27"],
    filament_cost: ["24.99"],
    fan_min_speed: ["10"],
    fan_max_speed: ["40"],
    close_fan_the_first_x_layers: ["3"],
    full_fan_speed_layer: ["0"],
    slow_down_layer_time: ["8"],
    slow_down_min_speed: ["20"],
    overhang_fan_speed: ["80"],
    additional_cooling_fan_speed: ["20"],
    during_print_exhaust_fan_speed: ["50"],
    filament_retraction_length: ["nil"],
    filament_retraction_speed: ["nil"],
    filament_z_hop: ["nil"],
    filament_wipe: ["nil"],
    filament_wipe_distance: ["nil"],
    temperature_vitrification: ["70"],
  }));

  fs.writeFileSync(path.join(bblFilament, "Bambu PETG Translucent @BBL H3C.json"), JSON.stringify({
    type: "filament",
    name: "Bambu PETG Translucent @BBL H3C",
    inherits: "fdm_filament_common",
    instantiation: "true",
    filament_id: "GFG01",
    filament_type: ["PETG"],
    filament_vendor: ["Bambu Lab"],
    filament_extruder_variant: ["Direct Drive Standard", "Direct Drive High Flow"],
    compatible_printers: ["Bambu Lab H3C 0.4 nozzle"],
    nozzle_temperature_initial_layer: ["245", "245"],
    nozzle_temperature: ["245", "245"],
    nozzle_temperature_range_low: ["230", "230"],
    nozzle_temperature_range_high: ["260", "260"],
    textured_plate_temp_initial_layer: ["70", "70"],
    textured_plate_temp: ["70", "70"],
    filament_flow_ratio: ["0.95", "0.95"],
    filament_max_volumetric_speed: ["6", "6"],
    filament_dev_ams_drying_temperature: ["65"],
    filament_dev_ams_drying_time: ["8"],
  }));

  fs.writeFileSync(path.join(userFilament, "My Custom PETG.json"), JSON.stringify({
    type: "filament",
    from: "User",
    name: "My Custom PETG",
    inherits: "Bambu PETG Translucent @BBL H3C",
    nozzle_temperature: ["252", "252"],
    filament_flow_ratio: ["0.97", "0.97"],
    filament_vendor: ["Inland"],
  }));

  const discovered = discoverFilamentPresets({
    profilesRoot: path.join(scratch, "profiles"),
    slicerType: "bambustudio",
    model: "h3c",
    nozzleDiameter: "0.4",
    userFilamentDirs: [userFilament],
  });

  assert.equal(discovered.contract, "counterpart/1");
  assert.equal(discovered.presets.length, 2);
  // User preset comes first, with inherited defaults + user overrides flattened.
  const user = discovered.presets[0];
  assert.equal(user.source, "user");
  assert.equal(user.displayName, "My Custom PETG");
  assert.equal(user.vendor, "Inland");
  assert.equal(user.settings.nozzleTemp, 252);
  assert.equal(user.settings.flowRatio, 0.97);
  assert.equal(user.settings.maxVolumetricSpeed, 6);
  assert.equal(user.settings.dryingTemp, 65);
  assert.equal(user.settings.dryingHours, 8);

  const sys = discovered.presets[1];
  assert.equal(sys.source, "system");
  assert.equal(sys.displayName, "Bambu PETG Translucent");
  assert.equal(sys.defaultOpacity, "translucent");
  assert.equal(sys.settings.nozzleTemp, 245);
  assert.equal(sys.settings.maxVolumetricSpeed, 6);

  // Compile custom profile overriding user preset with edited values for H3C High Flow nozzle.
  const compiled = await compileCustomFilamentProfile({
    name: "Inland Teal Translucent PETG",
    basePreset: "My Custom PETG",
    vendor: "Inland",
    material: "PETG",
    colour: "#77EDD7",
    opacity: "translucent",
    settings: {
      nozzleTempInitial: 256,
      nozzleTemp: 254,
      bedTempTextured: 75,
      bedTempTexturedInitial: 78,
      flowRatio: 0.94,
      maxVolumetricSpeed: 5.5,
      pressureAdvance: 0.032,
      fanMaxSpeed: 35,
      retractionLength: 1.2,
      wipe: true,
    },
  }, {
    profilesRoot: path.join(scratch, "profiles"),
    slicerType: "bambustudio",
    model: "h3c",
    nozzle: { diameter: 0.4, flow: "high_flow" },
    tempDir: path.join(scratch, "compiled"),
    userFilamentDirs: [userFilament],
  });

  assert.equal(compiled.baseLeafName, "Bambu PETG Translucent @BBL H3C");
  assert.equal(compiled.colour, "#77EDD780");
  assert.equal(compiled.opacity, "translucent");
  const json = JSON.parse(fs.readFileSync(compiled.filePath, "utf8"));
  // Preserves 2-element H3C variant arrays so High Flow variant gets edited values too!
  assert.deepEqual(json.nozzle_temperature, ["254", "254"]);
  assert.deepEqual(json.nozzle_temperature_initial_layer, ["256", "256"]);
  assert.deepEqual(json.textured_plate_temp, ["75", "75"]);
  assert.deepEqual(json.filament_flow_ratio, ["0.94", "0.94"]);
  assert.deepEqual(json.filament_max_volumetric_speed, ["5.5", "5.5"]);
  assert.deepEqual(json.enable_pressure_advance, ["1"]);
  assert.deepEqual(json.pressure_advance, ["0.032"]);
  assert.deepEqual(json.filament_retraction_length, ["1.2"]);
  assert.deepEqual(json.filament_wipe, ["1"]);
  assert.deepEqual(json.filament_colour, ["#77EDD780"]);

  const roundTrip = extractFilamentSettings(json);
  assert.equal(roundTrip.nozzleTemp, 254);
  assert.equal(roundTrip.pressureAdvance, 0.032);
  assert.equal(roundTrip.wipe, true);
});

test("real Bambu Studio slices a compiled custom translucent PETG profile and lands every edited setting in G-code", {
  skip: !fs.existsSync(STUDIO_APP) && !fs.existsSync(H3C_STUDIO_APP),
}, async t => {
  const slicerPath = fs.existsSync(H3C_STUDIO_APP) ? H3C_STUDIO_APP : STUDIO_APP;
  const model = fs.existsSync(H3C_STUDIO_APP) ? "h3c" : "p1s";
  const preset = model === "h3c" ? "Bambu Lab H3C 0.4 nozzle" : "Bambu Lab P1S 0.4 nozzle";
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-custom-slice-"));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

  const profilesRoot = detectProfilesRoot(slicerPath, "bambustudio");
  // Verify real preset discovery returns Bambu PETG Translucent with realistic settings.
  const presets = discoverFilamentPresets({
    profilesRoot,
    slicerType: "bambustudio",
    model,
    nozzleDiameter: "0.4",
    material: "PETG",
    query: "Translucent",
  });
  const translucentPreset = presets.presets.find(p => /Bambu PETG Translucent/i.test(p.displayName));
  assert.ok(translucentPreset, `Expected Bambu PETG Translucent preset for ${model}`);
  assert.equal(translucentPreset.defaultOpacity, "translucent");
  assert.ok((translucentPreset.settings.nozzleTemp ?? 0) >= 230);

  // Compile custom profile with distinct, verifiable temperatures, flow, speed, fan and translucent colour.
  const compiled = await compileCustomFilamentProfile({
    name: "Test Custom Teal Translucent PETG",
    basePreset: translucentPreset.id,
    vendor: "Inland",
    material: "PETG",
    colour: "#77EDD7",
    opacity: "translucent",
    settings: {
      nozzleTempInitial: 253,
      nozzleTemp: 249,
      nozzleTempMin: 230,
      nozzleTempMax: 265,
      bedTempTexturedInitial: 76,
      bedTempTextured: 72,
      flowRatio: 0.94,
      maxVolumetricSpeed: 5.5,
      fanMinSpeed: 12,
      fanMaxSpeed: 38,
    },
  }, {
    profilesRoot,
    slicerType: "bambustudio",
    model,
    nozzleDiameter: "0.4",
    tempDir: path.join(scratch, "compiled"),
  });

  const stlPath = path.join(scratch, "cube.stl");
  writeCubeStl(stlPath, 14);
  const manipulator = new STLManipulator(scratch);
  const slicedPath = await manipulator.sliceSTL(stlPath, "bambustudio", slicerPath, undefined, undefined, preset, {
    loadFilaments: compiled.filePath,
    filamentColours: [compiled.colour],
    bedType: "Textured PEI Plate",
  });

  assert.ok(fs.existsSync(slicedPath), "Sliced .gcode.3mf should exist");
  const zip = await JSZip.loadAsync(fs.readFileSync(slicedPath));
  const projectSettingsText = await zip.file("Metadata/project_settings.config")?.async("string");
  assert.ok(projectSettingsText, "project_settings.config missing from sliced 3MF");
  const projectSettings = JSON.parse(projectSettingsText);
  assert.equal(projectSettings.nozzle_temperature?.[0], "249");
  assert.equal(projectSettings.nozzle_temperature_initial_layer?.[0], "253");
  assert.equal(projectSettings.textured_plate_temp?.[0], "72");
  assert.equal(projectSettings.textured_plate_temp_initial_layer?.[0], "76");
  assert.equal(projectSettings.filament_flow_ratio?.[0], "0.94");
  assert.equal(projectSettings.filament_max_volumetric_speed?.[0], "5.5");
  assert.equal(projectSettings.fan_max_speed?.[0], "38");

  // Verify the actual G-code carries the custom nozzle & bed temps and passes safety inspection!
  const gcode = await zip.file("Metadata/plate_1.gcode")?.async("string");
  assert.ok(gcode, "plate_1.gcode missing from sliced 3MF");
  assert.match(gcode, /M104 S249|M109 S249|M104 S253|M109 S253/, "Custom nozzle temp must land in G-code");
  assert.match(gcode, /M140 S76|M190 S76|M140 S72|M190 S72/, "Custom bed temp must land in G-code");

  const inspected = await inspectPrintFile(slicedPath, { model, plateIndex: 0 });
  assert.equal(inspected.model, model);
  assert.ok(inspected.maxNozzleTemperature >= 249 && inspected.maxNozzleTemperature <= 265, `maxNozzleTemperature=${inspected.maxNozzleTemperature}`);
  assert.ok(inspected.maxBedTemperature >= 72 && inspected.maxBedTemperature <= 80, `maxBedTemperature=${inspected.maxBedTemperature}`);
});

test("MCP counterpart_filament_presets and slice_stl custom_filaments work end-to-end", {
  skip: !fs.existsSync(STUDIO_APP) && !fs.existsSync(H3C_STUDIO_APP),
}, async t => {
  const slicerPath = fs.existsSync(H3C_STUDIO_APP) ? H3C_STUDIO_APP : STUDIO_APP;
  const model = fs.existsSync(H3C_STUDIO_APP) ? "h3c" : "p1s";
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-mcp-custom-"));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(repoRoot, "dist/index.js")],
    env: {
      ...process.env,
      BAMBU_MODEL: model,
      SLICER_TYPE: "bambustudio",
      SLICER_PATH: slicerPath,
      TEMP_DIR: path.join(scratch, "temp"),
      BAMBU_PRINTER_HOST: "127.0.0.1",
      BAMBU_PRINTER_SERIAL: "01P00A000000000",
      BAMBU_PRINTER_TOKEN: "12345678",
    },
  });
  const client = new Client({ name: "preset-test", version: "1.0.0" });
  await client.connect(transport);
  t.after(() => client.close().catch(() => {}));

  const listed = await client.listTools();
  const presetTool = listed.tools.find(tool => tool.name === "counterpart_filament_presets");
  assert.ok(presetTool?.inputSchema?.properties?.match, "counterpart_filament_presets must advertise match");

  const presetsReply = await client.callTool({
    name: "counterpart_filament_presets",
    arguments: { bambu_model: model, material: "PETG", query: "Translucent" },
  });
  assert.ok(!presetsReply.isError, "counterpart_filament_presets should succeed");
  const structured = presetsReply.structuredContent;
  assert.ok(structured, "counterpart_filament_presets must return structuredContent");
  const check = validator.getValidator(FILAMENT_PRESETS_OUTPUT_SCHEMA)(structured);
  assert.ok(check.valid, check.errorMessage);
  assert.ok(structured.presets.length >= 1);

  const matchReply = await client.callTool({
    name: "counterpart_filament_presets",
    arguments: { bambu_model: model, match: { material: "PLA", finish: "Silk", vendor: "Inland" } },
  });
  assert.ok(!matchReply.isError, "counterpart_filament_presets match should succeed");
  const matchedStructured = matchReply.structuredContent;
  assert.ok(validator.getValidator(FILAMENT_PRESETS_OUTPUT_SCHEMA)(matchedStructured).valid);
  assert.equal(matchedStructured.matchedMaterial, "PLA");
  assert.match(matchedStructured.matchedPreset?.displayName ?? "", /silk/i);

  const badMatch = await client.callTool({
    name: "counterpart_filament_presets",
    arguments: { bambu_model: model, match: { material: "", unknownKey: true } },
  }).catch(err => ({ isError: true, error: err }));
  assert.ok(badMatch.isError, "invalid match must fail");

  const stlPath = path.join(scratch, "part.stl");
  writeCubeStl(stlPath, 12);
  const sliceReply = await client.callTool({
    name: "slice_stl",
    arguments: {
      stl_path: stlPath,
      bambu_model: model,
      bed_type: "textured_plate",
      use_printer_filaments: false,
      custom_filaments: [{
        name: "MCP Custom Clear PETG",
        basePreset: structured.presets[0].id,
        vendor: "Inland",
        material: "PETG",
        colour: "#00000000",
        opacity: "clear",
        settings: {
          nozzleTempInitial: 251,
          nozzleTemp: 247,
          bedTempTexturedInitial: 74,
          bedTempTextured: 71,
          maxVolumetricSpeed: 5.2,
          flowRatio: 0.95,
        },
      }],
    },
  });
  assert.ok(!sliceReply.isError, `slice_stl failed: ${JSON.stringify(sliceReply.content)}`);
  const text = sliceReply.content.map(c => c.text ?? "").join("\n");
  const pathMatch = text.match(/(\/[^\s"'`]+\.3mf)/);
  assert.ok(pathMatch, `Expected sliced .3mf path in output: ${text}`);
  const zip = await JSZip.loadAsync(fs.readFileSync(pathMatch[1]));
  const settings = JSON.parse(await zip.file("Metadata/project_settings.config").async("string"));
  assert.equal(settings.nozzle_temperature?.[0], "247");
  assert.equal(settings.nozzle_temperature_initial_layer?.[0], "251");
  assert.equal(settings.textured_plate_temp?.[0], "71");
  assert.equal(settings.filament_max_volumetric_speed?.[0], "5.2");
  assert.equal(settings.filament_flow_ratio?.[0], "0.95");
});

test("matchFilamentPreset and parseFilamentPresetMatch handle variants, fibers, opacity, hardness, and invalid input", async () => {
  const { matchFilamentPreset, parseFilamentPresetMatch, FILAMENT_PRESETS_OUTPUT_SCHEMA } = await import("../dist/slicer/filament-presets.js");
  const { normalizeMaterial } = await import("../dist/safety/limits.js");
  const presets = [
    { id: "Generic PLA @BBL H3C", displayName: "Generic PLA", vendor: "Generic", material: "PLA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 220 } },
    { id: "Generic PLA Silk @BBL H3C", displayName: "Generic PLA Silk", vendor: "Generic", material: "PLA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 230 } },
    { id: "Bambu PLA Wood @BBL H3C", displayName: "Bambu PLA Wood", vendor: "Bambu Lab", material: "PLA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 220 } },
    { id: "Bambu PLA-CF @BBL H3C", displayName: "Bambu PLA-CF", vendor: "Bambu Lab", material: "PLA-CF", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 230 } },
    { id: "Generic PA @BBL H3C", displayName: "Generic PA", vendor: "Generic", material: "PA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 270 } },
    { id: "Generic PA-CF @BBL H3C", displayName: "Generic PA-CF", vendor: "Generic", material: "PA-CF", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 280 } },
    { id: "Bambu PETG Translucent @BBL H3C", displayName: "Bambu PETG Translucent", vendor: "Bambu Lab", material: "PETG", source: "system", defaultOpacity: "translucent", settings: { nozzleTemp: 255 } },
    { id: "Bambu PETG HF @BBL H3C", displayName: "Bambu PETG HF", vendor: "Bambu Lab", material: "PETG", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 245 } },
    { id: "Bambu TPU 85A @BBL H3C", displayName: "Bambu TPU 85A", vendor: "Bambu Lab", material: "TPU", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 225 } },
    { id: "Bambu TPU 95A HF @BBL H3C", displayName: "Bambu TPU 95A HF", vendor: "Bambu Lab", material: "TPU", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 240 } },
  ];

  // Silk PLA matches Generic PLA Silk, not plain PLA or Wood
  const silk = matchFilamentPreset(presets, { material: "PLA", finish: "Silk", vendor: "Inland" });
  assert.equal(silk.matchedMaterial, "PLA");
  assert.equal(silk.matchedPreset?.id, "Generic PLA Silk @BBL H3C");

  // Carbon Fiber PLA normalizes to PLA-CF (never CF-CF) and matches PLA-CF
  const cf = matchFilamentPreset(presets, { material: "Carbon Fiber PLA" });
  assert.equal(cf.matchedMaterial, "PLA-CF");
  assert.equal(cf.matchedPreset?.id, "Bambu PLA-CF @BBL H3C");

  const nylon = matchFilamentPreset(presets, { material: "Nylon" });
  assert.equal(nylon.matchedMaterial, "PA");
  assert.equal(normalizeMaterial(nylon.matchedMaterial), "PA");
  assert.equal(nylon.matchedPreset?.id, "Generic PA @BBL H3C");

  const nylonCf = matchFilamentPreset(presets, { material: "Nylon", finish: "Carbon Fiber" });
  assert.equal(nylonCf.matchedMaterial, "PA-CF");
  assert.equal(normalizeMaterial(nylonCf.matchedMaterial), "PA");
  assert.equal(nylonCf.matchedPreset?.id, "Generic PA-CF @BBL H3C");

  const silkPrefix = matchFilamentPreset(presets, { material: "Silk PLA" });
  assert.equal(silkPrefix.matchedMaterial, "PLA");
  assert.equal(silkPrefix.matchedPreset?.id, "Generic PLA Silk @BBL H3C");

  // Fiber-only material without a base polymer yields no match
  assert.deepEqual(matchFilamentPreset(presets, { material: "Carbon Fiber" }), {});

  // Clear PETG maps to Translucent PETG, not PETG HF
  const clearPetg = matchFilamentPreset(presets, { material: "PETG", opacity: "clear" });
  assert.equal(clearPetg.matchedMaterial, "PETG");
  assert.equal(clearPetg.matchedPreset?.id, "Bambu PETG Translucent @BBL H3C");

  // Hyphenated PET-G spellings (such as Inland PET-G) normalize to PETG without swallowing PET-CF/PET-GF
  const hyphenPetg = matchFilamentPreset(presets, { material: "PET-G Translucent", vendor: "Inland", opacity: "translucent" });
  assert.equal(hyphenPetg.matchedMaterial, "PETG");
  assert.equal(hyphenPetg.matchedPreset?.id, "Bambu PETG Translucent @BBL H3C");
  assert.equal(matchFilamentPreset(presets, { material: "PET-G", finish: "Carbon Fiber" }).matchedMaterial, "PETG-CF");
  assert.equal(matchFilamentPreset(presets, { material: "PET-GF" }).matchedMaterial, "PET-GF");
  assert.equal(normalizeMaterial("PET-G"), "PETG");
  assert.equal(normalizeMaterial("PET-G Translucent"), "PETG");
  assert.equal(normalizeMaterial("PET-G-CF"), "PETG");
  assert.equal(normalizeMaterial("PET-G+"), "PETG");
  assert.equal(normalizeMaterial("PET-GF"), "PET");
  assert.equal(normalizeMaterial("PET-CF"), "PET");

  // Plain PETG skips special blends (Translucent & HF) when no plain PETG preset exists
  const plainPetg = matchFilamentPreset(presets, { material: "PETG" });
  assert.equal(plainPetg.matchedMaterial, "PETG");
  assert.equal(plainPetg.matchedPreset, undefined);

  // Hardness mismatch rejects 85A when 95A HF is requested
  const tpu = matchFilamentPreset(presets, { material: "TPU", finish: "95A High Flow" });
  assert.equal(tpu.matchedMaterial, "TPU");
  assert.equal(tpu.matchedPreset?.id, "Bambu TPU 95A HF @BBL H3C");

  // Clear preset beats opaque Generic PETG when matching opacity: "clear"
  const clearCatalog = [
    { id: "Generic PETG @BBL H3C", displayName: "Generic PETG", vendor: "Generic", material: "PETG", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 255 } },
    { id: "Inland Clear PETG", displayName: "Inland Clear PETG", vendor: "Inland", material: "PETG", source: "user", defaultOpacity: "clear", settings: { nozzleTemp: 250 } },
  ];
  assert.equal(matchFilamentPreset(clearCatalog, { material: "PETG", opacity: "clear" }).matchedPreset?.id, "Inland Clear PETG");
  assert.equal(matchFilamentPreset(clearCatalog, { material: "PETG", opacity: "opaque" }).matchedPreset?.id, "Generic PETG @BBL H3C");

  // TPU for AMS is Shore 68D: soft 95A TPU must not fall back to it, while 68D / TPU for AMS matches it
  const amsTpuOnly = [
    { id: "Bambu TPU for AMS @BBL H3C", displayName: "Bambu TPU for AMS", vendor: "Bambu Lab", material: "TPU-AMS", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 230 } },
  ];
  assert.equal(matchFilamentPreset(amsTpuOnly, { material: "TPU", finish: "95A" }).matchedPreset, undefined);
  assert.equal(matchFilamentPreset(amsTpuOnly, { material: "TPU", finish: "68D" }).matchedPreset?.id, "Bambu TPU for AMS @BBL H3C");
  assert.equal(matchFilamentPreset(amsTpuOnly, { material: "TPU for AMS" }).matchedPreset?.id, "Bambu TPU for AMS @BBL H3C");

  // Support materials stay distinct from regular PLA/PA/ABS presets (even when filament_type is PLA/PA/ABS)
  const supportCatalog = [
    ...presets,
    { id: "Bambu Support For PLA @BBL H3C", displayName: "Bambu Support For PLA", vendor: "Bambu Lab", material: "PLA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 220 } },
    { id: "Bambu Support For PLA/PETG @BBL H3C", displayName: "Bambu Support For PLA/PETG", vendor: "Bambu Lab", material: "PLA", source: "system", defaultOpacity: "clear", settings: { nozzleTemp: 230 } },
    { id: "Bambu Support For PA/PET @BBL H3C", displayName: "Bambu Support For PA/PET", vendor: "Bambu Lab", material: "PA", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 280 } },
    { id: "Bambu Support for ABS @BBL H3C", displayName: "Bambu Support for ABS", vendor: "Bambu Lab", material: "ABS", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 260 } },
    { id: "Bambu ABS @BBL H3C", displayName: "Bambu ABS", vendor: "Bambu Lab", material: "ABS", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 270 } },
    { id: "Bambu PA6-CF @BBL H3C", displayName: "Bambu PA6-CF", vendor: "Bambu Lab", material: "PA6-CF", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 290 } },
    { id: "Bambu PAHT-CF @BBL H3C", displayName: "Bambu PAHT-CF", vendor: "Bambu Lab", material: "PA-CF", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 290 } },
  ];
  const supPlaPetg = matchFilamentPreset(supportCatalog, { material: "Support for PLA/PETG" });
  assert.equal(supPlaPetg.matchedMaterial, "SUPPORT-PLA");
  assert.equal(normalizeMaterial(supPlaPetg.matchedMaterial), "SUPPORT-PLA");
  assert.equal(supPlaPetg.matchedPreset?.id, "Bambu Support For PLA/PETG @BBL H3C");
  const supPla = matchFilamentPreset(supportCatalog, { material: "Support for PLA" });
  assert.equal(supPla.matchedMaterial, "SUPPORT-PLA");
  assert.equal(supPla.matchedPreset?.id, "Bambu Support For PLA @BBL H3C");
  const supPa = matchFilamentPreset(supportCatalog, { material: "Support for PA/PET" });
  assert.equal(supPa.matchedMaterial, "SUPPORT-PA");
  assert.equal(normalizeMaterial(supPa.matchedMaterial), "SUPPORT-PA");
  assert.equal(supPa.matchedPreset?.id, "Bambu Support For PA/PET @BBL H3C");
  const supAbs = matchFilamentPreset(supportCatalog, { material: "Support for ABS" });
  assert.equal(supAbs.matchedMaterial, "ABS");
  assert.equal(supAbs.matchedPreset?.id, "Bambu Support for ABS @BBL H3C");
  assert.equal(matchFilamentPreset(supportCatalog, { material: "PA6-CF", vendor: "Bambu Lab" }).matchedPreset?.id, "Bambu PA6-CF @BBL H3C");
  assert.equal(matchFilamentPreset(supportCatalog, { material: "PAHT-CF", vendor: "Bambu Lab" }).matchedPreset?.id, "Bambu PAHT-CF @BBL H3C");

  // Compound polymers (PC-ABS, PLA-PETG) never satisfy unblended single-polymer requests
  const compoundCatalog = [
    { id: "Generic PC-ABS @BBL H3C", displayName: "Generic PC-ABS", vendor: "Generic", material: "PC-ABS", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 275 } },
    { id: "Generic PLA-PETG @BBL H3C", displayName: "Generic PLA-PETG", vendor: "Generic", material: "PLA-PETG", source: "system", defaultOpacity: "opaque", settings: { nozzleTemp: 235 } },
  ];
  assert.equal(matchFilamentPreset(compoundCatalog, { material: "PC" }).matchedPreset, undefined);
  assert.equal(matchFilamentPreset(compoundCatalog, { material: "ABS" }).matchedPreset, undefined);
  assert.equal(matchFilamentPreset(compoundCatalog, { material: "PLA" }).matchedPreset, undefined);
  const pcAbs = matchFilamentPreset(compoundCatalog, { material: "PC-ABS" });
  assert.equal(pcAbs.matchedMaterial, "PC-ABS");
  assert.equal(pcAbs.matchedPreset?.id, "Generic PC-ABS @BBL H3C");
  assert.equal(matchFilamentPreset(compoundCatalog, { material: "ABS-PC" }).matchedPreset?.id, "Generic PC-ABS @BBL H3C");

  // Strict input parsing
  assert.deepEqual(parseFilamentPresetMatch({ material: " PLA ", finish: " Silk ", opacity: "opaque" }), { material: "PLA", finish: "Silk", opacity: "opaque" });
  assert.throws(() => parseFilamentPresetMatch({ material: "" }), /non-empty/);
  assert.throws(() => parseFilamentPresetMatch({ material: "PLA", extra: true }), /Unknown match property/);
  assert.throws(() => parseFilamentPresetMatch({ material: "PLA\nBAD" }), /control characters/);
  assert.throws(() => parseFilamentPresetMatch({ material: "PLA", opacity: "frosted" }), /opacity/);

  // Output schema declares matchedMaterial and matchedPreset
  assert.ok(FILAMENT_PRESETS_OUTPUT_SCHEMA.properties.matchedMaterial);
  assert.ok(FILAMENT_PRESETS_OUTPUT_SCHEMA.properties.matchedPreset);
});
