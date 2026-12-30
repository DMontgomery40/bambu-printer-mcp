/**
 * Manufacturing guidance for agents that design printable models: David Montgomery's FDM design
 * prompt pack (3 November 2026), with later fit, flexure and printed-fastener guidance in the
 * same voice. Served as MCP prompts and resources; the other printer MCP (bambu-printer-mcp /
 * mcp-3D-printer-server) serves the same text. Clients choose when to attach each piece.
 */
export interface DesignPrompt {
    name: string;
    title: string;
    description: string;
    text: string;
}
export interface PrinterGuidanceContext {
    printerType?: string;
    bambuModel?: string;
    slicerType?: string;
}
export interface AvailablePrinterChoice {
    id?: string;
    name: string;
    model?: string;
    type?: string;
}
export type PrinterProfileFamily = "h3c" | "bambu_dual" | "bambu_enclosed_single" | "bambu_open_single" | "prusa" | "generic_non_bambu" | "unknown";
export interface ResolvedPrinterProfile {
    family: PrinterProfileFamily;
    label: string;
    printerType?: string;
    bambuModel?: string;
}
export declare function resolvePrinterProfile(ctx?: PrinterGuidanceContext): ResolvedPrinterProfile;
export declare function fdmCoreForPrinter(ctx?: PrinterGuidanceContext): string;
export declare const FDM_CORE: string;
export declare function fdmMulticolorForPrinter(ctx?: PrinterGuidanceContext): string;
export declare const FDM_MULTICOLOR: string;
export declare const FDM_ASSEMBLY = "Apply this guidance when a split, insert, or joint may materially improve the result.\n\nChoose the role of each interface before deciding the part count. Consider magnetically preloaded printed members for registered swaps, tool-free closures, controlled release and detents. Consider rigid members joined by a compliant captured web or multiple grades of one elastomer for different roles where tooling permits. For consequential interfaces use cad_materials architecture, then magnet or coupling and interface as applicable. Check both halves, polarity, peel, assembly and release travel. Separate location and shear from closing force.\nCompare assembly against the best practical one-piece approach, including reasonable supports. A split earns its place by improving important surfaces, layer strength, fit, color efficiency, support access, repairability, or bed fit enough to justify handling and joining the pieces. Choose based on function, service access, user effort and print quality. Respect an explicit one-piece or no-glue requirement.\n\nPut boundaries where they are structurally sensible and visually deliberate. Use shoulders, keys, overlapping faces, tabs, or pins to locate parts and resist sliding or rotation as appropriate. Include fit clearance, lead-ins, adhesive space where needed, and a feasible insertion path. Check the assembled geometry and the order of operations, not only the separated pieces. Avoid joints whose screws, clamps, or mating faces become inaccessible during assembly.\n\nFor suitable lightly loaded rigid details, a locating pocket plus a compatible adhesive can be the simplest reliable solution. For a loaded clamp, a joint under peel or repeated bending, or a serviceable assembly, consider fasteners or mechanically captured geometry. Do not assume a tiny glued butt joint can carry the same load as an intact printed section. Select adhesive from evidence for the actual materials and conditions; superglue is an option, not a universal material property.\n\nState the practical consequence directly: which parts print in which orientations and colors, how they locate, how they are retained, which supplies are needed, and the estimated hands-on work. Keep hands-on time separate from adhesive cure time. Check a small joint sample only when its uncertain fit or strength would change the design decision.\n\nPrinted threads need a profile made for printing, not a copy of a metal V-thread. A coarse, truncated thread whose flanks sit within the printer's proven overhang (one widely printed all-plastic kit uses about a 96-degree included angle, 42 degrees from vertical, at pitches of roughly 2-3 mm for M8-M12 sizes, cleared by roughly two tenths of a millimetre per side at the pitch line) prints upright without supports and keeps its teeth in solid wall loops. Keep the pitch exactly the same on screw and hole; make clearance by shifting the profile radially, never by scaling the screw, which changes the pitch and wedges after a few turns. Give a hand screw several full turns of engagement and a knob that limits how hard it can be torqued. A long, slender screw that must pull or bend is better printed flat or split so filament runs along its length than stood upright across its layers. Where preload must survive months, heat, or shock, or the size is below about M6-M8, use a metal screw or heat-set insert and say so. When the context supplies this printer's own thread fit observation, use it ahead of any generic allowance.";
export declare const FDM_AFTER_SLICE = "Review this slice against the user's brief and the selected manufacturing plan. Use the returned slice, geometry, profile, and calibration evidence; do not assume missing metrics are zero.\n\nCheck that the actual toolpaths preserve critical features, fit, connected material, intended colors, and load-bearing sections. Inspect consequential first layers, bridges, islands, supported undersides, and removal access, and read slice_stl's manufacturing_report (do not treat an empty slicer warning banner as proof that a broad external bridge or custom filament temperature/flow overlay is safe). Compare expected total print time, total material across all plates, and manual work with the best credible alternative. Keep purge, prime-tower, support, and model quantities distinct only when the data provides a non-overlapping breakdown.\n\nIf the plan is unexpectedly costly or fragile, identify the dominant cause and make the smallest change that preserves the brief. Re-slice after a relevant geometry, orientation, material, or process change. A cosmetic warning (floating regions, small islands) gets one targeted fix and one re-slice, then stops: report what remains, or slice with supports on; never loop rebuild and re-slice to chase it. Do not optimize a minor imperfection at the expense of function or appearance, and do not invent a redesign simply to produce criticism. Check every support, fit, and hold claim in the summary against a number from the slice or the engine's checks (support area and worst overhang, engagement and gap, estimated bite at the forced opening). A claim without its number comes out or is labelled a prediction.\n\nReturn a concise decision: keep, revise, or validate one specific uncertainty. Include the decisive evidence and the exact next action. A clean slice supports a printability prediction; it does not verify physical fit, strength, or bridge quality.";
export declare function fdmFlexuresForPrinter(ctx?: PrinterGuidanceContext): string;
export declare const FDM_FLEXURES: string;
export declare const FDM_CAPABILITY_GUIDANCE = "# Bridges and overhangs: useful capability without arbitrary bans\n\nLoad this reference only when the feature matters to the manufacturing decision. These are proposed planning bands, not manufacturer guarantees, support-generation settings, or automatic acceptance/rejection rules.\n\n## Scope and terminology\n\nThe provisional baseline is an ordinary modern Bambu P-series-class FDM setup, a 0.4 mm nozzle, a suitable PLA profile, normal planar toolpaths, and effective part cooling. Actual printer/material/profile evidence takes priority. Do not transfer the same expectations unchanged to PETG, flexible materials, a different layer height, or a different cooling arrangement.\n\nAngles in the proposed review bands are measured **from vertical**: a vertical wall is 0 degrees; a horizontal underside is 90 degrees. Source values retain their stated or unresolved convention as noted. Slicer controls and test models can use a different convention. Establish their convention before comparing or entering a value. For a simple planar slope, the angle from the build plate is 90 degrees minus the angle from vertical.\n\nAn overhang grows sideways from material below. A conventional bridge has extruded paths anchored at both ends. A disconnected island begins with no suitable underlying material or anchorage. They require different decisions.\n\n## What the retrieved evidence establishes\n\n- Prusa's current modeling documentation gives a general 45\u201360 degree range depending on nozzle/settings, and describes up to 75 degrees for its specifically named Nextruder/360-degree-cooling machines. That is evidence against a universal 45-degree limit. It does not certify 75 degrees on every Bambu printer. [C1]\n- A Fab Academy 2026 hands-on comparison of Bambu P2S and H2S used matte-white PLA and reported 50 mm unsupported bridge strands without a visible problem. It also reported some drooping above 60 degrees on the overhang test. This is a useful documented result on particular geometry, not a population benchmark or proof of flat mating-surface accuracy. [C2]\n- An MIT HTMAA 2025 P1S characterization reported no noticeable defects on its longest tested bridge, 20 mm, and explicitly left the actual maximum unmeasured. A largest passing sample is not the machine's limit. [C3]\n- Bambu's PETG Basic V3.0 data sheet lists approximately 30 mm maximum bridging length and approximately 70 degrees maximum overhang; its PLA Tough+ V3.0 sheet lists 30 mm and 55 degrees. These are material-specific reference values. The retrieved sheets do not define the overhang angle convention or a bridge sag/finish acceptance criterion, so keep the angle values as reported rather than silently normalizing them. Do not assume the mechanical-specimen print conditions also describe these feature tests. [C4, C5]\n\nThe material sheets provide useful 30 mm reference points; the firsthand longer prints show why a published or configured maximum should not become a universal geometric prohibition. Filament formulation matters. Avoid a rule that all PLA must outperform all PETG.\n\n## Proposed review bands\n\nThese bands decide how much attention to give a feature. They never force a flat design, a split, supports, or a calibration print by themselves.\n\n| Feature on the provisional PLA setup | Working stance |\n| --- | --- |\n| Progressively supported overhang around 45\u201360 degrees | Keep an unsupported version as an ordinary candidate. Inspect local curvature, overlap, cooling, and required finish. |\n| Overhang around 60\u201370 degrees | Retain the shape as a candidate; examine local layer height, geometry, cooling, and relevant prior results more closely. Modest support is also an ordinary option. |\n| Overhang around 70 degrees or more | Require a stronger process/geometry justification to rely on a clean unsupported result. Consider a representative sample when its result would decide between substantially different plans. |\n| Conventional bridge up to about 20 mm | Treat as a plausible ordinary candidate when anchors, toolpaths, and underside requirements are suitable. |\n| Bridge roughly 20\u201350 mm | Keep bridging as a real design option. Pay more attention to actual unsupported path length, anchorage, width, cooling, and sag acceptance. |\n| Bridge beyond about 50 mm | Keep it in the design space; seek relevant prior evidence or a small representative test before depending on its quality for an expensive or precise part. |\n\nThe 60\u201370-degree and 20\u201350-mm bands are deliberate engineering priors for this app. They are not claims that a manufacturer has validated the whole interval. A 12 mm bridge can be unacceptable for a tight sliding surface; a much longer one may be adequate above a noncritical cavity. Avoid turning these bands into a hidden `max_bridge` or `max_overhang` rejection threshold.\n\n## A useful geometric check\n\nFor an idealized straight overhang at angle alpha from vertical, layer height h produces a lateral step:\n\n`step = h * tan(alpha)`\n\nUsing a nominal extrusion width w, a simple projected overlap estimate is:\n\n`overlap_fraction = max(0, 1 - step / w)`\n\nFor a 60-degree overhang and a 0.45 mm line width:\n\n| Layer height | Lateral step | Nominal overlap |\n| --- | --- | --- |\n| 0.20 mm | 0.346 mm | About 23% |\n| 0.12 mm | 0.208 mm | About 54% |\n\nThese values follow from geometry, not a printer test. The model omits bead shape, curved toolpaths, cooling, adhesion, and other effects. It explains why layer height can change the outlook; it cannot prove a print will succeed. Use the actual extrusion widths when known.\n\nOrdinary overhang-layer reasoning does not prescribe the best bridge extrusion. OrcaSlicer's documented thick-bridge mode uses a line height equal to nozzle diameter and trades a rougher surface for stronger, more reliable bridges and potentially longer spans. Inspect the actual selected mode instead of assuming bridge height equals ordinary layer height. [C6]\n\nReducing layer height throughout a multicolor part can also increase the number of color-change layers. Prefer a local intervention when appropriate and re-slice the whole manufacturing plan to see the tradeoff.\n\n## Local interventions to consider\n\nKeep the intervention proportionate to the specific problem. Useful candidates include changing build orientation, adjusting only a hidden underside, replacing the top of a horizontal hole with a suitable printable roof while preserving its necessary clearance, using local adaptive layers, improving a bridge's anchors or extrusion direction, adding a small removable sacrificial feature, placing accessible support, or splitting at a sensible joint.\n\nPreserve roundness where a mating shaft genuinely needs it. Preserve curves where they matter visually. An unremovable support inside a duct is not a valid plan. Do not trade away layer bonding to improve cooling without considering the part's mechanical job.\n\nTreat the slicer's support-generation thresholds as policy settings, not measured capability. For example, OrcaSlicer's `max_bridge_length` decides which anchored spans tree supports leave unsupported. Its configured value does not establish what the machine can physically bridge. [C7]\n\n## What to learn from physical prints\n\nRecord the feature and its conditions, not merely a global pass/fail label. Useful evidence includes:\n\n- Largest tested span or angle, plus known failures and untested regions.\n- Actual printer, filament identity, nozzle, layer/line profile, cooling, and build orientation.\n- Bridge direction, width, anchors, and nearby geometry.\n- Whether the criterion was survival, cosmetic quality, measured sag, fit, or load performance.\n\nA small combined coupon at onboarding can complement the printed measuring tool, but it should be optional. Later, print a targeted sample when an important unknown would otherwise put a much larger print at risk. Routine geometry should not repeatedly trigger calibration work.\n\n## Primary sources\n\n[C1] Prusa, Modeling with 3D printing in mind:\n\nhttps://help.prusa3d.com/article/modeling-with-3d-printing-in-mind_164135\n\n[C2] FabLab Nagoya, Fab Academy 2026 Week 05, firsthand P2S/H2S characterization:\n\nhttps://fabacademy.org/2026/labs/nagoya/assignments/week05/\n\n[C3] Ryan Hoffman, MIT HTMAA 2025, firsthand P1S characterization:\n\nhttps://fab.cba.mit.edu/classes/863.25/people/RyanHoffman/week3.html\n\n[C4] Bambu PETG Basic Technical Data Sheet V3.0:\n\nhttps://store.bblcdn.com/s1/default/cb94589bf7994fdcbfa833badefae9cd/Bambu_PETG_Basic_Technical_Data_Sheet.pdf\n\n[C5] Bambu PLA Tough+ Technical Data Sheet V3.0:\n\nhttps://store.bblcdn.com/s7/default/80a85371db2e40bda97069d283fed76c/BambuPLA_Tough_TechnicalData_Sheet_%282%29.pdf\n\n[C6] OrcaSlicer bridge settings:\n\nhttps://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_bridging\n\n[C7] OrcaSlicer advanced support settings:\n\nhttps://github.com/OrcaSlicer/OrcaSlicer/wiki/support_settings_advanced\n\nAll sources inspected 3 November 2026.";
export declare const FDM_CAPABILITY_URI = "guidance://fdm/capability-guidance";
export declare const FDM_CAPABILITY_RESOURCE: {
    uri: string;
    name: string;
    mimeType: string;
    description: string;
};
/** How to choose each fit by what the interface has to do on a filament printer (Nov 10: 0.5 mm a side was right for a
 * drop-in bottle holder and would ruin a mic clamp). Sources are cited inline; the bands and the slot span are app priors. Served as the fdm_fit prompt and the fit-by-function resource so prompt-only workers read the same text. */
