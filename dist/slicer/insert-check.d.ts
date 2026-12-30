import { type Segment } from "../safety/print-preview.js";
import type { BuiltInsert, Installed } from "./insert-project.js";
export type Placed = Pick<BuiltInsert, "label" | "object" | "joint" | "mate" | "grade" | "plate" | "up" | "x_mm" | "y_mm" | "diameter_mm" | "thickness_mm" | "floor_mm" | "roof_mm" | "floor_retention_mm" | "thickness_tolerance_mm" | "install_note">;
type Stop = {
    layer: number;
    opening_top_mm: number;
    headroom_mm: number;
    items: (Omit<Placed, "roof_mm" | "plate"> & {
        clearance_mm: number;
    })[];
};
/** Recompute the part frame after the slicer re-centres individual volumes.
 * Use the final assembly transform, including a possible end-for-end turn.
 * Path evidence below must independently agree with that placement. */
export declare function slicedLocations(file: string | Buffer, sites: BuiltInsert[]): Promise<Placed[]>;
export declare function pauseIndex(gcode: string): {
    stops: Map<number, number[]>;
    markers: number[];
};
/** The first pass discovers each open interval. The final pass recomputes
 * it and must contain a real machine pause before extrusion on the roof
 * layer. An XML entry, pause comment or nominal layer number is insufficient. */
export declare function inspectOpenings(gcode: string, sites: Placed[], tops?: number[], verify?: boolean, mapLayers?: Map<number, Segment[]>): Stop[];
export type AssemblyStep = {
    layer?: number;
    mapPng?: string;
    title: string;
    detail: string;
};
export type InsertPlan = {
    version: 1;
    plate: number;
    verified: true;
    stops: Stop[];
    title: string;
    steps: AssemblyStep[];
    note: string;
};
export declare function confirmedPlan(plate: number, stops: Stop[], assembly?: Installed[], gcodeForMaps?: string | Map<number, Segment[]>): InsertPlan;
export {};
