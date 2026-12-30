import { slicerReport } from "../counterpart/sliced-file.js";
import type { NativeNotice } from "./slice-notices.js";
type NativeSlice = {
    path: string;
    slicer_result?: unknown;
    notices?: NativeNotice[];
};
/** A slicer can succeed with a different process. Preserve its actual
 * verdict, keep the engineering reason separate and don't hand out a path
 * as though this were the requested result. */
export declare class SliceReviewError extends Error {
    readonly code: "process-mismatch" | "slicer-warning" | "slicer-error";
    readonly explanation: string;
    private readonly native;
    readonly report: ReturnType<typeof slicerReport>;
    constructor(code: "process-mismatch" | "slicer-warning" | "slicer-error", explanation: string, native: unknown, notices?: NativeNotice[]);
    toolError(tool: string): {
        isError: boolean;
        structuredContent: {
            suggestion: string;
            slicer_report?: import("../counterpart/sliced-file.js").SlicerReport | undefined;
            slicer_result?: {} | null | undefined;
            printOutcome?: string | undefined;
            tool: string;
            code: "process-mismatch" | "slicer-warning" | "slicer-error";
            status: string;
            retryable: boolean;
            message: string;
        };
        content: {
            type: "text";
            text: string;
        }[];
    };
}
export declare function mismatch(output: NativeSlice, reason: unknown): SliceReviewError;
type Ask = (params: {
    mode: "form";
    message: string;
    requestedSchema: {
        type: "object";
        required: string[];
        properties: {
            confirmed: {
                type: "boolean";
                title: string;
                default: false;
            };
        };
    };
}) => Promise<{
    action: string;
    content?: {
        [key: string]: unknown;
    };
}>;
/** Only for a new automatic slice on a direct print tool. slice_stl returns
 * the advice to its caller, and an already-sliced file stays on its existing
 * inspection path. Neither goes through this prompt a second time. */
export declare function reviewAutoSlice(output: NativeSlice, ask?: Ask): Promise<string>;
export {};
