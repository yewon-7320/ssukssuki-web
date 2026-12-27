import type { Metadata } from "next";
import LegalShell from "@/app/components/LegalShell";
import { LEGAL, legalDate } from "@/lib/legal";

export const metadata: Metadata = {
  title: "고객지원 · 데이터 삭제 안내 · 애기어때",
  description:
    "애기어때 자주 묻는 질문(가족 공간 합류, 초기화 모드, 아이 추가·수정)과 데이터 삭제 요청 방법, 문의처를 안내합니다.",
  alternates: { canonical: "/support" },
};

export default function SupportPage() {
  return (
    <LegalShell
      eyebrow="HELP & SUPPORT"
      title="고객지원 · 데이터 삭제 안내"
      intro="애기어때를 쓰다가 막히는 부분이나 데이터 삭제가 필요할 때, 여기서 바로 해결하실 수 있게 정리했어요."
      current="/support"
    >
      <section className="legal-card is-mint">
        <h2>
          <span className="num">☎</span>문의하기
        </h2>
        <p>
          앱 이용 중 불편한 점, 오류 제보, 데이터 삭제 요청은 아래 이메일로 보내 주세요. 보통 <strong>영업일 기준 1~3일 이내</strong>에 답변드립니다.
        </p>
        <p>
          <strong>이메일:</strong> <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
          <br />
          <strong>운영:</strong> {LEGAL.operator}
        </p>
        <div className="legal-contact-row">
          <a className="legal-btn" href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("[애기어때] 고객지원 문의")}`}>
            이메일로 문의하기
          </a>
          <a className="legal-btn is-soft" href="#delete">
            데이터 삭제 방법 보기
          </a>
        </div>
      </section>

      <section className="legal-card">
        <h2>
          <span className="num">Q</span>자주 묻는 질문
        </h2>
        <div className="legal-faq">
          <details open>
            <summary>가족 공간에 어떻게 합류하나요? (6자리 초대 코드)</summary>
            <div className="faq-a">
              <p>
                가족 공간을 만든 분이 <strong>하단 “공동양육자 초대”</strong>를 열어 <strong>6자리 초대 코드</strong>와 <strong>초대 문구</strong>를 확인한 뒤 카카오톡 등으로 보내 주세요.
              </p>
              <p>
                합류할 기기에서는 <strong>“공동양육자 초대” → “초대 코드로 합류”</strong>에 6자리 숫자를 입력하고 <strong>“이 가족 공간에 합류”</strong>를 누르면 됩니다. 표시 이름과 역할(엄마·아빠·친정엄마 등)을 적어 두면 가족 화면에 누가 기록했는지 함께 보여요.
              </p>
              <p>합류하면 같은 아이·기록·예방접종·성장컷이 자동으로 동기화되어 함께 볼 수 있습니다. 회원가입이나 비밀번호는 필요 없어요.</p>
            </div>
          </details>

          <details>
            <summary>초대 코드를 잊어버렸어요.</summary>
            <div className="faq-a">
              <p>
                가족 공간을 만든 기기(또는 이미 합류한 기기)에서 <strong>하단 “공동양육자 초대”</strong>를 열면 상단 카드에 <strong>“우리 가족 초대 코드”</strong> 6자리가 표시됩니다.
              </p>
              <p>코드를 확인할 수 있는 기기가 없다면, 가족 공간 이름과 함께 위 이메일로 문의해 주세요.</p>
            </div>
          </details>

          <details>
            <summary>기록을 모두 지우고 내 아이로 새로 시작하고 싶어요. (초기화 모드)</summary>
            <div className="faq-a">
              <p>초기화는 세 가지가 있어요.</p>
              <ul>
                <li>
                  <strong>탭별 초기화:</strong> 수유·수면, 기저귀, 병원·체온, 이유식, 예방접종, 검진, 성장컷 각 탭 상단의 <strong>“이 탭 초기화”</strong> 버튼을 두 번 누르면 그 탭의 기록만 비워져요.
                </li>
                <li>
                  <strong>모든 탭 기록 0으로 비우기:</strong> 하단 <strong>“폴더 설정”</strong> 맨 아래 <strong>“모든 탭 기록 0으로 비우기 (내 아이로 새로 시작)”</strong>를 누르면 7개 기록 탭이 한 번에 비워져요. 아이 이름·생년월일·D-day·폴더 설정은 그대로 남습니다.
                </li>
                <li>
                  <strong>성장컷 샘플 다시 보기:</strong> 성장컷 탭에서 <strong>“샘플 다시 불러오기”</strong>로 예시 사진을 되살릴 수 있어요.
                </li>
              </ul>
              <p>기본 샘플 숫자가 다시 나타나지 않도록 초기화 상태가 기기에 기억돼요.</p>
            </div>
          </details>

          <details>
            <summary>아이를 추가하거나 이름·생년월일을 바꾸고 싶어요.</summary>
            <div className="faq-a">
              <p>
                상단 왼쪽의 아이 칩 옆 <strong>연필(✎)</strong> 버튼을 누르면 아이 이름, 생년월일(출생 예정일), 아이콘·컬러, 프로필 사진, 성별, 수유 방식을 자유롭게 바꿀 수 있어요.
              </p>
              <p>
                새 아이는 <strong>“+ 아이 추가”</strong>로 등록하고, 상단 칩을 눌러 아이를 1탭 전환할 수 있습니다. 생년월일을 바꾸면 생후 일수·예방접종·검진·이유식 D-day·성장컷 D+·“지금 우리 아기” 요약이 자동으로 다시 계산돼요.
              </p>
            </div>
          </details>

          <details>
            <summary>기록이 저장되지 않거나 화면이 이상해요.</summary>
            <div className="faq-a">
              <p>
                기록은 기본적으로 이 기기의 앱 안에 저장돼요. 브라우저나 앱을 새로고침한 뒤에도 같다면, 아래 내용을 적어 위 이메일로 보내 주세요.
              </p>
              <ul>
                <li>사용 중인 기기와 운영체제(iPhone / Android 버전)</li>
                <li>어느 탭에서 어떤 동작을 했을 때인지</li>
                <li>가능하면 화면 스크린샷</li>
              </ul>
            </div>
          </details>

          <details>
            <summary>대변·피부발진 사진은 어디에 저장되나요?</summary>
            <div className="faq-a">
              <p>
                대변·피부발진 사진 점검에 사용한 사진은 <strong>서버로 전송하거나 저장하지 않고, 기기 메모리에서만 처리</strong>됩니다. 화면을 닫으면 바로 사라지고 다른 사람은 볼 수 없어요.
              </p>
              <p>
                결과는 참고용 보조 정보일 뿐 진단이 아니에요. 걱정되는 증상은 소아과 의사의 진료를 받아 주세요. 자세한 내용은 <a href="/privacy">개인정보처리방침</a>을 확인해 주세요.
              </p>
            </div>
          </details>
        </div>
      </section>

      <section className="legal-card is-peach" id="delete">
        <h2>
          <span className="num">🗑</span>데이터 삭제 요청 방법
        </h2>
        <p>
          애기어때는 <strong>계정이 없는 앱</strong>이라, 데이터가 <strong>기기 내부 저장소</strong>와(가족 공간을 만든 경우) <strong>클라우드 가족 공간</strong> 두 곳에 나뉘어 있어요. 원하는 범위만큼 아래 순서로 삭제하실 수 있습니다.
        </p>

        <h3>① 이 기기에 저장된 기록·설정 삭제 (앱 안에서 바로)</h3>
        <div className="legal-steps">
          <div className="legal-step">
            <span className="step-no">1</span>
            <span>
              <b>탭별로 지우기:</b> 각 기록 탭 상단의 <b>“이 탭 초기화”</b>를 두 번 누르면 수유·수면 / 기저귀 / 병원·체온 / 이유식 / 예방접종 / 검진 / 성장컷 기록이 즉시 비워져요.
            </span>
          </div>
          <div className="legal-step">
            <span className="step-no">2</span>
            <span>
              <b>한 번에 지우기:</b> 하단 <b>“폴더 설정”</b> → 맨 아래 <b>“모든 탭 기록 0으로 비우기”</b>를 두 번 누르면 모든 기록 탭이 비워져요. (아이 이름·생년월일·폴더 설정은 남고, 아이 정보는 ✎ 버튼에서 직접 수정·삭제)
            </span>
          </div>
          <div className="legal-step">
            <span className="step-no">3</span>
            <span>
              <b>앱 삭제:</b> 기기에서 애기어때 앱을 삭제하면 기기에 저장된 기록·설정·사진 캐시가 함께 삭제돼요.
            </span>
          </div>
        </div>

        <h3>② 가족 공간(클라우드) 데이터 삭제</h3>
        <div className="legal-steps">
          <div className="legal-step">
            <span className="step-no">1</span>
            <span>
              <b>이 기기에서 연결 해제:</b> <b>“공동양육자 초대”</b> 화면 맨 아래 <b>“이 기기에서 가족 연결 해제”</b>를 두 번 누르면 이 기기와 가족 공간의 연결이 해제돼요.
            </span>
          </div>
          <div className="legal-step">
            <span className="step-no">2</span>
            <span>
              <b>가족 공간 데이터 전체 삭제 요청:</b> 가족 공간에 저장된 아이 프로필·육아 기록·성장컷 사진·구성원 정보를 모두 삭제하려면{" "}
              <a href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("[애기어때] 가족 공간 데이터 삭제 요청")}&body=${encodeURIComponent("· 가족 공간 이름(또는 6자리 초대 코드):\n· 삭제를 원하는 범위(전체 / 특정 아이):\n· 요청 사유(선택):\n")}`}>
                {LEGAL.contactEmail}
              </a>
              로 <b>가족 공간 이름 또는 6자리 초대 코드</b>를 적어 보내 주세요. 본인 확인 후 <b>지체 없이, 늦어도 요청일로부터 7일 이내</b>에 삭제하고 결과를 회신드려요.
            </span>
          </div>
          <div className="legal-step">
            <span className="step-no">3</span>
            <span>
              <b>삭제되는 항목:</b> 가족 공간 이름, 구성원 표시 이름·역할·합류 시각, 아이 프로필, 수유·수면·기저귀·체온·해열제·이유식·예방접종·검진 기록, 성장컷 사진 및 메모·태그.
            </span>
          </div>
        </div>

        <div className="legal-callout">
          <span className="ic-emoji" aria-hidden="true">🔒</span>
          <span>
            대변·피부발진 사진 점검에 사용한 사진은 기기 메모리에서만 처리되어 서버에 저장되지 않으므로, 별도로 삭제할 서버 데이터가 없습니다. 자세한 처리 기준은{" "}
            <a href="/privacy">개인정보처리방침</a>을 참고해 주세요.
          </span>
        </div>
      </section>

      <section className="legal-card is-lilac">
        <h2>
          <span className="num">i</span>앱 정보
        </h2>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <tbody>
              <tr>
                <th>앱 이름</th>
                <td>{LEGAL.appNameFull}</td>
              </tr>
              <tr>
                <th>패키지명</th>
                <td>{LEGAL.packageId}</td>
              </tr>
              <tr>
                <th>웹 버전</th>
                <td>
                  <a href={LEGAL.siteUrl}>{LEGAL.siteUrl.replace("https://", "")}</a>
                </td>
              </tr>
              <tr>
                <th>운영</th>
                <td>{LEGAL.operator}</td>
              </tr>
              <tr>
                <th>문의</th>
                <td>
                  <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
                </td>
              </tr>
              <tr>
                <th>시행일</th>
                <td>{legalDate()}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 10 }}>
          <a href="/terms">이용약관 및 의료 면책</a> · <a href="/privacy">개인정보처리방침</a>
        </p>
      </section>
    </LegalShell>
  );
}
