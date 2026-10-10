import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PwaUpdater } from "@/components/pwa-updater";
import { BootSplash } from "@/components/boot-splash";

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

const EARLY_UPDATE_SCRIPT = `(function(){try{var b=${JSON.stringify(CLIENT_BUILD)};if(!b||b==="dev"||b.indexOf("local-")===0)return;var k="pwa-early-reload-at";var last=Number(sessionStorage.getItem(k)||"0");if(last&&Date.now()-last<10000)return;fetch("/api/build?t="+Date.now(),{cache:"no-store",headers:{Accept:"application/json"}}).then(function(r){return r.ok?r.json():null}).then(function(d){if(!d||!d.build||d.build===b)return;sessionStorage.setItem(k,String(Date.now()));sessionStorage.setItem("pwa-just-updated","1");try{fetch("/api/debug-pwa",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:"7474a2",runId:"pwa-early",hypothesisId:"I",location:"layout:early",message:"early-mismatch-reload",data:{clientBuild:b,serverBuild:d.build,displayMode:"unknown"},timestamp:Date.now()}),keepalive:true}).catch(function(){})}catch(e){}var u=new URL(location.href);u.searchParams.set("_cc",String(Date.now()));location.replace(u.toString())}).catch(function(){})}catch(e){}})();`;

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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" suppressHydrationWarning className={roboto.variable}>
      <head>
        {/* Before paint: mark lang chrome hidden until React reads localStorage (no US-flag flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement;d.dataset.langBoot="0";var t=localStorage.getItem("wordnest-target-language");var n=localStorage.getItem("wordnest-native-language");var u=localStorage.getItem("wordnest-ui-language");if(t)d.dataset.targetLang=t;if(n)d.dataset.nativeLang=n;if(u){d.lang=u==="ku"?"ku":u;}d.dataset.langBoot="1";}catch(e){document.documentElement.dataset.langBoot="1";}})();`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `html[data-lang-boot="0"] .lang-flags-slot,.lang-flags-slot[data-pending="1"]{visibility:hidden!important}`,
          }}
        />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="cyllene-build" content={CLIENT_BUILD} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_UPDATE_SCRIPT }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="CylleneCards" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" href="/icon.png" type="image/png" />
        {/* iOS launch images — text/brand only, no logo-in-square */}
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
        {/* Splash is React-owned only — no static HTML / no classList/remove on body children */}
        <BootSplash />
        <ThemeProvider>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
