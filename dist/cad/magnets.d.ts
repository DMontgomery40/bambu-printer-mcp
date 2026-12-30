import { type Face } from "./poles.js";
type Load = {
    normal_n?: number;
    tangent_n?: number;
    moment_nmm?: number;
    row_spacing_mm?: number;
    mu?: number;
    factor?: number;
};
type PullTest = {
    source: string;
    conditions: string;
    temperature_c?: number;
    points: {
        gap_mm: number;
        readings_n: number[];
    }[];
};
type Magnet = Face & {
    thickness_mm: number;
    mate: "identical" | "steel";
    grade?: string;
    br_t?: number;
    sites?: number;
    cover_mm?: number;
    mate_cover_mm?: number;
    clearance_mm?: number;
    offset_x_mm?: number;
    offset_y_mm?: number;
    service_c?: number;
    rated_c?: number;
    load?: Load;
    test?: PullTest;
    install?: "enclose" | "after";
    layer_mm?: number;
    xy_allowance_mm?: number;
    top_allowance_mm?: number;
};
export declare const magnetInput: {
    description: string;
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: boolean;
};
export declare const nominalGradeMaxC: (grade?: string) => number;
export declare function temperatureIssue(service: number | undefined, rated: number | undefined, stock: {
    grade?: string;
    br_t?: number;
}[]): string | undefined;
export declare function remanence(q: {
    grade?: string;
    br_t?: number;
    service_c?: number;
}): {
    br: readonly [number, number];
    listed: readonly [1.13, 1.17] | readonly [1.47, 1.53] | readonly [1.14, 1.17] | readonly [1.3, 1.33] | readonly [1.36, 1.42] | readonly [1.43, 1.48] | readonly [1.17, 1.21] | readonly [1.22, 1.26] | readonly [1.26, 1.29] | readonly [1.3, 1.32] | readonly [1.33, 1.37] | readonly [1.38, 1.42] | readonly [1.41, 1.45] | readonly [1.45, 1.48] | undefined;
    grade: "N33" | "N55" | "N33H" | "N42M" | "N42H" | "N48M" | "N48H" | "N52M" | "N35" | "N38" | "N40" | "N42" | "N45" | "N48" | "N50" | "N52" | undefined;
    basis: string;
};
export declare function magnet(q: Magnet): {
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    outside_temperature_rating: boolean;
    per_site_n: number[];
    steel_allowance_mm?: number | undefined;
    ideal_contact_n?: number[] | undefined;
    br_t: readonly [number, number];
    source: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
} | {
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    available_normal_n: number;
    per_site_n: number[];
    steel_allowance_mm?: number | undefined;
    ideal_contact_n?: number[] | undefined;
    br_t: readonly [number, number];
    source: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
} | {
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    outside_temperature_rating: boolean;
    per_site_n: number[];
    source: string;
    conditions: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
} | {
    polarity: string;
    limits: string[];
    pocket?: {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        diameter_mm: number;
        width_mm?: undefined;
        length_mm?: undefined;
    } | {
        depth_mm: number;
        headroom_mm: number;
        xy_allowance_mm: number;
        method: string;
        width_mm: number;
        length_mm: number;
        diameter_mm?: undefined;
    } | undefined;
    demand?: {
        assumption: string;
        shear?: string | undefined;
        result: string;
        minimum_mu?: number | undefined;
        per_site_required_n?: number | undefined;
        factor: number;
        per_site_opening_n: number;
        per_site_slide_n: number;
    } | undefined;
    available_normal_n: number;
    per_site_n: number[];
    source: string;
    conditions: string;
    status: string;
    mate: "identical" | "steel";
    sites: number;
    parts: number;
    gap_mm: number;
    basis: string;
};
export {};
