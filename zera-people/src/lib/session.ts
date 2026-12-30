import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "zp_session";
/** In production a missing AUTH_SECRET must never fall back to a known key (anyone could forge a session). */
export const secretMissing = () => process.env.NODE_ENV === "production" && (process.env.AUTH_SECRET || "").length < 16;
const secret = () => {
  if (secretMissing()) throw new Error("AUTH_SECRET is not set (or shorter than 16 characters). Add it in the hosting environment variables.");
  return new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-secret-change-me");
};

export async function signSession(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}
export async function verifySession(token?: string) {
  if (!token || secretMissing()) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
