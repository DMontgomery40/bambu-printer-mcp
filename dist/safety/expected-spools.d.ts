/**
 * print_3mf's `expected_spools`: the spools a person chose, as counterpart_propose_filaments listed them. A slot number
 * can't show that its spool was swapped since, so each report up to the print command is checked against all of this.
 */
export type ExpectedSpool = {
    index: number;
    slot: number;
    colour: string;
    material: string;
    filamentId: string;
};
export declare const EXPECTED_SPOOLS_INPUT: {
    readonly type: "array";
    readonly maxItems: 64;
    readonly description: "The spools chosen for this print, each with the slot, colour, material and filamentId that counterpart_propose_filaments returned for it. index is the 1-based project filament. The print stops before it is sent if a filament this plate prints is mapped to another slot, or its spool no longer matches. Entries for filaments this plate doesn't print are ignored. Not checked with bambu_connect, where the spools are chosen in Bambu Connect.";
    readonly items: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["index", "slot", "colour", "material", "filamentId"];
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
                readonly type: "string";
                readonly pattern: "^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$";
            };
            readonly material: {
                readonly type: "string";
                readonly minLength: 1;
                readonly maxLength: 128;
            };
            readonly filamentId: {
                readonly type: "string";
                readonly maxLength: 128;
                readonly description: "Empty when the printer reported none.";
            };
        };
    };
};
/** The MCP transport doesn't enforce the schema, and a dropped entry would silently lose its check. */
export declare function readExpectedSpools(value: unknown): ExpectedSpool[] | undefined;
/** `position` is the 0-based project filament, `tray` the live entry for the slot it is mapped to. */
export declare function checkExpectedSpool(expected: ExpectedSpool[] | undefined, position: number, slot: number, tray: Record<string, any> | undefined): void;
