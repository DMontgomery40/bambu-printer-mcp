/** A seam can do several jobs. Compare physical routes before deciding
 * which bodies exist, then use the solvers on the shortlisted layouts.
 * Inputs describe required behavior, never names of example products. */
import { type JointKind, type ServiceEnvironment } from "./printed-joint-recipes.js";
declare const functions: readonly ["open", "swap", "locate", "breakaway", "index", "fold", "bend", "dampen", "conform", "seal", "split", "transmit", "permanent"];
type Function = typeof functions[number];
declare const constraints: readonly ["no-inserts", "no-magnets", "no-tools", "field-sensitive", "child-accessible", "barrier", "flush", "reversible", "no-pause", "high-cycle", "shear", "positive-lock", "one-build"];
type Constraint = typeof constraints[number];
type Item = {
    location: "loaded" | "spare";
    index: number;
    grade: string;
    family?: string;
    strandMm?: number;
    slot?: number;
};
type Machine = {
    inventory?: string;
    tools?: {
        diameterMm?: number;
        slot?: number;
        flow?: string;
        dock?: number;
    }[];
    profileTools?: {
        nozzleDiametersMm?: number[];
        singleExtruderMultiMaterial?: boolean;
    };
    nozzleReport?: {
        mmu?: boolean;
    };
    slicing?: {
        mixedNozzleDiameters?: boolean;
    };
};
export type Context = {
    printer?: Machine;
    stock: Item[];
};
export type Problem = {
    functions: Function[];
    constraints?: Constraint[];
    members?: string[];
    hardware?: "on-hand" | "obtainable" | "unknown";
    simultaneous_paths?: number;
    service?: ServiceEnvironment;
    joint_kind?: JointKind;
};
export declare const architectureInput: {
    type: string;
    additionalProperties: boolean;
    required: string[];
    properties: {
        members: {
            type: string;
            items: {
                type: string;
                minLength: number;
                maxLength: number;
            };
            minItems: number;
            maxItems: number;
            uniqueItems: boolean;
        };
        functions: {
            type: string;
            items: {
                type: string;
                enum: readonly string[];
            };
            minItems: number;
            maxItems: number;
            uniqueItems: boolean;
        };
        constraints: {
            type: string;
            items: {
                type: string;
                enum: readonly string[];
            };
            minItems: number;
            maxItems: number;
            uniqueItems: boolean;
        };
        hardware: {
            type: string;
            enum: string[];
        };
        service: {
            type: string;
            enum: string[];
            description: string;
        };
        joint_kind: {
            type: string;
            enum: JointKind[];
            description: string;
        };
        simultaneous_paths: {
            type: string;
            minimum: number;
            maximum: number;
            description: string;
        };
    };
    description: string;
};
export declare function architecture(q: Problem, context?: Context, scoped?: boolean): {
    available?: {
        paths: number | undefined;
        flexible: {
            grade: string;
            location: "loaded" | "spare";
            index: number;
            slot: number | undefined;
            strandMm: number | undefined;
        }[] | undefined;
        other: {
            grade: string;
            location: "loaded" | "spare";
            index: number;
            slot: number | undefined;
            strandMm: number | undefined;
        }[] | undefined;
        scope: string;
    } | undefined;
    other_recipe_ids?: JointKind[] | undefined;
    recipes?: (import("./printed-joint-recipes.js").JointRecipeRecommendation | {
        warnings?: string[] | undefined;
        missing_roles?: string[] | undefined;
        id: JointKind;
        title: string;
        provenance: import("./printed-joint-recipes.js").ProvenanceKind;
        stock_status: import("./printed-joint-recipes.js").StockMatchStatus;
        construction: string;
        verify: string[];
        assignments: {
            chosen?: {
                grade: string;
                location: "loaded" | "spare";
                index: number;
                slot?: number;
                strandMm?: number;
            } | undefined;
            role: string;
            status: "exact" | "substituted" | "geometry_graded" | "missing";
        }[];
    })[] | undefined;
    status: string;
    members: string[] | undefined;
    functions: ("split" | "index" | "open" | "swap" | "locate" | "breakaway" | "fold" | "bend" | "dampen" | "conform" | "seal" | "transmit" | "permanent")[];
    choices: {
        route: string;
        purpose: string;
        detail: string;
        check: string;
    }[];
    actions: string[];
    gaps: string[];
};
export {};
