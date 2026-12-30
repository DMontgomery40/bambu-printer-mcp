export type ColourNames = {
    spool(filamentId: string, colour: string, sku?: string): string | undefined;
    colour(colour: string): string | undefined;
};
export declare const NO_COLOUR_NAMES: ColourNames;
/** Progress needs just the colour table. Never scan all slicer profiles during a live print. */
export declare function loadColourNames(filamentProfileDir: string | undefined): ColourNames;
export declare function bambuTrayLabel(amsId: number, trayId: number): string;
export declare function spoolName(product: string, colourName: string | undefined): string;
export { proposalMaterial as materialKey } from "../cad/grade-labels.js";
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
/** The printer can identify a tagged product even if Studio lacks a name
 * for this swatch (or it is a multicolour spool). A guessed name or colour,
 * a partial tag and the previous tray report during a read are insufficient. */
export declare function taggedProfile(tray: Tray | undefined, observation: SpoolObservation): "rfid" | undefined;
/** Report only the identity associated with this physical spool. Never resolve a manual spool by colour. */
export declare function spoolIdentity(tray: Tray | undefined, observation: SpoolObservation, names: ColourNames): SpoolIdentity | undefined;
