export interface ProjectFilamentSlot {
    /** 1-based 3MF filament slot index. */
    index: number;
    settingsId?: string;
    type?: string;
    filamentId?: string;
    diameterMm?: number;
    colour?: string;
}
export interface ProjectFilamentInfo {
    count: number;
    slots: ProjectFilamentSlot[];
    /** 1-based slot indices referenced by parts on the selected plate (undefined when all slots apply). */
    usedSlots?: Set<number>;
    colours?: string[];
    projectTowerPosition: {
        wipe_tower_x?: unknown;
        wipe_tower_y?: unknown;
    };
}
/** Whether active project slots declare genuinely distinct materials/hardnesses/fillers/gauges. */
export declare function isHeterogeneousProject(slots: ProjectFilamentSlot[], usedSlots?: Set<number>): boolean;
/** Reads saved per-plate prime tower coordinates even from process-only 3MFs that declare no filament arrays. */
export declare function readProjectTowerPosition(inputPath: string): Promise<{
    wipe_tower_x?: unknown;
    wipe_tower_y?: unknown;
} | undefined>;
/** Safely inspects a 3MF's declared filament slots. Returns `undefined` for geometry-only or process-only (0-slot) 3MFs. */
export declare function inspectProjectFilaments(inputPath: string, plate?: number): Promise<ProjectFilamentInfo | undefined>;
/** Resolves positional filament profiles without silently multiplying a default/single override across heterogeneous slots. */
export declare function resolveProjectFilamentPaths(opts: {
    info: ProjectFilamentInfo;
    filamentPaths: string[];
    explicitFilaments: boolean;
    printerPreset?: string;
    systemDirs?: string[];
    userDirs?: string[];
    profileDirs?: string[];
}): {
    filamentPaths: string[];
    expandedFromSingle: boolean;
};
/** Post-slice / post-cache guard: catches silent substitution or grade collapse (flex/rigid, distinct TPU hardnesses, filled/unfilled, 2.85mm) when no explicit per-slot override was given. */
export declare function assertSlicedMaterialsMatchProject(sourcePath: string, outputPath: string, plate: number | undefined, explicitPerSlotOverride: boolean): Promise<void>;
