import { type Segment } from "../safety/print-preview.js";
type Marker = {
    x_mm: number;
    y_mm: number;
    up: "N" | "S";
    diameter_mm: number;
};
type Opening = {
    layer: number;
    opening_top_mm: number;
    items: Marker[];
};
export declare const MAP_TOWER_RE: RegExp;
export declare const MAP_SEGMENT_LIMIT = 20000;
export declare function drawOpeningMaps(layers: Map<number, Segment[]>, stops: Opening[]): Map<number, string>;
export declare function openingMaps(gcode: string, stops: Opening[]): Map<number, string>;
export {};
