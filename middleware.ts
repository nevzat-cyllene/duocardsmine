import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/supabase/config";

function deployPin() {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    ""
  ).slice(0, 7);
}

/** True for real browser document loads (not RSC / prefetch / API). */
function isDocumentNavigation(request: NextRequest) {
  if (request.method !== "GET") return false;
  if (request.headers.has("RSC") || request.headers.has("Next-Router-Prefetch")) return false;
  const dest = request.headers.get("sec-fetch-dest");
  if (dest === "document") return true;
  if (dest && dest !== "document") return false;
  return (request.headers.get("accept") || "").includes("text/html");
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const pin = deployPin();

  // Force every cold document open onto a deploy-specific URL so Android WebAPK
  // / HTTP caches cannot reuse a previous HTML shell. Does not need client JS.
  if (
    pin &&
    isDocumentNavigation(request) &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/_next/")
  ) {
    if (request.nextUrl.searchParams.get("v") !== pin) {
      const url = request.nextUrl.clone();
      url.searchParams.set("v", pin);
      return NextResponse.redirect(url);
    }
  }

  const config = getSupabaseConfig();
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
  if (!config || publicPath) return NextResponse.next();

  const response = NextResponse.next({ request });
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
  if (!user) {
    const login = new URL("/login", request.url);
    if (pin) login.searchParams.set("v", pin);
    return NextResponse.redirect(login);
  }
  const allowed = process.env.APP_ALLOWED_EMAIL;
  if (allowed && user.email?.toLowerCase() !== allowed.toLowerCase()) {
    const login = new URL("/login", request.url);
    if (pin) login.searchParams.set("v", pin);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|pwa-sw.js|api/build|api/pwa-sw|api/debug-pwa|api/pwa-refresh|icon.svg|icon.png|apple-touch-icon.png|icons/|brand/).*)",
  ],
};
