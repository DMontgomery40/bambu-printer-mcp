export interface PlateRect {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}
/** How many build plates a 3MF lays its objects out on; 0 when it does not say. */
export declare function definedPlates(threeMfPath: string): Promise<number>;
/** The plates of a sliced 3MF that hold G-code, 1-based. */
export declare function slicedPlates(threeMfPath: string): Promise<number[]>;
/**
 * Extracts exact transformed XY bounding boxes for all build items on the selected plate of a 3MF,
 * without modifying the source file. Returns `[]` for non-3MF or unreadable inputs.
 */
export declare function extractPlateFootprints(threeMfPath: string, plate?: number, printableArea?: unknown): Promise<PlateRect[]>;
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
