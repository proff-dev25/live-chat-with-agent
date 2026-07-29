import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { NextResponse } from "next/server";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const pathname = req.nextUrl.pathname;

  // Check if trying to access /agent routes
  if (pathname.startsWith("/agent")) {
    const userRole = req.auth?.user?.role as string | undefined;

    // Not authenticated: redirect to login
    if (!req.auth) {
      const loginUrl = new URL("/login", req.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Authenticated but not AGENT or ADMIN: redirect to home
    if (userRole !== "AGENT" && userRole !== "ADMIN") {
      return NextResponse.redirect(new URL("/", req.nextUrl.origin));
    }
  }

  // Check if trying to access /admin routes
  if (pathname.startsWith("/admin")) {
    const userRole = req.auth?.user?.role as string | undefined;

    // Not authenticated: redirect to login
    if (!req.auth) {
      const loginUrl = new URL("/login", req.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Only ADMIN can access
    if (userRole !== "ADMIN") {
      return NextResponse.redirect(new URL("/", req.nextUrl.origin));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/agent/:path*", "/admin/:path*"],
};
