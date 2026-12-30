import { type ChildProcess } from "node:child_process";
import { SlicerStalled } from "../refusal.js";
export interface SlicerLaunch {
    /** The environment for the slicer process (undefined: inherit this server's). */
    env?: NodeJS.ProcessEnv;
    /** Seconds without CPU or output after which the slice is stopped and reported (watchForStall); 0: never. */
    stallSeconds: number;
    /** Removes this launch's home folder. */
    cleanup(): Promise<void>;
}
/**
 * The launch for one slice. On macOS a Bambu-compatible CLI gets its own empty home folder (always: an inherited
 * CFFIXED_USER_HOME is replaced, since a home that held a stalled slice may hold the history that stalled it), and
 * is watched for stalls. A new folder each slice, not one kept in the data folder, so no crash history can build up
 * in it. Elsewhere nothing changes: no AppKit, and a slicer there may run behind a wrapper (AppImage, Flatpak) whose
 * own CPU says nothing about the slicer's.
 */
export declare function prepareSlicerLaunch(slicerType: string, tempDir: string, platform?: NodeJS.Platform): Promise<SlicerLaunch>;
/**
 * Seconds a slicer may use no CPU and write nothing before it is treated as waiting on a dialog
 * (SLICER_STALL_SECONDS, 1-3600; 0 turns the check off). A slice is never idle that long: it computes or writes.
 */
export declare function slicerStallSeconds(raw?: string | undefined): number;
/** "[[dd-]hh:]mm:ss[.cc]" from ps -o time= (macOS: m:ss.cc; Linux: [dd-]hh:mm:ss), in seconds. */
export declare function parseCpuTime(text: string): number | undefined;
export declare function slicerCpuActive(cpuSeconds: number, pollMs: number): boolean;
/**
 * Calls onStall once when the child has used no CPU and written nothing to stdout or stderr for `seconds`, counted
 * in consecutive polls (so a Mac that sleeps meanwhile doesn't count the sleep). It starts counting only after the
 * child has shown it is running (output or CPU), and does nothing where CPU time can't be read. Returns a stop
 * function; it also stops when the child exits.
 */
export declare function watchForStall(child: ChildProcess, seconds: number, onStall: () => void): () => void;
/** The failure for a slicer stopped by watchForStall. */
export declare function stalledSlicerError(slicerType: string, seconds: number): SlicerStalled;
/**
 * The CLI can exit and close both pipes while a helper in its process
 * group is still exiting. Only inspect a group we have already stopped.
 * Signal 0 checks existence without signalling a new process. Bound the
 * drain because a host's init can leave a zombie visible indefinitely.
 */
export declare function drainStoppedSlicerGroup(pid: number | undefined): Promise<void>;
