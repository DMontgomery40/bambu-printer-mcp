export declare const HMS_MESSAGES_SOURCE: {
    readonly studioTag: "v02.09.02.65";
    readonly studioCommit: "7aff212e8ab491fb29065973e65de5e5fe0918b8";
    readonly hmsEndpoint: "https://e.bambulab.com/query.php";
    /** Per table: Bambu's device_hms and device_error versions, and the SHA-256 of the English JSON snapshot used. */
    readonly tables: {
        readonly "093": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "47ff351b0a0e28d927e1ad96e07818d0df158e20615fb4a8cfb2f93a720d60f4";
        };
        readonly "094": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "8a6e46c8c726d5f7e7a1039d71f5f5a0b2e26470cb955ee66be79640e99eb8ec";
        };
        readonly "20P": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "c647bdb41cf6b7b0117f17717285df8ace24bcd5990954ba41f5c0baa110b826";
        };
        readonly "22E": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "7b20f791ea77cefef7ed020af214e373bf41c1e42ed82cdc0c8c42a28e670686";
        };
        readonly "239": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "095bbbc75f075434a7189f96e654bef26e5ef6ce29e73eb1bd16d8116ff0e8cb";
        };
        readonly "31B": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "e574544132cb568534c4867a8adaab4758205309489256bb6ee8650759d0f36e";
        };
        readonly "32X": {
            readonly hmsVersion: 202612261603;
            readonly errorVersion: 202612261603;
            readonly sha256: "5e5d4a104d106d9112ff874baa1d4314ad4840a10e2a24dcf16ee73bc3c536ae";
        };
    };
};
export type HmsText = string | Readonly<Record<string, string>>;
/** device_hms: 16 hex digits, attr then code, as in Bambu's long error code. */
export declare const HMS_MESSAGES: Readonly<Record<string, HmsText>>;
/** device_error: the printer's print_error as 8 hex digits. */
export declare const PRINT_ERROR_MESSAGES: Readonly<Record<string, HmsText>>;
