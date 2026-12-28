import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildPackage } from "../scripts/build-package.mjs";
import { RELEASE_HELPER, stageReleaseHelper, verifyPackedHelper } from "../scripts/native-release.mjs";
import { trackedMkdtempSync } from "./support/temp.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const posix = { skip: process.platform === "win32" && "POSIX file modes" };
const sha256 = data => createHash("sha256").update(data).digest("hex");
const BYTES = Buffer.from("helper from macOS CI"), HASH = sha256(BYTES);

/** A small package with this repository's own `files` list and ignore rules, and a downloaded artifact. */
function fixture() {
  const directory = trackedMkdtempSync(path.join(os.tmpdir(), "bambu-native-release-"));
  const root = path.join(directory, "package"), artifact = path.join(directory, "artifact/bambu-native-print");
  const { files } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  fs.mkdirSync(path.join(root, "native"), { recursive: true });
  fs.mkdirSync(path.dirname(artifact));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "release-fixture", version: "1.0.0", files }));
  fs.copyFileSync(path.join(ROOT, ".gitignore"), path.join(root, ".gitignore"));
  fs.writeFileSync(path.join(root, "native/bambu-native-print"), "a developer's own build", { mode: 0o755 });
  // GitHub artifacts do not keep the executable bit.
  fs.writeFileSync(artifact, BYTES, { mode: 0o644 });
  return { root, artifact, helper: path.join(root, RELEASE_HELPER) };
}

test("the publisher packs exactly the helper macOS CI built, executable", posix, () => {
  const { root, artifact, helper } = fixture();
  stageReleaseHelper(artifact, HASH, { root });
  assert.equal(fs.statSync(helper).mode & 0o777, 0o755);
  assert.deepEqual(verifyPackedHelper(HASH, { root }), { path: RELEASE_HELPER, sha256: HASH, mode: "755" });
  assert.deepEqual(fs.readdirSync(root).filter(name => name.endsWith(".tgz")), [], "the check leaves no tarball behind");
});

test("a changed or unidentified artifact is never staged", posix, () => {
  const { root, artifact, helper } = fixture();
  fs.appendFileSync(artifact, "x");
  assert.throws(() => stageReleaseHelper(artifact, HASH, { root }), /checksum mismatch/);
  for (const hash of [undefined, "", "abc", HASH.toUpperCase()]) assert.throws(() => stageReleaseHelper(artifact, hash, { root }), /SHA-256.*required/);
  assert.equal(fs.existsSync(helper), false);
});

test("publishing stops when the packed helper is missing, changed, not executable or unidentified", posix, () => {
  const { root, artifact, helper } = fixture();
  assert.throws(() => verifyPackedHelper(HASH, { root }), /does not contain native\/macos-universal\/bambu-native-print/,
    "a developer's own build never stands in for it");
  stageReleaseHelper(artifact, HASH, { root });
  assert.throws(() => verifyPackedHelper("", { root }), /SHA-256.*required/);
  fs.chmodSync(helper, 0o644);
  assert.throws(() => verifyPackedHelper(HASH, { root }), /mode 644/);
  fs.writeFileSync(helper, "rebuilt after staging");
  fs.chmodSync(helper, 0o755);
  assert.throws(() => verifyPackedHelper(HASH, { root }), /checksum mismatch/);
});

test("npm publishes only a release build, whose helper was checked", posix, async () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(scripts.prepublishOnly, "node scripts/build-package.mjs --refuse-checkout");
  const checkout = spawnSync("/bin/sh", ["-c", scripts.prepublishOnly], { cwd: ROOT, encoding: "utf8" });
  assert.equal(checkout.status, 1, "npm publish in the checkout stops before anything is packed");
  assert.match(checkout.stderr, /npm publish \.\/package/);
  const out = path.join(trackedMkdtempSync(path.join(os.tmpdir(), "bambu-release-build-")), "package");
  await buildPackage({ out });
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, "package.json"), "utf8")).private, true, "npm refuses to publish a build without --release");
  const release = spawnSync(process.execPath, [path.join(ROOT, "scripts/build-package.mjs"), "--release", "--out", out], { encoding: "utf8", env: { ...process.env, NATIVE_HELPER_SHA256: "" } });
  assert.equal(release.status, 1);
  assert.match(release.stderr, /SHA-256.*required/);
  const unidentified = spawnSync(process.execPath, [path.join(ROOT, "scripts/native-release.mjs"), "verify"], { encoding: "utf8", env: { ...process.env, NATIVE_HELPER_SHA256: "" } });
  assert.equal(unidentified.status, 1);
  assert.match(unidentified.stderr, /SHA-256.*required/);
});

test("only the publishing job can request npm's publishing identity", () => {
  const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/publish.yml"), "utf8");
  const [before, publish] = workflow.split(/^  publish:$/m);
  assert.match(before, /runs-on: macos-/);
  assert.match(before, /needs: version\s+if: needs\.version\.outputs\.publish == 'true'/);
  assert.match(before, /npm view "\$name@\$version" version/);
  assert.doesNotMatch(before, /id-token|contents: write|secrets\./, "the build job stays read-only");
  assert.match(publish, /^    needs: native-helper$/m);
  assert.match(publish, /^      id-token: write$/m);
  assert.match(publish, /NATIVE_HELPER_SHA256: \$\{\{ needs\.native-helper\.outputs\.sha256 \}\}/);
  assert.ok(publish.indexOf("native-release.mjs stage") > 0 && publish.indexOf("native-release.mjs stage") < publish.indexOf("build-package.mjs --release"));
  assert.ok(publish.indexOf("build-package.mjs --release") < publish.indexOf("run: npm publish ./package"));
});
