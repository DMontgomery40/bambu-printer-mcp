import { type ServiceRequest } from "./service.js";
import { type Intent } from "../slicer/process-plan.js";
import { designDecision } from "./decision.js";
import { type GaugeTarget } from "./fit-gauge.js";
type Estimate = {
    value: number;
    plus_minus?: number;
};
export type Axis = "xy" | "edge" | "z";
type Properties = {
    flexural_modulus_mpa?: Estimate;
    flexural_strength_mpa?: Estimate;
    tensile_modulus_mpa?: Estimate;
};
export type Sheet = Partial<Record<Axis, Properties>> & {
    url: string;
    sha256: string;
    version: string;
    conditioning: string;
    density_g_cm3?: number;
    caution?: string;
};
export type Grade = {
    grade: string;
    id: string;
    polymer: string;
    role: "standard" | "flexible" | "foam" | "filled" | "support";
    diameter_mm: number;
    nozzles_mm: number[];
    profile_density_g_cm3: number;
    nominal_shore?: {
        scale: "A" | "D";
        value: number;
    };
    reference?: Sheet;
    alternate_reference?: Sheet;
};
import { type Treatment, type Property, type Exposure } from "./estimate.js";
export declare function resolveGrade(grade: string): Grade | undefined;
type SavedResponse = {
    test: string;
    conditions: string;
    summary: string;
    partner?: string;
    position?: "A" | "B";
    source?: string;
    recordId?: string;
    setup?: Record<string, string>;
    geometry?: string;
    regime?: string;
    reusable?: boolean;
    trace?: number[][];
    referenceInput?: number;
    metrics?: import("./measurement-range.js").Metric[];
    errorSpec?: import("./measurement-range.js").ErrorSpec;
    otherRuns?: SavedResponse[];
};
type LibraryTool = {
    diameterMm?: number;
    availability?: string;
    label?: string;
};
export declare const materialsInput: {
    type: "object";
    properties: {
        help: {
            type: string;
            enum: string[];
            description: string;
        };
        compatibility: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        screen: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        architecture: {
            properties: {
                loaded: {
                    type: string;
                    items: {
                        type: "object";
                        properties: Record<string, unknown>;
                        required: string[];
                        additionalProperties: boolean;
                    };
                    maxItems: number;
                };
                sparesOnHand: {
                    type: string;
                    items: {
                        type: "object";
                        properties: Record<string, unknown>;
                        required: string[];
                        additionalProperties: boolean;
                    };
                    maxItems: number;
                };
                members: {
                    type: string;
                    items: {
                        type: string;
                        minLength: number;
                        maxLength: number;
                    };
                    minItems: number;
                    maxItems: number;
                    uniqueItems: boolean;
                };
                functions: {
                    type: string;
                    items: {
                        type: string;
                        enum: readonly string[];
                    };
                    minItems: number;
                    maxItems: number;
                    uniqueItems: boolean;
                };
                constraints: {
                    type: string;
                    items: {
                        type: string;
                        enum: readonly string[];
                    };
                    minItems: number;
                    maxItems: number;
                    uniqueItems: boolean;
                };
                hardware: {
                    type: string;
                    enum: string[];
                };
                service: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                joint_kind: {
                    type: string;
                    enum: import("./printed-joint-recipes.js").JointKind[];
                    description: string;
                };
                simultaneous_paths: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
            };
            type: string;
            additionalProperties: boolean;
            required: string[];
            description: string;
        };
        coupling: {
            description: string;
            type: string;
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        magnet: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        interface: {
            type: string;
            additionalProperties: boolean;
            required: string[];
            properties: {
                base: {
                    type: string;
                    minLength: number;
                    maxLength: number;
                    pattern: string;
                    description: string;
                };
                next: {
                    type: string;
                    minLength: number;
                    maxLength: number;
                    pattern: string;
                    description: string;
                };
                mode: {
                    type: string;
                    enum: readonly ["support", "tension", "shear", "opening", "all"];
                };
            };
            description: string;
        };
        flexure: {
            description: string;
            type: string;
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        service: {
            type: string;
            additionalProperties: boolean;
            required: string[];
            properties: {
                kind: {
                    type: string;
                    enum: string[];
                };
                grade: {
                    type: string;
                    minLength: number;
                    maxLength: number;
                    pattern: string;
                };
                family: {
                    type: string;
                    minLength: number;
                    maxLength: number;
                    pattern: string;
                };
                study: {
                    description: string;
                    type: string;
                    minLength: number;
                    maxLength: number;
                    pattern: string;
                };
                offset: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                treatment: {
                    type: string;
                    enum: string[];
                };
                temperature_c: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
                through_c: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
                reference_c: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
                anneal_c: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                axis: {
                    type: string;
                    enum: string[];
                };
                test_mode: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                area_mm2: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                days: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                fixture_mass_g: {
                    description: string;
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                initial_travel_mm: {
                    description: string;
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                length_mm: {
                    description: string;
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                metric: {
                    type: string;
                    enum: string[];
                };
                regime: {
                    type: string;
                    enum: string[];
                };
                mode: {
                    type: string;
                    enum: string[];
                };
                min_mpa: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
                max_mpa: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                print_angle_deg: {
                    type: string;
                    enum: number[];
                    description: string;
                };
                amplitude_mpa: {
                    description: string;
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                stress_ratio: {
                    type: string;
                    minimum: number;
                    exclusiveMaximum: number;
                    description: string;
                };
                frequency_hz: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                target_cycles: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                nozzle_mm: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                print_speed_mm_s: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                nozzle_c: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                detail: {
                    type: string;
                };
            };
            description: string;
        };
        expansion: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        stock: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        tension: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        sliding: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        contact: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        process: {
            type: "object";
            additionalProperties: boolean;
            required: string[];
            properties: {
                goals: {
                    type: string;
                    items: {
                        type: string;
                        enum: string[];
                    };
                    minItems: number;
                    maxItems: number;
                    uniqueItems: boolean;
                };
                direction_deg: {
                    type: string;
                    minimum: number;
                    maximum: number;
                    description: string;
                };
                trial: {
                    type: string;
                    enum: string[];
                    description: string;
                };
                clear_slots: {
                    type: string;
                    items: {
                        type: string;
                        minimum: number;
                        maximum: number;
                    };
                    minItems: number;
                    maxItems: number;
                    uniqueItems: boolean;
                    description: string;
                };
            };
            description: string;
        };
        palette: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        decision: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        section: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        elastica: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        history: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        lab: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        inventory: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        catalog: {
            type: string;
            const: boolean;
            description: string;
        };
        lookup: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        estimate: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        beam: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        coupon: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        transfer: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        fit: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        friction: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
        curve: {
            description: string;
            type: "object";
            properties: Record<string, unknown>;
            required: string[];
            additionalProperties: boolean;
        };
    };
    additionalProperties: boolean;
    maxProperties: number;
    description: string;
};
export declare function cadMaterials(args: unknown, server?: Parameters<typeof designDecision>[1]): Promise<{
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    available_normal_n: number;
    per_site_n: number[];
    steel_allowance_mm?: number | undefined;
    ideal_contact_n?: number[] | undefined;
    br_t: readonly [number, number];
    source: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
    schema: string;
} | {
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    available_normal_n: number;
    per_site_n: number[];
    source: string;
    conditions: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
    schema: string;
} | {
    limits: string[];
    path?: ({
        pose: import("./coupling.js").Pose;
        collision: true;
    } | {
        axial_pull_n?: [number, number] | undefined;
        pull_basis?: string | undefined;
        x_n: number;
        y_n: number;
        pull_n: number;
        mx_nmm: number;
        my_nmm: number;
        yaw_nmm: number;
        collision?: boolean;
        pose: import("./coupling.js").Pose;
    })[] | undefined;
    sampled_peaks?: {
        collision_count?: number | undefined;
        pull_n: number;
        lateral_n: number;
        abs_yaw_nmm: number;
        abs_tilt_nmm: number;
    } | undefined;
    registration: {
        at_equilibrium: boolean;
        planar_response: "constrained-by-geometry";
        rim_mm: number;
        scope: string;
        xy_yaw_stiffness_n_mm?: undefined;
    } | {
        at_equilibrium: boolean;
        planar_response: string;
        rim_mm: number;
        xy_yaw_stiffness_n_mm: number[][];
        scope: string;
    };
    half_turn_collision?: boolean | undefined;
    status: string;
    fixed_count: number;
    moving_count: number;
    assumption: string;
    nominal_br_t: number;
    br_t: [number, number];
    pull_n: [number, number];
    pull_basis: string;
    seat: import("./coupling.js").FieldResult;
    seat_low: import("./coupling.js").FieldResult;
    seat_high: import("./coupling.js").FieldResult;
    half_turn_pull_n: number | undefined;
    schema: string;
} | {
    status: string;
    outside_temperature_rating: boolean;
    limits: string[];
    schema: string;
} | {
    available?: {
        paths: number | undefined;
        flexible: {
            grade: string;
            location: "loaded" | "spare";
            index: number;
            slot: number | undefined;
            strandMm: number | undefined;
        }[] | undefined;
        other: {
            grade: string;
            location: "loaded" | "spare";
            index: number;
            slot: number | undefined;
            strandMm: number | undefined;
        }[] | undefined;
        scope: string;
    } | undefined;
    other_recipe_ids?: import("./printed-joint-recipes.js").JointKind[] | undefined;
    recipes?: (import("./printed-joint-recipes.js").JointRecipeRecommendation | {
        warnings?: string[] | undefined;
        missing_roles?: string[] | undefined;
        id: import("./printed-joint-recipes.js").JointKind;
        title: string;
        provenance: import("./printed-joint-recipes.js").ProvenanceKind;
        stock_status: import("./printed-joint-recipes.js").StockMatchStatus;
        construction: string;
        verify: string[];
        assignments: {
            chosen?: {
                grade: string;
                location: "loaded" | "spare";
                index: number;
                slot?: number;
                strandMm?: number;
            } | undefined;
            role: string;
            status: "exact" | "substituted" | "geometry_graded" | "missing";
        }[];
    })[] | undefined;
    status: string;
    members: string[] | undefined;
    functions: ("split" | "index" | "open" | "swap" | "locate" | "breakaway" | "fold" | "bend" | "dampen" | "conform" | "seal" | "transmit" | "permanent")[];
    choices: {
        route: string;
        purpose: string;
        detail: string;
        check: string;
    }[];
    actions: string[];
    gaps: string[];
    schema: string;
} | {
    evidence: {
        design: string;
        process: string;
        limits: string;
        sources: string[];
        goal: "smooth-top" | "smooth-highest" | "beam-interlocking" | "clear-through" | "diffuser" | "even-sheen" | "outside-fit" | "shell-strength" | "noncrossing-infill" | "gyroid-infill" | "layer-bond" | "compliant" | "steady-feed" | "curl-control" | "short-bridges" | "optical-mix";
    }[];
    conditions: string;
    grade?: string | undefined;
    status: string;
    process_intent: Intent;
    schema: string;
} | {
    mode: "CMYKW" | "CMYW" | "RYBW";
    product: string;
    source: string;
    table_sha256: string;
    stock: string[];
    eligible_recipes: number;
    status: string;
    next?: undefined;
    schema: string;
} | {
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
} | {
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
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
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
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
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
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
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
            bracket: ({
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>)[];
            limitation: string;
            c?: undefined;
        } | undefined;
        at_temperature?: {
            basis: string;
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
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
            values: {
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
            bracket: ({
                c: number;
            } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>)[];
            limitation: string;
            c?: undefined;
        } | undefined;
        points?: ({
            c: number;
        } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>)[] | undefined;
        temperatures_c: number[];
        grade: string;
        source: string;
        axis: "xy" | "z";
        polymer: string;
        mode: "tensile" | "flexure";
        n?: number;
        scatter?: string;
        anneal_c?: number;
        external_control?: {
            c: number;
        } & Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
        room_unspecified?: Partial<Record<"modulus_mpa" | "strength_mpa" | "yield_mpa" | "break_mpa" | "modulus_fraction_of_room" | "strength_fraction_of_room", number>>;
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
    schema: string;
} | {
    sources: {
        [k: string]: {
            url: string;
            sha256: string;
            author: string;
        } | {
            limit?: string | undefined;
            url: string;
        };
    };
    rows: ({
        requested_days: number;
        outside: string;
        separate_heat_step?: {
            increment_mm: number;
            temperature_c: number;
            duration_h: number;
            reading_mm: number;
        } | undefined;
        day?: number[] | undefined;
        reading_mm?: number[] | undefined;
        observed_drift_mm: number;
        initial_deflection_mm?: number | undefined;
        reference_mm: number | undefined;
        day_zero_mm: number;
        last_day: number;
        last_reading_mm: number;
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        series: string;
        mass_g?: number;
        large_motion?: boolean;
    } | {
        adjacent_readings?: number[][] | undefined;
        shape?: {
            origin: string;
            series: number;
            studies: number;
            exponent: number;
            exponent_p10_p90: number[];
        } | undefined;
        shape_sensitivity_mm?: number[] | undefined;
        subday?: string | undefined;
        ratio_withheld: string;
        at_days: number;
        method: string;
        reading_mm: number;
        drift_mm: number;
        separate_heat_step?: {
            increment_mm: number;
            temperature_c: number;
            duration_h: number;
            reading_mm: number;
        } | undefined;
        day?: number[] | undefined;
        observed_drift_mm: number;
        initial_deflection_mm?: number | undefined;
        reference_mm: number | undefined;
        day_zero_mm: number;
        last_day: number;
        last_reading_mm: number;
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        series: string;
        mass_g?: number;
        large_motion?: boolean;
    } | {
        adjacent_readings?: number[][] | undefined;
        shape?: {
            origin: string;
            series: number;
            studies: number;
            exponent: number;
            exponent_p10_p90: number[];
        } | undefined;
        shape_sensitivity_mm?: number[] | undefined;
        subday?: string | undefined;
        sensitivity_travel_mm?: number | undefined;
        fixture_deflection_ratio: number;
        ratio_withheld?: undefined;
        at_days: number;
        method: string;
        reading_mm: number;
        drift_mm: number;
        separate_heat_step?: {
            increment_mm: number;
            temperature_c: number;
            duration_h: number;
            reading_mm: number;
        } | undefined;
        day?: number[] | undefined;
        observed_drift_mm: number;
        initial_deflection_mm?: number | undefined;
        reference_mm: number | undefined;
        day_zero_mm: number;
        last_day: number;
        last_reading_mm: number;
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        series: string;
        mass_g?: number;
        large_motion?: boolean;
    } | {
        observed: string;
        cells?: string | undefined;
        printer?: string | undefined;
        score?: number | undefined;
        source: string;
        grade: string;
        polymer: string;
    } | {
        proportional_scenario_mm?: number | undefined;
        signed_error_mm: number;
        signed_error_pct: number;
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        actual_mm: number;
        nominal_mm: number;
    } | {
        mean_retighten_deg?: number | undefined;
        interlayer_trial?: {
            setting: string;
            mean_break_n: number;
            change_pct: number;
            limit: string;
        } | undefined;
        vertical_to_flat_break_ratio?: number | undefined;
        interlayer_mean_break_n?: number | undefined;
        tensile_mean_break_n?: number | undefined;
        hook_break_n?: number | undefined;
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        protocol: "black_X1C" | "three_wall" | "ten_ASA" | "pull_4mm";
        hook_break_kgf?: number;
        tensile_break_kgf?: number[];
        interlayer_break_kgf?: number[];
        alternate_interlayer?: {
            setting: string;
            break_kgf: number[];
        };
        off_section?: boolean;
        retighten_deg?: number[];
    } | {
        observations: {
            change_pct?: number | undefined;
            difference_se?: number | undefined;
            within_two_se?: boolean | undefined;
            difference?: number | undefined;
            regime: string;
            condition: string;
            value: number;
            n?: number;
            sd?: number;
        }[];
        source: string;
        grade: string;
        polymer: string;
        anneal?: string;
        control?: {
            regime: string;
            condition: string;
            value: number;
            n?: number;
            sd?: number;
        };
        metric: string;
    } | {
        limit: string;
        levels: ({
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            target_outside_observation: boolean;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            observed_survival_fraction: number;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        })[];
        reported_amplitude_mpa: number[];
        assumed_test_conditions?: {
            frequency_hz?: number | undefined;
            stress_ratio?: number | undefined;
        } | undefined;
        sensitivity?: {
            at_test_hz: number;
            at_test_r: number;
            cases: ({
                fixture_cycles: number;
                assumption: string;
                reference_amplitude_mpa: number;
            } | {
                unresolved: boolean;
                assumption: string;
                reference_amplitude_mpa: number;
            })[];
            meaning: string;
        } | undefined;
        different?: string[] | undefined;
        reported_pair?: {
            min_mpa: number | undefined;
            max_mpa: number | undefined;
            reported_r: number;
            reported_amplitude_mpa: number;
            method: string;
        } | undefined;
        source: string;
        grade: string;
        polymer: string;
        mode: string;
        r: number;
        hz: number;
        settings: Record<string, unknown>;
    } | {
        limit: string;
        levels: ({
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            target_outside_observation: boolean;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            observed_survival_fraction: number;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        })[];
        basis: string;
        reported_amplitude_mpa: number[];
        assumed_test_conditions?: {
            frequency_hz?: number | undefined;
            stress_ratio?: number | undefined;
        } | undefined;
        sensitivity?: {
            at_test_hz: number;
            at_test_r: number;
            cases: ({
                fixture_cycles: number;
                assumption: string;
                reference_amplitude_mpa: number;
            } | {
                unresolved: boolean;
                assumption: string;
                reference_amplitude_mpa: number;
            })[];
            meaning: string;
        } | undefined;
        different?: string[] | undefined;
        reported_pair?: {
            min_mpa: number | undefined;
            max_mpa: number | undefined;
            reported_r: number;
            reported_amplitude_mpa: number;
            method: string;
        } | undefined;
        source: string;
        grade: string;
        polymer: string;
        mode: string;
        r: number;
        hz: number;
        settings: Record<string, unknown>;
    } | {
        limit: string;
        levels: ({
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            target_outside_observation: boolean;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        } | {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            target_cycles: number;
            observed_survival_fraction: number;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        })[];
        basis: string;
        trend: string;
        reported_amplitude_mpa: number[];
        assumed_test_conditions?: {
            frequency_hz?: number | undefined;
            stress_ratio?: number | undefined;
        } | undefined;
        sensitivity?: {
            at_test_hz: number;
            at_test_r: number;
            cases: ({
                fixture_cycles: number;
                assumption: string;
                reference_amplitude_mpa: number;
            } | {
                unresolved: boolean;
                assumption: string;
                reference_amplitude_mpa: number;
            })[];
            meaning: string;
        } | undefined;
        different?: string[] | undefined;
        reported_pair?: {
            min_mpa: number | undefined;
            max_mpa: number | undefined;
            reported_r: number;
            reported_amplitude_mpa: number;
            method: string;
        } | undefined;
        source: string;
        grade: string;
        polymer: string;
        mode: string;
        r: number;
        hz: number;
        settings: Record<string, unknown>;
    } | {
        limit: string;
        sparse?: string | undefined;
        interpolation_check?: {
            eligible: number;
            compared: number;
            median_factor: number;
            worst_factor: number;
            meaning: string;
        } | undefined;
        basis: string;
        interpolated_fixture_cycles: number;
        levels: {
            points?: {
                amplitude_mpa: number;
                min_mpa?: number;
                max_mpa?: number;
                cycles: number;
                outcome: string;
            }[] | undefined;
            log_center_cycles?: number | undefined;
            sparse?: boolean | undefined;
            observed_cycles?: number[] | undefined;
            observed_median_cycles?: number | undefined;
            n: number;
            failed: number;
            censored: number;
            flagged_failures: number;
            min_observed_cycles: number;
            max_observed_cycles: number;
            amplitude_mpa: number;
        }[];
        reported_amplitude_mpa: number[];
        assumed_test_conditions?: {
            frequency_hz?: number | undefined;
            stress_ratio?: number | undefined;
        } | undefined;
        sensitivity?: {
            at_test_hz: number;
            at_test_r: number;
            cases: ({
                fixture_cycles: number;
                assumption: string;
                reference_amplitude_mpa: number;
            } | {
                unresolved: boolean;
                assumption: string;
                reference_amplitude_mpa: number;
            })[];
            meaning: string;
        } | undefined;
        different?: string[] | undefined;
        reported_pair?: {
            min_mpa: number | undefined;
            max_mpa: number | undefined;
            reported_r: number;
            reported_amplitude_mpa: number;
            method: string;
        } | undefined;
        source: string;
        grade: string;
        polymer: string;
        mode: string;
        r: number;
        hz: number;
        settings: Record<string, unknown>;
    })[];
    next_offset?: number | undefined;
    total: number;
    published_curves?: {
        match: string;
        fits: {
            k?: number | undefined;
            amplitude_at_reference_mpa?: number | undefined;
            source?: string | undefined;
            grade?: string | undefined;
            polymer?: string | undefined;
            hz?: number | undefined;
            uts_mpa?: number | undefined;
            reference_cycles?: number | undefined;
            withheld?: string | undefined;
            amplitude_mpa?: number | undefined;
            peak_mpa?: number | undefined;
            r: number;
            angle: number;
        }[];
        different_load_ratio?: boolean | undefined;
        different_frequency?: boolean | undefined;
        outside?: string | undefined;
        source: string;
        grade: string;
        test: string;
        basis: string;
        scope: string;
        target_cycles: number;
    } | undefined;
    protocols?: {
        [k: string]: string;
    } | undefined;
    sustained?: {
        ratio_match: string;
        limits: string;
        sensitivity_travel_range_mm?: number[] | undefined;
        conditioning: string[];
        ratios_used: number;
        records_considered: number;
        days: number[];
        fixture_loads_g: (number | undefined)[];
        studies: string[];
        deflection_ratio_range: number[];
    } | undefined;
    all_products?: {
        [k: string]: {
            lowest_within_two_se?: boolean | undefined;
            highest?: string | undefined;
            source: string;
            products: number;
            change_pct: number[];
            lowest: string;
        };
    } | undefined;
    annealed_available?: number | undefined;
    match: string;
    request: ServiceRequest;
    scope: string;
    limits?: string[] | undefined;
    status: string;
    next?: undefined;
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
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
    schema: string;
} | {
    apparent_ei_n_mm2: [number, number];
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
    schema: string;
} | {
    force_n: number;
    grade_a: string;
    grade_b: string;
    a_mm: [number, number];
    b_mm: [number, number];
    c_b_skins: {
        predicted_mm: number[];
        observed_mm?: undefined;
        comparison?: undefined;
        with_shear_scenario_mm?: undefined;
        scenario?: undefined;
    } | {
        predicted_mm: number[];
        observed_mm: [number, number];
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
        observed_mm: [number, number];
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
    schema: string;
} | {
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
    schema: string;
} | {
    limits: string;
    demand_n?: number | undefined;
    comparison?: string | undefined;
    grade: string;
    counterface: string;
    kind: string;
    observed_mu: number[];
    normal_n: [number, number];
    friction_n: number[];
    source: string;
    conditions: string;
    provenance: string;
    status: string;
    schema: string;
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
    schema: string;
} | {
    status: string;
    from_c: number;
    to_c: number;
    part: {
        grade: string;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "unknown";
        available: {
            polymer: string;
            grade?: string;
            direction: Exclude<"xy" | "z" | "unspecified" | "along" | "across", "unspecified">;
            tested_c: [number, number];
            mean_ppm_k: number;
            plus_minus?: number;
            method: string;
            source: string;
        }[];
        next: string;
    } | {
        ppm_k: [number, number];
        change_mm: [number, number];
        length_mm: [number, number];
        observations: {
            polymer: string;
            grade?: string;
            direction: Exclude<"xy" | "z" | "unspecified" | "along" | "across", "unspecified">;
            tested_c: [number, number];
            mean_ppm_k: number;
            plus_minus?: number;
            method: string;
            source: string;
        }[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: [number, number];
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    };
    insert: {
        grade: string;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "unknown";
        available: never[];
        next: string;
        polymer?: undefined;
    } | {
        grade: string;
        polymer: string | undefined;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "unknown";
        available: {
            polymer: string;
            grade?: string;
            direction: Exclude<"xy" | "z" | "unspecified" | "along" | "across", "unspecified">;
            tested_c: [number, number];
            mean_ppm_k: number;
            plus_minus?: number;
            method: string;
            source: string;
        }[];
        next: string;
    } | {
        ppm_k: [number, number];
        change_mm: [number, number];
        length_mm: [number, number];
        observations: {
            polymer: string;
            grade?: string;
            direction: Exclude<"xy" | "z" | "unspecified" | "along" | "across", "unspecified">;
            tested_c: [number, number];
            mean_ppm_k: number;
            plus_minus?: number;
            method: string;
            source: string;
        }[];
        orientation?: string | undefined;
        excluded?: {
            direction: "xy" | "z" | "along" | "across";
            tested_c: [number, number];
        }[] | undefined;
        warning?: string | undefined;
        analogue?: string | undefined;
        grade: string;
        polymer: string | undefined;
        direction: "xy" | "z" | "unspecified" | "along" | "across";
        status: "estimate";
        basis: string;
        available?: undefined;
        next?: undefined;
    } | undefined;
    limits: string;
    schema: string;
} | {
    limits: string;
    status: string;
    stress_mpa: number[];
    force_n: number[];
    secant_mpa: number[];
    grade: string;
    axis: Axis;
    exposure: Exposure;
    area_mm2: number;
    strain_pct: number;
    schema: string;
} | {
    author: string;
    source: string;
    license: string;
    changes: string;
    method: string;
    grades: string[];
    speeds_mm_s: number[];
    status: string;
    schema: string;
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
    demand_n: [number, number];
    total_closure_mm: [number, number];
    worst_single_jaw_travel_mm: number;
    time_basis: string;
    limits: string;
    status: string;
    schema: string;
} | {
    status: string;
    question: string;
    answer: string | undefined;
    source: string;
    next?: undefined;
    schema: string;
} | {
    status: "unknown" | "outside_model" | "screen" | "outside_measured_curve" | "linearised_tension_scenario";
    segment_evidence: {
        label: string;
        resolved: boolean;
        basis: string;
        grade?: string;
        axis?: Axis;
        polymer?: string;
        role?: string;
        property?: string;
        bounds_mpa?: import("./flexure.js").Range;
        underlying_basis?: string;
        coverage?: string;
        representative_grade?: string;
        is_tensile_proxy: boolean;
        summary?: string;
        caution?: string;
        reason?: string;
    }[];
    warnings: string[];
    limits: string;
    references?: Record<string, string> | undefined;
    assumptions: string[];
    varying_end_load?: Record<string, unknown> | undefined;
    pure_moment?: Record<string, unknown> | undefined;
    width_mm: number;
    segment_count: number;
    initial_rotational_stiffness_n_mm_per_rad: number[];
    initial_rotational_stiffness_n_mm_per_deg: number[];
    conditions?: string | undefined;
    source?: string | undefined;
    schema: string;
} | {
    status: string;
    indices: number[][];
    matches?: undefined;
    schema: string;
} | {
    status: string;
    indices: number[][];
    matches: (number | null)[];
    schema: string;
} | {
    status: string;
    loaded_reported: boolean;
    spares_reported: boolean;
    candidates: ({
        recipe?: string | undefined;
        status: string;
        grade: string;
        basis: string;
        estimate: {
            basis: string;
            summary: string;
            flexural_mpa: [number, number] | undefined;
        };
        material?: string | undefined;
        role?: string | undefined;
        tray_differs?: string | undefined;
        recipe_differs?: string | undefined;
        alsoLoaded?: number | undefined;
        family?: string | undefined;
        location: "loaded" | "spare";
        index: number;
    } | {
        next: string;
        recipe?: string | undefined;
        status: string;
        estimate: {
            basis: string;
            summary: string;
            flexural_mpa: [number, number] | undefined;
        };
        material?: string | undefined;
        role?: string | undefined;
        tray_differs?: string | undefined;
        recipe_differs?: string | undefined;
        alsoLoaded?: number | undefined;
        family?: string | undefined;
        location: "loaded" | "spare";
        index: number;
    } | {
        role: "support" | "foam" | "standard" | "flexible" | "filled";
        identity_source: string;
        has_flexural_data: boolean;
        check_edition: boolean;
        recipe?: string | undefined;
        status: string;
        grade: string;
        id: string;
        estimate: {
            basis: string;
            summary: string;
            flexural_mpa: [number, number] | undefined;
        };
        material?: string | undefined;
        tray_differs?: string | undefined;
        recipe_differs?: string | undefined;
        alsoLoaded?: number | undefined;
        family?: string | undefined;
        location: "loaded" | "spare";
        index: number;
    })[];
    limits: string;
    schema: string;
} | {
    status: string;
    grade: string;
    studies: {
        grade: string;
        stress_mpa: number[];
        strain_pct: number[];
        source: string;
        sha256: string;
        conditions: string;
        author: string;
        license: string;
        changes: string;
        paper: string;
    }[];
    limits: string;
    next?: undefined;
    schema: string;
} | {
    limits: string;
    warnings?: string[] | undefined;
    status: string;
    grade: string;
    studies: ({
        treatment?: Treatment;
        grade: string;
        polymer: string;
        url: string;
        sha256: string;
        conditioning: string;
        method: string;
        moisture?: "dry" | "wet" | "conditioned";
    } & Partial<Record<Axis, {
        axis: string;
        range_mpa: [number, number];
    }>> & {
        undirected?: Record<string, unknown>;
        properties?: Partial<Record<Property, {
            method: string;
        } & Partial<Record<Axis | "as_tested", {
            axis: string;
            range: [number, number];
            conditioning?: string;
            treatment?: Treatment | null;
        }>>>>;
        other_flexure?: {
            axis: string;
            range_mpa: [number, number];
        };
        role?: string;
        axis_unreported_flexural_mpa?: number;
        hardness_label?: string;
        stress_at_elongation_mpa?: Record<string, Record<string, number>>;
    })[];
    next?: undefined;
    schema: string;
} | {
    limits: string;
    nozzle_in_profile?: boolean | undefined;
    warnings: string[];
    methods: {
        tensile: string;
        flexural: string;
        impact: string;
        hdt: string;
        density: string;
        plus_minus: string;
        axes: string;
    };
    grade: string;
    id: string;
    polymer: string;
    role: "standard" | "flexible" | "foam" | "filled" | "support";
    diameter_mm: number;
    nozzles_mm: number[];
    profile_density_g_cm3: number;
    nominal_shore?: {
        scale: "A" | "D";
        value: number;
    };
    reference?: Sheet;
    alternate_reference?: Sheet;
    status: string;
    studies?: undefined;
    next?: undefined;
    schema: string;
} | {
    status: string;
    next: string;
    schema: string;
} | {
    loaded_reported: boolean;
    spares_reported: boolean;
    candidates: {
        grade: string;
        identity: string;
        role?: string;
        loaded: number[];
        spare: number[];
        tests?: string[];
        results: {
            result: "in" | "overlap" | "outside" | "unbounded" | "missing";
            basis: string;
            range?: [number, number];
            via?: string;
            sample?: string;
            protocol?: string;
            coverage?: import("./estimate.js").Estimate["coverage"];
            representative?: number;
        }[];
        condition: "within" | "overlap" | "outside" | "incomplete";
        dominated_by?: {
            location: "loaded" | "spare";
            index: number;
        };
    }[];
    limits: string;
    next?: number | undefined;
    status: string;
    criteria: {
        property: Property;
        axis?: Axis;
        prefer?: "higher" | "lower";
        minimum?: number;
        maximum?: number;
    }[];
    exposure: Exposure;
    treatment: string;
    counts: Record<string, number>;
    spools: number;
    groups: number;
    matching_groups: number;
    schema: string;
} | {
    availableTools?: LibraryTool[] | undefined;
    limits?: string | undefined;
    candidates: {
        next_observations_start?: number | undefined;
        setups?: {
            recordId: string | undefined;
            test: string;
            position: "A" | "B" | undefined;
            partner: string | undefined;
            conditions: string;
            setup: Record<string, string> | undefined;
            regime: string | undefined;
            geometry: string | undefined;
            reusable: boolean | undefined;
        }[] | undefined;
        instruction?: string | undefined;
        observations?: (SavedResponse | {
            prediction: {
                status: string;
                next: string;
                observed_domain_mm: number[];
                request: GaugeTarget;
                meaning: string;
                feature: "outside" | "opening";
                domain_mm: number[];
                endpoint_scale: number;
                endpoint_offset_mm: number;
                middle_check: {
                    nominal_mm: number;
                    predicted_mm: number;
                    observed_mm: number;
                    residual_mm: number;
                    overlaps_chord: boolean;
                };
                separated: boolean;
            } | {
                decision?: {
                    verify_at_target?: string | undefined;
                    drawing_window_mm?: number[] | undefined;
                    status: string;
                } | undefined;
                drawing_change_mm?: number | undefined;
                status: string;
                drawing_mm: number;
                finished_mm: number;
                finished_range_mm: number[];
                observed_domain_mm: number[];
                request: GaugeTarget;
                meaning: string;
                feature: "outside" | "opening";
                domain_mm: number[];
                endpoint_scale: number;
                endpoint_offset_mm: number;
                middle_check: {
                    nominal_mm: number;
                    predicted_mm: number;
                    observed_mm: number;
                    residual_mm: number;
                    overlaps_chord: boolean;
                };
                separated: boolean;
            };
            test: string;
            conditions: string;
            summary: string;
            partner?: string;
            position?: "A" | "B";
            source?: string;
            recordId?: string;
            setup?: Record<string, string>;
            geometry?: string;
            regime?: string;
            reusable?: boolean;
            trace?: number[][];
            referenceInput?: number;
            metrics?: import("./measurement-range.js").Metric[];
            errorSpec?: import("./measurement-range.js").ErrorSpec;
        } | {
            measured_section: import("./printed-section.js").MeasuredSection | undefined;
            test: string;
            conditions: string;
            summary: string;
            partner?: string;
            position?: "A" | "B";
            source?: string;
            recordId?: string;
            setup?: Record<string, string>;
            geometry?: string;
            regime?: string;
            reusable?: boolean;
            trace?: number[][];
            referenceInput?: number;
            metrics?: import("./measurement-range.js").Metric[];
            errorSpec?: import("./measurement-range.js").ErrorSpec;
        })[] | undefined;
        matching?: number | undefined;
        excluded?: {
            reason: string;
            current: {
                source: string;
                diameters: number[];
            };
            tests: string[];
            count: number;
        } | undefined;
        grade?: string | undefined;
        identity?: {
            strandMm?: number;
            toolFlow?: string;
            material?: string;
            name?: string;
            vendor?: string;
            basePreset?: string;
            filamentId?: string;
            source?: string;
            nameSource?: "manual" | "rfid";
            spoolTag?: string;
            colour?: string;
            colours?: string[];
            slot?: number;
            opacity?: string;
            finish?: string;
            linked?: boolean;
            alsoLoaded?: number;
            reportedMaterial?: string;
            profileSource?: "rfid";
        } | undefined;
        estimate?: {
            basis: string;
            summary: string;
            flexural_mpa: [number, number] | undefined;
        } | undefined;
        status?: string | undefined;
        tests?: string[] | undefined;
        recipe_differs?: string | undefined;
        family?: string | undefined;
        alsoLoaded?: number | undefined;
        linked?: boolean | undefined;
        reportedMaterial?: string | undefined;
        location: "loaded" | "spare";
        index: number;
        material: string | undefined;
        name: string | undefined;
        vendor: string | undefined;
        slot: number | undefined;
        colour: string | undefined;
        colours: string[] | undefined;
        finish: string | undefined;
        opacity: string | undefined;
    }[];
    next?: number | undefined;
    status: string;
    loaded_reported: boolean;
    spares_reported: boolean;
    total: number;
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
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
    } | {
        relation: string;
        reason: string;
    } | undefined;
    core_strength?: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    } | undefined;
    strength: {
        status: "unknown";
        root_stress_mpa: number;
        reason: string;
    } | {
        reason: string | undefined;
        limits: string;
        damp_low_mpa?: number | undefined;
        status: string;
        root_stress_mpa: number;
        published_mpa: [number, number];
        basis: string;
    };
    status: "reference";
    prediction_status: "estimate";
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
    schema: string;
} | {
    sustained?: {
        status: string;
        optional_test: string;
        reason: string;
    } | undefined;
    limits: string;
    comparison?: {
        limit_mm: number;
        relation: string;
    } | undefined;
    apparent_stiffness_n_mm?: number[] | undefined;
    range_mm: number[];
    mean_mm: number;
    status: "observed";
    force_n: number;
    travel_mm: number[];
    measured_section?: import("./printed-section.js").MeasuredSection | undefined;
    record_id?: string | undefined;
    source?: string | undefined;
    assumption?: string | undefined;
    grade: string;
    axis: Axis;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point" | undefined;
    regime: string | undefined;
    setup: Record<string, string> | undefined;
    conditions: string;
    record_ids: (string | undefined)[];
    runs: number;
    next?: undefined;
    schema: string;
} | {
    sustained?: {
        status: string;
        optional_test: string;
        reason: string;
    } | undefined;
    limits: string;
    comparison?: {
        limit_mm: number;
        relation: string;
    } | undefined;
    apparent_stiffness_n_mm?: number[] | undefined;
    range_mm: number[];
    run_means_mm: number[];
    status: "observed";
    force_n: number;
    travel_mm: number[];
    measured_section?: import("./printed-section.js").MeasuredSection | undefined;
    record_id?: string | undefined;
    source?: string | undefined;
    assumption?: string | undefined;
    grade: string;
    axis: Axis;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point" | undefined;
    regime: string | undefined;
    setup: Record<string, string> | undefined;
    conditions: string;
    record_ids: (string | undefined)[];
    runs: number;
    next?: undefined;
    schema: string;
} | {
    sustained?: {
        status: string;
        optional_test: string;
        reason: string;
    } | undefined;
    limits: string;
    travel_mm: (number | undefined)[];
    force_at_travel_n: number[];
    status: "estimate";
    method: string;
    tested_force_n: number;
    measured_section?: import("./printed-section.js").MeasuredSection | undefined;
    record_id?: string | undefined;
    source?: string | undefined;
    assumption?: string | undefined;
    grade: string;
    axis: Axis;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point" | undefined;
    regime: string | undefined;
    setup: Record<string, string> | undefined;
    conditions: string;
    record_ids: (string | undefined)[];
    runs: number;
    next?: undefined;
    schema: string;
} | {
    sustained?: {
        status: string;
        optional_test: string;
        reason: string;
    } | undefined;
    limits: string;
    comparison?: {
        limit_mm: number;
        relation: string;
    } | undefined;
    force_n: number;
    travel_mm: number[];
    status: "estimate";
    method: string;
    tested_force_n: number;
    measured_section?: import("./printed-section.js").MeasuredSection | undefined;
    record_id?: string | undefined;
    source?: string | undefined;
    assumption?: string | undefined;
    grade: string;
    axis: Axis;
    width_mm: number;
    thickness_mm: number;
    span_mm: number;
    fixture: "cantilever" | "three_point" | undefined;
    regime: string | undefined;
    setup: Record<string, string> | undefined;
    conditions: string;
    record_ids: (string | undefined)[];
    runs: number;
    next?: undefined;
    schema: string;
} | {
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
    peer_check?: ReturnType<(rows: ({
        treatment?: Treatment;
        grade: string;
        polymer: string;
        url: string;
        sha256: string;
        conditioning: string;
        method: string;
        moisture?: "dry" | "wet" | "conditioned";
    } & {
        axis: string;
        range: [number, number];
        value: number;
    })[], heat: boolean) => {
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
    } | undefined>;
    witnesses?: ({
        treatment?: Treatment;
        grade: string;
        polymer: string;
        url: string;
        sha256: string;
        conditioning: string;
        method: string;
        moisture?: "dry" | "wet" | "conditioned";
    } & {
        axis: string;
        range: [number, number];
        value: number;
    })[];
    comparison_only?: ({
        treatment?: Treatment;
        grade: string;
        polymer: string;
        url: string;
        sha256: string;
        conditioning: string;
        method: string;
        moisture?: "dry" | "wet" | "conditioned";
    } & {
        axis: string;
        range: [number, number];
        value: number;
    })[];
    extra_data?: ({
        treatment?: Treatment;
        grade: string;
        polymer: string;
        url: string;
        sha256: string;
        conditioning: string;
        method: string;
        moisture?: "dry" | "wet" | "conditioned";
    } & Partial<Record<Axis, {
        axis: string;
        range_mpa: [number, number];
    }>> & {
        undirected?: Record<string, unknown>;
        properties?: Partial<Record<Property, {
            method: string;
        } & Partial<Record<Axis | "as_tested", {
            axis: string;
            range: [number, number];
            conditioning?: string;
            treatment?: Treatment | null;
        }>>>>;
        other_flexure?: {
            axis: string;
            range_mpa: [number, number];
        };
        role?: string;
        axis_unreported_flexural_mpa?: number;
        hardness_label?: string;
        stress_at_elongation_mpa?: Record<string, Record<string, number>>;
    })[];
    experimental_comparison?: {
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
    status: string;
    schema: string;
} | {
    status: string;
    operation: "magnet" | "coupling" | "inventory" | "stock" | "architecture" | "process" | "palette" | "section" | "tension" | "screen" | "estimate" | "flexure" | "interface" | "catalog" | "fit" | "decision" | "lab" | "compatibility" | "service" | "expansion" | "sliding" | "contact" | "elastica" | "history" | "lookup" | "beam" | "coupon" | "transfer" | "friction" | "curve";
    input: {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: string;
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        type: "object";
        additionalProperties: boolean;
        required: string[];
        properties: {
            goals: {
                type: string;
                items: {
                    type: string;
                    enum: string[];
                };
                minItems: number;
                maxItems: number;
                uniqueItems: boolean;
            };
            direction_deg: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            trial: {
                type: string;
                enum: string[];
                description: string;
            };
            clear_slots: {
                type: string;
                items: {
                    type: string;
                    minimum: number;
                    maximum: number;
                };
                minItems: number;
                maxItems: number;
                uniqueItems: boolean;
                description: string;
            };
        };
        description: string;
    } | {
        type: string;
        additionalProperties: boolean;
        required: string[];
        properties: {
            kind: {
                type: string;
                enum: string[];
            };
            grade: {
                type: string;
                minLength: number;
                maxLength: number;
                pattern: string;
            };
            family: {
                type: string;
                minLength: number;
                maxLength: number;
                pattern: string;
            };
            study: {
                description: string;
                type: string;
                minLength: number;
                maxLength: number;
                pattern: string;
            };
            offset: {
                type: string;
                minimum: number;
                maximum: number;
            };
            treatment: {
                type: string;
                enum: string[];
            };
            temperature_c: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            through_c: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            reference_c: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            anneal_c: {
                type: string;
                minimum: number;
                maximum: number;
            };
            axis: {
                type: string;
                enum: string[];
            };
            test_mode: {
                type: string;
                enum: string[];
                description: string;
            };
            area_mm2: {
                type: string;
                minimum: number;
                maximum: number;
            };
            days: {
                type: string;
                minimum: number;
                maximum: number;
            };
            fixture_mass_g: {
                description: string;
                type: string;
                minimum: number;
                maximum: number;
            };
            initial_travel_mm: {
                description: string;
                type: string;
                minimum: number;
                maximum: number;
            };
            length_mm: {
                description: string;
                type: string;
                minimum: number;
                maximum: number;
            };
            metric: {
                type: string;
                enum: string[];
            };
            regime: {
                type: string;
                enum: string[];
            };
            mode: {
                type: string;
                enum: string[];
            };
            min_mpa: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            max_mpa: {
                type: string;
                minimum: number;
                maximum: number;
            };
            print_angle_deg: {
                type: string;
                enum: number[];
                description: string;
            };
            amplitude_mpa: {
                description: string;
                type: string;
                minimum: number;
                maximum: number;
            };
            stress_ratio: {
                type: string;
                minimum: number;
                exclusiveMaximum: number;
                description: string;
            };
            frequency_hz: {
                type: string;
                minimum: number;
                maximum: number;
            };
            target_cycles: {
                type: string;
                minimum: number;
                maximum: number;
            };
            nozzle_mm: {
                type: string;
                minimum: number;
                maximum: number;
            };
            print_speed_mm_s: {
                type: string;
                minimum: number;
                maximum: number;
            };
            nozzle_c: {
                type: string;
                minimum: number;
                maximum: number;
            };
            detail: {
                type: string;
            };
        };
        description: string;
    } | {
        description: string;
        type: string;
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        type: string;
        additionalProperties: boolean;
        required: string[];
        properties: {
            base: {
                type: string;
                minLength: number;
                maxLength: number;
                pattern: string;
                description: string;
            };
            next: {
                type: string;
                minLength: number;
                maxLength: number;
                pattern: string;
                description: string;
            };
            mode: {
                type: string;
                enum: readonly ["support", "tension", "shear", "opening", "all"];
            };
        };
        description: string;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        properties: {
            loaded: {
                type: string;
                items: {
                    type: "object";
                    properties: Record<string, unknown>;
                    required: string[];
                    additionalProperties: boolean;
                };
                maxItems: number;
            };
            sparesOnHand: {
                type: string;
                items: {
                    type: "object";
                    properties: Record<string, unknown>;
                    required: string[];
                    additionalProperties: boolean;
                };
                maxItems: number;
            };
            members: {
                type: string;
                items: {
                    type: string;
                    minLength: number;
                    maxLength: number;
                };
                minItems: number;
                maxItems: number;
                uniqueItems: boolean;
            };
            functions: {
                type: string;
                items: {
                    type: string;
                    enum: readonly string[];
                };
                minItems: number;
                maxItems: number;
                uniqueItems: boolean;
            };
            constraints: {
                type: string;
                items: {
                    type: string;
                    enum: readonly string[];
                };
                minItems: number;
                maxItems: number;
                uniqueItems: boolean;
            };
            hardware: {
                type: string;
                enum: string[];
            };
            service: {
                type: string;
                enum: string[];
                description: string;
            };
            joint_kind: {
                type: string;
                enum: import("./printed-joint-recipes.js").JointKind[];
                description: string;
            };
            simultaneous_paths: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
        };
        type: string;
        additionalProperties: boolean;
        required: string[];
        description: string;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        type: string;
        const: boolean;
        description: string;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    } | {
        description: string;
        type: "object";
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    };
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    status: string;
    followUp: string;
    choices: string[];
    consequence: string;
    next: string;
    operation?: undefined;
    input?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    estimates?: string[] | undefined;
    status: string;
    tests: {
        setupFields: ({
            id: string;
            label: string;
            example: string;
        } | {
            id: string;
            label: string;
            numeric?: boolean;
            preset?: string;
            options?: string[];
            example?: string;
        })[];
        id: string;
        title: string;
        instrument: string;
        model: "pad.stl" | "soft.stl" | "flex.3mf" | "section.stl" | "gauge.stl" | "reference.stl" | "engineering.3mf";
        instructions: string;
        columns: string[];
        minRows: number;
        paired: boolean;
        precision: boolean;
    }[];
    message?: undefined;
    process?: undefined;
    model?: undefined;
    operation?: undefined;
    input?: undefined;
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    estimates?: string[] | undefined;
    prediction?: {
        status: string;
        next: string;
        observed_domain_mm: number[];
        request: GaugeTarget;
        meaning: string;
        feature: "outside" | "opening";
        domain_mm: number[];
        endpoint_scale: number;
        endpoint_offset_mm: number;
        middle_check: {
            nominal_mm: number;
            predicted_mm: number;
            observed_mm: number;
            residual_mm: number;
            overlaps_chord: boolean;
        };
        separated: boolean;
    } | {
        decision?: {
            verify_at_target?: string | undefined;
            drawing_window_mm?: number[] | undefined;
            status: string;
        } | undefined;
        drawing_change_mm?: number | undefined;
        status: string;
        drawing_mm: number;
        finished_mm: number;
        finished_range_mm: number[];
        observed_domain_mm: number[];
        request: GaugeTarget;
        meaning: string;
        feature: "outside" | "opening";
        domain_mm: number[];
        endpoint_scale: number;
        endpoint_offset_mm: number;
        middle_check: {
            nominal_mm: number;
            predicted_mm: number;
            observed_mm: number;
            residual_mm: number;
            overlaps_chord: boolean;
        };
        separated: boolean;
    } | undefined;
    status: string;
    observation: {
        limits: string;
        errorSpec?: import("./measurement-range.js").ErrorSpec | undefined;
        regime: string;
        referenceInput: number;
        metrics: import("./measurement-range.js").Metric[];
        columns: string[];
        summary: string;
        count: number;
        scopeNote?: string | undefined;
        setup: import("./test-conditions.js").Setup;
        geometry: string;
        reusable: boolean;
        test: string;
    } | {
        limits: string;
        trace?: number[][] | undefined;
        referenceInput?: number | undefined;
        errorSpec?: import("./measurement-range.js").ErrorSpec | undefined;
        scopeNote?: string | undefined;
        setup: import("./test-conditions.js").Setup;
        geometry: string;
        reusable: boolean;
        test: string;
        summary: string;
        metrics: import("./measurement-range.js").Metric[];
        regime: string;
        count: number;
        columns: string[];
    };
    tests?: undefined;
    message?: undefined;
    process?: undefined;
    model?: undefined;
    operation?: undefined;
    input?: undefined;
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    estimates?: string[] | undefined;
    status: string;
    message: string;
    tests?: undefined;
    process?: undefined;
    model?: undefined;
    operation?: undefined;
    input?: undefined;
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    estimates?: string[] | undefined;
    status: string;
    process: {
        enableSupport: boolean;
    } | {
        layerHeightMm?: number | undefined;
        wallLoops: number;
        sparseInfillDensity: string;
        enableSupport: boolean;
    };
    model: {
        name: "pad.stl" | "soft.stl" | "flex.3mf" | "section.stl" | "gauge.stl" | "reference.stl" | "engineering.3mf";
        sha256: string;
        base64: string;
    };
    tests?: undefined;
    message?: undefined;
    operation?: undefined;
    input?: undefined;
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    grades?: undefined;
    scope?: undefined;
    schema: string;
} | {
    status: string;
    grades: {
        grade: string;
        id: string;
        role: "support" | "foam" | "standard" | "flexible" | "filled";
    }[];
    scope: string;
    operation?: undefined;
    input?: undefined;
    followUp?: undefined;
    choices?: undefined;
    consequence?: undefined;
    next?: undefined;
    schema: string;
}>;
export {};
