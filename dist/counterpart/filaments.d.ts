/**
 * counterpart_propose_filaments (counterpart/1): which loaded spool prints each of a model's colours, proposed before
 * slicing. Nearest colour in OKLab with the asked-for material preferred; one print feeds from one source. Each spool
 * carries the words a person reads ("A2", "Sunflower Yellow PLA Basic") and every part an explicit verdict, so a client
 * renders the result instead of re-deriving it. Pure: the server supplies the live trays.
 */
import { type ColourNames } from "./spool-identity.js";
export { materialKey, NO_COLOUR_NAMES, type ColourNames, loadColourNames, bambuTrayLabel, spoolName } from "./spool-identity.js";
import { type FilamentNozzle } from "../h3c-nozzles.js";
import { type SingleDecision, type SingleSpoolContext } from "./single-spool.js";
import { COUNTERPART_CONTRACT } from "./schemas.js";
import { type SlicedPlate } from "./sliced-plate.js";
import { type IncompleteSpool, type UnavailableSpool } from "./unavailable-spools.js";
/** One loaded spool as a client shows it. `feed` groups the spools that can feed one print together. */
export type ProposalTray = {
    profileSource?: "rfid";
    nameSource?: "manual" | "rfid";
    slot: number;
    label: string;
    name: string;
    colour: string;
    opacity?: "opaque" | "translucent" | "clear";
    material: string;
    filamentId: string;
    feed: string;
    /** This server can slice with it (a filament profile is resolved for it). */
    sliceable: boolean;
    /** A fixed dock conflicts with the requested slice. Never in the selectable menu: it is the spool's reason in `unavailable`. */
    nozzleIssue?: string;
    nozzle?: FilamentNozzle;
    /** Only a person can load this spool, and its hotend is empty: what to tell them before they print with it. */
    manualFeedNote?: string;
    /** The resolved slicer filament profile (absolute path), the one slice_stl takes in load_filaments. */
    profile?: string;
};
export type ProposalFilament = {
    index: number;
    name?: string;
    colour?: string;
    material?: string;
};
/** Display-only library spool labels shaped like cad_materials.compatibility.sparesOnHand (no IDs, slots, or lab data). */
declare const labelLengths: {
    readonly material: 128;
    readonly name: 128;
    readonly vendor: 128;
    readonly basePreset: 200;
    readonly filamentId: 128;
    readonly source: 64;
    readonly colour: 64;
    readonly finish: 64;
    readonly opacity: 32;
};
export type LibraryLabel = Partial<Record<keyof typeof labelLengths, string>> & {
    strandMm?: number;
};
/** A filament slot no part names (a painted region): it follows the chosen spools' feed. `prints` false: not on this plate. */
export type PaintedFilament = {
    index: number;
    colour?: string;
    material?: string;
    prints?: boolean;
};
export type ChosenSpool = {
    index: number;
    slot: number;
    colour?: string;
    material?: string;
    filamentId?: string;
};
export type Verdict = "same-colour" | "closest" | "no-colour" | "none";
export type ProposalRow = {
    index: number;
    slot?: number;
    verdict: Verdict;
    distance?: number;
    materialMismatch?: boolean;
    /** What the person should know about this suggestion, in their words. */
    note?: string;
};
export type ProposalProblem = {
    code: string;
    message: string;
    index?: number;
};
export type FilamentProposal = {
    /** Primary machine preset when all selected tools share one diameter. */
    sliceDiameter?: number;
    /** Effective nozzle used to resolve layer-dependent settings in a mixed-tool slice. */
    processDiameter?: number;
    single?: SingleDecision;
    contract: typeof COUNTERPART_CONTRACT;
    /** One print can use spools with different `feed`s. Absent when all of them must share one. */
    mixedFeeds?: true;
    /** A pre-sliced plate still requires a verified tool, but no local slicing profile. */
    trays: ProposalTray[];
    /** The other loaded spools, each with why this request can't use it. Absent when there are none. */
    unavailable?: UnavailableSpool[];
    proposal: ProposalRow[];
    /** Every filament slot (parts and painted) to its spool, when the proposal or the person's choice is printable. */
    mapping?: Array<{
        index: number;
        slot: number;
    }>;
    problems: ProposalProblem[];
};
/** A colour this close (OKLab) to the asked-for one is the same colour to a person. */
export declare const SAME_COLOUR = 0.08;
/** Perceptual distance between two `#RRGGBB` / `#RRGGBBAA` colours (0 identical, about 1 black to white).
 * Clear (`alpha == 00`) matches clear closely and is never mistaken for jet black `#000000`. */
