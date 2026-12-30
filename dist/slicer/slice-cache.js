import { validNotices } from "./slice-notices.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const KEY_VERSION = 4;
export class SliceCacheMiss extends Error {
    constructor() { super("No matching verified slice."); }
}
export function cachedSliceOrMiss(pending) {
    return pending.catch(error => {
        if (error instanceof SliceCacheMiss)
            return undefined;
        throw error;
    });
}
export const cacheMissResult = (recipe) => ({ content: [{ type: "text", text: "No matching verified slice." }],
    structuredContent: { cache_miss: true, ...(recipe ? { slice_recipe: recipe } : {}) } });
export const recipeOnlyResult = (recipe) => ({ content: [{ type: "text", text: recipe.sha256 }],
    structuredContent: { recipe_only: true, slice_recipe: recipe } });
/** This server's package name and version: a new release slices again. */
const PACKAGE = (() => {
    try {
        const value = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
        return { name: String(value.name ?? "printer-mcp"), version: String(value.version ?? "") };
    }
    catch {
        return { name: "printer-mcp", version: "" };
    }
})();
function enabled() {
    return !/^(?:off|0|false|no)$/i.test(process.env.SLICE_CACHE ?? "");
}
export function sliceCacheRoot() {
    return process.env.SLICE_CACHE_DIR || path.join(os.homedir(), ".cache", PACKAGE.name, "slices");
}
function entriesKept() {
    const value = Number(process.env.SLICE_CACHE_ENTRIES);
    return Number.isInteger(value) && value > 0 ? value : 16;
}
async function fileHash(file) {
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(file))
        hash.update(chunk);
    return hash.digest("hex");
}
function onPath(command) {
    if (path.isAbsolute(command) || command.includes("/") || command.includes("\\"))
        return path.resolve(command);
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
        if (!dir)
            continue;
        const candidate = path.join(dir, command);
        try {
            if (fs.statSync(candidate).isFile())
                return candidate;
        }
        catch { /* next */ }
    }
    return undefined;
}
function canonicalJson(value) {
    if (Array.isArray(value))
        return value.map(canonicalJson);
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, canonicalJson(v)]));
    }
    return value;
}
function finalizeRecipeSha(baseKey, extra) {
    if (!extra || !Object.keys(extra).length)
        return baseKey;
    return createHash("sha256")
        .update(JSON.stringify({ v: KEY_VERSION, key: baseKey, extra: canonicalJson(extra) }))
        .digest("hex");
}
const OPAQUE_LAUNCHERS = new Set([
    "env", "sh", "bash", "zsh", "dash", "ksh", "fish",
    "node", "nodejs", "deno", "bun",
    "python", "python2", "python3", "perl", "ruby",
    "flatpak", "snap", "appimage-run", "firejail", "bwrap", "docker", "podman", "xvfb-run",
]);
function isLauncher(name) {
    const base = name.toLowerCase().replace(/\.exe$/, "");
    return OPAQUE_LAUNCHERS.has(base) || /^(?:python|ruby|node|perl|pypy)(?:\d+(?:\.\d+)*)?$/.test(base);
}
/**
 * Inspect an executable and follow ONLY pure `exec "<binary>" "$@"` wrapper scripts (up to 4 hops)
 * so updating the real slicer binary behind a wrapper invalidates the key. Any non-pure launcher
 * (extra commands, logging, `cd`, `if`, sourced config, `env`/interpreter/Flatpak args, unresolved
 * target, or execute-only binary) gets `scope: "session"` (never `undefined`, never cached on disk).
 */
