import { type ReportedFeed } from "../cad/stock-identity.js";
import { COUNTERPART_CONTRACT } from "../counterpart/schemas.js";
import { type FilamentProvenanceHint } from "./manufacturing-check.js";
import { type FilamentNozzle } from "../h3c-nozzles.js";
export type FilamentOpacity = "opaque" | "translucent" | "clear";
/**
 * Normalize a filament hex color while preserving non-opaque alpha.
 * - Opaque (#RRGGBB or #RRGGBBFF) -> "#RRGGBB" (backwards-compatible)
 * - Clear (#RRGGBB00) -> "#00000000"
 * - Translucent (#RRGGBBAA with 00 < AA < FF) -> "#RRGGBBAA"
 */
export declare function normalizeFilamentColour(color: string | null | undefined): string | null;
/** Infer visual opacity from RGBA hex and/or preset/spool name. */
export declare function filamentOpacity(color?: string | null, name?: string | null): FilamentOpacity;
/** Apply an explicit opacity choice to a `#RRGGBB` / `#RRGGBBAA` colour. */
export declare function colourWithOpacity(color: string | undefined, opacity: FilamentOpacity): string;
export interface FilamentSlicerSettings {
    nozzleTempInitial?: number;
    nozzleTemp?: number;
    nozzleTempMin?: number;
    nozzleTempMax?: number;
    bedTempTexturedInitial?: number;
    bedTempTextured?: number;
    bedTempSmoothInitial?: number;
    bedTempSmooth?: number;
    bedTempCoolInitial?: number;
    bedTempCool?: number;
    bedTempSuperTackInitial?: number;
    bedTempSuperTack?: number;
    bedTempEngInitial?: number;
    bedTempEng?: number;
    chamberTemp?: number;
    softeningTemp?: number;
    flowRatio?: number;
    maxVolumetricSpeed?: number;
    pressureAdvance?: number | null;
    diameterMm?: number;
    density?: number;
    shrinkagePct?: number;
    costPerKg?: number;
    fanMinSpeed?: number;
    fanMaxSpeed?: number;
    noCoolingFirstLayers?: number;
    fullFanSpeedLayer?: number;
    slowDownLayerTime?: number;
    slowDownMinSpeed?: number;
    overhangFanSpeed?: number;
    auxFanSpeed?: number;
    exhaustFanSpeed?: number;
    retractionLength?: number | null;
    retractionSpeed?: number | null;
    zHop?: number | null;
    wipe?: boolean | null;
    wipeDistance?: number | null;
    dryingTemp?: number | null;
    dryingHours?: number | null;
    requiredNozzleHrc?: number | null;
}
export interface FilamentPresetSummary {
    id: string;
    displayName: string;
    vendor: string;
    material: string;
    source: "system" | "user";
    inherits?: string;
    filamentId?: string;
    defaultColour?: string;
    defaultOpacity: FilamentOpacity;
    settings: FilamentSlicerSettings;
}
export interface CustomFilamentSpec {
    reportedFeed?: ReportedFeed;
    name: string;
    basePreset?: string;
    vendor?: string;
    material: string;
    filamentId?: string;
    colour?: string;
    opacity?: FilamentOpacity;
    settings?: FilamentSlicerSettings;
}
/** User custom filament directories from installed Bambu Studio / OrcaSlicer data folders. */
export declare function defaultUserFilamentDirs(slicerType: string): string[];
/** Extract editable slicer fields from a flattened BambuStudio / OrcaSlicer filament JSON. */
export declare function extractFilamentSettings(flat: Record<string, unknown>): FilamentSlicerSettings;
/**
 * List available system + user filament presets with pre-filled slicer settings
 * resolved from the installed slicer's inheritance chain.
 */
export declare function discoverFilamentPresets(options: {
    profilesRoot: string;
    slicerType: string;
    model?: string;
    nozzleDiameter?: string;
    userFilamentDirs?: string[];
    query?: string;
    material?: string;
    match?: FilamentPresetMatch;
}): {
    contract: typeof COUNTERPART_CONTRACT;
    slicer: string;
    model?: string;
    nozzleDiameter?: string;
    presets: FilamentPresetSummary[];
    matchedMaterial?: string;
    matchedPreset?: FilamentPresetSummary;
};
/** Validate CustomFilamentSpec bounds against the target printer's hardware ceilings. */
/**
 * Merge explicit caller filament_colours with colours compiled from custom_filaments.
 * Preserves per-slot custom colours even when mixed with null entries, and expands
 * a single explicit colour if the custom_filaments array covers multiple slots.
 */
