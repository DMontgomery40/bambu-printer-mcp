import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import {
  BambuImplementation,
  compactPrintResult,
  defaultHmsClearStateDir,
  resolveMqttBrokerConfig,
  resolveTimelapse,
  summarizeCompactStatusExtras,
} from "../dist/printers/bambu.js";
import { assertBambuNativeAvailable, bambuNativeManagedPaths } from "../dist/bambu-native.js";
import { inspectPrintFile } from "../dist/safety/print-file.js";

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-triage-261-"));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

async function buildMinimal3mf(dir, name, { currBedType, plateBedType }) {
  const zip = new JSZip();
  zip.file(
    "Metadata/project_settings.config",
    JSON.stringify({
      printer_model: "Bambu Lab X2D",
      nozzle_diameter: ["0.4", "0.4"],
      filament_type: ["PLA"],
      curr_bed_type: currBedType,
      printable_area: ["0x0", "325x0", "325x320", "0x320"],
      printable_height: "325",
    })
  );
  zip.file(
    "Metadata/plate_1.json",
    JSON.stringify({
      bed_type: plateBedType,
      filament_ids: [0],
      bbox_all: [10, 10, 50, 50],
    })
  );
  zip.file(
    "Metadata/plate_1.gcode",
    [
      "; model_id = N6",
      "; printer_model = Bambu Lab X2D",
      "; nozzle_diameter = 0.4,0.4",
      "; filament_type = PLA",
      "; filament_colour = #FFFFFF",
      `; curr_bed_type = ${currBedType}`,
      "; filament_map = 1",
      "; physical_extruder_map = 0,1",
      "M104 S200",
      "M140 S55",
      "G28",
      "G1 X20 Y20 Z0.2 E1",
      "M104 S0",
      "M140 S0",
    ].join("\n")
  );
  const filePath = path.join(dir, name);
  fs.writeFileSync(filePath, await zip.generateAsync({ type: "nodebuffer" }));
  return filePath;
}

// --- #261: HMS clear confirmation persists across restarts and sibling processes ---

