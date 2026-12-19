import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const ok = await verifySession(req.cookies.get(COOKIE)?.value);
  const isLogin = req.nextUrl.pathname === "/login";
  if (!ok && !isLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (ok && (isLogin || req.nextUrl.pathname === "/")) return NextResponse.redirect(new URL("/home", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next|favicon.png|logo.webp|logo.png|zera.webp|manifest.webmanifest|sw.js|icons|offline|candidate|invite|api/health).*)"] };
