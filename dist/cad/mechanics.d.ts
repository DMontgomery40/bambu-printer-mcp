/** Bounded analytical screens and paired measurements. mm, N, s, MPa (= N/mm²).
 * Deliberately separate evidence for fit, friction, elastic motion and transfer.
 * None of these results certifies part strength or authorizes a print.
 */
import { type PrintedLoad } from "./printed-section.js";
import type { Exposure, Treatment } from "./estimate.js";
import type { Axis, Grade } from "./materials.js";
type Range = [number, number];
type Section = {
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
};
type Stock = {
    exposure?: Exposure;
    treatment?: Treatment;
    grade: string;
    family?: string;
    axis: Axis;
    sheet_sha256?: string;
};
type Trace = {
    source: string;
    conditions: string;
};
type Resolver = (grade: string) => Grade | undefined;
type Plan = (grade: string, axis: Axis, family?: string, exposure?: Exposure, treatment?: Treatment, property?: "flexural_modulus_mpa" | "tensile_modulus_mpa") => ReturnType<typeof import("./estimate.js").planning>;
export declare function beam(q: PrintedLoad & Stock & {
    core?: Stock & {
        thickness_mm: number;
    };
}, resolve: Resolver, plan: Plan): {
    force_at_travel_n: [number, number];
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    bending_only_force_n: [number, number];
    next: string;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    force_at_travel_n: [number, number];
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    bending_only_force_n: [number, number];
    next: string;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    comparison?: {
        optional_test?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm?: [number, number] | undefined;
    travel_mm?: number[] | undefined;
    status: "estimate";
    force_n: number;
    bending_range_mm: [number, number];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    comparison?: {
        optional_test?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm?: [number, number] | undefined;
    travel_mm?: number[] | undefined;
    status: "estimate";
    force_n: number;
    bending_range_mm: [number, number];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: [number, number];
    rigidity_range_n_mm2: [number, number];
    max_effective_shear_strain?: number | undefined;
    max_bending_strain: number;
    grade: string;
    axis: Axis;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    fixture: "cantilever" | "three_point";
    evidence: {
        status: "measured_section";
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
        ei_n_mm2: [number, number];
        kga_n?: [number, number];
        test?: {
            fixture: "three_point";
            spans_mm: number[];
            force_n: number;
            dwell_s: number;
            record_id: string;
        };
        width_mm: number;
        thickness_mm: number;
        axis: Axis;
    }[];
} | {
    status: "unknown";
    next: string;
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: [number, number];
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    tensile_small_strain_scenario: {
        mode: "force_n" | "travel_limit_mm";
        force_n: number[];
        travel_mm: number[];
        max_root_strain: number;
        tip_rotation_deg: Range;
        limits: string;
        conditioning?: string | undefined;
        sheet_sha256?: string | undefined;
        url?: string | undefined;
        status: "sensitivity_scenario";
        basis: "initial_tensile_modulus_elastica";
        grade: string;
        axis: Axis;
        exposure: Exposure;
        treatment: string;
        method: string;
        modulus_mpa: Range;
    };
    status: "unknown";
    next: string;
} | {
    tensile_small_strain_scenario?: {
        mode: "force_n" | "travel_limit_mm";
        force_n: number[];
        travel_mm: number[];
        max_root_strain: number;
        tip_rotation_deg: Range;
        limits: string;
        conditioning?: string | undefined;
        sheet_sha256?: string | undefined;
        url?: string | undefined;
        status: "sensitivity_scenario";
        basis: "initial_tensile_modulus_elastica";
        grade: string;
        axis: Axis;
        exposure: Exposure;
        treatment: string;
        method: string;
        modulus_mpa: Range;
    } | undefined;
    requirements: {
        limits: string;
        minimum_secant_n_per_mm?: number | undefined;
        travel_limit_mm?: number | undefined;
        force_n?: number | undefined;
        moment_n_mm?: number | undefined;
        condition_review?: string[] | undefined;
        fixture: "cantilever" | "three_point";
        span_mm: number;
        width_mm: number;
        thickness_mm: number;
        grade: string;
        axis: Axis;
        printed: {
            check?: string | undefined;
            assumptions?: string[] | undefined;
            profile_note?: string | undefined;
            orientation?: string | undefined;
            solid_by_shell?: boolean | undefined;
            gross_i_mm4: number;
            effective_i_mm4: number;
            neutral_axis_mm: number;
            relative_ei: number;
            relative_mass: number;
            shear_area_mm2: number;
            scenarios: {
                shell: number;
                quadratic: number;
                linear: number;
            };
            pattern?: string | undefined;
            measured_core?: ({
                source: string;
                conditions: string;
                exposure?: Exposure;
                treatment?: Treatment;
            } & {
                fraction: number;
            }) | undefined;
            nominal_relative_ei?: number | undefined;
            core_basis?: string | undefined;
            basis: string;
            skins_mm: {
                wall: number;
                top: number;
                bottom: number;
            };
            axis: Axis;
            infill_percent: number;
        };
    } | {
        limits: string;
        shear_excluded: string[];
        alternative_controls_mpa?: {
            shell: number | null;
            linear: number;
        } | undefined;
        bending_only_ei_n_mm2: number;
        bending_only_control_mpa: number;
        minimum_secant_n_per_mm?: number | undefined;
        travel_limit_mm?: number | undefined;
        force_n?: number | undefined;
        moment_n_mm?: number | undefined;
        condition_review?: string[] | undefined;
        fixture: "cantilever" | "three_point";
        span_mm: number;
        width_mm: number;
        thickness_mm: number;
        grade: string;
        axis: Axis;
        printed: {
            check?: string | undefined;
            assumptions?: string[] | undefined;
            profile_note?: string | undefined;
            orientation?: string | undefined;
            solid_by_shell?: boolean | undefined;
            gross_i_mm4: number;
            effective_i_mm4: number;
            neutral_axis_mm: number;
            relative_ei: number;
            relative_mass: number;
            shear_area_mm2: number;
            scenarios: {
                shell: number;
                quadratic: number;
                linear: number;
            };
            pattern?: string | undefined;
            measured_core?: ({
                source: string;
                conditions: string;
                exposure?: Exposure;
                treatment?: Treatment;
            } & {
                fraction: number;
            }) | undefined;
            nominal_relative_ei?: number | undefined;
            core_basis?: string | undefined;
            basis: string;
            skins_mm: {
                wall: number;
                top: number;
                bottom: number;
            };
            axis: Axis;
            infill_percent: number;
        };
    } | {
        limits: string;
        shear: {
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            rigidity_n: [number, number];
        };
        with_shear_control_mpa: (number | null)[];
        note: string;
        alternative_controls_mpa?: {
            shell: number | null;
            linear: number;
        } | undefined;
        bending_only_ei_n_mm2: number;
        bending_only_control_mpa: number;
        minimum_secant_n_per_mm?: number | undefined;
        travel_limit_mm?: number | undefined;
        force_n?: number | undefined;
        moment_n_mm?: number | undefined;
        condition_review?: string[] | undefined;
        fixture: "cantilever" | "three_point";
        span_mm: number;
        width_mm: number;
        thickness_mm: number;
        grade: string;
        axis: Axis;
        printed: {
            check?: string | undefined;
            assumptions?: string[] | undefined;
            profile_note?: string | undefined;
            orientation?: string | undefined;
            solid_by_shell?: boolean | undefined;
            gross_i_mm4: number;
            effective_i_mm4: number;
            neutral_axis_mm: number;
            relative_ei: number;
            relative_mass: number;
            shear_area_mm2: number;
            scenarios: {
                shell: number;
                quadratic: number;
                linear: number;
            };
            pattern?: string | undefined;
            measured_core?: ({
                source: string;
                conditions: string;
                exposure?: Exposure;
                treatment?: Treatment;
            } & {
                fraction: number;
            }) | undefined;
            nominal_relative_ei?: number | undefined;
            core_basis?: string | undefined;
            basis: string;
            skins_mm: {
                wall: number;
                top: number;
                bottom: number;
            };
            axis: Axis;
            infill_percent: number;
        };
    } | {
        limits: string;
        assumed_g_over_e: number[];
        with_shear_control_mpa: number[];
        note: string;
        alternative_controls_mpa?: {
            shell: number | null;
            linear: number;
        } | undefined;
        bending_only_ei_n_mm2: number;
        bending_only_control_mpa: number;
        minimum_secant_n_per_mm?: number | undefined;
        travel_limit_mm?: number | undefined;
        force_n?: number | undefined;
        moment_n_mm?: number | undefined;
        condition_review?: string[] | undefined;
        fixture: "cantilever" | "three_point";
        span_mm: number;
        width_mm: number;
        thickness_mm: number;
        grade: string;
        axis: Axis;
        printed: {
            check?: string | undefined;
            assumptions?: string[] | undefined;
            profile_note?: string | undefined;
            orientation?: string | undefined;
            solid_by_shell?: boolean | undefined;
            gross_i_mm4: number;
            effective_i_mm4: number;
            neutral_axis_mm: number;
            relative_ei: number;
            relative_mass: number;
            shear_area_mm2: number;
            scenarios: {
                shell: number;
                quadratic: number;
                linear: number;
            };
            pattern?: string | undefined;
            measured_core?: ({
                source: string;
                conditions: string;
                exposure?: Exposure;
                treatment?: Treatment;
            } & {
                fraction: number;
            }) | undefined;
            nominal_relative_ei?: number | undefined;
            core_basis?: string | undefined;
            basis: string;
            skins_mm: {
                wall: number;
                top: number;
                bottom: number;
            };
            axis: Axis;
            infill_percent: number;
        };
    };
    optional_test: "section";
    status: "unknown";
    next: string;
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    status: "reference";
    prediction_status: "estimate";
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
} | {
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    status: "unknown";
    next: string;
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    status: "unknown";
    next: string;
    optional_test: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa: number[];
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    travel_mm: (number | undefined)[];
    force_at_travel_n: [number, number];
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end: string;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: {
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        rigidity_n: [number, number];
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: [number, number];
        basis: string;
        g_over_e?: undefined;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
} | {
    interface: string;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    core_stress_range_mpa?: number[] | undefined;
    evidence: (({
        source: string;
        conditions: string;
        exposure?: Exposure;
        treatment?: Treatment;
    } & {
        status: "dense_control";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
    }) | {
        status: "estimate";
        grade: string;
        axis: Axis;
        low: number;
        high: number;
        coverage: "multiple_formulations" | "single_point" | "one_formulation" | undefined;
        modulus_mpa: number;
        evidence: import("./estimate.js").Estimate;
    } | {
        note?: string | undefined;
        exposure: Exposure;
        room_humidity?: "not_measured" | undefined;
        status: "reference";
        grade: string;
        axis: Axis;
        modulus_mpa: number;
        low: number;
        high: number;
        url: string;
        sheet_sha256: string;
        conditioning: string;
        treatment: string;
    })[];
    max_layer_shear_strain: number;
    core_thickness_mm: number;
    core_inertia_fraction: number;
    comparison?: {
        basis: string;
        sizing_basis?: string | undefined;
        width_at_limit_mm?: number[] | undefined;
        minimum_bending_modulus_mpa?: number | undefined;
        required_ei_n_mm2?: number | undefined;
        optional_test?: string | undefined;
        reason?: string | undefined;
        humidity?: string | undefined;
        limit_mm: number;
        relation: string;
    } | undefined;
    shear_mm: number[];
    travel_mm: [number, number];
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: [number, number] | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: [number, number] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: [number, number];
        kga_n: [number, number];
        basis: string;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: [number, number];
        travel_mm: [number, number];
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: [number, number];
    stiffness_n_mm: [number, number];
    model_check?: string | undefined;
    open_end?: undefined;
    sensitivity: string;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    force_n?: number | undefined;
    humidity?: string | undefined;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point";
    printed: {
        check?: string | undefined;
        assumptions?: string[] | undefined;
        profile_note?: string | undefined;
        orientation?: string | undefined;
        solid_by_shell?: boolean | undefined;
        gross_i_mm4: number;
        effective_i_mm4: number;
        neutral_axis_mm: number;
        relative_ei: number;
        relative_mass: number;
        shear_area_mm2: number;
        scenarios: {
            shell: number;
            quadratic: number;
            linear: number;
        };
        pattern?: string | undefined;
        measured_core?: ({
            source: string;
            conditions: string;
            exposure?: Exposure;
            treatment?: Treatment;
        } & {
            fraction: number;
        }) | undefined;
        nominal_relative_ei?: number | undefined;
        core_basis?: string | undefined;
        basis: string;
        skins_mm: {
            wall: number;
            top: number;
            bottom: number;
        };
        axis: Axis;
        infill_percent: number;
    };
};
export declare function coupon(q: Section & Trace & {
    grade: string;
    mass_g: number;
    deflection_mm: Range;
}): {
    force_n: number;
    stiffness_n_mm: number[];
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    source: string;
    conditions: string;
    provenance: string;
    grade: string;
    status: "unknown";
    next: string;
} | {
    apparent_ei_n_mm2: Range;
    apparent_flexural_mpa: number[];
    limits: string;
    force_n: number;
    stiffness_n_mm: number[];
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    source: string;
    conditions: string;
    provenance: string;
    grade: string;
    status: string;
};
export declare function transfer(q: Section & Trace & {
    mass_g: number;
    grade_a: string;
    grade_b: string;
    a_mm: Range;
    b_mm: Range;
    c_mm?: Range;
    d_mm?: Range;
}): {
    status: "unknown";
    next: string;
} | {
    force_n: number;
    grade_a: string;
    grade_b: string;
    a_mm: Range;
    b_mm: Range;
    c_b_skins: {
        predicted_mm: number[];
        observed_mm?: undefined;
        comparison?: undefined;
        with_shear_scenario_mm?: undefined;
        scenario?: undefined;
    } | {
        predicted_mm: number[];
        observed_mm: Range;
        comparison: string;
        with_shear_scenario_mm: number[] | undefined;
        scenario: string;
    };
    d_a_skins: {
        predicted_mm: number[];
        observed_mm?: undefined;
        comparison?: undefined;
        with_shear_scenario_mm?: undefined;
        scenario?: undefined;
    } | {
        predicted_mm: number[];
        observed_mm: Range;
        comparison: string;
        with_shear_scenario_mm: number[] | undefined;
        scenario: string;
    };
    limits: string;
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    source: string;
    conditions: string;
    provenance: string;
    status: string;
};
export declare function fit(q: {
    opening_mm: number;
    insert_mm: number;
    opening_error_mm: Range;
    insert_error_mm: Range;
    source: string;
    thermal?: {
        shared_coefficient?: boolean;
        delta_c: number;
        opening_ppm_per_c: Range;
        insert_ppm_per_c: Range;
        source: string;
    };
}): {
    regime: string;
    limits: string;
    thermal?: {
        shared_coefficient?: boolean;
        delta_c: number;
        opening_ppm_per_c: Range;
        insert_ppm_per_c: Range;
        source: string;
    } | undefined;
    status: string;
    source: string;
    nominal_mm: number;
    clearance_mm: number[];
    numerical_roundoff_mm: number;
};
export declare function friction(q: Trace & {
    grade: string;
    counterface: string;
    normal_n: Range;
    static_tilt_deg?: number[];
    kinetic_pull_n?: number[];
    test_normal_n?: number;
    demand_n?: number;
}): {
    limits: string;
    demand_n?: number | undefined;
    comparison?: string | undefined;
    grade: string;
    counterface: string;
    kind: string;
    observed_mu: number[];
    normal_n: Range;
    friction_n: number[];
    source: string;
    conditions: string;
    provenance: string;
    status: string;
};
export declare function curve(q: Trace & {
    grade: string;
    kind: "creep" | "relaxation" | "loading" | "unloading";
    points: {
        x: number;
        y: number;
    }[];
    at: number;
}): {
    status: "unknown";
    next: string;
} | {
    grade: string;
    kind: "creep" | "relaxation" | "loading" | "unloading";
    at: number;
    bracket: {
        x: number;
        y: number;
    }[];
    interpolation: string;
    x_unit: string;
    y: number;
    y_unit: string;
    limits: string;
    source: string;
    conditions: string;
    provenance: string;
    status: string;
};
export {};
