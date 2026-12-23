"use client";

import { useEffect } from "react";
import { BOARD_BODY_HTML } from "@/lib/board-markup";

declare global {
  interface Window {
    __sssBootPromise?: Promise<void>;
    __sssHydrating?: boolean;
    SsukssukiCloud?: unknown;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-sss-src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const el = document.createElement("script");
    el.src = src;
    el.async = false;
    el.dataset.sssSrc = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`스크립트를 불러오지 못했어요: ${src}`));
    document.body.appendChild(el);
  });
}

export default function SsukssukiApp() {
  useEffect(() => {
    if (window.__sssBootPromise) return;
    window.__sssBootPromise = (async () => {
      // 1) 클라우드 브리지(가족 공간·6자리 코드·동기화)가 먼저 준비된 뒤 2) 홈보드 런타임을 부팅한다.
      await loadScript("/ssukssuki-cloud.js");
      await loadScript("/board.js");
    })().catch((err) => {
      console.error("[애기어때] 부팅 오류:", err);
    });
  }, []);

  return (
    <div
      id="ssukssuki-root"
      style={{ display: "contents" }}
      // 미니앱 원본 DOM(스프라이트·탑바·보드·분할 패널·모달·템플릿)을 그대로 유지해
      // 레거시 런타임이 오브제 보드를 100% 동일하게 조작할 수 있게 합니다.
      dangerouslySetInnerHTML={{ __html: BOARD_BODY_HTML }}
    />
  );
}
