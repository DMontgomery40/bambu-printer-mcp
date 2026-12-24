export type ColourNames = {
    spool(filamentId: string, colour: string, sku?: string): string | undefined;
    colour(colour: string): string | undefined;
};
export declare const NO_COLOUR_NAMES: ColourNames;
/** Progress needs just the colour table. Never scan all slicer profiles during a live print. */
export declare function loadColourNames(filamentProfileDir: string | undefined): ColourNames;
export declare function bambuTrayLabel(amsId: number, trayId: number): string;
export declare function spoolName(product: string, colourName: string | undefined): string;
/**
 * Base Bambu material type for matching model/profile labels (e.g. "TPU 90A", "PLA Basic", "TPU for AMS")
 * against printer `tray_type` ("TPU", "PLA", "TPU-AMS"), while keeping hyphenated types like TPU-AMS and PLA-CF distinct.
 */
export declare function materialKey(value: string | undefined): string | undefined;
export type SpoolObservation = {
    serial?: string;
    ams?: any;
    unit: number;
    local: number;
    slot: number;
    external?: boolean;
};
export type SpoolIdentity = {
    name: string;
    nameSource: "manual" | "rfid";
};
type Tray = Record<string, any>;
/** A tray being read can still carry every detail of the old spool, including its profile. */
export declare function inventorySpool(tray: Tray | undefined, { ams, unit, local, external }: SpoolObservation): Tray | undefined;
/** Report only the identity associated with this physical spool. Never resolve a manual spool by colour. */
export declare function spoolIdentity(tray: Tray | undefined, observation: SpoolObservation, names: ColourNames): SpoolIdentity | undefined;
export {};
