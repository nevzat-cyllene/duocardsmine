import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { bypassCredentials, isAuthBypass } from "@/lib/auth-bypass";
import { resolveSupabaseConfig } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const config = await resolveSupabaseConfig();
  const pathname = request.nextUrl.pathname;
  const bypass = isAuthBypass();
  // The speech route chooses cache policy per response: immutable local MP3s
  // are safe to reuse, while its JSON failures are explicitly no-store.
  const speechControlsItsCache = pathname === "/api/speech";
  const publicPath =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/auth/callback" ||
    pathname === "/api/config/supabase" ||
    pathname === "/api/speech" ||
    pathname === "/api/card-image" ||
    pathname === "/api/build" ||
    pathname === "/api/pwa-sw" ||
    pathname === "/api/debug-pwa" ||
    pathname === "/api/pwa-refresh";

  // Trial: never show login / register.
  if (bypass && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!config || (!bypass && publicPath)) {
    const open = NextResponse.next();
    if (!speechControlsItsCache) {
      open.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
      open.headers.set("CDN-Cache-Control", "no-store");
    }
    return open;
  }

  // Speech/build/etc. stay open even during trial.
  if (bypass && publicPath && pathname.startsWith("/api/")) {
    const open = NextResponse.next();
    if (!speechControlsItsCache) {
      open.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
      open.headers.set("CDN-Cache-Control", "no-store");
    }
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

  // Slow Supabase on mobile wake must not hold the HTML document (white screen).
  type AuthSnap = { user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"] };
  const authSnap = await Promise.race<AuthSnap | "timeout">([
    supabase.auth.getUser().then(({ data }) => ({ user: data.user })),
    new Promise<"timeout">((resolve) => {
      setTimeout(() => resolve("timeout"), 2800);
    }),
  ]);

  if (authSnap === "timeout") {
    // Let the shell paint; client / API will re-check auth.
    return response;
  }

  const { user } = authSnap;

  if (bypass) {
    if (!user) {
      const creds = bypassCredentials();
      if (creds) {
        const { error } = await supabase.auth.signInWithPassword({
          email: creds.email,
          password: creds.password,
        });
        if (error) console.error("trial auto sign-in failed", error.message);
      }
    }
    return response;
  }

  // Any authenticated user may enter. Plan (FREE/PREMIUM) is enforced in app + API,
  // not by locking the whole product to a single email.
  if (!user) {
    // API clients expect JSON — never redirect POST /api/reviews to an HTML login page
    // (that made the client throw and show "Progress could not be saved").
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|pwa-sw.js|api/build|api/pwa-sw|api/debug-pwa|api/pwa-refresh|icon.svg|icon.png|apple-touch-icon.png|icons/|brand/).*)",
  ],
};
