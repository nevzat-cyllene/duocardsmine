import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PwaUpdater } from "@/components/pwa-updater";
import { BootSplashController } from "@/components/boot-splash";

const roboto = Roboto({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});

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
        <link rel="manifest" href="/manifest.webmanifest" />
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
        {/* First paint: minimal typographic splash only */}
        <div id="boot-splash" aria-hidden="true">
          <p className="boot-splash-by">
            <span className="boot-splash-by-prefix">by</span>
            <span className="boot-splash-by-name">Cyllene Tech</span>
          </p>
          <span className="boot-splash-line" />
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k="cyllene-boot-splash-seen-v2";var e=document.getElementById("boot-splash");if(!e)return;if(sessionStorage.getItem(k)==="1"){e.remove();return;}requestAnimationFrame(function(){e.classList.add("boot-splash-ready");});}catch(t){}})();`,
          }}
        />
        <BootSplashController />
        <ThemeProvider>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
