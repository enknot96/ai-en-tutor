import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Pages that need no login: the login page and the public pages (about, privacy, terms)
const PUBLIC_PAGES = new Set(["/login", "/about", "/privacy", "/terms"]);

function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PAGES.has(pathname) || pathname.startsWith("/api/auth/") || pathname === "/api/health"
  );
}

// Only checks that a session cookie exists, to send visitors to /login quickly.
// It does NOT prove the session is valid: each API route calls getUser() for that
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (isPublicPath(pathname)) return NextResponse.next();

  if (getSessionCookie(request)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