export declare function mergeCustomFilamentColours(explicitColours: (string | undefined)[] | undefined, compiledColours: (string | undefined)[], targetCount: number): (string | undefined)[] | undefined;
export declare function validateCustomFilamentSpec(spec: CustomFilamentSpec, model?: string): void;
/**
 * Resolve a CustomFilamentSpec against the installed BBL profile tree for the target
 * printer/nozzle/flow and write a real slicer-ready user filament JSON file into tempDir.
 * The compiled file still flows through flattenForCli and post-slice G-code inspection.
 */
export declare function compileCustomFilamentProfile(spec: CustomFilamentSpec, options: {
    profilesRoot: string;
    slicerType: string;
    model?: string;
    nozzleDiameter?: string;
    nozzle?: FilamentNozzle;
    filamentIndex?: number;
    tempDir: string;
    userFilamentDirs?: string[];
}): Promise<{
    filePath: string;
    baseLeafName: string;
    colour: string;
    opacity: FilamentOpacity;
    provenance: FilamentProvenanceHint;
}>;
export declare const FILAMENT_SLICER_SETTINGS_SCHEMA: {
    readonly type: "object";
    readonly additionalProperties: false;
    readonly properties: {
        readonly nozzleTempInitial: {
            readonly type: "integer";
            readonly minimum: 1;
            readonly maximum: 350;
        };
        readonly nozzleTemp: {
            readonly type: "integer";
            readonly minimum: 1;
            readonly maximum: 350;
        };
        readonly nozzleTempMin: {
            readonly type: "integer";
            readonly minimum: 1;
            readonly maximum: 350;
        };
        readonly nozzleTempMax: {
            readonly type: "integer";
            readonly minimum: 1;
            readonly maximum: 350;
        };
        readonly bedTempTexturedInitial: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempTextured: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempSmoothInitial: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempSmooth: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempCoolInitial: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempCool: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempSuperTackInitial: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempSuperTack: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempEngInitial: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly bedTempEng: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 150;
        };
        readonly chamberTemp: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly softeningTemp: {
            readonly type: "integer";
            readonly minimum: 20;
            readonly maximum: 300;
        };
        readonly flowRatio: {
            readonly type: "number";
            readonly minimum: 0.5;
            readonly maximum: 1.5;
        };
        readonly maxVolumetricSpeed: {
            readonly type: "number";
            readonly minimum: 0.5;
            readonly maximum: 100;
        };
        readonly pressureAdvance: {
            readonly type: readonly ["number", "null"];
            readonly minimum: 0;
            readonly maximum: 2;
        };
        readonly diameterMm: {
            readonly type: "number";
            readonly minimum: 1.5;
            readonly maximum: 3;
        };
        readonly density: {
            readonly type: "number";
            readonly minimum: 0.5;
            readonly maximum: 5;
        };
        readonly shrinkagePct: {
            readonly type: "number";
            readonly minimum: 80;
            readonly maximum: 120;
        };
        readonly costPerKg: {
            readonly type: "number";
            readonly minimum: 0;
            readonly maximum: 10000;
        };
        readonly fanMinSpeed: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly fanMaxSpeed: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly noCoolingFirstLayers: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly fullFanSpeedLayer: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly slowDownLayerTime: {
            readonly type: "number";
            readonly minimum: 0;
            readonly maximum: 300;
        };
        readonly slowDownMinSpeed: {
            readonly type: "number";
            readonly minimum: 1;
            readonly maximum: 500;
        };
        readonly overhangFanSpeed: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly auxFanSpeed: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly exhaustFanSpeed: {
            readonly type: "integer";
            readonly minimum: 0;
            readonly maximum: 100;
        };
        readonly retractionLength: {
            readonly type: readonly ["number", "null"];
            readonly minimum: 0;
            readonly maximum: 15;
        };
        readonly retractionSpeed: {
            readonly type: readonly ["number", "null"];
            readonly minimum: 1;
            readonly maximum: 150;
        };
        readonly zHop: {
            readonly type: readonly ["number", "null"];
            readonly minimum: 0;
            readonly maximum: 10;
        };
        readonly wipe: {
            readonly type: readonly ["boolean", "null"];
        };
        readonly wipeDistance: {
            readonly type: readonly ["number", "null"];
            readonly minimum: 0;
            readonly maximum: 20;
        };
        readonly dryingTemp: {
            readonly type: readonly ["integer", "null"];
            readonly minimum: 30;
            readonly maximum: 120;
        };
        readonly dryingHours: {
            readonly type: readonly ["integer", "null"];
            readonly minimum: 1;
            readonly maximum: 72;
        };
        readonly requiredNozzleHrc: {
            readonly type: readonly ["integer", "null"];
            readonly minimum: 0;
            readonly maximum: 100;
        };
    };
};
export declare const CUSTOM_FILAMENT_SPEC_SCHEMA: {
    readonly type: "object";
    readonly additionalProperties: false;
    readonly required: readonly ["name", "material"];
    readonly properties: {
        readonly name: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 120;
        };
        readonly reportedFeed: {
            readonly type: "object";
            readonly additionalProperties: false;
            readonly required: readonly ["material"];
            readonly description: "Feed from the printer proposal, when known. The slice uses its exact reported type only after checking the declared library material.";
            readonly properties: {
                readonly material: {
                    readonly type: "string";
                    readonly minLength: 1;
                    readonly maxLength: 128;
                };
                readonly filamentId: {
                    readonly type: "string";
                    readonly maxLength: 128;
                };
                readonly name: {
                    readonly type: "string";
                    readonly minLength: 1;
                    readonly maxLength: 256;
                };
                readonly nameSource: {
                    readonly type: "string";
                    readonly enum: readonly ["manual", "rfid"];
                };
                readonly profileSource: {
                    readonly type: "string";
                    readonly enum: readonly ["rfid"];
                };
            };
        };
        readonly basePreset: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 200;
        };
        readonly vendor: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 80;
        };
        readonly material: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 48;
        };
        readonly filamentId: {
            readonly type: "string";
            readonly maxLength: 32;
        };
        readonly colour: {
            readonly type: "string";
            readonly pattern: "^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$";
        };
        readonly opacity: {
            readonly type: "string";
            readonly enum: readonly ["opaque", "translucent", "clear"];
        };
        readonly settings: {
            readonly type: "object";
            readonly additionalProperties: false;
            readonly properties: {
                readonly nozzleTempInitial: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 350;
                };
                readonly nozzleTemp: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 350;
                };
                readonly nozzleTempMin: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 350;
                };
                readonly nozzleTempMax: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 350;
                };
                readonly bedTempTexturedInitial: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempTextured: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempSmoothInitial: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempSmooth: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempCoolInitial: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempCool: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempSuperTackInitial: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempSuperTack: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempEngInitial: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly bedTempEng: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 150;
                };
                readonly chamberTemp: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly softeningTemp: {
                    readonly type: "integer";
                    readonly minimum: 20;
                    readonly maximum: 300;
                };
                readonly flowRatio: {
                    readonly type: "number";
                    readonly minimum: 0.5;
                    readonly maximum: 1.5;
                };
                readonly maxVolumetricSpeed: {
                    readonly type: "number";
                    readonly minimum: 0.5;
                    readonly maximum: 100;
                };
                readonly pressureAdvance: {
                    readonly type: readonly ["number", "null"];
                    readonly minimum: 0;
                    readonly maximum: 2;
                };
                readonly diameterMm: {
                    readonly type: "number";
                    readonly minimum: 1.5;
                    readonly maximum: 3;
                };
                readonly density: {
                    readonly type: "number";
                    readonly minimum: 0.5;
                    readonly maximum: 5;
                };
                readonly shrinkagePct: {
                    readonly type: "number";
                    readonly minimum: 80;
                    readonly maximum: 120;
                };
                readonly costPerKg: {
                    readonly type: "number";
                    readonly minimum: 0;
                    readonly maximum: 10000;
                };
                readonly fanMinSpeed: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly fanMaxSpeed: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly noCoolingFirstLayers: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly fullFanSpeedLayer: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly slowDownLayerTime: {
                    readonly type: "number";
                    readonly minimum: 0;
                    readonly maximum: 300;
                };
                readonly slowDownMinSpeed: {
                    readonly type: "number";
                    readonly minimum: 1;
                    readonly maximum: 500;
                };
                readonly overhangFanSpeed: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly auxFanSpeed: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly exhaustFanSpeed: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
                readonly retractionLength: {
                    readonly type: readonly ["number", "null"];
                    readonly minimum: 0;
                    readonly maximum: 15;
                };
                readonly retractionSpeed: {
                    readonly type: readonly ["number", "null"];
                    readonly minimum: 1;
                    readonly maximum: 150;
                };
                readonly zHop: {
                    readonly type: readonly ["number", "null"];
                    readonly minimum: 0;
                    readonly maximum: 10;
                };
                readonly wipe: {
                    readonly type: readonly ["boolean", "null"];
                };
                readonly wipeDistance: {
                    readonly type: readonly ["number", "null"];
                    readonly minimum: 0;
                    readonly maximum: 20;
                };
                readonly dryingTemp: {
                    readonly type: readonly ["integer", "null"];
                    readonly minimum: 30;
                    readonly maximum: 120;
                };
                readonly dryingHours: {
                    readonly type: readonly ["integer", "null"];
                    readonly minimum: 1;
                    readonly maximum: 72;
                };
                readonly requiredNozzleHrc: {
                    readonly type: readonly ["integer", "null"];
                    readonly minimum: 0;
                    readonly maximum: 100;
                };
            };
        };
    };
};
export interface FilamentPresetMatch {
    material: string;
    finish?: string;
    vendor?: string;
    opacity?: FilamentOpacity;
    basePreset?: string;
}
/** Validate the optional `match` object passed to `counterpart_filament_presets`. */
export declare function parseFilamentPresetMatch(raw: unknown): FilamentPresetMatch | undefined;
/**
 * Resolve a spool label's material, finish, vendor, opacity, and optional basePreset hint
 * against the installed slicer preset catalog.
 */