test("#261: pending HMS clear confirmation persists across server restarts and sibling sessions", async () => {
  await withTempDir(async dir => {
    const serial = "20PTEST00000001";
    const fault = { attr: 0x03001a00, code: 0x00020001 };
    const expectedKey = `hms:${fault.attr}:${fault.code}`;

    // Session A clears an active HMS error (even if readback is unconfirmed).
    const sessionA = new BambuImplementation(async () => true, { hmsClearStateDir: dir });
    // Session B was already running before Session A cleared.
    let sessionBPrompts = [];
    const sessionB = new BambuImplementation(async msg => {
      sessionBPrompts.push(msg);
      return true;
    }, { hmsClearStateDir: dir });

    let sent = 0;
    sessionA.getSafetyStatus = async () => {
      if (sent > 0) throw new Error("readback timed out");
      return {
        connected: true,
        serial,
        observedSerial: serial,
        model: "x2d",
        raw: { gcode_state: "FAILED", task_id: "7", subtask_name: "part", print_error: 0, hms: [fault] },
      };
    };
    sessionA.getPrinter = async () => ({
      publish: async () => { sent++; },
    });

    const clearRes = await sessionA.clearHmsErrors("127.0.0.1", serial, "DUMMY");
    assert.equal(clearRes.status, "unconfirmed");
    assert.deepEqual(sessionA.clearedErrors.get(serial), [expectedKey]);

    // Sibling Session B sees the persisted pending clear immediately.
    assert.deepEqual(sessionB.clearedErrors.get(serial), [expectedKey]);

    // Fresh Session C (post-restart) also enforces the physical confirmation prompt.
    let sessionCPrompts = [];
    const sessionC = new BambuImplementation(async msg => {
      sessionCPrompts.push(msg);
      return true;
    }, { hmsClearStateDir: dir });

    const cleanStatus = {
      connected: true,
      serial,
      observedSerial: serial,
      model: "x2d",
      raw: { gcode_state: "IDLE", print_error: 0, hms: [] },
    };
    const fakeInspection = {
      model: "x2d",
      nozzleDiameters: [0.4, 0.4],
      materials: ["PLA"],
      usedFilamentPositions: [0],
      sha256: "a".repeat(64),
      maxNozzleTemperature: 210,
      maxBedTemperature: 55,
      maxChamberTemperature: 0,
      selectsAms: false,
    };
    const preflight = await sessionC.confirmPrintPreflight(serial, cleanStatus, fakeInspection);
    assert.equal(sessionCPrompts.length, 1);
    assert.match(sessionCPrompts[0], /0300-1A00-0002-0001/);

    // A concurrent session clearing even the SAME code again after preflight blocks
    // assertPrintPreflight and survives when sessionC acknowledges only its own occurrence.
    sessionB.clearedErrors.add(serial, [expectedKey]);
    assert.throws(
      () => sessionC.assertPrintPreflight(cleanStatus, preflight),
      /New hardware error clears were recorded during preflight/
    );
    sessionC.recordCheckedJob("127.0.0.1", serial, "part.3mf", fakeInspection, {
      sha256: "a".repeat(64),
      model: "x2d",
      maxNozzleTemperature: 210,
      maxBedTemperature: 55,
      maxChamberTemperature: 0,
      materials: ["PLA"],
    }, true, preflight.clearedTokens);
    assert.deepEqual(sessionC.clearedErrors.get(serial), [expectedKey]);

    // Calling recordCheckedJob without acknowledgedClearedTokens must never wipe pending clears.
    sessionC.recordCheckedJob("127.0.0.1", serial, "raw.gcode", fakeInspection, {
      sha256: "b".repeat(64),
      model: "x2d",
      maxNozzleTemperature: 210,
      maxBedTemperature: 55,
      maxChamberTemperature: 0,
      materials: ["PLA"],
    });
    assert.deepEqual(sessionC.clearedErrors.get(serial), [expectedKey]);

    // Acknowledging the newer occurrence removes the record cleanly.
    const latest = sessionC.clearedErrors.snapshot(serial);
    sessionC.clearedErrors.acknowledgeTokens(serial, latest.tokens);
    assert.equal(sessionC.clearedErrors.get(serial), undefined);
    const sessionD = new BambuImplementation(async () => true, { hmsClearStateDir: dir });
    assert.equal(sessionD.clearedErrors.get(serial), undefined);
  });
});

test("#261: ClearedErrorRecords fails closed on unwritable directory and corrupt JSON", async () => {
  await withTempDir(async dir => {
    const serial = "20PTEST00000002";
    // Point hmsClearStateDir under a regular file so mkdir/save fails with ENOTDIR.
    const blockerFile = path.join(dir, "not-a-dir");
    fs.writeFileSync(blockerFile, "x");
    const unwritable = new BambuImplementation(async () => true, { hmsClearStateDir: path.join(blockerFile, "sub") });
    unwritable.clearedErrors.add(serial, ["print_error:42"]);
    const unwritablePending = unwritable.clearedErrors.get(serial);
    assert.ok(unwritablePending?.includes("print_error:42"), `expected in-memory code kept, got ${JSON.stringify(unwritablePending)}`);

    // Read-only parent directory (readdir sees ENOENT for serial subdir, mkdir fails EACCES):
    // must still keep the unsaved code in memory instead of returning undefined.
    const roDir = path.join(dir, "ro-dir");
    fs.mkdirSync(roDir, { mode: 0o500 });
    try {
      const roPrinter = new BambuImplementation(async () => true, { hmsClearStateDir: roDir });
      roPrinter.clearedErrors.add(serial, ["print_error:43"]);
      assert.deepEqual(roPrinter.clearedErrors.get(serial), ["print_error:43"]);
    } finally {
      fs.chmodSync(roDir, 0o700);
    }

    // Corrupt JSON file on disk must fail closed with an unreadable marker, never undefined.
    const stateDir = path.join(dir, "corrupt-state");
    const writer = new BambuImplementation(async () => true, { hmsClearStateDir: stateDir });
    writer.clearedErrors.add(serial, ["print_error:7"]);
    const serialDirs = fs.readdirSync(stateDir);
    assert.equal(serialDirs.length, 1);
    const sDir = path.join(stateDir, serialDirs[0]);
    fs.writeFileSync(path.join(sDir, "corrupt.json"), "{not-valid-json");
    const reader = new BambuImplementation(async () => true, { hmsClearStateDir: stateDir });
    const pending = reader.clearedErrors.get(serial);
    assert.ok(pending?.includes("unknown:unreadable_hms_clear_record"), `expected fail-closed sentinel, got ${JSON.stringify(pending)}`);
  });
});

