function isSafeInspector(archive) {
    return typeof archive.read === "function" && typeof archive.sizeOf === "function";
}
async function readArchiveBytes(archive, name) {
    if (isSafeInspector(archive))
        return archive.read(name);
    return archive.file(name)?.async("nodebuffer");
}
function archiveEntrySize(archive, name) {
    if (isSafeInspector(archive))
        return archive.sizeOf(name);
    const file = archive.file(name);
    return file?._data?.uncompressedSize;
}
function hasArchiveEntry(archive, name) {
    return isSafeInspector(archive) ? archive.has(name) : Boolean(archive.file(name));
}
const MAX_TEXT_BYTES = 8 * 1024 * 1024;
const MAX_MESH_BYTES = 128 * 1024 * 1024;
const MAX_MESH_TOTAL = 256 * 1024 * 1024;
const MAX_FILAMENT = 64;
const MAX_COMPONENT_DEPTH = 16;
const MAX_COMPONENT_NODES = 1000;
const words = (value) => value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 256);
import { parse3mfModel, parseCustomGcodePerLayer, parseLayerConfigRanges, parseModelSettingsConfig, scan3mfMeshTriangles, } from "../slicer/xml-scan.js";
/** model_settings.config objects with their own settings and parts (single-pass O(n) XML parse). */
export function readModelObjects(settings) {
    return parseModelSettingsConfig(settings).objects.flatMap(obj => {
        if (!obj.id || !/^\d+$/.test(obj.id))
            return [];
        const parts = obj.parts.map(part => ({
            id: part.id && /^\d+$/.test(part.id) ? part.id : "",
            subtype: part.subtype || "normal_part",
            name: words(part.settings.get("name") ?? ""),
            settings: part.settings,
        }));
        return [{ id: obj.id, name: words(obj.settings.get("name") ?? ""), settings: obj.settings, parts }];
    });
}
/** An integer setting (Studio stores "0"/"1"/"3" strings; a project list keeps its first value). */
export function intOf(value) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "number" && Number.isInteger(first))
        return first;
    if (typeof first !== "string" || !/^\s*-?\d+\s*$/.test(first))
        return undefined;
    return Number(first);
}
const FEATURE_FILAMENT_KEYS = ["wall_filament", "sparse_infill_filament", "solid_infill_filament"];
/**
 * Resolves the effective filament slot(s) for a printable part/object using Bambu Studio's
 * `bbs_3mf.cpp` single-volume import semantics and `PrintObject::region_config_from_model_volume`
 * feature overrides. Shared by plate listing and project-filament validation.
 */
export function resolvePartFilaments(object, part, opts) {
    // bbs_3mf.cpp drops the volume extruder for a single volume. Count actual
    // components, since an assembly can place one mesh more than once or reuse an id across files.
    // Preserve part assignments in plain files without Studio project metadata.
    const refs = opts.componentRefs?.get(object.id);
    const counts = opts.componentCounts.get(object.id);
    const single = refs
        ? refs.length === 1 && refs[0].count === 1 && refs[0].objectId === part.id
        : counts ? counts.size === 1 && counts.get(part.id) === 1 : opts.rootMeshes.has(object.id);
    const volume = opts.studioProject && single && (!part.subtype || part.subtype === "normal_part")
        ? undefined
        : intOf(part.settings.get("extruder"));
    const assigned = volume || intOf(object.settings.get("extruder")) || (opts.studioProject ? 1 : 0);
    const base = opts.valid(assigned) ? assigned : 0;
    // PrintObject::region_config_from_model_volume resolves each feature
    // separately. An explicit zero at part level cancels an object override.
    const overrides = FEATURE_FILAMENT_KEYS.map(key => intOf(part.settings.get(key)) ?? intOf(object.settings.get(key)));
    const effective = FEATURE_FILAMENT_KEYS.map((key, i) => {
        const choice = overrides[i];
        const g = intOf(opts.config[key]) ?? 0;
        return opts.valid(choice) ? choice : base || (opts.valid(g) ? g : 1);
    });
    // A single swatch cannot describe multiple features. Preserve the assigned
    // colour if it prints, otherwise show the wall instead of an unused spool.
    return { effective, overrides, swatch: effective.includes(base) ? base : effective[0] };
}
function boolOf(value) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "boolean")
        return first;
    if (typeof first !== "string")
        return undefined;
    if (/^(?:1|true)$/i.test(first.trim()))
        return true;
    if (/^(?:0|false)$/i.test(first.trim()))
        return false;
    return undefined;
}
/**
 * The filament states a painted facet string holds (0 is "the volume's own filament"). Studio's string is hex,
 * read last character first, each digit four bits low bit first, so the nibbles are the digits in reverse order.
 * Each node is one nibble: two low bits are the split-side count (children = sides + 1); a leaf's state is the high
 * two bits, or, when both are set, 3 + the next nibble + 15 for every preceding 0b1111 nibble.
 */
