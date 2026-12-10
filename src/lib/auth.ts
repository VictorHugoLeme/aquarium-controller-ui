import crypto from "crypto";
import { NextRequest } from "next/server";

export const AUTH_COOKIE_NAME = "aquarium_session";

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    (process.env.APP_PASSWORD ? `fallback-${process.env.APP_PASSWORD}` : "dev-secret-change-me")
  );
}

export function isAuthEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD && process.env.APP_PASSWORD.length > 0);
}

export function verifyPasswordInput(inputPassword: string): boolean {
  const expected = process.env.APP_PASSWORD;
  if (!expected || !inputPassword) return false;

  const a = Buffer.from(inputPassword, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: "owner", exp: Date.now() + 1000 * 60 * 60 * 24 * 14 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function verifyRequestAuth(req: NextRequest): boolean {
  if (!isAuthEnabled()) return true;
  const cookieVal = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(cookieVal);
}