export declare function colourDistance(a: string, b: string): number;
type Match = {
    slot: number;
    distance?: number;
    materialMismatch?: boolean;
    guessed?: boolean;
};
/**
 * One match per filament, in order; undefined where nothing can serve it. Several filaments of one colour may share a
 * spool. With `requireMaterial` (an already-sliced file) only spools of the asked-for material qualify. Automatic matches
 * never mix feeds: the first feed listed (the AMS) is preferred, another feed only when it alone serves every colour.
 * `mixedFeeds` (an H3C, whose docks each have their own feed) lifts that, but an external spool there is 2.85 mm TPU, so it
 * is matched only to a part that asks for its material, never by colour alone.
 */
export declare function matchColours(model: Array<{
    index?: number;
    colour?: string;
    material?: string;
}>, trays: ProposalTray[], options?: {
    requireMaterial?: boolean;
    distinct?: boolean;
    externalByIndex?: Map<number, number>;
    mixedFeeds?: boolean;
}): (Match | undefined)[];
/**
 * Apply unambiguous display-only library labels to unsliced live trays using feedClasses().
 * Never trusts client slot assignments, never overwrites known RFID/manual names, never sets
 * nameSource/profileSource, and never alters material, filamentId, colour, feed, or slicer/nozzle limits.
 */
