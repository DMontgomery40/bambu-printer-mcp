export declare const sourceTools: {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        additionalProperties: boolean;
        properties: {
            field: {
                type: string;
                enum: string[];
            };
            offset: {
                type: string;
                minimum: number;
            };
            count: {
                type: string;
                minimum: number;
                maximum: number;
            };
        };
    };
    outputSchema: {
        type: "object";
        additionalProperties: boolean;
    };
    annotations: {
        readOnlyHint: boolean;
        destructiveHint: boolean;
        idempotentHint: boolean;
        openWorldHint: boolean;
    };
}[];
/** The trusted caller has copied just this revision into pass/design. The tool
 * accepts no path and will neither execute the script nor follow input files. */
export declare function readPassSource(args: Record<string, unknown>): Promise<{
    [x: string]: {
        nextOffset?: number | undefined;
        text: string;
        bytes: number;
        offset: number;
    };
    script?: undefined;
    parameters?: undefined;
} | {
    script: {
        nextOffset?: number | undefined;
        text: string;
        bytes: number;
        offset: number;
    };
    parameters: {
        nextOffset?: number | undefined;
        text: string;
        bytes: number;
        offset: number;
    };
}>;
