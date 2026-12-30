export interface PlateRect {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}
/** How many build plates a 3MF lays its objects out on; 0 when it does not say. */
export declare function definedPlates(threeMfPath: string): Promise<number>;
/** 1-based plate numbers declared in Metadata/model_settings.config that hold at least one printable non-skipped object. */
export declare function occupiedPlates(threeMfPath: string, skipObjects?: string): Promise<number[]>;
/** The plates of a sliced 3MF that hold G-code, 1-based. */
export declare function slicedPlates(threeMfPath: string): Promise<number[]>;
/**
 * A copy of a several-plate 3MF whose plates sit in the grid of the bed it is sliced for. Studio moves the plates
 * itself when the project names its printer. A project without one, such as cad_run writes, keeps the grid of the
 * bed it was written for, and on a larger or smaller bed its later plates miss theirs. Objects keep their places
 * on the plate relative to its centre. Returns the same path when nothing has to move or the layout is not clear.
 */
export declare function fitPlatesToBed(threeMfPath: string, printableArea: unknown, workDir: string): Promise<string>;
/**
 * Extracts exact transformed XY bounding boxes for all build items on the selected plate of a 3MF,
 * without modifying the source file. Returns `[]` for non-3MF or unreadable inputs.
 */
export declare function extractPlateFootprints(threeMfPath: string, plate?: number, printableArea?: unknown): Promise<PlateRect[]>;
/**
 * The footprints on each plate once fitPlatesToBed has placed them on this bed, plate 1 first. With one plate
 * selected the others come back empty, since nothing on them is sliced.
 */
export declare function fittedPlateFootprints(threeMfPath: string, plate: number | undefined, printableArea: unknown, workDir: string, fitToBed?: boolean): Promise<PlateRect[][]>;
/** Whether a saved prime tower origin (x, y) fits inside this machine's bed, shared nozzle reach, and clears fitted plate models. */
export declare function isTowerPositionReachable(machineFlat: Record<string, unknown>, processFlat: Record<string, unknown>, x: number, y: number, footprints?: PlateRect[]): boolean;
/**
 * When a multi-material plate has no explicit `wipe_tower_x`/`wipe_tower_y` and Bambu Studio's
 * default prime tower position collides with a model or bed exclusion zone, deterministically
 * chooses a collision-free position inside the legal printable area without moving any models.
 * Returns `undefined` when no relocation is needed or when no safe position fits (leaving the
 * slicer to report its own real error).
 */
export declare function chooseClearPrimeTowerPosition(machineFlat: Record<string, unknown>, processFlat: Record<string, unknown>, footprints: PlateRect[], filamentCount: number): {
    x: number;
    y: number;
} | undefined;
