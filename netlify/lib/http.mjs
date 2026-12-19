export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function fail(status, message, extra = {}) {
  return json({ ok: false, error: message, ...extra }, status);
}

export function requestUrl(req) {
  return new URL(req.url);
}

export function hostOf(req) {
  return req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
}

export function isSameOrigin(req) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === hostOf(req);
  } catch {
    return false;
  }
}

export function isHttps(req) {
  if (req.headers.get("x-forwarded-proto") === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function clientIp(req) {
  const forwarded = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0].trim() || "local";
}

export async function readJson(req) {
  const type = req.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/json")) return null;
  try {
    return await req.json();
  } catch {
    return null;
  }
}
