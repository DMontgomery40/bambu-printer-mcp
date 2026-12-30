import type { Axis, Grade } from "./materials.js";
import { key } from "./grade-labels.js";
export { key };
export type Treatment = "as_printed" | "annealed";
type Witness = {
    treatment?: Treatment;
    grade: string;
    polymer: string;
    url: string;
    sha256: string;
    conditioning: string;
    method: string;
    moisture?: "dry" | "wet" | "conditioned";
};
type Direction = {
    axis: string;
    range_mpa: [number, number];
};
type Comparator = Witness & Partial<Record<Axis, Direction>> & {
    undirected?: Record<string, unknown>;
    properties?: Partial<Record<Property, {
        method: string;
    } & Partial<Record<Axis | "as_tested", {
        axis: string;
        range: [number, number];
        conditioning?: string;
        treatment?: Treatment | null;
    }>>>>;
    other_flexure?: Direction;
    role?: string;
    axis_unreported_flexural_mpa?: number;
    hardness_label?: string;
    stress_at_elongation_mpa?: Record<string, Record<string, number>>;
};
export type Exposure = "indoor" | "dry" | "wet" | "conditioned";
export declare const exposureInput: {
    type: string;
    enum: string[];
    description: string;
};
export declare function product(value: string, all: Grade[]): Grade | undefined;
export declare function identity(value: string, all: Grade[]): {
    exact: Grade | undefined;
    comparator: Comparator | undefined;
    polymer: string | undefined;
    role: string | undefined;
    recipe: Grade | undefined;
};
export declare function specialProcess(value: string, all: Grade[]): "support" | "foam" | undefined;
export declare function printedStudies(name: string): Comparator[];
export declare function thirdPartyGrade(vendor: string | undefined, name: string | undefined): string | undefined;
export type Property = "flexural_modulus_mpa" | "flexural_strength_mpa" | "tensile_modulus_mpa" | "tensile_strength_mpa" | "tensile_yield_mpa" | "tensile_break_mpa" | "flexural_at_5pct_mpa" | "flexural_break_mpa" | "impact_kj_m2" | "notched_impact_kj_m2" | "hdt_0_45_mpa_c" | "hdt_1_8_mpa_c";
export declare const methods: Record<Property, string>;
declare const hdpeSeries: {
    source: string;
    url: string;
    sha256: string;
    method: string;
    axis: string;
    columns: string[];
    rows: number[][];
    dynamic: {
        method: string;
        carbon_wt_pct: number[];
        storage_mpa: number[];
    };
    limits: string;
};
type PropertyRow = Witness & {
    axis: string;
    range: [number, number];
    value: number;
};
export type Estimate = {
    basis: string;
    grade: string;
    axis: Axis;
    polymer?: string;
    slicer_density_g_cm3?: number;
    summary: string;
    limits?: string;
    exposure?: Exposure;
    flexural_mpa?: [number, number];
    property?: Property;
    unit?: string;
    representative_grade?: string;
    representative_treatment?: Treatment | "unreported";
    representative_conditioning?: string;
    representative?: number;
    range?: [number, number];
    coverage?: "single_point" | "one_formulation" | "multiple_formulations";
    room_humidity?: "not_measured";
    peer_check?: ReturnType<typeof peerCheck>;
    witnesses?: PropertyRow[];
    comparison_only?: PropertyRow[];
    extra_data?: Comparator[];
    experimental_comparison?: typeof hdpeSeries;
};
declare function peerCheck(rows: PropertyRow[], heat: boolean): {
    meaning: string;
    median_absolute_error_c: number;
    worst_absolute_error_c: number;
    grades_held_out: number;
    within_remaining_spread: number;
} | {
    meaning: string;
    median_factor: number;
    worst_factor: number;
    grades_held_out: number;
    within_remaining_spread: number;
} | undefined;
export declare function planning(grade: string, axis: Axis, all: Grade[], family?: string, exposure?: Exposure, property?: Property, treatment?: Treatment): Estimate;
