import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Roboto } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PwaUpdater } from "@/components/pwa-updater";
import { BootSplash } from "@/components/boot-splash";
import { ColdPaint } from "@/components/cold-paint";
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

/**
 * Stuck-boot + chunk-load recovery. Never mutates React-owned DOM (no remove()).
 * One silent reload recovers deploy skew / flaky mobile chunk fetches.
 */
const BOOT_GUARD_SCRIPT = `(function(){try{window.__cylleneAppAlive=false;function softHide(){var el=document.getElementById("cold-paint");if(!el)return;el.style.opacity="0";el.style.visibility="hidden";el.style.pointerEvents="none"}window.__cylleneHideColdPaint=softHide;function onceReload(key){try{if(sessionStorage.getItem(key)==="1")return false;sessionStorage.setItem(key,"1");var u=new URL(location.href);u.searchParams.set("_r",String(Date.now()));location.replace(u.toString());return true}catch(e){try{location.reload()}catch(e2){}return true}}setTimeout(function(){if(window.__cylleneAppAlive){softHide();try{sessionStorage.removeItem("cyllene-cold-reload")}catch(e){}return}onceReload("cyllene-cold-reload")},7000);function bad(msg,src){var s=String(msg||"")+" "+String(src||"");return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|\\/_next\\/static\\//i.test(s)}window.addEventListener("error",function(ev){var t=ev&&ev.target;var src=(t&&t.src)||ev.filename||"";if(bad(ev.message,src))onceReload("cyllene-chunk-reload")},true);window.addEventListener("unhandledrejection",function(ev){var r=ev&&ev.reason;var msg=(r&&(r.message||r.name))||String(r||"");if(bad(msg,""))onceReload("cyllene-chunk-reload")})}catch(e){}})();`;

/** Capture BIP before React — required for Profile → Install prompt(). */
const BIP_CAPTURE_SCRIPT =
  `window.__cylleneBip=null;window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__cylleneBip=e;try{window.dispatchEvent(new Event("cyllene-bip"))}catch(err){}});`;

/**
 * Register the SW immediately (not after React). Chrome only exposes Install
 * after a navigation that is already controlled — one soft reload after first claim.
 */
const EARLY_SW_SCRIPT = `(function(){try{if(!("serviceWorker" in navigator))return;if(window.matchMedia("(display-mode: standalone)").matches)return;var BUILD=${JSON.stringify(CLIENT_BUILD)};var KEY="pwa-install-ready-reload:"+BUILD;if(sessionStorage.getItem(KEY)==="1")return;var had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register("/pwa-sw.js",{scope:"/",updateViaCache:"none"}).catch(function(){});function mark(){try{sessionStorage.setItem(KEY,"1")}catch(e){}}function reloadOnce(){if(sessionStorage.getItem(KEY)==="1")return;if(window.__cylleneBip){mark();return}mark();try{location.reload()}catch(e){}}function afterClaim(){var t0=Date.now();(function wait(){if(window.__cylleneBip){mark();return}if(!navigator.serviceWorker.controller){if(Date.now()-t0<8000)setTimeout(wait,120);return}var alive=!!window.__cylleneAppAlive;var ready=alive||Date.now()-t0>2200;if(ready&&document.visibilityState==="visible"){reloadOnce();return}if(Date.now()-t0>10000)return;setTimeout(wait,120)})()}if(!had){navigator.serviceWorker.addEventListener("controllerchange",function onC(){navigator.serviceWorker.removeEventListener("controllerchange",onC);afterClaim()})}else if(!window.__cylleneBip){setTimeout(function(){if(!window.__cylleneBip&&navigator.serviceWorker.controller&&sessionStorage.getItem(KEY)!=="1"){afterClaim()}},1800)}}catch(e){}})();`;

export const metadata: Metadata = {
  title: "Cyylenecards — Personal language learning",
  description: "Cyylenecards — focused, private language-learning workspace.",
  applicationName: "Cyylenecards",
  appleWebApp: { capable: true, title: "Cyylenecards", statusBarStyle: "default" },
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
        {/* SW + install-ready reload — before React so claim is not late. */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_SW_SCRIPT }} />
        {/* localStorage → cookies + window.__WN_LANG__ before React (next refresh SSR-correct). */}
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_BOOT_SCRIPT }} />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="cyllene-build" content={CLIENT_BUILD} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_UPDATE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BOOT_GUARD_SCRIPT }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Cyylenecards" />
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
        <ColdPaint />
        <BootSplash />
        <ThemeProvider initialLanguages={initialLanguages}>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
