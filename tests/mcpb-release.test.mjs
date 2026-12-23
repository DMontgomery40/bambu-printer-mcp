import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { RELEASE_HELPER } from "../scripts/native-release.mjs";
import { copyNativeFiles } from "../scripts/package-mcpb.mjs";
import { trackedMkdtempSync } from "./support/temp.mjs";

// Which native files reach the desktop extension, and how the tag workflow supplies the macOS helper. The archive
// itself is built, extracted and run in mcpb-packaging.test.mjs.
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BYTES = "helper from macOS CI", HASH = createHash("sha256").update(BYTES).digest("hex");
const SOURCES = ["bambu-native-mac.cpp", "bambu-native-print.cpp"];

/** A checkout whose native/ also holds local builds, and an empty staging directory. */
function fixture() {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-mcpb-native-files-"));
  const root = path.join(directory, "checkout"), staging = path.join(directory, "staging"), helper = path.join(root, RELEASE_HELPER);
  fs.mkdirSync(path.dirname(helper), { recursive: true });
  fs.mkdirSync(staging);
  for (const name of SOURCES) fs.writeFileSync(path.join(root, "native", name), "source");
  for (const name of ["bambu-native-print", "bambu-native-print-old", "macos-universal/bambu-native-print.tmp.1"]) {
    fs.writeFileSync(path.join(root, "native", name), "a developer's own build", { mode: 0o755 });
  }
  fs.writeFileSync(helper, BYTES, { mode: 0o644 });
  const staged = () => fs.readdirSync(path.join(staging, "native"), { recursive: true }).map(name => name.split(path.sep).join("/")).sort();
  return { root, staging, helper, staged };
}

test("a helper nobody identified stays out of the extension, even at the release path", () => {
  const { root, staging, staged } = fixture();
  copyNativeFiles({ root, staging });
  assert.deepEqual(staged(), SOURCES);
});

test("the identified release helper is the only binary packed, and is made executable", () => {
  const { root, staging, staged } = fixture();
  copyNativeFiles({ root, staging, helperSha256: HASH });
  assert.deepEqual(staged(), [...SOURCES, "macos-universal", "macos-universal/bambu-native-print"]);
  const packed = path.join(staging, RELEASE_HELPER);
  assert.equal(fs.readFileSync(packed, "utf8"), BYTES);
  if (process.platform !== "win32") assert.equal(fs.statSync(packed).mode & 0o777, 0o755);
});

test("packing stops when the expected helper is unidentified, changed or missing", () => {
  for (const [helperSha256, message, prepare] of [
    ["", /SHA-256.*required/],
    ["abc", /SHA-256.*required/],
    [HASH.toUpperCase(), /SHA-256.*required/],
    [HASH, /checksum mismatch/, helper => fs.appendFileSync(helper, "x")],
    [HASH, /ENOENT.*macos-universal/, helper => fs.rmSync(helper)],
  ]) {
    const { root, staging, helper, staged } = fixture();
    prepare?.(helper);
    assert.throws(() => copyNativeFiles({ root, staging, helperSha256 }), message);
    assert.deepEqual(staged(), SOURCES);
  }
});

test("package:mcpb reads the helper's SHA-256 from the environment", () => {
  // An unset GitHub job output arrives as an empty string. This stops before anything is installed or packed.
  const unidentified = spawnSync(process.execPath, [path.join(ROOT, "scripts/package-mcpb.mjs")],
    { encoding: "utf8", timeout: 60_000, env: { ...process.env, NATIVE_HELPER_SHA256: "" } });
  assert.equal(unidentified.status, 1);
  assert.match(unidentified.stderr, /SHA-256.*required/);
});

test("the tag workflow packs the helper its macOS job built and tests that archive before attaching it", () => {
  const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/release-mcpb.yml"), "utf8");
  const jobs = Object.fromEntries(workflow.split(/^jobs:$/m)[1].split(/^(?=  [\w-]+:$)/m).slice(1).map(job => [/^  ([\w-]+):/.exec(job)[1], job]));
  assert.deepEqual(Object.keys(jobs), ["native-helper", "package", "verify-desktop", "publish-asset"]);
  const before = (job, first, second) => assert.ok(job.indexOf(first) > 0 && job.indexOf(first) < job.indexOf(second), `${first} comes before ${second}`);

  assert.match(jobs["native-helper"], /^    runs-on: macos-/m);
  before(jobs["native-helper"], "npm run build:native:release", "shasum -a 256 native/macos-universal/bambu-native-print");
  assert.match(jobs["native-helper"], /^          path: native\/macos-universal\/bambu-native-print$/m);

  assert.match(jobs.package, /^    needs: native-helper$/m);
  before(jobs.package, "native-release.mjs stage", "npm run package:mcpb");

  // needs.* holds only direct dependencies; without native-helper here its SHA-256 would be empty.
  assert.match(jobs["verify-desktop"], /^    needs: \[native-helper, package\]$/m);
  assert.match(jobs["verify-desktop"], /^        os: \[.*macos-latest.*\]$/m);
  assert.match(jobs["verify-desktop"], /MCPB_TEST_ARCHIVE: bambu-printer-mcp\.mcpb/);
  for (const name of ["package", "verify-desktop"]) assert.match(jobs[name], /NATIVE_HELPER_SHA256: \$\{\{ needs\.native-helper\.outputs\.sha256 \}\}/, name);

  assert.match(jobs["publish-asset"], /^    needs: verify-desktop$/m);
  for (const [name, job] of Object.entries(jobs)) assert.equal(/contents: write|secrets\./.test(job), name === "publish-asset", `${name} permissions`);
});
