/** Quantitative compliant-bridge and flexure-hinge mechanics. Units: mm, N, MPa (= N/mm²), deg, rad.
 * Models 1..N compliant zones in series (flat strips and right-circular notches) under pure end moment
 * at finite rotation, with optional varying end-load planar elastica check and measured nonlinear curves.
 * Never converts Shore hardness to modulus. Never treats ultimate break elongation as reversible strain.
 */
export type Range = [number, number];
export type StressStrainPoint = {
    strain: number;
    stress_mpa: number;
};
export type MomentAnglePoint = {
    angle_deg: number;
    moment_n_mm: number;
};
export type MeasuredStressStrain = {
    source: string;
    conditions: string;
    points: StressStrainPoint[];
};
export type MeasuredMomentAngle = {
    source: string;
    conditions: string;
    points: MomentAnglePoint[];
};
export type FlexureSegment = {
    label?: string;
    kind?: "flat" | "circular_notch";
    length_mm?: number;
    thickness_mm: number;
    notch_radius_mm?: number;
    width_mm?: number;
    modulus_mpa?: Range;
    measured_stress_strain?: MeasuredStressStrain;
    measured_moment_angle?: MeasuredMomentAngle;
    reversible_strain_limit?: number;
};
export type Anchorage = {
    kind?: "flat_butt" | "dovetail" | "captive_t" | "through_key" | "interlaced" | "encapsulated";
    embedment_mm?: number;
    rigid_lip_mm?: number;
    pair?: string;
};
export type FlexureRequest = {
    width_mm: number;
    segments: FlexureSegment[];
    target_angle_deg?: number;
    moment_n_mm?: number;
    end_load_n?: number;
    lever_arm_mm?: number;
    sample_angles_deg?: number[];
    anchorage?: Anchorage;
    source?: string;
    conditions?: string;
};
export declare const flexureSegmentProperties: {
    label: {
        type: string;
        minLength: number;
        maxLength: number;
    };
    kind: {
        type: string;
        enum: string[];
    };
    length_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    thickness_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    notch_radius_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    width_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    modulus_mpa: {
        type: string;
        minItems: number;
        maxItems: number;
        items: {
            type: string;
            minimum: number;
            maximum: number;
        };
    };
    measured_stress_strain: {
        type: string;
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    };
    measured_moment_angle: {
        type: string;
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    };
    reversible_strain_limit: {
        type: string;
        minimum: number;
        maximum: number;
    };
};
export declare const flexureCommonProperties: {
    width_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    target_angle_deg: {
        type: string;
        minimum: number;
        maximum: number;
    };
    moment_n_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    end_load_n: {
        type: string;
        minimum: number;
        maximum: number;
    };
    lever_arm_mm: {
        type: string;
        minimum: number;
        maximum: number;
    };
    sample_angles_deg: {
        type: string;
        minItems: number;
        maxItems: number;
        items: {
            type: string;
            minimum: number;
            maximum: number;
        };
    };
    anchorage: {
        type: string;
        properties: Record<string, unknown>;
        required: string[];
        additionalProperties: boolean;
    };
    source: {
        type: string;
        minLength: number;
        maxLength: number;
    };
    conditions: {
        type: string;
        minLength: number;
        maxLength: number;
    };
};
export declare const flexureInput: {
    description: string;
    type: string;
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: boolean;
};
/** Exact 1D Euler-Bernoulli dimensionless rotational stiffness 12*k_theta/(E*b*t^2) for a right-circular notch. */
export declare function circularNotchDimlessEB(tOverR: number, n?: number): number;
/** Schotborgh et al. (2005) FEA-fitted dimensionless circular-notch stiffness and rotational stress, x = sqrt(t/(2R)). */
export declare function circularNotchSchotborgh(tOverR: number): {
    k_dimless: number;
    stress_over_psi_e: number;
};
/** Paros & Weisbord (1965) simplified dimensionless rotational stiffness and Paros/Lobontiu Kt. */
export declare function circularNotchParos(tOverR: number): {
    k_dimless: number;
    kt: number;
};
export declare function flexure(q: FlexureRequest): {
    references?: Record<string, string> | undefined;
    warnings: string[];
    assumptions: string[];
    varying_end_load?: Record<string, unknown> | undefined;
    pure_moment?: Record<string, unknown> | undefined;
    width_mm: number;
    segment_count: number;
    initial_rotational_stiffness_n_mm_per_rad: number[];
    initial_rotational_stiffness_n_mm_per_deg: number[];
    conditions?: string | undefined;
    source?: string | undefined;
    status: "unknown" | "outside_model" | "screen" | "outside_measured_curve";
};
