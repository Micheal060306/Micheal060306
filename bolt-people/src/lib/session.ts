import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "zp_session";
/** Every sign-in ends 6 hours after it started, whatever happens in between. Then the person signs in again. */
export const SESSION_HOURS = 6;
export const SESSION_SECONDS = SESSION_HOURS * 3600;
/** In production a missing AUTH_SECRET must never fall back to a known key (anyone could forge a session). */
export const secretMissing = () => process.env.NODE_ENV === "production" && (process.env.AUTH_SECRET || "").length < 16;
const secret = () => {
  if (secretMissing()) throw new Error("AUTH_SECRET is not set (or shorter than 16 characters). Add it in the hosting environment variables.");
  return new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-secret-change-me");
};

/** `endsAt` (ms): keep an existing session's end time, e.g. when re-issuing it after a password change. */
export async function signSession(userId: string, endsAt?: number) {
  // ims = issue time in milliseconds: "sign everyone out" must not also end a sign-in made in the same second, after it.
  return new SignJWT({ sub: userId, ims: Date.now() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setJti(crypto.randomUUID()) // lets one session be signed out on the server (see session-revoke.ts)
    .setExpirationTime(endsAt ? Math.floor(endsAt / 1000) : `${SESSION_HOURS}h`)
    .sign(secret());
}
/** The signed-in user id and when the session ends, or null. Sessions signed before the 6-hour rule are cut at 6 hours too. */
export async function sessionInfo(token?: string) {
  if (!token || secretMissing()) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.sub !== "string" || typeof payload.iat !== "number") return null;
    const ends = Math.min(payload.exp ?? Infinity, payload.iat + SESSION_SECONDS) * 1000;
    if (ends <= Date.now()) return null;
    const ims = typeof payload.ims === "number" ? payload.ims : payload.iat * 1000;
    return { userId: payload.sub, endsAt: ends, iat: payload.iat, ims, jti: typeof payload.jti === "string" ? payload.jti : undefined };
  } catch {
    return null;
  }
}
export async function verifySession(token?: string) {
  return (await sessionInfo(token))?.userId ?? null;
}
