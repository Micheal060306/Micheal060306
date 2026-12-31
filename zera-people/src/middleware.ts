import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  const ok = await verifySession(token);
  const p = req.nextUrl.pathname;
  const isLogin = p === "/login" || p === "/admin" || p === "/setup";
  // The app sends a valid-looking session here when its account was deactivated or disabled: drop the cookie
  // (otherwise /login would bounce back to /home, and /home back to /login, forever).
  if (isLogin && (req.nextUrl.searchParams.has("signedout") || req.nextUrl.searchParams.has("expired"))) {
    const res = NextResponse.next();
    res.cookies.delete(COOKIE);
    return res;
  }
  // A session older than 6 hours: sign out and say why.
  if (!ok && !isLogin) {
    const res = NextResponse.redirect(new URL(token ? "/login?expired=1" : "/login", req.url));
    if (token) res.cookies.delete(COOKIE);
    return res;
  }
  if (ok && (p === "/login" || p === "/")) return NextResponse.redirect(new URL("/home", req.url));
  // Admins go straight to the admin panel; anyone else is sent home by the Operations page itself.
  if (ok && p === "/admin") return NextResponse.redirect(new URL("/operations", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next|robots.txt|favicon.png|logo.webp|logo.png|zera.webp|zera/|manifest.webmanifest|sw.js|icons|offline|candidate|invite|api/health).*)"] };
