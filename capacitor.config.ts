import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 애기어때 네이티브 셸(iOS · Android)
 * - 앱은 Vercel 프로덕션(https://ssukssuki-web.vercel.app)을 그대로 불러오는 하이브리드 셸입니다.
 *   (Supabase 가족 동기화 API 라우트 · 실시간 업데이트 · PWA 서비스 워커와 100% 같은 화면)
 * - 스토어 심사 시 개인정보처리방침 /privacy · 이용약관 /terms · 고객지원 /support 도 같은 도메인에서 열립니다.
 */
const config: CapacitorConfig = {
  appId: "com.aegieottae.app",
  appName: "애기어때",
  // server.url 을 쓰는 하이브리드 셸이라도 webDir 은 필수(없으면 cap sync 실패) — public 정적 폴더를 지정
  webDir: "public",
  server: {
    url: "https://ssukssuki-web.vercel.app",
    cleartext: false,
    allowNavigation: ["ssukssuki-web.vercel.app", "*.vercel.app", "*.supabase.co"],
  },
  ios: {
    contentInset: "automatic",
    scrollEnabled: true,
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1000,
      launchAutoHide: true,
      backgroundColor: "#F7F5F0",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#F7F5F0",
    },
  },
};

export default config;
