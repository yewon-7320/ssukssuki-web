import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL, LEGAL_NAV, legalDate } from "@/lib/legal";
import "@/app/legal.css";

type LegalShellProps = {
  title: string;
  eyebrow: string;
  intro: string;
  current: "/privacy" | "/terms" | "/support";
  children: ReactNode;
};

export default function LegalShell({ title, eyebrow, intro, current, children }: LegalShellProps) {
  return (
    <div className="legal-page">
      <header className="legal-top">
        <div className="legal-top-inner">
          <Link href="/" className="legal-brand" aria-label="애기어때 홈보드로 돌아가기">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={44} height={44} />
            <span className="legal-brand-txt">
              <b>{LEGAL.appName}</b>
              <span>올인원 육아 홈보드</span>
            </span>
          </Link>
          <Link href="/" className="legal-home-link">
            ← 홈보드로 돌아가기
          </Link>
        </div>
      </header>

      <main className="legal-main">
        <div className="legal-hero">
          <span className="legal-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{intro}</p>
          <span className="legal-date">시행일 · {legalDate()}</span>
        </div>

        <nav className="legal-tabs" aria-label="법적 고지 및 지원">
          {LEGAL_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={"legal-tab" + (item.href === current ? " is-active" : "")}
              aria-current={item.href === current ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <article className="legal-body">{children}</article>
      </main>

      <footer className="legal-foot">
        <div className="legal-foot-links">
          {LEGAL_NAV.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <a href={`mailto:${LEGAL.contactEmail}`}>문의하기</a>
        </div>
        <p>
          {LEGAL.appNameFull} · {LEGAL.operator} · 문의 <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
        </p>
        <p className="legal-foot-note">
          애기어때의 체온·해열제 타이머·대변/발진 점검·예방접종·성장도표·이유식 정보는 참고용 기록 도구이며, 의사의 진단과 처방을 대신하지 않습니다.
        </p>
      </footer>
    </div>
  );
}
