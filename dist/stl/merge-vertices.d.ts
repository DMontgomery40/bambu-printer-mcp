import type * as THREE from 'three';
export type MergeVerticesFallback = (geometry: THREE.BufferGeometry, tolerance?: number) => THREE.BufferGeometry;
export interface MergeVerticesThreeDeps {
    Uint16BufferAttribute: typeof THREE.Uint16BufferAttribute;
    Uint32BufferAttribute: typeof THREE.Uint32BufferAttribute;
    mergeVerticesFallback: MergeVerticesFallback;
}
/**
 * Typed-array open-addressed hash table equivalent to Three.js
 * BufferGeometryUtils.mergeVertices. Preserves exact `~~(v * mult + add)`
 * Int32 truncation semantics (including negative coordinates and unusual
 * tolerances), attribute constructors, index buffer width, and vertex order.
 * Falls back to Three.js for morph targets, interleaved or normalized
 * attributes, non-finite tolerances, or unusual attribute layouts.
 */
export declare function mergeVerticesTypedArray(geometry: THREE.BufferGeometry, tolerance: number | undefined, deps: MergeVerticesThreeDeps): THREE.BufferGeometry;
