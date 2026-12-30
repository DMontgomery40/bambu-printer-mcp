import type { ResolvedPrinterProfile } from "../design-guidance.js";
export declare const PASS_PROMPT: {
    name: string;
    title: string;
    description: string;
    arguments: {
        name: string;
        required: boolean;
        description: string;
    }[];
};
export declare const chapters: {
    cad_build: {
        title: string;
        when: string;
        text: () => string;
    };
    cad_purpose: {
        title: string;
        when: string;
        text: () => string;
    };
    cad_scan: {
        title: string;
        when: string;
        text: () => string;
    };
    cad_colour: {
        title: string;
        when: string;
        text: () => "Multi-colour 3MF projects: build() places parts for printing. In use() place the same parts in their working assembly. The optional use_stl in the result is that assembly for viewing. build() may return project_3mf() instead of a shape. A new project: p = project_3mf(); p.add_part(shape, name=\"Lid\", filament=2, color=\"#1A1A1A\", object=\"Box\", plate=1) for each part (parts that share object= are one object, printed as one piece; plates from 1; color, given for every part or none, declares each filament's colour in the 3MF), in solid mode with build123d shapes (the checks fuse each object's parts) or mode: \"mesh\" with trimesh parts. A new project can also pass plate_names=[\"Frame\", \"Grips\"] and materials=[\"PC\", \"TPU\"] to project_3mf(), one name per plate and one material per filament in index order. Editing a designer's 3MF: declare it as an input and p = project_3mf(\"kit\") in mode: \"mesh\"; p.objects lists its objects (name, id, plate; p.object(id or unique name)) and their parts (name, id, filament, painted, mesh: a trimesh in the object's frame); p.add_part(shape, name=..., filament=..., object=\"Body\") adds a part in that object's frame, p.replace_part(part, mesh) swaps a part's mesh (its painting goes with the old mesh) and p.set_part(part, name=..., filament=...) renames or recolours one; everything else in the file (print settings, painting, plates, other parts) is kept. cad_run writes <name>.3mf beside the STL and returns three_mf and three_mf_project (each plate's parts and filaments, read back from the file); slice it with slice_stl, never by rebuilding it from the STL. A design gets several colours only when the printer can feed them (fdm_multicolor: one colour by default on a printer without an AMS, and the summary says why). A design in several colours gets them from the same run as the model: build() returns project_3mf() with one add_part per colour body, so one cad_run builds the shape once and writes the STL and the 3MF together. Never re-run the whole script once per colour to export each colour's STL: that repeats the full build for every colour.";
    };
    cad_response: {
        title: string;
        when: string;
        text: () => string;
    };
};
export declare function passGuidance(raw: string | undefined, profile: ResolvedPrinterProfile, slicing: string): {
    version: number;
    mode: string;
    design: string;
} | {
    design: string;
    cad: string;
    slicing: string;
    topics: string[];
    suggestedProcess?: {
        goals: string[];
    } | undefined;
    extendedVerification?: boolean | undefined;
    revisionSource?: boolean | undefined;
    version: number;
    mode?: undefined;
};
