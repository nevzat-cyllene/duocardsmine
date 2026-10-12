import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { bypassCredentials, isAuthBypass } from "@/lib/auth-bypass";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const config = getSupabaseConfig();
  const pathname = request.nextUrl.pathname;
  const bypass = isAuthBypass();
  const publicPath =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/api/config/supabase" ||
    pathname === "/api/speech" ||
    pathname === "/api/card-image" ||
    pathname === "/api/build" ||
    pathname === "/api/pwa-sw" ||
    pathname === "/api/debug-pwa" ||
    pathname === "/api/pwa-refresh";

  if (!config) {
    const open = NextResponse.next();
    open.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
    open.headers.set("CDN-Cache-Control", "no-store");
    return open;
  }

  // Trial mode: never show login/register — land on app shell instead.
  if (bypass && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!bypass && publicPath) {
    const open = NextResponse.next();
    open.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
    open.headers.set("CDN-Cache-Control", "no-store");
    return open;
  }

  if (bypass && publicPath && pathname.startsWith("/api/")) {
    const open = NextResponse.next();
    open.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
    open.headers.set("CDN-Cache-Control", "no-store");
    return open;
  }

  const response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  response.headers.set("CDN-Cache-Control", "no-store");
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
      },
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (bypass) {
    if (!user) {
      const creds = bypassCredentials();
      if (creds) {
        const { error } = await supabase.auth.signInWithPassword({
          email: creds.email,
          password: creds.password,
        });
        if (error) {
          console.error("auth bypass sign-in failed", error.message);
        }
      } else {
        console.error(
          "AUTH_BYPASS is on but AUTH_BYPASS_PASSWORD (and email) are missing — set them in env.",
        );
      }
    }
    return response;
  }

  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const allowed = process.env.APP_ALLOWED_EMAIL;
  if (allowed && user.email?.toLowerCase() !== allowed.toLowerCase()) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|pwa-sw.js|api/build|api/pwa-sw|api/debug-pwa|api/pwa-refresh|icon.svg|icon.png|apple-touch-icon.png|icons/|brand/).*)",
  ],
};
