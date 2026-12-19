import { fail, isSameOrigin, json, readJson } from "../lib/http.mjs";
import { isAuthenticated } from "../lib/session.mjs";
import { publicConfig, readConfig, writeConfig } from "../lib/store.mjs";

export const config = { path: "/api/config" };

const TRACKING_RULES = {
  ga4: { label: "GA4", pattern: /^$|^G-[A-Z0-9]{4,24}$/ },
  gtm: { label: "Tag Manager", pattern: /^$|^GTM-[A-Z0-9]{4,16}$/ },
  pixel: { label: "Meta Pixel", pattern: /^$|^\d{10,20}$/ },
  gsc: { label: "Search Console", pattern: /^$|^[A-Za-z0-9_-]{8,200}$/ },
};

function sanitizeTracking(input) {
  const output = {};
  for (const [key, rule] of Object.entries(TRACKING_RULES)) {
    const value = typeof input[key] === "string" ? input[key].trim() : "";
    if (!rule.pattern.test(value)) {
      return { error: `Valor inválido para ${rule.label}.` };
    }
    output[key] = value;
  }
  return { tracking: output };
}

export default async function handler(req) {
  if (req.method === "GET") {
    const current = await readConfig();
    return json({ ok: true, ...publicConfig(current) }, 200, { "cache-control": "no-store" });
  }

  if (req.method === "PUT" || req.method === "POST") {
    if (!isSameOrigin(req)) return fail(403, "Origem não permitida.");
    if (!isAuthenticated(req)) return fail(401, "Sessão expirada. Entre novamente.");

    const body = await readJson(req);
    if (!body || typeof body.tracking !== "object" || body.tracking === null) {
      return fail(400, "Dados inválidos.");
    }
    const result = sanitizeTracking(body.tracking);
    if (result.error) return fail(400, result.error);

    const current = await readConfig();
    current.tracking = result.tracking;
    await writeConfig(current);
    return json({ ok: true, ...publicConfig(current) });
  }

  return fail(405, "Método não permitido.");
}
