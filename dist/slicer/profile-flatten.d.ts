/**
 * BambuStudio CLI profile flattener.
 *
 * Background: BambuStudio's bundled profile JSONs (Resources/profiles/BBL/...)
 * use an `inherits` chain that the GUI resolves at runtime but the CLI does
 * not. Passing a leaf profile straight to `--load-settings` / `--load-filaments`
 * yields a partial config and the slicer asserts (e.g. `nozzle_volume_type
 * not found` -> SIGSEGV / assertion in MutablePolygon.cpp / Geometry.hpp).
 * See https://github.com/bambulab/BambuStudio/issues/9636 and #9968.
 *
 * This module:
 *   1. Indexes every BBL profile JSON by its `name` field.
 *   2. Recursively walks `inherits`, deep-merging parent into child, and
 *      applies each level's `include` templates (G-code templates for
 *      machines, per-variant defaults for filaments) the way the GUI does.
 *   3. Derives `nozzle_volume_type` from `default_nozzle_volume_type[0]`
 *      (the GUI does this implicitly; the CLI doesn't).
 *   4. Validates the model in `BBL/cli_config.json` and merges its CLI-specific
 *      machine_limits where supplied for safe accelerations / jerks.
 *   5. Writes the flattened JSON to a temp file the caller passes to
 *      BambuStudio CLI.
 *
 * BBL only. Other vendors are out of scope and rejected explicitly so we
 * fail loud rather than producing dangerous gcode for hardware we don't own.
 */
import { type PlateRect } from "./prime-tower-placement.js";
import { type FilamentNozzle, type StudioFlow } from "../h3c-nozzles.js";
export type ProfileKind = "machine" | "process" | "filament";
export interface FlattenedProfiles {
    machinePath: string;
    processPath: string;
    filamentPaths: string[];
    /** Diagnostics for callers / logs. Not part of the slicer invocation. */
    meta: {
        profilesRoot: string;
        machineLeafName: string;
        processLeafName: string;
        filamentLeafNames: string[];
        /** False only for an explicit standalone custom machine. */
        cliConfigValidated: boolean;
        /** Some validated official model configs intentionally have no limits. */
        cliOverlayApplied: boolean;
    };
}
export interface FlattenOptions {
    /** e.g. "Bambu Lab H2S 0.4 nozzle" */
    machineLeaf: string;
    /** e.g. "0.20mm Standard @BBL H2S" */
    processLeaf: string;
    /** e.g. ["Bambu PLA Basic @BBL H2S"] */
    filamentLeaves: string[];
    /** Absolute path to `.../Resources/profiles`. */
    profilesRoot: string;
    /** Configured BBL directories for custom process/filament dependencies only. */
    userProfileRoots?: string[];
    /** Where to write flattened temp files. */
    tempDir: string;
    /** Vendor subdir under profilesRoot. Currently only "BBL" supported. */
    vendor?: string;
    /**
     * Primary extruder flow. H3C's interchangeable hotends are independent
     * of this setting and have their own per-filament map.
     * If omitted we use `default_nozzle_volume_type` from the profile tree
     * (= "Standard" on stock BBL machines). Pass "High Flow" when HF
     * nozzles are installed.
     */
    nozzleVolumeType?: StudioFlow;
    filamentNozzles?: FilamentNozzle[];
    /** BambuStudio display name, e.g. "Textured PEI Plate" or "Cool Plate". */
    bedType?: string;
    /** Actual input configs, including user overrides on top of BBL parents. */
    sourceProfiles?: {
        machine?: Record<string, unknown>;
        process?: Record<string, unknown>;
        filaments?: (Record<string, unknown> | undefined)[];
    };
    /**
     * Positional `#RRGGBB` colour per filament slot (e.g. from the input 3MF
     * project or the caller). Missing entries keep the profile's own colour or
     * fall back to DEFAULT_FILAMENT_COLOUR.
     */
    filamentColours?: (string | undefined)[];
    /** Saved per-plate positions, used only when the process sets no position. */
    projectTowerPosition?: {
        wipe_tower_x?: unknown;
        wipe_tower_y?: unknown;
    };
    /** Transformed XY object bounding boxes, for collision-free prime tower placement: one plate's, or a function giving every plate's. A plate's place in the build grid depends on the bed. */
    plateFootprints?: PlateRect[] | ((printableArea: unknown) => Promise<PlateRect[][]>);
}
interface IndexedProfile {
    filePath: string;
    data: Record<string, unknown>;
}
/** Name index plus unreadable JSON files, reported when a name is missing. */
type NameIndex = Map<string, IndexedProfile> & {
    malformed?: string[];
};
export declare function flattenByName(leafName: string, index: NameIndex, visiting?: Set<string>, memo?: Map<string, Record<string, unknown>>): Record<string, unknown>;
/** Resolve bundled machine defaults before choosing process and filament leaves. */
export declare function resolveBblMachineProfile(profilesRoot: string, machineLeaf: string): Promise<Record<string, unknown>>;
/**
 * Resolve a BBL filament profile by its `name`, walking `inherits` like the slicer
 * does. Used by set_ams_slot to read filament_id, type and temperature range.
 */
export declare function resolveBblFilamentProfile(profilesRoot: string, filamentName: string): Promise<Record<string, unknown>>;
/**
 * The H3C has a separate hotend for 2.85 mm TPU. TPU thicker than 2.5 mm prints only
 * there, and no other filament does (Bambu Studio v02.09.02.65: PrintConfig.cpp:1569, FilamentGroup.cpp:43). Its CLI
 * can't be left to refuse a mismatch: it slices 2.85 mm TPU for a Standard hotend and exits 0.
 */
export declare function assertH3cFilamentPath(filamentFlats: Record<string, unknown>[], flows: string[]): void;
/** Best-effort extruder count for fallback nozzle_volume_type sizing. */
/** BambuStudio's built-in filament_colour default. */
export declare const DEFAULT_FILAMENT_COLOUR = "#00AE42";
/**
 * A designer project_settings.config carries flush_volumes_matrix (N*N) and
 * flush_volumes_vector (2*N) sized for its own filament count. When reused as a
 * process template for a different number of filaments (e.g. a 2-colour plate
 * using a 1-colour project template), Bambu Studio rejects the mismatched size.
 */
/**
 * Merge caller/custom positional filament colours with a 3MF project's embedded
 * filament_colour list:
 * - When a single profile was expanded across a multi-slot project, expand a
 *   single colour entry alongside it so length matches targetCount.
 * - For mixed [custom, null] entries (where null slots carry undefined), keep
 *   each custom colour and fall back per slot to the project's colour.
 */
export declare function resolveFilamentColoursForBundle(optionColours: (string | undefined)[] | undefined, projectColours: string[] | undefined, targetCount: number, expandedFromSingle?: boolean): (string | undefined)[] | undefined;
export declare function stripMismatchedFlushVolumes(processFlat: Record<string, unknown>, filamentCount: number): boolean;
/**
 * Flatten the leaf profiles, post-process for CLI, and write to temp files.
 *
 * Throws on unknown leaf names, missing profilesRoot, or cycles.
 */
export declare function flattenForCli(opts: FlattenOptions): Promise<FlattenedProfiles>;
/**
 * Given the SLICER_PATH (path to BambuStudio executable), walk up to the
 * profile directory for that installation (macOS, Windows, or Linux prefix).
 *
 * Override via BAMBU_PROFILES_ROOT env.
 */
export declare function detectProfilesRoot(slicerPath?: string, slicerType?: string): string;
export {};
