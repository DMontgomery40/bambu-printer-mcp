export interface DesignSliceProcessIntent {
    goals: string[];
    clear_slots?: number[];
    direction_deg?: number;
    trial?: string;
}
export interface DesignSliceSlicer {
    wallLoops?: number;
    layerHeightMm?: number;
    sparseInfillDensity?: string;
    quality?: "draft" | "fine" | "standard";
    strength?: "standard" | "strong" | "max";
    enableSupport?: boolean;
    supportType?: "normal(auto)" | "tree(auto)";
    processIntent?: DesignSliceProcessIntent;
}
export interface DesignSliceMachine {
    model?: string;
    nozzleDiameterMm?: number;
}
export interface DesignSliceRecord {
    version: 1;
    sourceSha256: string;
    plateIndex: number;
    slicer: DesignSliceSlicer;
    machine?: DesignSliceMachine;
}
export interface CapturedDesignSliceSource {
    outputPath: string;
    stlPath: string;
    sourceSha256: string;
    size: number;
    mtimeMs: number;
    ctimeMs: number;
    ino: number;
}
/**
 * Captures the source file's SHA-256 prior to slicing, ONLY inside a scoped
 * Counterpart code design pass (`COUNTERPART_DESIGN_PASS==="code"` and
 * `COUNTERPART_PASS_STOCK` set) and never for cache_only/recipe_only probes.
 * Full slices with `section_probe` are captured normally.
 */
export declare function captureDesignSliceSource(args: Record<string, unknown> | undefined): Promise<CapturedDesignSliceSource | undefined>;
/**
 * Extracts ONLY explicit, recognized design-process inputs from `slice_stl` args
 * matching `printerSlicerSchema`. Never infers values from profiles or defaults.
 * Returns `{}` when no explicit design-process inputs were supplied.
 */
export declare function extractDesignSliceSlicer(args: Record<string, unknown> | undefined): DesignSliceSlicer;
/**
 * Appends compact JSON line(s) to `design-slices.ndjson` (0600, O_NOFOLLOW) on
 * a completed scoped code-worker slice:
 * - Accepted slice (including full `section_probe` slices): writes explicit `slicer`
 *   fields (or `{}` when none were given) for every resolved plate.
 * - Refused / failed / `review_required` slice: writes an invalidation record with
 *   `slicer: {}` so an older trial cannot stand in for the rejected slice.
 * Never throws or modifies the MCP tool response.
 */
export declare function recordDesignSlice(captured: CapturedDesignSliceSource | undefined, params: {
    args: Record<string, unknown> | undefined;
    slicedPath?: string;
    slicerResult?: unknown;
    slicerReport?: {
        failed?: boolean;
        plate_count?: number;
    };
    manufacturingReport?: {
        verdict?: string;
    };
    machine?: DesignSliceMachine;
    invalidated?: boolean;
}): Promise<void>;
