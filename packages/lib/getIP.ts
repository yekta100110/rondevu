import { isIP } from "node:net";
import process from "node:process";
import type { NextApiRequest } from "next";
import z from "zod";
import logger from "./logger";

export function parseIpFromHeaders(value: string | string[]) {
  const rawIp = Array.isArray(value) ? value[0] : value.split(",")[0];
  return rawIp?.trim() ?? "";
}

function readHeader(request: Request | NextApiRequest, name: string): string | string[] | null {
  return request instanceof Request ? request.headers.get(name) : (request.headers[name] ?? null);
}

function extractValidIp(value: string | string[] | null, fromRight = false): string | null {
  if (!value) return null;
  if (fromRight) {
    const list = Array.isArray(value) ? value.flatMap((v) => v.split(",")) : value.split(",");
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const candidate = list[i]?.trim() ?? "";
      if (candidate && isIP(candidate) !== 0) {
        return candidate;
      }
    }
    return null;
  }
  const candidate = parseIpFromHeaders(value);
  return candidate && isIP(candidate) !== 0 ? candidate : null;
}

/**
 * Tries to extract a validated client IP address from trusted proxy headers.
 *
 * - If `TRUSTED_IP_HEADER` is explicitly configured, that header is checked first.
 * - Behind Cloudflare (`cf-ray` present or outside production), `cf-connecting-ip` / `true-client-ip` take precedence.
 * - In production without Cloudflare (`cf-ray` absent or `TRUST_CLOUDFLARE_HEADERS=false`),
 *   `x-real-ip` and the rightmost proxy-appended `x-forwarded-for` entry are preferred to prevent client spoofing.
 * - Every extracted value is validated with `node:net` `isIP()` so arbitrary spoofed strings are rejected.
 **/
export default function getIP(request: Request | NextApiRequest) {
  const explicitHeader = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (explicitHeader) {
    const explicitIp = extractValidIp(
      readHeader(request, explicitHeader),
      explicitHeader === "x-forwarded-for"
    );
    if (explicitIp) return explicitIp;
  }

  const isProd = process.env.NODE_ENV === "production";
  const trustCloudflare =
    process.env.TRUST_CLOUDFLARE_HEADERS !== "false" && (!isProd || Boolean(readHeader(request, "cf-ray")));

  const headers: readonly { name: string; fromRight?: boolean }[] = trustCloudflare
    ? [
        { name: "cf-connecting-ip" },
        { name: "true-client-ip" },
        { name: "x-forwarded-for" },
        { name: "x-real-ip" },
      ]
    : [{ name: "x-real-ip" }, { name: "x-forwarded-for", fromRight: true }];

  for (const header of headers) {
    const validIp = extractValidIp(readHeader(request, header.name), header.fromRight);
    if (validIp) {
      return validIp;
    }
  }

  return "127.0.0.1";
}

const banlistSchema = z.array(z.string());

export function isIpInBanlist(request: Request | NextApiRequest) {
  const IP = getIP(request);
  const rawBanListJson = process.env.IP_BANLIST || "[]";
  const banList = banlistSchema.parse(JSON.parse(rawBanListJson));
  if (banList.includes(IP)) {
    logger.warn(`Found banned IP: ${IP} in IP_BANLIST`);
    return true;
  }
  return false;
}

export function isIpInBanListString(identifer: string) {
  const rawBanListJson = process.env.IP_BANLIST || "[]";
  const banList = banlistSchema.parse(JSON.parse(rawBanListJson));
  if (banList.includes(identifer)) {
    logger.warn(`Found banned IP: ${identifer} in IP_BANLIST`);
    return true;
  }
  return false;
}
