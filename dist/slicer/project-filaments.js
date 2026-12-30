import fs from "node:fs";
import path from "node:path";
import { readSafe3mfArchive } from "../safety/archive.js";
import { PAINT_LIMITS, plateFilaments } from "../counterpart/plate-filaments.js";
import { parse3mfModel, parseModelSettingsConfig } from "./xml-scan.js";
import { catalog } from "../cad/grade-book.js";
import { expandedResin, familyIncludes, key, proposalMaterial } from "../cad/grade-labels.js";
import { identity, product } from "../cad/estimate.js";
import { labelledProduct, strandDiameter } from "../cad/stock-identity.js";
const FILAMENT_ID_ALIASES = {
    GFL00: "GFA00",
    GFL01: "GFA01",
    GFL02: "GFA02",
    GFL05: "GFA05",
    GFL08: "GFA08",
    GFL11: "GFA11",
    GFL50: "GFA50",
    GFU01: "GFU00",
};
function canonicalFilamentId(id) {
    const upper = id?.trim().toUpperCase();
    return upper ? (FILAMENT_ID_ALIASES[upper] ?? upper) : undefined;
}
function isGenericFilamentId(id, all) {
    const canon = canonicalFilamentId(id);
    if (!canon)
        return false;
    if (/^GF[A-Z]9\d$/i.test(canon))
        return true;
    const prod = product(canon, all);
    return Boolean(prod && !prod.reference);
}
function extractHardness(text, polymer) {
    if (polymer === "TPU-AMS" || /\btpu\s*(?:for\s*)?ams\b/i.test(text))
        return "68d";
    const m = text.match(/(?:^|[\s_-])(\d{2,3})\s?([ad])\b/i);
    return m ? `${m[1]}${m[2].toLowerCase()}` : undefined;
}
function extractFiller(text, polymer, role) {
    if (role === "foam" || expandedResin(text))
        return "aero";
    const m = `${polymer ?? ""} ${text}`.match(/(?:^|[\s_-])(cf|gf|aero|esd|ht)\b/i);
    return m ? m[1].toLowerCase() : undefined;
}
function classifyDeclared(slot) {
    const raw = (slot.settingsId || slot.type || slot.filamentId || "").trim();
    if (!raw && slot.diameterMm === undefined)
        return undefined;
    const combined = `${slot.settingsId ?? ""} ${slot.type ?? ""}`;
    const all = catalog();
    const canonId = canonicalFilamentId(slot.filamentId);
    const byId = canonId ? product(canonId, all) : undefined;
    const specificById = byId?.reference ? byId : undefined;
    const labelled = labelledProduct(slot.type, all) ?? labelledProduct(slot.settingsId, all);
    // Never let a generic filament ID (e.g. GFG99) erase a more specific product or user profile identity.
    const exact = specificById ?? labelled ?? byId;
    const idInfo = identity(slot.type || slot.settingsId || "", all);
    const prop = proposalMaterial(slot.type || slot.settingsId);
    const polymer = exact?.polymer ?? idInfo.polymer ?? prop;
    const role = exact?.role === "support" || exact?.role === "foam"
        ? exact.role
        : idInfo.role === "support" || idInfo.role === "foam"
            ? idInfo.role
            : /^SUPPORT\b/i.test(polymer ?? "") || /\bsupport\s+for\b/i.test(combined)
                ? "support"
                : undefined;
    const diam = slot.diameterMm ?? strandDiameter({ name: slot.settingsId, material: slot.type, filamentId: canonId }, all);
    const is285 = (diam !== undefined && diam > 2.5) || /\b2\.85\s*mm\b|\btpu\s*285\b/i.test(combined);
    const isFlex = Boolean((polymer && /^TPU\b/i.test(polymer)) || /\b(?:tpu|tpe|flex)\b/i.test(combined));
    const hardness = isFlex ? extractHardness(exact?.grade ? `${exact.grade} ${combined}` : combined, polymer) : undefined;
    const filler = extractFiller(combined, polymer, role);
    const gradeId = exact?.reference ? exact.id : undefined;
    return { raw, polymer, gradeId, hardness, filler, role, isFlex, is285 };
}
function classesCompatible(a, b, strictGrade = false) {
    if (a.is285 !== b.is285 || a.isFlex !== b.isFlex || a.role !== b.role || a.filler !== b.filler)
        return false;
    if (a.hardness && b.hardness && a.hardness !== b.hardness)
        return false;
    if (strictGrade && a.gradeId && b.gradeId && a.gradeId !== b.gradeId)
        return false;
    if (a.polymer && b.polymer) {
        const ap = key(a.polymer), bp = key(b.polymer);
        if (ap === bp)
            return true;
        return familyIncludes(a.polymer, b.polymer) || familyIncludes(b.polymer, a.polymer);
    }
    return true;
}
/** Whether active project slots declare genuinely distinct materials/hardnesses/fillers/gauges. */
export function isHeterogeneousProject(slots, usedSlots) {
    const active = slots.filter((s) => !usedSlots || usedSlots.size === 0 || usedSlots.has(s.index));
    const classes = active.map(classifyDeclared).filter((c) => Boolean(c && (c.polymer || c.isFlex || c.is285 || c.role)));
    if (classes.length < 2)
        return false;
    const first = classes[0];
    return classes.slice(1).some((other) => !classesCompatible(first, other, true));
}
/**
 * Derives the 1-based project filament slots actually used by the requested plate (or all plates)
 * via the canonical `plateFilaments()` resolver, keeping project filament validation aligned with
 * Bambu Studio's import, partial-assembly, painting, support, layer-range, tool-change, and mixed-slot rules.
 */
