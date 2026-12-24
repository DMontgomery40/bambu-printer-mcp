/**
 * What an already-sliced plate fixes for a spool proposal, read from the file by the print path's own inspection: which
 * project filaments it prints, their materials and, on an H3C, each one's hotend group and nozzle.
 */
import { dockFits, nozzleWords, unloadedDock } from "../h3c-nozzles.js";
import { externalTrayForNozzle } from "../ams-mapping.js";
import { isDualNozzleModel } from "../safety/limits.js";
import { needsTpu285, not285 } from "../safety/h3c.js";
import { inspectPrintFile } from "../safety/print-file.js";
export const SLICED_PROJECT_INPUT = {
    type: "object", additionalProperties: false, required: ["three_mf_path", "plate_index"],
    description: "With sliced: true, the sliced 3MF and 0-based plate these filaments come from. The file is only read. Every suggestion and choice must then match the plate's printed filaments, their materials and, on an H3C, each one's nozzle diameter, flow and hotend group.",
    properties: { three_mf_path: { type: "string", minLength: 1 }, plate_index: { type: "integer", minimum: 0 } },
};
/** The MCP transport doesn't enforce the schema, and a dropped plate would silently lose these checks. */
export function readSlicedProject(args) {
    const value = args?.sliced_project;
    if (value === undefined)
        return undefined;
    if (args?.sliced !== true || !value || typeof value !== "object" || Array.isArray(value)
        || Object.keys(value).some(key => key !== "three_mf_path" && key !== "plate_index")
        || typeof value.three_mf_path !== "string" || !value.three_mf_path.trim()
        || !Number.isSafeInteger(value.plate_index) || value.plate_index < 0)
        throw new Error("Invalid sliced_project. Send sliced: true with its three_mf_path and 0-based plate_index.");
    return { path: value.three_mf_path, plateIndex: value.plate_index };
}
/** `tools` is used only when the file is for an H3C. */
export async function inspectSlicedPlate({ path, plateIndex }, model, tools) {
    try {
        const file = await inspectPrintFile(path, { model, plateIndex });
        const rack = file.model === "h3c";
        const externalByIndex = isDualNozzleModel(file.model) ? new Map() : undefined;
        if (externalByIndex)
            for (const position of file.usedFilamentPositions) {
                const nozzle = file.filamentNozzleIndices?.[position];
                if (nozzle === 0 || nozzle === 1)
                    externalByIndex.set(position + 1, externalTrayForNozzle(nozzle, true));
            }
        const parts = file.usedFilamentPositions.map(position => ({
            index: position + 1, material: file.filamentTypes?.[position] || file.projectFilaments?.[position]?.type || file.materials[position],
            ...(rack ? { group: file.filamentNozzleGroups[position], nozzle: slicedNozzle(file, position), filamentId: file.projectFilaments?.[position]?.filamentId } : {}),
        }));
        // A dock holds one spool, so filaments that share a hotend must be one material.
        for (const part of rack ? parts : []) {
            const other = parts.find(item => item.group === part.group && materialKey(item.material) !== materialKey(part.material));
            if (other)
                return { parts: [], issue: `This sliced file can’t be printed as it is: filaments ${part.index} and ${other.index} share one nozzle but were sliced for ${part.material} and ${other.material}. Slice the model again with a nozzle for each.` };
        }
        return { ...(rack ? { tools } : {}), ...(externalByIndex && { externalByIndex }), parts };
    }
    catch (error) {
        // A verdict on the file is an answer to show. A file that can't be read is the caller's error.
        const [, issue] = /^(?:Print (?:archive )?safety(?: line \d+)?: )+(.+)$/s.exec(error instanceof Error ? error.message : "") ?? [];
        if (!issue)
            throw error;
        return { parts: [], issue: `This sliced file can’t be printed as it is: ${issue}`.slice(0, 1024) };
    }
}
/** The nozzle a project filament was sliced for: its own when the file has one per filament, else the plate's. An H3C file declares one type for all. */
export function slicedNozzle(file, position) {
    return { ...(file.filamentNozzles?.[position] ?? { diameter: file.nozzleDiameters[0], flow: file.nozzleFlows?.[0] ?? "" }),
        ...(file.nozzleTypes ? { type: file.nozzleTypes[0] ?? "" } : {}), ...(file.rackAutoFeedPositions?.includes(position) ? { autoFeed: true } : {}) };
}
const materialKey = (value) => value.trim().toUpperCase();
/** Whether a dock's spool and tool are the ones this part was sliced for. */
export function serves(plate, part, tray) {
    return materialKey(tray.material) === materialKey(part.material) && dockFits(plate.tools?.get(tray.slot), part.nozzle) && !wrongDiameter(plate, part, tray);
}
/** Why a spool's diameter doesn't match the hotend at its dock (2.85 mm TPU285 vs 1.75 mm). */
export function wrongDiameter(plate, part, tray) {
    const tool = plate.tools?.get(tray.slot);
    if (tool?.flow === "tpu285" && !tool.spool285 && tray.filamentId !== part.filamentId)
        return not285(tray.label, tray.material, tray.filamentId);
    if (tool && tool.flow !== "tpu285" && tool.spool285)
        return needsTpu285(tray.label, tray.material, tray.filamentId);
    return undefined;
}
/** The request as the file defines it: the file's materials and printed slots, and no H3C dock that can't serve any part. */
export function applySlicedPlate(input, plate) {
    if (plate.issue)
        return input;
    const material = (index) => { const part = plate.parts.find(item => item.index === index); return part ? { material: part.material } : {}; };
    const needs = [...new Set(plate.parts.map(part => `${part.material} on ${part.nozzle && nozzleWords(part.nozzle.diameter, part.nozzle.flow, part.nozzle.type)}`))].join(" or ");
    const typed = plate.parts.some(part => part.nozzle?.type !== undefined);
    return { ...input,
        filaments: input.filaments.map(filament => ({ ...filament, ...material(filament.index) })),
        ...(input.painted ? { painted: input.painted.map(slot => ({ ...slot, ...material(slot.index), prints: plate.parts.some(part => part.index === slot.index) })) } : {}),
        trays: input.trays.map(tray => {
            if (plate.externalByIndex && tray.feed === "external" && !tray.nozzleIssue &&
                !plate.parts.some(part => plate.externalByIndex.get(part.index) === tray.slot && materialKey(part.material) === materialKey(tray.material))) {
                return { ...tray, sliceable: false, nozzleIssue: `${tray.label} cannot feed the nozzle this plate uses for ${tray.material}. Check the external spool assignment in Bambu Studio.` };
            }
            const tool = plate.tools?.get(tray.slot);
            if (!tool || tray.nozzleIssue || plate.parts.some(part => serves(plate, part, tray)))
                return tray;
            const unloaded = plate.parts.map(part => materialKey(part.material) === materialKey(tray.material) ? unloadedDock(tray.label, tool, part.nozzle) : undefined).find(Boolean);
            const diameter = plate.parts.map(part => dockFits(tool, part.nozzle) ? wrongDiameter(plate, part, tray) : undefined).find(Boolean);
            return { ...tray, sliceable: false, nozzleIssue: unloaded ?? diameter
                    ?? `${tray.label} holds ${tray.material} on a ${nozzleWords(tool.diameterMm, tool.flow, typed ? tool.type : undefined)} nozzle. This sliced plate needs ${needs}.` };
        }),
    };
}
