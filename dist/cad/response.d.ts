/** Cross-section mechanics for a printed strip or prismatic member. Units N, mm, s, MPa.
 * A lamina has uniform properties across its width. Heights start at the first printed face.
 * These are deterministic scenarios. Confidence in the material and process is a separate question.
 */
type Trace = {
    source: string;
    conditions: string;
};
type SheetAxes = {
    along_mpa: number;
    across_mpa: number;
    shear_in_plane_mpa: number;
    nu12: number;
    angle_deg: number;
};
type Layer = {
    grade: string;
    thickness_mm: number;
    width_mm?: number;
    e_mpa?: number;
    axes?: SheetAxes;
    shear_mpa?: number;
    expansion_ppm_k?: number;
    working_strain?: number;
};
type Stack = Trace & {
    span_mm: number;
    width_mm: number;
    layers: Layer[];
    load: "cantilever" | "three_point" | "tension";
    force_n: number;
    force_direction?: "toward_first_face" | "toward_last_face";
    delta_c?: number;
    load_line_mm?: number;
};
/** Rotate the in-plane normal compliance for uniaxial plane stress.
 * Through-height shear needs its own input. A raster angle does not supply G13.
 */
export declare function directionalE(a: SheetAxes): number;
export declare function projectedE(a: Omit<SheetAxes, "angle_deg">, cosSquared: number): number;
export declare function stack(q: Stack): {
    limits: string;
    elongation_at_neutral_axis_mm: number;
    load_line_mm: number;
    eccentricity_mm: number;
    axial_bending_moment_n_mm: number;
    elongation_at_load_line_mm: number;
    load_assumption: string;
    basis: string;
    span_mm: number;
    force_n: number;
    load: "tension" | "cantilever" | "three_point";
    height_mm: number;
    neutral_axis_from_first_face_mm: number;
    rigidity_n_mm2: number;
    axial_rigidity_n: number;
    free_curvature_per_mm: number;
    free_strain: number;
    layers: {
        working_strain?: number | undefined;
        strain_comparison?: string | undefined;
        strain_at_max_moment: number[];
        stress_mpa_at_max_moment: number[];
        max_abs_strain: number;
        max_shear_strain?: number | undefined;
        max_shear_mpa?: number | undefined;
        grade: string;
        bottom_mm: number;
        top_mm: number;
        width_mm: number;
        e_mpa: number;
    }[];
    flags: string[];
    source: string;
    conditions: string;
    status: string;
} | {
    limits: string;
    nominal_max_shear_mpa: number;
    interfaces: {
        at_mm: number;
        shear_mpa: number;
    }[];
    total_mm?: number | undefined;
    shear_mm?: number | undefined;
    shear_compliance_per_n?: number | undefined;
    max_shear_strain?: number | undefined;
    force_direction: "toward_first_face" | "toward_last_face";
    signed_moment_n_mm: number;
    convention: string;
    peak_moment_n_mm: number;
    peak_shear_force_n: number;
    bending_mm: number;
    thermal_bow_mm: number;
    basis: string;
    span_mm: number;
    force_n: number;
    load: "tension" | "cantilever" | "three_point";
    height_mm: number;
    neutral_axis_from_first_face_mm: number;
    rigidity_n_mm2: number;
    axial_rigidity_n: number;
    free_curvature_per_mm: number;
    free_strain: number;
    layers: {
        working_strain?: number | undefined;
        strain_comparison?: string | undefined;
        strain_at_max_moment: number[];
        stress_mpa_at_max_moment: number[];
        max_abs_strain: number;
        max_shear_strain?: number | undefined;
        max_shear_mpa?: number | undefined;
        grade: string;
        bottom_mm: number;
        top_mm: number;
        width_mm: number;
        e_mpa: number;
    }[];
    flags: string[];
    source: string;
    conditions: string;
    status: string;
};
export declare function tipResponse(L: number, D: number, K: number, far: number, F?: number, stroke?: number): {
    force_n: number;
    travel_mm: number;
    shear_mm: number;
    projected_length_mm: number;
    tip_rotation_deg: number;
    root_moment_n_mm: number;
    root_strain: number;
    peak_shear_strain: number;
    linear_baseline_mm: number;
    relative_residual: number;
} | undefined;
export declare function elastica(q: Trace & {
    grade: string;
    span_mm: number;
    thickness_mm: number;
    width_mm: number;
    modulus_mpa: [number, number];
    force_n?: number;
    travel_mm?: number;
    working_strain?: number;
}, outerFiberMm?: number): {
    status: "unknown";
    next: string;
} | {
    limits: string;
    working_strain_exceeded?: boolean | undefined;
    grade: string;
    bounds: {
        force_n: number;
        travel_mm: number;
        shear_mm: number;
        projected_length_mm: number;
        tip_rotation_deg: number;
        root_moment_n_mm: number;
        root_strain: number;
        peak_shear_strain: number;
        linear_baseline_mm: number;
        relative_residual: number;
        e_mpa: number;
    }[];
    force_n: number[];
    travel_mm: number[];
    max_root_strain: number;
    source: string;
    conditions: string;
    status: string;
};
/** Step creep and stress relaxation at constant temperature. A tabulated kernel avoids
 * silently inventing a lifetime. Use Boltzmann superposition only under declared linearity.
 */
type Hold = Trace & {
    grade: string;
    kind: "creep" | "relaxation";
    reference_input: number;
    linear_superposition?: boolean;
    times_s: number[];
    response: number[];
    changes: {
        at_s: number;
        input: number;
    }[];
    evaluate_s: number[];
};
export declare function fractionAtTime(t: number, a: number, b: number): number;
export declare function history(q: Hold): {
    status: "unknown";
    next: string;
} | {
    limits: string;
    unresolved_contact_from_s?: number | undefined;
    first_tensile_check_s?: number | undefined;
    grade: string;
    kind: "creep" | "relaxation";
    input_unit: string;
    response_unit: string;
    samples: ({
        requires_bilateral_history: boolean;
        time_s: number;
        input: number;
        response: number;
    } | {
        unilateral_history_unresolved: boolean;
        time_s: number;
        input: number;
        response: number;
    } | {
        time_s: number;
        input: number;
        response: number;
    })[];
    source: string;
    conditions: string;
    status: string;
};
export {};
