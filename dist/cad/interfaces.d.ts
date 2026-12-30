import type { Grade } from "./materials.js";
declare const modes: readonly ["support", "tension", "shear", "opening", "all"];
export type JointRequest = {
    base: string;
    next: string;
    mode?: typeof modes[number];
};
export declare const jointInput: {
    type: string;
    additionalProperties: boolean;
    required: string[];
    properties: {
        base: {
            type: string;
            minLength: number;
            maxLength: number;
            pattern: string;
            description: string;
        };
        next: {
            type: string;
            minLength: number;
            maxLength: number;
            pattern: string;
            description: string;
        };
        mode: {
            type: string;
            enum: readonly ["support", "tension", "shear", "opening", "all"];
        };
    };
    description: string;
};
export declare function jointEvidence(q: JointRequest, grades: Grade[]): {
    status: string;
    requested: JointRequest;
    groups: {
        measurements: {
            order: string;
            scope: string;
            base: string;
            next: string;
            configuration: string;
            mean: number;
            sd?: number;
            n?: number;
            force_n?: number;
        }[];
        ref: string;
        authors: string;
        machine: string;
        process: string;
        method: string;
        units: string;
        mode: Exclude<(typeof modes)[number], "all">;
        ordered: boolean;
        notes: string;
    }[];
    limits: string;
    next: string;
};
export {};
