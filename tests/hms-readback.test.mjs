import { test } from "node:test";
import assert from "node:assert/strict";
import { BambuImplementation } from "../dist/printers/bambu.js";

// #196: the A1 mini dropped print_error but kept its clump alarm. These numeric
// fields are reconstructed from the reporter's displayed codes, not a capture.
const serial = "030TEST";
const clump = { attr: 0x03001a00, code: 0x00020001 };
const hmsKey = "hms:" + clump.attr + ":" + clump.code;
const printKey = "print_error:" + 0x03008014;

async function clear(after, native = false, readSerial = serial) {
  const printer = new BambuImplementation(async () => true);
  let sent = 0;
  printer.getSafetyStatus = async () => {
    if (sent && after instanceof Error) throw after;
    const raw = { gcode_state: "FAILED", print_type: "idle", task_id: "1", subtask_name: "bracket",
      print_error: 0x03008014, hms: [clump], ...(sent ? after : {}) };
    return { connected: true, serial, observedSerial: sent ? readSerial : serial, model: "a1mini", raw };
  };
  printer.getPrinter = async () => ({ publish: async message => {
    assert.equal(message.print.command, "clean_print_error");
    sent++;
  } });
  const dispatch = native ? async (_active, recheck) => { await recheck(); sent++; } : undefined;
  const result = await printer.clearHmsErrors("127.0.0.1", serial, "DUMMY", dispatch);
  assert.equal(sent, 1);
  assert.deepEqual(result.requested_codes, [hmsKey, printKey]);
  assert.deepEqual(printer.clearedErrors.get(serial), [hmsKey, printKey], "retain the physical inspection prompt");
  return result;
}

for (const native of [false, true]) {
  test(`a remaining clump alarm is reported after clearing (${native ? "native" : "MQTT"})`, async () => {
    const result = await clear({ print_error: 0 }, native);
    assert.equal(result.status, "still_present");
    assert.deepEqual(result.cleared_codes, [printKey]);
    assert.deepEqual(result.remaining_codes, [hmsKey]);
    assert.match(result.message, /0300-1A00-0002-0001/);
  });
}

test("a new error is shown, never cleared automatically", async () => {
  const result = await clear({ print_error: 7, hms: [] });
  assert.equal(result.status, "still_present");
  assert.deepEqual(result.remaining_codes, ["print_error:7"]);
  assert.deepEqual(result.cleared_codes, [hmsKey, printKey]);
});

for (const [label, after] of [
  ["timeout", new Error("offline")], ["new job", { task_id: "2", print_error: 0, hms: [] }],
  ["missing HMS", { hms: undefined }], ["malformed HMS", { hms: [{}] }], ["malformed print error", { print_error: null }],
]) test(`clear stays unconfirmed on ${label} and is never repeated`, async () => {
  const result = await clear(after);
  assert.equal(result.status, "unconfirmed");
  assert.deepEqual(result.cleared_codes, []);
  assert.equal(result.remaining_codes, undefined);
});

test("a readback which lost the observed printer identity cannot confirm a clear", async () => {
  const result = await clear({ print_error: 0, hms: [] }, false, null);
  assert.equal(result.status, "unconfirmed");
  assert.deepEqual(result.cleared_codes, []);
});
