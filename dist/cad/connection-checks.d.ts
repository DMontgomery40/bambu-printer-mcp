import { type Coupling } from "./coupling.js";
type Finding = {
    requirement: string;
    status: string;
    says: string;
    unverified_capacity?: boolean;
    fix?: string;
};
type Assembly = {
    name: string;
    between: [string, string];
    by: string;
    postprocess_note?: string;
};
type SeatInfo = {
    body: string;
    host: string;
    facing: string;
    access: string;
    method?: string;
    diameter_mm?: number;
    thickness_mm?: number;
    radial_allowance_mm?: [number, number];
    axial_play_mm?: number;
    away_mm?: number;
    floor_retention_mm?: number;
    thickness_tolerance_mm?: number;
    install_note?: string;
};
type Magnetic = Assembly & {
    gap_limits_mm?: [number, number];
    layout: Coupling;
    support_mm: [number, number][];
    plane_mm?: number;
    plane_limits_mm?: [number, number];
    seats: SeatInfo[];
    demand: {
        bearing?: string;
        withdrawal_gravity_n?: number;
        gravity_n: number[];
        moment_nmm: number[];
        shock_n: number;
        arm_mm: number[];
        mass_centre_mm?: number[];
        moving: string[];
    };
    rated_c?: number;
    service_c?: number;
    opening_n?: number;
    release_max_n?: number;
    release_mm?: number;
    release?: {
        distance_mm?: number;
        end_gap_mm?: number;
        sampled_only?: boolean;
        largest_unresolved_interval_mm?: number;
    };
    install_note?: string;
    grade_basis?: "confirmed" | "sensitivity";
    illustrative_grade?: string;
    tangent_n?: number;
    mu?: number;
    factor?: number;
    response?: ReturnType<typeof evaluateConnection>;
};
type Checked = {
    ready?: boolean;
    purpose?: {
        connections?: (Assembly | Magnetic)[];
        requirements: Finding[];
        blocked: string[];
        ready: boolean;
        not_checked: string[];
    };
};
declare function evaluateConnection(row: Magnetic, companionKinds?: string[]): {
    scenarios: {
        required_mu: number | undefined;
        free_twist_nmm: number;
        tangent_n: number;
        edge_mm?: number | undefined;
        edge_margin_nmm?: number | undefined;
        edge_shock_nmm?: number | undefined;
        reaction_n: number;
        strength_case?: string | undefined;
        gap_mm: number;
        br_t: number;
        twist_nmm: number;
    }[];
    half_turn_pull_n: number | undefined;
    registration: string;
    issues: string[];
    notes: string[];
    release_travel?: {
        distance_mm: number;
        pull_n: [number, number];
        seat_pull_n: [number, number];
        sampled_peak_pull_n: number;
        at_mm: number;
        sampled_effort_n: number;
        positions: number;
    } | undefined;
    basis: string;
    pull_n: number[];
    gap_mm: [number, number];
    opening_demand_n: number;
    shear_n: number;
    twist_nmm: number;
    free_twist_nmm: number;
    required_mu: number;
    modes: {
        tensile: string;
        peel: "fail" | "pass" | "not_modelled";
        slip: "fail" | "pass" | "not_modelled" | "needs_friction";
    };
};
/** Resolve after the isolated inspector measures use(), and before the
 * design can be selected as final. Use the same solver as question mode. */
export declare function resolveConnections(output: Checked): void;
export {};
