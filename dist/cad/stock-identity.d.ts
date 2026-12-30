/** Resolve evidence for one declared spool. The printer may report a broader
 * material class. A slicer preset describes a recipe, not who made the spool. */
import type { Grade } from "./materials.js";
type Input = {
    strandMm?: number;
    toolFlow?: string;
    vendor?: string;
    source?: string;
    name?: string;
    material?: string;
    reportedMaterial?: string;
    finish?: string;
    opacity?: string;
    colour?: string;
    colours?: string[];
    basePreset?: string;
    filamentId?: string;
    nameSource?: "manual" | "rfid";
    profileSource?: "rfid";
    linked?: boolean;
};
/** A product label can disprove a match even when the maker was omitted.
 * It never promotes an unbranded product to a measured Bambu reference. */
export declare function labelledProduct(value: string | undefined, all: Grade[]): Grade | undefined;
export declare const statedShore: (value?: string) => string | undefined;
export declare function gradeShore(g?: Grade): string | undefined;
export declare function stockIdentity(item: Input, location: "loaded" | "spare", all: Grade[]): {
    inconsistent: boolean;
    independent: string | undefined;
    identified: boolean;
    r: Grade | undefined;
    tag: boolean;
    grade: string;
    recipe: Grade | undefined;
    role: string | undefined;
    family: string | undefined;
    recipeDiffers: boolean;
    trayDiffers: boolean;
};
/** Strand and nozzle diameters are different quantities. A nominal
 * strand size can be explicit, printed on the spool or encoded by a
 * specific installed profile. Unknown information is never a new size. */
export declare function strandDiameter(item: Input, all: Grade[]): number | undefined;
export type ReportedFeed = Pick<Input, "filamentId" | "name" | "nameSource" | "profileSource"> & {
    material: string;
};
export declare function feedClasses(q: {
    loaded: Input[];
    sparesOnHand: Input[];
    link?: boolean;
}, all: Grade[]): {
    status: string;
    indices: number[][];
    matches?: undefined;
} | {
    status: string;
    indices: number[][];
    matches: (number | null)[];
};
/** Slicer metadata follows the actual feeder spelling. Resolve the same
 * chemistry test here as in the picker, even for direct slice_stl callers.
 * Keep the recipe and library grade untouched for provenance. */
export declare function sliceMaterial(spec: Input & {
    material: string;
    reportedFeed?: ReportedFeed;
}, all: Grade[]): string;
export {};
