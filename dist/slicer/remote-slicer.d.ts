import type { BambuSliceOptions } from '../stl/stl-manipulator.js';
export declare function remoteEndpointForRecipe(): string;
export declare function validateRemoteSliceOptions(options?: BambuSliceOptions): number;
export interface ValidatedRemoteSliceRequest {
    plate: number;
    bedType: string;
    model: string;
    nozzles: number[];
    materials: string[];
    ext: string;
}
/** Validate remote slicing capabilities, profiles, bed type, and layout before recording recipes or uploading. */
export declare function validateRemoteSliceRequest(input: {
    inputPath: string;
    machinePath: string;
    processPath: string;
    filamentPaths: string[];
    options?: BambuSliceOptions;
}): Promise<ValidatedRemoteSliceRequest>;
/** Upload only locally prepared profiles, then inspect the exact downloaded 3MF. */
export declare function sliceWithOrcaApi(input: {
    inputPath: string;
    machinePath: string;
    processPath: string;
    filamentPaths: string[];
    outputPath: string;
    options?: BambuSliceOptions;
    isCancelled: () => boolean;
}): Promise<string>;
