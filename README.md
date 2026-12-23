# 애기어때 · 올인원 육아 홈보드 (ssukssuki-web)

수유·수면·기저귀·이유식·병원·필수예방접종 37종·트렌드 쇼핑·성장컷·SNS 스튜디오·사운드&동화 49곡·엄마 커뮤니티를 **한 화면(100dvh, 스크롤 0) 오브제 보드**에 담고, **6자리 초대 코드**로 아빠·친정엄마와 실시간 동기화하는 상용 웹앱(PWA)입니다.

- 미니앱 `mini-apps/baby-homeboard`의 10타일 홈보드, 72:28 포커스 연동 가변 분할 패널, 6종 무드 테마, 새벽 수유 저조도 나이트 모드, 연년생 다자녀 전환, 37종 질병관리청 국가필수예방접종, 49곡 사운드&동화, 성장컷 업로드 확인·삭제 모달, SNS 스튜디오, 엄마 커뮤니티를 그대로 이식했습니다.
- **아이폰 홈화면 설치(PWA)** · 링크 공유 · 오프라인 앱 쉘 · safe-area(노치/홈 인디케이터) 대응.
- Supabase 환경변수가 없어도 **서버 메모리 데모 저장소**로 가족 코드 생성·합류·동기화·커뮤니티·예방접종·성장컷이 모두 동작하며, Supabase를 연결하면 즉시 실DB + 비공개 Storage로 전환됩니다.

## 1. 빠른 시작

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # tsc --noEmit
npm run build      # next build
npm run start      # production
```

`.env.example`을 `.env.local`로 복사해 값을 채웁니다. **비워 두면 로컬 데모 모드**로 바로 동작합니다.

```env
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=          # 선택 — 없으면 스마트 코치 엔진이 즉시 응답
GEMINI_API_KEY=          # 선택 — OPENAI 대신 사용 가능
NEXT_PUBLIC_SITE_URL=https://ssukssuki-web.vercel.app
NEXT_PUBLIC_DREAMWORKSHOP_URL=https://dreamworkshop-web.vercel.app/preview
```

## 2. Supabase 실DB 연결

1. Supabase 프로젝트를 만들고 **SQL Editor**에서 [`supabase/schema.sql`](supabase/schema.sql) 전체를 실행합니다.
   - 테이블: `families`, `family_members`, `children`, `care_logs`, `vaccinations`, `growth_photos`, `community_posts`, `community_comments`
   - 비공개 버킷: `growth-photos` (서버가 발급하는 1시간 서명 URL로만 열람)
   - RLS 활성화 + **`service_role` 권한을 SQL 안에 미리 부여**해 `permission denied` 오류를 방지합니다.
2. Vercel(또는 `.env.local`)에 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`를 넣고 재배포합니다.
   - `SUPABASE_SERVICE_ROLE_KEY`는 서버 전용입니다. 절대 `NEXT_PUBLIC_` 접두사를 붙이지 마세요.

### 가족 공간 동작 방식
- 홈보드 히어로 타일의 **공동양육자 초대** 배지를 누르면 가족 공간 모달이 열립니다.
- **새 가족 공간 만들기**: 지금 기기의 아이·기록·예방접종을 묶어 업로드하고 6자리 코드를 발급합니다.
- **초대 코드로 합류**: 받은 6자리 코드를 입력하면 같은 가족 공간에 들어가고, 아이·기록·예방접종·성장컷·커뮤니티가 내려옵니다.
- 같은 가족 기기끼리 **10초마다 폴링**(탭이 보일 때)으로 자동 동기화하며, 탭으로 돌아오면 즉시 한 번 맞춥니다.
- 초대 문구/코드 복사, 카카오톡 미리보기, 이 기기에서 연결 해제를 지원합니다.

## 3. 실제 AI 코치 `/api/coach`

- 요청: 아이 이름·월령, 오늘 기록(분유·모유·수면·기저귀·이유식·해열제), 체온, 예방접종 현황, 최근 로그, 최근 대화
- `OPENAI_API_KEY` 또는 `GEMINI_API_KEY`가 있으면 실제 LLM이 자연스럽게 답합니다.
- 키가 없거나 호출이 실패하면 **스마트 코치 엔진**(26개 육아 백과 + 15개 오늘의 한 줄 + 월령·기록 맞춤 답변)이 즉시 응답합니다.
- 응급 신호(생후 3개월 미만 38°C 이상, 호흡곤란, 경련, 축 처짐 등)는 항상 별도 경고로 함께 안내합니다.

## 4. 1번 `퐁퐁이`(꿈결공방) 0원 무료 캐릭터 체험 원터치 연동

애기어때는 **누구나 무료로 쓰는 올인원 육아 보드(PWA)** 이고, 퐁퐁이(꿈결공방)는 **0원 무료 캐릭터 체험 → 9,900원~ 올모션 동화 영화** 퍼널로 연결됩니다.

- **아이 이름·월령 자동 전달**: 현재 선택된 아이(첫째/둘째)의 이름과 월령(개월)이 `https://dreamworkshop-web.vercel.app/preview?name={아이이름}&age={개월}&from=ssukssuki` 로 자동으로 넘어갑니다.
  - 신생아(생후 42일) → `age=1`, 이유식(생후 6개월) → `age=6`, 유아기(생후 13개월) → `age=13`
