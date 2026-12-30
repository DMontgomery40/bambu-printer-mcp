/** Compare the available inventory using the same directional observations as
 * estimate. A preference is per property. No total score, weighting across
 * properties, substitution of a missing response or material exclusion. */
import { type Estimate, type Property, type Exposure, type Treatment } from "./estimate.js";
import type { Axis, Grade } from "./materials.js";
type Goal = {
    property: Property;
    axis?: Axis;
    prefer?: "higher" | "lower";
    minimum?: number;
    maximum?: number;
};
export type ScreenRequest = {
    criteria: Goal[];
    exposure?: Exposure;
    treatment?: Treatment;
    location?: "loaded" | "spare";
    start?: number;
    view?: "frontier" | "incomplete" | "overlap" | "outside" | "all";
};
export type Candidate = {
    location: "loaded" | "spare";
    index: number;
    grade?: string;
    material?: string;
    status: string;
    name?: string;
    local?: string[];
    role?: string;
};
type Cell = {
    result: "in" | "overlap" | "outside" | "unbounded" | "missing";
    basis: string;
    range?: [number, number];
    via?: string;
    sample?: string;
    protocol?: string;
    coverage?: Estimate['coverage'];
    representative?: number;
};
type Group = {
    grade: string;
    identity: string;
    role?: string;
    loaded: number[];
    spare: number[];
    tests?: string[];
    results: Cell[];
    condition: "within" | "overlap" | "outside" | "incomplete";
    dominated_by?: {
        location: "loaded" | "spare";
        index: number;
    };
};
export declare function screen(q: ScreenRequest, candidates: Candidate[], all: Grade[]): {
    candidates: Group[];
    limits: string;
    next?: number | undefined;
    status: string;
    criteria: Goal[];
    exposure: Exposure;
    treatment: string;
    counts: Record<string, number>;
    spools: number;
    groups: number;
    matching_groups: number;
};
export {};
