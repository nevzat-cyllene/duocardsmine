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
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" href="/icon.png" type="image/png" />
      </head>
      <body className="font-sans" style={{ background: "#F5F7FA" }}>
        {/* First paint before React — covers ugly cold-start FOUC on mobile. */}
        <div id="boot-splash" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="boot-splash-logo"
            src="/icons/logo.png"
            alt=""
            width={168}
            height={168}
            decoding="async"
          />
          <p className="boot-splash-by">
            by <strong>Cyllene Tech</strong>
          </p>
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k="cyllene-boot-splash-seen-v1";var e=document.getElementById("boot-splash");if(!e)return;if(sessionStorage.getItem(k)==="1"){e.remove();return;}requestAnimationFrame(function(){e.classList.add("boot-splash-ready");});}catch(t){}})();`,
          }}
        />
        <BootSplashController />
        <ThemeProvider>{children}</ThemeProvider>
        <PwaUpdater />
      </body>
    </html>
  );
}
