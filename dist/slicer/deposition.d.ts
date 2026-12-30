/** Read-only reconstruction of planned polymer volume. No G-code is emitted.
 * All linear distances in mm, angles in radians, tools zero-based. */
type Stroke = (id: number, tool: number, x: number, y: number, x1: number, y1: number, zTop: number, h: number, v: number, feature: string) => void;
/** Only movements carrying positive feed on recognized printed features count.
 * A missed feature must not quietly turn a partially decoded body into a beam. */
export declare function readDeposition(program: string, diameters: number[], visit: Stroke): {
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
};
export {};
