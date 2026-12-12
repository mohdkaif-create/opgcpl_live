import { NextResponse, type NextRequest } from "next/server";

// Cheap edge check: no session cookie → login page. Full validation (expiry, status, permissions) happens server-side.
export function middleware(req: NextRequest) {
  const has = req.cookies.has("opg_session");
  const { pathname } = req.nextUrl;
  if (!has && !pathname.startsWith("/login") && !pathname.startsWith("/api/health") && !pathname.startsWith("/api/cron/") && !pathname.startsWith("/complaint") && !pathname.startsWith("/rfp/") && !pathname.startsWith("/download") && !pathname.startsWith("/api/app/") && !pathname.startsWith("/api/public/")) {
    const url = req.nextUrl.clone(); url.pathname = "/login"; url.search = "";
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

// The Android build upload is left out: middleware truncates request bodies at 10 MB and an
// APK is far larger. That route checks the signed-in user and permission itself.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/app/upload).*)"] };