test("#261: defaultHmsClearStateDir honors BAMBU_HMS_CLEAR_STATE_DIR and XDG_CONFIG_HOME", () => {
  assert.equal(
    defaultHmsClearStateDir({ BAMBU_HMS_CLEAR_STATE_DIR: "/tmp/custom-hms" }),
    "/tmp/custom-hms"
  );
  assert.equal(
    defaultHmsClearStateDir({ XDG_CONFIG_HOME: "/tmp/xdg-home" }),
    path.join("/tmp/xdg-home", "bambu-printer-mcp", "hms-clear")
  );
});

// --- #264: Linux BAMBU_NATIVE_HELPER fails closed instead of falling back ---

test("#264: Linux BAMBU_NATIVE_HELPER pointing to a non-executable file refuses instead of falling back", async () => {
  await withTempDir(async dir => {
    const origPlatform = process.platform;
    const origArch = process.arch;
    const origHome = process.env.BAMBU_NATIVE_HOME;
    const origHelper = process.env.BAMBU_NATIVE_HELPER;
    try {
      Object.defineProperty(process, "platform", { value: "linux", configurable: true });
      Object.defineProperty(process, "arch", { value: "x64", configurable: true });
      process.env.BAMBU_NATIVE_HOME = dir;

      // Create an executable managed helper so fallback would have succeeded previously.
      const managed = bambuNativeManagedPaths(process.env);
      fs.mkdirSync(path.dirname(managed.helper), { recursive: true });
      fs.writeFileSync(managed.helper, "#!/bin/sh\nexit 0\n", { mode: 0o755 });

      // Create a configured helper missing +x.
      const nonExec = path.join(dir, "custom-helper");
      fs.writeFileSync(nonExec, "#!/bin/sh\nexit 0\n", { mode: 0o644 });
      process.env.BAMBU_NATIVE_HELPER = nonExec;

      assert.throws(
        () => assertBambuNativeAvailable(),
        /BAMBU_NATIVE_HELPER is .*custom-helper, which is not an executable file/
      );

      // Missing file also fails loudly instead of falling back.
      process.env.BAMBU_NATIVE_HELPER = path.join(dir, "does-not-exist");
      assert.throws(
        () => assertBambuNativeAvailable(),
        /BAMBU_NATIVE_HELPER is .*does-not-exist, which is not an executable file/
      );
    } finally {
      Object.defineProperty(process, "platform", { value: origPlatform, configurable: true });
      Object.defineProperty(process, "arch", { value: origArch, configurable: true });
      if (origHome === undefined) delete process.env.BAMBU_NATIVE_HOME;
      else process.env.BAMBU_NATIVE_HOME = origHome;
      if (origHelper === undefined) delete process.env.BAMBU_NATIVE_HELPER;
      else process.env.BAMBU_NATIVE_HELPER = origHelper;
    }
  });
});

// --- #266: 3D Effect plate support + clear bed_type mismatch error ---