export function paintedStates(paint) {
    const nibbles = [];
    for (let i = paint.length - 1; i >= 0; i--) {
        const digit = Number.parseInt(paint[i], 16);
        if (Number.isNaN(digit))
            return [];
        nibbles.push(digit);
    }
    const states = [];
    let at = 0, pending = 1;
    const next = () => (at < nibbles.length ? nibbles[at++] : undefined);
    while (pending > 0) {
        const code = next();
        if (code === undefined)
            break;
        pending -= 1;
        const sides = code & 0b11;
        if (sides) {
            pending += sides + 1;
            continue;
        }
        if ((code & 0b1100) === 0b1100) {
            let more = 0, value = next();
            while (value === 0b1111) {
                more += 1;
                value = next();
            }
            if (value === undefined)
                break;
            states.push(value + 15 * more + 3);
        }
        else
            states.push(code >> 2);
    }
    return states;
}
export const PAINT_LIMITS = { meshBytes: MAX_MESH_BYTES, totalBytes: MAX_MESH_TOTAL };
/**
 * Per component file and sub-object id, the painting of that mesh. Only files that contain painting are read in full.
 * `unread` names the mesh files past the read limits: their painting is unknown, never taken as unpainted.
 */
async function readPainting(zip, paths, limits) {
    const result = new Map();
    const unread = new Set();
    let total = 0;
    for (const path of paths) {
        if (!hasArchiveEntry(zip, path))
            continue;
        // A mesh past the read budget is not read: its painting is unknown, and the listing says so.
        const size = archiveEntrySize(zip, path);
        if (size !== undefined && (size > limits.meshBytes || total + size > limits.totalBytes)) {
            unread.add(path);
            continue;
        }
        const bytes = await readArchiveBytes(zip, path);
        if (!bytes)
            continue;
        if (bytes.length > limits.meshBytes || (total += bytes.length) > limits.totalBytes) {
            unread.add(path);
            continue;
        }
        if (!bytes.includes("paint_color"))
            continue;
        scan3mfMeshTriangles(bytes, (oid, value) => {
            const key = `${path}#${oid}`;
            let paint = result.get(key);
            if (!paint) {
                paint = { states: new Set(), ownFilament: false };
                result.set(key, paint);
            }
            if (!value || !/^[0-9A-Fa-f]*$/.test(value)) {
                paint.ownFilament = true;
                return;
            }
            for (const state of paintedStates(value)) {
                if (state === 0)
                    paint.ownFilament = true;
                else
                    paint.states.add(state);
            }
        });
    }
    return { painting: result, unread };
}
/** Total filament slots declared across all Bambu Studio / OrcaSlicer project_settings.config arrays. */
export function declaredFilamentCount(config) {
    const len = (key) => (Array.isArray(config[key]) ? config[key].length : 0);
    return Math.max(0, len("filament_settings_id"), len("filament_type"), len("filament_ids"), len("filament_id"), len("filament_diameter"), len("filament_colour"));
}
function projectFilaments(config) {
    const list = (key) => Array.isArray(config[key]) ? config[key].map(String) : [];
    const ids = list("filament_ids");
    return { colours: list("filament_colour"), materials: list("filament_type"), ids: ids.length ? ids : list("filament_id"), config };
}
function describe(index, project, name) {
    const colour = /^#?([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/.exec(project.colours[index - 1]?.trim() ?? "");
    const material = project.materials[index - 1]?.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 64);
    const filamentId = project.ids[index - 1]?.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 64);
    return { index, ...(colour ? { colour: `#${colour[1].toUpperCase()}` } : {}), ...(material ? { material } : {}),
        ...(filamentId ? { filament_id: filamentId } : {}), ...(name ? { name } : {}) };
}
async function configText(zip, name) {
    if (!hasArchiveEntry(zip, name))
        return "";
    const size = archiveEntrySize(zip, name);
    if (size !== undefined && size > MAX_TEXT_BYTES)
        throw new Error(`${name} is too large to read.`);
    const bytes = await readArchiveBytes(zip, name);
    if (!bytes)
        return "";
    if (bytes.length > MAX_TEXT_BYTES)
        throw new Error(`${name} is too large to read.`);
    return bytes.toString("utf8");
}
export async function studioSettings(zip, model, preloadedConfig) {
    let config = {};
    if (preloadedConfig !== undefined) {
        config = preloadedConfig;
    }
    else {
        const raw = await configText(zip, "Metadata/project_settings.config");
        try {
            const parsed = JSON.parse(raw || "{}");
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
                config = parsed;
        }
        catch { /* a project without readable JSON settings declares no filaments */ }
    }
    // The Studio loader supplies filament 1 for an unassigned object. A simple project
    // without Studio settings can instead declare only project-wide feature colours.
    let hasStudioVersion = false;
    if (!Array.isArray(config.filament_settings_id)) {
        const parsed = typeof model === "string" || Buffer.isBuffer(model) ? parse3mfModel(model) : model;
        hasStudioVersion = parsed.metadata.has("BambuStudio:3mfVersion");
    }
    const studioProject = Array.isArray(config.filament_settings_id) || hasStudioVersion;
    return { config, studioProject };
}
/**
 * The filaments each plate prints with, keyed by plate number. `settings` is model_settings.config, `model` the root
 * 3D/3dmodel.model text, Buffer, or already-streamed `Parsed3mfModel`.
 */
