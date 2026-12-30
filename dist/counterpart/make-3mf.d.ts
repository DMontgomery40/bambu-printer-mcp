import { type Hardware } from "../slicer/insert-project.js";
import { COUNTERPART_CONTRACT } from "./schemas.js";
export declare class Make3mfError extends Error {
}
export type Make3mfResult = {
    contract: typeof COUNTERPART_CONTRACT;
    path: string;
    objects: number;
    filaments: number;
    parts: {
        name: string;
        stl_path: string;
        filament: number;
        triangles: number;
        color?: string;
    }[];
};
/**
 * Usable plate area per printable Bambu model in bed coordinates (mm), from Bambu Studio 02.09.02.65
 * machine presets (`printable_area`, `bed_exclude_area`, dual-extruder X/Y overlap of
 * `extruder_printable_area`, and `printable_height` capped by `MACHINE_LIMITS.height`).
 * Never a thermal or print-safety limit.
 */
export declare const PLATE_AREAS: Readonly<Record<string, {
    x: number;
    y: number;
    width: number;
    depth: number;
    height: number;
}>>;
export declare function plateLayoutSupported(model: unknown): boolean;
export declare function makeCounterpart3mf(args: Record<string, unknown>, model?: string | undefined): Promise<Make3mfResult>;
/**
 * Write the 3MF a cad_run design script returned as project_3mf() (src/cad/project3mf.py): `manifest` is the
 * sandbox's <name>.project.json, `partsDir` its STL parts, `inputs` the run's input snapshots by alias. A new project
 * is written as counterpart_make_3mf writes one, an object per assembly on its plate. An edit copies the base 3MF and
 * changes only what the script changed, so its print settings, painting, plates and other parts stay as they were.
 */
export declare function writeCadProject3mf(manifest: unknown, partsDir: string, inputs: Record<string, string>, outPath: string, partBuffers?: ReadonlyMap<number, Buffer>, inserts?: Hardware): Promise<{
    base: string | null;
    changed: string[];
}>;
