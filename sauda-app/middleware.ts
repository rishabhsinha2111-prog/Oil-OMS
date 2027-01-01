import { NextRequest, NextResponse } from "next/server";

const ROLE_HOME: Record<string, string> = {
  admin: "/dashboard",
  purchase: "/purchase",
  sales: "/sales",
  warehouse: "/warehouse",
};

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // login page, API, and public files (logo, icons, install manifest) must open without a session
  if (
    pathname.startsWith("/api") || pathname.startsWith("/_next") || pathname === "/login" ||
    pathname === "/manifest.webmanifest" || /\.(png|jpg|jpeg|svg|ico|webp)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const raw = req.cookies.get("sauda_session")?.value;
  if (!raw) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    const user = JSON.parse(raw);

    // accounts users limited to some Dispatch request tabs see only that screen
    if (user.role === "purchase" && user.tabs && !pathname.startsWith("/dispatch-requests")) {
      return NextResponse.redirect(new URL("/dispatch-requests", req.url));
    }
    if (pathname.startsWith("/purchase") && user.role !== "purchase" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if ((pathname.startsWith("/approvals")) && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/dispatch-requests") && user.role !== "purchase" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname === "/warehouse" && user.role !== "warehouse" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/users") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/old-data") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/customers") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/pricelist") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/warehouse-stock") && user.role !== "purchase" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/dashboard") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/stock-upload") && user.role !== "purchase" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/dispatch-upload") && user.role !== "purchase" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/sales") && user.role !== "sales" && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
    if (pathname.startsWith("/pending") && user.role !== "admin") {
      return NextResponse.redirect(new URL(ROLE_HOME[user.role] ?? "/login", req.url));
    }
  } catch {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
