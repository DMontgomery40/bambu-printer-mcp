import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
/** One unresolved design tradeoff. Headless passes can persist the same form as a project question. */
export type Decision = {
    question: string;
    options: string[];
    consequence: string;
    delivery?: "interactive" | "project";
};
export declare function designDecision(request: Decision, server?: Server): Promise<{
    status: string;
    ask: {
        question: string;
        options: string[];
    };
    elicitation: {
        method: string;
        params: {
            mode: "form";
            message: string;
            requestedSchema: {
                type: "object";
                properties: {
                    choice: {
                        type: "string";
                        title: string;
                        enum: string[];
                    };
                    text: {
                        type: "string";
                        title: string;
                        maxLength: number;
                        description: string;
                    };
                };
            };
        };
    };
    next: string;
} | {
    status: "cancel" | "decline";
    next: string;
    question?: undefined;
    answer?: undefined;
    source?: undefined;
} | {
    status: string;
    question: string;
    answer: string | undefined;
    source: string;
    next?: undefined;
}>;
