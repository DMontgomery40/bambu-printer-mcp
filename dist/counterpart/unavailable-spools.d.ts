/**
 * Loaded spools a request can't use, kept apart from the ones a person may choose. A client can then show every loaded
 * spool and say why one can't be picked, instead of dropping it as if the slot were empty. This module decides nothing
 * about hardware: a server that finds a spool's hardware unusable says why in nozzleIssue, in words for a person.
 */
type LoadedSpool = {
    slot: number;
    label: string;
    name: string;
    colour: string;
    opacity?: "opaque" | "translucent" | "clear";
    material: string;
    filamentId: string;
    feed: string;
    nozzleIssue?: string;
};
/** What the printer reported about a loaded spool. A field it left out stays out: never a guess or an empty string. */
type ReportedSpool = Pick<LoadedSpool, "slot" | "label" | "feed"> & Partial<Pick<LoadedSpool, "name" | "colour" | "opacity" | "material" | "filamentId">>;
/** A loaded spool missing its material, colour or filament ID. It can only be listed, never matched or chosen. */
export type IncompleteSpool = ReportedSpool & {
    nozzleIssue?: string;
    /** Hardware hotend flow or strand gauge when known, so an incompatible dock (e.g. TPU285) is never blamed for a 1.75 mm request. */
    toolFlow?: "standard" | "high_flow" | "tpu285";
    strandMm?: number;
};
/** Where a spool is, what is known of it and why it can't be used. Never a profile, a nozzle or anything else that could reach a slice. */
export type UnavailableSpool = ReportedSpool & {
    reason: string;
};
export declare const UNAVAILABLE_SPOOLS_OUTPUT: {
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
/** Every loaded spool lands in exactly one list. `canSlice` is always true for a pre-sliced file, which needs no local profile. */
export declare function splitSpools<T extends LoadedSpool>(loaded: T[], canSlice: (spool: T) => boolean, incomplete?: IncompleteSpool[]): {
    trays: T[];
    unavailable: UnavailableSpool[];
};
export {};
