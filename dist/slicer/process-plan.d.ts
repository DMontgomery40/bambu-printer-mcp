declare const rules: {
    "smooth-top": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "smooth-highest": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "beam-interlocking": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "clear-through": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    diffuser: {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "even-sheen": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "outside-fit": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "shell-strength": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "noncrossing-infill": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "gyroid-infill": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "layer-bond": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    compliant: {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "steady-feed": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "curl-control": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "short-bridges": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
    "optical-mix": {
        design: string;
        process: string;
        limits: string;
        sources: string[];
    };
};
type Goal = keyof typeof rules;
export type Intent = {
    goals: Goal[];
    direction_deg?: number;
    trial?: string;
    clear_slots?: number[];
};
export declare const processSchema: {
    type: "object";
    additionalProperties: boolean;
    required: string[];
    properties: {
        goals: {
            type: string;
            items: {
                type: string;
                enum: string[];
            };
            minItems: number;
            maxItems: number;
            uniqueItems: boolean;
        };
        direction_deg: {
            type: string;
            minimum: number;
            maximum: number;
            description: string;
        };
        trial: {
            type: string;
            enum: string[];
            description: string;
        };
        clear_slots: {
            type: string;
            items: {
                type: string;
                minimum: number;
                maximum: number;
            };
            minItems: number;
            maxItems: number;
            uniqueItems: boolean;
            description: string;
        };
    };
    description: string;
};
export declare function intent(value: unknown): Intent;
export declare function processAdvice(value: unknown, grade?: string): {
    evidence: {
        design: string;
        process: string;
        limits: string;
        sources: string[];
        goal: "smooth-top" | "smooth-highest" | "beam-interlocking" | "clear-through" | "diffuser" | "even-sheen" | "outside-fit" | "shell-strength" | "noncrossing-infill" | "gyroid-infill" | "layer-bond" | "compliant" | "steady-feed" | "curl-control" | "short-bridges" | "optical-mix";
    }[];
    conditions: string;
    grade?: string | undefined;
    status: string;
    process_intent: Intent;
};
export declare function corePattern(p: Intent | undefined, studio: boolean): "gyroid" | "zig-zag" | "rectilinear" | undefined;
type Profile = Record<string, unknown>;
/** Shared by profile resolution, local modifiers and verification. Units are
 * mm/s. A ceiling never raises an existing lower speed. */
export declare function processSpeedCaps(p: Intent, prusa?: boolean): Map<string, number>;
/** Only the process gets this merge. Preserve explicit settings, array length, lower caps and hardware limits. */
export declare function applyPlan(profile: Profile, encoded: string | undefined, studio: boolean, exact: Profile): Profile;
export {};
