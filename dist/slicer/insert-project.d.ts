import type JSZip from "jszip";
/** Only measured geometry crosses from the inspector into the print file.
 * Layer numbers are properties of a slice. No user G-code goes in this record. */
export { insertFile } from "./insert-marker.js";
type Seat = {
    plate: number;
    object: string;
    up: "N" | "S";
    x_mm: number;
    y_mm: number;
    floor_mm: number;
    roof_mm: number;
    min_radial_mm: number;
    diameter_mm: number;
    thickness_mm: number;
    floor_retention_mm?: number;
    thickness_tolerance_mm?: number;
    install_note?: string;
};
export type Insert = Seat & {
    label: string;
    joint: string;
    mate: string;
    grade?: string;
};
export type BuiltInsert = Insert & {
    centre_mm: [number, number, number];
    size_mm: [number, number, number];
};
export type Installed = {
    plate?: number;
    joint: string;
    label: string;
    mate: string;
    host: string;
    other: string;
    diameter_mm: number;
    thickness_mm: number;
    position_mm: [number, number, number];
    method: "enclose" | "press_fit" | "cap" | "capture" | "bond";
    facing: "N" | "S";
    access: "enclose" | "seam" | "back";
    grade?: string;
    floor_retention_mm?: number;
    thickness_tolerance_mm?: number;
    install_note?: string;
    postprocess_note?: string;
    postprocess_notes?: string[];
};
type Measured = {
    name: string;
    by: string;
    between?: [string, string];
    install_note?: string;
    postprocess_note?: string;
    layout?: {
        grade?: string;
        diameter_mm?: number;
        thickness_mm?: number;
    };
    seats?: {
        body: string;
        host: string;
        centre_mm: XYZ;
        diameter_mm?: number;
        thickness_mm?: number;
        grade?: string;
        floor_retention_mm?: number;
        thickness_tolerance_mm?: number;
        install_note?: string;
        build?: Seat;
        facing: Installed["facing"];
        method: Installed["method"];
        access: Installed["access"];
    }[];
};
export type Hardware = {
    during: Insert[];
    assembly: Installed[];
};
export declare function measuredInserts(connections?: Measured[]): Hardware;
type XYZ = [number, number, number];
type ObjectBounds = {
    plate: number;
    name: string;
    parts: {
        mesh: {
            min: readonly number[];
            max: readonly number[];
        };
    }[];
};
export declare function locateInserts(sites: Insert[], objects: ObjectBounds[], transforms: number[][], origin: (plate: number) => number[]): BuiltInsert[];
export declare function validateSeats(seats: BuiltInsert[]): void;
export declare function checkAssembly(seats: BuiltInsert[], items: Installed[]): void;
export declare function writeInserts(zip: JSZip, seats: BuiltInsert[], assembly: Installed[]): Promise<void>;
export declare function readInsertProject(file: string): Promise<{
    seats: BuiltInsert[];
    assembly: Installed[];
}>;
/** Validate the same bytes before modifying per-part process metadata. */
export declare function checkedInsertProject(zip: JSZip): Promise<{
    seats: BuiltInsert[];
    assembly: Installed[];
}>;
export declare function readInserts(file: string): Promise<BuiltInsert[]>;
