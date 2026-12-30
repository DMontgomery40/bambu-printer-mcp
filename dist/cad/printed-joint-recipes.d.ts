export type JointFunction = "open" | "swap" | "locate" | "breakaway" | "index" | "fold" | "bend" | "dampen" | "conform" | "seal" | "split" | "transmit" | "permanent";
export type JointConstraint = "no-inserts" | "no-magnets" | "no-tools" | "field-sensitive" | "child-accessible" | "barrier" | "flush" | "reversible" | "no-pause" | "high-cycle" | "shear" | "positive-lock" | "one-build";
export type JointKind = "sandwiched_flex_hinge" | "strap_rigid_housing" | "graded_hardness_elastomer" | "ligament_ball_vertebra" | "beam_interlock_seam";
export type ServiceEnvironment = "indoor" | "dishwasher" | "outdoor_uv";
export type StockItem = {
    location: "loaded" | "spare";
    index: number;
    grade: string;
    family?: string;
    strandMm?: number;
    slot?: number;
};
export type MachineSummary = {
    inventory?: string;
    tools?: unknown[];
    profileTools?: {
        nozzleDiametersMm?: number[];
    };
    chamberHeated?: boolean;
};
export type RecipeNeed = {
    functions: readonly JointFunction[];
    constraints?: readonly JointConstraint[];
    joint_kind?: JointKind;
    service?: ServiceEnvironment;
};
export type RecipeContext = {
    printer?: MachineSummary;
    stock?: readonly StockItem[];
    simultaneous_paths?: number;
};
export type ProvenanceKind = "official_bambu_3mf_verified" | "official_slicer_profiles" | "official_slicer_source" | "documented_practitioner_build" | "official_showcase_architecture" | "published_peer_reviewed" | "derived_engineering_guidance";
export type StockMatchStatus = "original_matched" | "on_hand_substitution" | "supported_not_on_hand" | "unmet_constraint";
export type MaterialClass = "rigid" | "soft_elastomer" | "medium_elastomer" | "firm_elastomer";
export type ShoreHardness = {
    scale: "A" | "D";
    value: number;
};
export type StockClassificationKind = MaterialClass | "ungraded_elastomer" | "support" | "foam" | "unknown";
export type ClassifiedStock = {
    kind: StockClassificationKind;
    polymer?: string;
    shore?: ShoreHardness;
    exactGrade?: string;
    strandMm?: number;
};
export type RoleSpec = {
    role: string;
    material_class: MaterialClass;
    reference_example: string;
    purpose: string;
    preferred_strand_mm?: number;
    geometry_grading_fallback?: string;
};
export type RecipeSource = {
    kind: ProvenanceKind;
    label: string;
    url: string;
    conditions: string;
};
export type JointRecipe = {
    id: JointKind;
    title: string;
    provenance: ProvenanceKind;
    min_paths: number;
    preferred_nozzle_mm?: number[];
    roles: RoleSpec[];
    construction: string;
    slicer_knobs: string[];
    device_transfer_note: string;
    verify: string[];
    sources: RecipeSource[];
};
export declare const jointRecipes: readonly JointRecipe[];
/** An AMS designation describes feeding. Only an identified product or an explicit label
 * establishes a nominal durometer. A range or two different scales is not one rating. */
export declare function parseShoreHardness(text: string): ShoreHardness | undefined;
/** Shared stock classifier for printed-joint recipes and architecture.ts.
 * Uses existing catalog/identity/grade-labels helpers; never treats unknown grades as exact rigid
 * or ungraded elastomers as exact medium. */
export declare function classifyRecipeStock(item: StockItem): ClassifiedStock;
/** Alias exported for architecture.ts and external consumers. */
export declare const classifyStockItem: typeof classifyRecipeStock;
export type RoleAssignment = {
    role: string;
    required_class: MaterialClass;
    status: "exact" | "substituted" | "geometry_graded" | "missing";
    chosen?: {
        grade: string;
        location: "loaded" | "spare";
        index: number;
        slot?: number;
        strandMm?: number;
    };
    note?: string;
};
export type JointRecipeRecommendation = {
    id: JointKind;
    title: string;
    provenance: ProvenanceKind;
    stock_status: StockMatchStatus;
    assignments: RoleAssignment[];
    substitutions: string[];
    missing_roles: string[];
    warnings: string[];
    construction: string;
    slicer_knobs: string[];
    device_transfer_note: string;
    verify: string[];
    sources: RecipeSource[];
};
export declare function selectJointRecipes(need: RecipeNeed, context?: RecipeContext): JointRecipeRecommendation[];
/** Reuse the architecture's current inventory for every shortlisted recipe.
 * Discard it after this request. A later read may have different grades or tools. */
export declare function selectIdentifiedJointRecipes(need: RecipeNeed, context: Omit<RecipeContext, "stock"> & {
    stock?: readonly {
        item: StockItem;
        cls: ClassifiedStock;
    }[];
}): JointRecipeRecommendation[];
