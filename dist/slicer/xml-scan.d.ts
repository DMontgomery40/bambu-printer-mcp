/**
 * Lightweight, comment-aware, quote-aware, DTD-aware XML lexical scanner for 3MF metadata files.
 * Avoids regex pitfalls such as `>` inside attribute values, single-quoted attributes,
 * commented-out elements (`<!-- </plate> -->`, `<!-- </resources><build> -->`), DTD internal
 * subsets (`<!DOCTYPE ... [ <!ENTITY ...> ]>`), namespaced attribute shadowing, and self-closing
 * sibling tags (`<part/>` followed by `<part>...</part>`).
 */
export interface XmlTag {
    kind: "open" | "self-close" | "close";
    name: string;
    localName: string;
    attrsText: string;
    start: number;
    end: number;
}
export interface XmlElement {
    name: string;
    localName: string;
    attrsText: string;
    body: string;
    bodyStart: number;
    selfClosing: boolean;
    start: number;
    end: number;
}
export interface XmlSplice {
    start: number;
    end: number;
    text: string;
}
export interface ParseXmlAttrsOptions {
    caseInsensitive?: boolean;
    /**
     * Local attribute names allowed to fall back to a namespace-prefixed attribute (e.g. `p:path` -> `path`)
     * ONLY when no exact unprefixed attribute is present. Exact attributes always take precedence.
     */
    namespaceFallback?: readonly string[];
}
export interface ModelBufferScan {
    hasModel: boolean;
    hasMesh: boolean;
    hasComponent: boolean;
    hasBuildItem: boolean;
    /** The last real (uncommented) top-level `<build>` element in the model buffer. */
    lastBuild?: XmlElement;
}
export declare function stripXmlComments(xml: string): string;
/** Applies non-overlapping string splices in O(n) time by collecting retained spans and joining once. */
export declare function applyXmlSplices(xml: string, splices: readonly XmlSplice[]): string;
/** Scans real XML open, self-closing, and close tags, skipping comments, CDATA, PIs, and declarations/DTD subsets. */
export declare function scanXmlTags(xml: string): XmlTag[];
/**
 * Lexically parses an XML attribute string into exact-name lookups (handles single/double quotes,
 * arbitrary whitespace around `=`, and `>` inside values).
 * Exact attribute names ALWAYS take precedence over namespace-prefixed attributes, and local-name
 * namespace fallback is opt-in per attribute via `namespaceFallback` (e.g. `p:path` -> `path`).
 */
export declare function parseXmlAttrs(attrsText: string, options?: boolean | ParseXmlAttrsOptions): Map<string, string>;
export declare function readXmlAttr(attrsText: string, name: string, options?: boolean | ParseXmlAttrsOptions): string | undefined;
/** Replaces the quoted value of an exact attribute in an opening or self-closing XML tag while preserving tag structure and quote style. */
export declare function replaceXmlAttrValue(tagText: string, attrName: string, newValue: string): string;
/** Extracts top-level (non-nested) elements matching `localName`, handling both self-closing and paired forms while ignoring comments and DTDs. */
export declare function extractXmlElements(xml: string, localName: string, caseInsensitive?: boolean): XmlElement[];
/** Collects `<metadata key="..." value="..."/>` values inside an XML block, skipping comments/DTDs and handling arbitrary attribute order and `>` in values. */
export declare function readMetadataMap(block: string, caseInsensitive?: boolean): Map<string, string>;
/** Collects all values for a repeated `<metadata key="..." value="..."/>` key inside an XML block. */
export declare function readMetadataValues(block: string, keyName: string, caseInsensitive?: boolean): string[];
/**
 * Lexically scans a raw 3MF `3D/3dmodel.model` UTF-8 buffer from byte 0 in O(n) time without
 * converting huge meshes to JS strings, preserving exact comment, CDATA, and DTD lexical state.
 */
export declare function scan3mfModelBuffer(modelBytes: Buffer | undefined): ModelBufferScan;
/** Extracts the last real (uncommented) `<build>...</build>` element from a 3MF model buffer while preserving full lexical context. */
export declare function extractBuildElementFromModelBytes(modelBytes: Buffer | undefined): XmlElement | undefined;
