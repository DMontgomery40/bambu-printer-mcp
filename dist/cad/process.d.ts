export interface CadProcessOptions {
    env: NodeJS.ProcessEnv;
    cwd?: string;
    timeoutMs: number;
    signal?: AbortSignal;
    /** Release a preloading inspector on its private stdin only after the build is verified. */
    exportsReady?: Promise<unknown>;
    /** "fail" (default, for machine JSON stdout) kills on overflow; "truncate" keeps bounded head+tail bytes. */
    stdoutOverflow?: "fail" | "truncate";
    /** Maximum retained bytes per stream (default 2 MiB for fail mode; 208 KiB head+tail for truncate mode). */
    maxOutputBytes?: number;
}
export interface CadProcessResult {
    stdout: string;
    stderr: string;
    stdoutTruncated?: boolean;
    stderrTruncated?: boolean;
}
export interface CadSystem {
    platform: NodeJS.Platform;
    run(file: string, args: string[], options: CadProcessOptions): Promise<{
        stdout: string;
        stderr?: string;
        stdoutTruncated?: boolean;
        stderrTruncated?: boolean;
    }>;
}
/** No shell, no inherited printer/provider environment, bounded output, and kill the entire dispatched group. */
export declare function runCadProcess(file: string, args: string[], options: CadProcessOptions): Promise<CadProcessResult>;
export declare const defaultCadSystem: CadSystem;
export interface CadSandboxRoots {
    data: string;
    job: string;
    assets: string;
    python: string;
    readonly: string[];
    inputs?: string[];
}
/** Linux uses an empty mount tree and fresh user/PID/network namespaces. A missing/blocked bwrap is fatal. */
export declare function cadSandbox(platform: NodeJS.Platform, r: CadSandboxRoots): Promise<{
    command: string;
    args: string[];
}>;
