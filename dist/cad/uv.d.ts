/** Why an install can't start on this disk, or undefined. A disk that doesn't say how full it is is tried. */
export declare function noRoom(freeBytes: number | undefined, installedBytes: number): string | undefined;
/** uv's own reason in one sentence: its error and last cause, without its download log or this computer's paths. */
export declare function installFailure(error: unknown, installedBytes: number): {
    message: string;
    full: boolean;
} | undefined;
export type Fetch = (url: string, options: {
    signal?: AbortSignal;
}) => Promise<{
    ok: boolean;
    status: number;
    arrayBuffer(): Promise<ArrayBuffer>;
}>;
/** Downloads the pinned uv into `folder`, checks its hash before unpacking, and returns the program's path. */
export declare function fetchUv(folder: string, unpack: (archive: string, folder: string) => Promise<unknown>, options?: {
    signal?: AbortSignal;
    fetch?: Fetch;
    platform?: string;
    arch?: string;
}): Promise<string>;
