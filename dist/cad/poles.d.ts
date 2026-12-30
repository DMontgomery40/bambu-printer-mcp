/**
 * Axial force of uniformly magnetized, parallel, through-thickness poles.
 * The integral of z/(2π |r|³) against the overlap of two pole faces has
 * units of area. Its z→0+ limit is the overlap itself. Combine all four
 * signed face pairs, not point dipoles at contact. See docs/magnets.md.
 */
export type Face = {
    diameter_mm: number;
} | {
    width_mm: number;
    length_mm: number;
};
export declare function poleForceN(face: Face, thickness: number, gap: number, br: number, dx?: number, dy?: number): number;
export type Vector = {
    x: number;
    y: number;
    z: number;
};
/** Force on the moving (upper) member. An attracting pair pulls down,
 * so has negative z. Positive dx moves that member to the right. */
export declare function pairVector(face: Face, t: number, gap: number, br: number, dx: number, dy: number): Vector;
export type DiscSpec = {
    diameter_mm: number;
    thickness_mm: number;
    x_mm: number;
    y_mm: number;
    z_mm: number;
    br_t: number;
    polarity: 1 | -1;
};
export type Wrench = {
    fx_n: number;
    fy_n: number;
    fz_n: number;
    tx_nmm: number;
    ty_nmm: number;
    tz_nmm: number;
};
/** Exact 3D overlap test for two parallel axial discs. Face-to-face contact is not a collision. */
export declare function discsCollide(a: Pick<DiscSpec, "diameter_mm" | "thickness_mm" | "x_mm" | "y_mm" | "z_mm">, b: Pick<DiscSpec, "diameter_mm" | "thickness_mm" | "x_mm" | "y_mm" | "z_mm">, tol_mm?: number): boolean;
/** Exact force (N) and intrinsic torque (N·mm, about moving disc centre) on moving due to fixed.
 * Handles unequal diameters, unequal thicknesses, unequal remanence, lateral offsets and signed face depths. */
export declare function discPairWrench(fixed: DiscSpec, moving: DiscSpec, tol_mm?: number): Wrench;
