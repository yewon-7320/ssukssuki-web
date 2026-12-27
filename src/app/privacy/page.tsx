import type { Metadata } from "next";
import LegalShell from "@/app/components/LegalShell";
import { LEGAL, legalDate } from "@/lib/legal";

export const metadata: Metadata = {
  title: "개인정보처리방침 · 애기어때",
  description:
    "애기어때가 수집·저장하는 정보, 기기 메모리에서만 처리하는 대변·피부발진 사진, 보관·파기 및 데이터 삭제 요청 방법을 안내합니다.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalShell
      eyebrow="PRIVACY POLICY"
      title="개인정보처리방침"
      intro={`${LEGAL.serviceName}(이하 “서비스”)는 아이의 소중한 육아 기록을 다루는 만큼, 어떤 정보를 어떤 목적으로 다루고 어떻게 지키는지 투명하게 안내드립니다.`}
      current="/privacy"
    >
      <section className="legal-card is-mint">
        <h2>
          <span className="num">1</span>총칙
        </h2>
        <p>
          본 개인정보처리방침은 {LEGAL.operator}(이하 “운영자”)가 제공하는 <strong>{LEGAL.appNameFull}</strong>(앱 패키지명{" "}
          <strong>{LEGAL.packageId}</strong>, 이하 “서비스”)에 적용됩니다.
        </p>
        <p>
          서비스는 <strong>회원가입과 로그인이 없습니다.</strong> 이용자가 직접 입력·촬영한 아이 프로필과 육아 기록은 기본적으로 이용자의 기기에 저장되고,
          이용자가 가족 공간을 직접 만들거나 합류한 경우에만 클라우드에 동기화됩니다.
        </p>
        <p>
          운영자는 「개인정보 보호법」 등 관련 법령을 준수하며, 본 방침을 통해 개인정보의 처리 목적·항목·보관 기간·파기 방법 및 이용자의 권리를 안내합니다.
        </p>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">2</span>수집·저장하는 정보
        </h2>
        <p>서비스는 이용자가 직접 입력하거나 기기에서 선택·촬영한 아래 정보를 처리합니다. 아래 정보는 모두 서비스 제공을 위한 것이며, 입력하지 않아도 앱의 기본 기능을 사용할 수 있습니다.</p>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <tbody>
              <tr>
                <th>아이 프로필</th>
                <td>아이 이름, 생년월일(출생 예정일 포함), 성별, 수유 방식(분유·모유·혼합 등), 아이 아이콘·컬러, 프로필 사진(선택)</td>
              </tr>
              <tr>
                <th>육아 기록</th>
                <td>수유(분유·모유·유축) 기록과 시간·량, 수면 기록, 기저귀(소변·대변) 기록, 체온 기록, 해열제 투약 기록(약 계열·투약 시각), 이유식 기록(메뉴·섭취량·재료·반응·메모), 예방접종 완료 기록과 날짜, 영유아·치아 검진 기록(검진일·키·몸무게·메모) 및 발달 체크</td>
              </tr>
              <tr>
                <th>성장컷 사진</th>
                <td>이용자가 앱에서 촬영하거나 사진첩에서 선택한 아이 사진, 사진 날짜, 메모·태그</td>
              </tr>
              <tr>
                <th>가족 공간</th>
                <td>6자리 초대 코드, 가족 공간 이름, 참여 구성원의 표시 이름·역할(엄마·아빠·친정엄마 등) 및 합류 시각</td>
              </tr>
              <tr>
                <th>기기 설정 정보</th>
                <td>테마·색상 모드, 홈 폴더 표시·순서 설정, 알림 설정 등 서비스 화면 설정값 (이용자 기기 내부 저장소에만 보관)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="legal-callout is-leaf">
          <span className="ic-emoji" aria-hidden="true">🌱</span>
          <span>
            서비스는 이름·전화번호·이메일·주소 같은 계정 정보를 수집하지 않으며, 광고 식별자·위치 정보·연락처를 수집하지 않습니다.
          </span>
        </div>
      </section>

      <section className="legal-card is-peach">
        <h2>
          <span className="num">3</span>기기 메모리에서만 처리하는 정보 (서버 저장 없음)
        </h2>
        <p>
          <strong>대변·피부발진 사진 상태 점검</strong> 기능은 이용자가 기저귀 패널 또는 병원·체온 패널에서 사진을 촬영(또는 선택)해 상태를 살펴보는 보조 기능입니다.
        </p>
        <ul>
          <li>이 기능에서 촬영·선택한 사진은 <strong>서버로 전송되거나 저장되지 않으며, 이용자의 기기 메모리에서만 처리</strong>됩니다.</li>
          <li>화면을 닫거나 앱을 종료하면 해당 사진은 즉시 사라지고, 운영자나 다른 가족 구성원도 볼 수 없습니다.</li>
          <li>사진 촬영·선택을 위해 기기의 카메라 또는 사진 접근 권한을 요청할 수 있으며, 권한은 이용자가 거부해도 다른 기능은 그대로 사용할 수 있습니다.</li>
        </ul>
        <div className="legal-callout is-warn">
          <span className="ic-emoji" aria-hidden="true">🩺</span>
          <span>
            사진 상태 점검 결과는 참고용 보조 정보이며 의학적 진단이 아닙니다. 아이의 상태가 걱정될 때는 가장 정확한 소아과 의사의 진료를 받아 주세요.
          </span>
        </div>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">4</span>개인정보의 처리 목적
        </h2>
        <ul>
          <li>아이별 수유·수면·기저귀·체온·이유식·예방접종·검진 기록의 저장과 월령 맞춤 안내 제공</li>
          <li>성장컷 사진첩과 D+·월령 배지 같은 성장 기록 기능 제공</li>
          <li>성장도표·예방접종 일정·이유식 단계 추천 등 참고 정보의 계산</li>
          <li>6자리 초대 코드로 연결된 가족 구성원 간 기록·사진의 실시간 동기화</li>
          <li>이용자 문의 응대와 데이터 삭제 요청 처리</li>
        </ul>
        <p>운영자는 위 목적 외로는 정보를 이용하지 않으며, 목적이 바뀌는 경우 사전에 안내하고 필요한 동의를 받습니다.</p>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">5</span>저장 위치와 가족 공유
        </h2>
        <ul>
          <li>
            <strong>기본 저장:</strong> 아이 프로필·육아 기록·설정은 이용자의 기기 내부 저장소(localStorage)에 저장됩니다. 서비스는 이 정보를 운영자의 서버로 자동 전송하지 않습니다.
          </li>
          <li>
            <strong>가족 공간 동기화:</strong> 이용자가 <strong>“공동양육자 초대 → 가족 공간 만들기”</strong>를 눌러 가족 공간을 만든 경우에만, 그 시점의 아이·기록·예방접종·성장컷이 클라우드(Supabase)에 저장되고 6자리 초대 코드로 합류한 가족 구성원과 동기화됩니다.
          </li>
          <li>
            <strong>가족 공간 사진:</strong> 성장컷 사진은 비공개 저장소에 보관되며, 같은 가족 공간에 합류한 구성원만 열람할 수 있습니다.
          </li>
          <li>
            <strong>접근 제어:</strong> 초대 코드를 아는 가족만 가족 공간에 들어올 수 있으므로, 코드를 외부인과 공유하지 않도록 주의해 주세요.
          </li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">6</span>보관 기간 및 파기
        </h2>
        <p>운영자는 개인정보를 처리 목적이 달성되거나 이용자가 삭제를 요청할 때까지 보관하며, 아래 방법으로 언제든 삭제할 수 있습니다.</p>
        <ul>
          <li><strong>기기 내 기록 삭제:</strong> 앱의 각 기록 탭에서 <strong>“이 탭 초기화”</strong>, 폴더 설정에서 <strong>“모든 탭 기록 0으로 비우기”</strong>를 실행하면 해당 기기에 저장된 기록이 즉시 삭제됩니다.</li>
          <li><strong>가족 공간 연결 해제:</strong> 공동양육자 초대 화면에서 <strong>“이 기기에서 가족 연결 해제”</strong>를 실행하면 이 기기와 가족 공간의 연결이 해제됩니다.</li>
          <li><strong>가족 공간 데이터 삭제 요청:</strong> 가족 공간에 저장된 아이 정보·기록·사진 전체의 삭제를 원하시면 아래 문의처로 가족 공간 이름(또는 6자리 초대 코드)과 함께 요청해 주세요. 운영자는 본인 확인 후 <strong>지체 없이, 늦어도 요청일로부터 7일 이내</strong> 해당 데이터를 삭제합니다.</li>
          <li><strong>앱 삭제:</strong> 기기에서 앱을 삭제하면 기기에 저장된 기록·설정·사진 캐시가 함께 삭제됩니다. (가족 공간에 동기화된 데이터는 별도 삭제 요청이 필요합니다.)</li>
          <li>전자적 파일 형태로 보관 중인 정보는 복구할 수 없는 방법으로 삭제합니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">7</span>제3자 제공 · 국외 이전 · 광고
        </h2>
        <ul>
          <li>운영자는 이용자의 정보를 제3자에게 판매하거나 제공하지 않습니다.</li>
          <li>가족 공간 동기화를 위해 클라우드 인프라 서비스(Supabase)와 통신하며, 해당 데이터는 암호화된 통신(HTTPS)으로 전송되어 클라우드 서버에 저장됩니다.</li>
          <li>서비스는 광고·행태 추적·분석 도구(외부 SDK)를 사용하지 않습니다.</li>
          <li>법령에 따라 수사기관 등이 적법한 절차로 요구하는 경우를 제외하고는 외부에 제공하지 않습니다.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">8</span>이용자의 권리와 행사 방법
        </h2>
        <p>이용자는 언제든지 자신이 입력한 정보의 열람·정정·삭제를 할 수 있습니다. 대부분의 기능은 앱 안에서 직접 처리할 수 있습니다.</p>
        <ul>
          <li>아이 이름·생년월일·성별·수유 방식·프로필 사진: 상단 아이 칩의 <strong>연필(✎)</strong> 버튼에서 수정·삭제</li>
          <li>수유·수면·기저귀·체온·이유식·예방접종·검진·성장컷 기록: 각 패널에서 개별 수정·삭제, 또는 탭 초기화</li>
          <li>가족 공간 전체 삭제: 아래 문의처로 요청</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">9</span>아동의 개인정보와 안전 조치
        </h2>
        <ul>
          <li>서비스의 기록 대상은 아이이지만, 계정과 기록 입력은 보호자(이용자)가 직접 합니다. 아동이 직접 가입하거나 이용하는 서비스가 아닙니다.</li>
          <li>운영자는 개인정보 보호를 위해 전송 구간 암호화(HTTPS), 비공개 사진 저장소, 가족 공간 단위 접근 제한 등 필요한 안전 조치를 적용합니다.</li>
          <li>기기 분실·도난이 걱정되면 기기의 잠금 기능을 사용하고, 가족 공간 연결을 해제해 주세요.</li>
        </ul>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">10</span>방침의 변경 및 문의처
        </h2>
        <p>본 방침이 변경되는 경우 적용 일자와 변경 내용을 서비스 내 이 페이지에 게시하여 안내합니다. 중요한 변경이 있을 때에는 시행일 최소 7일 전에 알립니다.</p>
        <p>
          <strong>시행일:</strong> {legalDate()}
        </p>
        <p>
          <strong>문의처:</strong> {LEGAL.operator} ·{" "}
          <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
        </p>
        <div className="legal-contact-row">
          <a className="legal-btn" href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("[애기어때] 개인정보 문의")}`}>
            이메일로 문의하기
          </a>
          <a className="legal-btn is-soft" href="/support">
            고객지원 · 데이터 삭제 안내
          </a>
        </div>
      </section>
    </LegalShell>
  );
}
