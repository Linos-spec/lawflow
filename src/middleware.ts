import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

const publicRoutes = [
  "/login",
  "/register",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/pricing",
  "/features",
  "/solutions",
  // Prospective-client intake funnel, shared by a firm via its public link.
  // Distinct from the authenticated internal /intake pages.
  "/consult",
  // Public e-signing page, gated by an unguessable token.
  "/sign",
  // Public client portal (read-only matter progress), gated by an unguessable token.
  "/portal",
  // Public policy pages (privacy, terms, DPA, security overview).
  "/legal",
  // Public trust & security center.
  "/trust",
];

export default auth((req) => {
  const { pathname } = req.nextUrl;

  // Redirect /signup → /register (common alias)
  if (pathname === "/signup") {
    return NextResponse.redirect(new URL("/register", req.url));
  }

  // Retired: the legacy "Intake Forms" stub is superseded by the Leads pipeline.
  if (pathname === "/intake" || pathname.startsWith("/intake/")) {
    return NextResponse.redirect(new URL("/leads", req.url));
  }

  const isPublicRoute = publicRoutes.some((route) =>
    pathname.startsWith(route)
  );

  // Root "/" is the landing page for unauthenticated, dashboard for authenticated
  if (pathname === "/") {
    if (req.auth) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    return NextResponse.next();
  }

  if (!req.auth && !isPublicRoute) {
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  if (req.auth && (pathname === "/login" || pathname === "/register")) {
    const dashboardUrl = new URL("/dashboard", req.url);
    return NextResponse.redirect(dashboardUrl);
  }

  return NextResponse.next();
});

export const config = {
  runtime: "nodejs",
  matcher: [
    /*
     * Match all routes EXCEPT:
     * - /api (API routes handle their own auth with JSON 401 responses)
     * - /_next/static (static files)
     * - /_next/image (image optimization)
     * - /favicon.ico, /sitemap.xml, /robots.txt (metadata files)
     * - PWA assets: /manifest.webmanifest, /sw.js, /offline.html, /icons/*
     *   (must be publicly fetchable or the app can't be installed)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest|sw.js|offline.html|icons/).*)",
  ],
};