- **0원 체험 기본 + 9,900원 미니 동화 선택**:
  - 사운드&동화(story) 탭의 **퐁퐁이 카드**: `0원 무료 캐릭터 체험 → 9,900원~ 올모션 동화 영화` · `OO이 무료 캐릭터 포스터(0원) 바로 만들기` + `9,900원 미니 동화 바로 주문` (`/order?package=mini_movie`)
  - 성장컷 탭 상단 카드 & **성장컷 업로드 모달**: `이 모습으로 퐁퐁이 동화 포스터 0원 체험해 볼까요?` 원터치 버튼
  - 엄마 커뮤니티의 퐁퐁이 후기 카드, 기념일(D+50/100/첫 돌) 카드, 홈보드 하단 링크도 같은 퍼널로 연결됩니다.
- **퐁퐁이 무료 체험 모달**: 카드의 `다른 아이로 체험하기`를 누르면 첫째/둘째 아이를 골라 이름·월령을 바꿔가며 0원 체험 또는 9,900원 미니 동화 주문으로 바로 이동할 수 있습니다.
- 무료 PWA 기능(수유·배변·이유식·예방접종·성장컷·사운드·AI 코치·가족 공유)은 그대로이며, 퐁퐁이 링크는 모두 새 창으로 열립니다.

## 5. PWA · 아이폰 홈화면 설치

- `public/manifest.json`: `name: "애기어때 · 올인원 육아 홈보드"`, `display: "standalone"`, `start_url: "/"`
- `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-touch-icon`, `viewport-fit=cover` 및 CSS `env(safe-area-inset-*)` 적용
- `public/sw.js`: 앱 쉘 + 이미지 + 사운드 런타임 캐시 (API는 네트워크 우선)
- **아이폰 Safari**에서 링크를 열고 **공유 → 홈 화면에 추가**를 누르면 앱처럼 전체 화면으로 실행됩니다.

## 6. API 목록

| 경로 | 메서드 | 역할 |
| --- | --- | --- |
| `/api/family` | `GET ?code=123456` | 가족 스냅샷(구성원·아이·기록·예방접종·사진 서명 URL·커뮤니티) |
| `/api/family` | `POST {action:"create"|"join", ...}` | 가족 공간 생성(6자리 코드) / 코드로 합류 |
| `/api/children` | `POST {action:"upsert"|"delete", ...}` | 연년생 아이 추가·수정·삭제 |
| `/api/logs` | `POST {action:"upsert"|"delete", ...}` | 수유·수면·기저귀·이유식·체온·병원 기록 |
| `/api/vaccinations` | `POST {action:"upsert"|"delete", ...}` | 37종 예방접종 완료·접종일 |
| `/api/photos` | `POST {action:"upload"|"delete", ...}` | 성장컷 업로드(Storage) · 삭제 |
| `/api/community` | `GET ?code=`, `POST {action:"post"|"comment"|"like", ...}` | 엄마 커뮤니티 글·댓글·공감 |
| `/api/coach` | `GET`, `POST` | AI 코치 상태 / 질문 답변(LLM 또는 스마트 엔진) |

## 7. 프로젝트 구조

```
ssukssuki-web/
├─ public/
│  ├─ board.js              # 미니앱 런타임 이식 + 클라우드/코치/퐁퐁이 0원 체험 원터치 연동 패치
│  ├─ ssukssuki-cloud.js    # 가족 공간·6자리 코드·10초 동기화·AI 코치 브리지
│  ├─ manifest.json · sw.js · icons/ · audio/(49곡) · assets/(이미지)
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx         # PWA 메타 · 테마 부팅 스크립트 · 폰트
│  │  ├─ page.tsx · components/SsukssukiApp.tsx · components/PwaRegister.tsx
│  │  ├─ board.css          # 미니앱 6테마·나이트 모드·오브제 보드 스타일 + 가족 공간 UI
│  │  └─ api/               # family · children · logs · vaccinations · photos · community · coach
│  └─ lib/
│     ├─ family-store.ts    # Supabase/메모리 저장소 자동 선택 · 스냅샷 · 검증
│     ├─ coach-engine.ts · coach-data.ts  # AI 코치 엔진 · 26개 백과 · 15개 한 줄
│     ├─ board-markup.ts    # 홈보드 DOM 이식
│     └─ supabase.ts · types.ts · api.ts
├─ supabase/schema.sql
└─ docs/qa/                 # Playwright QA 스크린샷
```

## 8. 검증 결과 (2026-12-21)

- `npx tsc --noEmit` **0 errors**
- `npm run build` 성공 (Next.js 15 App Router)
- Playwright E2E **67/67 통과**
  - `360×660`, `390×844`, `1280×900`: 10타일 모두 뷰포트 안(잘림 0), 페이지/보드 스크롤 0, 가로 넘침 0, 콘솔 에러 0
  - 6테마·새벽 모드, 연년생 전환, 월령 단계 전환, 10타일 패널 열기, 72:28 포커스 분할
  - PWA manifest·apple meta·viewport-fit=cover, 퐁퐁이 3개 링크 실주소 확인
  - AI 코치 UI 답변 + `/api/coach` 스마트 엔진 응답
  - 가족 코드 생성 → 다른 기기(새 브라우저 컨텍스트) 코드 합류 → 10초 폴링으로 새 기록 자동 반영
  - 수유 기록·예방접종 체크·성장컷 업로드·커뮤니티 글/댓글/공감 DB 저장 확인
- QA 스크린샷: [`docs/qa/`](docs/qa/)
