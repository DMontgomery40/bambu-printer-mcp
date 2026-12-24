export type ColourNames = {
    spool(filamentId: string, colour: string, sku?: string): string | undefined;
    colour(colour: string): string | undefined;
};
export declare const NO_COLOUR_NAMES: ColourNames;
/** Progress needs just the colour table. Never scan all slicer profiles during a live print. */
export declare function loadColourNames(filamentProfileDir: string | undefined): ColourNames;
export declare function bambuTrayLabel(amsId: number, trayId: number): string;
export declare function spoolName(product: string, colourName: string | undefined): string;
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
/** Report only the identity associated with this physical spool. Never resolve a manual spool by colour. */
export declare function spoolIdentity(tray: Tray | undefined, observation: SpoolObservation, names: ColourNames): SpoolIdentity | undefined;
export {};
