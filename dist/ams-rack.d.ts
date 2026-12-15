export declare const AMS_3H = 32;
export declare function h3cTrayIndex(unitId: number, slotId: number): number | undefined;
export declare function isH3cTray(value: number): boolean;
export declare function h3cRackSlot(value: number): {
    ams_id: number;
    slot_id: number;
};
