export type NozzleTemperature = {
    /** Bambu Studio's extruder id: 0 is the right/main nozzle, 1 the left/deputy nozzle. */
    id: 0 | 1;
    nozzle: "main" | "deputy";
    actual: number;
    target: number;
    /** The nozzle device.extruder.state names as the current one. */
    active: boolean;
};
export declare function unsigned32(value: unknown): number | undefined;
/** Packed uint32 temperature: current in the low 16 bits, target in the high 16. */
export declare function packedTemperature(value: unknown): {
    actual: number;
    target: number;
} | undefined;
/**
 * The active extruder of a V2 report: device.extruder.state bits 4-7 name its
 * id. Returns undefined when state is missing/invalid or when info does not
 * hold a unique entry for that id.
 */
export declare function activeExtruder(raw: Record<string, any> | undefined): Record<string, any> | undefined;
/** The AMS-3H tray or external spool in use. H3C tray_now can lag behind a tool change. A reported unload also supersedes it. */
export declare function activeRackTray(raw: Record<string, any>): number | undefined;
/** Active extruder's packed current and target temperature, if reported cleanly. */
export declare function activeNozzleTemperature(raw: Record<string, any> | undefined): {
    actual: number;
    target: number;
} | undefined;
/**
 * One entry per nozzle, main first, when the report describes exactly the two
 * nozzles Bambu Studio knows. Anything else returns undefined rather than a
 * partial or guessed list: a single-nozzle report (H2S, P2S) is already
 * covered by temperatures.nozzle, and an id other than 0 or 1 is a layout this
 * decoder has no source for.
 */
export declare function nozzleTemperatures(raw: Record<string, any> | undefined): NozzleTemperature[] | undefined;