test("#266: inspectPrintFile accepts 3d_effect_plate and maps native 3deffect", async () => {
  await withTempDir(async dir => {
    const filePath = await buildMinimal3mf(dir, "effect.3mf", {
      currBedType: "3D Effect Plate",
      plateBedType: "3d_effect_plate",
    });
    const inspected = await inspectPrintFile(filePath, {
      model: "x2d",
      plateIndex: 0,
      bedType: "3d_effect_plate",
      bedTypeSource: "bed_type argument",
    });
    assert.equal(inspected.bedType, "3d_effect_plate");

    // Verify native helper maps 3d_effect_plate -> 3deffect (Studio SelectMachine.cpp).
    const cpp = fs.readFileSync(path.resolve("native/bambu-native-print.cpp"), "utf8");
    assert.match(cpp, /bedType == "3d_effect_plate" \|\| bedType == "3deffect".*"3deffect"/);
  });
});

test("#266: bed_type mismatch error names the file plate and whether the expected plate came from default", async () => {
  await withTempDir(async dir => {
    const hotFile = await buildMinimal3mf(dir, "hot.3mf", {
      currBedType: "High Temp Plate",
      plateBedType: "hot_plate",
    });
    await assert.rejects(
      inspectPrintFile(hotFile, {
        model: "x2d",
        plateIndex: 0,
        bedType: "textured_plate",
        bedTypeSource: "default",
      }),
      /default \(textured_plate\) contradicts the sliced file \(hot_plate\); pass bed_type: "hot_plate"/
    );

    const engFile = await buildMinimal3mf(dir, "eng.3mf", {
      currBedType: "Engineering Plate",
      plateBedType: "eng_plate",
    });
    await assert.rejects(
      inspectPrintFile(engFile, {
        model: "x2d",
        plateIndex: 0,
        bedType: "textured_plate",
        bedTypeSource: "default",
      }),
      /contradicts the sliced file \(engineering_plate\); pass bed_type: "engineering_plate"/
    );

    // Unknown custom plate must not suggest an invalid bed_type enum value.
    const customFile = await buildMinimal3mf(dir, "satin.3mf", {
      currBedType: "Satin Plate",
      plateBedType: "satin_plate",
    });
    await assert.rejects(
      inspectPrintFile(customFile, {
        model: "x2d",
        plateIndex: 0,
        bedType: "textured_plate",
        bedTypeSource: "default",
      }),
      err => /contradicts the sliced file \(satin plate\); re-slice with the intended bed/.test(err.message) && !/pass bed_type:/.test(err.message)
    );
  });
});

// --- #262: compact status and compact camera_snapshot ---

