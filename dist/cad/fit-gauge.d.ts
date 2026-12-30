import type { Metric } from "./measurement-range.js";
export type GaugeTarget = {
    feature: "outside" | "opening";
    drawing_mm?: number;
    target_mm?: number;
    allowed_error_mm?: number;
};
export declare const dimensions: number[];
export declare const columns: string[];
export declare function gaugeSummary(metrics: Metric[]): string;
/** Piecewise linear response through the measured levels. The outer-point line
 * is evaluated on the unused middle size first to expose a poor scale-only rule.
 * The lower and upper envelopes are interpolated in dimension space, not as
 * independent errors on the correlated scale and intercept. */
export declare function gaugePrediction(metrics: Metric[], q: GaugeTarget): {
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
