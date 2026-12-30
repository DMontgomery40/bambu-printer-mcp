import type { Mix } from "./optical.js";
type Row = {
    z_mm: number;
    fraction: number[];
};
/** Find actual extrusions on the visible walls. A tool change, purge, support,
 * header or pair of adjacent solid-color objects is not a mixed wall. Studio
 * annotates the extrusion height at feature changes, distinct from travel Z. */
export declare function mixedWalls(code: string, mixes: Mix[]): {
    virtual_slot: number;
    physical_slots: number[];
    nominal_layers: number;
    first: Row;
    middle: Row;
    last: Row;
}[];
export {};
