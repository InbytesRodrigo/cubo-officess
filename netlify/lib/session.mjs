import crypto from "node:crypto";
import { isHttps } from "./http.mjs";

const COOKIE_NAME = "cubo_admin";
const SESSION_TTL_SECONDS = 60 * 60 * 12;

function sessionSecret() {
  return process.env.SESSION_SECRET || "";
}

export function sessionReady() {
  return sessionSecret().length >= 16;
}

function sign(payload) {
  return crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function createSession() {
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  const payload = `${expiresAt}.${crypto.randomBytes(12).toString("base64url")}`;
  return { token: `${payload}.${sign(payload)}`, maxAge: SESSION_TTL_SECONDS };
}

export function verifySession(token) {
  if (!token || !sessionReady()) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(parts[2]);
  if (expected.length !== received.length) return false;
  if (!crypto.timingSafeEqual(expected, received)) return false;
  const expiresAt = Number(parts[0]);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export function parseCookies(req) {
  const header = req.headers.get("cookie") || "";
  const jar = {};
  for (const chunk of header.split(";")) {
    const index = chunk.indexOf("=");
    if (index === -1) continue;
    const key = chunk.slice(0, index).trim();
    const value = chunk.slice(index + 1).trim();
    if (key) jar[key] = decodeURIComponent(value);
  }
  return jar;
}

export function sessionFromRequest(req) {
  return parseCookies(req)[COOKIE_NAME] || "";
}

export function isAuthenticated(req) {
  return verifySession(sessionFromRequest(req));
}

export function sessionCookie(token, maxAge, req) {
  const secure = isHttps(req) ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export function expiredCookie(req) {
  const secure = isHttps(req) ? "; Secure" : "";
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}

function safeEqualStrings(a, b) {
  const left = crypto.createHash("sha256").update(String(a)).digest();
  const right = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

export function checkEnvPassword(password) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected || typeof password !== "string" || !password) return false;
  return safeEqualStrings(password, expected);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt: salt.toString("hex"), hash: hash.toString("hex") };
}

export function verifyStoredPassword(password, record) {
  if (!record || !record.salt || !record.hash || typeof password !== "string") return false;
  try {
    const salt = Buffer.from(record.salt, "hex");
    const expected = Buffer.from(record.hash, "hex");
    const actual = crypto.scryptSync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
