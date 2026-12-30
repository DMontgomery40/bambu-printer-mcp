/** A design hint, never evidence for printing. No serials, addresses,
 * credentials, filesystem paths, raw reports or job details go to the worker. */
interface Tray {
    slot: number | null;
    ams_id: number | null;
    loaded: boolean;
    tray_type: string | null;
    label: string | null;
    tray_color: string | null;
    spool_name: string | null;
    tray_info_idx?: string | null;
    spoolTag?: string;
    profileSource?: "rfid";
    nameSource?: "rfid" | "manual";
}
interface Tool {
    id: number;
    diameterMm: number;
    type?: string;
    flow?: string;
    dock?: number;
    slot?: number;
}
export declare function reportedTools(raw: Record<string, any>, model: string): Tool[];
export declare function designContext(model: string | undefined, observation?: {
    raw: Record<string, any>;
    receivedAt: number;
    trays: Tray[];
}, rackSlicing?: boolean): {
    inventory: "unknown";
    volumeMm?: readonly number[] | undefined;
    maxC?: {
        nozzle: number;
        bed: number;
        chamber: number;
    } | undefined;
    slicing?: {
        sameFlowRequired?: boolean | undefined;
        mixedAmsAndExternal?: boolean | undefined;
        mixedNozzleDiameters: boolean;
    } | undefined;
    model?: string | undefined;
    contract: string;
} | {
    loaded: {
        opacity?: "translucent" | "clear" | undefined;
        colour?: string | undefined;
        name?: string | undefined;
        material?: string | undefined;
        spoolTag?: string | undefined;
        profileSource?: "rfid" | undefined;
        nameSource?: "manual" | "rfid" | undefined;
        filamentId?: string | undefined;
        label?: string | undefined;
        slot: number;
        feed: string;
    }[];
    tools?: Tool[] | undefined;
    externalHolders?: number | undefined;
    amsSlots?: number | undefined;
    observedAt: string;
    inventory: string;
    volumeMm?: readonly number[] | undefined;
    maxC?: {
        nozzle: number;
        bed: number;
        chamber: number;
    } | undefined;
    slicing?: {
        sameFlowRequired?: boolean | undefined;
        mixedAmsAndExternal?: boolean | undefined;
        mixedNozzleDiameters: boolean;
    } | undefined;
    model?: string | undefined;
    contract: string;
};
export declare const DESIGN_CONTEXT_OUTPUT_SCHEMA: {
    readonly type: "object";
    readonly properties: {
        readonly contract: {
            readonly type: "string";
            readonly const: "counterpart/1";
        };
        readonly model: {
            type: string;
        };
        readonly inventory: {
            readonly type: "string";
            readonly enum: readonly ["unknown", "partial", "reported"];
        };
        readonly observedAt: {
            type: string;
        };
        readonly volumeMm: {
            readonly type: "array";
            readonly items: {
                readonly type: "number";
            };
            readonly minItems: 3;
            readonly maxItems: 3;
        };
        readonly maxC: {
            readonly type: "object";
            readonly properties: {
                readonly nozzle: {
                    type: string;
                    minimum: number;
                };
                readonly bed: {
                    type: string;
                    minimum: number;
                };
                readonly chamber: {
                    type: string;
                    minimum: number;
                };
            };
        };
        readonly slicing: {
            readonly type: "object";
            readonly properties: {
                readonly mixedNozzleDiameters: {
                    readonly type: "boolean";
                };
                readonly sameFlowRequired: {
                    readonly type: "boolean";
                };
                readonly mixedAmsAndExternal: {
                    readonly type: "boolean";
                };
            };
        };
        readonly amsSlots: {
            type: string;
            minimum: number;
        };
        readonly externalHolders: {
            type: string;
            minimum: number;
        };
        readonly tools: {
            readonly type: "array";
            readonly items: {
                readonly type: "object";
                readonly properties: {
                    readonly id: {
                        type: string;
                        minimum: number;
                    };
                    readonly diameterMm: {
                        readonly type: "number";
                    };
                    readonly type: {
                        type: string;
                    };
                    readonly flow: {
                        type: string;
                    };
                    readonly dock: {
                        type: string;
                        minimum: number;
                    };
                    readonly slot: {
                        type: string;
                        minimum: number;
                    };
                };
                readonly required: readonly ["id", "diameterMm"];
            };
        };
        readonly loaded: {
            readonly type: "array";
            readonly items: {
                readonly type: "object";
                readonly properties: {
                    readonly slot: {
                        type: string;
                        minimum: number;
                    };
                    readonly feed: {
                        type: string;
                    };
                    readonly label: {
                        type: string;
                    };
                    readonly material: {
                        type: string;
                    };
                    readonly name: {
                        type: string;
                    };
                    readonly colour: {
                        type: string;
                    };
                    readonly filamentId: {
                        type: string;
                    };
                    readonly nameSource: {
                        type: string;
                    };
                    readonly profileSource: {
                        type: string;
                    };
                    readonly spoolTag: {
                        type: string;
                    };
                    readonly opacity: {
                        readonly type: "string";
                        readonly enum: readonly ["opaque", "translucent", "clear"];
                    };
                };
                readonly required: readonly ["slot", "feed"];
            };
        };
    };
    readonly required: readonly ["contract", "inventory"];
};
export {};