export declare function matchFilamentPreset(presets: readonly FilamentPresetSummary[], match: FilamentPresetMatch): {
    matchedMaterial?: string;
    matchedPreset?: FilamentPresetSummary;
};
export declare const FILAMENT_PRESET_MATCH_INPUT_SCHEMA: {
    readonly type: "object";
    readonly description: "Optional filament label evidence to resolve a canonical material code and best installed slicer preset.";
    readonly additionalProperties: false;
    readonly required: readonly ["material"];
    readonly properties: {
        readonly material: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 48;
        };
        readonly finish: {
            readonly type: "string";
            readonly maxLength: 48;
        };
        readonly vendor: {
            readonly type: "string";
            readonly maxLength: 64;
        };
        readonly opacity: {
            readonly type: "string";
            readonly enum: readonly ["opaque", "translucent", "clear"];
        };
        readonly basePreset: {
            readonly type: "string";
            readonly maxLength: 200;
        };
    };
};
export declare const FILAMENT_PRESETS_OUTPUT_SCHEMA: {
    readonly type: "object";
    readonly required: readonly ["contract", "slicer", "presets"];
    readonly properties: {
        readonly contract: {
            readonly type: "string";
            readonly const: "counterpart/1";
        };
        readonly slicer: {
            readonly type: "string";
        };
        readonly model: {
            readonly type: "string";
        };
        readonly nozzleDiameter: {
            readonly type: "string";
        };
        readonly presets: {
            readonly type: "array";
            readonly items: {
                readonly type: "object";
                readonly required: readonly ["id", "displayName", "vendor", "material", "source", "defaultOpacity", "settings"];
                readonly properties: {
                    readonly id: {
                        readonly type: "string";
                    };
                    readonly displayName: {
                        readonly type: "string";
                    };
                    readonly vendor: {
                        readonly type: "string";
                    };
                    readonly material: {
                        readonly type: "string";
                    };
                    readonly source: {
                        readonly type: "string";
                        readonly enum: readonly ["system", "user"];
                    };
                    readonly inherits: {
                        readonly type: "string";
                    };
                    readonly filamentId: {
                        readonly type: "string";
                    };
                    readonly defaultColour: {
                        readonly type: "string";
                    };
                    readonly defaultOpacity: {
                        readonly type: "string";
                        readonly enum: readonly ["opaque", "translucent", "clear"];
                    };
                    readonly settings: {
                        readonly type: "object";
                        readonly additionalProperties: false;
                        readonly properties: {
                            readonly nozzleTempInitial: {
                                readonly type: "integer";
                                readonly minimum: 1;
                                readonly maximum: 350;
                            };
                            readonly nozzleTemp: {
                                readonly type: "integer";
                                readonly minimum: 1;
                                readonly maximum: 350;
                            };
                            readonly nozzleTempMin: {
                                readonly type: "integer";
                                readonly minimum: 1;
                                readonly maximum: 350;
                            };
                            readonly nozzleTempMax: {
                                readonly type: "integer";
                                readonly minimum: 1;
                                readonly maximum: 350;
                            };
                            readonly bedTempTexturedInitial: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempTextured: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempSmoothInitial: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempSmooth: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempCoolInitial: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempCool: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempSuperTackInitial: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempSuperTack: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempEngInitial: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly bedTempEng: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 150;
                            };
                            readonly chamberTemp: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly softeningTemp: {
                                readonly type: "integer";
                                readonly minimum: 20;
                                readonly maximum: 300;
                            };
                            readonly flowRatio: {
                                readonly type: "number";
                                readonly minimum: 0.5;
                                readonly maximum: 1.5;
                            };
                            readonly maxVolumetricSpeed: {
                                readonly type: "number";
                                readonly minimum: 0.5;
                                readonly maximum: 100;
                            };
                            readonly pressureAdvance: {
                                readonly type: readonly ["number", "null"];
                                readonly minimum: 0;
                                readonly maximum: 2;
                            };
                            readonly diameterMm: {
                                readonly type: "number";
                                readonly minimum: 1.5;
                                readonly maximum: 3;
                            };
                            readonly density: {
                                readonly type: "number";
                                readonly minimum: 0.5;
                                readonly maximum: 5;
                            };
                            readonly shrinkagePct: {
                                readonly type: "number";
                                readonly minimum: 80;
                                readonly maximum: 120;
                            };
                            readonly costPerKg: {
                                readonly type: "number";
                                readonly minimum: 0;
                                readonly maximum: 10000;
                            };
                            readonly fanMinSpeed: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly fanMaxSpeed: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly noCoolingFirstLayers: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly fullFanSpeedLayer: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly slowDownLayerTime: {
                                readonly type: "number";
                                readonly minimum: 0;
                                readonly maximum: 300;
                            };
                            readonly slowDownMinSpeed: {
                                readonly type: "number";
                                readonly minimum: 1;
                                readonly maximum: 500;
                            };
                            readonly overhangFanSpeed: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly auxFanSpeed: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly exhaustFanSpeed: {
                                readonly type: "integer";
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                            readonly retractionLength: {
                                readonly type: readonly ["number", "null"];
                                readonly minimum: 0;
                                readonly maximum: 15;
                            };
                            readonly retractionSpeed: {
                                readonly type: readonly ["number", "null"];
                                readonly minimum: 1;
                                readonly maximum: 150;
                            };
                            readonly zHop: {
                                readonly type: readonly ["number", "null"];
                                readonly minimum: 0;
                                readonly maximum: 10;
                            };
                            readonly wipe: {
                                readonly type: readonly ["boolean", "null"];
                            };
                            readonly wipeDistance: {
                                readonly type: readonly ["number", "null"];
                                readonly minimum: 0;
                                readonly maximum: 20;
                            };
                            readonly dryingTemp: {
                                readonly type: readonly ["integer", "null"];
                                readonly minimum: 30;
                                readonly maximum: 120;
                            };
                            readonly dryingHours: {
                                readonly type: readonly ["integer", "null"];
                                readonly minimum: 1;
                                readonly maximum: 72;
                            };
                            readonly requiredNozzleHrc: {
                                readonly type: readonly ["integer", "null"];
                                readonly minimum: 0;
                                readonly maximum: 100;
                            };
                        };
                    };
                };
            };
        };
        readonly matchedMaterial: {
            readonly type: "string";
        };
        readonly matchedPreset: {
            readonly type: "object";
            readonly required: readonly ["id", "displayName", "vendor", "material", "source", "defaultOpacity", "settings"];
            readonly properties: {
                readonly id: {
                    readonly type: "string";
                };
                readonly displayName: {
                    readonly type: "string";
                };
                readonly vendor: {
                    readonly type: "string";
                };
                readonly material: {
                    readonly type: "string";
                };
                readonly source: {
                    readonly type: "string";
                    readonly enum: readonly ["system", "user"];
                };
                readonly inherits: {
                    readonly type: "string";
                };
                readonly filamentId: {
                    readonly type: "string";
                };
                readonly defaultColour: {
                    readonly type: "string";
                };
                readonly defaultOpacity: {
                    readonly type: "string";
                    readonly enum: readonly ["opaque", "translucent", "clear"];
                };
                readonly settings: {
                    readonly type: "object";
                    readonly additionalProperties: false;
                    readonly properties: {
                        readonly nozzleTempInitial: {
                            readonly type: "integer";
                            readonly minimum: 1;
                            readonly maximum: 350;
                        };
                        readonly nozzleTemp: {
                            readonly type: "integer";
                            readonly minimum: 1;
                            readonly maximum: 350;
                        };
                        readonly nozzleTempMin: {
                            readonly type: "integer";
                            readonly minimum: 1;
                            readonly maximum: 350;
                        };
                        readonly nozzleTempMax: {
                            readonly type: "integer";
                            readonly minimum: 1;
                            readonly maximum: 350;
                        };
                        readonly bedTempTexturedInitial: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempTextured: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempSmoothInitial: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempSmooth: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempCoolInitial: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempCool: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempSuperTackInitial: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempSuperTack: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempEngInitial: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly bedTempEng: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 150;
                        };
                        readonly chamberTemp: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly softeningTemp: {
                            readonly type: "integer";
                            readonly minimum: 20;
                            readonly maximum: 300;
                        };
                        readonly flowRatio: {
                            readonly type: "number";
                            readonly minimum: 0.5;
                            readonly maximum: 1.5;
                        };
                        readonly maxVolumetricSpeed: {
                            readonly type: "number";
                            readonly minimum: 0.5;
                            readonly maximum: 100;
                        };
                        readonly pressureAdvance: {
                            readonly type: readonly ["number", "null"];
                            readonly minimum: 0;
                            readonly maximum: 2;
                        };
                        readonly diameterMm: {
                            readonly type: "number";
                            readonly minimum: 1.5;
                            readonly maximum: 3;
                        };
                        readonly density: {
                            readonly type: "number";
                            readonly minimum: 0.5;
                            readonly maximum: 5;
                        };
                        readonly shrinkagePct: {
                            readonly type: "number";
                            readonly minimum: 80;
                            readonly maximum: 120;
                        };
                        readonly costPerKg: {
                            readonly type: "number";
                            readonly minimum: 0;
                            readonly maximum: 10000;
                        };
                        readonly fanMinSpeed: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly fanMaxSpeed: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly noCoolingFirstLayers: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly fullFanSpeedLayer: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly slowDownLayerTime: {
                            readonly type: "number";
                            readonly minimum: 0;
                            readonly maximum: 300;
                        };
                        readonly slowDownMinSpeed: {
                            readonly type: "number";
                            readonly minimum: 1;
                            readonly maximum: 500;
                        };
                        readonly overhangFanSpeed: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly auxFanSpeed: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly exhaustFanSpeed: {
                            readonly type: "integer";
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                        readonly retractionLength: {
                            readonly type: readonly ["number", "null"];
                            readonly minimum: 0;
                            readonly maximum: 15;
                        };
                        readonly retractionSpeed: {
                            readonly type: readonly ["number", "null"];
                            readonly minimum: 1;
                            readonly maximum: 150;
                        };
                        readonly zHop: {
                            readonly type: readonly ["number", "null"];
                            readonly minimum: 0;
                            readonly maximum: 10;
                        };
                        readonly wipe: {
                            readonly type: readonly ["boolean", "null"];
                        };
                        readonly wipeDistance: {
                            readonly type: readonly ["number", "null"];
                            readonly minimum: 0;
                            readonly maximum: 20;
                        };
                        readonly dryingTemp: {
                            readonly type: readonly ["integer", "null"];
                            readonly minimum: 30;
                            readonly maximum: 120;
                        };
                        readonly dryingHours: {
                            readonly type: readonly ["integer", "null"];
                            readonly minimum: 1;
                            readonly maximum: 72;
                        };
                        readonly requiredNozzleHrc: {
                            readonly type: readonly ["integer", "null"];
                            readonly minimum: 0;
                            readonly maximum: 100;
                        };
                    };
                };
            };
        };
    };
};
