import { mediaStore } from "../lib/store.mjs";
import { isSafeMediaKey } from "../lib/slots.mjs";

export const config = { path: "/media/*" };

const IMMUTABLE = "public, max-age=31536000, immutable";

function textResponse(status, message) {
  return new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function parseRange(header, total) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return { invalid: true };
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return { invalid: true };

  let start;
  let end;
  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(total - suffix, 0);
    end = total - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? total - 1 : Number(rawEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return { invalid: true };
    if (end >= total) end = total - 1;
  }
  if (start < 0 || start > end || start >= total) return { invalid: true };
  return { start, end };
}

export default async function handler(req) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }

  let key;
  try {
    const pathname = new URL(req.url).pathname;
    key = decodeURIComponent(pathname.slice("/media/".length));
  } catch {
    return textResponse(400, "Requisição inválida.");
  }

  if (!isSafeMediaKey(key)) return textResponse(404, "Arquivo não encontrado.");

  try {
    const entry = await mediaStore().getWithMetadata(key, { type: "arrayBuffer" });
    if (!entry || !entry.data) return textResponse(404, "Arquivo não encontrado.");

    const metadata = entry.metadata || {};
    const buffer = Buffer.from(entry.data);
    const total = buffer.length;
    const contentType = metadata.contentType || "application/octet-stream";
    const etag = `"${entry.etag || total}"`;

    const baseHeaders = {
      "content-type": contentType,
      "cache-control": IMMUTABLE,
      "netlify-cdn-cache-control": "no-store",
      etag,
      "accept-ranges": "bytes",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-origin",
    };

    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: { etag, "cache-control": IMMUTABLE, "netlify-cdn-cache-control": "no-store" },
      });
    }

    const range = parseRange(req.headers.get("range"), total);

    if (range && range.invalid) {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, "content-range": `bytes */${total}` },
      });
    }

    const start = range ? range.start : 0;
    const end = range ? range.end : total - 1;
    const body = req.method === "HEAD" ? null : buffer.subarray(start, end + 1);
    const headers = {
      ...baseHeaders,
      "content-length": String(end - start + 1),
    };

    if (range) {
      headers["content-range"] = `bytes ${start}-${end}/${total}`;
      return new Response(body, { status: 206, headers });
    }

    return new Response(body, { status: 200, headers });
  } catch (err) {
    console.error("media error", err);
    return textResponse(500, "Erro ao carregar o arquivo.");
  }
}
