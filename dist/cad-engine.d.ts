import { type CadStorage } from "./cad/storage.js";
import { type CadSystem } from "./cad/process.js";
import { type Fetch } from "./cad/uv.js";
export type CadArguments = Record<string, unknown>;
export interface CadOptions {
    dataDir?: string;
    outputRoots: string[];
    system?: CadSystem;
    /** Downloads uv when the computer has none (tests replace it). */
    fetch?: Fetch;
    /** Free bytes on the engine's disk (tests replace it). */
    freeBytes?: (folder: string) => Promise<number>;
}
export interface CadProgress {
    stage: "preparing" | "queued" | "installing" | "removing" | "building" | "inspecting" | "checking" | "rendering";
    message: string;
    queueWaitMs?: number;
}
export interface CadStatus {
    configured: boolean;
    ready: boolean;
    python: string | null;
    build123d: string;
    platform: string;
    storage: CadStorage;
    error?: string;
    /** The person took the engine out: nothing installs it again until cad_setup with install: true. */
    removed?: true;
    /** Set when this call re-verified the installed runtime without changing its packages. */
    reverified?: string;
}
export declare class CadEngine {
    private readonly options;
    private readonly system;
    readonly dataDir: string;
    private reverifyFailure?;
    /** How long a re-check waits for another CAD operation to let go of the engine (Counterpart reads status with 30 s). */
    busyWaitMs: number;
    /** Within this window a freed engine is re-checked here; later this call only waits for the other call's result, so
     * a wait plus a ~17 s re-check cannot overrun the status deadline. */
    busyRetryMs: number;
    constructor(options: CadOptions);
    status(): Promise<CadStatus>;
    failure(error: unknown, tool: string): Promise<{
        storage: CadStorage;
        status: "error";
        code: "cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed";
        message: string;
        tool: string;
        retryable: boolean;
        suggestion: string;
    }>;
    private allowedDirectory;
    private environment;
    private exclusive;
    private confined;
    setup(args: CadArguments, signal?: AbortSignal, onProgress?: (event: CadProgress) => void): Promise<Record<string, unknown>>;
    /** Installs the pinned packages and proves them. The caller holds the engine. */
    private install;
    /** Linux may lack bubblewrap, or block it: say so before downloading an engine that could not run. */
    private requireConfinement;
    /** uv for a computer without it: the pinned release, beside the package cache and removed with it. */
    private fetchUv;
    /** Takes the engine out: its Python, packages and downloads go, saved designs stay. The caller holds the engine. */
    private remove;
    /**
     * The engine is in by default: the first cad_run on a computer without it installs it, once, however many calls
     * wait for it. Returns why it isn't ready otherwise (taken out, unsupported, or a failed re-check).
     */
    private prepare;
    /**
     * The proof setup ends with: the runtime's imports, then the confined build, STL and STEP round trip, then the ready
     * marker with the engine fingerprint and the runtime identity it proved. Shared by cad_setup and the automatic
     * re-verification after an update that changed only the engine's sources.
     */
    private verify;
    /**
     * An engine update or a changed macOS device number can invalidate a proof even with the same installed
     * interpreter and packages. Recheck the storage and the confined round trip before trusting the new marker.
     * A changed lock or interpreter still needs cad_setup with install: true.
     */
    ensureReady(signal?: AbortSignal, deadline?: number, onProgress?: (event: CadProgress) => void): Promise<CadStatus>;
    private canReverify;
    /** The interpreter the venv runs and whether its installed distributions are exactly requirements.lock's pins. */
    private runtimeIdentity;
    private fingerprintCache?;
    private fingerprint;
    private requireSupportedStorage;
    private inputFile;
    run(args: CadArguments, signal?: AbortSignal, onProgress?: (event: CadProgress) => void): Promise<Record<string, unknown>>;
    /**
     * Read a bounded sidecar file beneath job without following symlinks on any path component.
     */
    private readSafeSidecar;
    /** Mark only the public binary STL. Build the guide-bearing project from the
     * original verified buffer. Atomic replacement leaves linked files untouched. */
    private markPreview;
    /**
     * When build() returned project_3mf(), write <name>.3mf from the sandbox's manifest and part STLs (this trusted
     * process writes it; the sandbox only meshed the parts) and read it back as list_3mf_plates does.
     */
    private project3mf;
    checkFit(args: CadArguments, signal?: AbortSignal, onProgress?: (event: CadProgress) => void): Promise<Record<string, unknown>>;
    /**
     * The engine's viewer: pictures of any model file for an agent to look at. Whole or up close, from any side, cut
     * open, or against another model with the distance between them. Returns one JPEG sheet and what was measured.
     */
    view(args: CadArguments, signal?: AbortSignal, onProgress?: (event: CadProgress) => void): Promise<{
        receipt: Record<string, unknown>;
        jpeg: string;
    }>;
    private viewable;
}
