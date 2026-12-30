/**
 * Lightweight, comment-aware, quote-aware XML lexical scanner for 3MF metadata files.
 * Avoids regex pitfalls such as `>` inside attribute values, single-quoted attributes,
 * commented-out elements (`<!-- </plate> -->`, `<!-- <build> -->`), and self-closing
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
export declare function stripXmlComments(xml: string): string;
/** Scans real XML open, self-closing, and close tags, skipping comments, CDATA, PIs, and declarations. */
export declare function scanXmlTags(xml: string): XmlTag[];
/** Lexically parses an XML attribute string into exact-name and local-name lookups (handles single/double quotes and `>` inside values). */
export declare function parseXmlAttrs(attrsText: string, caseInsensitive?: boolean): Map<string, string>;
export declare function readXmlAttr(attrsText: string, name: string, caseInsensitive?: boolean): string | undefined;
/** Replaces the quoted value of an attribute in an opening or self-closing XML tag while preserving tag structure and quote style. */
export declare function replaceXmlAttrValue(tagText: string, attrName: string, newValue: string): string;
/** Extracts top-level (non-nested) elements matching `localName`, handling both self-closing and paired forms while ignoring comments. */
export declare function extractXmlElements(xml: string, localName: string, caseInsensitive?: boolean): XmlElement[];
/** Collects `<metadata key="..." value="..."/>` values inside an XML block, skipping comments and handling arbitrary attribute order and `>` in values. */
export declare function readMetadataMap(block: string, caseInsensitive?: boolean): Map<string, string>;
/** Collects all values for a repeated `<metadata key="..." value="..."/>` key inside an XML block. */
export declare function readMetadataValues(block: string, keyName: string, caseInsensitive?: boolean): string[];
/** Extracts the last real (uncommented) `<build>...</build>` element from a 3MF model buffer, even when huge meshes precede it or comments follow it. */
export declare function extractBuildElementFromModelBytes(modelBytes: Buffer | undefined): XmlElement | undefined;
