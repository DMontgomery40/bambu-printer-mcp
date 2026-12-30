export type BeamEvidenceStatus = "observed" | "inconclusive" | "absent";
export interface BeamEvidenceOptions {
    /** 1-based plate index to inspect (defaults to first sliced plate in the 3MF). */
    plateIndex?: number;
    /** Expected consecutive layers per interlocking band (defaults to project config or 2). */
    beamLayerCount?: number;
    /** Nominal interlocking beam width in mm (defaults to project config or 0.8). */
    beamWidthMm?: number;
    /** Optional XY occupancy grid pitch in mm (defaults to clamp(beamWidthMm / 2, 0.25, 0.6)). */
    cellSizeMm?: number;
    /** Cap on total layers processed (default 2000). */
    maxLayers?: number;
    /** Cap on distinct XY cells rasterized per layer (default 200000). */
    maxCellsPerLayer?: number;
    /** Whole-plate storage bound, in addition to the per-layer limit. */
    maxCells?: number;
}
export interface BeamToolPairEvidence {
    tools: [number, number];
    bidirectional_transitions: number;
    band_aligned_transitions: number;
    a_to_b_cells: number;
    b_to_a_cells: number;
    oscillating_cells: number;
    peak_transition_min_swaps: number;
    sample_transition_z_mm: number[];
    observed_band_period_layers: number | null;
    band_period_ratio: number | null;
}
export interface BeamEvidenceResult {
    schema: "beam-evidence/1";
    status: BeamEvidenceStatus;
    plate_index: number;
    config_declared: {
        interlocking_beam: boolean | null;
        beam_layer_count: number | null;
        beam_width_mm: number | null;
        interlocking_depth: number | null;
        boundary_avoidance: number | null;
        orientation_deg: number | null;
    };
    scope: {
        method: "part_road_xy_band_occupancy_relabel";
        part_features_only: true;
        excluded_features: string[];
        cell_size_mm: number;
        expected_band_layers: number;
        total_layers_parsed: number;
        multi_tool_layers: number;
        tools_observed: number[];
        deposition_moves: number;
        untagged_moves: number;
        unknown_features: string[];
        caps_hit: boolean;
    };
    evidence: {
        tool_pairs: BeamToolPairEvidence[];
        total_oscillating_cells: number;
        total_bidirectional_transitions: number;
    };
    limits: string[];
    summary: string;
}
export declare function analyzeBeamInterlockingGcode(gcode: string, diameters: number[], options?: BeamEvidenceOptions & {
    plateIndex?: number;
    configDeclared?: BeamEvidenceResult["config_declared"];
}): BeamEvidenceResult;
/** The main verifier already has checked archive entries and the selected plate's overrides. */
export declare function beamEvidenceForPlate(program: string | undefined, config: Record<string, unknown>, options?: BeamEvidenceOptions, reason?: string): BeamEvidenceResult;
export declare function verifyBeamInterlocking3mf(bytes: Buffer | Uint8Array, options?: BeamEvidenceOptions): Promise<BeamEvidenceResult>;
