/**
 * 애기어때 스토어 심사·법적 고지 공통 값.
 * 운영 문의 이메일을 바꾸려면 이 파일의 contactEmail 한 곳만 고치면
 * /privacy · /terms · /support 세 페이지에 모두 반영됩니다.
 */
export const LEGAL = {
  appName: "애기어때",
  appNameFull: "애기어때 - 올인원 육아 홈보드",
  serviceName: "애기어때",
  siteUrl: "https://ssukssuki-web.vercel.app",
  effectiveDate: "2026-12-27",
  operator: "애기어때 운영팀",
  // 운영자 확정 문의 이메일 (2026-12-27) — Play Console / App Store Connect 개발자 연락처도 같은 주소로 설정
  contactEmail: "whdmswjd6778@naver.com",
  packageId: "com.aegieottae.app",
} as const;

export const LEGAL_NAV = [
  { href: "/privacy", label: "개인정보처리방침" },
  { href: "/terms", label: "이용약관" },
  { href: "/support", label: "고객지원" },
] as const;

export function legalDate(iso: string = LEGAL.effectiveDate): string {
  const [y, m, d] = iso.split("-");
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
}
