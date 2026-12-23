import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./board.css";
import PwaRegister from "./components/PwaRegister";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "애기어때 · 올인원 육아 홈보드",
  description:
    "수유·수면·기저귀·이유식·병원·필수예방접종 37종·성장컷·SNS 스튜디오·사운드&동화 49곡·엄마 커뮤니티를 한 화면에. 6자리 초대 코드로 가족과 실시간 동기화하는 올인원 육아 앱 애기어때.",
  applicationName: "애기어때",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "애기어때",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/icons/favicon-32.png"],
  },
  openGraph: {
    title: "애기어때 · 올인원 육아 홈보드",
    description:
      "한 화면 오브제 보드에 담은 올인원 육아 · 6자리 초대 코드로 아빠·친정엄마와 실시간 동기화 · 아이폰 홈화면 설치(PWA)",
    url: "/",
    siteName: "애기어때",
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "애기어때 · 올인원 육아 홈보드",
    description: "수유·수면·기저귀·이유식·병원·예방접종·성장컷·사운드&동화·커뮤니티를 한 화면에",
  },
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#111216" },
  ],
};

const THEME_BOOT_SCRIPT = `(function(){try{var root=document.documentElement;var t=localStorage.getItem('bh_theme');var m=localStorage.getItem('bh_color_mode');if(m!=='light'&&m!=='dark')m=(t==='light'||t==='dark')?t:null;var themes=['cream','peach','sage','sky','lavender','mono'];root.setAttribute('data-theme',themes.indexOf(t)>=0?t:'cream');var dark=m==='dark'||(m!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);root.setAttribute('data-mode',dark?'dark':'light');if(localStorage.getItem('bh_night_mode')==='1')root.setAttribute('data-night','on');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-wide="" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@400;600;800&family=Bodoni+Moda:opsz,wght@6..96,500;6..96,700&family=Jua&display=swap"
        />
      </head>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
