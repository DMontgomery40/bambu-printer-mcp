export declare function errorField(test: string): {
    id: string;
    label: string;
    example: string;
} | undefined;
export type Metric = {
    quantity: string;
    unit: string;
    min: number;
    max: number;
    mean: number;
    sampleSd?: number;
    boundedMin?: number;
    boundedMax?: number;
};
export type ErrorSpec = {
    inputs: string;
    absolute: number[];
};
export declare function instrumentLimits(test: string, raw: string | undefined): ErrorSpec | undefined;
export declare function fixedInputNote(test: string, spec: ErrorSpec | undefined, count: number): string;
export declare function includeErrors(test: string, rows: number[][], raw: Metric[], spec: ErrorSpec | undefined, width: number, thickness: number): Metric[];
