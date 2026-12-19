import { clientIp, fail, isSameOrigin, json, readJson } from "../lib/http.mjs";
import {
  checkEnvPassword,
  createSession,
  expiredCookie,
  hashPassword,
  isAuthenticated,
  sessionCookie,
  sessionReady,
  verifyStoredPassword,
} from "../lib/session.mjs";
import { readAdminRecord, writeAdminRecord } from "../lib/store.mjs";

export const config = { path: "/api/auth" };

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const attempts = new Map();

function isThrottled(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 0, resetAt: now + WINDOW_MS });
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function registerFailure(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function clearFailures(ip) {
  attempts.delete(ip);
}

async function passwordMatches(password) {
  const record = await readAdminRecord();
  if (record && record.hash) return verifyStoredPassword(password, record);
  return checkEnvPassword(password);
}

export default async function handler(req) {
  if (!sessionReady()) {
    return fail(503, "Painel não configurado. Defina SESSION_SECRET e ADMIN_PASSWORD no Netlify.");
  }

  if (req.method === "GET") {
    const record = await readAdminRecord();
    return json({
      ok: true,
      authenticated: isAuthenticated(req),
      defaultPassword: !(record && record.hash),
    });
  }

  if (req.method !== "POST") {
    return fail(405, "Método não permitido.");
  }
  if (!isSameOrigin(req)) {
    return fail(403, "Origem não permitida.");
  }

  const body = await readJson(req);
  if (!body || typeof body.action !== "string") {
    return fail(400, "Requisição inválida.");
  }

  if (body.action === "logout") {
    return json({ ok: true }, 200, { "set-cookie": expiredCookie(req) });
  }

  if (body.action === "login") {
    const ip = clientIp(req);
    if (isThrottled(ip)) {
      return fail(429, "Muitas tentativas. Aguarde alguns minutos.");
    }
    const password = typeof body.password === "string" ? body.password : "";
    const valid = password.length > 0 && password.length <= 200 && (await passwordMatches(password));
    if (!valid) {
      registerFailure(ip);
      await new Promise((resolve) => setTimeout(resolve, 350));
      return fail(401, "Senha incorreta.");
    }
    clearFailures(ip);
    const session = createSession();
    return json(
      { ok: true },
      200,
      { "set-cookie": sessionCookie(session.token, session.maxAge, req) }
    );
  }

  if (body.action === "change-password") {
    if (!isAuthenticated(req)) return fail(401, "Sessão expirada. Entre novamente.");
    const current = typeof body.current === "string" ? body.current : "";
    const next = typeof body.next === "string" ? body.next : "";
    if (!(await passwordMatches(current))) {
      return fail(400, "A senha atual está incorreta.");
    }
    if (next.length < 8 || next.length > 120) {
      return fail(400, "A nova senha precisa ter entre 8 e 120 caracteres.");
    }
    await writeAdminRecord({ ...hashPassword(next), updatedAt: new Date().toISOString() });
    const session = createSession();
    return json(
      { ok: true },
      200,
      { "set-cookie": sessionCookie(session.token, session.maxAge, req) }
    );
  }

  return fail(400, "Ação desconhecida.");
}
