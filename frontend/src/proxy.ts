import { NextRequest, NextResponse } from "next/server";

// Edge route protection (Next.js 16 proxy, formerly middleware).
//
// Gates on the PRESENCE of the httpOnly refreshToken cookie set by the API —
// enough to keep protected shells from rendering for anonymous visitors.
// Actual token validity is enforced by the API on every request.

const PROTECTED_PREFIXES = ["/dashboard", "/practice", "/interview", "/results"];
const AUTH_PAGES = ["/login", "/register"];

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("refreshToken");

  if (!hasSession && isProtected(pathname)) {
    const signInUrl = new URL("/login", request.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  if (hasSession && AUTH_PAGES.includes(pathname)) {
    return NextResponse.redirect(new URL("/practice", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Everything except API routes, Next internals, and static files
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
