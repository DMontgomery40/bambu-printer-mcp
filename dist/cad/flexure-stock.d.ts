/** Grade-aware compliant-bridge and flexure-hinge layer.
 * Resolves per-zone library grades and axes via estimate.planning and strip-data/tension,
 * while preserving direct laboratory branches (modulus_mpa, measured_stress_strain, measured_moment_angle).
 * Never converts Shore hardness to modulus, never guesses an unreported axis, and never treats
 * uniaxial tension or break elongation as a flexural or reversible-strain certificate.
 */
import { type FlexureRequest, type FlexureSegment, type Range } from "./flexure.js";
import { type Exposure, type Treatment } from "./estimate.js";
import type { Axis, Grade } from "./materials.js";
export type StockFlexureSegment = FlexureSegment & {
    grade?: string;
    axis?: Axis;
    family?: string;
    exposure?: Exposure;
    treatment?: Treatment;
};
export type StockFlexureRequest = Omit<FlexureRequest, "segments"> & {
    segments: StockFlexureSegment[];
};
export declare const stockFlexureInput: {
    description: string;
    type: string;
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: boolean;
};
type SegmentEvidence = {
    label: string;
    resolved: boolean;
    basis: string;
    grade?: string;
    axis?: Axis;
    polymer?: string;
    role?: string;
    property?: string;
    bounds_mpa?: Range;
    underlying_basis?: string;
    coverage?: string;
    representative_grade?: string;
    is_tensile_proxy: boolean;
    summary?: string;
    caution?: string;
    reason?: string;
};
export declare function stockFlexure(q: StockFlexureRequest, all: Grade[]): {
    warnings: string[];
    limits: string;
    next: string;
    conditional_kinematics?: {
        basis: string;
        target_angle_deg: number;
        total_flat_span_mm: number;
        if_uniform_curvature_tip_mm: {
            x_mm: number;
            y_mm: number;
            chord_mm: number;
        };
        segments: {
            label: string;
            kind: "flat" | "circular_notch";
            span_mm: number;
            thickness_mm: number;
            if_full_angle_concentrates_here: {
                peak_strain: number;
                peak_strain_pct: number;
                min_bend_radius_mm: number | null;
            };
        }[];
        note: string;
    } | undefined;
    status: "unknown";
    width_mm: number;
    segment_count: number;
    segment_evidence: SegmentEvidence[];
} | {
    status: "unknown" | "outside_model" | "screen" | "outside_measured_curve" | "linearised_tension_scenario";
    segment_evidence: SegmentEvidence[];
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
};
export {};