export declare const FDM_FIT_GUIDANCE = "# Choosing a fit by function on a filament printer\n\nRead this whenever a printed part meets a real object or another part. It covers how to choose each fit and why it prints the way it does. The ranges here are starting points tied to a function, a feature size and a 0.4 mm nozzle. The person's result (\"did it fit?\") corrects them. There is no single fit number.\n\n## Three things, kept apart per interface\n\n1. **The object's true size**, how it was measured (calipers, a published dimension, a scan, a photo estimate), and how sure that size is.\n2. **The print correction** for this printer, material and orientation. Pockets and holes print undersize, and walls stepped by layers differ from walls drawn in one layer.\n3. **The design fit**, which comes only from what the interface has to do.\n\nIf the three fold into one number, a result like \"0.5 mm per side and it was loose\" teaches nothing reusable. Say which of the three the result corrects.\n\n## Say what each interface has to do\n\nName the function in plain words, and infer it first from the object and how the part mounts. A wall holder that opens upward is a drop-in. A mount on a pole must not turn. A person will not say \"grips\". When the function is unclear and the answer changes the design, ask about behaviour: should it stay in when turned upside down, lift out with one hand, ever turn?\n\n| Function | Band it tolerates (app prior) | What usually works |\n| --- | --- | --- |\n| Rests in, or drops in and lifts out | Forgiving: a few tenths of a millimetre either way | Plain clearance, a lead-in at the mouth |\n| Slides | Moderate | Clearance plus enough engagement length that it does not rock |\n| Locates without rattle | Tight | Small clearance with a chamfer or taper, or a flexure that takes up the slack |\n| Grips so it does not slip or turn | Very tight: a few hundredths | Crush ribs, a split with a pinch screw, or a flexure. Never a bare number |\n| Clamps closed with a screw | The clamp's travel | A split with a screw, sized so the screw's range covers the size's uncertainty |\n| Snaps over | The snap's deflection | A snap whose arm flexes within its layers |\n| Presses in to stay | Very tight, and it creeps | Crush ribs or a screw. A pure press is for light or short-lived loads |\n\nThe bands are deliberate priors for this app, not values from a cited source. When the size's uncertainty is wider than the function's band (for example, a scan or photo estimate for a grip), do not answer with a better number. Choose a mechanism that absorbs the difference, or ask for the one caliper measurement that settles it.\n\n## Why filament prints fit the way they do\n\n- **Holes print undersize.** Protolabs Network: \"FDM often prints undersized vertical-axis holes.\" Each new layer is pressed onto the ones below. \"The amount of undersize depends on the printer, slicing software, hole size and material.\" [F1] HydraRaptor gives two more causes. A hole drawn as a polygon has sides inside the circle, \"shrinking it by cos(\u03C0 / n)\". And filament dragged round a corner \"likes to take a short-cut\", which its author judged the dominant effect on their own machines. [F6] Small holes suffer most, relative to their size. The slicer can correct holes and outer contours separately (OrcaSlicer's X-Y hole and contour compensation) and can rebuild round holes as polyholes. [F5] Check what the active profile applies before adding your own allowance, so it is not applied twice.\n- **First layers flare.** The first layer spreads into an \"elephant's foot\" that \"can impact the ability to assemble FDM parts\". Protolabs Network suggests a 45\u00B0 chamfer or radius on edges that touch the build plate. [F1] OrcaSlicer's elephant-foot compensation shrinks the first layers, and only when the object sits directly on the plate. [F5] A pocket's mouth or a rim that prints on the plate needs either the chamfer or that setting.\n- **A hole lying on its side differs from one standing upright.** A vertical-axis hole is drawn as a circle in every layer and carries only the undersize above. A horizontal-axis hole cuts across the layers. Its top is an overhang that ends in a bridge: Protolabs Network notes that bridges \"most often occur in horizontal-axis holes\". [F1] So it sags, comes out short from top to bottom, and is stepped on its sides. For a round fit on its side, give the hole a teardrop or flat roof and keep the bearing faces at the sides, or turn the part. Any overhang guidance applies to that roof.\n- **Engagement length matters.** A longer engagement keeps a slide from rocking and spreads a grip. A short one concentrates the load on a few layers and lets a part tilt within its clearance. This is design reasoning, not a sourced value.\n- **Plastic creeps under a constant load.** Dogan (2022) found that printed polymers, PLA among them, \"undergo significant changes in their dimensions under continuous loading conditions\", and that material type, temperature and load level all mattered. [F9] A pure press fit or a constant clamp therefore loosens over weeks, and faster when warm. Where a part must hold for months, prefer a screw you can re-tighten or a snap that carries load only during assembly.\n- **How the object yields matters too.** A squeezable bottle, a rigid pole and a rubber-sleeved cable want different fits. A soft object can take some interference. A rigid one makes the print take all of it. The same object is not one size for its whole life: a bottle full and nearly empty, a case new and worn, a strap stretched and relaxed present different sizes and stiffnesses. A fit that relies on the object giving way must work in its stiffest, largest state, and a fit that must retain must still retain in its smallest, softest state. This is design reasoning, not a sourced value.\n\n## Mechanisms that absorb uncertainty\n\n- **Crush ribs.** Small ribs inside a bore deform as the part is pressed in, so the part touches only the ribs. Hackaday calls them \"far easier (and more forgiving)\" than a full-bore press, and notes that \"a 0.1 mm difference can have a noticeable effect\" on a plain fit. [F7] In molding practice, three or more ribs along the hole deform at their narrow tips \"without creating a lot of stress on the part\". [F8] A crushed rib does not recover, so use ribs for parts assembled once, with light loads.\n- **A split with a pinch screw.** A slot through one side of the bore with a screw across it. The screw's travel covers a range of sizes, and a screw can be re-tightened after creep. Use it for a pole, a tube or a handle whose size is a scan or photo estimate, and say the range it holds.\n- **A flexure.** A thin arm or a sprung finger presses on the object. Use it to locate without rattle or to hold a soft object, where an exact size is unknown.\n- **A snap.** Protolabs Network gives these rules for 3D-printed snaps:\n  - Taper the beam toward the tip, because a constant-thickness beam strains most at the root.\n  - Make the root fillet at least 0.5 times the base thickness, and the beam at least 5 mm wide.\n  - Avoid cantilevers built vertically in the Z direction.\n  - Deflect the snap only during assembly, not in service.\n  - Leave 0.5 mm of tolerance for FDM snap-fit connectors. The page does not say whether that is per side. [F2]\n\n  In short, a snap arm flexes within its layers, never across them.\n\n## Starting clearances for a plain fit\n\nThe sources disagree, and none gives the nozzle, material or whether a value is per side:\n- Prusa says an Original Prusa \"will be accurate to at least 0.2 mm\". Its first value for movable parts is \"at least 0.3 mm\", and it says there is no universal value. [F3]\n- The University of Florida makerspace's rule of thumb for parts printed separately on Prusa MK4 and XL printers is:\n  - 0.30\u20130.40 mm for loose parts such as covers;\n  - 0.20\u20130.25 mm for standard sliding fits (tabs, rails, enclosures);\n  - 0.15\u20130.20 mm for snug or alignment fits, \"very dependent on surface qualities\". [F4]\n\nRead these as gaps between facing surfaces on a 0.4 mm nozzle, and treat that reading as an assumption. Use them only where a plain clearance is the right mechanism: loose or sliding fits, and locating fits with a chamfer. A larger feature, a hole on its side or an uncorrected first layer needs more. For a grip or a press, these numbers are not the answer. Use a mechanism above.\n\n## This printer's own readings come first\n\nWhen the context supplies fit observations from this printer, filament and orientation, they override the starting points above for the same kind of feature. Keep their scope: an observation about one pin and hole printed together measures the pair, not the hole alone. For scale only (one 0.4 mm-nozzle PLA setup, not a rule for other printers): crush ribs at 0.15 mm per side pressed in and stayed for good while 0.30 mm per side would not go in by hand on a 20 mm pin; an 8 mm printed pin turned firmly in a hole drawn at 8.10 mm; and across the layers a 0.4 mm total gap was firm while 0.6 mm was free. Another printer starts from the cited values and its own first result.\n\n## Getting in and staying\n\n- Size a pocket to the widest section the object passes through on the way in, not to its bounding box or the scan's average.\n- Derive a pocket's outline by offsetting the object's own outline outward by the clearance, so each pocket corner radius is the object's plus the clearance. A pocket corner rounder than that cuts into the object's corner even when the width and length clear; a sharper one is safe, or relieve the corner. Check the clearance at the corners, not only across the flats.\n- Put a lead-in chamfer at the mouth. Prusa notes that a chamfer on edges that slot together saves effort when assembling. [F3]\n- Over a span of more than about 150 mm, make wall-screw holes slots so the part can be placed despite measuring error. This is an app prior, not a sourced value.\n\n## Report each interface\n\nIn the result, give each interface its function, the size used and its source and uncertainty, the print correction assumed, and the fit chosen (a clearance or interference per side, or the mechanism and the range of sizes it holds), with why. When the person reports how it fitted, change the value their result corrects, and say which one.\n\n## Sources\n\n[F1] Protolabs Network (Hubs), How to design parts for FDM 3D printing:\n\nhttps://www.hubs.com/knowledge-base/how-design-parts-fdm-3d-printing/\n\n[F2] Protolabs Network (Hubs), How do you design snap-fit joints for 3D printing?:\n\nhttps://www.hubs.com/knowledge-base/how-design-snap-fit-joints-3d-printing/\n\n[F3] Prusa Knowledge Base, Modeling with 3D printing in mind:\n\nhttps://help.prusa3d.com/article/modeling-with-3d-printing-in-mind_164135\n\n[F4] Marston Makerspace, University of Florida, Designing for 3D Printing Tolerances on the MK4 and XL:\n\nhttps://makerspace.uflib.ufl.edu/services/3dprocess/recommended-software-for-3d-printing/designing-for-3d-printing-tolerances-on-the-mk4-and-xl/\n\n[F5] OrcaSlicer wiki, Precision (X-Y hole and contour compensation, elephant foot compensation, polyholes):\n\nhttps://www.orcaslicer.com/wiki/print_settings/quality/quality_settings_precision\n\n[F6] nophead, HydraRaptor: Polyholes (5 February 2011):\n\nhttps://hydraraptor.blogspot.com/2011/02/polyholes.html\n\n[F7] Donald Papp, Hackaday, Adding Crush Ribs To 3D Printed Parts For A Better Press Fit (15 October 2020):\n\nhttps://hackaday.com/2020/10/15/adding-crush-ribs-to-3d-printed-parts-for-a-better-press-fit/\n\n[F8] Protolabs, Crush Rib Design Guidelines for Injection Molding:\n\nhttps://www.protolabs.com/resources/design-tips/adding-crush-ribs-to-molded-parts/\n\n[F9] O. Dogan, Short-term Creep Behaviour of Different Polymers Used in Additive Manufacturing under Different Thermal and Loading Conditions, Strojni\u0161ki vestnik \u2013 Journal of Mechanical Engineering 68 (7\u20138), 2022, 451\u2013460, doi:10.5545/sv-jme.2022.191 (abstract):\n\nhttps://ojs30.sv-jme.eu/index.php/sv-jme/article/view/191\n\nAll sources inspected 10 November 2026.";
export declare const FDM_FIT_URI = "guidance://fdm/fit-by-function";
export declare const FDM_FIT_RESOURCE: {
    uri: string;
    name: string;
    mimeType: string;
    description: string;
};
export declare const DESIGN_PROMPTS: DesignPrompt[];
export declare function designPromptText(name: string, ctx?: PrinterGuidanceContext): string | undefined;
export declare const DESIGN_GUIDANCE_TOOL: {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            name: {
                type: string;
                enum: string[];
                description: string;
            };
            bambu_model: {
                type: string;
                description: string;
            };
            available_printers: {
                type: "array";
                description: string;
                items: {
                    type: "object";
                    properties: {
                        id: {
                            type: "string";
                            description: string;
                        };
                        name: {
                            type: "string";
                            description: string;
                        };
                        model: {
                            type: "string";
                            description: string;
                        };
                        type: {
                            type: "string";
                            description: string;
                        };
                    };
                    required: string[];
                    additionalProperties: boolean;
                };
            };
        };
        required: string[];
        additionalProperties: boolean;
    };
};
export interface DesignGuidanceResult {
    name: string;
    title: string;
    text: string;
    printer_profile: ResolvedPrinterProfile;
}
export declare function parseAvailablePrintersArg(raw: unknown): AvailablePrinterChoice[] | undefined;
export declare function parseConfiguredPrintersEnv(...rawValues: (string | undefined)[]): AvailablePrinterChoice[];
export declare function printerChoiceToContext(choice: AvailablePrinterChoice, defaultSlicerType?: string): PrinterGuidanceContext;
export declare function buildMultiPrinterElicitation(printers: AvailablePrinterChoice[]): {
    message: string;
    options: Array<{
        const: string;
        title: string;
        printer: AvailablePrinterChoice;
    }>;
    cacheKey: string;
};
export declare const BAMBU_ZERO_PRINTER_OPTIONS: ReadonlyArray<{
    const: string;
    title: string;
}>;
export declare const GENERIC_ZERO_PRINTER_OPTIONS: ReadonlyArray<{
    const: string;
    title: string;
}>;
export declare function buildZeroPrinterElicitation(mode: "bambu" | "generic"): {
    message: string;
    options: Array<{
        const: string;
        title: string;
    }>;
};
export declare function resolveZeroPrinterChoice(selection: string, defaultSlicerType?: string): PrinterGuidanceContext;
export declare function validateDesignGuidanceArgs(args: Record<string, unknown>): {
    name: string;
    bambuModel?: string;
    printerType?: string;
    availablePrinters?: AvailablePrinterChoice[];
};
export declare function designGuidance(args: Record<string, unknown>, ctx?: PrinterGuidanceContext): DesignGuidanceResult;
/**
 * How this server's configured slicer orients, makes supports and checks a slice: the slicer-specific half of a
 * design pass's print plan (the fdm_slicing prompt). `capabilities` is what slice_stl applies on that backend, as
 * counterpart_printer_info reports it.
 */
