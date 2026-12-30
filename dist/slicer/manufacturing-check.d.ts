import type { RegionalSetting } from "./section-settings.js";
import { type SectionSettings } from "./section-settings.js";
/**
 * Exact-artifact post-slice manufacturing verifier.
 *
 * Inspects the actual sliced G-code (inside a sliced .3mf or textual .gcode) to detect
 * real-world print killers that slicer CLI warnings miss — especially broad external
 * unsupported roofs/bridges, isolated mid-air floating extrusions, fast solid overlays on
 * top of fragile unsupported roofs, and custom filament overlays that drop nozzle
 * temperature far below their matched base preset without reducing volumetric flow.
 *
 * Shared by bambu-printer-mcp and mcp-3D-printer-server. Never second-guesses calibrated
 * printer/system filament presets or mutates user-authored 3MFs.
 */
export type ManufacturingSeverity = "advisory" | "review_required" | "refused";
export type ManufacturingVerdict = "pass" | "advisory" | "review_required" | "refused";
export type ManufacturingCoverage = "complete" | "partial" | "unavailable";
export interface FilamentProvenanceHint {
    /** Zero-based logical filament/tool index matching G-code T0, T1, ... */
    filamentIndex: number;
    name: string;
    material: string;
    basePreset: string;
    baseNozzleTemp?: number;
    customNozzleTemp?: number;
    baseMaxVolumetricSpeed?: number;
    customMaxVolumetricSpeed?: number;
    customNozzleTempRange?: [number, number];
}
export interface ManufacturingFinding {
    id: string;
    code: "floating_extrusion" | "unsupported_external_bridge" | "free_air_hairpin" | "fast_solid_over_fragile_bridge" | "unverified_custom_filament_envelope" | "dormant_bridge_speed_override" | "petg_crossing_infill" | "verification_incomplete";
    severity: ManufacturingSeverity;
    layer_range?: [number, number];
    z_range?: [number, number];
    bounds_mm?: {
        min: [number, number];
        max: [number, number];
    };
    max_unsupported_span_mm?: number;
    longest_unsupported_path_mm?: number;
    unsupported_length_mm?: number;
    span_count?: number;
    detail: string;
    action: string;
}
export interface ManufacturingReport {
    schema: "manufacturing-report/1";
    artifact_sha256?: string;
    plate_index: number;
    plates_checked?: number[];
    coverage: ManufacturingCoverage;
    verdict: ManufacturingVerdict;
    summary: string;
    objects: {
        count: number;
        label_object_enabled: boolean;
        skip_object_ready: boolean;
    };
    resolved_process: {
        /** Shared by all depositing tools, omitted when their values differ. */
        material?: string;
        /** Logical T numbers on this plate, not slots in the printer inventory. */
        depositing_tools?: Array<{
            tool: number;
            material?: string;
            nozzle_temp_c?: number;
            bed_temp_c?: number;
            filament_bridge_speed_mms?: number;
            override_process_overhang_speed?: boolean;
        }>;
        nozzle_diameter_mm?: number;
        layer_height_mm?: number;
        nozzle_temp_c?: number;
        bed_temp_c?: number;
        support_enabled: boolean;
        support_used: boolean;
        sparse_infill_pattern?: string;
        /** Nominal settings for cad_materials.beam.printed, not part measurements. */
        construction?: SectionSettings;
        construction_note?: string;
        bridge_speed_mms?: number;
        filament_bridge_speed_mms?: number;
        override_process_overhang_speed?: boolean;
        thick_bridges?: boolean;
        sustained_max_mvs_mm3s?: number;
        peak_first_layer_mvs_mm3s?: number;
    };
    findings: ManufacturingFinding[];
}
export interface AnalyzeGcodeOptions {
    plateIndex?: number;
    artifactSha256?: string;
    projectSettings?: Record<string, unknown>;
    regionalSectionSettings?: RegionalSetting[];
    sliceInfoXml?: string;
    filamentProvenance?: (FilamentProvenanceHint | null | undefined)[];
}
/**
 * Analyze textual G-code (+ optional 3MF project_settings / slice_info metadata) using
 * streaming line iteration and bounded supercover spatial indexing.
 */
export declare function analyzeSlicedGcode(gcode: string, options?: AnalyzeGcodeOptions): ManufacturingReport;
/**
 * Inspect a sliced .3mf or textual .gcode file on disk.
 * Never throws on malformed/binary files: returns coverage: "unavailable" + verdict: "advisory"
 * so an incomplete check never masquerades as a verified pass.
 */
export declare function analyzeSlicedArtifact(filePath: string, options?: Omit<AnalyzeGcodeOptions, "artifactSha256" | "projectSettings" | "sliceInfoXml"> & {
    allPlates?: boolean;
}): Promise<ManufacturingReport>;
/** Merge blocking/review-required manufacturing findings into an existing slicer_report message. */
export declare function mergeManufacturingIntoSlicerReport<T extends {
    failed: boolean;
    message?: string;
} | undefined>(report: T, mfg: ManufacturingReport | undefined): T;
