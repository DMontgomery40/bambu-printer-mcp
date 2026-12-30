import { fit } from "./mechanics.js";
type Range = [number, number];
export declare function sliding(q: {
    pin?: string;
    disc?: string;
    speed_mm_s?: number;
    fixture?: "original" | "revised";
}): {
    author: string;
    source: string;
    license: string;
    changes: string;
    method: string;
    grades: string[];
    speeds_mm_s: number[];
    status: string;
} | {
    next: string;
    pin: string;
    disc: string;
    speed_mm_s: number;
    fixture: "original" | "revised";
    samples: {
        id: string;
        mu: number;
        mount_issue: boolean;
    }[];
    omitted_ids: string[];
    revised_available: boolean;
    fixtures_at_speed: ("original" | "revised")[];
    author: string;
    source: string;
    license: string;
    changes: string;
    method: string;
    grades: string[];
    speeds_mm_s: number[];
    status: string;
} | {
    kinetic_mu: number;
    observed_range: number[];
    count: number;
    limits: string;
    pin: string;
    disc: string;
    speed_mm_s: number;
    fixture: "original" | "revised";
    samples: {
        id: string;
        mu: number;
        mount_issue: boolean;
    }[];
    omitted_ids: string[];
    revised_available: boolean;
    fixtures_at_speed: ("original" | "revised")[];
    author: string;
    source: string;
    license: string;
    changes: string;
    method: string;
    grades: string[];
    speeds_mm_s: number[];
    status: string;
};
type Restraint = {
    source: string;
    conditions: string;
    grade: string;
    counterface: string;
    fit: Parameters<typeof fit>[0];
    left_n_per_mm: Range;
    right_n_per_mm: Range;
    static_mu?: Range;
    residual_force_fraction?: Range;
    demand_n: Range;
    travel_limit_mm?: number;
};
/** Parallel jaws, free centering, no bending moment or external normal force. Two effective normal
 * springs in series. Total available static friction is the sum at their two contacts.
 */
export declare function contact(q: Restraint): {
    next: string;
    grade: string;
    counterface: string;
    source: string;
    conditions: string;
    fit: {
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
    demand_n: Range;
    total_closure_mm: Range;
    worst_single_jaw_travel_mm: number;
    time_basis: string;
    limits: string;
    status: string;
} | {
    next: string;
    normal_per_face_n: number[];
    required_static_mu_for_worst_case: number | null;
    grade: string;
    counterface: string;
    source: string;
    conditions: string;
    fit: {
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
    demand_n: Range;
    total_closure_mm: Range;
    worst_single_jaw_travel_mm: number;
    time_basis: string;
    limits: string;
    status: string;
} | {
    friction_capacity_n: number[];
    margin_n: number[];
    outcome: string;
    mechanism: string;
    normal_per_face_n: number[];
    required_static_mu_for_worst_case: number | null;
    grade: string;
    counterface: string;
    source: string;
    conditions: string;
    fit: {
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
    demand_n: Range;
    total_closure_mm: Range;
    worst_single_jaw_travel_mm: number;
    time_basis: string;
    limits: string;
    status: string;
};
export {};
