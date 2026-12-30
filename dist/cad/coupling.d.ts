/** Plane of the seam, looking from the moving part towards the base.
 * The two lists name the pole visible on each mating face when closed,
 * both projected onto the same plane, not the view after opening the lid.
 * Optional z_mm gives signed mating-face depth along the seam normal (+z
 * towards the moving part): fixed defaults to 0, moving to gap_mm. */
export type Site = {
    x_mm: number;
    y_mm: number;
    pole: "N" | "S";
    z_mm?: number;
    diameter_mm?: number;
    thickness_mm?: number;
    grade?: string;
    br_t?: number;
};
export type Pose = {
    dx_mm?: number;
    dy_mm?: number;
    lift_mm?: number;
    dz_mm?: number;
    turn_deg?: number;
};
export type Coupling = {
    diameter_mm?: number;
    thickness_mm?: number;
    gap_mm: number;
    grade?: string;
    br_t?: number;
    datum_mm?: [number, number, number];
    fixed: Site[];
    moving?: Site[];
    path?: Pose[];
    opening_n?: number;
    release_max_n?: number;
    service_c?: number;
    rated_c?: number;
};
export declare const couplingInput: {
    description: string;
    type: string;
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: boolean;
};
export declare function couplingTemperatureIssue(q: Coupling): string | undefined;
export type FieldSiteResult = {
    x_n: number;
    y_n: number;
    pull_n: number;
    tx_nmm: number;
    ty_nmm: number;
    z_center_mm: number;
};
export type FieldResult = {
    x_n: number;
    y_n: number;
    pull_n: number;
    mx_nmm: number;
    my_nmm: number;
    yaw_nmm: number;
    collision?: boolean;
    sites: FieldSiteResult[];
};
export type PairWrenchUnit = {
    fx: number;
    fy: number;
    fz: number;
    mx: number;
    my: number;
    mz: number;
};
export type ArrayPairMatrix = {
    fixedBr: [number, number][];
    movingBr: [number, number][];
    pairs: PairWrenchUnit[][];
};
/** Pairwise 1 T x 1 T force (N/T^2) and datum torque (N*mm/T^2) matrix for bilinear
 * mixed-strength bounding without repeated elliptic quadrature. */
export declare function arrayPairMatrix(q: Coupling, pose?: Pose): ArrayPairMatrix;
export declare function arrayField(q: Coupling, br?: number | "low" | "nominal" | "high"): (pose: Pose, opts?: {
    allowCollision?: boolean;
}) => FieldResult;
/** Minimize bilinear form sum_{i,j} C[i][j] * b[i] * a[j] over b[i] in [Li,Hi], a[j] in [lj,hj].
 * Returns a mathematically sound lower bound `lb` and an achievable extreme vertex `(val, b, a)`
 * in O(Nf*Nm) time without exponential blowup. For a requested bound or a straddled threshold with min(Nf,Nm)<=10,
 * resolves the exact global minimum by enumerating the smaller side with closed-form best response. */
export declare function minimizeBilinear(C: number[][], fixedBr: [number, number][], movingBr: [number, number][], threshold?: number | "bounds"): {
    lb: number;
    val: number;
    b: number[];
    a: number[];
    exact: boolean;
};
/** Independent site strengths at a particular pose. A nominal force or
 * simultaneous all-high/all-low values need not bound opposing pairs. */
export declare function axialPull(q: Coupling, pose?: Pose): {
    pull_n: [number, number];
    conservative: boolean;
};
export declare function coupling(q: Coupling): {
    limits: string[];
    path?: ({
        pose: Pose;
        collision: true;
    } | {
        axial_pull_n?: [number, number] | undefined;
        pull_basis?: string | undefined;
        x_n: number;
        y_n: number;
        pull_n: number;
        mx_nmm: number;
        my_nmm: number;
        yaw_nmm: number;
        collision?: boolean;
        pose: Pose;
    })[] | undefined;
    sampled_peaks?: {
        collision_count?: number | undefined;
        pull_n: number;
        lateral_n: number;
        abs_yaw_nmm: number;
        abs_tilt_nmm: number;
    } | undefined;
    registration: {
        at_equilibrium: boolean;
        planar_response: "constrained-by-geometry";
        rim_mm: number;
        scope: string;
        xy_yaw_stiffness_n_mm?: undefined;
    } | {
        at_equilibrium: boolean;
        planar_response: string;
        rim_mm: number;
        xy_yaw_stiffness_n_mm: number[][];
        scope: string;
    };
    half_turn_collision?: boolean | undefined;
    status: string;
    fixed_count: number;
    moving_count: number;
    assumption: string;
    nominal_br_t: number;
    br_t: [number, number];
    pull_n: [number, number];
    pull_basis: string;
    seat: FieldResult;
    seat_low: FieldResult;
    seat_high: FieldResult;
    half_turn_pull_n: number | undefined;
} | {
    status: string;
    outside_temperature_rating: boolean;
    limits: string[];
};
export declare function couplingField(q: Coupling): {
    limits: string[];
    path?: ({
        pose: Pose;
        collision: true;
    } | {
        axial_pull_n?: [number, number] | undefined;
        pull_basis?: string | undefined;
        x_n: number;
        y_n: number;
        pull_n: number;
        mx_nmm: number;
        my_nmm: number;
        yaw_nmm: number;
        collision?: boolean;
        pose: Pose;
    })[] | undefined;
    sampled_peaks?: {
        collision_count?: number | undefined;
        pull_n: number;
        lateral_n: number;
        abs_yaw_nmm: number;
        abs_tilt_nmm: number;
    } | undefined;
    registration: {
        at_equilibrium: boolean;
        planar_response: "constrained-by-geometry";
        rim_mm: number;
        scope: string;
        xy_yaw_stiffness_n_mm?: undefined;
    } | {
        at_equilibrium: boolean;
        planar_response: string;
        rim_mm: number;
        xy_yaw_stiffness_n_mm: number[][];
        scope: string;
    };
    half_turn_collision?: boolean | undefined;
    status: string;
    fixed_count: number;
    moving_count: number;
    assumption: string;
    nominal_br_t: number;
    br_t: [number, number];
    pull_n: [number, number];
    pull_basis: string;
    seat: FieldResult;
    seat_low: FieldResult;
    seat_high: FieldResult;
    half_turn_pull_n: number | undefined;
};
