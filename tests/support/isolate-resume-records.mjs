// One resume-record and HMS-clear-record folder per test process, inherited by the servers it starts and removed when it exits.
// A test that checks resume across servers gives each server its own folder (safety-dispatch.test.mjs).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "bambu-resume-test-"));
const hmsDir = mkdtempSync(join(tmpdir(), "bambu-hms-clear-test-"));
process.env.BAMBU_RESUME_STATE_DIR = dir;
process.env.BAMBU_HMS_CLEAR_STATE_DIR = hmsDir;
process.on("exit", () => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(hmsDir, { recursive: true, force: true });
});
