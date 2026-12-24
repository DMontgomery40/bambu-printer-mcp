import { type ColourNames, type SpoolIdentity } from "./spool-identity.js";
type Report = Record<string, any>;
export type ActiveFilament = {
    slot: string;
    label?: string;
    material?: string;
    color?: string;
} & Partial<SpoolIdentity>;
export declare function usesAms3h(raw: Report, model: string | undefined): boolean;
/** Numeric slot for printer operations, Studio label for display. Never borrow a neighbouring tray. */
export declare function activeSpool(raw: Report, model: string, serial?: string, names?: ColourNames): ActiveFilament | undefined;
export {};
