import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Roboto } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PwaUpdater } from "@/components/pwa-updater";
import { BootSplash } from "@/components/boot-splash";
import {
  COOKIE_NATIVE,
  COOKIE_TARGET,
  COOKIE_UI,
  LANGUAGE_BOOT_SCRIPT,
  parseAppLanguage,
  parseUiLanguage,
} from "@/lib/language-boot";

const roboto = Roboto({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});

/** Inlined into HTML so Android PWA can detect deploys before React boots. */
const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_BUILD_ID ||
  "dev";

/**
 * Deploy probe — never during the first 12s of a cold open (that caused white-screen
 * reload races). Debounce hard; skip if a reload just happened.
 */
const EARLY_UPDATE_SCRIPT = `(function(){try{var b=${JSON.stringify(CLIENT_BUILD)};if(!b||b==="dev"||b.indexOf("local-")===0)return;var bootAt=Date.now();function check(){if(Date.now()-bootAt<12000)return;try{if(sessionStorage.getItem("pwa-update-reload-at")&&Date.now()-Number(sessionStorage.getItem("pwa-update-reload-at")||"0")<20000)return}catch(e0){}fetch("/api/build?t="+Date.now(),{cache:"no-store",headers:{Accept:"application/json"}}).then(function(r){return r.ok?r.json():null}).then(function(d){if(!d||!d.build||d.build===b)return;var key="pwa-early-at:"+d.build;var last=Number(sessionStorage.getItem(key)||"0");if(last&&Date.now()-last<60000)return;sessionStorage.setItem(key,String(Date.now()));sessionStorage.setItem("pwa-just-updated","1");try{sessionStorage.setItem("pwa-update-reload-at",String(Date.now()))}catch(e1){}try{var u=new URL(location.href);u.searchParams.set("_cc",String(Date.now()));location.replace(u.toString())}catch(e2){location.reload()}}).catch(function(){})}setTimeout(check,14000);document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")check()});window.addEventListener("pageshow",function(ev){if(!ev.persisted)return;check()})}catch(e){}})();`;

/** Instant paint before React — never leave a blank white WebView. */
const COLD_PAINT_SCRIPT = `(function(){try{window.__cylleneAppAlive=false;window.__cylleneHideColdPaint=function(){var el=document.getElementById("cold-paint");if(!el||el.dataset.gone==="1")return;el.dataset.gone="1";el.style.opacity="0";el.style.visibility="hidden";el.style.pointerEvents="none";setTimeout(function(){try{el.remove()}catch(e){}},420)};setTimeout(function(){if(window.__cylleneAppAlive){window.__cylleneHideColdPaint();return}try{if(sessionStorage.getItem("cyllene-cold-reload")!=="1"){sessionStorage.setItem("cyllene-cold-reload","1");location.reload();return}}catch(e){}window.__cylleneHideColdPaint()},6500);document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){if(window.__cylleneAppAlive)window.__cylleneHideColdPaint()},80)})}catch(e){}})();`;

/** Capture BIP before React — required for Profile → Install prompt(). */
const BIP_CAPTURE_SCRIPT =
  `window.__cylleneBip=null;window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__cylleneBip=e;});`;

export const metadata: Metadata = {
  title: "CylleneCards — Personal language learning",
  description: "CylleneCards — focused, private language-learning workspace.",
  applicationName: "CylleneCards",
  appleWebApp: { capable: true, title: "CylleneCards", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#F5F7FA",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const jar = await cookies();
  const initialLanguages = {
    uiLanguage: parseUiLanguage(jar.get(COOKIE_UI)?.value, "en"),
    nativeLanguage: parseAppLanguage(jar.get(COOKIE_NATIVE)?.value, "tr"),
    targetLanguage: parseAppLanguage(jar.get(COOKIE_TARGET)?.value, "en"),
  };
  const htmlLang = initialLanguages.uiLanguage === "ku" ? "ku" : initialLanguages.uiLanguage;

  return (
    <html lang={htmlLang} suppressHydrationWarning className={roboto.variable}>
      <head>
        {/* Must be first: Chrome may fire beforeinstallprompt before React mounts. */}
        <script dangerouslySetInnerHTML={{ __html: BIP_CAPTURE_SCRIPT }} />
        {/* localStorage → cookies + window.__WN_LANG__ before React (next refresh SSR-correct). */}
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_BOOT_SCRIPT }} />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="cyllene-build" content={CLIENT_BUILD} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_UPDATE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: COLD_PAINT_SCRIPT }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="CylleneCards" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" href="/icon.png" type="image/png" />
        <link
          rel="apple-touch-startup-image"
          href="/brand/startup-1290x2796.png"
          media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/brand/startup-1170x2532.png"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/brand/startup-1125x2436.png"
          media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3)"
        />
      </head>
      <body className="font-sans" style={{ background: "#F5F7FA" }}>
        {/* SSR paint — visible before any JS chunk runs (kills intermittent white screen). */}
        <div
          id="cold-paint"
          aria-hidden="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100000,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.65rem",
            background: "#F5F7FA",
            transition: "opacity 0.35s ease, visibility 0.35s ease",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/cyllene-tech-wordmark.png"
            alt=""
            width={148}
            height={67}
            style={{ width: "min(42vw, 148px)", height: "auto" }}
            decoding="async"
            fetchPriority="high"
          />
          <span
            style={{
              width: "2.4rem",
              height: "2px",
              borderRadius: 999,
              background: "linear-gradient(90deg, transparent, #1565C0, transparent)",
            }}
          />
        </div>
        <BootSplash />
        <ThemeProvider initialLanguages={initialLanguages}>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
