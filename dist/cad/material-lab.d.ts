/** Optional, local bench tests. The app renders this catalog and passes readings back unchanged.
 * CAD outputs are small, fixed inputs without toolpaths, temperatures or printer commands.
 */
import { type GaugeTarget } from "./fit-gauge.js";
import { type Metric } from "./measurement-range.js";
import { type Setup } from "./test-conditions.js";
type Specimen = "section.stl" | "gauge.stl" | "reference.stl" | "soft.stl" | "pad.stl" | "engineering.3mf" | "flex.3mf";
export type LabRequest = {
    gauge?: GaugeTarget;
    action: "catalog" | "model" | "observe";
    test?: string;
    readings?: string;
    materials?: string[];
    setup?: Setup;
    report_input_errors?: boolean;
};
export declare function observe(id: string, raw: string, setup?: Setup): {
    limits: string;
    errorSpec?: import("./measurement-range.js").ErrorSpec | undefined;
    regime: string;
    referenceInput: number;
    metrics: Metric[];
    columns: string[];
    summary: string;
    count: number;
    scopeNote?: string | undefined;
    setup: Setup;
    geometry: string;
    reusable: boolean;
    test: string;
} | {
    limits: string;
    trace?: number[][] | undefined;
    referenceInput?: number | undefined;
    errorSpec?: import("./measurement-range.js").ErrorSpec | undefined;
    scopeNote?: string | undefined;
    setup: Setup;
    geometry: string;
    reusable: boolean;
    test: string;
    summary: string;
    metrics: Metric[];
    regime: string;
    count: number;
    columns: string[];
};
export declare function materialLab(q: LabRequest): Promise<{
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
        model: Specimen;
        instructions: string;
        columns: string[];
        minRows: number;
        paired: boolean;
        precision: boolean;
    }[];
    message?: undefined;
    process?: undefined;
    model?: undefined;
} | {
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
        metrics: Metric[];
        columns: string[];
        summary: string;
        count: number;
        scopeNote?: string | undefined;
        setup: Setup;
        geometry: string;
        reusable: boolean;
        test: string;
    } | {
        limits: string;
        trace?: number[][] | undefined;
        referenceInput?: number | undefined;
        errorSpec?: import("./measurement-range.js").ErrorSpec | undefined;
        scopeNote?: string | undefined;
        setup: Setup;
        geometry: string;
        reusable: boolean;
        test: string;
        summary: string;
        metrics: Metric[];
        regime: string;
        count: number;
        columns: string[];
    };
    tests?: undefined;
    message?: undefined;
    process?: undefined;
    model?: undefined;
} | {
    status: string;
    message: string;
    tests?: undefined;
    process?: undefined;
    model?: undefined;
} | {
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
        name: Specimen;
        sha256: string;
        base64: string;
    };
    tests?: undefined;
    message?: undefined;
}>;
export {};
