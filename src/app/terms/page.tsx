import type { Metadata } from "next";
import LegalShell from "@/app/components/LegalShell";
import { LEGAL, legalDate } from "@/lib/legal";

export const metadata: Metadata = {
  title: "이용약관 및 의료 면책 · 애기어때",
  description:
    "애기어때 서비스 이용약관과 의료 관련 면책 고지 — 체온·해열제 타이머·대변/발진 점검·예방접종·성장도표 정보는 참고용 기록 도구이며 의사의 진단·처방을 대신하지 않습니다.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalShell
      eyebrow="TERMS OF SERVICE"
      title="이용약관 및 의료 면책"
      intro="애기어때를 사용하기 전에 서비스의 성격과 꼭 알아 두셔야 할 의료 관련 안내를 확인해 주세요."
      current="/terms"
    >
      <section className="legal-card is-peach">
        <h2>
          <span className="num">!</span>의료 관련 중요 고지 (먼저 읽어 주세요)
        </h2>
        <div className="legal-callout is-warn">
          <span className="ic-emoji" aria-hidden="true">🩺</span>
          <span>
            애기어때의 <strong>체온 기록, 해열제 타이머, 대변·피부발진 사진 점검, 예방접종 일정, 영유아·치아 검진 및 성장도표, 이유식 추천, AI 코치 안내</strong>는 모두
            <strong> 보호자가 아이의 상태를 정리해 두기 위한 참고용 기록 도구</strong>이며, 의사의 진단·처방·치료를 대신하지 않습니다.
          </span>
        </div>
        <ul>
          <li>해열제 타이머와 교차 복용 가능 시간 안내는 일반적인 참고 정보이며, <strong>약의 종류·용량·복용 간격은 반드시 의사 또는 약사의 지시를 따르세요.</strong></li>
          <li>체온 수치, 대변·피부발진 사진 점검 결과, 성장도표 비교 배지는 참고용 보조 정보일 뿐 의학적 판단이 아닙니다.</li>
          <li>예방접종 일정은 질병관리청 표준 일정을 참고해 제공하는 것이며, 실제 접종 여부·시기·종류는 소아과 의사와 상담하세요.</li>
          <li>이유식 재료·알레르기 안내는 일반적인 단계별 참고 정보이며, 아이의 알레르기 병력이나 건강 상태에 따라 달라질 수 있습니다.</li>
          <li>아이가 고열, 경련, 호흡 곤란, 심한 처짐, 지속적인 구토 등 위험 증상을 보이면 앱에 의존하지 말고 <strong>즉시 119 또는 소아과 의사의 진료</strong>를 받아 주세요.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">1</span>목적 및 정의
        </h2>
        <ul>
          <li>본 약관은 {LEGAL.operator}(이하 “운영자”)가 제공하는 <strong>{LEGAL.appNameFull}</strong>(이하 “서비스”)의 이용 조건, 절차, 이용자와 운영자의 권리·의무 및 책임 사항을 정합니다.</li>
          <li>“이용자”란 서비스를 설치·사용하는 보호자를 말하며, “가족 공간”이란 6자리 초대 코드로 연결된 공동양육자 그룹을 말합니다.</li>
          <li>“기록”이란 이용자가 서비스에 입력·촬영·저장한 아이 프로필, 육아 기록, 성장컷 사진 및 설정 일체를 말합니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">2</span>서비스의 내용
        </h2>
        <p>운영자는 아이를 키우는 보호자가 한 화면에서 육아를 기록하고 정리할 수 있도록 아래 기능을 제공합니다.</p>
        <div className="legal-chips">
          <span className="legal-chip">수유·수면 기록과 타이머</span>
          <span className="legal-chip">기저귀 기록</span>
          <span className="legal-chip">병원·체온 기록</span>
          <span className="legal-chip">해열제 타이머</span>
          <span className="legal-chip">이유식 기록·단계별 추천</span>
          <span className="legal-chip">필수예방접종 D-day</span>
          <span className="legal-chip">영유아·치아검진·성장도표</span>
          <span className="legal-chip">성장컷 사진첩</span>
          <span className="legal-chip">사운드·동화</span>
          <span className="legal-chip">가족 공간 공유</span>
        </div>
        <p>
          서비스는 <strong>무료</strong>로 제공되며 회원가입이 없습니다. 운영자는 서비스의 품질 향상을 위해 기능을 추가·변경하거나 일부 기능의 제공을 중단할 수 있고, 중요한 변경은 서비스 내에서 안내합니다.
        </p>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">3</span>가족 공간과 6자리 초대 코드
        </h2>
        <ul>
          <li>이용자가 가족 공간을 만들면 6자리 초대 코드가 발급되고, 코드를 입력한 가족 구성원이 같은 기록·사진을 함께 보고 기록할 수 있습니다.</li>
          <li>초대 코드는 이용자가 직접 가족에게만 전달해야 하며, 코드를 알게 된 사람은 가족 공간의 정보를 열람·수정할 수 있습니다. 코드를 외부에 공개하거나 게시하지 마세요.</li>
          <li>초대 코드가 유출된 것이 걱정되면 공동양육자 초대 화면에서 <strong>가족 연결 해제</strong>를 실행하고, 추가로 가족 공간 삭제를 운영자에게 요청할 수 있습니다.</li>
          <li>가족 공간에 함께 입력된 기록은 가족 구성원 모두가 열람할 수 있으므로, 민감한 내용은 가족과 미리 상의해 주세요.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">4</span>이용자의 의무
        </h2>
        <ul>
          <li>이용자는 본인 또는 본인이 보호하는 아이의 정보를 사실에 맞게 입력해야 하며, 다른 사람(아이)의 사진·정보를 권한 없이 입력·공유해서는 안 됩니다.</li>
          <li>서비스의 정상 운영을 방해하거나, 자동화된 수단으로 과도한 요청을 보내거나, 서비스를 역설계·복제·재배포해서는 안 됩니다.</li>
          <li>기기 잠금 설정 등으로 본인의 기기와 기록을 안전하게 관리할 책임은 이용자에게 있습니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">5</span>지식재산권
        </h2>
        <ul>
          <li>서비스의 디자인, 아이콘, 캐릭터, 문구, 소프트웨어, 사운드 콘텐츠에 대한 저작권과 지식재산권은 운영자 또는 정당한 권리자에게 있습니다.</li>
          <li>이용자가 입력·촬영한 기록과 사진의 권리는 이용자(또는 해당 권리자)에게 있으며, 운영자는 서비스 제공과 가족 공유라는 목적 범위 안에서만 이를 처리합니다.</li>
          <li>사운드·동화 콘텐츠는 개인적·비상업적 육아 용도로만 사용할 수 있습니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">6</span>서비스의 변경·중단 및 책임 제한
        </h2>
        <ul>
          <li>운영자는 천재지변, 통신 장애, 클라우드 서비스 장애, 기기 변경·분실, 서비스 개편 등의 사유로 서비스가 일시 중단되거나 기록 일부가 유실될 수 있음에 유의해 주시기를 바라며, 이를 이유로 무료로 제공되는 서비스의 이용에 대해 손해배상 책임을 지지 않습니다.</li>
          <li>운영자는 이용자의 입력 오류, 기기 초기화·앱 삭제, 초대 코드 관리 소홀로 인한 기록·사진의 유실에 책임을 지지 않습니다.</li>
          <li>서비스가 제공하는 참고 정보(의료·영양·발달·예방접종 등)는 일반적인 정보 제공 목적이며, 이용자가 이를 근거로 한 판단과 결정의 책임은 이용자에게 있습니다. <strong>아이의 건강·진료에 관한 판단은 반드시 의료 전문가와 상담하세요.</strong></li>
          <li>운영자는 관련 법령이 허용하는 범위에서 고의 또는 중대한 과실이 없는 한 손해배상 책임을 지지 않습니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">7</span>개인정보 보호
        </h2>
        <p>
          운영자는 이용자의 개인정보와 아이의 기록을 관련 법령과 <a href="/privacy">개인정보처리방침</a>에 따라 안전하게 처리합니다. 대변·피부발진 사진 점검은 기기 메모리에서만 처리되며 서버에 저장되지 않습니다.
        </p>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">8</span>약관의 변경 · 준거법 · 분쟁 해결
        </h2>
        <ul>
          <li>운영자는 필요한 경우 본 약관을 변경할 수 있으며, 변경 시 시행일과 주요 내용을 서비스 내에 사전 게시합니다. 변경 시행일 이후에도 서비스를 계속 이용하면 변경 약관에 동의한 것으로 봅니다.</li>
          <li>본 약관은 대한민국 법률에 따라 해석·적용됩니다.</li>
          <li>서비스 이용과 관련하여 분쟁이 발생한 경우 운영자와 이용자는 성실히 협의하여 해결하며, 협의가 되지 않을 경우 관련 법령에 따른 관할 법원에 제소할 수 있습니다.</li>
        </ul>
        <p>
          <strong>부칙 — 시행일:</strong> {legalDate()}
        </p>
        <div className="legal-contact-row">
          <a className="legal-btn" href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("[애기어때] 약관 문의")}`}>
            이메일로 문의하기
          </a>
          <a className="legal-btn is-soft" href="/support">
            고객지원 바로가기
          </a>
        </div>
      </section>
    </LegalShell>
  );
}
