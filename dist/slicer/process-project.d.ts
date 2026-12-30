import type { RegionalSetting } from "./section-settings.js";
import { type ClarityScope, type SlotProfile } from "./clarity.js";
import { type Safe3mfInspector } from "../safety/archive.js";
export type Controls = Partial<Record<string, string>>;
export type Dialect = "prusa" | "orca" | "studio";
/** Retain unrelated paint, tool assignment, object IDs, transforms, names
 * and metadata byte-for-byte. Parse XML before locating individual tags. */
export declare function editSettings(xml: string, keys: Controls, dialect: Dialect): {
    xml: string;
    changes: {
        [k: string]: number;
    };
    limits: string[];
};
export declare function localSettings(archive: Safe3mfInspector, keys: Controls, dialect: Dialect): Promise<{
    files: Map<string, string>;
    adjusted: Record<string, number>;
    limits: string[];
}>;
export declare function withProjectControls<T>(input: string, keys: Controls, dialect: Dialect, run: (file: string, adjusted: Record<string, number>, limits: string[], regional: RegionalSetting[], scope?: ClarityScope) => Promise<T>, suppliedProfiles?: readonly SlotProfile[]): Promise<T>;