async function extractUsedSlots(zip, settingsXml, parsedModel, plate, slotCount, projectConfig) {
    const parsedSettings = parseModelSettingsConfig(settingsXml);
    const allSettingsObjectIds = parsedSettings.objects.flatMap((obj) => (obj.id && /^\d+$/.test(obj.id) ? [obj.id] : []));
    const allLayouts = [];
    for (const plateEl of parsedSettings.plates) {
        const pid = plateEl.metadata.get("plater_id");
        if (!pid || !/^\d+$/.test(pid))
            continue;
        const number = Number(pid);
        if (number < 1)
            continue;
        const objectIds = plateEl.instances.flatMap((m) => {
            const oid = m.get("object_id");
            return oid && /^\d+$/.test(oid) ? [oid] : [];
        });
        const instances = plateEl.instances.flatMap((m) => {
            const objectId = m.get("object_id");
            const instanceRaw = m.get("instance_id");
            const instanceId = instanceRaw && /^\d+$/.test(instanceRaw) ? Number(instanceRaw) : undefined;
            return objectId && /^\d+$/.test(objectId) ? [{ objectId, ...(instanceId !== undefined ? { instanceId } : {}) }] : [];
        });
        allLayouts.push({ number, objectIds, ...(instances.length ? { instances } : {}) });
    }
    let targetPlateNumbers;
    if (!allLayouts.length) {
        if (parsedSettings.plates.length > 0 && plate && plate > 0)
            return undefined;
        const fallbackNum = plate && plate > 0 ? plate : 1;
        allLayouts.push({ number: fallbackNum, objectIds: allSettingsObjectIds, allItems: true });
        targetPlateNumbers = new Set([fallbackNum]);
    }
    else if (plate && plate > 0) {
        if (!allLayouts.some((l) => l.number === plate))
            return undefined;
        targetPlateNumbers = new Set([plate]);
    }
    // Pass all defined plates to plateFilaments so explicit instance_id ownership across plates is resolved first.
    const derived = await plateFilaments(zip, settingsXml, parsedModel, allLayouts, PAINT_LIMITS, {
        declaredCount: slotCount,
        projectConfig,
    });
    const used = new Set();
    for (const layout of allLayouts) {
        if (targetPlateNumbers && !targetPlateNumbers.has(layout.number))
            continue;
        for (const filament of derived.plates.get(layout.number) ?? []) {
            if (filament.index >= 1 && filament.index <= slotCount)
                used.add(filament.index);
        }
    }
    return used.size ? used : undefined;
}
/** Reads saved per-plate prime tower coordinates even from process-only 3MFs that declare no filament arrays. */
export async function readProjectTowerPosition(inputPath) {
    if (!inputPath.toLowerCase().endsWith(".3mf"))
        return undefined;
    try {
        const { zip } = await readSafe3mfArchive(inputPath);
        const file = zip.file("Metadata/project_settings.config");
        if (!file)
            return undefined;
        const config = JSON.parse(await file.async("string"));
        if (!config || typeof config !== "object" || Array.isArray(config))
            return undefined;
        const data = config;
        const entries = ["wipe_tower_x", "wipe_tower_y"].filter((k) => data[k] !== undefined).map((k) => [k, data[k]]);
        return entries.length ? Object.fromEntries(entries) : undefined;
    }
    catch {
        return undefined;
    }
}
/** Safely inspects a 3MF's declared filament slots. Returns `undefined` for geometry-only or process-only (0-slot) 3MFs. */
export async function inspectProjectFilaments(inputPath, plate) {
    if (!inputPath.toLowerCase().endsWith(".3mf"))
        return undefined;
    const { zip } = await readSafe3mfArchive(inputPath);
    const file = zip.file("Metadata/project_settings.config");
    if (!file)
        return undefined;
    let config;
    try {
        config = JSON.parse(await file.async("string"));
    }
    catch {
        throw new Error("Cannot determine project filament slots: project_settings.config is not valid JSON.");
    }
    if (!config || typeof config !== "object" || Array.isArray(config)) {
        throw new Error("Cannot determine project filament slots: invalid project_settings.config.");
    }
    const data = config;
    const arr = (k) => (Array.isArray(data[k]) ? data[k] : []);
    const ids = arr("filament_settings_id"), types = arr("filament_type");
    const filIdsPlural = arr("filament_ids"), filIdsSingle = arr("filament_id");
    const diams = arr("filament_diameter"), cols = arr("filament_colour");
    const count = Math.max(0, ids.length, types.length, filIdsPlural.length, filIdsSingle.length, diams.length, cols.length);
    // Process-only project_settings.config (no filament arrays): keep saved process choices without failing.
    if (count === 0)
        return undefined;
    const colours = cols.length === count && cols.every((c) => typeof c === "string" && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(c))
        ? cols : undefined;
    const projectTowerPosition = Object.fromEntries(["wipe_tower_x", "wipe_tower_y"].filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));
    const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    const slots = Array.from({ length: count }, (_, i) => {
        const dNum = diams[i] !== undefined ? Number(diams[i]) : undefined;
        const diameterMm = dNum !== undefined && Number.isFinite(dNum) && dNum > 0 ? dNum : undefined;
        const filamentId = str(filIdsPlural[i]) ?? str(filIdsSingle[i]);
        return {
            index: i + 1,
            ...(str(ids[i]) ? { settingsId: str(ids[i]) } : {}),
            ...(str(types[i]) ? { type: str(types[i]) } : {}),
            ...(filamentId ? { filamentId } : {}),
            ...(diameterMm !== undefined ? { diameterMm } : {}),
            ...(colours?.[i] ? { colour: colours[i] } : {}),
        };
    });
    let usedSlots;
    const modelCfg = zip.file("Metadata/model_settings.config");
    if (modelCfg) {
        try {
            const modelFile = zip.file("3D/3dmodel.model");
            let parsedModel = parse3mfModel("");
            if (modelFile) {
                try {
                    parsedModel = parse3mfModel(await modelFile.async("nodebuffer"));
                }
                catch { /* ignore */ }
            }
            usedSlots = await extractUsedSlots(zip, await modelCfg.async("string"), parsedModel, plate, count, data);
        }
        catch { /* ignore */ }
    }
    return { count, slots, usedSlots, colours, projectTowerPosition };
}
function modelTagFromPreset(printerPreset) {
    const m = printerPreset?.match(/Bambu Lab\s+([A-Z0-9]+(?:\s+mini)?)/i);
    if (!m)
        return undefined;
    const raw = m[1].trim().toUpperCase();
    return raw === "A1 MINI" ? "A1M" : raw.replace(/\s+/g, "");
}
/** Scans user + bundled filament dirs and resolves `inherits` chains so printer-specific leaves inherit type/id/diameter. */
function scanFilamentProfiles(systemDirs, userDirs) {
    const rawByName = new Map();
    const seen = new Set();
    const walk = (dir, isUser, depth) => {
        if (depth > 3 || !fs.existsSync(dir))
            return;
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory())
                walk(full, isUser, depth + 1);
            else if (entry.isFile() && entry.name.endsWith(".json") && !seen.has(full)) {
                seen.add(full);
                try {
                    const data = JSON.parse(fs.readFileSync(full, "utf8"));
                    if (data.type !== "filament")
                        continue;
                    const name = typeof data.name === "string" && data.name.trim() ? data.name.trim() : path.basename(full, ".json");
                    if (!rawByName.has(name) || isUser)
                        rawByName.set(name, { filePath: full, data, isUser });
                }
                catch { /* skip unreadable */ }
            }
        }
    };
    for (const dir of systemDirs)
        walk(dir, false, 0);
    for (const dir of userDirs)
        walk(dir, true, 0);
    const merged = (name, depth = 0) => {
        const entry = rawByName.get(name);
        if (!entry || depth > 8)
            return {};
        const parent = typeof entry.data.inherits === "string" && entry.data.inherits.trim() ? merged(entry.data.inherits.trim(), depth + 1) : {};
        return { ...parent, ...entry.data };
    };
    const out = [];
    for (const [name, entry] of rawByName) {
        if (String(entry.data.instantiation ?? "true").toLowerCase() === "false")
            continue;
        const data = merged(name);
        const baseName = name.split(" @")[0].trim();
        const ftype = Array.isArray(data.filament_type) ? String(data.filament_type[0] ?? "") : typeof data.filament_type === "string" ? data.filament_type : undefined;
        const rawFid = typeof data.filament_id === "string" && data.filament_id.trim()
            ? data.filament_id.trim()
            : Array.isArray(data.filament_ids) && typeof data.filament_ids[0] === "string" && data.filament_ids[0].trim()
                ? data.filament_ids[0].trim()
                : undefined;
        const fid = canonicalFilamentId(rawFid);
        const dRaw = Array.isArray(data.filament_diameter) ? Number(data.filament_diameter[0]) : undefined;
        const diameterMm = dRaw !== undefined && Number.isFinite(dRaw) && dRaw > 0 ? dRaw : undefined;
        const compat = Array.isArray(data.compatible_printers) ? data.compatible_printers.filter((x) => typeof x === "string") : [];
        const cls = classifyDeclared({ settingsId: baseName, type: ftype, filamentId: fid, diameterMm });
        out.push({ filePath: entry.filePath, name, baseName, isUser: entry.isUser, filamentId: fid, compatiblePrinters: compat, cls });
    }
    return out;
}
function printerMatchScore(candidate, printerPreset, modelTag) {
    if (!printerPreset && !modelTag)
        return 0;
    if (printerPreset && candidate.compatiblePrinters.includes(printerPreset))
        return 5;
    if (modelTag) {
        const suffix = candidate.name.split(" @")[1] ?? "";
        const nozzle = printerPreset?.match(/(\d\.\d)\s*nozzle/i)?.[1];
        if (nozzle && new RegExp(`\\b${modelTag}\\s+${nozzle}\\s+nozzle\\b`, "i").test(suffix))
            return 4;
        if (new RegExp(`\\b${modelTag}\\b`, "i").test(suffix) && !/\bnozzle\b/i.test(suffix))
            return 3;
        if (new RegExp(`\\b${modelTag}\\b`, "i").test(suffix))
            return 2;
    }
    return candidate.compatiblePrinters.length === 0 ? 1 : 0;
}
function isStandardBaseProfile(p, polymer) {
    if (!p.cls || p.cls.role || p.cls.filler || p.cls.hardness)
        return false;
    if (/^generic\b/i.test(p.baseName) || /\bbasic\b/i.test(p.baseName))
        return true;
    const short = key(p.baseName).replace(/^bambu(?: lab)? /, "");
    return Boolean(polymer && short === key(polymer));
}
function resolveSlotProfile(slot, installed, printerPreset) {
    const wanted = classifyDeclared(slot);
    if (!wanted)
        return undefined;
    const all = catalog();
    const canonId = canonicalFilamentId(slot.filamentId);
    const specificId = canonId && !isGenericFilamentId(canonId, all) ? canonId : undefined;
    const exactProd = (specificId ? product(specificId, all) : undefined)
        ?? labelledProduct(slot.type, all) ?? labelledProduct(slot.settingsId, all);
    const modelTag = modelTagFromPreset(printerPreset);
    const rank = (list, preferUser = false) => [...list].sort((a, b) => {
        const ds = printerMatchScore(b, printerPreset, modelTag) - printerMatchScore(a, printerPreset, modelTag);
        if (ds !== 0)
            return ds;
        if (preferUser && a.isUser !== b.isUser)
            return a.isUser ? -1 : 1;
        const aGen = /^generic\b/i.test(a.baseName) ? 1 : 0, bGen = /^generic\b/i.test(b.baseName) ? 1 : 0;
        return aGen !== bGen ? aGen - bGen : a.name.localeCompare(b.name);
    });
    // Tier 1: Exact preset name match (configured user presets take precedence over bundled presets).
    if (slot.settingsId) {
        const sKey = key(slot.settingsId), sBase = key(slot.settingsId.split(" @")[0]);
        const compat = installed.filter((p) => (key(p.name) === sKey || key(p.baseName) === sBase) && (!p.cls || classesCompatible(wanted, p.cls)));
        if (compat.length)
            return rank(compat, true)[0];
    }
    // Tier 2: Exact catalogued product / specific filament_id / named grade (never match generic IDs like GFG99).
    const wantedBase = key((slot.type || slot.settingsId || "").split(" @")[0]);
    const prodGrade = exactProd ? key(exactProd.grade) : undefined;
    const prodShort = prodGrade?.replace(/^bambu(?: lab)? /, "");
    const tier2 = installed.filter((p) => {
        if (p.cls && !classesCompatible(wanted, p.cls))
            return false;
        if (specificId && p.filamentId === specificId)
            return true;
        if (exactProd?.id && p.filamentId === canonicalFilamentId(exactProd.id))
            return true;
        const pBase = key(p.baseName), pShort = pBase.replace(/^bambu(?: lab)? /, "");
        if (prodGrade && (pBase === prodGrade || pShort === prodShort))
            return true;
        if (wantedBase && (pBase === wantedBase || pShort === wantedBase))
            return true;
        return false;
    });
    if (tier2.length)
        return rank(tier2, true)[0];
    // Tier 3: Standard/generic base profile in the exact same polymer/filler/flex/gauge class (never specialty grades alphabetically!).
    const tier3 = installed.filter((p) => {
        if (!p.cls || !classesCompatible(wanted, p.cls))
            return false;
        if (wanted.hardness && p.cls.hardness !== wanted.hardness)
            return false;
        if (!wanted.filler && !wanted.role && !isStandardBaseProfile(p, wanted.polymer))
            return false;
        return Boolean(wanted.polymer && p.cls.polymer && key(p.cls.polymer) === key(wanted.polymer));
    });
    return tier3.length ? rank(tier3)[0] : undefined;
}
/** Resolves positional filament profiles without silently multiplying a default/single override across heterogeneous slots. */
export function resolveProjectFilamentPaths(opts) {
    const { info, filamentPaths, explicitFilaments, printerPreset } = opts;
    const { count, slots, usedSlots } = info;
    const heterogeneous = isHeterogeneousProject(slots, usedSlots);
    if (explicitFilaments && filamentPaths.length === count)
        return { filamentPaths, expandedFromSingle: false };
    if (explicitFilaments && filamentPaths.length === 1) {
        if (count > 1 && heterogeneous) {
            const summary = slots.map((s) => `slot ${s.index}: ${s.settingsId || s.type || "unspecified"}`).join(", ");
            throw new Error(`Project declares heterogeneous materials (${summary}), but only 1 filament profile was supplied. ` +
                `Provide one profile per slot in load_filaments (semicolon-separated) to avoid silently replacing a declared material.`);
        }
        return { filamentPaths: Array(count).fill(filamentPaths[0]), expandedFromSingle: count > 1 };
    }
    if (explicitFilaments && filamentPaths.length !== count) {
        throw new Error(`Project declares ${count} filament slots, but ${filamentPaths.length} profiles were supplied. Provide one profile for all slots or one per slot.`);
    }
    const fallback = filamentPaths[0];
    const installed = scanFilamentProfiles(opts.systemDirs ?? opts.profileDirs ?? [], opts.userDirs ?? []);
    const resolved = [];
    const unresolved = [];
    for (const slot of slots) {
        const isUsed = !usedSlots || usedSlots.size === 0 || usedSlots.has(slot.index);
        const hasIdentity = Boolean(slot.settingsId || slot.type || slot.filamentId || slot.diameterMm !== undefined);
        if (!hasIdentity) {
            if (!fallback)
                unresolved.push(`slot ${slot.index}: unspecified`);
            else
                resolved.push(fallback);
            continue;
        }
        const match = resolveSlotProfile(slot, installed, printerPreset);
        if (match) {
            resolved.push(match.filePath);
            continue;
        }
        if (!isUsed && fallback) {
            resolved.push(fallback);
            continue;
        }
        if (!heterogeneous && fallback) {
            try {
                const fb = JSON.parse(fs.readFileSync(fallback, "utf8"));
                const fbCls = classifyDeclared({
                    settingsId: typeof fb.name === "string" ? fb.name.split(" @")[0] : undefined,
                    type: Array.isArray(fb.filament_type) ? String(fb.filament_type[0] ?? "") : undefined,
                    filamentId: typeof fb.filament_id === "string" ? fb.filament_id : undefined,
                });
                const slotCls = classifyDeclared(slot);
                if (fbCls && slotCls && classesCompatible(slotCls, fbCls)) {
                    resolved.push(fallback);
                    continue;
                }
            }
            catch { /* fall through */ }
        }
        unresolved.push(`slot ${slot.index}: "${slot.settingsId || slot.type || slot.filamentId}"`);
    }
    if (unresolved.length) {
        throw new Error(`Could not resolve compatible filament profiles for ${unresolved.join(", ")}${printerPreset ? ` on ${printerPreset}` : ""}. ` +
            `Provide explicit per-slot load_filaments or custom_filaments rather than substituting an incompatible default.`);
    }
    return { filamentPaths: resolved, expandedFromSingle: false };
}
/** Post-slice / post-cache guard: catches silent substitution or grade collapse (flex/rigid, distinct TPU hardnesses, filled/unfilled, 2.85mm) when no explicit per-slot override was given. */
export async function assertSlicedMaterialsMatchProject(sourcePath, outputPath, plate, explicitPerSlotOverride) {
    if (explicitPerSlotOverride)
        return;
    if (!sourcePath.toLowerCase().endsWith(".3mf") || !outputPath.toLowerCase().endsWith(".3mf"))
        return;
    const declared = await inspectProjectFilaments(sourcePath, plate);
    if (!declared || !isHeterogeneousProject(declared.slots, declared.usedSlots))
        return;
    const actual = await inspectProjectFilaments(outputPath);
    if (!actual)
        return;
    const mismatches = [];
    for (const slot of declared.slots) {
        const isUsed = !declared.usedSlots || declared.usedSlots.size === 0 || declared.usedSlots.has(slot.index);
        if (!isUsed)
            continue;
        const wantCls = classifyDeclared(slot);
        if (!wantCls)
            continue;
        const gotSlot = actual.slots[slot.index - 1];
        const gotCls = gotSlot ? classifyDeclared(gotSlot) : undefined;
        if (!gotCls || !classesCompatible(wantCls, gotCls, true) || (wantCls.hardness && gotCls.hardness !== wantCls.hardness)) {
            mismatches.push(`slot ${slot.index} declared ${slot.settingsId || slot.type || "declared material"} but sliced as ${gotSlot?.settingsId || gotSlot?.type || "unknown"}`);
        }
    }
    if (mismatches.length) {
        throw new Error(`Sliced output replaced declared project materials without an explicit per-slot override (${mismatches.join("; ")}). ` +
            `Provide explicit load_filaments for every slot or re-slice with compatible profiles.`);
    }
}
