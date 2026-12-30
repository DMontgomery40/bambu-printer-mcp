import type { Grade } from "./materials.js";
import type { ServiceRequest } from "./service.js";
declare const measures: readonly ["modulus_mpa", "strength_mpa", "yield_mpa", "break_mpa", "modulus_fraction_of_room", "strength_fraction_of_room"];
type Measure = typeof measures[number];
type Values = Partial<Record<Measure, number>>;
type Point = {
    c: number;
} & Values;
type Series = {
    grade: string;
    source: string;
    axis: "xy" | "z";
    polymer: string;
    mode: "tensile" | "flexure";
    n?: number;
    scatter?: string;
    anneal_c?: number;
    external_control?: Point;
    room_unspecified?: Values;
    points: Point[];
};
type Source = {
    url: string;
    reference: string;
    method: string;
    conditions: string;
    table: string;
    sha256: string;
};
type Table = {
    series: Series[];
    sources: Record<string, Source>;
};
export declare function temperature(q: ServiceRequest, all: Grade[], d?: Table): {
    status: string;
    request: ServiceRequest;
    scope: string;
    available: {
        anneal_c?: number | undefined;
        grade: string;
        study: string;
        axis: "xy" | "z";
        test_mode: "tensile" | "flexure";
    }[];
    next: string;
} | {
    sources: {
        [k: string]: {
            url: string;
            reference: string;
            method: string;
            conditions: string;
            table: string;
        } | {
            sha256: string;
            url: string;
            reference: string;
            method: string;
            conditions: string;
            table: string;
        };
    };
    rows: {
        leave_one_temperature_out?: {
            [k: string]: {
                levels: number;
                mean_abs_pct: number;
                max_abs_pct: number;
            };
        } | undefined;
        uniform_tension?: {
            limit: string;
            axial_stiffness_withheld?: string | undefined;
            axial_stiffness_n_mm?: number | undefined;
            governing_stiffness_c?: number | undefined;
            nominal_yield_n?: number | undefined;
            governing_yield_c?: number | undefined;
            nominal_peak_n?: number | undefined;
            governing_peak_c?: number | undefined;
            area_mm2: number;
        } | undefined;
        governing_c?: {
            [k: string]: number | undefined;
        } | undefined;
        comparison_basis?: string | undefined;
        interval?: {
            basis: string;
            extrema: undefined;
            from_c: number;
            through_c: number;
        } | {
            basis: string;
            temperatures_c: number[];
            extrema: Record<string, {
                min: number;
                at_min_c: number;
                max: number;
                at_max_c: number;
            }>;
            limit: string;
            from_c: number;
            through_c: number;
        } | undefined;
        next?: string | undefined;
        nearby_room_result?: {
            basis: string;
            values: Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
            note: string;
            offset_c?: undefined;
        } | {
            basis: string;
            values: Point;
            offset_c: number;
            note: string;
        } | undefined;
        reference_sensitivity?: {
            sensitivity_travel_mm?: number | undefined;
            governing_travel_c?: number | undefined;
            travel_scope?: string | undefined;
            compliance_multiplier?: number | undefined;
            relative_to_reference?: Record<string, number> | undefined;
            basis: string;
            values: Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
            note: string;
            offset_c?: undefined;
        } | {
            sensitivity_travel_mm?: number | undefined;
            governing_travel_c?: number | undefined;
            travel_scope?: string | undefined;
            compliance_multiplier?: number | undefined;
            relative_to_reference?: Record<string, number> | undefined;
            basis: string;
            values: Point;
            offset_c: number;
            note: string;
        } | undefined;
        sensitivity_travel_mm?: number | undefined;
        governing_travel_c?: number | undefined;
        travel_scope?: string | undefined;
        compliance_multiplier?: number | undefined;
        relative_to_reference?: Record<string, number> | undefined;
        at_reference?: {
            basis: string;
            values: Point;
            c?: undefined;
            bracket?: undefined;
            limitation?: undefined;
        } | {
            basis: string;
            c: number;
            values?: undefined;
            bracket?: undefined;
            limitation?: undefined;
        } | {
            basis: string;
            values: Point;
            bracket: Point[];
            limitation: string;
            c?: undefined;
        } | undefined;
        at_temperature?: {
            basis: string;
            values: Point;
            c?: undefined;
            bracket?: undefined;
            limitation?: undefined;
        } | {
            basis: string;
            c: number;
            values?: undefined;
            bracket?: undefined;
            limitation?: undefined;
        } | {
            basis: string;
            values: Point;
            bracket: Point[];
            limitation: string;
            c?: undefined;
        } | undefined;
        points?: Point[] | undefined;
        temperatures_c: number[];
        grade: string;
        source: string;
        axis: "xy" | "z";
        polymer: string;
        mode: "tensile" | "flexure";
        n?: number;
        scatter?: string;
        anneal_c?: number;
        external_control?: Point;
        room_unspecified?: Values;
    }[];
    next_offset?: number | undefined;
    total: number;
    annealed_available?: number | undefined;
    anneal_options_c?: (number | undefined)[] | undefined;
    match: string;
    request: ServiceRequest;
    scope: string;
    limits?: string[] | undefined;
    status: string;
    available?: undefined;
    next?: undefined;
};
export {};