async function inspectExecutable(executable, hashOnce) {
    const chain = [];
    const seen = new Set();
    let current = executable;
    for (let hop = 0; hop < 4 && current; hop++) {
        let real;
        let stat;
        try {
            real = fs.realpathSync(current);
            stat = await fs.promises.stat(real);
        }
        catch {
            return chain.length ? { scope: "session", chain } : undefined;
        }
        if (!stat.isFile() || seen.has(real))
            return chain.length ? { scope: "session", chain } : undefined;
        seen.add(real);
        // Check for `#!` shebang by reading only the header. Execute-only binaries (EACCES/EPERM)
        // still receive a deterministic session recipe instead of failing with undefined.
        let head = Buffer.alloc(0);
        let bytes;
        try {
            const fd = await fs.promises.open(real, "r");
            try {
                const buf = Buffer.alloc(Math.min(stat.size, 65536));
                const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
                head = buf.subarray(0, bytesRead);
            }
            finally {
                await fd.close();
            }
            bytes = await hashOnce(real);
        }
        catch {
            chain.push({ path: real, size: stat.size, mtimeMs: stat.mtimeMs, bytes: "unreadable" });
            return { scope: "session", chain };
        }
        chain.push({ path: real, size: stat.size, mtimeMs: stat.mtimeMs, bytes });
        if (head.length < 2 || head[0] !== 0x23 || head[1] !== 0x21) {
            const base = path.basename(real).toLowerCase();
            return { scope: isLauncher(base) ? "session" : "local", chain };
        }
        if (stat.size > 65536)
            return { scope: "session", chain };
        // Only a provably pure wrapper (`#!/...` + comments/blank lines + one `exec "<target>" "$@"`)
        // may resolve to `local`. Any other statement (cd, if, logging, sourcing, extra args) -> `session`.
        const lines = head.toString("utf8").split(/\r?\n/);
        if (!/^#!\s*\/(?:usr\/)?bin\/(?:sh|bash|dash|zsh)\s*$/.test(lines[0] ?? "")) {
            return { scope: "session", chain };
        }
        const codeLines = lines.slice(1).map(line => line.trim()).filter(line => line && !line.startsWith("#"));
        if (codeLines.length !== 1)
            return { scope: "session", chain };
        const match = codeLines[0].match(/^exec\s+(?:"([^"$`\\]+)"|'([^']+)'|([a-zA-Z0-9_./+-]+))\s+"\$@"$/);
        const rawTarget = match?.[1] ?? match?.[2] ?? match?.[3];
        if (!rawTarget || rawTarget.startsWith("-") || isLauncher(path.basename(rawTarget))) {
            return { scope: "session", chain };
        }
        // exec resolves ./slicer relative to the *caller's* working directory.
        // Resolving it relative to the wrapper could hash a different executable.
        const next = path.isAbsolute(rawTarget) ? rawTarget
            : /[\\/]/.test(rawTarget) ? undefined : onPath(rawTarget);
        if (!next)
            return { scope: "session", chain };
        current = next;
    }
    return { scope: "session", chain };
}
/** Recursively hashes only a controlled staged profile directory (no symlinks, sorted entries). */
async function stagedDirDigest(dir, hashOnce) {
    const hash = createHash("sha256");
    const walk = async (current, rel) => {
        const entries = (await fs.promises.readdir(current)).sort();
        for (const name of entries) {
            const full = path.join(current, name);
            const childRel = rel ? `${rel}/${name}` : name;
            let info;
            try {
                info = await fs.promises.lstat(full);
            }
            catch {
                return false;
            }
            if (info.isSymbolicLink())
                return false;
            if (info.isDirectory()) {
                hash.update(JSON.stringify(["d", childRel]));
                if (!await walk(full, childRel))
                    return false;
            }
            else if (info.isFile()) {
                hash.update(JSON.stringify(["f", childRel, await hashOnce(full)]));
            }
            else {
                return false;
            }
        }
        return true;
    };
    try {
        const rootInfo = await fs.promises.lstat(dir);
        if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink())
            return undefined;
        if (!await walk(dir, ""))
            return undefined;
        return `dir#${hash.digest("hex")}`;
    }
    catch {
        return undefined;
    }
}
/** The run's cache key, or undefined when it can't be cached on disk. Always populates `probe` when provided. */
export async function sliceCacheKey(run, probe) {
    let computed;
    try {
        computed = await keyOf(run);
    }
    catch {
        computed = undefined;
    }
    if (computed && probe && !probe.result) {
        probe.result = { sha256: finalizeRecipeSha(computed.key, probe.extra), scope: computed.scope };
    }
    if (probe?.only)
        throw new SliceCacheMiss();
    if (!enabled() || !computed || computed.scope !== "local")
        return undefined;
    return computed.key;
}
/** Records a deterministic session-scoped recipe for remote slicing (`orca-slicer-api`) before any HTTP request. */
export async function recordRemoteSliceRecipe(probe, input) {
    if (!probe || probe.result)
        return;
    const [sourceHash, machineHash, processHash, filamentHashes] = await Promise.all([
        fileHash(input.inputPath),
        fileHash(input.machinePath),
        fileHash(input.processPath),
        Promise.all(input.filamentPaths.map(p => fileHash(p))),
    ]);
    const baseKey = createHash("sha256").update(JSON.stringify(canonicalJson({
        v: KEY_VERSION,
        server: PACKAGE,
        backend: "orca-slicer-api",
        endpoint: input.endpoint,
        source: `file${path.extname(input.inputPath).toLowerCase()}#${sourceHash}`,
        machine: `file.json#${machineHash}`,
        process: `file.json#${processHash}`,
        filaments: filamentHashes.map(h => `file.json#${h}`),
        options: input.options,
    }))).digest("hex");
    probe.result = { sha256: finalizeRecipeSha(baseKey, probe.extra), scope: "session" };
}
async function keyOf(run) {
    const executable = onPath(run.command);
    if (!executable)
        return undefined;
    const outputs = run.outputs.map(output => path.resolve(output));
    const places = [...outputs, ...(run.locations ?? []).map(location => path.resolve(location))];
    const stagedDirs = (run.stagedDirs ?? []).map(dir => path.resolve(dir));
    const explicitInputs = new Set((run.inputs ?? []).map(input => path.resolve(input)));
    const fileHashes = new Map();
    const hashOnce = (resolved) => {
        let pending = fileHashes.get(resolved);
        if (!pending) {
            pending = fileHash(resolved);
            fileHashes.set(resolved, pending);
        }
        return pending;
    };
    const slicer = await inspectExecutable(executable, hashOnce);
    if (!slicer)
        return undefined;
    const part = async (value) => {
        if (!value || value.startsWith("-"))
            return value;
        // A relative path is a file to the slicer too (resolved against this process's directory, as it is).
        const resolved = path.resolve(value);
        // An output or output folder itself: where this run writes, whatever it is called.
        const exact = places.indexOf(resolved);
        if (exact >= 0)
            return `<output ${exact}>`;
        // A file staged inside an output folder (a generated profile, a transformed mesh) is an input: its bytes count.
        const root = places.findIndex(place => resolved.startsWith(place + path.sep));
        let info;
        try {
            info = await fs.promises.stat(resolved);
        }
        catch {
            info = undefined;
        }
        const named = root >= 0 ? `<output ${root}>${resolved.slice(places[root].length)}` : path.isAbsolute(value) ? resolved : value;
        // A file is its bytes (and its extension, which tells the slicer what it is), not its often random name.
        if (info?.isFile())
            return `file${path.extname(resolved).toLowerCase()}#${await hashOnce(resolved)}`;
        // Controlled staged profile directories (e.g. Orca BBL.opc --datadir) are hashed deterministically by contents.
        if (info?.isDirectory()) {
            if (stagedDirs.includes(resolved))
                return await stagedDirDigest(resolved, hashOnce);
            return undefined;
        }
        return named;
    };
    const FILE_LIST_OPTIONS = new Set(["--load-settings", "--load-filaments"]);
    const FILE_VALUE_OPTIONS = new Set([
        "--load-custom-gcodes", "--load", "--load-config", "--datadir",
        "--outputdir", "--output", "-o", "-j", "-l",
        "--export-3mf", "--export-slicedata", "--export-settings",
    ]);
    const BOOLEAN_FLAGS = new Set([
        "--allow-newer-file", "--uptodate", "--ensure-on-bed", "--enable-timelapse",
        "--allow-mix-temp", "--min-save", "--skip-modified-gcodes", "--load-defaultfila",
        "--dont-arrange", "--external-perimeters-first", "--no-external-perimeters-first",
        "--ironing", "--no-ironing", "--support-material", "--no-support-material",
        "--binary-gcode", "--no-binary-gcode", "--export-gcode", "-g", "-v",
    ]);
    const resolvedArgs = await Promise.all(run.args.map(async (arg, index) => {
        const option = run.args[index - 1];
        // Studio's export name is relative to its output directory, unlike
        // --output. Both names are destinations. Never discard an input path.
        if (option === "--export-3mf" && path.basename(arg) === arg && /\.3mf$/i.test(arg)) {
            const dir = run.args.indexOf("--outputdir");
            if (dir >= 0 && run.args[dir + 1]) {
                const out = outputs.indexOf(path.resolve(run.args[dir + 1], arg));
                if (out >= 0)
                    return "<output " + out + ">";
            }
        }
        if (!arg || arg.startsWith("-"))
            return arg;
        if (FILE_LIST_OPTIONS.has(option)) {
            const parts = await Promise.all(arg.split(";").map(piece => part(piece)));
            if (parts.some(value => value === undefined))
                return undefined;
            return parts.join(";");
        }
        // Only hash explicit inputs, known file-valued option arguments, or positional inputs (not scalar flag values like --slice 1).
        const isFileArg = explicitInputs.has(path.resolve(arg)) ||
            FILE_VALUE_OPTIONS.has(option) ||
            (!option && arg !== "slice") ||
            (option !== undefined && (!option.startsWith("-") || BOOLEAN_FLAGS.has(option)));
        if (!isFileArg)
            return arg;
        return part(arg);
    }));
    if (resolvedArgs.some(value => value === undefined))
        return undefined;
    const args = resolvedArgs;
    const key = createHash("sha256").update(JSON.stringify({ v: KEY_VERSION, server: PACKAGE,
        slicer: slicer.chain, args })).digest("hex");
    return { key, scope: slicer.scope };
}
async function copyCow(source, target) {
    const info = await fs.promises.stat(source);
    if (info.isFile()) {
        await fs.promises.copyFile(source, target, fs.constants.COPYFILE_FICLONE);
        return;
    }
    await fs.promises.cp(source, target, { recursive: true, force: true });
}
/** Checks cached G-code, slicer diagnostics, and optional directories. Never follow links in saved output. */
async function outputDigest(target) {
    const info = await fs.promises.lstat(target);
    if (info.isFile())
        return fileHash(target);
    if (!info.isDirectory())
        throw new Error("Unexpected saved slice entry.");
    const h = createHash("sha256");
    for (const child of (await fs.promises.readdir(target)).sort())
        h.update(JSON.stringify([child, await outputDigest(path.join(target, child))]));
    return h.digest("hex");
}
async function integrity(root, key, saved, notices) {
    const parts = await Promise.all(saved.map(i => outputDigest(path.join(root, String(i)))));
    return createHash("sha256").update(JSON.stringify([key, saved, parts, notices])).digest("hex");
}
async function touch(target, at) {
    const info = await fs.promises.stat(target);
    if (info.isDirectory())
        for (const name of await fs.promises.readdir(target))
            await touch(path.join(target, name), at);
    await fs.promises.utimes(target, at, at);
}
/** Puts a kept slice's outputs where this run would write them; false when there is none. */
export async function restoreSlice(key, run) {
    const entry = path.join(sliceCacheRoot(), key);
    try {
        const meta = JSON.parse(await fs.promises.readFile(path.join(entry, "meta.json"), "utf8"));
        if (meta.outputs !== run.outputs.length || !Array.isArray(meta.saved))
            return false;
        if (run.notices && !validNotices(meta.notices))
            return false;
        if (!meta.saved.length || meta.saved.some(i => !Number.isInteger(i) || i < 0 || i >= run.outputs.length) ||
            meta.digest !== await integrity(entry, key, meta.saved, meta.notices))
            return false;
        const saved = new Set(meta.saved.filter((index) => typeof index === "number"));
        // Every output the slicer wrote must still be there, or this is no slice at all.
        for (const index of saved)
            if (!fs.existsSync(path.join(entry, String(index))))
                return false;
        const now = new Date();
        for (const [index, output] of run.outputs.entries()) {
            if (!saved.has(index))
                continue; // the slicer didn't write this one
            await fs.promises.mkdir(path.dirname(output), { recursive: true });
            await copyCow(path.join(entry, String(index)), output);
            // Fresh timestamps on every restored file: a result.json must read as written by this run.
            await touch(output, now);
        }
        await fs.promises.utimes(entry, now, now);
        if (run.notices && validNotices(meta.notices))
            run.notices.push(...meta.notices);
        return true;
    }
    catch {
        return false;
    }
}
/** Keeps a finished slice's outputs, whole or not at all; a failure to keep it never fails the slice. */
export async function keepSlice(key, run) {
    // Re-verify all inputs before saving: if a profile or binary changed while slicing, never cache under the old key.
    const verified = await keyOf(run).catch(() => undefined);
    if (!verified || verified.scope !== "local" || verified.key !== key)
        return;
    const root = sliceCacheRoot();
    try {
        await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
        const staging = await fs.promises.mkdtemp(path.join(root, ".staging-"));
        try {
            const saved = [];
            for (const [index, output] of run.outputs.entries()) {
                if (!fs.existsSync(output))
                    continue;
                await copyCow(output, path.join(staging, String(index)));
                saved.push(index);
            }
            if (!saved.length)
                return;
            const digest = await integrity(staging, key, saved, run.notices);
            await fs.promises.writeFile(path.join(staging, "meta.json"), JSON.stringify({ digest, outputs: run.outputs.length, saved, notices: run.notices, keptAt: new Date().toISOString() }));
            await fs.promises.rm(path.join(root, key), { recursive: true, force: true });
            await fs.promises.rename(staging, path.join(root, key));
        }
        finally {
            await fs.promises.rm(staging, { recursive: true, force: true });
        }
        const entries = await Promise.all((await fs.promises.readdir(root)).filter(name => /^[0-9a-f]{64}$/.test(name))
            .map(async (name) => ({ name, at: (await fs.promises.stat(path.join(root, name))).mtimeMs })));
        for (const old of entries.sort((a, b) => b.at - a.at).slice(entriesKept())) {
            await fs.promises.rm(path.join(root, old.name), { recursive: true, force: true });
        }
    }
    catch (error) {
        console.error(`Could not keep this slice for reuse: ${error instanceof Error ? error.message : String(error)}`);
    }
}
