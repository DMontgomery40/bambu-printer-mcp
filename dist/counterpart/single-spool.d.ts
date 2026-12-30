import { type IncompleteSpool } from "./unavailable-spools.js";
import type { ChosenSpool, FilamentProposal, PaintedFilament, ProposalFilament, ProposalTray } from "./filaments.js";
type Request = {
    preferredMaterial?: string;
    material?: string;
    feed?: "ams" | "external";
    slot?: number;
};
declare const reasons: readonly ["current", "preferred-material", "first-loaded", "requested-material", "chosen", "external", "configured", "choose"];
export type SingleDecision = {
    proposedSlot?: number;
    selectedSlot?: number;
    reason: typeof reasons[number];
    note: string;
    needsChoice: boolean;
    selection?: {
        material: string;
        useAms?: boolean;
        amsSlots?: number[];
        autoMatchAms?: false;
    };
    profile?: string;
    colour?: string;
    opacity?: "opaque" | "translucent" | "clear";
};
export declare const SINGLE_INPUT: {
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
export declare const SINGLE_OUTPUT: {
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
export declare function missingProfilesMessage(model?: string): string;
/** The tool to fix when none of these spools can be used, or undefined when what's missing is a slicing profile. */
export declare function blockingTool(spools: ProposalTray[]): string | undefined;
export type SingleSpoolContext = {
    /** Resolved printer model for actionable profile errors. */
    printerModel?: string;
    single?: unknown;
    currentSlot?: number;
    /** Fixed feeds have no selectable tray. They can still report a profile and colour. */
    fixedFeeds?: {
        material?: string;
        profile?: string;
        color?: string;
    }[];
    /** A match for preferredMaterial, never a default profile of unknown material. */
    preferredProfile?: string;
};
type SingleInput = SingleSpoolContext & {
    trays: ProposalTray[];
    filaments: ProposalFilament[];
    painted?: PaintedFilament[];
    chosen?: ChosenSpool[];
    sliced?: boolean;
    incomplete?: IncompleteSpool[];
};
/** The low-level MCP transport does not enforce JSON Schema. Check the raw fields
 * before normalizing legacy arguments or looking up a printer. */
export declare function readSingleSpoolRequest(input: {
    single?: unknown;
    filaments?: unknown;
    painted?: unknown;
    sliced?: unknown;
    chosen?: unknown;
}): Request;
/** Whether an incomplete spool's known hardware gauge/flow can actually host the requested material. */
export declare function incompleteCanHost(spool: IncompleteSpool, required?: string): boolean;
export declare function proposeSingleSpool(input: SingleInput, contract: FilamentProposal["contract"]): FilamentProposal;
/** Only a new identity-checked report can choose a filament profile. Do not turn
 * a missing tray address into an array index when preparing a physical mapping. */
export declare function checkedSpoolModel(status: {
    model?: string;
    raw?: any;
    ams?: any;
}, requested?: string): string;
export {};
