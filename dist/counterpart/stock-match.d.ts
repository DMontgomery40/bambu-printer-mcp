type Feed = {
    material?: string;
    filamentId?: string;
    name?: string;
    opacity?: string;
    colour?: string;
    nozzle?: {
        diameter?: number;
        flow?: string;
        type?: string;
    };
    profileSource?: string;
    nameSource?: string;
};
/** For an unsliced design only. A specific product may live under a
 * broad tray class, but never automatically match a conflicting grade,
 * hardness, filler, diameter, support/foam role, or opacity.
 * Do not widen a sliced project or a dispatch identity. */
export declare function matchesColourSlot(wanted: string | undefined, tray: Feed): boolean;
export declare function matchesDesign(wanted: string | undefined, tray: Feed): boolean;
export {};
