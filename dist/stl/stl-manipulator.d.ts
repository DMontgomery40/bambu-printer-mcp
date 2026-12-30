import { type NativeNotice } from "../slicer/slice-notices.js";
import type { RegionalSetting } from "../slicer/section-settings.js";
import { type SlicePlan } from "../slicer/process-slice.js";
import { type FilamentNozzle, type StudioFlow } from "../h3c-nozzles.js";
import { type InsertPlan } from "../slicer/insert-check.js";
import type * as THREE from 'three';
import { EventEmitter } from 'events';
import { type SliceProbe } from '../slicer/slice-cache.js';
import { type ProcessOverrides } from '../slicer/process-overrides.js';
export type ProgressCallback = (progress: number, message?: string) => void;
export type OperationResult = {
    success: boolean;
    filePath?: string;
    error?: string;
    operationId: string;
};
export type TransformationType = 'scale' | 'rotate' | 'translate' | 'extendBase' | 'customModify';
export type TransformationAxis = 'x' | 'y' | 'z' | 'all';
export type BoundingBox = {
    min: THREE.Vector3;
    max: THREE.Vector3;
    center: THREE.Vector3;
    dimensions: THREE.Vector3;
};
export type TransformationParams = {
    type: TransformationType;
    axis?: TransformationAxis;
    value: number | number[];
    relative?: boolean;
    selectionBounds?: THREE.Box3;
};
export declare const SLICER_TYPES: readonly ["bambustudio", "orcaslicer", "orcaslicer-bambulab", "orca-slicer-api", "prusaslicer", "cura", "slic3r"];
export type SlicerType = typeof SLICER_TYPES[number];
export declare function normalizeSlicerType(rawSlicerType: string): SlicerType;
export declare function isBambuCompatibleSlicer(slicerType: SlicerType): boolean;
export interface BambuSliceOptions {
    /** The request's own cancellation: aborting it stops the slicer (the MCP client cancelled the call). */
    signal?: AbortSignal;
    uptodate?: boolean;
    repetitions?: number;
    orient?: boolean;
    arrange?: boolean;
    ensureOnBed?: boolean;
    cloneObjects?: string;
    skipObjects?: string;
    loadFilaments?: string;
    loadFilamentIds?: string;
    filamentColours?: (string | undefined)[];
    bedType?: string;
    nozzleType?: string;
    nozzleVolumeType?: StudioFlow;
    filamentNozzles?: FilamentNozzle[];
    enableTimelapse?: boolean;
    allowMixTemp?: boolean;
    scale?: number;
    rotate?: number;
    rotateX?: number;
    rotateY?: number;
    minSave?: boolean;
    skipModifiedGcodes?: boolean;
    slicePlate?: number;
    processOverrides?: ProcessOverrides;
    /** Internal. One-based active finish slots, empty for a common process. */
    clearSlots?: number[];
    cacheOnly?: boolean;
    probe?: SliceProbe;
    insertMaps?: boolean;
    pauseAtLayers?: number[];
    fixedInsertLayout?: boolean;
    /** The initial project still owns filament declarations if Studio reopens its native plate for a pause. */
    originalFilamentProject?: string;
    customGcodesFile?: string;
}
/** Bambu Studio's or OrcaSlicer's own result.json, parsed verbatim. */
export type SlicerResult = Record<string, unknown>;
/** A sliced file, with the slicer's own result.json when it wrote one. */
export type SliceOutput = {
    path: string;
    insert_plan?: InsertPlan;
    process_plan?: SlicePlan;
    source_regions?: RegionalSetting[];
    notices?: NativeNotice[];
    slicer_result?: SlicerResult;
};
/**
 * A slicer failure that keeps the slicer's own result.json. The message starts
 * with the slicer's own words (`slicerText`), when it gave any, then `detail`.
 */
