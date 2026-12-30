import type { Grade } from "./materials.js";
type Interval = [number, number];
type Orientation = "along" | "across" | "xy" | "z" | "unspecified";
type Member = {
    grade: string;
    family?: string;
    direction?: Orientation;
    length_mm: number;
    error_mm?: Interval;
};
type Row = {
    polymer: string;
    grade?: string;
    direction: Exclude<Orientation, "unspecified">;
    tested_c: Interval;
    mean_ppm_k: number;
    plus_minus?: number;
    method: string;
    source: string;
};
export declare function expansion(q: {
    from_c: number;
    to_c: number;
    part: Member;
    insert?: Member;
    shared_coefficient?: boolean;
    source?: string;
}, all: Grade[]): {
    status: string;
    from_c: number;
    to_c: number;
    part: {
        grade: string;
        direction: Orientation;
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "unknown";
        available: Row[];
        next: string;
    } | {
        ppm_k: Interval;
        change_mm: Interval;
        length_mm: Interval;
        observations: Row[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: Interval;
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    };
    insert: {
        grade: string;
        direction: Orientation;
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "unknown";
        available: Row[];
        next: string;
    } | {
        ppm_k: Interval;
        change_mm: Interval;
        length_mm: Interval;
        observations: Row[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: Interval;
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    } | undefined;
    limits: string;
} | {
    status: string;
    clearance: {
        before: {
            regime: string;
            limits: string;
            thermal?: {
                shared_coefficient?: boolean;
                delta_c: number;
                opening_ppm_per_c: [number, number];
                insert_ppm_per_c: [number, number];
                source: string;
            } | undefined;
            status: string;
            source: string;
            nominal_mm: number;
            clearance_mm: number[];
            numerical_roundoff_mm: number;
        };
        after: {
            regime: string;
            limits: string;
            thermal?: {
                shared_coefficient?: boolean;
                delta_c: number;
                opening_ppm_per_c: [number, number];
                insert_ppm_per_c: [number, number];
                source: string;
            } | undefined;
            status: string;
            source: string;
            nominal_mm: number;
            clearance_mm: number[];
            numerical_roundoff_mm: number;
        };
        assumption: string;
    };
    from_c: number;
    to_c: number;
    part: {
        grade: string;
        direction: Orientation;
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "unknown";
        available: Row[];
        next: string;
    } | {
        ppm_k: Interval;
        change_mm: Interval;
        length_mm: Interval;
        observations: Row[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: Interval;
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    };
    insert: {
        grade: string;
        direction: Orientation;
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "unknown";
        available: Row[];
        next: string;
    } | {
        ppm_k: Interval;
        change_mm: Interval;
        length_mm: Interval;
        observations: Row[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: Interval;
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: Orientation;
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    } | undefined;
    limits: string;
};
export {};
