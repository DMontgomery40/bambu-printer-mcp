import type { Client } from "basic-ftp";
/**
 * A transparent loopback relay reports the proxy as the control socket's peer.
 * Opt in for one trusted IPv4 destination. Still reject a PASV redirect, even
 * when the other host is local. Direct connections retain basic-ftp's policy.
 */
export declare function pinProxiedFtps(client: Client, host: string): void;