export declare class SlicerRunError extends Error {
    readonly slicerResult?: SlicerResult | undefined;
    readonly slicerText: string;
    /** What a person is told for a slicer's refusal: a plain sentence, never its own words (src/slicer/slicer-messages.ts). */
    readonly plain?: string;
    /** The slicer's words and this server's detail, after the plain sentence: what slicer_report.slicer_message keeps. */
    readonly words: string;
    constructor(detail: string, slicerResult?: SlicerResult | undefined);
}
export declare class STLManipulator extends EventEmitter {
    private tempDir;
    private activeOperations;
    constructor(tempDir?: string);
    /**
     * Generate a unique operation ID
     */
    private generateOperationId;
    /**
     * A new folder for one slice's outputs, under TEMP_DIR/slices. A sliced file's path stays valid for a day after
     * its slice (callers print from it); older slice folders are removed as new slices start.
     */
    private newSliceFolder;
    private getAvailableProfileRoots;
    private findProfileFile;
    private buildFilamentIdIndex;
    private readJsonFile;
    private stripAbsoluteExtruderResets;
    private sanitizeProcessForOrca;
    /** Orca slices with absolute E distances; per-layer `G92 E0` resets would break them. */
    private useAbsoluteExtrusionForOrca;
    private writeTempJson;
    private resolveBambuLikeSettingsBundle;
    /** Resolve BBL dependencies before invoking the CLI; failures stop the slice. */
    private maybeFlattenBundle;
    /**
     * The CLI applies every key in every --load-settings/--load-filaments file,
     * so machine settings carried by a process or filament file (for example a
     * template 3MF's project_settings from another printer) would replace the
     * selected preset's start G-code, model, and bed geometry. The machine
     * preset owns those keys; drop them from the other profiles.
     */
    private isolateMachineSettings;
    /** --load-filaments is positional; a single override must cover every project slot. */
    private expandProjectFilaments;
    private resolveBambuStudioBedType;
    /**
     * Load STL file and return geometry and bounding box
     */
    private loadSTL;
    /**
     * Save a geometry to STL file
     */
    private saveSTL;
    /**
     * Get comprehensive information about an STL file
     */
    getSTLInfo(stlFilePath: string): Promise<{
        filePath: string;
        fileName: string;
        fileSize: number;
        boundingBox: BoundingBox;
        vertexCount: number;
        faceCount: number;
        objects?: Array<{
            name: string;
            vertexCount: number;
            faceCount: number;
            boundingBox: BoundingBox;
        }>;
    }>;
    /**
     * Extract mesh info from a 3MF file by parsing the XML object models.
     */
    private get3MFInfo;
    /**
     * Scale an STL model uniformly or along specific axes
     */
    scaleSTL(stlFilePath: string, scaleFactors: number | [number, number, number], progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Apply slice_stl's scale and rotations to a copy of the mesh as OrcaSlicer's
     * CLI would, about the model's centre. Orca adds each --rotate* to the
     * object's Euler angles (ModelVolume::rotate), so the result rotates about X,
     * then Y, then Z whatever the argument order, after scaling. The slicer then
     * places the result on the plate.
     */
    private transformMeshForCli;
    /**
     * Rotate an STL model around specific axes
     */
    rotateSTL(stlFilePath: string, rotationAngles: [number, number, number], // [x, y, z] in degrees
    progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Translate (move) an STL model along specific axes
     */
    translateSTL(stlFilePath: string, translationValues: [number, number, number], // [x, y, z] in mm
    progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Cancel an ongoing operation
     */
    cancelOperation(operationId: string): boolean;
    /**
     * Generate an SVG visualization of an STL file from multiple angles
     * @param stlFilePath Path to the STL file
     * @param width Width of each view in pixels
     * @param height Height of each view in pixels
     * @param progressCallback Optional callback for progress updates
     * @returns Path to the generated SVG file
     */
    generateVisualization(stlFilePath: string, width?: number, height?: number, progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Apply a specific transformation to a selected section of an STL file
     * This allows for targeted modifications of specific parts of a model
     */
    modifySection(stlFilePath: string, selection: THREE.Box3 | 'top' | 'bottom' | 'center', transformation: TransformationParams, progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Enhanced version of extendBase with progress reporting
     * @param stlFilePath Path to the input STL file
     * @param extensionInches Amount to extend base in inches
     * @param progressCallback Optional callback for progress updates
     * @returns Path to the modified STL file
     */
    extendBase(stlFilePath: string, extensionInches: number, progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Slice an STL or 3MF file using the specified slicer
     * @param stlFilePath Path to the input STL or 3MF file
     * @param slicerType Type of slicer (prusaslicer, cura, slic3r, orcaslicer, bambustudio)
     * @param slicerPath Path to the slicer executable
     * @param slicerProfile Optional path to the slicer profile/config file
     * @param progressCallback Optional callback for progress updates
     * @param printerPreset Optional BambuStudio printer preset name (e.g., "Bambu Lab P1S 0.4 nozzle")
     * @param bambuOptions Optional BambuStudio-specific CLI flags
     * @returns Path to the generated G-code or sliced 3MF file
     */
    sliceSTL(stlFilePath: string, slicerType: SlicerType, slicerPath: string, slicerProfile?: string, progressCallback?: ProgressCallback, printerPreset?: string, bambuOptions?: BambuSliceOptions): Promise<string>;
    /**
     * sliceSTL with the Bambu-compatible CLI's own result.json, parsed verbatim.
     * A failure throws SlicerRunError, whose message starts with the slicer's
     * error_string and plate warnings.
     */
    sliceSTLWithResult(stlFilePath: string, slicerType: SlicerType, slicerPath: string, slicerProfile?: string, progressCallback?: ProgressCallback, printerPreset?: string, bambuOptions?: BambuSliceOptions): Promise<SliceOutput>;
    private sliceSTLOnce;
    /**
     * Enhanced version of confirmTemperatures with better error handling
     * @param gcodePath Path to the G-code file
     * @param expected Expected temperature settings
     * @param progressCallback Optional callback for progress updates
     * @returns Object with comparison results
     */
    confirmTemperatures(gcodePath: string, expected: {
        extruder?: number;
        bed?: number;
    }, progressCallback?: ProgressCallback): Promise<{
        match: boolean;
        actual: {
            extruder?: number;
            bed?: number;
        };
        expected: {
            extruder?: number;
            bed?: number;
        };
        allTemperatures: {
            extruder: number[];
            bed: number[];
        };
    }>;
    /**
     * Merge vertices within a specified tolerance.
     */
    mergeVertices(stlFilePath: string, tolerance?: number, // Default tolerance in mm
    progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Center the model at the origin (0,0,0).
     */
    centerModel(stlFilePath: string, progressCallback?: ProgressCallback): Promise<string>;
    /**
     * Rotate the model so a face rests on the bed, in the pose with the least
     * part and support material per mm² of bed contact, then move it down to
     * Z=0. Returns the new file's path, or the input path when no pose qualifies.
     */
    layFlat(stlFilePath: string, progressCallback?: ProgressCallback): Promise<string>;
    /**
     * layFlat with its outcome. A pose qualifies only when some face, turned to
     * face down, lies on the rotated mesh's lowest plane; `laid_flat` is false
     * and the model is unchanged when none does.
     */
    layFlatWithResult(stlFilePath: string, progressCallback?: ProgressCallback): Promise<LayFlatResult>;
}
export type LayFlatResult = {
    /** The laid-flat STL, or the unchanged input when `laid_flat` is false. */
    path: string;
    laid_flat: boolean;
    message: string;
};
