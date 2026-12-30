import { type NativeNotice } from "./slice-notices.js";
/**
 * Finished slices kept for reuse: slicing the same model the same way again (Print Again, or Print after a
 * client's estimate) restores the slicer's outputs instead of running it. A slicer run is identified by exactly
 * what it was given: the slicer executable (its path, size and modification time, so an update slices again),
 * this server's version, and its full argument list, with every input file replaced by its content hash and every
 * output location by a placeholder. Profiles, filament files, the model and generated override files are all
 * arguments, so editing any of them slices again. A run whose arguments name any other directory (its contents
 * can't be hashed) is never cached, nor is a failed slice. Presets the slicer finds by itself, not named in its
 * arguments (its own bundled system presets), count through the executable: a slicer update slices again.
 *
 * SLICE_CACHE=off turns it off; SLICE_CACHE_DIR moves it (default ~/.cache/<package name>/slices). The newest
 * SLICE_CACHE_ENTRIES (default 16) slices are kept.
 */
export interface SlicerRun {
    /** Only normalized, bounded diagnostics. Preserve these with a cache hit
     * even when the original CLI didn't write any result.json. */
    notices?: NativeNotice[];
    command: string;
    args: string[];
    /** What the slicer writes, kept and restored: files, or directories it fills. */
    outputs: string[];
    /** Folders it writes into that aren't kept as a whole (an --outputdir shared with other files). */
    locations?: string[];
    /** Controlled staged profile directories (e.g. Orca BBL.opc --datadir) hashed by sorted file contents. */
    stagedDirs?: string[];
    /** Explicit input file paths (such as positional models) that must always be hashed by contents. */
    inputs?: string[];
}
export interface SliceRecipe {
    sha256: string;
    scope: "local" | "session";
}
export interface SliceProbe {
    /** When true, resolve and record `result` then abort before restoring cache or launching the slicer. */
    only: boolean;
    /** Top-level postprocessing / multi-pass inputs (e.g. pauseAtLayers, insert sites) not yet in pass-1 CLI args. */
    extra?: Record<string, unknown>;
    /** Populated on the first resolved pass so multi-pass slices match `recipe_only: true`. */
    result?: SliceRecipe;
}
export declare class SliceCacheMiss extends Error {
    constructor();
}
export declare function cachedSliceOrMiss<T>(pending: Promise<T>): Promise<T | undefined>;
export declare const cacheMissResult: (recipe?: SliceRecipe) => {
    content: {
        type: "text";
        text: string;
    }[];
    structuredContent: {
        slice_recipe?: SliceRecipe | undefined;
        cache_miss: boolean;
    };
};
export declare const recipeOnlyResult: (recipe: SliceRecipe) => {
    content: {
        type: "text";
        text: string;
    }[];
    structuredContent: {
        recipe_only: boolean;
        slice_recipe: SliceRecipe;
    };
};
export declare function sliceCacheRoot(): string;
/** The run's cache key, or undefined when it can't be cached on disk. Always populates `probe` when provided. */
export declare function sliceCacheKey(run: SlicerRun, probe?: SliceProbe): Promise<string | undefined>;
/** Records a deterministic session-scoped recipe for remote slicing (`orca-slicer-api`) before any HTTP request. */
export declare function recordRemoteSliceRecipe(probe: SliceProbe | undefined, input: {
    endpoint: string;
    inputPath: string;
    machinePath: string;
    processPath: string;
    filamentPaths: string[];
    options: Record<string, unknown>;
}): Promise<void>;
/** Puts a kept slice's outputs where this run would write them; false when there is none. */
export declare function restoreSlice(key: string, run: SlicerRun): Promise<boolean>;
/** Keeps a finished slice's outputs, whole or not at all; a failure to keep it never fails the slice. */
export declare function keepSlice(key: string, run: SlicerRun): Promise<void>;
