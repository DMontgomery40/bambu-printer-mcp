import { isIPv4 } from "node:net";
import type { Client } from "basic-ftp";
import { connectForPassiveTransfer } from "basic-ftp/dist/transfer.js";

/**
 * A transparent loopback relay reports the proxy as the control socket's peer.
 * Opt in for one trusted IPv4 destination. Still reject a PASV redirect, even
 * when the other host is local. Direct connections use acceptUnspecifiedPasvHost.
 */
export function pinProxiedFtps(client: Client, host: string): void {
  if (process.env.BAMBU_FTPS_PROXY_TARGET !== host || !isIPv4(host) || host.startsWith("127.") || host === "0.0.0.0") return;
  const peer = client.ftp.socket.remoteAddress;
  if (peer !== "127.0.0.1" && peer !== "::ffff:127.0.0.1") return;
  client.prepareTransfer = async ftp => {
    const response = await ftp.request("PASV");
    // Reject invalid octets before basic-ftp can wrap an out-of-range port.
    const tuple = /\(((?:\d{1,3},){5}\d{1,3})\)/.exec(response.message)?.[1].split(",").map(Number);
    const pasvHost = tuple?.slice(0, 4).join(".");
    if (!tuple || tuple.some(n => n > 255) || (pasvHost !== host && pasvHost !== "0.0.0.0") || tuple[4] < 4)
      throw new Error("Unexpected passive data endpoint for the configured printer.");
    await connectForPassiveTransfer(host, tuple[4] * 256 + tuple[5], ftp);
    return response;
  };
}
