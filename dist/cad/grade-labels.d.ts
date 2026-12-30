/** Product names and chemistry are separate. These aliases describe labels,
 * never a conversion of strength, stock availability or print compatibility. */
export declare const key: (v: string) => string;
export declare function label(value: string): string;
export declare function productKey(v: string): string;
export declare function otherKey(v: string): string;
/** Direction matters. A broad tray label can describe a more specific
 * confirmed product. The inverse (or a different filler) is not implied. */
export declare function familyIncludes(broad: string, product: string): boolean;
/** Family labels may be more specific than Studio's classification. Keep
 * modifiers (including unlisted ones) rather than treating a reinforced
 * compound as its unfilled base. No prefix tests on unrelated polymers. */
export declare function compound(value: string): string | undefined;
/** Only familiar unbranded/Bambu marketing variants. Never strip third-party
 * maker prefixes here so proposalMaterial() preserves exact spool identity. */
export declare function marketed(value: string): string | undefined;
/** Qualified polymer family for calculation and thermal policy only (never for
 * physical spool identity or dispatch matching). Resolves ordinary maker- and
 * colour-qualified single-polymer labels while rejecting foams, supports, heavy
 * fillers, multi-polymer blends, uncaptured reinforcements and unknown suffixes. */
export declare function qualifiedFamily(value: string): string | undefined;
export declare function expandedResin(v: string): string | undefined;
/** Match a design label to the class reported by the feeder. A loaded
 * spool still has to pass the separate, exact recheck before dispatch.
 * Preserve unfamiliar suffixes instead of guessing the first word. */
export declare function proposalMaterial(value: string | undefined): string | undefined;
