import type { Recipe } from "../slicer/optical.js";
type Available = {
    name?: string;
    vendor?: string;
    material?: string;
    filamentId?: string;
    colour?: string;
    colours?: string[];
    slot?: number;
};
export type PaletteRequest = {
    target: string;
    top?: string;
    mode?: "CMYKW" | "CMYW" | "RYBW";
    spools?: Available[];
};
/** sRGB (D65) to CIELAB with the same white. No adaptation to print lighting. */
export declare function lab(rgb: string): number[];
export declare function choosePalette(request: PaletteRequest, inventory: {
    loaded?: Available[];
    sparesOnHand?: Available[];
}): {
    status: string;
    source: string;
    next: string;
} | {
    next: string;
    mode: "CMYKW" | "CMYW" | "RYBW";
    product: string;
    source: string;
    table_sha256: string;
    stock: string[];
    eligible_recipes: number;
    status: string;
} | {
    mode: "CMYKW" | "CMYW" | "RYBW";
    product: string;
    source: string;
    table_sha256: string;
    stock: string[];
    eligible_recipes: number;
    status: string;
    next?: undefined;
} | {
    components: {
        key: string;
        recipe_rgb: string;
        display_rgb?: string;
        index: number;
        location: string;
        slot?: number;
        by: string;
    }[];
    closest_plain_display: {
        delta_e76: number;
        key: string;
        recipe_rgb: string;
        display_rgb?: string;
        index: number;
        location: string;
        slot?: number;
        by: string;
    };
    endpoints: {
        target: string | undefined;
        preview: string;
        reported_lab: number[];
        evidence: string;
        ratios_pct: number[];
        delta_e76: number;
    }[];
    palette: Recipe;
    virtual_slot: number;
    process_intent: {
        goals: string[];
    };
    instructions: string;
    limits: string[];
    mode: "CMYKW" | "CMYW" | "RYBW";
    product: string;
    source: string;
    table_sha256: string;
    stock: string[];
    eligible_recipes: number;
    status: string;
    next?: undefined;
};
export {};
