import { type SaxesAttributeNS } from "saxes";
export declare const CORE_3MF_NS = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
export declare const PRODUCTION_3MF_NS = "http://schemas.microsoft.com/3dmanufacturing/production/2015/06";
/** Deepest valid 3MF / slicer metadata XML is <= 8 levels; bounding depth guarantees O(n) saxes namespace lookup. */
export declare const MAX_XML_DEPTH = 64;
export interface XmlSplice {
    start: number;
    end: number;
    text: string;
}
export interface Parsed3mfBuildItem {
    objectId: string;
    printable: boolean;
    transform?: string;
}
export interface Parsed3mfComponentRef {
    objectId: string;
    path: string;
    count: number;
}
export interface Parsed3mfModel {
    hasModel: boolean;
    hasMesh: boolean;
    hasComponent: boolean;
    hasBuildItem: boolean;
    /** First direct-child `<metadata name="...">text</metadata>` values under root `<model>`. */
    metadata: Map<string, string>;
    /** Root `<object>` `name` attributes under `<model>/<resources>`. */
    objectNames: Map<string, string>;
    /** Root `<object>` IDs containing a direct `<mesh>` under `<model>/<resources>`. */
    rootMeshes: Set<string>;
    /** `<object>` IDs whose direct `<mesh>` contains at least one core `<triangle>`. */
    nonEmptyMeshes: Set<string>;
    /** Per root `<object>` ID: component `objectid` -> normalized model path. */
    components: Map<string, Map<string, string>>;
    /** Per root `<object>` ID: distinct `(path, objectid)` component references with placement counts, preserving cross-file ID collisions. */
    componentRefs: Map<string, Parsed3mfComponentRef[]>;
    /** Per root `<object>` ID: component `objectid` -> occurrence count. */
    componentCounts: Map<string, Map<string, number>>;
    /** Direct `<item>` children from the last real direct-child core-3MF `<build>` under root `<model>`. */
    buildItems: Parsed3mfBuildItem[];
}
export interface Parsed3mfGeometry {
    /** Scale factor from the document's declared 3MF `unit` attribute to millimetres (`NaN` if unsupported). */
    unitScale: number;
    meshes: Map<string, number[]>;
    components: Map<string, Array<{
        objectId: string;
        path?: string;
        transform?: string;
    }>>;
    buildItems: Array<{
        objectId: string;
        transform?: string;
    }>;
}
export interface ParsedModelSettingsPart {
    id: string;
    subtype: string;
    settings: Map<string, string>;
}
export interface ParsedModelSettingsObject {
    id: string;
    settings: Map<string, string>;
    parts: ParsedModelSettingsPart[];
}
export interface ParsedModelSettingsPlate {
    metadata: Map<string, string>;
    instances: Map<string, string>[];
}
export interface ParsedModelSettings {
    objects: ParsedModelSettingsObject[];
    plates: ParsedModelSettingsPlate[];
}
export interface ParsedSliceInfoPlate {
    metadata: Map<string, string>;
    activeObjectCount: number;
}
export interface LocatedBuildItem {
    start: number;
    end: number;
    objectId?: string;
    transform?: string;
    hasTransform: boolean;
}
export interface LocatedPlateOrigin {
    platerId: number;
    key: "plate_origin_x" | "plate_origin_y";
    start: number;
    end: number;
}
/** Reads ONLY an exact unprefixed XML attribute (never shadowed by `ns:*` or Unicode-prefixed names). */
export declare function exactAttr(attrs: Record<string, SaxesAttributeNS>, name: string, caseInsensitive?: boolean): string | undefined;
/**
 * Resolves a 3MF Production extension `<component>` `path` attribute strictly:
 * 1. Any attribute bound to the 3MF Production namespace (`http://schemas.microsoft.com/3dmanufacturing/production/2015/06`) with local name `path`.
 * 2. An exact unprefixed `path` attribute.
 * 3. Legacy unbound `p:path` ONLY when prefix `p` is genuinely undeclared in scope (`!pIsDeclared`),
 *    never `xmlns:path`, and never a declared foreign binding such as `xmlns:p="p"`.
 */
export declare function productionPathAttr(attrs: Record<string, SaxesAttributeNS>, pIsDeclared: boolean): string | undefined;
/** Applies non-overlapping string splices in O(n) time when already ordered, collecting retained spans and joining once. */
export declare function applyXmlSplices(xml: string, splices: readonly XmlSplice[]): string;
/**
 * Replaces the quoted value of an exact unprefixed attribute inside an opening or self-closing XML tag,
 * preserving full Unicode attribute names, quote style, and tag structure (paired or self-closing).
 */
export declare function replaceXmlAttrValue(tagText: string, attrName: string, newValue: string): string;
/**
 * Streams a 3MF `3D/3dmodel.model` (Buffer of any size or string) through `SaxesParser({ xmlns: true })`
 * without truncation, extracting model metadata, resource objects/components, and direct-child core `<build>` items.
 * Descendants MUST match the root `<model>`'s namespace (rejecting `<build xmlns="">` resets inside namespaced 3MFs).
 */
export declare function parse3mfModel(input: Buffer | string | undefined, defaultPath?: string): Parsed3mfModel;
/** Parses mesh vertex coordinates, component references, and printable core `<build>` items from a 3MF model file. */
export declare function parse3mfModelGeometry(xml: string): Parsed3mfGeometry;
/** Streams a 3MF mesh file and visits each `<triangle>` under `<model>/<resources>/<object>/<mesh>/<triangles>`. */
export declare function scan3mfMeshTriangles(input: Buffer | string, onTriangle: (objectId: string, paintColor: string | undefined) => void): void;
/** Single-pass O(n) parser for Bambu Studio / OrcaSlicer `Metadata/model_settings.config`. */
export declare function parseModelSettingsConfig(xml: string | undefined): ParsedModelSettings;
/** Single-pass parser for Bambu Studio / OrcaSlicer `Metadata/slice_info.config`. */
export declare function parseSliceInfoPlates(xml: string | undefined): ParsedSliceInfoPlate[];
/** Parses `Metadata/layer_config_ranges.xml` object range extruder options. */
export declare function parseLayerConfigRanges(xml: string): Map<number, number[]>;
/** Parses `Metadata/custom_gcode_per_layer.xml` per-plate tool changes (`type="2"`). */
export declare function parseCustomGcodePerLayer(xml: string): Map<number, number[]>;
/** Locates exact UTF-16 tag spans for direct-child `<item>` elements inside the last real core-3MF `<build>` under `<model>`. */
export declare function locate3mfBuildItems(xml: string): LocatedBuildItem[];
/** Locates exact UTF-16 tag spans for direct-child `plate_origin_x` / `plate_origin_y` `<metadata>` tags inside `<config>/<plate>`. */
export declare function locateModelSettingsOrigins(xml: string): LocatedPlateOrigin[];
