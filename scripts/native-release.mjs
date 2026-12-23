#!/usr/bin/env node
// Carries the macOS native helper from macOS CI into the npm package (.github/workflows/publish.yml).
// `stage FILE` accepts only the file whose SHA-256 the build job reported, and makes it executable again, because
// GitHub artifacts drop file modes. `verify` packs the package and checks the helper inside the tarball. npm publish
// runs it as prepublishOnly: npm leaves out a missing `files` entry without an error.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Only the release build writes here. build:native writes native/bambu-native-print, which is never packed. */
export const RELEASE_HELPER = "native/macos-universal/bambu-native-print";
const MODE = 0o755;

function assertIdentified(expected) {
  if (!/^[0-9a-f]{64}$/.test(expected ?? "")) throw new Error("The helper's SHA-256 from the macOS build is required in NATIVE_HELPER_SHA256.");
}

function assertSha256(data, expected, label) {
  const actual = createHash("sha256").update(data).digest("hex");
  if (actual !== expected) throw new Error(`${label} checksum mismatch: expected ${expected}, got ${actual}.`);
}

export function stageReleaseHelper(artifact, expected, { root = ROOT } = {}) {
  assertIdentified(expected);
  const data = fs.readFileSync(artifact);
  assertSha256(data, expected, "macOS helper artifact");
  const target = path.join(root, RELEASE_HELPER);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
  fs.chmodSync(target, MODE);
  return target;
}

export function verifyPackedHelper(expected, { root = ROOT } = {}) {
  assertIdentified(expected);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-native-release-pack-"));
  try {
    const npmCli = process.env.npm_execpath || fs.realpathSync(path.join(path.dirname(process.execPath), "npm"));
    const [packed] = JSON.parse(execFileSync(process.execPath, [npmCli, "pack", "--ignore-scripts", "--json", "--pack-destination", directory],
      // npm publish --dry-run would otherwise make this pack write nothing.
      { cwd: root, encoding: "utf8", timeout: 120_000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, npm_config_dry_run: "false" } }));
    if (!packed.files.some(file => file.path === RELEASE_HELPER)) throw new Error(`The npm package does not contain ${RELEASE_HELPER}.`);
    execFileSync("tar", ["-xpzf", path.join(directory, packed.filename), "-C", directory, `package/${RELEASE_HELPER}`]);
    const helper = path.join(directory, "package", RELEASE_HELPER);
    assertSha256(fs.readFileSync(helper), expected, "Packed macOS helper");
    const mode = fs.statSync(helper).mode & 0o777;
    if (mode !== MODE) throw new Error(`The packed ${RELEASE_HELPER} has mode ${mode.toString(8)}, not ${MODE.toString(8)}.`);
    return { path: RELEASE_HELPER, sha256: expected, mode: mode.toString(8) };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, artifact, ...rest] = process.argv.slice(2);
  try {
    if (command === "stage" && artifact && !rest.length) console.error(`Staged ${stageReleaseHelper(artifact, process.env.NATIVE_HELPER_SHA256)}`);
    else if (command === "verify" && !artifact) console.error(`Packed helper verified: ${JSON.stringify(verifyPackedHelper(process.env.NATIVE_HELPER_SHA256))}`);
    else throw new Error("usage: native-release.mjs stage FILE | verify   (NATIVE_HELPER_SHA256 set)");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
