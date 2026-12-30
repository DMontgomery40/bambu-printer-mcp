/**
 * Where plate N (1-based) starts in the build frame, as Bambu Studio lays plates out (PartPlateList::compute_origin
 * and compute_colum_count): about sqrt(count) columns, each plate a bed plus a fifth from the next, rows toward -Y.
 */
export declare function plateOrigin(plate: number, plates: number, [width, depth]: [number, number]): [number, number];