test("#262: compact status summarizes HMS (including hidden), print_error, and active tray without raw", () => {
  const serial = "20P00A000000001";
  const raw = {
    gcode_state: "RUNNING",
    print_error: 0,
    hms: [
      { attr: 0x05000600, code: 0x00020070 }, // X2D hidden notice
      { attr: 0x03001a00, code: 0x00020001 }, // regular alarm
    ],
    device: {
      extruder: {
        state: 0,
        info: [
          { id: 0, snow: 0x0001, temp: 220 },
          { id: 1, snow: 0xffff, temp: 25 },
        ],
      },
    },
    ams: {
      tray_now: "1",
      tray_exist_bits: "3",
      ams: [
        {
          id: "0",
          tray: [
            { id: "0", tray_type: "PLA", tray_color: "FFFFFFFF", remain: 80 },
            { id: "1", tray_type: "PETG", tray_color: "00FF00FF", remain: 45 },
            { id: "2", tray_type: "ABS", tray_color: "FF0000FF", remain: 50 },
          ],
        },
        {
          id: "128",
          tray_exist_bits: "1",
          tray: [
            { id: "0", tray_type: "PA-CF", tray_color: "222222FF", remain: 70 },
            { id: "1", tray_type: "BOGUS", tray_color: "333333FF", remain: 10 },
          ],
        },
      ],
    },
    vir_slot: [{ id: "255", tray_type: "TPU", tray_color: "112233FF", remain: 100 }],
  };

  const extras = summarizeCompactStatusExtras(raw, serial, "X2D");
  assert.equal(extras.print_error, 0);
  assert.equal(extras.hms.length, 2);
  assert.equal(extras.hms[0].code, "0500-0600-0002-0070");
  assert.equal(extras.hms[0].hidden, true);
  assert.equal(extras.hms[1].code, "0300-1A00-0002-0001");
  assert.equal(extras.hms[1].hidden, undefined);

  // Absent slot 2 (not in tray_exist_bits) and invalid AMS-HT localId 1 must be excluded.
  assert.equal(extras.trays.length, 4);
  assert.equal(extras.trays.some(t => t.slot === 2), false);
  assert.equal(extras.trays.some(t => t.material === "BOGUS"), false);
  assert.equal(extras.trays.some(t => t.slot === 128 && t.material === "PA-CF"), true);
  const activeTray = extras.trays.find(t => t.active);
  assert.equal(activeTray?.slot, 1);
  assert.equal(activeTray?.material, "PETG");
  assert.equal(activeTray?.color, "#00FF00");
  const extTray = extras.trays.find(t => t.external);
  assert.equal(extTray?.slot, 255);
  assert.equal(extTray?.label, "Right external");

  // Missing print_error / hms must be reported as unknown, never coerced to 0 / [].
  const unknownExtras = summarizeCompactStatusExtras({ gcode_state: "IDLE" }, serial, "X2D");
  assert.equal(unknownExtras.print_error, null);
  assert.equal(unknownExtras.print_error_unknown, true);
  assert.equal(unknownExtras.hms, null);
  assert.equal(unknownExtras.hms_unknown, true);

  // H3C compact status must ignore non-external vir_slot IDs without throwing.
  const h3cExtras = summarizeCompactStatusExtras(
    { gcode_state: "IDLE", print_error: 0, hms: [], vir_slot: [{ id: "0", tray_type: "PLA" }, { id: "248", tray_type: "TPU" }] },
    "32X00A000000001",
    "H3C"
  );
  assert.equal(h3cExtras.trays.length, 1);
  assert.equal(h3cExtras.trays[0].slot, 248);
});

test("#262: cameraSnapshot compact: true requires savePath and omits base64 when saved", async () => {
  await withTempDir(async dir => {
    const bambu = new BambuImplementation();
    await assert.rejects(
      bambu.cameraSnapshot("127.0.0.1", "20PTEST00000001", "DUMMY", {
        bambuModel: "x2d",
        compact: true,
      }),
      /requires save_path/
    );

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    bambu.fetchRtspCameraFrame = async () => jpeg;
    const outPath = path.join(dir, "frame.jpg");
    const compact = await bambu.cameraSnapshot("127.0.0.1", "20PTEST00000001", "DUMMY", {
      bambuModel: "x2d",
      savePath: outPath,
      compact: true,
    });
    assert.equal(compact.status, "success");
    assert.equal(compact.savedTo, outPath);
    assert.equal(compact.sizeBytes, jpeg.length);
    assert.equal("base64" in compact, false);
    assert.equal(typeof compact.capturedAt, "string");
    assert.deepEqual(fs.readFileSync(outPath), jpeg);

    const full = await bambu.cameraSnapshot("127.0.0.1", "20PTEST00000001", "DUMMY", {
      bambuModel: "x2d",
      savePath: outPath,
    });
    assert.equal(full.base64, jpeg.toString("base64"));
  });
});

// --- #267: BAMBU_MQTT_HOST / BAMBU_MQTT_PORT validation ---

