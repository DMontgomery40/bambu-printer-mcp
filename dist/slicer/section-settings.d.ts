import type { Printed } from "../cad/printed-section.js";
import { type Safe3mfInspector } from "../safety/archive.js";
/** A transfer between the slice and cad_materials.beam. These settings
 * describe a nominal flat, prismatic region. None measures the part. */
export type SectionSettings = {
    basis: "plate_defaults" | "check_region";
    printed?: Printed;
    check?: string[];
};
type Settings = Record<string, unknown>;
export declare const sectionKeys: (legacy: boolean) => string[];
export declare const regionTools: string[];
export type RegionalSetting = string | {
    key: string;
    value: string;
};
export declare function regionalSettings(archive: Safe3mfInspector): Promise<RegionalSetting[]>;
/** Missing or unreadable optional settings affect the interpretation of
 * a section. They do not veto an otherwise inspectable print. */
export declare function inspectedRegions(bytes: Buffer, source?: RegionalSetting[]): Promise<RegionalSetting[]>;
export declare function sectionSettings(project: Settings, plate: Settings, gcode: string | undefined, regional?: RegionalSetting[]): SectionSettings | undefined;
export declare function sectionNote(s: SectionSettings | undefined): string | undefined;
export {};
