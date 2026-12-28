import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const ok = await verifySession(req.cookies.get(COOKIE)?.value);
  const p = req.nextUrl.pathname;
  const isLogin = p === "/login" || p === "/admin" || p === "/setup";
  if (!ok && !isLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (ok && (p === "/login" || p === "/")) return NextResponse.redirect(new URL("/home", req.url));
  // Admins go straight to the admin panel; anyone else is sent home by the Operations page itself.
  if (ok && p === "/admin") return NextResponse.redirect(new URL("/operations", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next|favicon.png|logo.webp|logo.png|zera.webp|manifest.webmanifest|sw.js|icons|offline|candidate|invite|api/health).*)"] };
