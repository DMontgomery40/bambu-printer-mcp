/** Directional stiffness scenarios for a straight printed bar, mm, N and MPa.
 * Keep apparent flexural measurements distinct from tensile and shear constants.
 */
import type { Axis } from "./materials.js";
import type { Exposure, Treatment } from "./estimate.js";
type Range = [number, number];
type RecordSource = {
    source: string;
    conditions: string;
    exposure?: Exposure;
    treatment?: Treatment;
};
export type Printed = {
    infill_percent: number;
    pattern?: string;
    nozzle_mm?: number;
    wall_mm?: number;
    top_mm?: number;
    bottom_mm?: number;
    wall_loops?: number;
    outer_line_width_mm?: number;
    inner_line_width_mm?: number;
    top_layers?: number;
    bottom_layers?: number;
    layer_height_mm?: number;
    first_layer_height_mm?: number;
    measured_core?: RecordSource & {
        fraction: number;
    };
    dense_control?: RecordSource & {
        modulus_mpa: Range;
    };
    shear?: RecordSource & {
        rigidity_n: Range;
    };
};
export type MeasuredSection = RecordSource & {
    ei_n_mm2: Range;
    kga_n?: Range;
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
};
export type PrintedLoad = {
    span_mm: number;
    width_mm: number;
    thickness_mm: number;
    axis: Axis;
    grade: string;
    force_n?: number;
    fixture?: "cantilever" | "three_point";
    printed?: Printed;
    travel_limit_mm?: number;
    family?: string;
    exposure?: Exposure;
    treatment?: Treatment;
    measured_section?: MeasuredSection;
};
type Control = RecordSource & {
    status: "dense_control";
    grade: string;
    axis: Axis;
    modulus_mpa: number;
    low: number;
    high: number;
};
export declare function denseControl(q: PrintedLoad): Control | undefined;
export declare function printedSection(p: Printed, axis: Axis, b: number, h: number): {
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
    measured_core?: (RecordSource & {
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
type SectionData = {
    low: number;
    high: number;
    modulus_mpa: number;
    conditioning?: string;
    room_humidity?: string;
    evidence?: {
        basis?: string;
        room_humidity?: string;
        coverage?: string;
        polymer?: string;
        representative_conditioning?: string;
    };
};
export declare function shearRatio(q: {
    axis: Axis;
    grade: string;
    family?: string;
}, polymer?: string): Range;
/** Inverse design when the grade has no matching flexural measurement.
 * k = F/delta is a fixture-level requirement, including contact and shear.
 * Do not turn a tensile, DMA or molded reference into a bending prediction. */
export declare function sectionDemand(q: PrintedLoad): {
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
        measured_core?: (RecordSource & {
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
        measured_core?: (RecordSource & {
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
    shear: RecordSource & {
        rigidity_n: Range;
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
        measured_core?: (RecordSource & {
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
        measured_core?: (RecordSource & {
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
export declare function measuredBeam(q: PrintedLoad, c: MeasuredSection): {
    status: "unknown";
    next: string;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    force_at_travel_n: Range;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    bending_only_force_n: Range;
    next: string;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    force_at_travel_n: Range;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    bending_only_force_n: Range;
    next: string;
    status: "estimate";
    travel_mm: (number | undefined)[];
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    shear_mm?: Range | undefined;
    travel_mm?: number[] | undefined;
    status: "estimate";
    force_n: number;
    bending_range_mm: Range;
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
    shear_mm?: Range | undefined;
    travel_mm?: number[] | undefined;
    status: "estimate";
    force_n: number;
    bending_range_mm: Range;
    method?: string | undefined;
    scope?: string | undefined;
    assumption?: string | undefined;
    condition_review?: string[] | undefined;
    limits: string;
    bending_stiffness_n_mm: Range;
    rigidity_range_n_mm2: Range;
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
        ei_n_mm2: Range;
        kga_n?: Range;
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
};
export declare function printedBeam<T extends SectionData>(q: PrintedLoad, stock: T, layers?: {
    skin: SectionData;
    core: SectionData;
    shear: Range;
}): {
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear: RecordSource & {
        rigidity_n: Range;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear_scenario: {
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear_scenario: {
        g_over_e: Range;
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear: RecordSource & {
        rigidity_n: Range;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear_scenario: {
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
} | {
    scenario_force_n: number[] | null[];
    basis: string;
    nominal_skin_stress_mpa: number;
    nominal_skin_stress_range_mpa: Range;
    travel_mm: (number | undefined)[];
    force_at_travel_n: Range;
    limits: string;
    shear_scenario: {
        g_over_e: Range;
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: RecordSource & {
        rigidity_n: Range;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: Range;
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear: RecordSource & {
        rigidity_n: Range;
    };
    finite_rotation?: {
        status: string;
        bounds: {
            force_n: number;
            travel_mm: number;
            shear_mm: number;
            root_strain: number;
        }[];
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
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
    travel_mm: Range;
    core_sensitivity_mm: (number | null)[];
    sensitivity_mm?: Range | undefined;
    components: {
        travel_mm: number;
        bending_mm: number;
        shear_mm: number;
    }[];
    bending_range_mm: number[];
    outer_strain_range?: Range | undefined;
    nominal_skin_stress_range_mpa?: number[] | undefined;
    bending_only_mm?: number | undefined;
    outer_strain?: number | undefined;
    nominal_skin_stress_mpa?: number | undefined;
    limits: string;
    shear_scenario: {
        g_over_e: Range;
        kga_n: Range;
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
        force_n: Range;
        travel_mm: Range;
        max_root_strain: number;
        limits: string;
    } | undefined;
    status: "estimate";
    rigidity_n_mm2: number;
    rigidity_range_n_mm2: Range;
    stiffness_n_mm: Range;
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
        measured_core?: (RecordSource & {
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
    evidence: T[];
};
export {};
