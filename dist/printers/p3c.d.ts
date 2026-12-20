/**
 * Read-only decoding of the P3C's seven-nozzle status report.
 *
 * This is deliberately separate from the H3C tool-rack decoder. P3C reports
 * nozzle entries in device.nozzle.info, but its id values and feed encoding do
 * not use the H3C rack's onRack/nozzleId interpretation.
 */
export interface P3CNozzle {
    /** Array position in device.nozzle.info, which is the stable display order. */
    index: number;
    /** Firmware nozzle id, retained without interpreting its bit layout. */
    id?: number;
    /** Firmware address of the physical nozzle position. */
    addrId?: number;
    /** Whether the firmware's nozzle.exist bit marks this id present. */
    present?: boolean;
    diameter?: number;
    /** Packed low/high 16-bit current and target temperatures. */
    temperature?: {
        actual: number;
        target: number;
    };
    /** Raw firmware status value, retained for diagnostics only. */
    status?: number;
    /** AMS unit and slot from the packed snow field, when it names a real slot. */
    feedingSlot?: {
        amsId: number;
        slotId: number;
    };
    serial?: string;
    filamentId?: string;
    colour?: string;
}
export interface P3CNozzleStatus {
    source: string;
    nozzleCount: number;
    nozzles: P3CNozzle[];
    sourceId?: number;
    targetId?: number;
    amsUnitIds: string[];
}
/** Decode P3C nozzle telemetry without making any claim about print capability. */
export declare function decodeP3CNozzles(raw: unknown): P3CNozzleStatus | undefined;