export async function plateFilaments(zip, settings, model, plates, limits = PAINT_LIMITS, options = {}) {
    const parsedModel = typeof model === "string" || Buffer.isBuffer(model) ? parse3mfModel(model) : model;
    const { config, studioProject } = await studioSettings(zip, parsedModel, options.projectConfig);
    const project = projectFilaments(config);
    const declared = Math.min(MAX_FILAMENT, Math.max(declaredFilamentCount(config), options.declaredCount ?? 0));
    const valid = (index) => index !== undefined && Number.isInteger(index) && index >= 1 && index <= MAX_FILAMENT && (!declared || index <= declared);
    const orderedPlates = [...plates].sort((a, b) => a.number - b.number);
    const objects = new Map(readModelObjects(settings).map(object => [object.id, object]));
    const componentRefs = parsedModel.componentRefs;
    const rootMeshes = parsedModel.rootMeshes;
    const componentCounts = parsedModel.componentCounts;
    const modelNames = new Map();
    for (const [oid, name] of parsedModel.objectNames) {
        const cleaned = words(name);
        if (cleaned)
            modelNames.set(oid, cleaned);
    }
    // Model object order (1-based in layer_config_ranges.xml): the build items' order, as Studio creates the objects.
    const buildItems = parsedModel.buildItems;
    const order = [...new Set(buildItems.flatMap(item => /^\d+$/.test(item.objectId) ? [item.objectId] : []))];
    // Each build item adds its object's next instance, with its own printable flag (bbs_3mf.cpp:4183-4185, 4375-4380);
    // a plate names its copies by object_id and instance_id (bbs_3mf.cpp:4717-4719), and the CLI skips each copy that
    // isn't printable (PartPlate.cpp:1311-1322).
    const itemObject = buildItems.map(item => /^\d+$/.test(item.objectId) ? item.objectId : undefined);
    const objectItems = new Map();
    const printableItems = new Map();
    itemObject.forEach((objectId, index) => {
        if (!objectId)
            return;
        const indices = objectItems.get(objectId);
        if (indices)
            indices.push(index);
        else
            objectItems.set(objectId, [index]);
        const flags = printableItems.get(objectId);
        const printable = buildItems[index].printable;
        if (flags)
            flags.push(printable);
        else
            printableItems.set(objectId, [printable]);
    });
    // Resolve explicit instance_id ownership across all plates (in deterministic numeric plate order) before assigning
    // unspecified copies. For build_items/mesh export, unclaimed copies are allocated disjointly so no copy exports twice;
    // for filament safety, when multiple plates omit instance_id for the same object, every ambiguous plate conservatively
    // considers all unclaimed copies of that object so plate ordering can never drop a printable material slot.
    const claimedInstances = new Map();
    const unspecifiedPlateCount = new Map();
    for (const plate of orderedPlates) {
        const plateUnspecified = new Set();
        for (const copy of plate.instances ?? []) {
            if (copy.instanceId !== undefined) {
                let set = claimedInstances.get(copy.objectId);
                if (!set) {
                    set = new Set();
                    claimedInstances.set(copy.objectId, set);
                }
                set.add(copy.instanceId);
            }
            else {
                plateUnspecified.add(copy.objectId);
            }
        }
        for (const oid of plateUnspecified) {
            unspecifiedPlateCount.set(oid, (unspecifiedPlateCount.get(oid) ?? 0) + 1);
        }
    }
    const unclaimedSnapshot = new Map();
    const unclaimedPools = new Map();
    for (const [oid, indices] of objectItems) {
        const claimed = claimedInstances.get(oid);
        const unclaimed = indices.map((_, k) => k).filter(k => !claimed?.has(k));
        unclaimedSnapshot.set(oid, unclaimed);
        unclaimedPools.set(oid, [...unclaimed]);
    }
    const resolvedPlateInstances = new Map();
    for (const plate of orderedPlates) {
        if (!plate.instances?.length)
            continue;
        const resolved = [];
        for (const copy of plate.instances) {
            if (copy.instanceId !== undefined) {
                resolved.push({ objectId: copy.objectId, itemCopyIndices: [copy.instanceId], filamentCopyIndices: [copy.instanceId] });
            }
            else if (!objectItems.has(copy.objectId)) {
                resolved.push({ objectId: copy.objectId });
            }
            else {
                const allUnclaimed = unclaimedSnapshot.get(copy.objectId) ?? [];
                const pool = unclaimedPools.get(copy.objectId) ?? [];
                if ((unspecifiedPlateCount.get(copy.objectId) ?? 0) > 1) {
                    const next = pool.shift();
                    resolved.push({
                        objectId: copy.objectId,
                        itemCopyIndices: next !== undefined ? [next] : [],
                        filamentCopyIndices: [...allUnclaimed],
                    });
                }
                else {
                    resolved.push({
                        objectId: copy.objectId,
                        itemCopyIndices: [...allUnclaimed],
                        filamentCopyIndices: [...allUnclaimed],
                    });
                }
            }
        }
        resolvedPlateInstances.set(plate.number, resolved);
    }
    const printableCopy = (objectId, instanceId) => {
        const flags = printableItems.get(objectId);
        if (!flags)
            return true;
        return instanceId === undefined ? flags.some(Boolean) : flags[instanceId] !== false;
    };
    const printableResolvedCopy = (copy) => {
        const flags = printableItems.get(copy.objectId);
        if (!flags)
            return true;
        if (copy.filamentCopyIndices === undefined)
            return flags.some(Boolean);
        return copy.filamentCopyIndices.some(idx => flags[idx] !== false);
    };
    const rangeExtruders = new Map();
    const ranges = await configText(zip, "Metadata/layer_config_ranges.xml");
    for (const [idx, extruders] of parseLayerConfigRanges(ranges)) {
        const objectId = order[idx - 1];
        if (objectId)
            rangeExtruders.set(objectId, extruders);
    }
    const toolChanges = parseCustomGcodePerLayer(await configText(zip, "Metadata/custom_gcode_per_layer.xml"));
    // Bounded recursive component resolver so nested components (root-only or external sub-models) discover every leaf
    // mesh file for paint scanning and fail closed (marking the plate incomplete) on missing/empty/wrong-ID/unread/deep/cyclic assemblies.
    const ROOT_MODEL = "3D/3dmodel.model";
    const loadedModels = new Map([[ROOT_MODEL, parsedModel]]);
    let modelBytesTotal = 0;
    const loadModelForComponents = async (modelPath) => {
        const cached = loadedModels.get(modelPath);
        if (cached !== undefined)
            return cached;
        if (!hasArchiveEntry(zip, modelPath)) {
            loadedModels.set(modelPath, "missing");
            return "missing";
        }
        const size = archiveEntrySize(zip, modelPath);
        if (size !== undefined && (size > limits.meshBytes || modelBytesTotal + size > limits.totalBytes)) {
            loadedModels.set(modelPath, "unread");
            return "unread";
        }
        const bytes = await readArchiveBytes(zip, modelPath);
        if (!bytes) {
            loadedModels.set(modelPath, "missing");
            return "missing";
        }
        if (bytes.length > limits.meshBytes || (modelBytesTotal += bytes.length) > limits.totalBytes) {
            loadedModels.set(modelPath, "unread");
            return "unread";
        }
        try {
            const parsed = parse3mfModel(bytes, modelPath);
            loadedModels.set(modelPath, parsed);
            return parsed;
        }
        catch {
            loadedModels.set(modelPath, "unread");
            return "unread";
        }
    };
    const resolvedLeafCache = new Map();
    const resolveLeaves = async (startPath, startObjectId, isComponent) => {
        const cacheKey = `${isComponent ? "c" : "r"}:${startPath}#${startObjectId}`;
        const cached = resolvedLeafCache.get(cacheKey);
        if (cached)
            return cached;
        const leaves = [];
        const seenLeaves = new Set();
        let unresolved = false;
        let visited = 0;
        const walk = async (modelPath, objectId, depth, ancestors) => {
            if (depth > MAX_COMPONENT_DEPTH || ++visited > MAX_COMPONENT_NODES) {
                unresolved = true;
                return;
            }
            const nodeKey = `${modelPath}#${objectId}`;
            if (ancestors.has(nodeKey)) {
                unresolved = true;
                return;
            }
            const loaded = await loadModelForComponents(modelPath);
            if (loaded === "unread" || loaded === "missing") {
                unresolved = true;
                return;
            }
            const hasMesh = (isComponent || depth > 0) ? loaded.nonEmptyMeshes.has(objectId) : loaded.rootMeshes.has(objectId);
            const children = loaded.componentRefs.get(objectId);
            if (!hasMesh && !children?.length) {
                unresolved = true;
                return;
            }
            if (hasMesh && !seenLeaves.has(nodeKey)) {
                seenLeaves.add(nodeKey);
                leaves.push({ path: modelPath, objectId });
            }
            if (children?.length) {
                ancestors.add(nodeKey);
                for (const child of children) {
                    await walk(child.path, child.objectId, depth + 1, ancestors);
                }
                ancestors.delete(nodeKey);
            }
        };
        await walk(startPath, startObjectId, 0, new Set());
        const out = { leaves, unresolved };
        resolvedLeafCache.set(cacheKey, out);
        return out;
    };
    // Painting decides an unsliced plate's filaments, and marks painted parts on every plate. Unsliced plates' meshes
    // come first, so the read budget goes to the filament lists before the painted marks.
    const paintPaths = new Set();
    const collectObjectPaintPaths = async (objectId) => {
        const refs = componentRefs.get(objectId);
        if (refs?.length) {
            for (const ref of refs) {
                const { leaves } = await resolveLeaves(ref.path, ref.objectId, true);
                for (const leaf of leaves)
                    paintPaths.add(leaf.path);
            }
        }
        else if (rootMeshes.has(objectId)) {
            paintPaths.add(ROOT_MODEL);
        }
    };
    for (const sliced of [false, true])
        for (const plate of orderedPlates)
            if (!!plate.slicedFilamentIds === sliced) {
                for (const objectId of plate.objectIds)
                    await collectObjectPaintPaths(objectId);
                for (const copy of plate.instances ?? [])
                    await collectObjectPaintPaths(copy.objectId);
                if (plate.allItems)
                    for (const item of buildItems)
                        await collectObjectPaintPaths(item.objectId);
            }
    // A build item whose object is itself the mesh (a plain 3MF) keeps its painting in the root model.
    if (buildItems.some(item => rootMeshes.has(item.objectId)))
        paintPaths.add(ROOT_MODEL);
    const { painting, unread } = await readPainting(zip, paintPaths, limits);
    // Plates with a part whose painting couldn't be read: they list every declared filament and say they're incomplete.
    const incomplete = new Set();
    const global = (key) => intOf(config[key]) ?? 0;
    const FEATURES = FEATURE_FILAMENT_KEYS;
    const noPart = { id: "", subtype: "normal_part", name: "", settings: new Map() };
    function partFilaments(object, part) {
        return resolvePartFilaments(object, part, { studioProject, componentCounts, componentRefs, rootMeshes, config, valid });
    }
    const result = new Map();
    const plateItems = new Map();
    const plateParts = new Map();
    const partsTruncated = new Map();
    // The plate's copies as root build items (0-based, in build order), honoring cross-plate explicit instance_id ownership.
    const plateItemsOf = (plate) => {
        const items = new Set();
        const resolved = resolvedPlateInstances.get(plate.number);
        if (resolved?.length)
            for (const copy of resolved) {
                const indices = objectItems.get(copy.objectId);
                if (!indices)
                    continue;
                if (copy.itemCopyIndices !== undefined) {
                    for (const k of copy.itemCopyIndices) {
                        const itemIndex = indices[k];
                        if (itemIndex !== undefined)
                            items.add(itemIndex);
                    }
                }
                else {
                    for (const itemIndex of indices)
                        items.add(itemIndex);
                }
            }
        else
            itemObject.forEach((objectId, index) => { if (objectId && (plate.allItems || plate.objectIds.includes(objectId)))
                items.add(index); });
        return items;
    };
    for (const plate of orderedPlates) {
        const items = plateItemsOf(plate);
        plateItems.set(plate.number, [...items].sort((a, b) => a - b));
        // Each model part of the plate's objects once, in its own filament: what a client colours when it draws the plate.
        const drawn = [];
        for (const objectId of [...new Set([...items].map(index => itemObject[index]))]) {
            const object = objects.get(objectId);
            const objRefs = componentRefs.get(objectId);
            const entry = (id, name, filament, compPath, compCount) => {
                const isComponent = compPath !== undefined;
                const meshId = isComponent ? id : (!objRefs?.length && rootMeshes.has(objectId) ? objectId : id);
                const path = isComponent ? compPath : (!objRefs?.length && rootMeshes.has(objectId) ? ROOT_MODEL : undefined);
                const leafList = path ? (resolvedLeafCache.get(`${isComponent ? "c" : "r"}:${path}#${meshId}`)?.leaves ?? [{ path, objectId: meshId }]) : [];
                const hasPaint = leafList.some(leaf => painting.get(`${leaf.path}#${leaf.objectId}`)?.states.size);
                const placed = compCount ?? (componentCounts.get(objectId)?.get(meshId) ?? 1);
                drawn.push({ object_id: Number(meshId), build_object_id: Number(objectId), ...(path && path !== "3D/3dmodel.model" ? { path: `/${path}` } : {}),
                    name: name || modelNames.get(meshId) || modelNames.get(objectId) || "",
                    filament: valid(filament) ? filament : 1, ...(hasPaint ? { painted: true } : {}), ...(placed > 1 ? { components: placed } : {}) });
            };
            if (object?.parts.length) {
                const seenPartIds = new Set();
                let emittedRoot = false;
                for (const part of object.parts) {
                    if (part.id)
                        seenPartIds.add(part.id);
                    if (part.subtype !== "normal_part")
                        continue;
                    if (objRefs?.length) {
                        for (const ref of objRefs) {
                            if (ref.objectId === part.id && /^\d+$/.test(ref.objectId)) {
                                entry(ref.objectId, part.name || object.name, partFilaments(object, part).swatch, ref.path, ref.count);
                            }
                        }
                    }
                    else if (rootMeshes.has(objectId)) {
                        if (!emittedRoot) {
                            emittedRoot = true;
                            entry(objectId, part.name || object.name, partFilaments(object, part).swatch);
                        }
                    }
                    else if (/^\d+$/.test(part.id)) {
                        entry(part.id, part.name || object.name, partFilaments(object, part).swatch);
                    }
                }
                // Include any component mesh in 3D/3dmodel.model omitted from partial model_settings.config <part> metadata.
                if (objRefs?.length) {
                    const fallbackSwatch = partFilaments(object, noPart).swatch;
                    for (const ref of objRefs) {
                        if (!seenPartIds.has(ref.objectId) && /^\d+$/.test(ref.objectId)) {
                            entry(ref.objectId, object.name, fallbackSwatch, ref.path, ref.count);
                        }
                    }
                }
            }
            else {
                const swatch = object ? partFilaments(object, noPart).swatch : global("wall_filament") || 1;
                if (objRefs?.length)
                    for (const ref of objRefs)
                        entry(ref.objectId, object?.name ?? "", swatch, ref.path, ref.count);
                else if (rootMeshes.has(objectId))
                    entry(objectId, object?.name ?? "", swatch);
            }
        }
        plateParts.set(plate.number, drawn.slice(0, 1000));
        if (drawn.length > 1000)
            partsTruncated.set(plate.number, drawn.length - 1000);
        const used = new Map();
        const add = (index, name) => {
            if (!valid(index))
                return;
            if (!used.has(index) || (!used.get(index) && name))
                used.set(index, name || undefined);
        };
        // An object counts once on a plate when any of its copies there prints.
        const resolvedCopies = resolvedPlateInstances.get(plate.number);
        const printing = resolvedCopies?.length
            ? [...new Set(resolvedCopies.filter(copy => printableResolvedCopy(copy)).map(copy => copy.objectId))]
            : plate.objectIds.filter(objectId => printableCopy(objectId));
        for (const objectId of printing) {
            const object = objects.get(objectId);
            if (!object)
                continue;
            const objRefs = componentRefs.get(objectId);
            const hasRootMesh = rootMeshes.has(objectId);
            const coveredComponentIds = new Set();
            const applyPart = async (part, meshPath, meshId, isComponent = false) => {
                const label = part.name || object.name;
                if (part.subtype === "modifier_part") {
                    add(intOf(part.settings.get("extruder")), label);
                    for (const key of FEATURES)
                        add(intOf(part.settings.get(key)), label);
                    return;
                }
                const { effective, overrides } = partFilaments(object, part);
                if (!meshPath || !meshId) {
                    for (const index of effective)
                        add(index, label);
                    return;
                }
                const resolved = await resolveLeaves(meshPath, meshId, isComponent);
                if (resolved.unresolved && part.subtype === "normal_part" && !plate.slicedFilamentIds) {
                    incomplete.add(plate.number);
                    for (let index = 1; index <= declared; index++)
                        add(index);
                }
                if (!resolved.leaves.length) {
                    for (const index of effective)
                        add(index, label);
                    return;
                }
                let anyUncovered = false;
                for (const leaf of resolved.leaves) {
                    const paint = painting.get(`${leaf.path}#${leaf.objectId}`);
                    // Its mesh is past the read limits: any declared filament may be painted on, so all of them are offered
                    // (a spare row, never a missing one), and the plate is marked incomplete.
                    // A sliced plate needs no painting: Studio's plate_N.json names its filaments, whatever another plate shares.
                    if (unread.has(leaf.path) && part.subtype === "normal_part" && !plate.slicedFilamentIds) {
                        incomplete.add(plate.number);
                        for (let index = 1; index <= declared; index++)
                            add(index);
                    }
                    for (const state of paint?.states ?? [])
                        if (part.subtype === "normal_part")
                            add(state, label);
                    // Paint applies to model parts only. A completely painted part no
                    // longer needs its underlying colour, but explicit features still count.
                    if (!(part.subtype === "normal_part" && paint && !paint.ownFilament))
                        anyUncovered = true;
                }
                for (const index of anyUncovered ? effective : overrides)
                    add(index, label);
            };
            if (object.parts.length) {
                let hasNormalPart = false;
                for (const part of object.parts) {
                    if (part.id)
                        coveredComponentIds.add(part.id);
                    if (["negative_part", "support_blocker", "support_enforcer"].includes(part.subtype))
                        continue;
                    if (!part.subtype || part.subtype === "normal_part")
                        hasNormalPart = true;
                    if (part.subtype === "modifier_part") {
                        await applyPart(part, undefined, undefined);
                    }
                    else if (objRefs?.length) {
                        const matchedRefs = objRefs.filter(ref => ref.objectId === part.id);
                        if (matchedRefs.length) {
                            for (const ref of matchedRefs)
                                await applyPart(part, ref.path, ref.objectId, true);
                        }
                        else {
                            await applyPart(part, undefined, undefined);
                        }
                    }
                    else if (hasRootMesh) {
                        await applyPart(part, ROOT_MODEL, objectId, false);
                    }
                    else {
                        await applyPart(part, undefined, undefined);
                    }
                }
                // Any component mesh present in 3D/3dmodel.model whose ID was omitted from model_settings.config <part> list.
                if (objRefs?.length) {
                    for (const ref of objRefs) {
                        if (!coveredComponentIds.has(ref.objectId))
                            await applyPart({ ...noPart, id: ref.objectId }, ref.path, ref.objectId, true);
                    }
                }
                else if (hasRootMesh && !hasNormalPart) {
                    await applyPart(noPart, ROOT_MODEL, objectId, false);
                }
            }
            else if (objRefs?.length) {
                for (const ref of objRefs) {
                    await applyPart({ ...noPart, id: ref.objectId }, ref.path, ref.objectId, true);
                }
            }
            else {
                await applyPart(noPart, hasRootMesh ? ROOT_MODEL : undefined, hasRootMesh ? objectId : undefined, false);
            }
            for (const extruder of rangeExtruders.get(objectId) ?? [])
                add(extruder, object.name);
            // Support and raft as the slice resolves them: each setting the object's own, else the project's, one key at a
            // time (PrintObject::object_config_from_model_object, PrintObject.cpp:3052-3063). Studio's plate list resolves
            // the pair together (PartPlate.cpp:1383-1393), which drops support an object with only a raft override prints.
            const setting = (key) => object.settings.has(key) ? object.settings.get(key) : config[key];
            const support = (boolOf(setting("enable_support")) ?? false) || (intOf(setting("raft_layers")) ?? 0) > 0;
            if (support) {
                // 0 is "default": the support prints with the object's own filament (Print.cpp:490-501).
                add(intOf(setting("support_interface_filament")) || undefined);
                add(intOf(setting("support_filament")) || undefined);
            }
        }
        for (const extruder of toolChanges.get(plate.number) ?? [])
            add(extruder);
        // Printable objects omitted from model_settings.config (plain 3MFs or mixed projects):
        // each mesh uses project feature filaments (else filament 1) unless completely painted over,
        // plus any painted states and the unread-mesh fallback.
        const unconfiguredHandled = new Set();
        const unconfiguredCandidateIds = new Set();
        for (const index of items) {
            const objectId = itemObject[index];
            if (objectId && buildItems[index]?.printable !== false && !objects.has(objectId))
                unconfiguredCandidateIds.add(objectId);
        }
        for (const copy of resolvedCopies ?? []) {
            if (!objects.has(copy.objectId) && objectItems.has(copy.objectId) && printableResolvedCopy(copy)) {
                unconfiguredCandidateIds.add(copy.objectId);
            }
        }
        for (const objectId of unconfiguredCandidateIds) {
            if (unconfiguredHandled.has(objectId))
                continue;
            unconfiguredHandled.add(objectId);
            const objRefs = componentRefs.get(objectId);
            const refs = objRefs?.length
                ? objRefs.map(ref => [ref.path, ref.objectId, true])
                : rootMeshes.has(objectId) ? [[ROOT_MODEL, objectId, false]] : [];
            const baseLabel = modelNames.get(objectId);
            if (!refs.length) {
                for (const key of FEATURES)
                    add(global(key) > 0 ? global(key) : 1, baseLabel);
            }
            else {
                for (const [meshPath, meshId, isComp] of refs) {
                    const resolved = await resolveLeaves(meshPath, meshId, isComp);
                    if (resolved.unresolved && !plate.slicedFilamentIds) {
                        incomplete.add(plate.number);
                        for (let f = 1; f <= declared; f++)
                            add(f);
                    }
                    if (!resolved.leaves.length) {
                        for (const key of FEATURES)
                            add(global(key) > 0 ? global(key) : 1, baseLabel);
                        continue;
                    }
                    for (const leaf of resolved.leaves) {
                        const paint = painting.get(`${leaf.path}#${leaf.objectId}`);
                        if (unread.has(leaf.path) && !plate.slicedFilamentIds) {
                            incomplete.add(plate.number);
                            for (let f = 1; f <= declared; f++)
                                add(f);
                        }
                        for (const state of paint?.states ?? [])
                            add(state, baseLabel);
                        const covered = Boolean(paint && !paint.ownFilament);
                        if (!covered) {
                            for (const key of FEATURES)
                                add(global(key) > 0 ? global(key) : 1, baseLabel);
                        }
                    }
                }
            }
            for (const extruder of rangeExtruders.get(objectId) ?? [])
                add(extruder, baseLabel);
        }
        // Fallback when a plate references printable unconfigured copies without matching build items in 3D/3dmodel.model.
        const matchedItemObjects = new Set([...items].map(index => itemObject[index]).filter((id) => Boolean(id)));
        const fallbackUnconfiguredIds = resolvedCopies?.length
            ? [...new Set(resolvedCopies
                    .filter(copy => !objects.has(copy.objectId) && !matchedItemObjects.has(copy.objectId) && printableResolvedCopy(copy))
                    .map(copy => copy.objectId))]
            : [...new Set(plate.objectIds.filter(id => !objects.has(id) && !matchedItemObjects.has(id) && printableCopy(id)))];
        const unconfiguredFallback = !used.size && fallbackUnconfiguredIds.length > 0;
        if (unconfiguredFallback) {
            for (const key of FEATURES)
                add(global(key) > 0 ? global(key) : 1);
            for (const id of fallbackUnconfiguredIds) {
                for (const extruder of rangeExtruders.get(id) ?? [])
                    add(extruder);
            }
        }
        if (unconfiguredHandled.size > 0 || unconfiguredFallback) {
            const projSupport = (boolOf(config.enable_support) ?? false) || (intOf(config.raft_layers) ?? 0) > 0;
            if (projSupport) {
                add(intOf(config.support_interface_filament) || undefined);
                add(intOf(config.support_filament) || undefined);
            }
        }
        // A mixed filament slot prints as its component filaments (PartPlate.cpp:1437-1449, expand_mixed_filaments in
        // FilamentMixer.cpp:460-478; components are 1-based, comma-separated, FilamentMixer.cpp:165-180).
        const mixed = Array.isArray(config.filament_is_mixed) ? config.filament_is_mixed.map(value => boolOf(value) === true) : [];
        const mixedComponents = Array.isArray(config.filament_mixed_components) ? config.filament_mixed_components.map(String) : [];
        if (mixed.some(Boolean))
            for (const [index, name] of [...used]) {
                if (!mixed[index - 1] || index - 1 >= mixedComponents.length)
                    continue;
                used.delete(index);
                for (const part of mixedComponents[index - 1].split(",")) {
                    const component = /^\s*\d+\s*$/.test(part) ? Number(part) : 0;
                    if (component >= 1)
                        add(component, name);
                }
            }
        if (plate.slicedFilamentIds) {
            // The slice is Studio's own answer: it replaces the derivation, keeping names the derivation found.
            const names = new Map(used);
            used.clear();
            for (const id of plate.slicedFilamentIds)
                add(id + 1, names.get(id + 1));
        }
        result.set(plate.number, [...used.entries()].sort((a, b) => a[0] - b[0]).map(([index, name]) => describe(index, project, name)));
    }
    // Every filament the project declares, used on a plate or not: slice_stl takes one profile per declared filament.
    return { plates: result, incomplete, project: Array.from({ length: declared }, (_, i) => describe(i + 1, project)), buildItems: plateItems, parts: plateParts, partsTruncated };
}