export declare function slicingGuidance(slicerType: string, capabilities: {
    supports: boolean;
    orient: boolean;
}, ctx?: PrinterGuidanceContext): string;
export declare const FDM_SLICING_PROMPT: {
    name: string;
    title: string;
    description: string;
};
/** Names for a design pass, even when the printer is offline. Attach the core
 * prompts once. Workers can fetch the longer, task-specific topics as needed. */
export declare function designPrompts(cad: boolean): {
    onDemandTool: string;
    onDemand: {
        name: string;
        when: string;
    }[];
    cad?: string | undefined;
    pass?: string | undefined;
    design: string;
    slicing: string;
};
export declare const DESIGN_PROMPTS_SCHEMA: {
    readonly type: "object";
    readonly properties: {
        readonly design: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly slicing: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly cad: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly pass: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly onDemandTool: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly onDemand: {
            readonly type: "array";
            readonly items: {
                readonly type: "object";
                readonly properties: {
                    readonly name: {
                        readonly type: "string";
                        readonly minLength: 1;
                    };
                    readonly when: {
                        readonly type: "string";
                        readonly minLength: 1;
                    };
                };
                readonly required: readonly ["name", "when"];
            };
        };
    };
    readonly required: readonly ["design", "slicing", "onDemandTool", "onDemand"];
};
export declare const SERVER_INSTRUCTIONS: string;
