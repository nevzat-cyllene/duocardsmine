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

const EARLY_UPDATE_SCRIPT = `(function(){try{var b=${JSON.stringify(CLIENT_BUILD)};if(!b||b==="dev"||b.indexOf("local-")===0)return;var k="pwa-early-n";var n=Number(sessionStorage.getItem(k)||"0");function bounce(serverBuild){if(n>=3)return;sessionStorage.setItem(k,String(n+1));sessionStorage.setItem("pwa-just-updated","1");try{fetch("/api/debug-pwa",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:"7474a2",runId:"pwa-early4",hypothesisId:"N",location:"layout:early",message:"early-bust-nav",data:{clientBuild:b,serverBuild:serverBuild,attempt:n+1},timestamp:Date.now()}),keepalive:true}).catch(function(){})}catch(e){}try{var u=new URL(location.href);u.searchParams.set("_cc",String(Date.now()));location.replace(u.toString())}catch(e2){location.reload()}}function check(){fetch("/api/build?t="+Date.now(),{cache:"no-store",headers:{Accept:"application/json"}}).then(function(r){return r.ok?r.json():null}).then(function(d){if(!d||!d.build||d.build===b){try{sessionStorage.setItem(k,"0")}catch(e){}return}bounce(d.build)}).catch(function(){})}check();document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")check()});window.addEventListener("pageshow",function(){check()})}catch(e){}})();`;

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
        <BootSplash />
        <ThemeProvider initialLanguages={initialLanguages}>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
