import type { Controls } from "./process-project.js";
import type { NativeNotice } from "./slice-notices.js";
declare const supportKeys: string[];
export { supportKeys };
/** Compare a request with settings, never with the number of support
 * moves actually needed by this shape. A minimum allows a stronger preset. */
export declare function compareControls(cfg: Record<string, unknown>, prusa: boolean, plate: number, req: Controls, strength?: boolean, limits?: string[]): string[];
/** Ordinary jobs have no named process intent. Review a known difference,
 * keeping an otherwise valid slice and its native report intact. The
 * inspector still checks the final file before dispatch. */
export declare function changedControls(path: string, index: number | undefined, req: Controls): Promise<NativeNotice[]>;
