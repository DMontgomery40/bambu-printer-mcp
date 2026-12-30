import type { Grade } from "./materials.js";
type Kind = "temperature" | "creep" | "dimension" | "warp" | "fixture" | "weather" | "fatigue";
type Named = {
    source: string;
    grade: string;
    polymer: string;
    anneal?: string;
};
type Creep = Named & {
    series: string;
    reading_mm: number[];
    day: number[];
    reference_mm?: number;
    mass_g?: number;
    large_motion?: boolean;
    after_heat?: {
        temperature_c: number;
        duration_h: number;
        reading_mm: number;
    };
};
type Length = Named & {
    actual_mm: number;
    nominal_mm: number;
    warp?: {
        cells: string;
        printer: string;
        score: number;
    };
};
type Fixture = Named & {
    protocol: keyof typeof protocols;
    hook_break_kgf?: number;
    tensile_break_kgf?: number[];
    interlayer_break_kgf?: number[];
    alternate_interlayer?: {
        setting: string;
        break_kgf: number[];
    };
    off_section?: boolean;
    retighten_deg?: number[];
};
type Condition = {
    regime: string;
    condition: string;
    value: number;
    n?: number;
    sd?: number;
};
type Weather = Named & {
    control?: Condition;
    metric: string;
    observations: Condition[];
};
import { type Curve, type Series } from "./fatigue.js";
export { endurance } from "./fatigue.js";
type Data = {
    sources: Record<string, {
        url: string;
        sha256: string;
        author: string;
    }>;
    creep: Creep[];
    dimensions: Length[];
    fixtures: Fixture[];
    weather: Weather[];
    cycles: Series[];
    curves?: Curve[];
};
export declare const serviceInput: {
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
export type ServiceRequest = {
    grade: string;
    family?: string;
    kind: Kind;
    study?: string;
    detail?: boolean;
    offset?: number;
    treatment?: "annealed" | "as_printed";
    temperature_c?: number;
    through_c?: number;
    reference_c?: number;
    anneal_c?: number;
    test_mode?: "tensile" | "flexure";
    axis?: "xy" | "z" | "edge";
    area_mm2?: number;
    days?: number;
    fixture_mass_g?: number;
    initial_travel_mm?: number;
    length_mm?: number;
    metric?: string;
    regime?: string;
    mode?: string;
    min_mpa?: number;
    max_mpa?: number;
    print_angle_deg?: number;
    amplitude_mpa?: number;
    stress_ratio?: number;
    frequency_hz?: number;
    target_cycles?: number;
    nozzle_mm?: number;
    print_speed_mm_s?: number;
    nozzle_c?: number;
};
declare const protocols: {
    black_X1C: string;
    three_wall: string;
    ten_ASA: string;
    pull_4mm: string;
};
export declare function service(input: ServiceRequest, all: Grade[], d?: Data): {
    status: string;
    request: ServiceRequest;
    scope: string;
    available: {
        anneal_c?: number | undefined;
        grade: string;
        study: string;
        axis: "xy" | "z";
        test_mode: "tensile" | "flexure";
    }[];
    next: string;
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
} | {
    status: string;
    request: ServiceRequest;
    scope: string;
    next: string;
    sustained: undefined;
} | {
    next: string;
    annealed_available?: number | undefined;
    status: string;
    request: ServiceRequest;
    scope: string;
    sustained?: undefined;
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
        protocol: keyof typeof protocols;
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
        control?: Condition;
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
};