export declare function applyLibraryDisplayAliases(trays: ProposalTray[], incomplete: IncompleteSpool[] | undefined, rawLabels: unknown): ProposalTray[];
export declare function proposeFilaments(input: SingleSpoolContext & {
    trays: ProposalTray[];
    filaments: ProposalFilament[];
    painted?: PaintedFilament[];
    chosen?: ChosenSpool[];
    sliced?: boolean;
    names?: ColourNames;
    /** Loaded spools the printer hasn't fully described: only ever listed in `unavailable`. */
    incomplete?: IncompleteSpool[];
    /** What the sliced file itself says, when the request names it. */
    slicedPlate?: SlicedPlate;
    /** Optional display-only library labels matched via feedClasses() for unsliced proposals. */
    libraryLabels?: LibraryLabel[];
}): FilamentProposal;
export declare const PROPOSE_FILAMENTS_INPUT_PROPERTIES: {
    readonly per_filament_nozzles: {
        readonly type: "boolean";
        readonly description: "For a new slice, accept nozzle choices with the profile of each dock. Pass them in project order to slice_stl as filament_nozzles. For a single spool set nozzle_diameter from its nozzle. For a plate use sliceDiameter when supplied.";
    };
    readonly single: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly description: "One unsliced model. Send filaments: []. preferredMaterial is a preference, material is required when given. Use slot for a new selection. Re-check an earlier choice by returning its complete identity in chosen, index 1.";
        readonly properties: {
            readonly preferredMaterial: {
                readonly type: "string";
                readonly minLength: 1;
                readonly maxLength: 128;
            };
            readonly material: {
                readonly type: "string";
                readonly minLength: 1;
                readonly maxLength: 128;
            };
            readonly feed: {
                readonly type: "string";
                readonly enum: readonly ["ams", "external"];
            };
            readonly slot: {
                readonly type: "integer";
                readonly minimum: 0;
                readonly maximum: 4095;
            };
        };
    };
    readonly filaments: {
        readonly type: "array";
        readonly maxItems: 64;
        readonly description: "The model's filaments a person sees, in project order: 1-based index, part name, the colour it belongs in and its material when known.";
        readonly items: {
            readonly type: "object";
            readonly properties: {
                readonly index: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 64;
                };
                readonly name: {
                    readonly type: "string";
                    readonly maxLength: 256;
                };
                readonly colour: {
                    type: string;
                    pattern: string;
                };
                readonly material: {
                    readonly type: "string";
                    readonly maxLength: 64;
                };
            };
            readonly required: readonly ["index"];
            readonly additionalProperties: false;
        };
    };
    readonly painted: {
        readonly type: "array";
        readonly maxItems: 64;
        readonly description: "Filament slots no part names (painted regions). Each follows the chosen spools' feed; prints false when the selected plate never uses it. One that needs a spool only a person can load is a manual-feed problem: list it in filaments instead to choose that spool.";
        readonly items: {
            readonly type: "object";
            readonly properties: {
                readonly index: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 64;
                };
                readonly colour: {
                    type: string;
                    pattern: string;
                };
                readonly material: {
                    readonly type: "string";
                    readonly maxLength: 64;
                };
                readonly prints: {
                    readonly type: "boolean";
                };
            };
            readonly required: readonly ["index"];
            readonly additionalProperties: false;
        };
    };
    readonly chosen: {
        readonly type: "array";
        readonly maxItems: 64;
        readonly description: "The person's spool for each filament, in the same order: checked against what is loaded now. Omit for the proposal alone.";
        readonly items: {
            readonly type: "object";
            readonly properties: {
                readonly index: {
                    readonly type: "integer";
                    readonly minimum: 1;
                    readonly maximum: 64;
                };
                readonly slot: {
                    readonly type: "integer";
                    readonly minimum: 0;
                    readonly maximum: 4095;
                };
                readonly colour: {
                    type: string;
                    pattern: string;
                };
                readonly material: {
                    readonly type: "string";
                    readonly maxLength: 128;
                };
                readonly filamentId: {
                    readonly type: "string";
                    readonly maxLength: 128;
                };
            };
            readonly required: readonly ["index", "slot"];
            readonly additionalProperties: false;
        };
    };
    readonly sliced_project: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["three_mf_path", "plate_index"];
        readonly description: "With sliced: true, the sliced 3MF and 0-based plate these filaments come from. The file is only read. Every suggestion and choice must then match the plate's printed filaments, their materials and, on an H3C, each one's nozzle diameter, flow and hotend group.";
        readonly properties: {
            readonly three_mf_path: {
                readonly type: "string";
                readonly minLength: 1;
            };
            readonly plate_index: {
                readonly type: "integer";
                readonly minimum: 0;
            };
        };
    };
    readonly sliced: {
        readonly type: "boolean";
        readonly description: "The file is already sliced: its materials are fixed, so only spools of the same material qualify.";
    };
    readonly library_labels: {
        readonly type: "array";
        readonly maxItems: 256;
        readonly description: "Optional Filament Library labels for unsliced projects. Only unique live matches supply display names. They grant no calibration or dispatch identity.";
        readonly items: {
            readonly type: "object";
            readonly properties: {
                readonly strandMm: {
                    readonly type: "number";
                    readonly minimum: 1.5;
                    readonly maximum: 3;
                };
            };
            readonly additionalProperties: false;
        };
    };
};
export declare const PROPOSE_FILAMENTS_OUTPUT_SCHEMA: {
    type: "object";
    properties: {
        contract: {
            type: string;
            const: string;
        };
        single: {
            readonly type: "object";
            readonly properties: {
                readonly proposedSlot: {
                    readonly type: "integer";
                };
                readonly selectedSlot: {
                    readonly type: "integer";
                };
                readonly reason: {
                    readonly type: "string";
                    readonly enum: readonly ["current", "preferred-material", "first-loaded", "requested-material", "chosen", "external", "configured", "choose"];
                };
                readonly note: {
                    readonly type: "string";
                };
                readonly needsChoice: {
                    readonly type: "boolean";
                };
                readonly profile: {
                    readonly type: "string";
                };
                readonly colour: {
                    readonly type: "string";
                };
                readonly opacity: {
                    readonly type: "string";
                    readonly enum: readonly ["opaque", "translucent", "clear"];
                };
                readonly selection: {
                    readonly type: "object";
                    readonly properties: {
                        readonly material: {
                            readonly type: "string";
                        };
                        readonly useAms: {
                            readonly type: "boolean";
                        };
                        readonly autoMatchAms: {
                            readonly type: "boolean";
                            readonly const: false;
                        };
                        readonly amsSlots: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "integer";
                            };
                            readonly minItems: 1;
                            readonly maxItems: 1;
                        };
                    };
                    readonly required: readonly ["material"];
                };
            };
            readonly required: readonly ["reason", "note", "needsChoice"];
        };
        sliceDiameter: {
            type: string;
        };
        processDiameter: {
            type: string;
            description: string;
        };
        mixedFeeds: {
            type: string;
            const: boolean;
            description: string;
        };
        trays: {
            type: string;
            items: {
                type: string;
                properties: {
                    nozzle: {
                        readonly type: "object";
                        readonly additionalProperties: false;
                        readonly required: readonly ["diameter", "flow"];
                        readonly properties: {
                            readonly diameter: {
                                readonly type: "number";
                                readonly enum: readonly [0.2, 0.4, 0.6, 0.8];
                                readonly description: "Nozzle diameter in mm.";
                            };
                            readonly flow: {
                                readonly type: "string";
                                readonly enum: readonly ["standard", "high_flow", "tpu285"];
                                readonly description: "Installed hotend flow variant. tpu285 is the 2.85 mm TPU hotend (0.4, 0.6 or 0.8 mm). Only 2.85 mm filament profiles use it, and they use no other.";
                            };
                        };
                    };
                    slot: {
                        type: string;
                    };
                    label: {
                        type: string;
                    };
                    name: {
                        type: string;
                    };
                    colour: {
                        type: string;
                    };
                    opacity: {
                        type: string;
                        enum: string[];
                    };
                    material: {
                        type: string;
                    };
                    profileSource: {
                        type: string;
                        enum: string[];
                    };
                    nameSource: {
                        type: string;
                        enum: string[];
                    };
                    filamentId: {
                        type: string;
                    };
                    feed: {
                        type: string;
                    };
                    sliceable: {
                        type: string;
                    };
                    profile: {
                        type: string;
                    };
                    manualFeedNote: {
                        type: string;
                        minLength: number;
                        description: string;
                    };
                };
                required: string[];
            };
        };
        unavailable: {
            readonly type: "array";
            readonly description: "Loaded spools this request can't use, each with a reason to show. For display only: none can be chosen. name, colour, material and filamentId are there only when the printer reported them. Omitted when every loaded spool is in trays.";
            readonly items: {
                readonly type: "object";
                readonly properties: {
                    readonly slot: {
                        readonly type: "integer";
                    };
                    readonly label: {
                        readonly type: "string";
                    };
                    readonly name: {
                        readonly type: "string";
                    };
                    readonly colour: {
                        readonly type: "string";
                    };
                    readonly opacity: {
                        readonly type: "string";
                        readonly enum: readonly ["opaque", "translucent", "clear"];
                    };
                    readonly material: {
                        readonly type: "string";
                    };
                    readonly filamentId: {
                        readonly type: "string";
                    };
                    readonly feed: {
                        readonly type: "string";
                    };
                    readonly reason: {
                        readonly type: "string";
                        readonly minLength: 1;
                    };
                };
                readonly required: readonly ["slot", "label", "feed", "reason"];
            };
        };
        proposal: {
            type: string;
            items: {
                type: string;
                properties: {
                    index: {
                        type: string;
                    };
                    slot: {
                        type: string;
                    };
                    verdict: {
                        type: string;
                        enum: string[];
                    };
                    distance: {
                        type: string;
                    };
                    materialMismatch: {
                        type: string;
                    };
                    note: {
                        type: string;
                    };
                };
                required: string[];
            };
        };
        mapping: {
            type: string;
            items: {
                type: string;
                properties: {
                    index: {
                        type: string;
                    };
                    slot: {
                        type: string;
                    };
                };
                required: string[];
            };
        };
        problems: {
            type: string;
            description: string;
            items: {
                type: string;
                properties: {
                    code: {
                        type: string;
                    };
                    message: {
                        type: string;
                    };
                    index: {
                        type: string;
                    };
                };
                required: string[];
            };
        };
    };
    required: string[];
};
