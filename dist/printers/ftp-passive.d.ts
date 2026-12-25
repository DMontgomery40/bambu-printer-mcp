import type { Client } from "basic-ftp";
/** Try EPSV first, then PASV, and keep whichever works for the rest of the session. */
export declare function acceptUnspecifiedPasvHost(client: Client): Client;
