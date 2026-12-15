type Report = Record<string, any>;
export interface RackZone {
    id: number;
    slots: number[];
    trays: number[];
    supportsDrying: boolean;
    temperature?: number;
    humidityPercent?: number;
    dryingState: string;
    dryingPhase: string;
    remainingMinutes?: number;
    blockedReasons?: number[];
    targetTemperature?: number;
    durationHours?: number;
    filament?: string;
}
export declare function remoteDrying(raw: Report): boolean;
/** Never invent a dryable zone by filtering invalid slots out of a larger zone. */
export declare function rackZones(unit: Report): RackZone[] | undefined;
export interface RackDryingOptions {
    zoneId?: number;
    temperature?: number;
    durationHours?: number;
}
/** Studio DevDryer.cpp:260-304. Stop targets the unit, without any zone or positive heat setting. */
export declare function rackDryingCommand(sequenceId: string, start?: Required<RackDryingOptions> & {
    filament: string;
    cooling: number;
}): {
    print: {
        mode: number;
        filament: string;
        temp: number;
        duration: number;
        humidity: number;
        rotate_tray: boolean;
        cooling_temp: number;
        close_power_conflict: boolean;
        zone_id?: number | undefined;
        command: string;
        sequence_id: string;
        ams_id: number;
    };
};
export {};