test("#267: resolveMqttBrokerConfig parses valid host/port and rejects malformed values", () => {
  assert.deepEqual(resolveMqttBrokerConfig({}), {});
  assert.deepEqual(
    resolveMqttBrokerConfig({ BAMBU_MQTT_HOST: "127.0.0.1", BAMBU_MQTT_PORT: "8884" }),
    { host: "127.0.0.1", port: 8884 }
  );
  assert.deepEqual(
    resolveMqttBrokerConfig({ BAMBU_MQTT_HOST: "[::1]", BAMBU_MQTT_PORT: "8883" }),
    { host: "[::1]", port: 8883 }
  );
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_HOST: "mqtts://127.0.0.1" }), /Invalid BAMBU_MQTT_HOST/);
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_HOST: "user@127.0.0.1" }), /Invalid BAMBU_MQTT_HOST/);
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_HOST: "127.0.0.1:8884" }), /BAMBU_MQTT_PORT/);
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_PORT: "0" }), /Invalid BAMBU_MQTT_PORT/);
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_PORT: "70000" }), /Invalid BAMBU_MQTT_PORT/);
  assert.throws(() => resolveMqttBrokerConfig({ BAMBU_MQTT_PORT: "abc" }), /Invalid BAMBU_MQTT_PORT/);
});

test("#267: BambuImplementation routes default-host MQTT through mqttTarget without hijacking other hosts", async () => {
  const seenConfigs = [];
  const bambu = new BambuImplementation(undefined, {
    mqttTarget: host => (host === "192.168.1.50" ? { host: "127.0.0.1", port: 8884 } : undefined),
  });
  // Intercept connectOnce on the underlying store to inspect the created TolerantBambuClient config.
  bambu.printerStore.connectOnce = async (_key, create) => {
    const client = create();
    seenConfigs.push({ host: client.config.host, port: client.config.port });
    return client;
  };
  await bambu.printerStore.getPrinter("192.168.1.50", "20PTEST00000001", "DUMMY123");
  await bambu.printerStore.getPrinter("192.168.1.99", "20PTEST00000002", "DUMMY456");
  assert.deepEqual(seenConfigs, [
    { host: "127.0.0.1", port: 8884 },
    { host: "192.168.1.99", port: 8883 },
  ]);
});

// --- #265: BAMBU_DEFAULT_TIMELAPSE ---

test("#265: resolveTimelapse honors explicit argument over BAMBU_DEFAULT_TIMELAPSE and rejects invalid env", () => {
  assert.equal(resolveTimelapse(undefined, {}), false);
  assert.equal(resolveTimelapse(undefined, { BAMBU_DEFAULT_TIMELAPSE: "true" }), true);
  assert.equal(resolveTimelapse(undefined, { BAMBU_DEFAULT_TIMELAPSE: "1" }), true);
  assert.equal(resolveTimelapse(undefined, { BAMBU_DEFAULT_TIMELAPSE: "false" }), false);
  assert.equal(resolveTimelapse(false, { BAMBU_DEFAULT_TIMELAPSE: "true" }), false);
  assert.equal(resolveTimelapse(true, { BAMBU_DEFAULT_TIMELAPSE: "false" }), true);
  assert.throws(() => resolveTimelapse("yes", {}), /timelapse must be a boolean/);
  assert.throws(() => resolveTimelapse(undefined, { BAMBU_DEFAULT_TIMELAPSE: "sometimes" }), /Invalid BAMBU_DEFAULT_TIMELAPSE/);
});

// --- #262: compactPrintResult ---

test("#262: compactPrintResult summarizes long native progress updates while keeping terminal/error lines", () => {
  const updates = [
    "local MQTT connection ok",
    ...Array.from({ length: 40 }, (_, i) => `status=1 progress=${i + 1}%`),
    "native_print result=0",
  ];
  const compacted = compactPrintResult({ status: "success", route: "bambu:///local", updates });
  assert.equal(compacted.updateCount, 42);
  assert.equal(compacted.updates.length, 6);
  assert.equal(compacted.updates[0], "local MQTT connection ok");
  assert.equal(compacted.updates.at(-1), "native_print result=0");
});
