/** Small displacement, simply supported beam loaded at the centre.
 *
 * At one force and dwell, travel = a*(L/100)^3 + b*(L/100) + c.
 * a = F*100^3/(48 EI), b = F*100/(4 kGA). The nonnegative intercept
 * can include local compliance and fixture motion. It is not assigned to
 * the filament. An unknown or changing fixture can swamp the shear term.
 * We solve for a feasible set, never a least-squares point with hidden
 * negative compliance. This is a shop screen, not an ASTM test.
 */
import type { ErrorSpec, Metric } from "./measurement-range.js";
import type { testScope } from "./test-conditions.js";
type Scope = ReturnType<typeof testScope>;
type Band = {
    span: number;
    min: number;
    max: number;
};
export declare function spanFit(bands: Band[], load: number, errors: ErrorSpec | undefined, depth: number, shared: boolean): {
    fits: Metric[];
    note: string;
};
export declare function sectionObservation(scope: Scope, rows: number[][], columns: string[], errorSpec?: ErrorSpec): {
    limits: string;
    errorSpec?: ErrorSpec | undefined;
    regime: string;
    referenceInput: number;
    metrics: Metric[];
    columns: string[];
    summary: string;
    count: number;
    scopeNote?: string | undefined;
    setup: import("./test-conditions.js").Setup;
    geometry: string;
    reusable: boolean;
    test: string;
};
export {};
