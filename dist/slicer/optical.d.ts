export interface Recipe {
    components: string[];
    preview: string;
    ratios_pct: number[];
    gradient_pct?: number[];
}
export type Fields = Record<string, string[]>;
export interface Mix {
    slot: number;
    tools: number[];
    fractions: number[];
    ramp?: number[];
}
export declare function materialPlan(value: unknown): {
    filament_colour: string[];
    filament_type: string[];
    filament_is_mixed: string[];
    filament_mixed_components: string[];
    filament_mixed_sublayer_ratios: string[];
    filament_mixed_gradient: string[];
    filament_mixed_gradient_range: string[];
    filament_mixed_gradient_curve: string[];
    filament_mixed_gradient_per_part: string[];
    enable_mixed_color_sublayer: string;
};
export declare function mixtures(cfg: Record<string, unknown>, count: number): {
    fields: Fields;
    mixes: Mix[];
};
/** A mixed 3MF is itself an explicit request for virtual material slots.
 * Detect this before resolving the process, including CLI callers without
 * process_intent. Only the separately validated slot fields may be imported. */
export declare function includeMixedSlots<T extends Record<string, unknown> | undefined>(args: T): Promise<T>;
export declare function withMixture(profile: Record<string, unknown>, inputPath: string, count: number, encoded?: string): Promise<Record<string, unknown>>;
