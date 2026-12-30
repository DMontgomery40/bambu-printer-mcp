/** Locate an intact slicer settings block on this plate. Studio normally
 * writes it near the beginning, Orca and Prusa can write it at the end.
 * Do not join partial blocks across an unread middle. */
export declare function plateProcess(program: Buffer | string): {
    prusa: boolean;
    block: string;
};
/** Select only named process values. Never expose the whole configuration
 * (which may also contain start scripts and filenames) as design context. */
export declare function processValues(block: string, keys: readonly string[]): Record<string, string>;
