import type { Safe3mfInspector } from "../safety/archive.js";
import type { Controls } from "./process-project.js";
/** 1-based 3MF filament IDs. Never AMS addresses, tool docks or colormap indices. */
export type ClarityScope = {
    slots: number[];
    parts: number;
};
export type SlotProfile = Record<string, unknown> | undefined;
type Grade = Record<string, unknown>;
/** Keep other feeds, especially the flexures and seals, out of a solid optical process.
 * A known named volume is required. Do not infer transparency from an RGB value. */
export declare function transparentSlots(project: Grade): number[];
/** Extract 1-based transparent slots from supplied per-slot filament profile JSONs.
 * Reads only declared profile identity fields (never filenames, RGB/alpha, lone "PETG" or order). */
export declare function transparentProfileSlots(profiles: readonly SlotProfile[]): number[];
/** Read explicit per-slot filament profile JSONs from a semicolon-separated load_filaments list.
 * Preserves exact positional arity (empty entries stay undefined). Reads only regular bounded files
 * (<= 1 MiB) and never inspects file paths or filenames. Single-entry lists are not per-slot evidence. */
export declare function readSlotProfiles(loadFilaments?: string): Promise<SlotProfile[]>;
/** Resolve explicit part slots, including inherited object slots. Only insert new
 * process metadata inside normal parts. No rewriting coordinates, XML or materials. */
export declare function opticalParts(xml: string, slots: number[], verify?: boolean): {
    xml: string;
    parts: number;
};
export declare function regionalClarity(archive: Safe3mfInspector, keys: Controls, suppliedProfiles?: readonly SlotProfile[]): Promise<{
    slots: number[];
    xml: string;
    model: string;
} | undefined>;
/** Rejects mixed-material clear-through on non-Studio slicers so local optics never silently leak onto flexible/opaque bodies. */
export declare function assertNonStudioClaritySafe(archive: Safe3mfInspector): Promise<void>;
/** Only the optical settings are local. Supports, strength, explicit choices and
 * any other requested process keep their usual scope. */
export declare function globalControls(keys: Controls): {
    [x: string]: string | undefined;
};
/** Match the resolved stock grade and variant values before applying the trial.
 * Leave calibrated, third-party, different nozzle and custom profiles alone.
 * No grade widening. Keep first layer, bridge cooling and volumetric limits. */
export declare function throughProfile(profile: Grade): {
    nozzle_temperature: string[];
    filament_flow_ratio: string[];
    fan_min_speed: string[];
    fan_max_speed: string[];
    additional_cooling_fan_speed: string[];
    override_process_overhang_speed?: string[] | undefined;
    filament_overhang_2_4_speed?: string[] | undefined;
    filament_overhang_3_4_speed?: string[] | undefined;
} | undefined;
/**
 * Bambu Studio applies `overhang_2_4_speed` (50 mm/s) and `overhang_3_4_speed` (30 mm/s) as absolute
 * speeds even when a transparent part's wall speeds are capped to 20 mm/s for `clear-through`.
 * Cap only overhang speeds > 20 mm/s on the transparent filament slot(s), preserving thermal, flow,
 * fan, volumetric and lower-speed settings and leaving other slots (e.g. TPU) untouched.
 */
export declare function throughOverhangCap(profile: Grade): Grade | undefined;
/** Studio treats the first layer as a shared process even when it serializes
 * a different number on a part. Cap only positive absolute speed entries.
 * Use the compatible non-crossing base beneath local optical volumes. */
export declare function opticalBase<T extends Grade>(profile: T, slots?: number[]): T;
export {};
