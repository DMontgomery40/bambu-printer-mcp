import type { ServiceRequest } from "./service.js";
type Named = {
    source: string;
    grade: string;
    polymer: string;
};
type Point = {
    amplitude_mpa: number;
    min_mpa?: number;
    max_mpa?: number;
    cycles: number;
    outcome: string;
};
export type Series = Named & {
    mode: string;
    r: number;
    hz: number;
    settings: Record<string, unknown>;
    specimens: Point[];
};
export type Curve = Named & {
    r: number;
    hz: number;
    print_angle_deg: number;
    uts_mpa: number;
    k: number;
    reference_cycles: number;
    amplitude_at_reference_mpa: number;
};
/** Kaplan-Meier product limit on one amplitude and process. In a tie failures
 * precede run-outs. For uncensored points use a separate center on log life.
 * With two specimens a KM median is the first failure, not a typical midpoint. */
export declare function endurance(points: Point[], target?: number): {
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
} | {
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
} | {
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
};
export declare function stresses(q: ServiceRequest): ServiceRequest;
export declare function fatigue(row: Series, q: ServiceRequest, others: Series[]): {
    levels: ({
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
    levels: ({
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
    levels: ({
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
        points?: Point[] | undefined;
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
};
export declare function publishedFits(rows: Curve[], q: ServiceRequest): {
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
};
export {};
