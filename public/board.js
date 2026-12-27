(function () {
  'use strict';

  /* =========================================================
     Helpers
     ========================================================= */
  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function lsGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
      if (!window.__sssHydrating && window.SsukssukiCloud && window.SsukssukiCloud.onSet) {
        try { window.SsukssukiCloud.onSet(key, String(value)); } catch (e) { /* ignore */ }
      }
      return true;
    } catch (e) { return false; }
  }
  function lsRemove(key) {
    try {
      window.localStorage.removeItem(key);
      if (!window.__sssHydrating && window.SsukssukiCloud && window.SsukssukiCloud.onRemove) {
        try { window.SsukssukiCloud.onRemove(key); } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
  }
  function lsKeys() { try { return Object.keys(window.localStorage); } catch (e) { return []; } }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { window.sessionStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } }

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  /* ---------- Saved keys (one key per thing the user changes) ---------- */
  const K = {
    name: 'bh_name',
    stage: 'bh_stage',
    theme: 'bh_theme',
    mode: 'bh_color_mode',
    logPrefix: 'bh_log_',
    sleepStart: 'bh_sleep_start',
    feedTimer: 'bh_feed_timer',
    tempLast: 'bh_temp_last',
    medAt: 'bh_med_at',
    medClass: 'bh_med_class',
    medDosePrefix: 'bh_med_dose_',
    foodPrefix: 'bh_food_',
    mealPrefix: 'bh_meal_',
    allergyPrefix: 'bh_allergy_',
    readyPrefix: 'bh_ready_',
    photoPrefix: 'bh_photo_',
    cartPrefix: 'bh_cart_',
    lastShare: 'bh_last_share',
    snsTpl: 'bh_sns_template',
    snsRatio: 'bh_sns_ratio',
    snsGrain: 'bh_sns_grain',
    snsDday: 'bh_sns_dday',
    snsMark: 'bh_sns_watermark',
    snsTone: 'bh_sns_tone',
    snsSaved: 'bh_sns_last_save',
    children: 'bh_children',
    activeChild: 'bh_active_child',
    soundVol: 'bh_sound_vol',
    soundFavs: 'bh_sound_favs',
    soundMode: 'bh_sound_mode',
    commPosts: 'bh_comm_posts',
    commLikePrefix: 'bh_comm_like_',
    commCmtPrefix: 'bh_comm_cmt_',
    night: 'bh_night_mode',
    coparentPrefix: 'bh_coparent_',
    vaxPrefix: 'bh_vax_',
    feedHidden: 'bh_feed_hidden',
    feedLast: 'bh_feed_last_',
    dayHistory: 'bh_day_history',
    devPrefix: 'bh_dev_'
  };

  const prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  /* ---------- Time helpers ---------- */
  function startOfToday(now) {
    const d = new Date(now || Date.now());
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function todayAt(h, m, now) {
    const d = new Date(now || Date.now());
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(ts) {
    const d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtElapsed(ms) {
    const m = Math.max(0, Math.floor(ms / 60000));
    if (m < 1) return '1분 미만';
    if (m < 60) return m + '분';
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return mm ? h + '시간 ' + mm + '분' : h + '시간';
    const d = Math.floor(h / 24), hh = h % 24;
    return hh ? d + '일 ' + hh + '시간' : d + '일';
  }
  function fmtDur(min) {
    min = Math.max(0, Math.round(min));
    if (min < 60) return min + '분';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? h + '시간 ' + m + '분' : h + '시간';
  }
  function fmtFeedShort(ms) {
    if (ms < 60000) return '방금';
    const m = Math.floor(ms / 60000);
    if (m < 60) return m + '분';
    const h = Math.floor(m / 60), mm = m % 60;
    return h + 'h' + (mm ? ' ' + mm + 'm' : '');
  }
  function fmtTimer(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return h ? h + ':' + pad2(m) + ':' + pad2(ss) : pad2(m) + ':' + pad2(ss);
  }
  function fmtWon(n) { return Number(n).toLocaleString('ko-KR') + '원'; }

  /* =========================================================
     Static data
     ========================================================= */
  const STAGES = {
    newborn: { id: 'newborn', tab: '신생아 · 42일', ageLine: '생후 42일', ageTag: '생후 42일 맞춤', days: 42 },
    solids: { id: 'solids', tab: '이유식기 · 6개월', ageLine: '생후 6개월', ageTag: '생후 6개월 맞춤', days: 180 },
    toddler: { id: 'toddler', tab: '유아기 · 13개월', ageLine: '생후 13개월', ageTag: '생후 13개월 맞춤', days: 407 }
  };
  function snsAgeHashtag(stage) {
    return stage === 'solids' ? '#생후6개월' : (stage === 'toddler' ? '#생후13개월' : '#생후42일');
  }

  /* ---------- 생년월일 → 실제 생후 일수 ----------
     아이 생년월일이 있으면 오늘 기준 실제 일수로 계산한다(출생 예정일이면 음수).
     없으면 기존처럼 월령 단계 기본값(42·180·407일)을 쓴다. */
  function parseBirthYmd(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const dt = new Date(y, mo - 1, d, 12, 0, 0);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt.getTime();
  }
  function validYmdStr(s) {
    const b = parseBirthYmd(s);
    if (b == null) return '';
    const d = new Date(b);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function daysSinceBirth(birthDate, now) {
    const b = parseBirthYmd(birthDate);
    if (b == null) return null;
    const today = new Date(now == null ? Date.now() : now);
    today.setHours(0, 0, 0, 0);
    const bd = new Date(b);
    bd.setHours(0, 0, 0, 0);
    return Math.round((today.getTime() - bd.getTime()) / 86400000);
  }
  /* 생후 일수 → 개월수 (30일 = 1개월 · 30일 미만은 신생아)
     예: 42일 → 1개월, 182일 → 6개월, 400일 → 13개월, 29일 → 신생아 */
  function ageMonthsFromDays(days) {
    const d = Number(days) || 0;
    if (d < 30) return 0;
    return Math.floor(d / 30);
  }
  function ageMonthsText(days) {
    const d = Number(days) || 0;
    if (d < 0) return '출산 전';
    const m = ageMonthsFromDays(d);
    return m < 1 ? '신생아' : m + '개월';
  }
  function ageWordText(days) {
    const d = Math.max(0, Number(days) || 0);
    const m = ageMonthsFromDays(d);
    return m < 1 ? '생후 1개월 미만' : '생후 ' + m + '개월';
  }
  /* 생후 일수에 맞는 권장 단계 — 신생아 0~5개월 / 이유식 6~12개월 / 유아기 13개월+ */
  function stageFromAgeDays(days) {
    const d = Number(days) || 0;
    if (d < 180) return 'newborn';
    if (d < 390) return 'solids';
    return 'toddler';
  }
  /* 활성 아이의 생후 일수 (음수면 출생 예정일) */
  function ageDaysFor(stage) {
    const c = activeChild();
    if (c) {
      const d = daysSinceBirth(c.birthDate);
      if (d != null) return d;
    }
    return (STAGES[stage] || STAGES.newborn).days;
  }
  function ageDaysText(stage) {
    const d = ageDaysFor(stage);
    if (d < 0) return '출산까지 D-' + (-d);
    return '생후 ' + d + '일';
  }
  function ageLineText(stage) {
    const d = ageDaysFor(stage);
    if (d < 0) return '출산까지 D-' + (-d);
    return '생후 ' + d + '일 · ' + ageMonthsText(d);
  }
  function ageCtxText(stage) {
    const d = ageDaysFor(stage);
    if (d < 0) return '출산까지 D-' + (-d);
    return '생후 ' + d + '일 (' + ageMonthsText(d) + ')';
  }
  function ageTagFor(stage) {
    const d = ageDaysFor(stage);
    if (d < 0) return '출산 전 맞춤';
    return '생후 ' + d + '일 맞춤';
  }

  const WIDGETS = {
    feed: { name: '수유·수면', tone: 'sage', icon: 'ci-feed', title: '수유·수면 기록' },
    diaper: { name: '기저귀', tone: 'butter', icon: 'ci-diaper', title: '기저귀 기록' },
    food: { name: '이유식', tone: 'peach', icon: 'ci-food', title: '오늘의 이유식' },
    hospital: { name: '병원·체온', tone: 'sky', icon: 'ci-hospital', title: '체온·해열제 기록' },
    shopping: { name: '트렌드 픽', tone: 'rose', icon: 'i-bag', title: '요즘 엄마 픽 · 트렌드 쇼핑' },
    photo: { name: '성장컷', tone: 'plum', icon: 'ci-photo', title: '오늘의 무드 · 성장컷' },
    sns: { name: 'SNS 스튜디오', tone: 'plum', icon: 'i-share', title: 'SNS 스튜디오' },
    sound: { name: '사운드 & 동화', tone: 'sky', icon: 'ci-sound', title: '사운드 & 동화' },
    community: { name: '엄마 커뮤니티', tone: 'rose', icon: 'i-chat', title: '엄마 커뮤니티' },
    vaccine: { name: '필수예방접종', tone: 'sage', icon: 'ci-vaccine', title: '필수 국가예방접종' },
    checkup: { name: '영유아·치아검진', tone: 'sage', icon: 'ci-checkup', title: '영유아 건강검진 · 구강검진' }
  };

  /* Widget priority by baby stage — 8 핵심 육아 타일
     기본 순서 = 실제 하루 사용 빈도순: 수유·수면(히어로) > 기저귀 > 병원·체온 > 성장컷 > 사운드 & 동화 > 이유식 > 필수예방접종 > 영유아·치아검진.
     이유식·유아기 단계는 해당 월령 히어로(food)가 맨 위로 오고, 나머지는 같은 빈도순을 따른다. */
  const ORDER = {
    newborn: ['feed', 'diaper', 'hospital', 'photo', 'sound', 'food', 'vaccine', 'checkup'],
    solids: ['food', 'feed', 'diaper', 'hospital', 'photo', 'sound', 'vaccine', 'checkup'],
    toddler: ['food', 'feed', 'diaper', 'hospital', 'photo', 'sound', 'vaccine', 'checkup']
  };
  /* 옛 기본 순서(빈도순 개편 전) — localStorage에 이 값 그대로 저장된 기존 사용자는 새 기본 순서로 자동 이전 */
  const LEGACY_DEFAULT_MOVABLE = ['vaccine', 'checkup', 'diaper', 'hospital', 'food', 'photo', 'sound'];

  const FOODS = [
    { id: 'rice', name: '쌀미음', short: '쌀미음', time: '10:30', note: '10배죽 30ml' },
    { id: 'zucchini', name: '애호박 미음', short: '애호박', time: '13:00', note: '애호박 1숟갈 + 쌀미음' },
    { id: 'apple', name: '사과 퓨레', short: '사과', time: '17:30', note: '간식 20g' }
  ];
  const ALLERGY_DEFAULT = {
    rice: { status: 'pass', days: 3 },
    zucchini: { status: 'testing', days: 1 },
    apple: { status: 'idle', days: 0 }
  };
  const READY_SIGNS = [
    { id: 'neck', text: '목을 가누고 고개를 들 수 있어요' },
    { id: 'curious', text: '어른이 먹는 걸 보고 관심을 보여요' },
    { id: 'spoon', text: '숟가락을 혀로 밀어내지 않아요' }
  ];

  /* ---------- 🏥 주변 소아과 · 치과 (실제 데이터 · /api/clinics) ---------- */
  // 샘플 병원·예약 요청은 제거했다. 병원·체온 패널의 '주변 소아과', 필수예방접종 패널의
  // '근처 예방접종 소아과', 영유아·치아검진 패널의 '근처 검진 병원(소아과·치과)'은
  // /api/clinics에서 건강보험심사평가원(HIRA) 전국 병의원 현황 + E-Gen 달빛어린이병원 실제 데이터를 받아 보여 준다.
  const CLINIC_DEFAULT_Q = '달빛';
  const CLINIC_QUICK = ['달빛', '강남', '분당', '해운대', '제주'];
  const CLINIC_QUICK_TAB = ['강남', '분당', '해운대', '제주'];
  function newClinicState() {
    return {
      mode: 'idle',      // 'idle' | 'night' | 'search' | 'nearby'
      q: '',
      draft: '',
      origin: null,      // { lat, lng } — 마지막으로 확인한 내 위치
      items: [],
      total: 0,
      nightCount: 0,
      loading: false,
      message: '',
      seq: 0,
      loaded: false,
      kind: 'pediatric'  // 'pediatric' | 'dental' (영유아·치아검진 탭에서만 전환)
    };
  }
  const clinicState = newClinicState();      // 병원·체온 — 주변 소아과
  const vaxClinicState = newClinicState();   // 필수예방접종 — 근처 예방접종 소아과
  const chkClinicState = newClinicState();   // 영유아·치아검진 — 근처 검진 병원(소아과 ↔ 치과)
  const CLINIC_CTX = {
    hospital: { state: clinicState, id: 'clinic', actCtx: '', quick: CLINIC_QUICK, fixedKind: 'pediatric' },
    vax: { state: vaxClinicState, id: 'vaxClinic', actCtx: 'vax', quick: CLINIC_QUICK_TAB, fixedKind: 'pediatric' },
    chk: { state: chkClinicState, id: 'chkClinic', actCtx: 'chk', quick: CLINIC_QUICK_TAB, fixedKind: '' }
  };

  const SHOP = {
    newborn: [
      {
        id: 'nursery', name: '감성 육아용품', sub: '스와들 · 모빌 · 수유등',
        reason: '요즘 엄마들이 인스타에 저장해 두는 신생아 감성템이에요. 모로반사를 잡아 주는 스와들, 흑백 자작나무 모빌, 은은한 수유등으로 밤 육아의 무드를 바꿔 보세요.',
        items: [
          { sku: 'nb-swaddle', name: '버터플라이 스와들 스카프', spec: '모로반사 진정 · 0~3개월', price: 32900, tag: '#인스타인기', why: '밤 수면 루틴의 첫 단추' },
          { sku: 'nb-mobile', name: '흑백 자작나무 모빌', spec: '시각 자극 · 원목 수제', price: 24900, tag: '#감성육아', why: '누워 있는 시간이 긴 42일, 시선 자극' },
          { sku: 'nb-light', name: '무드 수유등 (호박 조명)', spec: '무단계 밝기 · 충전식', price: 19900, tag: '#감성육아', why: '밤중 수유를 방해하지 않는 따뜻한 빛' }
        ]
      },
      {
        id: 'daily', name: '매일 쓰는 국민템', sub: '기저귀 · 물티슈 · 체온계',
        reason: '하루 8~10번 쓰는 소모품과 체온계는 검증된 국민템으로 챙겨요. 배꼽 홈이 있는 신생아 기저귀와 1초 체온계면 밤 육아가 한결 수월해요.',
        items: [
          { sku: 'nb-diaper', name: '코튼 신생아 기저귀 246매', spec: '배꼽 홈 · 1~5kg', price: 32900, tag: '#국민템', why: '하루 8~10회 갈면 약 3주분' },
          { sku: 'nb-wipes', name: '엠보싱 물티슈 10팩', spec: '100매 × 10팩', price: 12900, tag: '#국민템', why: '매일 쓰는 소모품이라 넉넉히' },
          { sku: 'thermo', name: '비접촉 적외선 체온계', spec: '1초 측정 · 0.1°C', price: 45900, tag: '#국민템', why: '잠든 아기를 깨우지 않고 1초 측정' }
        ]
      },
      {
        id: 'formula', name: '분유·수유용품', sub: '1단계 분유 · 젖병',
        reason: '120ml씩 하루 6~7회 먹는 시기예요. 1단계 분유 두 캔이면 약 10일분, 세척할 여분 젖병 두 개가 있으면 밤 수유가 한결 수월해요.',
        items: [
          { sku: 'nb-formula', name: '1단계 분유 800g × 2캔', spec: '신생아용 1단계', price: 43800, tag: '#국민템', why: '120ml씩 하루 6~7회면 약 10일분' },
          { sku: 'nb-bottle', name: '유리 젖병 160ml 2개 + 젖꼭지 S', spec: '신생아 유속', price: 18900, tag: '#감성육아', why: '수유 후 세척할 여분 젖병' }
        ]
      }
    ],
    solids: [
      {
        id: 'foodkit', name: '이유식 마스터기·식판', sub: '마스터기 · 실리콘 흡착식판',
        reason: '초기 이유식은 10배죽부터 시작해요. 요즘 엄마들은 마스터기로 큐브를 만들고, 실리콘 흡착식판에 담아 자기주도 식사를 준비해요.',
        items: [
          { sku: 's-foodmaker', name: '이유식 마스터기 + 용기 세트', spec: '찜 · 갈기 · 큐브 12구', price: 89000, tag: '#국민템', why: '초기 10배죽부터 큐브 저장까지 한 번에' },
          { sku: 's-plate', name: '실리콘 흡착식판 + 스푼', spec: '흡착력 강한 실리콘 · 6개월+', price: 22900, tag: '#감성육아', why: '손으로 쓸어도 잘 안 엎어져요' },
          { sku: 's-cube', name: '이유식 큐브 12구', spec: '개별 뚜껑', price: 7900, tag: '#국민템', why: '3일치씩 소분해 두기 좋아요' }
        ]
      },
      {
        id: 'daily', name: '매일 쓰는 국민템', sub: '기저귀 3단계 · 물티슈 · 체온계',
        reason: '6개월 아기는 뒤집고 기어 다니며 활동량이 확 늘어요. 입히기 쉬운 팬티형 3단계와 1초 체온계를 챙겨요.',
        items: [
          { sku: 's-diaper', name: '3단계 팬티형 기저귀 176매', spec: '7~10kg · 팬티형', price: 36500, tag: '#국민템', why: '뒤집고 기기 시작하는 6개월엔 팬티형' },
          { sku: 's-wipes', name: '엠보싱 물티슈 10팩', spec: '100매 × 10팩', price: 12900, tag: '#국민템', why: '이유식 묻은 입·손에 자주 사용' },
          { sku: 'thermo', name: '비접촉 적외선 체온계', spec: '1초 측정 · 0.1°C', price: 45900, tag: '#국민템', why: '잠든 아기를 깨우지 않고 1초 측정' }
        ]
      },
      {
        id: 'sleep', name: '감성 수면·놀이', sub: '모빌 · 세정제 · 소독기',
        reason: '앉아서 노는 시간이 늘고 이유식 용기까지 생기는 시기예요. 촉감 원목 모빌과 무향 세정제, UV 소독기로 하루를 정돈해요.',
        items: [
          { sku: 's-mobile', name: '원목 촉감 모빌 · 가랜드', spec: '6~12개월 · 원목 수제', price: 27900, tag: '#인스타인기', why: '앉아서 노는 시간이 늘어난 6개월' },
          { sku: 's-cleanser', name: '젖병·이유식 세정제 500ml', spec: '무향', price: 8900, tag: '#국민템', why: '젖병과 이유식 용기 함께 세척' },
          { sku: 's-uv', name: 'UV 젖병 소독기', spec: '대용량', price: 129000, tag: '#국민템', why: '젖병·컵·이유식 용기까지 함께 소독' }
        ]
      }
    ],
    toddler: [
      {
        id: 'meal', name: '유아식 완료기·식기', sub: '유아용 식기 · 간식',
        reason: '돌이 지나면 어른 밥을 조금씩 나눠 먹기 시작해요. 손으로 집어 먹기 좋은 그릇과 무첨가 간식으로 바꿔 주면 식사 시간이 수월해져요.',
        items: [
          { sku: 't-plate', name: '실리콘 흡착 식판 + 유아용 식기 세트', spec: '18개월+ · 5구', price: 25900, tag: '#국민템', why: '어른 밥을 나눠 담기 좋은 5구 식판' },
          { sku: 't-snack', name: '무첨가 유아 간식 세트', spec: '떡뻥 · 과일칩 6종', price: 16900, tag: '#인스타인기', why: '외출 가방에 넣기 좋은 간식' },
          { sku: 't-bib', name: '방수 실리콘 턱받이 2개', spec: '받침 주머니형', price: 11900, tag: '#국민템', why: '음식이 흘러도 받아 주는 턱받이' }
        ]
      },
      {
        id: 'walk', name: '걸음마·유아용품', sub: '걸음마 실내화 · 안전용품',
        reason: '걸음마를 시작하는 12~24개월은 편한 신발과 집 안 안전이 최우선이에요. 발이 편한 실내화와 서랍 잠금장치부터 챙겨 주세요.',
        items: [
          { sku: 't-shoes', name: '유아 걸음마 실내화', spec: '발가락 자유 · 미끄럼방지', price: 29900, tag: '#감성육아', why: '처음 걷는 발에 부드러운 실내화' },
          { sku: 't-lock', name: '서랍·문 안전 잠금장치 10개', spec: '접착식', price: 9900, tag: '#국민템', why: '키 높이가 되는 시기 필수 안전템' },
          { sku: 't-cup', name: '빨대컵 · 연습컵 세트', spec: '200ml · 2개', price: 14900, tag: '#국민템', why: '우유·물을 스스로 마시기 좋은 컵' }
        ]
      }
    ]
  };

  const TAGS = { all: '전체', smile: '웃는얼굴', ootd: 'OOTD', roll: '첫뒤집기', afterfeed: '수유 후' };
  const TAG_ORDER = ['smile', 'ootd', 'roll', 'afterfeed'];

  /* ---------- 🆕 공동양육자 · 골든타임 · 말로 기록 ---------- */
  const COPARENTS = [
    { id: 'dad', name: '아빠', short: '아', roleDefault: 'co', status: '방금 확인' },
    { id: 'gma', name: '친정엄마', short: '친', roleDefault: 'view', status: '5분 전 확인' }
  ];
  const CP_ROLES = {
    co: { label: '함께 기록', desc: '수유·수면·기저귀를 같이 기록하고 실시간으로 동기화돼요.' },
    view: { label: '보기만', desc: '기록은 볼 수 있고 새 기록은 남기지 않아요.' },
    off: { label: '연결 해제', desc: '초대를 취소하고 공유를 멈춰요.' }
  };
  const GOLDEN_CFG = {
    newborn: { feedMin: 180, feedWin: 30, wakeMin: 60, wakeWin: 15, feedHint: '마지막 수유 기준 · 2.5~3.5시간 간격', sleepHint: '마지막 기상 기준 · 45~60분' },
    solids: { feedMin: 210, feedWin: 30, wakeMin: 160, wakeWin: 25, feedHint: '마지막 수유 기준 · 3~4시간 간격', sleepHint: '마지막 기상 기준 · 2~3시간' },
    toddler: { feedMin: 240, feedWin: 30, wakeMin: 210, wakeWin: 30, feedHint: '마지막 수유 기준 · 3.5~4.5시간 간격', sleepHint: '마지막 기상 기준 · 3~4시간' }
  };

  /* ---------- 💉 필수 국가예방접종 — 질병관리청(NIP) 표준예방접종 일정 ----------
     start · end : 접종 권장 연령(생후 일수). start~end 사이가 '지금 챙길 시기'.
     출처: 질병관리청 예방접종도우미 「표준 예방접종 일정표」(2025 최종검토) */
  const VAX_GROUPS = [
    { id: 'birth', label: '출생 직후', short: '출생 직후', summary: 'BCG · B형간염 1차' },
    { id: 'm1', label: '1개월', short: '1개월', summary: 'B형간염 2차' },
    { id: 'm2', label: '2개월', short: '2개월', summary: 'DTaP · IPV · Hib · 폐렴구균 · 로타 1차' },
    { id: 'm4', label: '4개월', short: '4개월', summary: 'DTaP · IPV · Hib · 폐렴구균 · 로타 2차' },
    { id: 'm6', label: '6개월', short: '6개월', summary: 'B형간염 3차 · DTaP · IPV · Hib · 폐렴구균 · 로타 3차' },
    { id: 'm12', label: '12~15개월', short: '12~15개월', summary: 'MMR 1차 · 수두 · Hib 추가 · 폐렴구균 추가' },
    { id: 'm12b', label: '12~23개월', short: '12~23개월', summary: 'A형간염 1차 · 일본뇌염 1~2차' },
    { id: 'm15', label: '15~18개월', short: '15~18개월', summary: 'DTaP 4차' },
    { id: 'm18', label: '18~36개월', short: '18~36개월', summary: 'A형간염 2차' },
    { id: 'm24', label: '24~35개월', short: '24~35개월', summary: '일본뇌염 3차' },
    { id: 'y4', label: '만 4~6세', short: '4~6세', summary: 'DTaP 5차 · IPV 4차 · MMR 2차' },
    { id: 'y6', label: '만 6세', short: '6세', summary: '일본뇌염 4차' },
    { id: 'y11', label: '만 11~12세', short: '11~12세', summary: 'Tdap 6차' },
    { id: 'y12', label: '만 12세', short: '12세', summary: 'HPV 1·2차 · 일본뇌염 5차' }
  ];
  function vaxGroup(id) { return VAX_GROUPS.find(function (g) { return g.id === id; }) || VAX_GROUPS[0]; }

  const VAX_DOSES = [
    { id: 'bcg', group: 'birth', name: 'BCG', dose: '1회', disease: '결핵', start: 0, end: 28, note: '피내용 · 생후 4주 이내' },
    { id: 'hepb1', group: 'birth', name: 'B형간염', dose: '1차', disease: 'B형간염', start: 0, end: 1, note: '출생 직후 12시간 이내' },
    { id: 'hepb2', group: 'm1', name: 'B형간염', dose: '2차', disease: 'B형간염', start: 28, end: 59, note: '생후 1개월' },
    { id: 'dtap1', group: 'm2', name: 'DTaP', dose: '1차', disease: '디프테리아·파상풍·백일해', start: 60, end: 90, note: '생후 2개월' },
    { id: 'ipv1', group: 'm2', name: 'IPV', dose: '1차', disease: '폴리오', start: 60, end: 90, note: '생후 2개월' },
    { id: 'hib1', group: 'm2', name: 'Hib', dose: '1차', disease: 'b형헤모필루스인플루엔자', start: 60, end: 90, note: '생후 2개월' },
    { id: 'pcv1', group: 'm2', name: '폐렴구균', dose: '1차', disease: '폐렴구균', start: 60, end: 90, note: 'PCV · 생후 2개월' },
    { id: 'rv1', group: 'm2', name: '로타바이러스', dose: '1차', disease: '그룹 A 로타바이러스', start: 60, end: 104, note: '경구 · 생후 14주 6일까지' },
    { id: 'dtap2', group: 'm4', name: 'DTaP', dose: '2차', disease: '디프테리아·파상풍·백일해', start: 120, end: 150, note: '생후 4개월' },
    { id: 'ipv2', group: 'm4', name: 'IPV', dose: '2차', disease: '폴리오', start: 120, end: 150, note: '생후 4개월' },
    { id: 'hib2', group: 'm4', name: 'Hib', dose: '2차', disease: 'b형헤모필루스인플루엔자', start: 120, end: 150, note: '생후 4개월' },
    { id: 'pcv2', group: 'm4', name: '폐렴구균', dose: '2차', disease: '폐렴구균', start: 120, end: 150, note: 'PCV · 생후 4개월' },
    { id: 'rv2', group: 'm4', name: '로타바이러스', dose: '2차', disease: '그룹 A 로타바이러스', start: 120, end: 239, note: '경구 · 생후 8개월 0일까지' },
    { id: 'hepb3', group: 'm6', name: 'B형간염', dose: '3차', disease: 'B형간염', start: 180, end: 210, note: '생후 6개월' },
    { id: 'dtap3', group: 'm6', name: 'DTaP', dose: '3차', disease: '디프테리아·파상풍·백일해', start: 180, end: 210, note: '생후 6개월' },
    { id: 'ipv3', group: 'm6', name: 'IPV', dose: '3차', disease: '폴리오', start: 180, end: 239, note: '생후 6~18개월 · 6개월 권장' },
    { id: 'hib3', group: 'm6', name: 'Hib', dose: '3차', disease: 'b형헤모필루스인플루엔자', start: 180, end: 210, note: '생후 6개월' },
    { id: 'pcv3', group: 'm6', name: '폐렴구균', dose: '3차', disease: '폐렴구균', start: 180, end: 210, note: 'PCV · 생후 6개월' },
    { id: 'rv3', group: 'm6', name: '로타바이러스', dose: '3차', disease: '그룹 A 로타바이러스', start: 180, end: 239, note: '경구 · RV5 3차 (RV1은 2회)' },
    { id: 'mmr1', group: 'm12', name: 'MMR', dose: '1차', disease: '홍역·유행성이하선염·풍진', start: 365, end: 456, note: '12~15개월' },
    { id: 'var1', group: 'm12', name: '수두', dose: '1차', disease: '수두', start: 365, end: 456, note: '12~15개월' },
    { id: 'hib4', group: 'm12', name: 'Hib', dose: '추가', disease: 'b형헤모필루스인플루엔자', start: 365, end: 456, note: '12~15개월 추가' },
    { id: 'pcv4', group: 'm12', name: '폐렴구균', dose: '추가', disease: '폐렴구균', start: 365, end: 456, note: 'PCV · 12~15개월 추가' },
    { id: 'hepa1', group: 'm12b', name: 'A형간염', dose: '1차', disease: 'A형간염', start: 365, end: 700, note: '12~23개월 · 1차' },
    { id: 'je1', group: 'm12b', name: '일본뇌염', dose: '1차', disease: '일본뇌염', start: 365, end: 700, note: '12~23개월 · 불활성화/약독화' },
    { id: 'je2', group: 'm12b', name: '일본뇌염', dose: '2차', disease: '일본뇌염', start: 395, end: 700, note: '불활성화 1차 후 1개월 · 약독화는 12개월 후' },
    { id: 'dtap4', group: 'm15', name: 'DTaP', dose: '4차', disease: '디프테리아·파상풍·백일해', start: 450, end: 540, note: '15~18개월 추가' },
    { id: 'hepa2', group: 'm18', name: 'A형간염', dose: '2차', disease: 'A형간염', start: 540, end: 1095, note: 'A형간염 1차 후 6~12개월 · 18~36개월' },
    { id: 'je3', group: 'm24', name: '일본뇌염', dose: '3차', disease: '일본뇌염', start: 730, end: 1065, note: '불활성화 2차 후 12개월 · 24~35개월' },
    { id: 'dtap5', group: 'y4', name: 'DTaP', dose: '5차', disease: '디프테리아·파상풍·백일해', start: 1460, end: 2190, note: '만 4~6세 추가' },
    { id: 'ipv4', group: 'y4', name: 'IPV', dose: '4차', disease: '폴리오', start: 1460, end: 2190, note: '만 4~6세 추가' },
    { id: 'mmr2', group: 'y4', name: 'MMR', dose: '2차', disease: '홍역·유행성이하선염·풍진', start: 1460, end: 2190, note: '만 4~6세 추가' },
    { id: 'je4', group: 'y6', name: '일본뇌염', dose: '4차', disease: '일본뇌염', start: 2190, end: 2555, note: '만 6세 · 불활성화 백신' },
    { id: 'tdap', group: 'y11', name: 'Tdap', dose: '6차', disease: '파상풍·디프테리아·백일해', start: 4015, end: 4380, note: '만 11~12세' },
    { id: 'je5', group: 'y12', name: '일본뇌염', dose: '5차', disease: '일본뇌염', start: 4380, end: 4745, note: '만 12세 · 불활성화 백신' },
    { id: 'hpv1', group: 'y12', name: 'HPV', dose: '1차', disease: '사람유두종바이러스 (여성 청소년)', start: 4380, end: 4745, note: '만 12~17세 여성 · 6개월 간격 2회' },
    { id: 'hpv2', group: 'y12', name: 'HPV', dose: '2차', disease: '사람유두종바이러스 (여성 청소년)', start: 4560, end: 4745, note: 'HPV 1차 후 6개월' }
  ];
  function vaxTitle(d) { return d.name + ' ' + d.dose; }

  /* ---------- 🩺 영유아 건강검진(1~8차) · 영유아 구강(치아)검진(1~4차)
     start · end : 권장 시기(생후 일수, 한 달 = 30일). · id는 bh_vax_ 접두사 키로 저장되어
     가족 공간(Supabase vaccinations)에도 예방접종과 같은 방식으로 동기화된다. */
  const CHECKUP_ITEMS = [
    { id: 'chk1', kind: 'health', kindLabel: '영유아 건강검진', round: '1차', name: '1차 영유아 건강검진', period: '생후 14~35일', start: 14, end: 35,
      peer: { hMin: 52, hMax: 57, h: 54.5, wMin: 3.8, wMax: 5.4, w: 4.5 } },
    { id: 'chk2', kind: 'health', kindLabel: '영유아 건강검진', round: '2차', name: '2차 영유아 건강검진', period: '생후 4~6개월', start: 120, end: 209,
      peer: { hMin: 64, hMax: 68, h: 66, wMin: 6.8, wMax: 8.2, w: 7.5 } },
    { id: 'chk3', kind: 'health', kindLabel: '영유아 건강검진', round: '3차', name: '3차 영유아 건강검진', period: '생후 9~12개월', start: 270, end: 389,
      peer: { hMin: 69, hMax: 76, h: 72.5, wMin: 8.0, wMax: 10.0, w: 9.0 } },
    { id: 'chk4', kind: 'health', kindLabel: '영유아 건강검진', round: '4차', name: '4차 영유아 건강검진', period: '생후 18~24개월', start: 540, end: 749,
      peer: { hMin: 80, hMax: 89, h: 84.5, wMin: 10.0, wMax: 12.6, w: 11.3 } },
    { id: 'chk5', kind: 'health', kindLabel: '영유아 건강검진', round: '5차', name: '5차 영유아 건강검진', period: '생후 30~36개월', start: 900, end: 1109,
      peer: { hMin: 90, hMax: 98, h: 94, wMin: 12.4, wMax: 15.2, w: 13.8 } },
    { id: 'chk6', kind: 'health', kindLabel: '영유아 건강검진', round: '6차', name: '6차 영유아 건강검진', period: '생후 42~48개월', start: 1260, end: 1469,
      peer: { hMin: 97, hMax: 105, h: 101, wMin: 14.2, wMax: 17.4, w: 15.8 } },
    { id: 'chk7', kind: 'health', kindLabel: '영유아 건강검진', round: '7차', name: '7차 영유아 건강검진', period: '생후 54~60개월', start: 1620, end: 1829,
      peer: { hMin: 104, hMax: 112, h: 108, wMin: 16.0, wMax: 19.6, w: 17.8 } },
    { id: 'chk8', kind: 'health', kindLabel: '영유아 건강검진', round: '8차', name: '8차 영유아 건강검진', period: '생후 66~71개월', start: 1980, end: 2159,
      peer: { hMin: 110, hMax: 120, h: 115, wMin: 18.0, wMax: 22.6, w: 20.3 } },
    { id: 'oral1', kind: 'oral', kindLabel: '영유아 구강(치아)검진', round: '1차', name: '1차 영유아 구강검진', period: '생후 18~29개월', start: 540, end: 899 },
    { id: 'oral2', kind: 'oral', kindLabel: '영유아 구강(치아)검진', round: '2차', name: '2차 영유아 구강검진', period: '생후 30~41개월', start: 900, end: 1259 },
    { id: 'oral3', kind: 'oral', kindLabel: '영유아 구강(치아)검진', round: '3차', name: '3차 영유아 구강검진', period: '생후 42~53개월', start: 1260, end: 1619 },
    { id: 'oral4', kind: 'oral', kindLabel: '영유아 구강(치아)검진', round: '4차', name: '4차 영유아 구강검진', period: '생후 54~65개월', start: 1620, end: 1979 }
  ];
  /* 영유아 건강검진 차수별 키·몸무게 입력값 · 메모 (기기 로컬 저장) */
  function checkupMeta(id) {
    let o = null;
    try { o = JSON.parse(lsGet(ck('bh_chkmeta_' + id)) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    return {
      height: o.height != null ? String(o.height) : '',
      weight: o.weight != null ? String(o.weight) : '',
      memo: typeof o.memo === 'string' ? o.memo : ''
    };
  }
  function saveCheckupMeta(id, patch) {
    const cur = checkupMeta(id);
    const next = { height: cur.height, weight: cur.weight, memo: cur.memo };
    Object.keys(patch).forEach(function (k) { next[k] = patch[k]; });
    const key = ck('bh_chkmeta_' + id);
    if (!next.height && !next.weight && !next.memo) lsRemove(key);
    else lsSet(key, JSON.stringify(next));
    return next;
  }
  function peerCompare(d, heightStr, weightStr) {
    const out = [];
    if (!d.peer) return out;
    const h = parseFloat(heightStr), w = parseFloat(weightStr);
    if (isFinite(h) && h > 0) {
      const diff = h - d.peer.h;
      const ok = h >= d.peer.hMin && h <= d.peer.hMax;
      out.push({ kind: 'height', text: '키 평균보다 ' + (diff >= 0 ? '+' : '-') + Math.abs(diff).toFixed(1) + 'cm · ' + (ok ? '표준 범위' : '표준 범위 밖'), ok: ok });
    }
    if (isFinite(w) && w > 0) {
      const diff = w - d.peer.w;
      const ok = w >= d.peer.wMin && w <= d.peer.wMax;
      out.push({ kind: 'weight', text: '몸무게 또래 평균 대비 ' + (diff >= 0 ? '+' : '-') + Math.abs(diff).toFixed(1) + 'kg · ' + (ok ? '표준 범위' : '표준 범위 밖'), ok: ok });
    }
    return out;
  }
  function findScheduleItem(id) {
    const v = VAX_DOSES.find(function (x) { return x.id === id; });
    if (v) return { type: 'vax', item: v, label: vaxTitle(v) };
    const c = CHECKUP_ITEMS.find(function (x) { return x.id === id; });
    if (c) return { type: 'checkup', item: c, label: c.name };
    return null;
  }
  const VOICE_SAMPLES = {
    feed: ['분유 140ml', '모유 15분', '기저귀 쉬', '수면 시작'],
    diaper: ['기저귀 쉬', '기저귀 대변 보통', '기저귀 대변 묽음'],
    hospital: ['체온 37.4', '체온 38.2', '해열제 먹였어요']
  };
  const VOICE_CTX_LABEL = { feed: '수유·수면', diaper: '기저귀', hospital: '병원·체온' };

  /* ---------- MZ 육아 픽 룩북 (editorial lookbook cards) ---------- */
  const LOOKBOOK = {
    newborn: [
      { id: 'nb-swaddle', img: '/assets/trend-shop-1.jpg', tag: '#성수쇼룸감성', title: '버터플라이 스와들 스카프', meta: '모로반사 진정 · 0~3개월', price: 32900 },
      { id: 'nb-bottle', img: '/assets/trend-shop-2.jpg', tag: '#국민템', title: '유리 젖병 160ml 2개', meta: '신생아 유속 S · 세척 여분', price: 18900 },
      { id: 'look-ootd', img: '/assets/trend-photo-1.jpg', tag: '#OOTD', title: '크림 니트 & 버킷햇 룩', meta: '오늘의 무드 · 우리 아기 스타일', price: null }
    ],
    solids: [
      { id: 's-plate', img: '/assets/trend-food-1.jpg', tag: '#성수쇼룸감성', title: '실리콘 흡착식판 + 스푼', meta: '6개월+ 자기주도 식사', price: 22900 },
      { id: 's-cleanser', img: '/assets/trend-shop-2.jpg', tag: '#국민템', title: '젖병·이유식 세정제 500ml', meta: '무향 · 매일 쓰는 소모품', price: 8900 },
      { id: 'look-ootd', img: '/assets/trend-photo-1.jpg', tag: '#OOTD', title: '크림 니트 & 버킷햇 룩', meta: '오늘의 무드 · 우리 아기 스타일', price: null }
    ],
    toddler: [
      { id: 't-plate', img: '/assets/trend-food-1.jpg', tag: '#성수쇼룸감성', title: '실리콘 흡착 식판 + 유아용 식기 세트', meta: '18개월+ · 5구', price: 25900 },
      { id: 't-shoes', img: '/assets/trend-shop-1.jpg', tag: '#감성육아', title: '유아 걸음마 실내화', meta: '발가락 자유 · 미끄럼방지', price: 29900 },
      { id: 'look-ootd', img: '/assets/trend-photo-1.jpg', tag: '#OOTD', title: '크림 니트 & 버킷햇 룩', meta: '오늘의 무드 · 우리 아기 스타일', price: null }
    ]
  };

  function lookCardHtml(c) {
    const on = lsGet(ck(K.cartPrefix + c.id)) === '1';
    return '<article class="look-card" role="listitem">' +
        '<div class="look-media">' +
          '<img src="' + esc(c.img) + '" alt="' + esc(c.title + ' 룩북 사진') + '">' +
          '<span class="look-tag">' + esc(c.tag) + '</span>' +
          '<button type="button" class="look-save' + (on ? ' is-on' : '') + '" data-act="cart" data-sku="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' + esc(c.title + ' 북마크') + '">' +
            '<svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg>' +
          '</button>' +
        '</div>' +
        '<div class="look-info">' +
          '<b class="look-title">' + esc(c.title) + '</b>' +
          '<span class="look-meta">' + esc(c.meta) + '</span>' +
          (c.price ? '<span class="look-price">' + fmtWon(c.price) + '</span>' : '<span class="look-price is-ootd">OOTD</span>') +
        '</div>' +
      '</article>';
  }

  function lookbookHtml(stage, ids) {
    let cards = LOOKBOOK[stage] || [];
    if (ids && ids.length) cards = cards.filter(function (c) { return ids.indexOf(c.id) >= 0; });
    return '<div class="lookbook-strip" role="list" aria-label="MZ 육아 픽 룩북">' +
      cards.map(lookCardHtml).join('') +
    '</div>';
  }

  /* ---------- Sample photos (editorial film stills) ---------- */
  const SAMPLE_PHOTOS = [
    { id: 's1', tag: 'smile', time: '09:12', caption: '아침부터 깔깔 웃었어요', src: '/assets/trend-photo-2.jpg' },
    { id: 's2', tag: 'ootd', time: '10:20', caption: '오늘의 OOTD · 크림 니트 & 버킷햇', src: '/assets/trend-photo-1.jpg' },
    { id: 's3', tag: 'roll', time: '11:05', caption: '드디어 첫 뒤집기 성공!', src: '/assets/trend-photo-6.jpg' },
    { id: 's4', tag: 'afterfeed', time: '14:15', caption: '분유 냠냠 · 트림 성공', src: '/assets/trend-photo-5.jpg' },
    { id: 's5', tag: 'afterfeed', time: '15:02', caption: '수유 후 손가락 힘 · 딸랑이 잡기', src: '/assets/trend-photo-3.jpg' },
    { id: 's6', tag: 'smile', time: '16:40', caption: '잘 자는 얼굴도 천사 같아요', src: '/assets/trend-photo-4.jpg' }
  ];

  /* ---------- AI quick Q&A ---------- */
  const QA = {
    feed: {
      newborn: [
        { q: '밤중 수유 몇 번 해야 하나요?', a: '생후 6주 전후에는 밤에도 1~2회 수유가 자연스러워요. 배고파 우는 아기는 깨워서라도 먹이는 시기예요. 아이가 스스로 밤잠이 길어지기 시작하면 소아과와 상담하며 조금씩 줄여요.' },
        { q: '분유 양, 더 늘려도 되나요?', a: '한 번에 120ml씩 2.5~3시간 간격이면 잘 맞고 있어요. 하루 총량이 400~700ml 범위에서 체중이 꾸준히 늘면 되는 페이스예요. 먹고 나서 자주 토하거나 체중이 늘지 않으면 소아과에서 상담하세요.' },
        { q: '수면 교육은 언제부터요?', a: '보통 생후 4~6개월에 수면 루틴을 잡기 시작해요. 6주 아기는 아직 밤낮을 구분하는 중이라, 지금은 낮에는 밝고 밤에는 어둡고 조용하게 환경만 맞춰 주세요.' }
      ],
      solids: [
        { q: '분유량이 줄면 안 되나요?', a: '이유식이 늘어도 6~7개월까지는 분유·모유가 주식이에요. 하루 500~700ml를 유지하고, 이유식은 맛을 보는 단계로 1~2회 시작해요.' },
        { q: '밤중 수유 줄여도 될까요?', a: '생후 6개월 전후로 밤중 수유를 줄여 가는 아기가 많아요. 다만 체중 증가와 낮 총량이 충분한지 먼저 확인하고, 아이가 스스로 깨지 않으면 억지로 깨우지 않아도 돼요.' },
        { q: '수면 시간이 적어 보여요?', a: '6개월 아기는 하루 12~16시간(낮잠 2~3회)이 흔해요. 오늘 수면이 이보다 짧다면 저녁 잠을 30분 앞당겨 보세요.' }
      ]
    },
    diaper: {
      newborn: [
        { q: '대변을 3일째 안 봐요', a: '분유 아기는 2~3일 안 볼 수 있어요. 배가 부드럽고 잘 먹고 잘 자면 괜찮아요. 배가 빵빵하게 땅기거나 울며 힘들어하면 소아과에 상담하세요.' },
        { q: '녹색 변이에요', a: '생후 초기 황록색 묽은 변은 흔해요. 다만 계속 진한 녹색이거나 끈적하면 수유량과 소화 상태를 소아과에서 확인해 주세요.' },
        { q: '혈변·흰색 변은요?', a: '혈변(붉은 점)이나 희고 회색 변은 바로 소아과에 보여 주세요. 기저귀 사진을 찍어 두면 진료에 도움이 돼요.' }
      ],
      solids: [
        { q: '이유식 후 변이 단단해요', a: '새 재료를 시작하면 변이 굳을 수 있어요. 물을 조금씩 먹이고, 굳은 변이 2~3일 이어지면 사과·바나나보다 배·자두 퓨레를 시도하고 소아과에 상담하세요.' },
        { q: '하루 몇 번이 정상인가요?', a: '6개월 아기는 하루 1~3회, 묽거나 굳지 않은 변이 흔해요. 아이가 편안하면 횟수보다 아이의 컨디션을 봐 주세요.' },
        { q: '변에서 음식 조각이 보여요', a: '초기 이유식 때는 잘게 부서진 음식 조각이 그대로 보일 수 있어요. 너무 크면 더 곱게 갈아 주고, 2주 이상 계속되면 소아과에 상담하세요.' }
      ]
    },
    food: {
      newborn: [
        { q: '이유식 언제 시작하나요?', a: '만 4~6개월 사이, 목을 가누고 음식에 관심을 보이며 숟가락을 혀로 밀어내지 않을 때 시작해요. 아직 신생아라면 모유·분유만으로 충분해요.' },
        { q: '먼저 준비할 게 있나요?', a: '철분은 생후 4~6개월에 저장분이 다 소진돼요. 6개월 전후 첫 이유식으로 철분이 든 쌀미음·고기·철분제(소아과 상담)를 준비해요.' },
        { q: '물은 언제부터 먹이나요?', a: '이유식을 시작하는 6개월 무렵부터 숟가락이나 컵으로 조금씩 물을 연습해요. 그 전에는 모유·분유로 수분이 충분해요.' }
      ],
      solids: [
        { q: '10배죽은 어떻게 끓여요?', a: '쌀 10g에 물 100ml를 10~15분 끓이고 체에 거르거나 믹서로 곱게 갈아요. 처음 3일은 쌀미음만, 반응이 좋으면 7배죽으로 조금씩 되직하게 해요.' },
        { q: '새 재료는 어떻게 시도해요?', a: '한 번에 한 가지 재료만, 3일 동안 같은 양으로 시도해요. 3일 동안 발진·구토·설사가 없으면 통과! 다음 재료로 넘어가요.' },
        { q: '양은 얼마나 주나요?', a: '초기에는 1~2숟가락에서 시작해 아이 신호에 맞춰 늘려요. 이유식 후에는 평소처럼 분유·모유를 먹여요.' }
      ]
    },
    hospital: {
      both: [
        { q: '해열제는 언제 먹이나요?', a: '보통 38.0°C 이상이거나 아이가 힘들어할 때 소아과에서 추천받은 약을 체중에 맞춰 먹여요. 같은 성분은 4~6시간 이상 간격을 지켜요. 생후 3개월 미만은 38.0°C 이상이면 바로 진료받아야 해요.' },
        { q: '열이 38.2°C예요', a: '생후 3개월 미만 아기는 38.0°C 이상이면 소아과나 응급실에 바로 연락하세요. 미열이라도 축 처지거나 잘 안 먹으면 같은 날 진료가 안전해요.' },
        { q: '열은 언제 다시 재나요?', a: '해열제를 먹인 뒤 30~60분에 다시 재 보고, 이후 2~4시간 간격으로 확인해요. 체온보다 아이의 컨디션을 함께 봐 주세요.' }
      ]
    },
    vaccine: {
      both: [
        { q: '예방접종 후 열이 나요', a: '접종 후 24~48시간 안의 미열은 흔한 면역 반응이에요. 옷을 얇게 입히고 물을 조금씩 자주 먹이며 지켜봐요. 생후 3개월 미만은 38.0°C 이상이면 바로 진료, 그 이후에도 38.0°C 이상이 힘들면 소아과 지시대로 체중에 맞는 해열제를 먹여요. 48시간 넘게 열이 이어지면 소아과에 연락하세요.' },
        { q: '접종 전 목욕해도 되나요?', a: '네, 접종 전 목욕은 괜찮아요. 오히려 깨끗하고 편한 상태로 가면 좋아요. 접종 당일 목욕도 미지근한 물로 짧게 하면 되고, 접종 부위는 문지르지 말고 물기를 부드럽게 닦아 주세요.' },
        { q: '접종 하루 미뤄도 되나요?', a: '컨디션이 좋지 않거나 37.5°C 이상 미열이 있으면 무리하지 말고 하루 이틀 미뤄도 돼요. 다만 늦어진 접종은 가능한 빨리 이어 맞는 게 중요하고, 다음 차수 일정은 소아과에서 다시 잡아 주세요.' }
      ]
    },
    shopping: {
      both: [
        { q: '기저귀 몇 장 챙겨야 해요?', a: '신생아는 하루 8~10장, 6개월은 6~8장 정도 써요. 200매 박스면 약 3주에서 한 달 분이에요.' },
        { q: '지금 꼭 필요한 것만 사려면?', a: '기저귀·물티슈·세정제처럼 매일 쓰는 소모품부터 채우고, 소독기처럼 오래 쓰는 제품은 2주 이상 쓸 수 있는지 보고 결정해요.' },
        { q: '중고로 사도 될까요?', a: '소독기·기저귀 갈이대 같은 내구용품은 상태 좋은 중고도 좋아요. 젖꼭지처럼 입에 닿는 것은 새것이 안전해요.' }
      ]
    },
    photo: {
      both: [
        { q: '사진은 어디에 저장되나요?', a: '가족 공간에 연결하면 가족 모두와 함께 보고, 연결 전에는 이 기기에만 저장돼요. 상단 초대 코드로 가족을 연결해 보세요.' },
        { q: '자동 태그가 틀렸어요', a: '올린 사진 아래 태그 바꾸기 버튼을 누르면 웃는 얼굴·첫 뒤집기·수유 후 사이에서 바꿀 수 있어요.' }
      ]
    },
    sns: {
      both: [
        { q: '스토리 카드는 어떻게 올려요?', a: '위에서 템플릿과 비율을 고르고 ‘이미지 카드 저장’을 누르면 이미지가 만들어져요. 인스타 스토리에서 그 이미지를 올리고, 복사한 캡션·해시태그를 붙여넣으면 돼요.' },
        { q: '공구·제휴 수수료는 어떻게 받나요?', a: '게시물에 태그한 상품을 제휴 링크나 공동구매 링크로 연결하면, 구매가 일어날 때마다 판매처가 정한 수수료(예시 3~10%)나 공구 마진(예시 15~30%)이 정산돼요. 실제 조건은 브랜드·제휴사마다 달라요.' },
        { q: '워터마크는 왜 넣나요?', a: '카드 속 ‘홈보드’ 워터마크를 본 친구가 앱을 찾아오면 내 카드가 그대로 앱 홍보가 돼요. 카드를 다시 저장하거나 공유할수록 바이럴이 커져요.' }
      ]
    },
    sound: {
      both: [
        { q: '백색소음은 얼마나 크게 틀어두나요?', a: '소리 상자를 아기 얼굴에서 1m 이상 떨어뜨리고, 50dB 안팎(속삭임보다 조금 큰 정도)으로 맞춰 주세요. 잠든 뒤 20~30분이 지나면 서서히 줄이거나 꺼 주세요.' },
        { q: '자장가는 언제 꺼 주는 게 좋아요?', a: '수면 타이머를 15~30분으로 맞추고 아이가 깊이 잠들면 꺼 주세요. 밤새 틀어 두기보다 잠자리 루틴의 신호로 짧게 들려주는 게 좋아요.' },
        { q: '동화는 몇 개월부터 들려줄 수 있나요?', a: '태어날 때부터 엄마 목소리 같은 다정한 목소리에 반응해요. 신생아 땐 짧게, 6개월이 지나면 그림책을 보며 함께 들려주세요.' }
      ]
    },
    community: {
      both: [
        { q: '다른 엄마들은 주로 무슨 이야기를 해요?', a: '월령맘 수다(밤잠·낮잠 루틴, 연년생 육아), 수유·이유식 Q&A(10배죽·트림 팁), 육아템·공구 후기(유모차·수유등·맞춤 동화) 순으로 활발해요.' },
        { q: '내가 쓴 글과 공감은 어디에 저장되나요?', a: '이 홈보드에만 저장돼요. “새 글”이나 댓글을 남기면 여기 보드에 바로 올라가고, 닫았다 다시 열어도 그대로 남아 있어요.' },
        { q: '댓글이 달렸는지 어떻게 아나요?', a: '게시글의 댓글 수(💬)를 누르면 댓글 창이 열려요. 직접 댓글을 달면 입력한 이름 그대로 게시글 아래에 더해져요.' }
      ]
    }
  };

  const DISCLAIMER = '참고용 안내예요 · 아이마다 달라요. 열·발진·수유 거부 같은 증상이 걱정되면 소아과에 상담하세요.';

  /* ---------- MZ 육아 트렌드 팁 (AI 코치 안내) ---------- */
  const TRENDS = {
    feed: {
      newborn: { chips: ['#수면루틴', '#터미타임'], tip: '낮에는 밝게·밤에는 어둡게, 깨어 있을 때 3분 터미타임으로 낮밤 리듬을 잡는 요즘 엄마들.' },
      solids: { chips: ['#수면교육', '#밤중수유줄이기'], tip: '잠들기 전 목욕→수유→책 20분 루틴으로 밤잠을 늘리는 수면교육이 트렌드예요.' }
    },
    diaper: {
      newborn: { chips: ['#배앓이마사지', '#기저귀파우치'], tip: '수유 후 10분 뒤 배를 시계 방향으로 마사지해 주고, 외출용 미니 기저귀 파우치를 챙겨요.' },
      solids: { chips: ['#배앓이마사지', '#기저귀파우치'], tip: '이유식 시작 후엔 물을 조금씩 먹이고, 기저귀 파우치에 여벌 옷을 함께 넣어 두세요.' }
    },
    food: {
      newborn: { chips: ['#이유식준비', '#철분'], tip: '첫 이유식은 철분을 챙긴 10배죽 + 고기 토핑으로 시작하는 엄마들이 많아요.' },
      solids: { chips: ['#BLW', '#토핑이유식'], tip: '10배죽 위에 재료 토핑을 올리는 토핑이유식, 스스로 집어 먹는 BLW가 초기 이유식 트렌드예요.' }
    },
    hospital: {
      both: { chips: ['#비대면진료', '#야간소아과'], tip: '주말·야간엔 비대면 진료로 먼저 상담하고, 야간 소아과는 앱 예약으로 대기 시간을 줄여요.' }
    },
    shopping: {
      both: { chips: ['#인스타인기', '#국민템', '#감성육아'], tip: '요즘 엄마들은 인스타에서 저장한 감성템과 검증된 국민템을 섞어서 쇼핑해요.' }
    },
    photo: {
      both: { chips: ['#OOTD', '#성장컷'], tip: '오늘의 무드 컬러를 하나 정해 성장컷을 스토리 카드로 1탭에 공유해요.' }
    },
    sns: {
      both: { chips: ['#인스타스토리', '#아기OOTD', '#내돈내산'], tip: '요즘 엄마들은 스토리 카드에 성장 D-day와 OOTD를 얹고, 태그한 육아템을 공구·제휴 링크로 연결해요.' }
    },
    sound: {
      newborn: { chips: ['#자궁음', '#수면루틴', '#백색소음'], tip: '생후 2개월 전엔 심장박동·자궁음 같은 낮은 소리가 가장 편안해요. 잠자리 루틴의 신호로 15~30분만 틀어 줘요.' },
      solids: { chips: ['#수면교육', '#오르골자장가', '#빗소리'], tip: '낮잠·밤잠 루틴이 잡히는 6개월엔 느린 3박자 자장가와 빗소리를 타이머 15분으로 맞춰 들려줘요.' },
      toddler: { chips: ['#영어노래', '#등원루틴', '#자장가'], tip: '13개월엔 낮에 영어 노래로 리듬 놀이를 하고, 잠자리엔 자장가·빗소리로 스위치를 전환해 줘요.' }
    },
    community: {
      both: { chips: ['#연년생육아', '#밤중수유', '#육아템후기'], tip: '요즘 엄마들은 같은 월령 맘들과 오늘 겪은 일을 짧게 나눠요. 수유·이유식 팁과 육아템 후기는 스크랩해 두고요.' }
    }
  };

  /* ---------- SNS 스튜디오 ---------- */
  const SNS_TONES = [
    { id: 'diary', label: '감성 일기체' },
    { id: 'mz', label: '담백 MZ체' },
    { id: 'info', label: '정보·공구체' }
  ];

  const SNS_FINE = '예시 문구예요 · 저장한 카드와 캡션은 인스타그램 등 SNS에 직접 올려요 · 수수료율은 제휴·브랜드 조건에 따라 달라져요.';

  function trendHtml(widget, stage) {
    const set = TRENDS[widget];
    if (!set) return '';
    const t = set[stage] || set.both || set.solids || set.newborn;
    if (!t) return '';
    return '<div class="trend-strip">' +
      '<div class="trend-chips">' + t.chips.map(function (c) { return '<span class="trend-chip">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<p class="trend-tip"><b>요즘 육아 트렌드</b> · ' + esc(t.tip) + '</p>' +
      '</div>';
  }

  /* =========================================================
     💬 AI 코치 — 직접 질문 · 육아 지식 검색 · 오늘의 글귀
     ========================================================= */
  const COACH_CHAT_MAX = 24;
  const COACH_KB_NOTE = '애기어때 육아 지식은 일반적인 참고 정보예요 · 아이마다 다르니 증상이 걱정되면 소아과에 상담하세요.';

  const COACH_CATS = [
    { id: 'feed', label: '수유' },
    { id: 'sleep', label: '수면' },
    { id: 'diaper', label: '기저귀' },
    { id: 'health', label: '건강' },
    { id: 'food', label: '이유식' },
    { id: 'growth', label: '발달' },
    { id: 'siblings', label: '연년생' },
    { id: 'mom', label: '엄마' }
  ];

  const COACH_KB = [
    /* ---------- 수유 ---------- */
    {
      id: 'feed-tempo', cat: 'feed', title: '수유 텀 · 하루 수유량',
      ask: '수유 텀과 하루 수유량이 궁금해요',
      keys: ['수유텀', '수유 텀', '수유간격', '수유 간격', '분유양', '분유 양', '수유량', '얼마나', '수유횟수', '수유 횟수', '분유', '모유', '수유', '먹는양', '먹는 양'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '신생아는 2~3시간 간격 하루 8~12회, 6주 전후는 3~3.5시간 간격 하루 6~8회(400~700ml), 6개월은 4~5시간 간격 500~700ml가 흔해요. 간격보다 하루 총량과 체중 증가가 더 좋은 기준이에요.',
      tips: ['분유 120ml씩 2.5~3시간 간격이면 6주 아기에게 잘 맞는 페이스예요.', '배고파 보이면 정해진 시간을 기다리게 하지 말고 한 번 더 반응해 주세요.', '오늘 먹은 양과 마지막 수유 후 지난 시간은 위 수유·수면 화면에서 함께 볼 수 있어요.'],
      red: '6시간 넘게 잘 안 먹거나, 먹고 나서 계속 토하거나, 체중이 늘지 않고 축 처지면 소아과에 상담하세요.',
      stageNote: {
        newborn: '생후 42일에는 3~3.5시간 간격으로 하루 6~8회, 400~700ml가 기준이에요.',
        solids: '6개월에는 이유식 1~2회와 함께 분유·모유 하루 500~700ml를 유지해요.',
        toddler: '13개월에는 세 끼 식사와 함께 우유·분유 2~3회(약 400~500ml)를 챙겨요.'
      }
    },
    {
      id: 'mixed-feed', cat: 'feed', title: '혼합수유 · 분유 보충',
      ask: '혼합수유 보충량은 어떻게 정하나요?',
      keys: ['혼합수유', '혼합 수유', '보충', '분유보충', '분유 보충', '젖양', '젖 양', '모유부족', '모유 부족', '모자라', '부족해', '혼합'],
      stages: ['newborn', 'solids'],
      short: '혼합수유는 모유를 먼저 충분히 물린 뒤 부족해 보일 때 분유를 보충해요. 한 번에 정해진 양을 억지로 채우기보다 아이의 배고픔 신호와 하루 총량, 체중 증가를 함께 봐요.',
      tips: ['모유는 자주 물릴수록 양이 느는 경우가 많아요. 2~3시간마다 낮 수유를 꾸준히 해 주세요.', '분유 보충은 40~60ml부터 시작해 아이가 남기면 억지로 먹이지 않아요.', '모유 먹은 횟수와 분유 양을 함께 기록하면 다음 상담 때 큰 도움이 돼요.'],
      red: '모유가 거의 안 나오고 아기 체중이 늘지 않거나, 소변 횟수가 하루 4회 미만이면 모유수유 상담실이나 소아과에 연락하세요.',
      stageNote: { newborn: '생후 42일에는 아직 젖양이 자리 잡는 중이에요. 하루 8회 이상 물려 주세요.' }
    },
    {
      id: 'spit-up', cat: 'feed', title: '트림 · 게워냄 · 토함',
      ask: '아기가 자꾸 게워내고 토해요',
      keys: ['토함', '토해', '토해요', '토', '게워', '게워냄', '역류', '분수토', '트림', '뱉', '배앓이', '영아산통', '가스', '보채'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '먹고 나서 입가로 조금 흘리는 게워냄은 흔해요. 수유 후 세워 안고 등 아래쪽을 위로 쓸어 트림을 시켜 주고, 수유 직후에는 눕히지 말고 15~20분 세워 안아 주세요.',
      tips: ['한 번에 많이 먹지 않게 나눠 먹이고, 젖꼭지 구멍이 너무 크지 않은지 봐 주세요.', '트림이 잘 안 나와도 10분 정도 세워 안아 주면 도움이 돼요.', '배앓이로 보챌 땐 배를 시계 방향으로 부드럽게 쓸어 주고, 다리를 자전거 타듯 천천히 움직여 주세요.'],
      red: '분수처럼 튀는 토, 초록색·피 섞인 토, 하루 여러 번 계속 토해 체중이 늘지 않거나 토한 뒤 축 처지면 바로 소아과에 보여 주세요.'
    },
    {
      id: 'feed-refuse', cat: 'feed', title: '수유 거부 · 젖병 거부',
      ask: '아기가 갑자기 젖병을 안 먹어요',
      keys: ['수유거부', '수유 거부', '젖병거부', '젖병 거부', '안먹', '안 먹', '거부', '젖병', '수유 안', '모유 거부', '먹지 않'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '갑자기 수유를 거부하면 먼저 몸에 불편한 곳이 없는지(열, 콧물, 입안 염증, 배앓이, 졸림) 살펴보세요. 억지로 먹이면 더 거부할 수 있어 20~30분 쉬었다가 조용한 환경에서 다시 시도하는 게 좋아요.',
      tips: ['수유 직전 기저귀를 갈고, 방은 조용하고 너무 밝지 않게 해 주세요.', '젖꼭지 유속이나 분유 온도(37~38°C)가 평소와 같은지 확인해 주세요.', '한두 번 안 먹는 건 흔해요. 오늘 총량과 소변 횟수를 함께 봐 주세요.'],
      red: '12시간 가까이 거의 먹지 못하거나, 소변이 6시간 이상 없거나, 입안에 하얀 반점(아구창)이 보이거나 축 처지면 소아과에 상담하세요.'
    },

    /* ---------- 수면 ---------- */
    {
      id: 'night-feed', cat: 'sleep', title: '밤중 수유 언제 줄이나',
      ask: '밤중 수유는 언제까지 해야 하나요?',
      keys: ['밤중수유', '밤중 수유', '밤수유', '밤 수유', '야간수유', '야간 수유', '밤에깨', '밤에 깨', '밤마다', '밤중'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '생후 2~3개월까지는 밤에도 1~2회 수유가 자연스러워요. 4~6개월 전후로 체중 증가와 낮 총량이 충분하면 아이가 스스로 깨지 않을 때 억지로 깨우지 않아도 돼요.',
      tips: ['밤 수유는 조명을 낮추고 최소한의 말과 눈맞춤만 해 주세요.', '낮에 충분히 먹이고 낮잠과 저녁 잠의 간격을 일정하게 해 주세요.', '밤중에 자주 깨 먹는 아이라면 체중 증가와 낮 수유량을 먼저 확인해 주세요.'],
      red: '체중이 잘 늘지 않는 아기라면 밤중 수유를 임의로 줄이지 말고 소아과와 상담하세요.',
      stageNote: {
        newborn: '생후 42일에는 밤에도 1~2회 깨서 먹는 게 정상이에요. 깨워서라도 먹이는 시기예요.',
        solids: '6개월에는 체중 증가가 충분한지 확인한 뒤 밤 수유를 조금씩 줄여 가요.',
        toddler: '13개월에는 밤에 깨도 물이나 안아 주기로 달래 보며 스스로 다시 잠드는 연습을 해요.'
      }
    },
    {
      id: 'day-night', cat: 'sleep', title: '낮밤 구분 · 수면 루틴',
      ask: '아기 낮밤 구분은 언제쯤 되나요?',
      keys: ['낮밤', '밤낮', '낮과 밤', '수면루틴', '수면 루틴', '루틴', '잠투정', '잠 투정', '재우기', '재울'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '생후 6~8주부터 밤낮이 조금씩 구분되기 시작해요. 낮에는 커튼을 열고 밝게, 밤에는 불을 끄고 조용하게 해 주는 것만으로도 아이의 몸시계가 잡혀요.',
      tips: ['낮잠은 밝고 적당히 생활 소리가 나는 곳에서 재워 주세요.', '잠자리 루틴은 목욕 → 수유 → 조용한 노래 순으로 15~20분만 일정하게 해요.', '잠들 때는 졸린 상태에서 눕혀 스스로 잠드는 연습을 시켜 주세요.'],
      red: '잠을 자다가 숨을 오래 멈추거나 쌕쌕거리며 숨이 가쁘면 바로 진료받으세요.'
    },
    {
      id: 'wonder-weeks', cat: 'sleep', title: '원더윅스 · 수면퇴행',
      ask: '4개월 수면퇴행이 왔어요',
      keys: ['원더윅스', '원더 윅스', '수면퇴행', '수면 퇴행', '4개월', '8개월', '이앓이', '성장통', '갑자기 안자', '갑자기 안 자', '잠을 안'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '5주·8~9주·4개월·8~10개월 무렵에는 발달이 빠르게 바뀌며 잠이 흐트러질 수 있어요. 원더윅스와 수면퇴행은 아이가 새로운 기술을 배우는 시기라 며칠에서 몇 주 안에 다시 안정되는 경우가 많아요.',
      tips: ['잠자리 루틴과 환경은 그대로 유지하고, 낮잠을 너무 줄이지 않게 해 주세요.', '낮에 충분히 안아 주고 놀아 주면 밤에 더 안정될 수 있어요.', '자기 전 손을 빨거나 몸을 뒤척이는 건 스스로 잠드는 연습일 수 있어요.'],
      red: '잠을 줄곧 거부하면서 열이 나거나 귀를 자꾸 만지고 보채면 중이염 등 아픈 곳이 있는지 소아과에 상담하세요.'
    },
    {
      id: 'sleep-hours', cat: 'sleep', title: '월령별 낮잠 · 수면 시간',
      ask: '월령별 수면 시간이 궁금해요',
      keys: ['낮잠', '수면시간', '수면 시간', '잠시간', '잠 시간', '몇시간', '몇 시간', '잠을', '안 자요', '깨서', '자다가'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '신생아는 하루 14~17시간(낮잠 여러 번), 6개월은 12~16시간(낮잠 2~3회), 13개월은 11~14시간(낮잠 1~2회)이 흔해요. 아이마다 차이가 커서 하루 총합과 낮 컨디션으로 봐 주세요.',
      tips: ['낮잠이 너무 늦게 끝나면 저녁 잠이 늦어져요. 6개월 이후엔 오후 4~5시 전에 마무리해 주세요.', '잠들기 1시간 전에는 조명을 낮추고 자극적인 장난감을 치워 주세요.', '하루 수면이 평소보다 1시간 이상 짧거나 길면 낮잠 횟수를 조정해 보세요.'],
      red: '잠을 자다가 숨을 멈추거나 쌕쌕거리거나, 낮에 너무 처져 잘 깨지 않으면 소아과에 상담하세요.',
      stageNote: {
        newborn: '생후 42일은 하루 14~17시간을 여러 번 나눠 자요. 낮잠과 밤잠의 경계가 아직 흐려요.',
        solids: '6개월은 하루 12~16시간, 낮잠 2~3회가 흔해요.',
        toddler: '13개월은 하루 11~14시간, 낮잠 1~2회로 줄어드는 시기예요.'
      }
    },

    /* ---------- 배변 ---------- */
    {
      id: 'poop-color', cat: 'diaper', title: '녹변 · 황금변 · 혈변 구분',
      ask: '녹변이 나와요, 괜찮을까요?',
      keys: ['녹변', '녹색변', '녹색 변', '초록변', '초록 변', '황금변', '노란변', '혈변', '피변', '흰변', '회색변', '하얀변', '변색', '변 색', '변색깔', '대변색', '변에피', '변에 피', '변'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '묽은 황금빛·황록색 변은 정상 범위예요. 철분이 든 분유나 녹황색 이유식, 장이 빨리 비워질 때도 녹변을 볼 수 있어요. 다만 흰색·회색 변, 선홍색 혈변, 검은 변은 바로 병원에 보여 주세요.',
      tips: ['녹변 자체는 아이가 잘 먹고 잘 지고 컨디션이 좋으면 크게 걱정하지 않아도 돼요.', '기저귀에 이상한 변이 보이면 사진을 찍어 두면 진료 때 큰 도움이 돼요.', '분유 브랜드나 철분제를 바꾼 뒤라면 녹변이 흔해요.'],
      red: '흰색·회색 변, 붉은 혈변이 섞인 변, 새까만 변이 나오면 기다리지 말고 바로 소아과에 보여 주세요.',
      stageNote: { newborn: '생후 초기 황록색의 묽은 변은 정상이에요. 모유 먹는 아기는 하루 여러 번 묽게 볼 수 있어요.' }
    },
    {
      id: 'constipation', cat: 'diaper', title: '변비 · 대변을 안 봐요',
      ask: '아기가 3일째 대변을 안 봐요',
      keys: ['변비', '대변', '안봐', '안 봐', '몰아서', '토끼똥', '딱딱', '굳은', '힘들어', '힘줘', '응가', '쉬', '설사', '묽은'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '모유 아기는 며칠 안 볼 수도 있고, 분유·이유식 아기는 하루 1~3회에서 2~3일에 1회까지 범위가 넓어요. 배가 부드럽고 잘 먹고 잘 자면 지켜봐도 돼요. 변이 단단하고 힘들어하면 수분과 이유식 구성을 조정해 보세요.',
      tips: ['이유식 중에는 물을 조금씩 먹이고, 배·자두 퓨레를 시도해 보세요.', '배를 시계 방향으로 부드럽게 마사지해 주고 다리를 자전거 타듯 움직여 주세요.', '대변 횟수와 상태(묽음·보통·단단)를 기록해 두면 상담 때 도움이 돼요.'],
      red: '배가 빵빵하게 땅기거나 토하며 울고, 변에 피가 섞이거나 3일 넘게 힘들어하면 소아과에 상담하세요.',
      stageNote: { solids: '이유식 후 변이 굳으면 물과 배·자두 퓨레를 조금씩 시도해 보세요.' }
    },
    {
      id: 'diaper-rash', cat: 'diaper', title: '기저귀 발진 · 소변 횟수',
      ask: '기저귀 발진이 생겼어요',
      keys: ['기저귀발진', '기저귀 발진', '발진', '짓무름', '붉은', '빨간', '뽀루지', '소변', '쉬', '오줌', '기저귀', '물티슈'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '기저귀 발진은 젖은 기저귀에 오래 닿아 생기는 경우가 많아요. 기저귀를 자주 갈고, 물로 살살 씻긴 뒤 잘 말려 공기가 통하게 해 주세요. 산화아연 성분의 보호 크림이 도움이 돼요.',
      tips: ['물티슈보다 흐르는 미지근한 물로 씻기고, 부드러운 수건으로 두드려 말려 주세요.', '하루 몇 번 기저귀를 벗겨 뽀송하게 공기를 쐬어 주세요.', '소변은 하루 6회 이상이면 수분이 충분하다는 신호예요(6주 기준).'],
      red: '발진이 3일 이상 계속되거나 물집·노란 딱지·진물이 생기고, 소변이 6시간 이상 없으면 소아과에 보여 주세요.'
    },

    /* ---------- 건강 ---------- */
    {
      id: 'fever-38', cat: 'health', title: '38도 발열 대처',
      ask: '체온이 38도예요, 어떻게 해야 하나요?',
      keys: ['38도', '38.0', '38.2', '38.5', '39도', '발열', '열', '고열', '미열', '체온', '열이', '열날', '열 나', '열나'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '생후 3개월 미만 아기는 38.0°C 이상이면 바로 소아과나 응급실에 연락하세요. 3개월 이후는 38.0°C 이상이거나 아이가 힘들어할 때 해열제를 쓰고, 38.5°C가 넘거나 축 처지면 같은 날 진료를 받는 게 안전해요.',
      tips: ['옷을 얇게 입히고 물을 조금씩 자주 먹여 주세요.', '열이 있을 때도 땀을 흘리게 덮어 재우지 마세요.', '해열제를 먹인 뒤 30~60분에 다시 재고, 이후 2~4시간 간격으로 체온을 확인해 주세요.'],
      red: '생후 3개월 미만 38.0°C 이상, 경련, 숨이 가쁘거나 입술이 파래짐, 축 처져 깨지 않음, 반나절 넘게 잘 안 먹으면 지체 없이 응급실로 가세요.',
      stageNote: {
        newborn: '생후 42일은 3개월 미만이에요. 38.0°C 이상이면 해열제를 임의로 먹이기 전에 먼저 소아과·응급실에 연락하세요.',
        solids: '6개월은 38.0°C 이상이며 힘들어할 때 소아과 지시대로 해열제를 써요.',
        toddler: '13개월은 38.0°C 이상이거나 힘들어할 때 해열제를 쓰고, 38.5°C가 넘거나 처지면 진료를 받아요.'
      }
    },
    {
      id: 'fever-med', cat: 'health', title: '해열제 기준 · 간격',
      ask: '해열제는 언제 어떻게 먹이나요?',
      keys: ['해열제', '타이레놀', '부루펜', '아세트아미노펜', '이부프로펜', '투약', '열약', '다음약', '간격', '약'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '해열제는 보통 38.0°C 이상이거나 아이가 힘들어할 때, 체중에 맞는 용량으로 소아과 지시대로 먹여요. 같은 성분은 4~6시간 이상 간격을 지키고 하루 최대 횟수를 넘기지 않아요.',
      tips: ['아세트아미노펜은 생후부터, 이부프로펜은 보통 생후 6개월 이후에 쓰니 약사·소아과 확인이 필요해요.', '다른 성분으로 바꿔 탈 때도 한 번에 한 성분씩, 간격을 확인해 주세요.', '먹인 시간은 위의 해열제 타이머에 남겨 두면 헷갈리지 않아요.'],
      red: '3개월 미만 아기에게는 소아과 지시 없이 해열제를 먹이지 말고, 약을 먹였는데도 1시간이 지나도 축 처지면 진료받으세요.'
    },
    {
      id: 'heat-rash', cat: 'health', title: '태열 · 아토피 · 피부 건조',
      ask: '태열이 올라왔어요',
      keys: ['태열', '아토피', '피부', '건조', '습진', '뽀루지', '볼빨개', '얼굴', '올라와', '올라', '딱지'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '생후 2~3주~2개월 무렵 볼·이마에 좁쌀 같은 뽀루지와 붉은기가 오르는 태열은 흔해요. 미지근한 물로 짧게 씻기고 보습을 충분히 해 주면 대부분 좋아져요.',
      tips: ['목욕은 37~38°C 미지근한 물로 5~10분, 순한 세정제를 조금만 써요.', '씻은 뒤 3분 안에 순한 보습제를 듬뿍 발라 주세요.', '방은 너무 덥지 않게 20~22°C, 습도 50~60%로 유지해 주세요.'],
      red: '진물이 나거나 노란 딱지가 앉고 번지는 경우, 아이가 너무 가려워하거나 밤에 못 잘 만큼 심하면 소아과·피부과에 보여 주세요.'
    },
    {
      id: 'cold-redflag', cat: 'health', title: '감기 · 콧물 · 응급 신호',
      ask: '콧물과 기침이 나는데 병원에 가야 하나요?',
      keys: ['감기', '콧물', '기침', '호흡', '가쁜', '쌕쌕', '응급', '경련', '축처', '처짐', '파래', '파란', '구토', '울음'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '콧물·가벼운 기침만 있고 잘 먹고 잘 자면 집에서 지켜보며 수분을 충분히 챙겨 주세요. 다만 생후 3개월 미만이거나, 숨이 가쁘거나 축 처지는 등 아래 응급 신호가 하나라도 있으면 바로 진료가 필요해요.',
      tips: ['베개를 살짝 높여 주고, 방을 건조하지 않게 해 주세요.', '콧물이 많으면 생리식염수로 코를 부드럽게 닦아 주세요.', '체온·수유량·수면을 기록해 두면 진료 때 경과를 정확히 말할 수 있어요.'],
      red: '숨이 가쁘고 갈비뼈 아래가 들어가며 쌕쌕거리거나 입술이 파래지면 즉시 응급실로, 3개월 미만 아기는 열이 38.0°C 이상이면 바로 연락하세요.'
    },
    {
      id: 'vaccine', cat: 'health', title: '예방접종 후 관리 · 접종 일정',
      ask: '예방접종 후 열이 나요',
      keys: ['예방접종', '접종', '주사', '백신', 'BCG', '폐구균', '접종후', '접종 부작용', 'DTaP', '로타', '히브', 'Hib', 'MMR', '수두', 'A형간염', '일본뇌염', '접종일정', '접종 일정'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '예방접종 후 24~48시간 안에 미열, 접종 부위 붉어짐·붓기, 보채는 모습이 흔해요. 대부분 1~2일 안에 가라앉으니 수분을 충분히 먹이고 안아 주며 지켜봐요.',
      tips: ['접종 부위는 문지르지 말고 깨끗하게 유지해 주세요.', '목욕은 접종 당일 저녁에도 미지근한 물로 짧게 해도 돼요.', '접종 후 48시간은 체온을 하루 2~3번 확인해 주세요.'],
      red: '38.0°C 이상의 열이 48시간 넘게 이어지거나, 접종 부위가 크게 붓고 곪거나, 경련·심한 보챔이 있으면 바로 소아과에 연락하세요.',
      stageNote: {
        newborn: '생후 42일 — 이번 달 B형간염 2차를 챙기고, 18일 뒤 2개월차에 DTaP·IPV·Hib·폐렴구균·로타 1차를 맞아요. 접종 당일 38.0°C 이상이면 미루고 먼저 소아과에 상담하세요.',
        solids: '6개월 — B형간염 3차와 DTaP·IPV·Hib·폐렴구균·로타 3차 차례이고, 12개월부터 MMR·수두·A형간염·일본뇌염을 시작해요.',
        toddler: '13개월 — 12~15개월 접종(MMR 1차·수두·Hib·폐렴구균 추가)과 12~23개월 A형간염 1차·일본뇌염 1차를 챙기고, 15개월에 DTaP 4차를 맞아요.'
      }
    },

    /* ---------- 이유식 ---------- */
    {
      id: 'food-start', cat: 'food', title: '이유식 시작 시기 · 준비 신호',
      ask: '이유식은 언제부터 시작하나요?',
      keys: ['이유식시작', '이유식 시작', '이유식언제', '이유식 언제', '시작시기', '6개월', '4개월', '이유식', '숟가락', '앉기', '목가누'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '이유식은 보통 만 4~6개월 사이에 시작해요. 목을 가누고, 어른이 먹는 것을 관심 있게 보고, 숟가락을 혀로 밀어내지 않을 때가 시작 신호예요. 첫 이유식은 철분을 챙긴 쌀미음 10배죽 한두 숟갈이면 충분해요.',
      tips: ['첫 시도는 오전에 하고, 한 번에 한 재료만 3일 간격으로 시도해요.', '수유와 이유식은 따로 떼어 생각하지 말고, 그날 아이가 원하는 만큼 조절해요.', '먹는 동안은 아이를 곧게 앉혀 주고 시선을 계속 맞춰 주세요.'],
      red: '4개월 전에 시작하거나, 이유식 후 입 주변이 붓거나 숨이 힘들어하면 멈추고 바로 소아과에 상담하세요.',
      stageNote: {
        newborn: '생후 42일은 아직 모유·분유만으로 충분해요. 만 4~6개월에 시작해요.',
        solids: '6개월이면 이유식 1~2회와 분유·모유 500~700ml를 함께 챙겨요.',
        toddler: '13개월은 유아식으로 넘어가며 하루 세 끼와 간식을 규칙적으로 챙겨요.'
      }
    },
    {
      id: 'food-stage', cat: 'food', title: '10배죽 · 7배죽 · 이유식 단계',
      ask: '10배죽은 어떻게 만드나요?',
      keys: ['10배죽', '10배', '7배죽', '7배', '쌀미음', '미음', '죽', '토핑', 'BLW', '입자', '단계'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '초기 이유식은 쌀 10g에 물 100ml로 끓인 10배죽에서 시작해요. 아이가 잘 먹으면 7배죽으로 조금씩 되직하게 하고, 7~8개월부터는 으깬 입자와 토핑으로 넓혀 가요.',
      tips: ['쌀 10g + 물 100ml를 10~15분 끓여 체에 거르거나 믹서로 곱게 갈아요.', '처음 3일은 쌀미음만, 반응이 좋으면 새 재료를 하나씩 더해요.', '큐브로 소분해 냉동하면 3일치를 편하게 쓸 수 있어요.'],
      red: '먹은 뒤 구토·설사·발진이 생기거나, 이유식 후 변이 2~3일 이상 딱딱하게 굳으면 재료와 농도를 조정하고 소아과에 상담하세요.',
      stageNote: { solids: '6개월 초기에는 10배죽 30ml 한두 숟갈부터 시작해 보세요.' }
    },
    {
      id: 'food-allergy', cat: 'food', title: '이유식 알레르기 3일 규칙',
      ask: '새 재료 알레르기 테스트는 어떻게 하나요?',
      keys: ['알레르기', '새재료', '새 재료', '3일', '삼일', '계란', '우유', '땅콩', '생선', '두드러기', '테스트'],
      stages: ['solids', 'toddler'],
      short: '새 재료는 한 번에 한 가지, 같은 양으로 3일 동안 시도해요. 3일 동안 발진·구토·설사·보채기가 없으면 통과예요. 견과·계란·우유·생선 같은 알레르기 유발 가능 재료는 오전에 소량부터 시작해요.',
      tips: ['처음에는 오전에 1~2숟갈만, 나머지는 평소 먹던 이유식으로 채워요.', '발진·구토·설사가 나타나면 그 재료를 멈추고 사진을 찍어 두세요.', '한 번 반응이 있었다고 모두 평생 알레르기는 아니니 소아과와 확인해요.'],
      red: '입술·눈이 붓거나 온몸에 두드러기가 퍼지고 숨이 힘들어하면 즉시 119·응급실로 가세요.'
    },
    {
      id: 'food-refuse', cat: 'food', title: '이유식 거부 · 양 조절',
      ask: '아기가 이유식을 거부해요',
      keys: ['이유식거부', '이유식 거부', '이유식안', '이유식 안', '안먹', '안 먹', '양', '편식', '식사', '입닫', '고개', '뱉'],
      stages: ['solids', 'toddler'],
      short: '이유식을 처음 시작할 때는 입을 닫거나 혀로 밀어내는 것이 정상이에요. 하루 1~2숟갈만 먹어도 충분하고, 억지로 먹이면 식사에 대한 거부감이 생길 수 있어요.',
      tips: ['아이가 고개를 돌리거나 입을 닫으면 바로 멈추고 다음 끼에 다시 시도해요.', '한 끼에 15~20분을 넘기지 않고, 먹는 것에 온 신경을 맞춰 주세요.', '새 재료를 거부해도 5~10번 반복해 제안해 보면 받아들이는 경우가 많아요.'],
      red: '이유식을 거의 먹지 않으면서 체중이 줄거나, 삼키지 못하고 사레들려 기침·얼굴이 붉어지면 소아과에 상담하세요.',
      stageNote: {
        solids: '6개월에는 분유·모유가 주식이에요. 이유식은 1~2숟갈부터 천천히 늘려요.',
        toddler: '13개월에는 한 끼 식사 20분 안에 마치고, 간식은 하루 1~2번으로 조절해요.'
      }
    },

    /* ---------- 발달 ---------- */
    {
      id: 'milestones', cat: 'growth', title: '뒤집기 · 배밀이 · 걷기',
      ask: '뒤집기와 배밀이는 언제쯤 하나요?',
      keys: ['뒤집기', '배밀이', '기기', '기어', '걷기', '걸음마', '목가누', '가누기', '앉기', '잡고서', '서기', '발달'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '목 가누기는 3~4개월, 뒤집기는 4~6개월, 배밀이·기기는 6~9개월, 걷기는 10~15개월 무렵이 흔해요. 아이마다 차이가 커서 두 달 정도 빠르거나 늦는 건 흔한 일이에요.',
      tips: ['터미타임을 하루 여러 번, 깨어 있을 때마다 짧게 해 주세요.', '바닥에 충분히 시간을 주고, 장난감을 조금 멀리 두어 움직임을 유도해 보세요.', '아이 시선 높이에서 눈을 맞추고 말을 걸어 주면 발달에 도움이 돼요.'],
      red: '6개월에 목을 가누지 못하거나, 두 달 넘게 이전 발달이 그대로이거나, 몸 한쪽만 자주 쓰면 소아과에서 발달 상담을 받아 보세요.',
      stageNote: {
        newborn: '생후 42일에는 아직 목을 거의 가누지 못해요. 깨어 있을 때 짧은 터미타임이 좋아요.',
        solids: '6개월 전후에는 뒤집기와 배밀이 연습을 할 때예요.',
        toddler: '13개월에는 잡고 서기·걸음마를 연습하는 시기예요. 넘어져도 다치지 않게 주변을 정리해 주세요.'
      }
    },
    {
      id: 'speech-grow', cat: 'growth', title: '옹알이 · 언어 자극 · 발달 걱정',
      ask: '아기 발달이 조금 느린 것 같아요',
      keys: ['옹알이', '언어', '말', '눈맞춤', '걱정', '또래', '반응', '웃음', '사회성', '지연', '느린', '발달이'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '생후 2개월에는 눈을 맞추고 웃고, 6개월에는 옹알이를 시작하고, 13개월에는 첫 단어가 나오는 아이도 있어요. 또래와 비교하기보다 한 달 전 우리 아이와 비교해 보세요.',
      tips: ['아이가 소리를 낼 때마다 따라 말해 주고, 짧고 다정하게 반응해 주세요.', '책을 보며 이름을 불러 주는 시간을 하루 5분만 가져 보세요.', '한 달에 한 번 같은 놀이·같은 자세로 사진을 찍어 발달을 기록해 보세요.'],
      red: '이름을 불러도 반응이 거의 없거나, 눈을 잘 안 맞추거나, 한 달 넘게 새 동작·소리가 늘지 않으면 소아과에서 발달 검사를 상담하세요.'
    },

    /* ---------- 연년생 ---------- */
    {
      id: 'siblings-rhythm', cat: 'siblings', title: '연년생 하루 리듬 · 동시 육아',
      ask: '연년생 두 아이 리듬은 어떻게 잡나요?',
      keys: ['연년생', '둘째', '첫째', '동시육아', '동시 육아', '한꺼번에', '리듬', '동선', '두 아이', '아이 둘'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '연년생은 두 아이의 수유·낮잠 시간을 나란히 적어 겹치는 시간을 만드는 게 핵심이에요. 아기의 수유·낮잠과 큰 아이의 간식·놀이 순서를 정해 하루를 한 번에 굴려 보세요.',
      tips: ['아기 낮잠 1회와 큰 아이 낮잠 1회를 겹치게 맞춰 보세요.', '큰 아이가 아기 수유 시간에 할 놀이(퍼즐·그림책)를 바구니에 미리 준비해 두세요.', '하루 10분이라도 큰 아이와 둘만의 시간을 먼저 만들어 주세요.'],
      red: '큰 아이가 갑자기 아기를 때리거나, 아기가 6개월 넘게 잘 먹지 않고 체중이 늘지 않으면 소아과나 육아 상담에 기대 보세요.',
      stageNote: { newborn: '생후 42일 아기와 13개월 큰 아이는 낮잠 1회를 겹쳐 주면 엄마가 숨 돌릴 시간이 생겨요.' }
    },
    {
      id: 'siblings-safe', cat: 'siblings', title: '형제 안전 · 질투 달래기',
      ask: '첫째가 둘째를 질투해요',
      keys: ['질투', '형제', '자매', '안전', '아기랑', '때리', '물어', '꼬집', '퇴행', '안아'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '큰 아이가 아기를 때리거나 퇴행하는 건 사랑을 빼앗길까 봐 느끼는 자연스러운 마음이에요. 혼내기보다 큰 아이의 마음을 먼저 말로 읽어 주고, 아기와 별개로 둘만의 시간을 자주 만들어 주세요.',
      tips: ['아기가 자고 있을 때 큰 아이가 아기 옆에 가까이 가지 않게 안전 동선을 정해 두세요.', '“아기가 싫어?”보다 “엄마를 아기랑 나눠 쓰는 게 힘들지?”라고 물어봐 주세요.', '아기 앞에서 큰 아이를 먼저 안아 주고 칭찬을 자주 해 주세요.'],
      red: '큰 아이가 아기를 다치게 하는 행동이 반복되거나, 아기 몸에 멍·발진처럼 보이는 자국이 생기면 바로 소아과에 보여 주세요.'
    },

    /* ---------- 엄마 ---------- */
    {
      id: 'postpartum', cat: 'mom', title: '산후 몸 회복 · 오로',
      ask: '산후 오로와 몸 회복이 궁금해요',
      keys: ['산후', '오로', '회복', '출산', '통증', '체력', '붓기', '회음', '제왕', '상처'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '출산 후 오로는 보통 4~6주 동안 나오며, 붉은색에서 갈색·흰색으로 옅어져요. 회복 속도는 사람마다 달라요. 무리하지 말고 누워 쉴 수 있을 때 자고, 물과 단백질을 충분히 챙겨 주세요.',
      tips: ['오로 패드는 2~3시간마다 갈고, 출혈량을 적어 두면 상담에 도움이 돼요.', '회음부 상처는 따뜻한 물로 씻고 잘 말려 주며, 통증이 심하면 진통제 복용 가능 여부를 병원에 물어보세요.', '산후 2주가 지나도 통증·붓기가 심하거나 배뇨가 힘들면 산부인과에 상담하세요.'],
      red: '오로에서 큰 핏덩이가 나오거나 피가 갑자기 많아지고, 열이 나거나 악취가 나면 바로 산부인과에 연락하세요.',
      stageNote: { newborn: '출산 6주 전후예요. 오로가 갈색·흰색으로 옅어지고 있어도 일상 복귀는 천천히 해요.' }
    },
    {
      id: 'mom-burnout', cat: 'mom', title: '수유통 · 젖몸살 · 엄마 번아웃',
      ask: '젖몸살과 수유통이 너무 심해요',
      keys: ['수유통', '젖몸살', '유선염', '가슴', '울혈', '번아웃', '우울', '지쳐', '지침', '울고', '눈물', '산후우울', '힘들'],
      stages: ['newborn', 'solids', 'toddler'],
      short: '젖몸살은 가슴에 단단한 덩어리와 통증, 열이 함께 오는 경우가 많아요. 자주 물리고 수유 전 가슴을 부드럽게 마사지해 주세요. 마음이 지치는 건 엄마라면 누구나 겪는 일이에요.',
      tips: ['수유 간격을 2~3시간으로 유지하고, 남는 젖은 손으로 가볍게 짜내 주세요.', '엄마가 잠들 수 있을 때 먼저 누워 쉬고, 가족에게 30분만이라도 도움을 요청해 보세요.', '기분이 가라앉고 잠이 안 오는 날이 2주 넘게 이어지면 산부인과·정신건강복지센터에 꼭 말해 주세요.'],
      red: '가슴이 붉게 붓고 38.0°C 이상 열이 나며 통증이 심하면 유선염일 수 있어 빨리 산부인과에 진료받으세요. 스스로를 해치고 싶은 마음이 들면 즉시 가족과 정신건강 위기상담(1577-0199)에 연락하세요.'
    }
  ];

  const COACH_QUOTES = [
    '완벽한 엄마보다, 오늘 곁에 있어 준 엄마가 아이에게는 가장 큰 안식처예요.',
    '아이의 하루는 길고, 엄마의 하루는 짧아요. 오늘도 애쓴 당신의 하루를 조금 더 다정하게 안아 주세요.',
    '잘 크고 있는지 매일 확인하고 싶은 마음, 그 마음이 이미 사랑 그 자체예요.',
    '잠 못 이룬 밤이 쌓여도, 아이는 그 사이 조금씩 자라고 있어요.',
    '오늘의 수유, 오늘의 기저귀, 그 사소한 반복이 아이를 세상에 단단히 붙여 주는 일이에요.',
    '엄마가 쉬어도 괜찮아요. 잠깐 멈춘 하루 위에 내일 또 아이가 자랄 테니까요.',
    '아이는 엄마가 해 준 일을 기억하지 못해도, 엄마가 준 느낌은 평생 기억해요.',
    '작은 손이 꼭 잡아 주는 순간, 세상에서 가장 큰 안심이 엄마에게도 생겨요.',
    '다른 엄마와 비교하지 않아도 괜찮아요. 우리 아이는 우리 집의 속도로 자라고 있어요.',
    '오늘 조금 지쳤다면, 그건 당신이 그만큼 가까이에서 사랑했다는 증거예요.',
    '아기가 잘 먹고, 잘 자고, 잘 웃는 평범한 하루가 사실은 가장 큰 기적이에요.',
    '엄마의 목소리는 아이에게 세상 첫 번째 안식처이자 첫 번째 노래예요.',
    '밤중에 깨는 아이를 달래며 보낸 시간도, 나중에 돌아보면 사랑으로 빛나는 기억이 돼요.',
    '아이가 자라는 만큼 엄마도 자라요. 서툴러도 괜찮아요, 오늘도 최선을 다했으니까요.',
    '엄마라는 이름은 완벽해서 받는 게 아니라, 매일 다시 아이에게 손을 내밀어서 받는 이름이에요.'
  ];

  const COACH_QUICK_CATS = {
    feed: ['feed', 'sleep'], diaper: ['diaper'], food: ['food'], hospital: ['health'],
    vaccine: ['health'], checkup: ['health', 'growth'],
    shopping: ['diaper', 'feed'], photo: ['growth'], sns: [], sound: ['sleep'], community: ['siblings', 'mom']
  };

  function coachCatLabel(id) {
    const c = COACH_CATS.find(function (x) { return x.id === id; });
    return c ? c.label : '';
  }
  function coachKbById(id) {
    return COACH_KB.find(function (e) { return e.id === id; }) || null;
  }
  function coachNorm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[\s,·.?!~'"“”‘’()\-]/g, '');
  }

  /* ---------- Chat history (per child: bh_coach_chat@<childId>) ---------- */
  function coachChatKey() {
    return 'bh_coach_chat@' + activeChildId();
  }
  function coachChatGet() {
    const raw = lsGet(coachChatKey());
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (m) {
        return m && (m.role === 'user' || m.role === 'coach') && typeof m.text === 'string' && m.text;
      }).slice(-COACH_CHAT_MAX);
    } catch (e) { return []; }
  }
  function coachChatSave(list) {
    lsSet(coachChatKey(), JSON.stringify(list.slice(-COACH_CHAT_MAX)));
  }

  /* ---------- Knowledge search ---------- */
  function kbScore(e, q, nq) {
    let s = 0;
    const titleN = coachNorm(e.title);
    if (titleN === nq) s += 20;
    else if (nq.length >= 2 && titleN.indexOf(nq) !== -1) s += 9;
    (e.keys || []).forEach(function (k) {
      const kn = coachNorm(k);
      if (!kn) return;
      if (nq === kn) s += 14;
      else if (nq.indexOf(kn) !== -1) s += 8 + Math.min(4, kn.length * 0.5);
      else if (kn.indexOf(nq) !== -1 && nq.length >= 2) s += 5;
    });
    const hayN = coachNorm(e.title + ' ' + coachCatLabel(e.cat) + ' ' + e.short + ' ' + (e.tips || []).join(' ') + ' ' + (e.red || ''));
    const toks = String(q || '').toLowerCase().split(/[\s,.?!~·]+/).filter(function (t) { return t.length >= 2; });
    let hit = 0;
    toks.forEach(function (t) { if (hayN.indexOf(coachNorm(t)) !== -1) hit++; });
    s += hit * 2;
    if (hayN.indexOf(nq) !== -1 && nq.length >= 3) s += 3;
    return s;
  }
  function kbSearch(q, limit) {
    const nq = coachNorm(q);
    if (!nq) return [];
    const scored = [];
    COACH_KB.forEach(function (e) {
      const sc = kbScore(e, q, nq);
      if (sc > 0) scored.push({ e: e, score: sc });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, limit || 8);
  }
  function coachStagePicks(stage) {
    const all = COACH_KB.filter(function (e) { return e.stages.indexOf(stage) !== -1; });
    const withNote = all.filter(function (e) { return e.stageNote && e.stageNote[stage]; });
    const rest = all.filter(function (e) { return !(e.stageNote && e.stageNote[stage]); });
    return withNote.concat(rest);
  }

  /* ---------- Daily quote ---------- */
  function coachQuoteInfo(now) {
    const dayKey = new Date(now).toDateString();
    const base = Math.floor(startOfToday(now) / 86400000) % COACH_QUOTES.length;
    if (coachQuoteDate !== dayKey) {
      coachQuoteDate = dayKey;
      let saved = null;
      try {
        const raw = ssGet('bh_coach_quote');
        if (raw) {
          const o = JSON.parse(raw);
          if (o && o.day === dayKey && typeof o.idx === 'number') saved = o.idx;
        }
      } catch (e) { /* ignore */ }
      coachQuoteIdx = saved != null ? ((saved % COACH_QUOTES.length) + COACH_QUOTES.length) % COACH_QUOTES.length : base;
    }
    return { idx: coachQuoteIdx, text: COACH_QUOTES[coachQuoteIdx], n: COACH_QUOTES.length };
  }
  function coachQuoteNext(now) {
    const info = coachQuoteInfo(now);
    coachQuoteIdx = (info.idx + 1) % COACH_QUOTES.length;
    ssSet('bh_coach_quote', JSON.stringify({ day: new Date(now).toDateString(), idx: coachQuoteIdx }));
  }

  /* ---------- Personalized answer builder ---------- */
  function coachLogContext(cat, stage, day, now) {
    if (!day) return '';
    if (cat === 'feed') {
      let s = '오늘 분유 ' + day.totalMl + 'ml · 모유 ' + day.breastCount + '회를 기록했어요.';
      if (day.lastMilk != null) s += ' 마지막 수유 후 ' + fmtElapsed(now - day.lastMilk) + ' 지났어요.';
      return s;
    }
    if (cat === 'sleep') return '오늘 ' + fmtDur(day.sleepMin) + ' 잤어요.' + (day.sleeping ? ' 지금 수면 중이에요.' : '');
    if (cat === 'diaper') return '오늘 소변 ' + day.pee + '회 · 대변 ' + day.poop + '회를 기록했어요.';
    if (cat === 'health') {
      const t = getLastTemp(now);
      let s = hasTempReading(t) ? '오늘 마지막 체온은 ' + t.value.toFixed(1) + '°C예요.' : '오늘 체온 기록은 아직 없어요.';
      const medAt = Number(lsGet(ck(K.medAt))) || 0;
      if (medAt && medAt <= now) s += ' 해열제를 먹인 지 ' + fmtElapsed(now - medAt) + ' 지났어요.';
      return s;
    }
    if (cat === 'food') {
      const todayMeals = foodMealsToday(now);
      if (!todayMeals.length) return '오늘 이유식 기록은 아직 없어요.';
      const tot = foodTotalText(todayMeals);
      return '오늘 이유식 ' + todayMeals.length + '회' + (tot ? ' · 총 ' + tot : '') + (todayMeals[0] ? ' · 최근 ' + todayMeals[0].name : '') + '를 기록했어요.';
    }
    return '';
  }

  function coachQaMatch(q) {
    const nq = coachNorm(q);
    if (!nq) return null;
    let found = null;
    Object.keys(QA).forEach(function (w) {
      if (found) return;
      const set = QA[w];
      Object.keys(set).forEach(function (k) {
        if (found) return;
        (set[k] || []).forEach(function (item) {
          if (found || !item || !item.q) return;
          const n = coachNorm(item.q);
          if (!n) return;
          if (n === nq || (nq.length >= 4 && nq.indexOf(n) !== -1) || (n.length >= 4 && n.indexOf(nq) !== -1)) found = item;
        });
      });
    });
    return found;
  }

  function coachKbReply(entry, q, stage, day, now) {
    const name = getName();
    const ageLine = ageLineText(stage);
    const parts = [];
    parts.push(name + ' 엄마, "' + q + '"에 대해 알려드릴게요.');
    parts.push('');
    parts.push('한 줄 정리 — ' + entry.short);
    if (entry.tips && entry.tips.length) {
      parts.push('');
      parts.push('함께 챙기면 좋아요');
      entry.tips.forEach(function (t) { parts.push('· ' + t); });
    }
    const sn = entry.stageNote && entry.stageNote[stage];
    if (sn) { parts.push(''); parts.push('지금 ' + name + ' · ' + ageLine + ' — ' + sn); }
    const ctx = coachLogContext(entry.cat, stage, day, now);
    if (ctx) { parts.push(''); parts.push('오늘 ' + name + ' 기록 — ' + ctx); }
    return { text: parts.join('\n'), red: entry.red || '', kb: entry.id };
  }

  function detectCareCat(q) {
    const s = String(q || '');
    if (/연년생|첫째|둘째|형제|자매/.test(s)) return 'siblings';
    if (/엄마|산후|우울|번아웃|지쳐|지침|젖몸살|수유통/.test(s)) return 'mom';
    if (/열|체온|기침|콧물|감기|해열|구토|호흡|경련|발진|태열|아토피|접종/.test(s)) return 'health';
    if (/변비|대변|변|기저귀|소변|쉬|오줌|응가|설사/.test(s)) return 'diaper';
    if (/수유|분유|모유|젖|트림|게워|토해|토함|배앓이/.test(s)) return 'feed';
    if (/잠|수면|낮잠|밤중|밤에|원더윅스|퇴행/.test(s)) return 'sleep';
    if (/이유식|음식|밥|재료|알레르기|편식/.test(s)) return 'food';
    if (/뒤집|배밀|기어|걷|발달|옹알|말|눈맞춤/.test(s)) return 'growth';
    return '';
  }

  function coachGenericReply(q, stage, day, now) {
    const name = getName();
    const ageLine = ageLineText(stage);
    const cat = detectCareCat(q);
    const careMap = {
      feed: '수유 간격과 오늘 먹은 양을 적어 두고, 배고파 보이면 시계보다 아이 반응을 먼저 봐 주세요. 수유 뒤 트림을 시키고 15분 정도 세워 안아 주세요.',
      sleep: '낮에는 밝게, 밤에는 어둡고 조용하게 환경을 나누고, 잠들기 전 목욕 → 수유 → 조용한 노래 순으로 15~20분 루틴을 이어 주세요.',
      diaper: '기저귀는 자주 갈고 물기만 살짝 닦아 잘 말려 주세요. 변의 색·묽기·횟수와 소변 횟수를 사진이나 기록으로 남겨 두면 진료에 도움이 돼요.',
      health: '체온을 30~60분 간격으로 다시 재고, 옷은 얇게 입혀 실내를 22~24°C·습도 50~60%로 맞춰 주세요. 물을 조금씩 자주 먹여 주세요.',
      food: '한 번에 한 재료만 3일 간격으로 시도하고, 고개를 돌리거나 입을 닫으면 억지로 먹이지 말고 다음 끼에 다시 시도해 주세요.',
      growth: '컨디션이 좋은 날 이번 주 모습을 사진·영상으로 남겨 한 달 전과 비교해 보세요. 또래보다 조금 느려도 아이만의 속도가 있어요.',
      siblings: '두 아이의 수유·낮잠 시간을 나란히 적어 겹치는 시간을 만들고, 하루 10분이라도 큰 아이와 둘만의 시간을 만들어 주세요.',
      mom: '잠든 틈에라도 물 한 잔 마시고 숨을 고르며, 힘든 날이 이틀 넘게 이어지면 가족이나 전문가에게 꼭 말해 주세요.'
    };
    const care = careMap[cat] || '평소처럼 수유·수면·기저귀 기록을 남기고, 어제와 달라진 점을 시간 순으로 적어 보세요.';
    const ctx = coachLogContext(cat, stage, day, now) ||
      ('분유 ' + day.totalMl + 'ml · 수면 ' + fmtDur(day.sleepMin) + ' · 기저귀 ' + day.diaperTotal + '회를 기록했어요.');
    const text = name + ' 엄마, "' + q + '"에 대해 차근차근 짚어 드릴게요.\n\n' +
      '1. 먼저 확인해 주세요 — 체온, 오늘 먹은 양과 횟수, 기저귀(소변·대변), 잠든 시간, 기분과 표정을 한 곳에 적어 보면 달라진 점이 더 빨리 보여요.\n' +
      '2. 집에서 해 주세요 — ' + care + '\n' +
      '3. 오늘 ' + name + '(' + ageLine + ') 기록 — ' + ctx + '\n\n' +
      '증상이 언제부터인지, 체온·먹은 양처럼 숫자로 적을 수 있는 것들을 함께 알려 주시면 그 부분을 더 자세히 짚어 드릴게요.';
    return {
      text: text,
      red: '이럴 땐 바로 병원에 — 생후 3개월 미만 38.0°C 이상, 숨이 가쁘거나 입술이 파래짐, 경련, 축 처지고 잘 깨지 않음, 반나절 넘게 수유·식사 거부, 24시간 소변 없음, 혈변·흰색 변, 발진이 퍼지면 지체 없이 소아과·응급실에 연락하세요.',
      kb: ''
    };
  }

  function coachBuildAnswer(q, stage, day, now) {
    const hits = kbSearch(q, 3);
    if (hits.length && hits[0].score >= 6) return coachKbReply(hits[0].e, q, stage, day, now);
    const qa = coachQaMatch(q);
    if (qa) {
      return { text: getName() + ' 엄마, 궁금하셨겠어요.\n\n' + qa.a, red: '', kb: '' };
    }
    return coachGenericReply(q, stage, day, now);
  }

  /* ---------- Ask / thread ---------- */
  function coachAsk(rawQ) {
    const q = String(rawQ || '').trim().replace(/\s+/g, ' ').slice(0, 140);
    if (!q) return false;
    const stage = getStage();
    const now = Date.now();
    const day = computeDay(stage, now);
    const list = coachChatGet();
    const history = list.slice(-6).map(function (m) { return { role: m.role, text: m.text }; });
    list.push({ role: 'user', text: q, at: now });
    coachChatSave(list);
    coachDraft = '';
    coachTab = 'chat';
    ssSet('bh_coach_tab', 'chat');
    coachOpenKb = null;
    coachClearArmedAt = 0;
    setPaneFocus('guide');
    renderPanel();
    scrollCoachToLatest();

    function appendReply(ans) {
      const cur = coachChatGet();
      cur.push({ role: 'coach', text: (ans && ans.text) || '', at: Date.now(), red: (ans && ans.red) || '', kb: (ans && ans.kb) || '' });
      coachChatSave(cur);
      if (openWidget && coachTab === 'chat') { renderPanel(); scrollCoachToLatest(); }
    }

    const cloud = window.SsukssukiCloud;
    if (cloud && cloud.askCoach) {
      const temp = getLastTemp(now);
      const v = vaxSummary(stage, now);
      const todayFoodMeals = foodMealsToday(now);
      const foodDone = todayFoodMeals.length;
      const foodDoneText = foodTotalText(todayFoodMeals);
      const medAt = Number(lsGet(ck(K.medAt))) || 0;
      const ctx = {
        question: q,
        child: { name: getName(), stage: stage, ageLine: ageLineText(stage), ageDays: Math.max(0, ageDaysFor(stage)) },
        day: {
          totalMl: day.totalMl, breastCount: day.breastCount, sleepMin: day.sleepMin, sleeping: day.sleeping,
          pee: day.pee, poop: day.poop, diaperTotal: day.diaperTotal,
          lastMilkAgoMin: day.lastMilk != null ? Math.max(0, Math.round((now - day.lastMilk) / 60000)) : null,
          foodDone: foodDone, foodTotal: 3, foodDoneText: foodDoneText, foodNames: todayFoodMeals.slice(0, 5).map(function (m) { return m.name; }),
          medAgoMin: medAt ? Math.max(0, Math.round((now - medAt) / 60000)) : null
        },
        temp: hasTempReading(temp) ? { value: temp.value, at: temp.at } : {},
        vaccinations: {
          doneExpected: v.doneExpected, expected: v.expected.length,
          due: v.due.map(function (x) { return vaxTitle(x.d); }),
          next: v.nextUp ? { title: vaxTitle(v.nextUp.d), diff: v.nextUp.diff } : null
        },
        recentLogs: day.logs.slice(-20).map(function (l) {
          return { type: l.type, at: l.at, amount: l.amount, mins: l.mins, note: l.note };
        }),
        history: history
      };
      cloud.askCoach(ctx).then(function (ans) {
        if (!ans || !ans.text) ans = coachBuildAnswer(q, stage, day, now);
        appendReply(ans);
      }).catch(function () {
        appendReply(coachBuildAnswer(q, stage, day, now));
      });
      return true;
    }

    const ans = coachBuildAnswer(q, stage, day, now);
    appendReply(ans);
    return true;
  }

  function submitCoachInput() {
    setPaneFocus('guide');
    const inp = $('#coachInput');
    const q = String((inp && inp.value) || coachDraft || '').trim();
    if (!q) {
      toast('궁금한 점이나 검색어를 한 줄 적어 주세요');
      if (inp) inp.focus();
      return;
    }
    coachAsk(q);
  }

  function coachScrollEl() {
    return $('#coachScroll');
  }
  function scrollCoachToLatest() {
    const sc = coachScrollEl();
    if (!sc) return;
    const replies = sc.querySelectorAll('.coach-bubble.is-coach');
    const target = replies.length ? replies[replies.length - 1] : sc.querySelector('.coach-bubble');
    if (target) {
      const sr = sc.getBoundingClientRect(), tr = target.getBoundingClientRect();
      sc.scrollTop = Math.max(0, sc.scrollTop + (tr.top - sr.top) - 4);
    }
    const bubbles = sc.querySelectorAll('.coach-bubble');
    const last = bubbles[bubbles.length - 1];
    if (last) {
      last.setAttribute('tabindex', '-1');
      try { last.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  /* ---------- Quick ask chips ---------- */
  function coachQuickList(widget, stage) {
    const out = [];
    const seen = {};
    function add(q) {
      q = String(q || '').trim();
      if (!q || seen[q] || out.length >= 5) return;
      seen[q] = 1;
      out.push(q);
    }
    getQa(widget, stage).forEach(function (x) {
      if (x && x.q) add(x.q);
    });
    const cats = COACH_QUICK_CATS[widget] || [];
    const picks = COACH_KB.filter(function (e) {
      return e.stages.indexOf(stage) !== -1 && (cats.length ? cats.indexOf(e.cat) !== -1 : true);
    });
    picks.forEach(function (e) { add(e.ask); });
    if (out.length < 3) coachStagePicks(stage).forEach(function (e) { add(e.ask); });
    return out.slice(0, 5);
  }

  /* ---------- Coach HTML ---------- */
  function coachTopHtml() {
    const searching = !!(coachDraft || '').trim();
    return '<div class="coach-top">' +
        '<form class="coach-ask" id="coachForm" role="search" autocomplete="off">' +
          '<svg class="ic coach-ask-ic" aria-hidden="true"><use href="#i-search"></use></svg>' +
          '<label class="sr-only" for="coachInput">AI 코치에게 직접 묻기 또는 육아 지식 검색</label>' +
          '<input id="coachInput" class="coach-input" type="text" maxlength="120" enterkeyhint="send" autocomplete="off" placeholder="궁금한 육아 고민이나 키워드를 검색·질문해 보세요 (예: 녹변, 밤중 수유, 38도, 이유식 거부)" value="' + esc(coachDraft) + '">' +
          '<button type="submit" class="coach-send" id="coachSend" aria-label="질문 전송 · 육아 지식 검색">전송</button>' +
        '</form>' +
        '<div class="coach-tabs" role="tablist" aria-label="AI 코치 보기">' +
          '<button type="button" class="coach-tab" role="tab" id="coachTabChat" data-act="coach-tab" data-tab="chat" aria-selected="' + (!searching && coachTab === 'chat') + '" aria-controls="coachPaneChat">💬 AI 질문·대화</button>' +
          '<button type="button" class="coach-tab" role="tab" id="coachTabKb" data-act="coach-tab" data-tab="kb" aria-selected="' + (!searching && coachTab === 'kb') + '" aria-controls="coachPaneKb">📚 육아 지식 검색</button>' +
        '</div>' +
      '</div>';
  }

  function coachQuickHtml(widget, stage) {
    const qs = coachQuickList(widget, stage);
    if (!qs.length) return '';
    return '<div class="coach-quick-wrap">' +
        '<div class="coach-quick-head"><b>빠른 질문</b><span>눌러서 바로 물어보기</span></div>' +
        '<div class="coach-quick" role="group" aria-label="빠른 질문">' + qs.map(function (q) {
          return '<button type="button" class="coach-quick-chip" data-act="coach-quick" data-q="' + esc(q) + '">' + esc(q) + '</button>';
        }).join('') + '</div>' +
      '</div>';
  }

  function coachThreadHtml(msgs, stage) {
    const name = getName();
    const head = '<div class="coach-thread-head"><b>' + esc(name) + ' 맞춤 대화</b>' +
      (msgs.length
        ? '<button type="button" class="coach-clear" data-act="coach-clear">대화 지우기</button>'
        : '<span>질문은 ' + esc(name) + '에게만 저장돼요</span>') + '</div>';
    let bubbles;
    if (!msgs.length) {
      bubbles = '<div class="coach-bubble is-coach is-welcome" tabindex="-1"><span class="coach-bubble-who">애기어때 코치</span>' +
        '<p>' + esc('안녕하세요, ' + name + ' 엄마! 오늘 기록을 함께 보며 답해 드릴게요. 궁금한 증상이나 키워드를 위에 적어 보내거나, 아래 빠른 질문을 눌러도 돼요.') + '</p></div>';
    } else {
      bubbles = msgs.map(function (m) {
        if (m.role === 'user') {
          return '<div class="coach-bubble is-user"><span class="coach-bubble-who">엄마' + (m.at ? ' <time>' + fmtTime(m.at) + '</time>' : '') + '</span><p>' + esc(m.text) + '</p></div>';
        }
        return '<div class="coach-bubble is-coach"><span class="coach-bubble-who">애기어때 코치' + (m.at ? ' <time>' + fmtTime(m.at) + '</time>' : '') + '</span><p>' + esc(m.text) + '</p>' +
          (m.red ? '<div class="coach-red"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>' + esc(m.red) + '</span></div>' : '') +
          '</div>';
      }).join('');
    }
    return '<section class="coach-thread" aria-label="AI 코치 대화">' + head +
      '<div class="coach-bubbles" id="coachThread" aria-live="polite">' + bubbles + '</div></section>';
  }

  function coachQuoteHtml(now) {
    const q = coachQuoteInfo(now);
    return '<aside class="coach-quote" aria-label="오늘 엄마에게 건네는 한 줄">' +
        '<div class="cq-head"><span class="cq-label"><svg class="ic" aria-hidden="true"><use href="#i-daisy"></use></svg>오늘 엄마에게 건네는 한 줄</span><span class="cq-count">' + (q.idx + 1) + ' / ' + q.n + '</span></div>' +
        '<p class="cq-text">' + esc(q.text) + '</p>' +
        '<button type="button" class="cq-next" data-act="coach-quote-next">다른 글귀 보기</button>' +
      '</aside>';
  }

  function coachKbCardHtml(e, stage) {
    const open = coachOpenKb === e.id;
    const sn = e.stageNote && e.stageNote[stage];
    return '<li class="kb-card' + (open ? ' is-open' : '') + '">' +
        '<button type="button" class="kb-card-head" data-act="coach-kb-toggle" data-kb="' + esc(e.id) + '" aria-expanded="' + open + '">' +
          '<span class="kb-card-top"><span class="kb-cat">' + esc(coachCatLabel(e.cat)) + '</span><svg class="ic kb-chev" aria-hidden="true"><use href="#i-chevron-right"></use></svg></span>' +
          '<b class="kb-title">' + esc(e.title) + '</b>' +
          '<span class="kb-short">' + esc(e.short) + '</span>' +
        '</button>' +
        (open ? '<div class="kb-body">' +
          (e.tips && e.tips.length ? '<ul class="kb-tips">' + e.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
          (sn ? '<p class="kb-stage-note"><b>지금 ' + esc(getName()) + ' · ' + esc(ageLineText(stage)) + '</b> ' + esc(sn) + '</p>' : '') +
          (e.red ? '<p class="kb-red"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>' + esc(e.red) + '</span></p>' : '') +
          '<button type="button" class="btn btn-sm btn-soft kb-ask-btn" data-act="coach-kb-ask" data-kb="' + esc(e.id) + '">' + esc(getName()) + '에게 이 주제로 물어보기</button>' +
        '</div>' : '') +
      '</li>';
  }

  function coachKbPaneHtml(stage) {
    const name = getName();
    const stagePicks = coachStagePicks(stage).slice(0, 3);
    const list = coachCat === 'all' ? COACH_KB : COACH_KB.filter(function (e) { return e.cat === coachCat; });
    const cats = [{ id: 'all', label: '전체' }].concat(COACH_CATS).map(function (c) {
      const on = coachCat === c.id;
      return '<button type="button" class="kb-chip" data-act="coach-kb-cat" data-cat="' + c.id + '" aria-pressed="' + on + '">' + esc(c.label) + '</button>';
    }).join('');
    const picks = stagePicks.map(function (e) {
      return '<button type="button" class="kb-pick" data-act="coach-kb-ask" data-kb="' + esc(e.id) + '">' +
          '<span class="kb-cat">' + esc(coachCatLabel(e.cat)) + '</span>' +
          '<b>' + esc(e.title) + '</b>' +
          '<span>' + esc(e.short) + '</span>' +
          '<em>' + esc(name) + '에게 물어보기 →</em>' +
        '</button>';
    }).join('');
    const cards = list.map(function (e) { return coachKbCardHtml(e, stage); }).join('');
    return '<section class="coach-kb" aria-label="육아 지식 검색">' +
        '<div class="kb-stage">' +
          '<div class="kb-stage-head"><b>지금 ' + esc(name) + ' · ' + esc(ageLineText(stage)) + '에게 필요한 지식</b><span>월령별</span></div>' +
          '<div class="kb-picks">' + picks + '</div>' +
        '</div>' +
        '<div class="kb-cat-row" role="group" aria-label="육아 지식 카테고리">' + cats + '</div>' +
        '<p class="kb-count">' + esc(coachCat === 'all' ? '전체' : coachCatLabel(coachCat)) + ' · ' + list.length + '개 지식</p>' +
        '<ul class="kb-list">' + cards + '</ul>' +
        '<p class="disclaimer">' + esc(COACH_KB_NOTE) + '</p>' +
      '</section>';
  }

  function coachLiveHtml(q, res) {
    const name = getName();
    let out = '<div class="coach-live-head"><b>육아 지식 검색</b><span>"' + esc(q) + '"' + (res.length ? ' · ' + res.length + '개' : '') + '</span></div>';
    if (!res.length) {
      out += '<div class="coach-live-empty"><p>아직 딱 맞는 지식을 찾지 못했어요. 그대로 <b>전송</b>을 누르면 ' + esc(name) + '에게 맞춰 차근차근 정리해 드려요.</p></div>';
      return out;
    }
    out += '<ul class="coach-live-list">' + res.map(function (r) {
      const e = r.e;
      return '<li><button type="button" class="coach-live-card" data-act="coach-kb-ask" data-kb="' + esc(e.id) + '">' +
          '<span class="kb-cat">' + esc(coachCatLabel(e.cat)) + '</span>' +
          '<b>' + esc(e.title) + '</b>' +
          '<span class="coach-live-short">' + esc(e.short) + '</span>' +
          '<span class="coach-live-go">' + esc(name) + '에게 이 주제로 답변 듣기 →</span>' +
        '</button></li>';
    }).join('') + '</ul>' +
      '<p class="coach-live-foot">항목을 누르면 대화 탭에서 ' + esc(name) + ' 맞춤 답변을 보여드려요 · 원하는 답이 없으면 그대로 전송을 눌러 주세요.</p>';
    return out;
  }

  function coachChatPaneHtml(widget, stage, day, now) {
    const msgs = coachChatGet();
    let guide = GUIDE_BUILDERS[widget] ? GUIDE_BUILDERS[widget](stage, day, now) : '';
    return coachQuickHtml(widget, stage) +
      coachThreadHtml(msgs, stage) +
      coachQuoteHtml(now) +
      (guide ? '<div class="coach-widget-guide">' + guide + '</div>' : '') +
      '<p class="disclaimer">' + esc(DISCLAIMER) + '</p>';
  }

  function coachGuideHtml(widget, stage, day, now) {
    const searching = !!(coachDraft || '').trim();
    const liveHtml = searching ? coachLiveHtml(coachDraft.trim(), kbSearch(coachDraft, 8)) : '';
    const chatHidden = searching || coachTab !== 'chat';
    const kbHidden = searching || coachTab !== 'kb';
    return '<div class="coach-shell">' +
        coachTopHtml() +
        '<div class="coach-scroll" id="coachScroll">' +
          babyMomentHtml(stage) +
          '<div class="coach-live" id="coachLive"' + (searching ? '' : ' hidden') + '>' + liveHtml + '</div>' +
          '<div class="coach-tabpane" id="coachPaneChat" role="tabpanel" aria-labelledby="coachTabChat" data-tab-pane="chat"' + (chatHidden ? ' hidden' : '') + '>' +
            coachChatPaneHtml(widget, stage, day, now) +
          '</div>' +
          '<div class="coach-tabpane" id="coachPaneKb" role="tabpanel" aria-labelledby="coachTabKb" data-tab-pane="kb"' + (kbHidden ? ' hidden' : '') + '>' +
            coachKbPaneHtml(stage) +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function updateCoachLive() {
    const live = $('#coachLive');
    if (!live) return;
    const q = (coachDraft || '').trim();
    const panes = $$('#paneGuide .coach-tabpane');
    if (!q) {
      live.hidden = true;
      live.innerHTML = '';
      panes.forEach(function (p) { p.hidden = p.dataset.tabPane !== coachTab; });
      return;
    }
    live.hidden = false;
    live.innerHTML = coachLiveHtml(q, kbSearch(q, 8));
    panes.forEach(function (p) { p.hidden = true; });
    const sc = coachScrollEl();
    if (sc) sc.scrollTop = 0;
  }

  /* =========================================================
     🎧 사운드 & 동화 — tracks
     ========================================================= */
  const SFX_TABS = [
    { id: 'lullaby', emoji: '🌙', label: '자장가' },
    { id: 'noise', emoji: '🌊', label: '백색소음' },
    { id: 'kids', emoji: '🧸', label: '동요' },
    { id: 'classical', emoji: '🎹', label: '클래식' },
    { id: 'story', emoji: '📖', label: '구연동화' },
    { id: 'song', emoji: '🎵', label: '영어노래' }
  ];

  const SFX_MOMENTS = [
    { id: 'sleep', emoji: '🌙', label: '밤잠 재우기' },
    { id: 'feed', emoji: '🍼', label: '수유·진정' },
    { id: 'play', emoji: '☀️', label: '낮놀이' },
    { id: 'car', emoji: '🚗', label: '차 안 달래기' }
  ];

  const SFX_TRACKS = [
    // ---- 🌙 자장가 (7) ----
    { id: 'lul-brahms', tab: 'lullaby', emoji: '🌙', title: '브람스 자장가', sub: '포근한 오르골 · 3/4 왈츠', tag: '신생아 추천', dur: 80, file: '/audio/lul-brahms.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-twinkle', tab: 'lullaby', emoji: '✨', title: '모차르트 작은별 변주', sub: '반짝반짝 작은별 · 오르골', tag: '6개월 추천', dur: 67, file: '/audio/lul-twinkle.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-waltz', tab: 'lullaby', emoji: '🎠', title: '달빛 왈츠', sub: '오리지널 자장가 · 느린 3박자', tag: '낮잠 추천', dur: 57, file: '/audio/lul-waltz.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-orig1', tab: 'lullaby', emoji: '🧸', title: '포근한 오르골', sub: '오리지널 · 잔잔한 아르페지오', tag: '밤잠 추천', dur: 69, file: '/audio/lul-orig1.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-forest', tab: 'lullaby', emoji: '🌲', title: '숲속 자장가', sub: '오리지널 · 부드러운 패드와 종소리', tag: '새벽 수유', dur: 45, file: '/audio/lul-forest.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-schubert', tab: 'lullaby', emoji: '🎼', title: '슈베르트 자장가', sub: '오르골 편곡 · 잔잔한 왈츠', tag: '밤잠 추천', dur: 82, file: '/audio/lul-schubert.mp3', moments: ['sleep', 'feed'] },
    { id: 'lul-starlight', tab: 'lullaby', emoji: '🌠', title: '별빛 오르골', sub: '오리지널 · D장조 아르페지오', tag: '낮잠 추천', dur: 69, file: '/audio/lul-starlight.mp3', moments: ['sleep', 'feed'] },

    // ---- 🌊 백색소음 (8) ----
    { id: 'noise-womb', tab: 'noise', emoji: '💗', title: '심장박동 · 자궁음', sub: '분당 75박 저음 · 신생아 진정', tag: '신생아 1순위', dur: 37, file: '/audio/noise-womb.mp3', moments: ['sleep', 'feed', 'car'], night: true },
    { id: 'noise-rain', tab: 'noise', emoji: '🌧️', title: '창밖 빗소리', sub: '보슬비 · 부드러운 중음', tag: '밤수유 추천', dur: 47, file: '/audio/noise-rain.mp3', moments: ['sleep', 'feed'] },
    { id: 'noise-ocean', tab: 'noise', emoji: '🌊', title: '파도 · 쉬~ 소리', sub: '느린 파도 8초 주기', tag: '낮잠 추천', dur: 47, file: '/audio/noise-ocean.mp3', moments: ['sleep', 'feed'] },
    { id: 'noise-dryer', tab: 'noise', emoji: '💨', title: '드라이기 핑크노이즈', sub: '부드러운 중·고음', tag: '신생아 진정', dur: 43, file: '/audio/noise-dryer.mp3', moments: ['sleep', 'feed', 'car'], night: true },
    { id: 'noise-vacuum', tab: 'noise', emoji: '🌀', title: '진공청소기 브라운노이즈', sub: '묵직한 저음', tag: '수면 유도', dur: 43, file: '/audio/noise-vacuum.mp3', moments: ['sleep', 'feed', 'car'], night: true },
    { id: 'noise-fan', tab: 'noise', emoji: '🌬️', title: '선풍기 바람 소리', sub: '부드러운 저·중음 · 은은한 모터음', tag: '낮잠 추천', dur: 43, file: '/audio/noise-fan.mp3', moments: ['sleep', 'feed', 'car'] },
    { id: 'noise-shower', tab: 'noise', emoji: '🚿', title: '샤워기 물소리', sub: '보글보글 쏟아지는 물줄기', tag: '목욕 후 추천', dur: 42, file: '/audio/noise-shower.mp3', moments: ['sleep', 'feed'] },
    { id: 'noise-purr', tab: 'noise', emoji: '🐱', title: '고양이 그르렁', sub: '초당 24번 그르렁 · 진정 효과', tag: '수유 진정', dur: 40, file: '/audio/noise-purr.mp3', moments: ['sleep', 'feed', 'play'] },

    // ---- 🧸 동요 (8) ----
    { id: 'kid-bears', tab: 'kids', emoji: '🐻', title: '곰 세 마리', sub: '아빠 곰 엄마 곰 애기 곰 · 토이피아노', tag: '낮놀이 추천', dur: 50, file: '/audio/kid-bears.mp3', moments: ['play', 'car'] },
    { id: 'kid-star', tab: 'kids', emoji: '⭐', title: '작은 별', sub: '반짝반짝 작은별 · 토이피아노', tag: '전 월령', dur: 32, file: '/audio/kid-star.mp3', moments: ['play', 'car', 'sleep'] },
    { id: 'kid-butterfly', tab: 'kids', emoji: '🦋', title: '나비야', sub: '나비야 나비야 이리 날아오너라', tag: '낮놀이 추천', dur: 35, file: '/audio/kid-butterfly.mp3', moments: ['play', 'car'] },
    { id: 'kid-plane', tab: 'kids', emoji: '✈️', title: '비행기', sub: '떴다 떴다 비행기 · 날아라 날아라', tag: '차 안 추천', dur: 36, file: '/audio/kid-plane.mp3', moments: ['play', 'car'] },
    { id: 'kid-bell', tab: 'kids', emoji: '🔔', title: '학교종', sub: '학교종이 땡땡땡 · 어서 모이자', tag: '등원 추천', dur: 38, file: '/audio/kid-bell.mp3', moments: ['play', 'car'] },
    { id: 'kid-frog', tab: 'kids', emoji: '🐸', title: '올챙이와 개구리', sub: '개굴개굴 개구리 · 꼬물꼬물 올챙이', tag: '목욕 후 추천', dur: 28, file: '/audio/kid-frog.mp3', moments: ['play', 'car'] },
    { id: 'kid-rabbit', tab: 'kids', emoji: '🐰', title: '산토끼', sub: '산토끼 토끼야 어디를 가느냐', tag: '율동 추천', dur: 30, file: '/audio/kid-rabbit.mp3', moments: ['play', 'car'] },
    { id: 'kid-apple', tab: 'kids', emoji: '🍎', title: '사과 같은 내 얼굴', sub: '사과·오이·호박 얼굴 놀이', tag: '6개월~', dur: 27, file: '/audio/kid-apple.mp3', moments: ['play', 'car'] },

    // ---- 🎹 클래식 (8) ----
    { id: 'cls-clair', tab: 'classical', emoji: '🌌', title: '드뷔시 달빛', sub: 'Clair de Lune · 잔잔한 클래식 피아노', tag: '밤잠 추천', dur: 73, file: '/audio/cls-clair.mp3', moments: ['sleep', 'feed'] },
    { id: 'cls-chopin', tab: 'classical', emoji: '🎹', title: '쇼팽 녹턴', sub: '녹턴 Op.9 No.2 · 부드러운 야상곡', tag: '새벽 수유', dur: 73, file: '/audio/cls-chopin.mp3', moments: ['sleep', 'feed'] },
    { id: 'cls-schumann', tab: 'classical', emoji: '💭', title: '슈만 트로이메라이', sub: '어린이 정경 · 꿈의 노래', tag: '밤잠 추천', dur: 113, file: '/audio/cls-schumann.mp3', moments: ['sleep', 'feed'] },
    { id: 'cls-bach', tab: 'classical', emoji: '🎻', title: '바흐 G선상의 아리아', sub: 'Air on the G String · 느린 선율', tag: '전 월령', dur: 65, file: '/audio/cls-bach.mp3', moments: ['sleep', 'feed', 'play'] },
    { id: 'cls-vivaldi', tab: 'classical', emoji: '🌷', title: '비발디 봄', sub: '사계 중 봄 · 경쾌한 현악', tag: '낮놀이 추천', dur: 59, file: '/audio/cls-vivaldi.mp3', moments: ['play', 'car'] },
    { id: 'cls-mozart', tab: 'classical', emoji: '🎼', title: '모차르트 작은별 변주곡', sub: '반짝반짝 작은별 · 12변주 주제', tag: '두뇌 자극', dur: 69, file: '/audio/cls-mozart.mp3', moments: ['play', 'car'] },
    { id: 'cls-elise', tab: 'classical', emoji: '🌹', title: '베토벤 엘리제를 위하여', sub: 'Für Elise · 친숙한 클래식 피아노', tag: '6개월~', dur: 65, file: '/audio/cls-elise.mp3', moments: ['play', 'car'] },
    { id: 'cls-canon', tab: 'classical', emoji: '🕊️', title: '파헬벨 캐논', sub: 'Canon in D · 오르골 편곡', tag: '낮잠 추천', dur: 68, file: '/audio/cls-canon.mp3', moments: ['sleep', 'feed', 'play'] },

    // ---- 📖 구연동화 (10) ----
    { id: 'story-cloud', tab: 'story', emoji: '☁️', title: '구름 요람', sub: '잠자리 오디오 동화', tag: '신생아~', dur: 97, file: '/audio/story-cloud.mp3', moments: ['sleep', 'feed'] },
    { id: 'story-milk', tab: 'story', emoji: '🥛', title: '달님이 끓인 따뜻한 우유', sub: '잠자리 오디오 동화', tag: '6개월~', dur: 109, file: '/audio/story-milk.mp3', moments: ['sleep', 'feed'] },
    { id: 'story-star', tab: 'story', emoji: '⭐', title: '아기 별의 첫 잠', sub: '잠자리 오디오 동화', tag: '12개월~', dur: 112, file: '/audio/story-star.mp3', moments: ['sleep', 'car'] },
    { id: 'story-workshop', tab: 'story', emoji: '📖', title: '작은 오르골의 노래', sub: '잠자리 오디오 동화', tag: '전 월령', dur: 94, file: '/audio/story-workshop.mp3', moments: ['sleep', 'car'] },
    { id: 'story-moon', tab: 'story', emoji: '🌕', title: '달 토끼의 떡 방아', sub: '잠자리 오디오 동화', tag: '신생아~', dur: 101, file: '/audio/story-moon.mp3', moments: ['sleep', 'car'] },
    { id: 'story-duck', tab: 'story', emoji: '🦆', title: '아기 오리의 첫 수영', sub: '잠자리 오디오 동화', tag: '6개월~', dur: 87, file: '/audio/story-duck.mp3', moments: ['sleep', 'car'] },
    { id: 'story-lamb', tab: 'story', emoji: '🧶', title: '꼬마 양의 구름 이불', sub: '잠자리 오디오 동화', tag: '신생아~', dur: 96, file: '/audio/story-lamb.mp3', moments: ['sleep', 'car'] },
    { id: 'story-wind', tab: 'story', emoji: '🍃', title: '바람이 부른 자장가', sub: '잠자리 오디오 동화', tag: '전 월령', dur: 90, file: '/audio/story-wind.mp3', moments: ['sleep', 'feed', 'car'] },
    { id: 'story-candy', tab: 'story', emoji: '🍬', title: '별사탕 토끼', sub: '잠자리 오디오 동화', tag: '6개월~', dur: 78, file: '/audio/story-candy.mp3', moments: ['sleep', 'car'] },
    { id: 'story-turtle', tab: 'story', emoji: '🐢', title: '느림보 거북이의 반짝 등껍질', sub: '잠자리 오디오 동화', tag: '12개월~', dur: 99, file: '/audio/story-turtle.mp3', moments: ['sleep', 'car'] },

    // ---- 🎵 영어노래 (8) ----
    { id: 'song-twinkle', tab: 'song', emoji: '🌟', title: 'Twinkle Twinkle Little Star', sub: '반짝반짝 작은별 · 낮놀이 추천', tag: '신생아~', dur: 31, file: '/audio/song-twinkle.mp3', moments: ['play', 'car', 'sleep'] },
    { id: 'song-abc', tab: 'song', emoji: '🔤', title: 'ABC Song', sub: '알파벳 노래 · 6개월+ 추천', tag: '6개월~', dur: 30, file: '/audio/song-abc.mp3', moments: ['play', 'car'] },
    { id: 'song-bus', tab: 'song', emoji: '🚌', title: 'The Wheels on the Bus', sub: '차 안에서 추천 · 율동 놀이', tag: '6개월~', dur: 23, file: '/audio/song-bus.mp3', moments: ['play', 'car'] },
    { id: 'song-row', tab: 'song', emoji: '🚣', title: 'Row, Row, Row Your Boat', sub: '목욕 후 · 진정 놀이', tag: '전 월령', dur: 31, file: '/audio/song-row.mp3', moments: ['play', 'feed', 'car'] },
    { id: 'song-happy', tab: 'song', emoji: '👏', title: "If You're Happy and You Know It", sub: '짝짝꿍 율동 · 낮놀이 추천', tag: '6개월~', dur: 39, file: '/audio/song-happy.mp3', moments: ['play', 'car'] },
    { id: 'song-mary', tab: 'song', emoji: '🐑', title: 'Mary Had a Little Lamb', sub: '느린 리듬 · 등원 준비 추천', tag: '12개월~', dur: 33, file: '/audio/song-mary.mp3', moments: ['play', 'car'] },
    { id: 'song-macdonald', tab: 'song', emoji: '🚜', title: 'Old MacDonald Had a Farm', sub: '농장 동물 소리 · E-I-E-I-O', tag: '차 안 추천', dur: 32, file: '/audio/song-macdonald.mp3', moments: ['play', 'car'] },
    { id: 'song-heads', tab: 'song', emoji: '🙆', title: 'Head, Shoulders, Knees and Toes', sub: '머리 어깨 무릎 발 · 율동 놀이', tag: '6개월~', dur: 35, file: '/audio/song-heads.mp3', moments: ['play', 'car'] }
  ];

  /* =========================================================
     💬 엄마 커뮤니티 — warm MZ-mom sample threads
     ========================================================= */
  const CM_CATS = [
    { id: 'all', label: '전체' },
    { id: 'talk', label: '월령맘 수다' },
    { id: 'qa', label: '수유·이유식 Q&A' },
    { id: 'review', label: '육아템·공구 후기' }
  ];

  const CM_SAMPLE = [
    {
      id: 'sp1', cat: 'review', author: '수아맘', init: '수', tone: 'peach', meta: '생후 6개월', minAgo: 8, likes: 34,
      text: '수유등 밝기 조절되는 걸로 바꿨는데 밤중 수유가 훨씬 편해졌어요. 은은한 주황빛으로 최소 밝기만 쓰니까 아기도 덜 깨더라고요. 밤중 수유하는 분들께 추천해요!',
      comments: [
        { author: '하늘이맘', init: '하', tone: 'sage', text: '혹시 밝기는 어느 정도로 두고 쓰세요?', minAgo: 6 },
        { author: '수아맘', init: '수', tone: 'peach', text: '제품마다 다르지만 최소 밝기로 쓰고 있어요. 터치로 켜지니까 한 손으로도 편해요', minAgo: 5 },
        { author: '도윤맘', init: '도', tone: 'stone', text: '저도 비슷한 걸로 바꿨는데 반응 좋더라고요 ㅋㅋ', minAgo: 3 },
        { author: '지우맘', init: '지', tone: 'sage', text: '밤중에 눈 덜 부신 게 진짜 큰 것 같아요', minAgo: 2 }
      ]
    },
    {
      id: 'sp2', cat: 'talk', author: '하린맘', init: '하', tone: 'sage', meta: '생후 42일', minAgo: 21, likes: 12,
      text: '연년생 엄마들… 13개월 + 42일 낮잠 시간 겹치기 성공한 날이 오늘 처음이에요 😭 큰애 수면등 끄고 작은애 스와들 한 번에… 다들 몇 시에 재우세요?',
      comments: [
        { author: '도윤맘', init: '도', tone: 'stone', text: '저는 큰애 12시 반, 작은애 1시로 맞춰요. 큰애를 30분 일찍 눕히는 게 포인트였어요', minAgo: 18 },
        { author: '수아맘', init: '수', tone: 'peach', text: '낮잠 서로 겹치면 그날이 최고의 날이죠 ㅠㅠ', minAgo: 12 }
      ]
    },
    {
      id: 'sp3', cat: 'qa', author: '지우맘', init: '지', tone: 'sage', meta: '생후 6개월', minAgo: 48, likes: 21,
      text: '이유식 처음 시작했는데 10배죽을 밤에 미리 만들어서 냉동보관해도 될까요? 그리고 먹이고 나서 트림을 5분 더 안아주니 밤중에 덜 깨더라고요. 꿀팁 공유해요!',
      comments: [
        { author: '하늘이맘', init: '하', tone: 'sage', text: '10배죽은 3일치씩 큐브로 얼려도 괜찮다고 들었어요! 저도 저장해 둘게요', minAgo: 40 },
        { author: '수아맘', init: '수', tone: 'peach', text: '트림 5분 팁 감사해요 오늘 바로 해볼게요', minAgo: 33 },
        { author: '도윤맘', init: '도', tone: 'stone', text: '이유식 만든 날 바로 식혀서 얼리면 한 달까지는 괜찮아요', minAgo: 27 }
      ]
    },
    {
      id: 'sp4', cat: 'review', author: '도윤맘', init: '도', tone: 'stone', meta: '생후 13개월', minAgo: 130, likes: 9,
      text: '유모차 고민 끝에 경량형으로 바꿨는데 오르막에서도 한 손으로 밀려서 퇴근길이 편해요. 연석 지나갈 때도 폭이 딱이고 무게도 6.8kg이에요. 다들 유모차 무게 얼마나 되세요?',
      comments: [
        { author: '하린맘', init: '하', tone: 'sage', text: '저도 출산 선물로 받았는데 접는 것도 간단하고 좋아요!', minAgo: 60 }
      ]
    },
    {
      id: 'sp5', cat: 'qa', author: '서윤맘', init: '서', tone: 'sage', meta: '생후 42일', minAgo: 300, likes: 15,
      text: '생후 42일 아기 밤중 수유 몇 번 하세요? 저는 2번인데 다들 밤에 백색소음 틀어주시나요? 소리는 얼마나 크게 하세요?',
      comments: [
        { author: '지우맘', init: '지', tone: 'sage', text: '자궁음 틀어주고 30분 뒤에 꺼요. 소리는 아기 얼굴에서 1m 떨어뜨리고 50dB 안 넘게요!', minAgo: 280 },
        { author: '수아맘', init: '수', tone: 'peach', text: '저는 빗소리 틀어줬는데 요즘엔 홈보드 사운드 탭에서 바로 틀어요 ㅋㅋ', minAgo: 260 },
        { author: '하린맘', init: '하', tone: 'sage', text: '아직 2번이면 적은 편이에요 저희는 3번이었어요', minAgo: 240 }
      ]
    },
    {
      id: 'sp6', cat: 'talk', author: '예준맘', init: '예', tone: 'peach', meta: '생후 6개월', minAgo: 1440, likes: 27,
      text: '오늘 새벽 수유 끝나고 창밖 보는데 첫눈이 와 있더라구요. 예준이가 처음 보는 눈인데 아직 모를 것 같아서 사진만 한 장 찍어 뒀어요 ❄️',
      comments: [
        { author: '서윤맘', init: '서', tone: 'sage', text: '첫눈 사진 진짜 감성… 저도 내일 찍어야겠어요', minAgo: 1400 },
        { author: '도윤맘', init: '도', tone: 'stone', text: '첫눈은 기록해 줘야죠 ㅎㅎ', minAgo: 1380 }
      ]
    },
    {
      id: 'sp7', cat: 'review', author: '다은맘', init: '다', tone: 'sage', meta: '생후 42일', minAgo: 1500, likes: 18,
      text: '호박 조명 수유등 진짜 꿀템이에요. 무단계라 새벽 수유 때 눈이 안 부시고 바로 다시 잠들어요. 밝기 5%로 두고 써요',
      comments: [
        { author: '서윤맘', init: '서', tone: 'sage', text: '저도 샀는데 진짜 인정이에요', minAgo: 1450 }
      ]
    },
    {
      id: 'sp8', cat: 'qa', author: '은우맘', init: '은', tone: 'peach', meta: '생후 13개월', minAgo: 2880, likes: 6,
      text: '13개월 아기 간식 어떤 거 주세요? 우유는 언제부터 일반 우유로 바꿔도 괜찮나요?',
      comments: [
        { author: '도윤맘', init: '도', tone: 'stone', text: '돌 지나고부터 일반 우유 시도했어요. 저는 떡뻥이랑 과일 많이 줘요', minAgo: 2800 }
      ]
    }
  ];

  /* =========================================================
     Runtime state
     ========================================================= */
  let openWidget = null;
  let paneFocus = 'work';      // 'work' | 'guide' — 포커스를 받은 쪽이 72%로 넓어진다
  let activeQ = null;          // { widget, idx }
  let shopCat = null;          // selected category id
  let photoFilter = 'all';
  let photoAgeFilter = 'all';
  let _tileResizeTimer = 0;
  let teaserOpen = false;
  let pendingStoolNote = '';
  let sliderTemp = null;
  let uploadError = '';
  /* ---------- 🩺 사진 상태 점검 state (사진은 메모리에만 두고 저장·전송하지 않는다) ---------- */
  let diaperTab = 'log';      // 'log' | 'photo' — 배변 패널 탭
  let hospitalTab = 'log';    // 'log' | 'photo' — 병원·체온 패널 탭
  let stoolCheck = { photo: null, color: null, chips: {} };
  let rashCheck = { photo: null, color: null, chips: {} };
  /* ---------- 💊 해열제 투약 타이머 state ---------- */
  let medOffsetMin = 0;      // 0 | 60 | 120 — '방금 전 / 1시간 전 / 2시간 전'
  let medCustomAt = null;    // 직접 고른 투약 시각 타임스탬프
  let photoDraft = null;       // { data, tag, caption, error } — picked photo, not saved until confirmed
  let photoDelete = null;      // { id, src, time, caption, tag } — photo waiting for delete confirmation
  let photoModalMode = null;   // 'upload' | 'delete'
  let photoModalReturnSel = null;
  let photoPreparing = false;
  let toastTimer = null;
  let snsFlash = null;       // { kind: 'story'|'caption'|'save', text, at }
  let snsFlashTimer = null;
  let sfx = { tab: null, trackId: null, playing: false, startedAt: 0, timerEnd: 0, vol: null, filter: null };
  let sfxAudio = null;
  let sfxTickBusy = false;
  let sfxFocusSel = null;
  let commCat = 'all';
  let vaxFilter = 'upcoming';
  let vaxFolder = 'vax';     // 'vax' | 'checkup'
  let checkupTab = 'health'; // 'health' | 'oral' — 영유아·치아검진 패널 서브탭
  let lastOpenTile = null;
  let commComposer = false;
  let commDraft = '';
  let commDraftCat = 'talk';
  let commOpenPost = null;
  let commCmtDraft = '';
  let childModal = null;     // { mode: 'add'|'edit', id, name, stage, emoji, color, confirmDelete }
  let _childrenCache = null;
  let voiceModal = null;     // { context, listening, text, error, rec }
  let cpFlash = '';
  let cpFlashTimer = null;
  /* ---------- 🍼 수유·수면 버튼 맞춤 · 직접 입력 · 발달 도장 state ---------- */
  let feedFitOpen = false;
  let feedDraft = null;       // { ml, breast, pump, sleepMin, sleepStart }
  let timelineSel = '';       // 🕒 오늘 24시간 일과표에서 누른 블록 id
  let weekSelYmd = '';        // 📅 최근 7일 리듬에서 누른 날짜
  let devStampFx = null;      // 방금 찍은 발달 도장 key (pop 애니메이션 한 번만)
  /* ---------- 💬 AI 코치 state ---------- */
  let coachTab = (ssGet('bh_coach_tab') === 'kb') ? 'kb' : 'chat';
  let coachCat = 'all';
  let coachDraft = '';
  let coachOpenKb = null;
  let coachQuoteDate = '';
  let coachQuoteIdx = 0;
  let coachClearArmedAt = 0;
  /* ---------- 🧹 초기화 모드 state ---------- */
  let tabResetArmed = null;   // `${childId}:${tabKey}`
  let tabResetExpiresAt = 0;
  let tabResetTimer = 0;
  let tileResetArmed = false;
  let tileResetTimer = 0;

  /* =========================================================
     Data access
     ========================================================= */
  /* ---------- Children (multi-child, 연년생) ---------- */
  const CHILD_EMOJIS = ['🌙', '🌿', '☀️', '🍑', '🌼', '🐣', '🫧', '⭐', '🍓', '🐻'];
  const CHILD_COLORS = ['#5B6E58', '#D96B4B', '#C89B3C', '#5A7D9A', '#7A5A7A', '#181615', '#E8738C', '#3E9C9A'];
  const CHILD_GENDERS = [{ id: '', label: '선택 안 함' }, { id: 'girl', label: '여아' }, { id: 'boy', label: '남아' }];
  const CHILD_FEEDINGS = [{ id: '', label: '선택 안 함' }, { id: 'breast', label: '모유' }, { id: 'formula', label: '분유' }, { id: 'mixed', label: '혼합' }];
  const CHILD_PHOTO_MAX = 200;
  /* 첫 설치 · 초기 설정 기본 아이 2명 — 신생아(생후 3주 · 0개월)와 돌쟁이(돌 지난 13개월) */
  const DEFAULT_CHILD = { id: 'main', name: '신생아', stage: 'newborn', emoji: '🌙', color: '#5B6E58' };
  const DEFAULT_SIBLING = { id: 'sib1', name: '돌쟁이', stage: 'toddler', emoji: '🌿', color: '#D96B4B' };
  const DEFAULT_AGE_DAYS = { newborn: 21, solids: 180, toddler: 395 };
  function defaultBirthDateFor(stage) {
    return ymd(Date.now() - (DEFAULT_AGE_DAYS[stage] || DEFAULT_AGE_DAYS.newborn) * 86400000);
  }
  function freshDefaultChildren() {
    return [
      cleanChild(Object.assign({}, DEFAULT_CHILD, { birthDate: defaultBirthDateFor(DEFAULT_CHILD.stage) }), 0),
      cleanChild(Object.assign({}, DEFAULT_SIBLING, { birthDate: defaultBirthDateFor(DEFAULT_SIBLING.stage) }), 1)
    ];
  }

  function validStage(s) { return (s === 'newborn' || s === 'solids' || s === 'toddler') ? s : null; }
  function validGender(s) { return (s === 'girl' || s === 'boy') ? s : ''; }
  function validFeeding(s) { return (s === 'breast' || s === 'formula' || s === 'mixed') ? s : ''; }
  function validChildPhoto(s) {
    if (typeof s !== 'string' || s.length > 600000) return '';
    return /^data:image\/(jpeg|jpg|png|webp);base64,/.test(s) ? s : '';
  }
  function cleanChild(c, i) {
    return {
      id: String(c.id),
      name: String(c.name).trim().slice(0, 10) || '아이',
      stage: validStage(c.stage) || 'newborn',
      emoji: c.emoji || CHILD_EMOJIS[i % CHILD_EMOJIS.length],
      color: c.color || CHILD_COLORS[i % CHILD_COLORS.length],
      birthDate: validYmdStr(c.birthDate),
      gender: validGender(c.gender),
      feeding: validFeeding(c.feeding),
      photo: validChildPhoto(c.photo)
    };
  }

  function defaultChildren() {
    const legacyName = ((lsGet(K.name) || '').trim().slice(0, 10));
    const legacyStage = validStage(lsGet(K.stage));
    /* 아주 처음 여는 기기(저장된 이름·단계 없음)는 신생아 · 돌쟁이 기본 세팅 그대로 보여 준다 */
    if (!legacyName && !legacyStage) return freshDefaultChildren();
    const legacyName2 = legacyName || DEFAULT_CHILD.name;
    const legacyStage2 = legacyStage || DEFAULT_CHILD.stage;
    return [
      cleanChild({ id: 'main', name: legacyName2, stage: legacyStage2, emoji: '🌙', color: '#5B6E58' }, 0),
      cleanChild(Object.assign({}, DEFAULT_SIBLING), 1)
    ];
  }
  function getChildren() {
    if (_childrenCache) return _childrenCache;
    let list = null;
    const raw = lsGet(K.children);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const clean = arr.filter(function (c) { return c && c.id && c.name; }).map(cleanChild);
          if (clean.length) list = clean;
        }
      } catch (e) { /* fall through to default */ }
    }
    if (!list) list = defaultChildren();
    _childrenCache = list;
    return list;
  }
  function saveChildren(list) {
    _childrenCache = list;
    lsSet(K.children, JSON.stringify(list));
  }
  function activeChildId() {
    const list = getChildren();
    const id = lsGet(K.activeChild);
    if (id && list.some(function (c) { return c.id === id; })) return id;
    return list[0].id;
  }
  function activeChild() {
    const id = activeChildId();
    const list = getChildren();
    return list.find(function (c) { return c.id === id; }) || list[0];
  }
  function getStage() { return activeChild().stage; }
  function getName() { return activeChild().name; }
  function childAgeLine(c) {
    if (!c) return '';
    const d = daysSinceBirth(c.birthDate);
    if (d == null) return (STAGES[validStage(c.stage) || 'newborn']).ageLine;
    if (d < 0) return '출산까지 D-' + (-d);
    return '생후 ' + d + '일 · ' + ageMonthsText(d);
  }

  /* key scoping: the default child “main” keeps the original legacy keys untouched */
  function childSuffix(id) {
    const cid = id || activeChildId();
    return cid === 'main' ? '' : '@' + cid;
  }
  function ck(key, id) { return key + childSuffix(id); }
  function keyInChildScope(k, id) {
    const suf = childSuffix(id);
    if (!suf) return k.indexOf('@') === -1;
    return k.length > suf.length && k.slice(-suf.length) === suf;
  }

  /* =========================================================
     🧹 초기화 모드 — 탭별 · 전체 기록 비우기
     샘플/예시 기준 숫자가 새로고침 후 다시 살아나지 않도록
     아이별 플래그(bh_reset_*)로 기본 예시 기록을 끈다.
     ========================================================= */
  const RESET_FLAGS = {
    feed: 'bh_reset_feed', diaper: 'bh_reset_diaper', hospital: 'bh_reset_temp',
    photo: 'bh_reset_photo', food: 'bh_reset_food'
  };
  const TAB_RESET_META = {
    feed: { label: '수유·수면 기록', done: '수유·수면 기록을 모두 0으로 비웠어요' },
    diaper: { label: '기저귀 기록', done: '기저귀 기록을 모두 0으로 비웠어요' },
    hospital: { label: '병원·체온 기록', done: '체온·해열제·진료 기록을 모두 비웠어요' },
    photo: { label: '성장컷', done: '성장컷을 0컷으로 비웠어요' },
    food: { label: '이유식 기록', done: '이유식·알레르기 기록을 모두 0으로 비웠어요' },
    vaccine: { label: '필수예방접종 기록', done: '필수예방접종 완료 기록을 모두 비웠어요' },
    checkup: { label: '영유아·치아검진 기록', done: '건강검진·치아검진·발달체크 기록을 모두 비웠어요' },
    sound: { label: '사운드&동화 즐겨찾기·최근 곡', done: '사운드&동화 즐겨찾기·최근 곡을 모두 비웠어요' }
  };
  function resetFlag(name, id) { return lsGet(ck(RESET_FLAGS[name], id)) === '1'; }
  function setResetFlag(name, on, id) {
    if (on) lsSet(ck(RESET_FLAGS[name], id), '1');
    else lsRemove(ck(RESET_FLAGS[name], id));
  }
  function clearChildKeys(id, match) {
    lsKeys().forEach(function (k) {
      if (!keyInChildScope(k, id)) return;
      if (match(k)) lsRemove(k);
    });
  }
  function removeKeyIfPresent(key) { if (lsGet(key) != null) lsRemove(key); }
  function clearLogsOfTypes(id, types) {
    clearChildKeys(id, function (k) {
      if (k.indexOf(K.logPrefix) !== 0) return false;
      try {
        const o = JSON.parse(lsGet(k) || 'null');
        return !!(o && types.indexOf(o.type) >= 0);
      } catch (e) { return false; }
    });
  }
  function resetFeedFor(id) {
    clearLogsOfTypes(id, ['formula', 'breast', 'pump', 'sleep']);
    clearChildKeys(id, function (k) {
      return k.indexOf(K.sleepStart) === 0 || k.indexOf(K.dayHistory) === 0 || k.indexOf(K.feedLast) === 0 || k.indexOf(K.feedTimer) === 0;
    });
    setResetFlag('feed', true, id);
    if (id === activeChildId()) { feedDraft = null; timelineSel = ''; weekSelYmd = ''; }
  }
  function resetDiaperFor(id) {
    clearLogsOfTypes(id, ['diaper_pee', 'diaper_poop']);
    setResetFlag('diaper', true, id);
    if (id === activeChildId()) { pendingStoolNote = ''; stoolCheck = { photo: null, color: null, chips: {} }; }
  }
  function resetHospitalFor(id) {
    clearChildKeys(id, function (k) {
      return k.indexOf(K.tempLast) === 0 || k.indexOf(K.medDosePrefix) === 0 ||
        k.indexOf(K.medAt) === 0;
    });
    setResetFlag('hospital', true, id);
    if (id === activeChildId()) { sliderTemp = null; resetMedDraft(); rashCheck = { photo: null, color: null, chips: {} }; }
  }
  function resetPhotoFor(id) {
    clearChildKeys(id, function (k) {
      return k.indexOf(K.photoPrefix) === 0 || k.indexOf(K.lastShare) === 0;
    });
    setResetFlag('photo', true, id);
    if (id === activeChildId()) { photoFilter = 'all'; photoAgeFilter = 'all'; uploadError = ''; }
  }
  function resetFoodFor(id) {
    clearChildKeys(id, function (k) {
      return k.indexOf(K.foodPrefix) === 0 || k.indexOf(K.mealPrefix) === 0 ||
        k.indexOf(K.allergyPrefix) === 0 || k.indexOf(K.readyPrefix) === 0;
    });
    setResetFlag('food', true, id);
    if (id === activeChildId()) { foodDraft = null; foodHistFilter = 'all'; foodHistIng = ''; foodRecipeStage = ''; }
  }
  function resetVaccineFor(id) {
    VAX_DOSES.forEach(function (d) { removeKeyIfPresent(ck(K.vaxPrefix + d.id, id)); });
    if (id === activeChildId()) vaxFilter = 'upcoming';
  }
  function resetCheckupFor(id) {
    CHECKUP_ITEMS.forEach(function (d) {
      removeKeyIfPresent(ck(K.vaxPrefix + d.id, id));
      removeKeyIfPresent(ck('bh_chkmeta_' + d.id, id));
    });
    Object.keys(DEV_CHECK).forEach(function (stageKey) {
      (DEV_CHECK[stageKey] || []).forEach(function (g, gi) {
        (g.items || []).forEach(function (t, ii) {
          removeKeyIfPresent(ck(K.devPrefix + devItemKey(stageKey, gi, ii), id));
        });
      });
    });
  }
  /* ---------- ⑧ 사운드&동화 — 즐겨찾기 · 마지막 곡 · 재생 설정 ---------- */
  function resetSoundState() {
    if (sfxAudio) {
      try { sfxAudio.pause(); } catch (e) { /* ignore */ }
      try { sfxAudio.removeAttribute('src'); } catch (e) { /* ignore */ }
      try { sfxAudio.dataset.track = ''; } catch (e) { /* ignore */ }
    }
    sfx.playing = false; sfx.startedAt = 0; sfx.timerEnd = 0; sfx.timerMin = 0;
    sfx.trackId = null; sfx.tab = null; sfx.filter = null; sfx.vol = null;
    ['bh_sfx_track', 'bh_sfx_tab'].forEach(function (k) { try { window.sessionStorage.removeItem(k); } catch (e) { /* ignore */ } });
  }
  function resetSoundFor() {
    [K.soundFavs, K.soundVol, K.soundMode].forEach(function (k) { removeKeyIfPresent(k); });
    resetSoundState();
  }
  function resetTabFor(tab, id) {
    const cid = id || activeChildId();
    if (tab === 'feed') resetFeedFor(cid);
    else if (tab === 'diaper') resetDiaperFor(cid);
    else if (tab === 'hospital') resetHospitalFor(cid);
    else if (tab === 'photo') resetPhotoFor(cid);
    else if (tab === 'food') resetFoodFor(cid);
    else if (tab === 'vaccine') resetVaccineFor(cid);
    else if (tab === 'checkup') resetCheckupFor(cid);
    else if (tab === 'sound') resetSoundFor();
  }

  /* =========================================================
     🧹 내 아이로 재설정 — 8개 탭 · 모든 아이의 기록을 통째로 0으로 비운다
     ① 수유·수면(타이머 · 24시간 일과표 · 7일 리듬)
     ② 기저귀  ③ 병원·체온(해열제 타이머)  ④ 필수예방접종
     ⑤ 이유식(메뉴 · 재료 · 알레르기)  ⑥ 성장컷(사진 · 키/몸무게)
     ⑦ 영유아·치아검진(검진일 · 발달 도장)  ⑧ 사운드&동화(즐겨찾기 · 최근 곡)
     아이별 '@id' 키까지 접두어로 쓸어 모아 지우고, 마지막에 초기화
     플래그(bh_reset_*)를 모든 아이에게 다시 켜서 예시 기록의 재부활도 막는다.
     ========================================================= */
  const RECORD_KEY_PREFIXES = [
    /* ① 수유·수면 · 실시간 모유/수면 타이머 · 24시간 일과표 · 최근 7일 리듬 · 직전 입력값 */
    'bh_log_', 'bh_sleep_start', 'bh_feed_timer', 'bh_day_history', 'bh_feed_last_',
    /* ② 기저귀 — bh_log_ 의 소변·대변 기록 + bh_reset_diaper 플래그 */
    /* ③ 병원·체온 · 해열제 타이머 · 투약 기록 */
    'bh_temp_last', 'bh_med_at', 'bh_med_dose_', 'bh_med_alert_marks',
    /* ④ 필수예방접종 — 접종일 · 시기 미리 알림 */
    'bh_vax_', 'bh_vremind',
    /* ⑤ 이유식 — 먹은 메뉴 · 먹어본 재료 · 알레르기 반응 · 준비 신호 */
    'bh_meal_', 'bh_food_', 'bh_allergy_', 'bh_ready_',
    /* ⑥ 성장컷 — 사진 · 공유 기록 */
    'bh_photo_', 'bh_last_share',
    /* ⑦ 영유아·치아검진 — 검진일 · 키/몸무게 메모 · 발달 체크 도장 */
    'bh_chkmeta_', 'bh_dev_',
    /* ⑧ 사운드&동화 — 즐겨찾기 · 마지막 곡 · 재생 설정 */
    'bh_sound_favs', 'bh_sound_vol', 'bh_sound_mode', 'bh_sfx_track', 'bh_sfx_tab',
    /* 기기에 남는 기록 — 초기화 플래그 · AI 코치 대화 · 장바구니 · SNS 설정 */
    'bh_reset_', 'bh_coach_chat@', 'bh_coach_quote', 'bh_cart_', 'bh_sns_'
  ];
  const RECORD_RESET_FLAGS = ['feed', 'diaper', 'hospital', 'photo', 'food'];
  function wipeAllRecords() {
    /* 1) 접두어에 걸리는 기록 키를 아이 범위(@id)까지 전부 제거 */
    lsKeys().forEach(function (k) {
      for (let i = 0; i < RECORD_KEY_PREFIXES.length; i++) {
        if (k.indexOf(RECORD_KEY_PREFIXES[i]) === 0) { lsRemove(k); break; }
      }
    });
    /* 2) 화면(메모리) 상태 — 열려 있던 초안 · 사진 점검 · 타이머 · 사운드 재생 */
    feedDraft = null; timelineSel = ''; weekSelYmd = '';
    pendingStoolNote = ''; stoolCheck = { photo: null, color: null, chips: {} };
    rashCheck = { photo: null, color: null, chips: {} };
    sliderTemp = null; resetMedDraft();
    photoFilter = 'all'; photoAgeFilter = 'all'; uploadError = '';
    foodDraft = null; foodHistFilter = 'all'; foodHistIng = ''; foodRecipeStage = '';
    vaxFilter = 'upcoming';
    activeQ = null; teaserOpen = false; snsFlash = null;
    clearTabResetArm(); clearTileResetArm();
    resetSoundState();
    /* 3) 모든 아이에게 초기화 플래그를 켜서 예시 기록이 다시 살아나지 않게 */
    getChildren().forEach(function (c) {
      RECORD_RESET_FLAGS.forEach(function (name) { setResetFlag(name, true, c.id); });
    });
    /* 4) 가족 공간(Supabase)에 동기화된 기록도 함께 지운다 */
    if (window.SsukssukiCloud && window.SsukssukiCloud.resetRecords) {
      try { window.SsukssukiCloud.resetRecords(); } catch (e) { /* ignore */ }
    }
  }
  function clearTabResetArm() {
    tabResetArmed = null; tabResetExpiresAt = 0;
    window.clearTimeout(tabResetTimer);
  }
  function clearTileResetArm() {
    tileResetArmed = false;
    window.clearTimeout(tileResetTimer);
  }
  function setActiveChild(id) {
    if (!getChildren().some(function (c) { return c.id === id; })) return;
    lsSet(K.activeChild, id);
    foodDraft = null; foodHistFilter = 'all'; foodHistIng = ''; foodRecipeStage = '';
  }
  function nextLocalId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function addChild(data) {
    const list = getChildren().slice();
    const n = list.length;
    const c = cleanChild(Object.assign({
      id: nextLocalId('c'),
      emoji: CHILD_EMOJIS[n % CHILD_EMOJIS.length],
      color: CHILD_COLORS[n % CHILD_COLORS.length]
    }, data), n);
    list.push(c);
    saveChildren(list);
    return c;
  }
  function updateChild(id, data) {
    const list = getChildren().slice();
    const i = list.findIndex(function (c) { return c.id === id; });
    if (i < 0) return;
    list[i] = cleanChild(Object.assign({}, list[i], data), i);
    saveChildren(list);
    if (id === 'main') {
      if (data.name) lsSet(K.name, data.name);
      if (data.stage) lsSet(K.stage, data.stage);
    }
  }
  function deleteChild(id) {
    const list = getChildren();
    if (list.length <= 1) return false;
    const next = list.filter(function (c) { return c.id !== id; });
    if (!next.length || next.length === list.length) return false;
    saveChildren(next);
    const activeId = lsGet(K.activeChild);
    if (activeId === id || (activeId && !next.some(function (c) { return c.id === activeId; }))) {
      lsSet(K.activeChild, next[0].id);
    }
    return true;
  }
  /* 🧹 아이 재설정 — 기본 세팅(신생아 · 돌쟁이)으로 되돌리고 8개 탭 모든 기록도 0으로 비운다 */
  function resetSampleChildren() {
    lsSet(K.name, DEFAULT_CHILD.name);
    lsSet(K.stage, DEFAULT_CHILD.stage);
    const list = freshDefaultChildren();
    saveChildren(list);
    lsSet(K.activeChild, 'main');
    wipeAllRecords();
    return list;
  }
  function switchChild(id) {
    if (id === activeChildId()) return false;
    clearTabResetArm();
    setActiveChild(id);
    activeQ = null; shopCat = null; photoFilter = 'all'; teaserOpen = false;
    pendingStoolNote = ''; sliderTemp = null; uploadError = ''; snsFlash = null;
    resetCheckState();
    window.clearTimeout(snsFlashTimer);
    commOpenPost = null; commCmtDraft = '';
    vaxFilter = 'upcoming';
    timelineSel = ''; weekSelYmd = '';
    renderHeader();
    renderBoard();
    if (openWidget) renderPanel({ resetScroll: true });
    const c = activeChild();
    toast(c.name + ' · ' + ageLineText(c.stage) + ' 홈보드로 전환했어요');
    return true;
  }

  function baselineLogs(stage, now) {
    const out = [];
    const noFeed = resetFlag('feed');
    const noDiaper = resetFlag('diaper');
    function add(type, h, m, extra) {
      const t = todayAt(h, m, now);
      if (t <= now) {
        const rec = Object.assign({ id: 'base_' + type + '_' + h + '_' + m, base: true, type: type, at: t }, extra || {});
        out.push(rec);
      }
    }
    function addSleep(sh, sm, eh, em) {
      const s = todayAt(sh, sm, now), e = todayAt(eh, em, now);
      if (e <= now) out.push({ id: 'base_sleep_' + sh + '_' + sm, base: true, type: 'sleep', at: s, end: e });
    }
    if (stage === 'newborn') {
      add('formula', 0, 40, { amount: 100 }); add('breast', 3, 20, { mins: 15 }); add('formula', 6, 0, { amount: 120 });
      add('formula', 9, 10, { amount: 115 }); add('breast', 12, 5, { mins: 18 }); add('formula', 14, 2, { amount: 135 });
      add('diaper_pee', 0, 50); add('diaper_pee', 5, 50); add('diaper_pee', 9, 20);
      add('diaper_poop', 11, 30, { note: '묽은 황금빛' }); add('diaper_pee', 13, 10);
      addSleep(1, 10, 5, 40); addSleep(8, 30, 9, 20); addSleep(13, 0, 14, 0);
    } else if (stage === 'toddler') {
      add('formula', 6, 40, { amount: 200 }); add('formula', 14, 30, { amount: 200 }); add('formula', 20, 30, { amount: 180 });
      add('diaper_pee', 7, 20); add('diaper_pee', 12, 10); add('diaper_poop', 10, 0, { note: '보통' }); add('diaper_pee', 16, 40);
      addSleep(0, 0, 6, 30); addSleep(12, 30, 14, 0);
    } else {
      add('formula', 0, 40, { amount: 190 }); add('formula', 6, 10, { amount: 210 }); add('breast', 10, 0, { mins: 12 }); add('formula', 13, 30, { amount: 200 });
      add('diaper_pee', 1, 20); add('diaper_pee', 6, 30); add('diaper_poop', 11, 0, { note: '조금 단단해졌어요' });
      add('diaper_pee', 14, 10); add('diaper_pee', 16, 5);
      addSleep(0, 0, 6, 0); addSleep(8, 50, 10, 10); addSleep(14, 30, 15, 20);
    }
    if (!noFeed && !noDiaper) return out;
    return out.filter(function (rec) {
      if (rec.type === 'diaper_pee' || rec.type === 'diaper_poop') return !noDiaper;
      if (rec.type === 'formula' || rec.type === 'breast' || rec.type === 'sleep') return !noFeed;
      return true;
    });
  }

  function storedLogs(now) {
    const start = startOfToday(now);
    const out = [];
    lsKeys().forEach(function (k) {
      if (k.indexOf(K.logPrefix) !== 0) return;
      if (!keyInChildScope(k)) return;
      const raw = lsGet(k);
      if (!raw) return;
      try {
        const o = JSON.parse(raw);
        if (!o || !o.type || typeof o.at !== 'number') return;
        if (o.at < start || o.at > now) return;
        if (o.type === 'sleep' && (typeof o.end !== 'number' || o.end <= o.at)) return;
        out.push(o);
      } catch (e) { /* skip broken record */ }
    });
    return out;
  }

  function allLogs(stage, now) {
    return baselineLogs(stage, now).concat(storedLogs(now)).sort(function (a, b) { return a.at - b.at; });
  }

  function computeDay(stage, now) {
    const logs = allLogs(stage, now);
    const milk = logs.filter(function (l) { return l.type === 'formula' || l.type === 'breast'; });
    const formula = milk.filter(function (l) { return l.type === 'formula'; });
    const breast = milk.filter(function (l) { return l.type === 'breast'; });
    const totalMl = formula.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0);
    const lastMilk = milk.length ? milk[milk.length - 1].at : null;
    const peeLogs = logs.filter(function (l) { return l.type === 'diaper_pee'; });
    const poopLogs = logs.filter(function (l) { return l.type === 'diaper_poop'; });
    const diaperLogs = logs.filter(function (l) { return l.type === 'diaper_pee' || l.type === 'diaper_poop'; });
    const sleepLogs = logs.filter(function (l) { return l.type === 'sleep' && l.end; });
    const pumpLogs = logs.filter(function (l) { return l.type === 'pump'; });
    const pumpMl = pumpLogs.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0);
    const dayStart = startOfToday(now);
    let sleepMs = 0;
    sleepLogs.forEach(function (l) {
      sleepMs += Math.max(0, Math.min(l.end, now) - Math.max(l.at, dayStart));
    });
    const sleepStart = Number(lsGet(ck(K.sleepStart))) || 0;
    const sleeping = sleepStart > 0 && sleepStart <= now;
    const dayObj = {
      stage: stage, now: now, logs: logs,
      totalMl: totalMl, breastCount: breast.length,
      lastMilk: lastMilk, sleepMin: Math.round(sleepMs / 60000),
      sleepStart: sleepStart, sleeping: sleeping,
      pee: peeLogs.length, poop: poopLogs.length,
      diaperTotal: peeLogs.length + poopLogs.length,
      lastDiaper: diaperLogs.length ? Math.max.apply(null, diaperLogs.map(function (l) { return l.at; })) : null,
      lastPoop: poopLogs.length ? poopLogs[poopLogs.length - 1].at : null,
      lastSleepEnd: sleepLogs.length ? Math.max.apply(null, sleepLogs.map(function (l) { return l.end; })) : null,
      pumpMl: pumpMl, pumpCount: pumpLogs.length
    };
    recordDayHistory(stage, dayObj, now);
    return dayObj;
  }

  /* ---------- 🍼 수유·수면 — 버튼 맞춤 · 직접 입력 · 어제 대비 · 경과 표시 helpers ---------- */
  const FEED_BTN_DEFS = [
    { key: 'formula', label: '분유' },
    { key: 'breast', label: '모유' },
    { key: 'pump', label: '유축' },
    { key: 'sleep', label: '수면' },
    { key: 'pee', label: '소변' },
    { key: 'poop', label: '대변' }
  ];
  function feedHiddenFor(id) {
    let arr = null;
    try { arr = JSON.parse(lsGet(ck(K.feedHidden, id)) || '[]'); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    return arr.filter(function (k) { return FEED_BTN_DEFS.some(function (d) { return d.key === k; }); });
  }
  function feedHidden() { return feedHiddenFor(activeChildId()); }
  function saveFeedHiddenFor(id, arr) { lsSet(ck(K.feedHidden, id), JSON.stringify(arr)); }
  function saveFeedHidden(arr) { saveFeedHiddenFor(activeChildId(), arr); }
  /* 아이 설정의 수유 방식 → ⚙️ 버튼 맞춤(분유·모유 버튼)에 자연스럽게 반영 */
  function applyFeedingFit(childId, feeding) {
    if (!feeding) return;
    let hid = feedHiddenFor(childId).slice();
    function show(k) { hid = hid.filter(function (x) { return x !== k; }); }
    function hide(k) { if (hid.indexOf(k) < 0) hid.push(k); }
    if (feeding === 'breast') { show('breast'); hide('formula'); }
    else if (feeding === 'formula') { show('formula'); hide('breast'); }
    else if (feeding === 'mixed') { show('breast'); show('formula'); }
    hid = FEED_BTN_DEFS.map(function (d) { return d.key; }).filter(function (k) { return hid.indexOf(k) >= 0; });
    saveFeedHiddenFor(childId, hid);
  }
  function feedLastDefaults() { return { ml: 120, breast: 15, pump: 80, sleepMin: 60, sleepStart: '' }; }
  function feedLastGet(field) {
    const raw = lsGet(ck(K.feedLast + field));
    if (field === 'sleepStart') return raw || '';
    const n = raw != null ? Number(raw) : NaN;
    const def = feedLastDefaults();
    return (isFinite(n) && n > 0) ? n : def[field];
  }
  function feedLastSet(field, value) { lsSet(ck(K.feedLast + field), value); }
  function feedDraftState() {
    if (!feedDraft) feedDraft = { ml: feedLastGet('ml'), breast: feedLastGet('breast'), pump: feedLastGet('pump'), sleepMin: feedLastGet('sleepMin'), sleepStart: feedLastGet('sleepStart') };
    return feedDraft;
  }

  /* ---------- ⏱ 모유(좌/우) · 수면 실시간 타이머 (아이별 · 새로고침 유지) ---------- */
  const FEED_TIMER_KINDS = ['breast-left', 'breast-right', 'sleep'];
  function feedTimerGet(id) {
    const raw = lsGet(ck(K.feedTimer, id));
    if (!raw) return null;
    try {
      const o = JSON.parse(raw);
      if (o && FEED_TIMER_KINDS.indexOf(o.kind) >= 0 && typeof o.startedAt === 'number' && o.startedAt > 0) return o;
    } catch (e) { /* ignore */ }
    return null;
  }
  function activeFeedTimer(now) {
    const t = feedTimerGet();
    if (t && t.startedAt <= now) return t;
    const ss = Number(lsGet(ck(K.sleepStart))) || 0;
    if (ss > 0 && ss <= now) return { kind: 'sleep', startedAt: ss };
    return null;
  }
  function feedTimerLabel(kind) {
    if (kind === 'sleep') return '수면';
    return kind === 'breast-right' ? '모유(오른쪽)' : '모유(왼쪽)';
  }
  function feedTimerShortLabel(kind) {
    if (kind === 'sleep') return '수면 중';
    return kind === 'breast-right' ? '모유(오)' : '모유(왼)';
  }
  function timerBadgeText(t, now) {
    if (!t) return '';
    if (t.kind === 'sleep') return '🌙 수면 중 ' + fmtTimer(now - t.startedAt);
    return '⏱ ' + feedTimerShortLabel(t.kind) + ' ' + fmtTimer(now - t.startedAt);
  }
  function clearFeedTimer() {
    lsRemove(ck(K.feedTimer));
    lsRemove(ck(K.sleepStart));
  }
  function startFeedTimer(kind) {
    if (FEED_TIMER_KINDS.indexOf(kind) < 0) return false;
    const now = Date.now();
    const cur = activeFeedTimer(now);
    if (cur) {
      toast(feedTimerLabel(cur.kind) + ' 타이머가 이미 진행 중이에요 · 먼저 저장하거나 취소해 주세요');
      return false;
    }
    lsSet(ck(K.feedTimer), JSON.stringify({ kind: kind, startedAt: now }));
    if (kind === 'sleep') lsSet(ck(K.sleepStart), now);
    return true;
  }
  function finishFeedTimer() {
    const now = Date.now();
    const t = activeFeedTimer(now);
    if (!t) return null;
    const mins = Math.max(1, Math.round((now - t.startedAt) / 60000));
    if (t.kind === 'sleep') {
      const rec = { id: newId('l'), type: 'sleep', at: t.startedAt, end: now };
      lsSet(K.logPrefix + rec.id + childSuffix(), JSON.stringify(rec));
      clearFeedTimer();
      return { rec: rec, mins: mins, kind: 'sleep' };
    }
    const rec = { id: newId('l'), type: 'breast', at: t.startedAt, mins: mins, side: t.kind === 'breast-right' ? 'right' : 'left' };
    lsSet(K.logPrefix + rec.id + childSuffix(), JSON.stringify(rec));
    clearFeedTimer();
    feedDraftState().breast = mins; feedLastSet('breast', mins);
    return { rec: rec, mins: mins, kind: t.kind };
  }
  function feedTimerCardHtml(now) {
    const t = activeFeedTimer(now);
    if (!t) {
      return '<section class="ft-card" id="feedTimerCard" aria-label="모유 · 수면 실시간 타이머">' +
          '<div class="ft-head"><b>⏱ 실시간 타이머</b><span>탭하면 시작 · 새로고침해도 계속 흘러요</span></div>' +
          '<div class="ft-start-row">' +
            '<button type="button" class="ft-start" data-act="timer-start" data-kind="breast-left" aria-label="모유 왼쪽 타이머 시작"><span class="ft-ico" aria-hidden="true">🤱</span><span class="ft-txt">모유<small>(왼쪽)</small></span></button>' +
            '<button type="button" class="ft-start" data-act="timer-start" data-kind="breast-right" aria-label="모유 오른쪽 타이머 시작"><span class="ft-ico" aria-hidden="true">🤱</span><span class="ft-txt">모유<small>(오른쪽)</small></span></button>' +
            '<button type="button" class="ft-start is-sleep" data-act="timer-start" data-kind="sleep" aria-label="수면 타이머 시작"><span class="ft-ico" aria-hidden="true">🌙</span><span class="ft-txt">수면 시작</span></button>' +
          '</div>' +
        '</section>';
    }
    const isSleep = t.kind === 'sleep';
    return '<section class="ft-card is-running' + (isSleep ? ' is-sleep' : '') + '" id="feedTimerCard" aria-label="진행 중인 실시간 타이머">' +
        '<div class="ft-head"><b>' + (isSleep ? '🌙 수면' : '🤱 ' + esc(feedTimerLabel(t.kind))) + ' 진행 중</b><span>' + fmtTime(t.startedAt) + ' 시작</span></div>' +
        '<div class="ft-clock" role="timer" aria-label="경과 시간"><span data-timer-elapsed>' + fmtTimer(now - t.startedAt) + '</span></div>' +
        '<div class="ft-run-row">' +
          '<button type="button" class="btn btn-primary ft-done" data-act="timer-finish">기록 저장(완료)</button>' +
          '<button type="button" class="btn btn-soft ft-cancel" data-act="timer-cancel">취소</button>' +
        '</div>' +
      '</section>';
  }

  /* ---------- 🕒 오늘 24시간 일과표 · 📅 최근 7일 리듬 ---------- */
  function dayTimelineEvents(stage, day, now) {
    const dayStart = startOfToday(now), dayEnd = dayStart + 86400000;
    const out = [];
    function push(ev) {
      if (!ev || typeof ev.start !== 'number') return;
      ev.start = clamp(ev.start, dayStart, dayEnd - 1);
      if (ev.end != null) ev.end = clamp(ev.end, ev.start, dayEnd);
      out.push(ev);
    }
    day.logs.forEach(function (l) {
      if (l.type === 'formula') push({ id: 'log:' + l.id, cat: 'formula', start: l.at, end: null, title: '분유 ' + (Number(l.amount) || 0) + 'ml', sub: (l.base ? '기본 예시 기록' : '내가 기록') });
      else if (l.type === 'breast') {
        const sd = l.side === 'right' ? '오른쪽' : (l.side === 'left' ? '왼쪽' : '');
        push({ id: 'log:' + l.id, cat: 'breast', start: l.at, end: l.mins ? l.at + Number(l.mins) * 60000 : null, title: '모유' + (sd ? '(' + sd + ')' : '') + (l.mins ? ' ' + l.mins + '분' : ''), sub: (l.base ? '기본 예시 기록' : '내가 기록') });
      }
      else if (l.type === 'pump') push({ id: 'log:' + l.id, cat: 'pump', start: l.at, end: null, title: '유축 ' + (Number(l.amount) || 0) + 'ml', sub: (l.base ? '기본 예시 기록' : '내가 기록') });
      else if (l.type === 'sleep') push({ id: 'log:' + l.id, cat: 'sleep', start: l.at, end: l.end, title: '수면', sub: fmtDur(Math.max(1, (l.end - l.at) / 60000)) + (l.base ? ' · 기본 예시 기록' : ' · 내가 기록') });
      else if (l.type === 'diaper_pee') push({ id: 'log:' + l.id, cat: 'pee', start: l.at, end: null, title: '소변 기저귀', sub: (l.base ? '기본 예시 기록' : '내가 기록') });
      else if (l.type === 'diaper_poop') push({ id: 'log:' + l.id, cat: 'poop', start: l.at, end: null, title: '대변 기저귀' + (l.note ? ' · ' + l.note : ''), sub: (l.base ? '기본 예시 기록' : '내가 기록') });
    });
    foodMealsToday(now).forEach(function (m) {
      const amt = Number(m.amount);
      const amtTxt = (m.amount != null && m.amount !== '' && isFinite(amt) && amt > 0) ? ' ' + amt + (m.unit === 'ml' ? 'ml' : 'g') : '';
      push({ id: 'meal:' + m.id, cat: 'meal', start: m.at, end: null, title: '이유식 · ' + m.name + amtTxt, sub: foodSlotLabel(m.slot) + ' · 내가 기록' });
    });
    const doses = getMedDoses();
    MED_CLASSES.forEach(function (c) {
      const at = doses[c.id];
      if (at && at >= dayStart && at < dayEnd) push({ id: 'med:' + c.id, cat: 'med', start: at, end: null, title: '투약 · ' + c.short, sub: '해열제 투약 기록' });
    });
    out.sort(function (a, b) { return a.start - b.start; });
    const laneEnd = [0, 0, 0];
    out.forEach(function (ev) {
      const sMin = (ev.start - dayStart) / 60000;
      const durMin = ev.end ? Math.max(0, (ev.end - ev.start) / 60000) : 0;
      const occupied = Math.max(sMin + durMin, sMin + 18);
      let lane = -1;
      for (let i = 0; i < 3; i++) { if (laneEnd[i] <= sMin) { lane = i; break; } }
      if (lane < 0) lane = laneEnd.indexOf(Math.min.apply(null, laneEnd));
      laneEnd[lane] = occupied;
      ev.lane = lane;
    });
    return out;
  }

  function childLogsInRange(s, e) {
    const out = [];
    lsKeys().forEach(function (k) {
      if (k.indexOf(K.logPrefix) !== 0 || !keyInChildScope(k)) return;
      try {
        const o = JSON.parse(lsGet(k) || 'null');
        if (!o || !o.type || typeof o.at !== 'number') return;
        if (o.at >= s && o.at < e) out.push(o);
        else if (o.type === 'sleep' && typeof o.end === 'number' && o.end > s && o.at < e) out.push(o);
      } catch (err) { /* skip broken record */ }
    });
    return out;
  }

  function weekRhythmData(day, now) {
    const hist = dayHistoryGet();
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      const s = d.getTime(), e = s + 86400000;
      const key = ymd(s);
      let ml = 0, sleepMin = 0, has = false;
      if (i === 0) {
        ml = day.totalMl; sleepMin = day.sleepMin;
        has = day.logs.length > 0 || ml > 0 || sleepMin > 0;
      } else {
        const saved = hist[key];
        if (saved && typeof saved === 'object') {
          ml = Number(saved.ml) || 0; sleepMin = Number(saved.sleepMin) || 0; has = true;
        } else {
          childLogsInRange(s, e).forEach(function (l) {
            if (l.type === 'formula') { ml += Number(l.amount) || 0; has = true; }
            else if (l.type === 'sleep' && typeof l.end === 'number') {
              const ov = Math.max(0, Math.min(l.end, e) - Math.max(l.at, s));
              if (ov > 0) { sleepMin += ov / 60000; has = true; }
            }
          });
        }
      }
      out.push({ ymd: key, ts: s, wd: ['일', '월', '화', '수', '목', '금', '토'][d.getDay()], ml: Math.round(ml), sleepMin: Math.round(sleepMin), has: has, today: i === 0 });
    }
    return out;
  }

  function weekRhythmHtml(day, now) {
    const data = weekRhythmData(day, now);
    const todayKey = data[data.length - 1].ymd;
    if (!weekSelYmd || !data.some(function (d) { return d.ymd === weekSelYmd; })) weekSelYmd = todayKey;
    const maxMl = Math.max(1, Math.max.apply(null, data.map(function (d) { return d.ml; })));
    const maxSleep = Math.max(60, Math.max.apply(null, data.map(function (d) { return d.sleepMin; })));
    const cols = data.map(function (d) {
      const on = d.ymd === weekSelYmd;
      const mlH = d.ml > 0 ? Math.max(8, Math.round(d.ml / maxMl * 100)) : 0;
      const slH = d.sleepMin > 0 ? Math.max(8, Math.round(d.sleepMin / maxSleep * 100)) : 0;
      const aria = (d.today ? '오늘 ' : d.wd + '요일 ') + '분유 ' + d.ml + 'ml, 수면 ' + fmtDur(d.sleepMin);
      return '<button type="button" class="wr-day' + (d.today ? ' is-today' : '') + (on ? ' is-on' : '') + '" data-act="wr-pick" data-ymd="' + d.ymd + '" aria-pressed="' + on + '" aria-label="' + esc(aria) + '">' +
          '<span class="wr-bars" aria-hidden="true">' +
            '<i class="wr-bar is-ml" style="height:' + mlH + '%"></i>' +
            '<i class="wr-bar is-sleep" style="height:' + slH + '%"></i>' +
          '</span>' +
          '<span class="wr-wd" aria-hidden="true">' + (d.today ? '오늘' : d.wd) + '</span>' +
        '</button>';
    }).join('');
    const sd = data.find(function (d) { return d.ymd === weekSelYmd; }) || data[data.length - 1];
    const dd = new Date(sd.ts);
    const detail = (sd.today ? '오늘' : (dd.getMonth() + 1) + '월 ' + dd.getDate() + '일 (' + sd.wd + ')') +
      ' · 분유 ' + sd.ml + 'ml · 수면 ' + fmtDur(sd.sleepMin);
    return '<section class="wr-card" id="weekRhythm" aria-label="최근 7일 리듬">' +
        '<div class="wr-head"><b>📅 최근 7일 리듬</b><span>막대를 누르면 그날 합계</span></div>' +
        '<div class="wr-chart" role="group" aria-label="최근 7일 요일별 총 수유량과 수면 시간">' + cols + '</div>' +
        '<div class="wr-legend"><span><i class="wr-key is-ml"></i>분유 ml</span><span><i class="wr-key is-sleep"></i>수면 시간</span></div>' +
        '<div class="wr-detail" role="status" aria-live="polite">' + esc(detail) + '</div>' +
      '</section>';
  }

  function dayTimelineCardHtml(stage, day, now) {
    const dayStart = startOfToday(now), dayEnd = dayStart + 86400000;
    const evs = dayTimelineEvents(stage, day, now);
    let sel = timelineSel ? evs.find(function (e) { return e.id === timelineSel; }) : null;
    if (!sel && timelineSel) timelineSel = '';
    const counts = { formula: 0, breast: 0, pump: 0, sleep: 0, diaper: 0, meal: 0, med: 0 };
    evs.forEach(function (e) {
      if (e.cat === 'pee' || e.cat === 'poop') counts.diaper++;
      else if (counts[e.cat] != null) counts[e.cat]++;
    });
    const blocks = evs.map(function (e) {
      const sMin = (e.start - dayStart) / 60000;
      const top = 5 + e.lane * 13;
      const on = sel && sel.id === e.id;
      let cls = 'tl-ev cat-' + e.cat + (on ? ' is-on' : '');
      let styleS;
      if (e.end && e.end > e.start) {
        const pct = clamp(sMin / 1440 * 100, 0, 99);
        const durPct = Math.max(2.2, (e.end - e.start) / 60000 / 1440 * 100);
        const w = Math.min(100 - pct, durPct);
        styleS = 'left:' + pct.toFixed(3) + '%;width:' + w.toFixed(3) + '%;top:' + top + 'px';
      } else {
        const pct = clamp(sMin / 1440 * 100, 1.4, 98.6);
        cls += ' is-dot';
        styleS = 'left:' + pct.toFixed(3) + '%;top:' + top + 'px';
      }
      const aria = fmtTime(e.start) + (e.end ? '~' + fmtTime(e.end) : '') + ' ' + e.title;
      return '<button type="button" class="' + cls + '" style="' + styleS + '" data-act="tl-pick" data-tlid="' + esc(e.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(aria) + '"></button>';
    }).join('');
    const grid = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(function (h) {
      return '<i class="tl-grid" style="left:' + (h / 24 * 100) + '%" aria-hidden="true"></i>';
    }).join('');
    const nowLeft = clamp((now - dayStart) / 60000 / 1440 * 100, 0, 100).toFixed(3);
    const legend = [
      ['formula', '분유'], ['breast', '모유'], ['pump', '유축'], ['sleep', '수면'],
      ['diaper', '기저귀'], ['meal', '이유식'], ['med', '투약']
    ].map(function (x) {
      return '<span class="tl-lg' + (counts[x[0]] ? '' : ' is-zero') + '"><i class="tl-dot cat-' + x[0] + '"></i>' + x[1] + ' <b>' + counts[x[0]] + '</b></span>';
    }).join('');
    let detail;
    if (sel) {
      detail = '<div class="tl-detail has-sel" role="status" aria-live="polite">' +
          '<i class="tl-dot cat-' + sel.cat + '"></i>' +
          '<span><b>' + fmtTime(sel.start) + (sel.end ? ' ~ ' + fmtTime(sel.end) : '') + '</b> · ' + esc(sel.title) + (sel.sub ? ' <em>' + esc(sel.sub) + '</em>' : '') + '</span>' +
        '</div>';
    } else {
      detail = '<div class="tl-detail" role="status" aria-live="polite"><span>' + (evs.length ? '블록이나 점을 누르면 시각·내용이 여기에 보여요' : '오늘 기록이 아직 없어요 · 기록을 남기면 24시간 막대에 표시돼요') + '</span></div>';
    }
    return '<section class="day-tl-card" id="dayTimeline" aria-label="오늘 24시간 일과표">' +
        '<div class="day-tl-head"><b>🕒 오늘 24시간 일과표</b><span>' + evs.length + '개 기록</span></div>' +
        '<div class="day-tl-track" role="group" aria-label="오늘 0시부터 24시까지 기록 막대">' +
          grid + blocks +
          '<span class="tl-now" style="left:' + nowLeft + '%" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="tl-ticks" aria-hidden="true"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>24시</span></div>' +
        '<div class="day-tl-legend" aria-label="기록 종류별 개수">' + legend + '</div>' +
        detail +
      '</section>' +
      weekRhythmHtml(day, now);
  }

  function feedLastCopyDesc(l) {
    if (!l) return '';
    if (l.type === 'formula') return '분유 ' + (Number(l.amount) || 0) + 'ml';
    if (l.type === 'breast') {
      const sd = l.side === 'right' ? '(오른쪽)' : (l.side === 'left' ? '(왼쪽)' : '');
      return '모유' + sd + (l.mins ? ' ' + l.mins + '분' : '');
    }
    if (l.type === 'pump') return '유축 ' + (Number(l.amount) || 0) + 'ml';
    if (l.type === 'sleep') return '수면 ' + fmtDur(Math.max(1, (l.end - l.at) / 60000));
    return '';
  }
  function feedCopyLastHtml(items, now) {
    const last = items[0];
    if (!last) return '';
    const ago = now - last.at < 60000 ? '방금 전' : fmtElapsedAgo(now - last.at);
    const desc = feedLastCopyDesc(last);
    return '<button type="button" class="copy-last-btn" id="feedCopyLast" data-act="copy-last-feed" data-id="' + esc(last.id) + '" aria-label="' + esc('직전 기록 ' + ago + ' ' + desc + ' 그대로 다시 기록') + '">' +
        '<svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>' +
        '<span class="cl-txt"><b>직전 기록 그대로</b> · ' + esc(ago) + ' ' + esc(desc) + ' 다시 기록</span>' +
        '<span class="cl-tag">1탭 복사</span>' +
      '</button>';
  }

  /* 어제 같은 기준 대비 — 오늘까지의 하루 합계를 날짜별로 저장해 두고 어제 값을 비교한다.
     저장된 어제 기록이 없으면(첫 사용·예시 상태) 월령별 예시 기준으로 비교 예시를 보여준다. */
  const YDAY_DEMO = {
    newborn: { ml: 430, sleepMin: 350 },
    solids: { ml: 560, sleepMin: 420 },
    toddler: { ml: 540, sleepMin: 510 }
  };
  function dayHistoryGet() {
    let h = null;
    try { h = JSON.parse(lsGet(ck(K.dayHistory)) || '{}'); } catch (e) { h = null; }
    if (!h || typeof h !== 'object' || Array.isArray(h)) h = {};
    return h;
  }
  function recordDayHistory(stage, day, now) {
    const today = ymd(now);
    const hist = dayHistoryGet();
    const cur = hist[today] || {};
    if (cur.ml === day.totalMl && cur.breast === day.breastCount && cur.sleepMin === day.sleepMin && cur.pumpMl === day.pumpMl && cur.diaper === day.diaperTotal) return;
    /* 기록이 하나도 없는 빈 날(초기화 직후 포함)은 '0' 기록을 남기지 않는다 */
    if (!day.totalMl && !day.breastCount && !day.pumpCount && !day.sleepMin && !day.diaperTotal) {
      if (hist[today]) { delete hist[today]; if (Object.keys(hist).length) lsSet(ck(K.dayHistory), JSON.stringify(hist)); else lsRemove(ck(K.dayHistory)); }
      return;
    }
    hist[today] = { ml: day.totalMl, breast: day.breastCount, pumpMl: day.pumpMl, sleepMin: day.sleepMin, diaper: day.diaperTotal };
    const keys = Object.keys(hist).sort();
    while (keys.length > 14) { delete hist[keys.shift()]; }
    lsSet(ck(K.dayHistory), JSON.stringify(hist));
  }
  function yesterdayCompare(stage, day, now) {
    const hist = dayHistoryGet();
    const yKey = ymd(startOfToday(now) - 43200000);
    const saved = hist[yKey];
    if (saved && typeof saved === 'object') {
      return {
        demo: false, none: false,
        mlDiff: day.totalMl - (Number(saved.ml) || 0),
        sleepDiff: day.sleepMin - (Number(saved.sleepMin) || 0)
      };
    }
    if (resetFlag('feed')) return { demo: false, none: true, mlDiff: 0, sleepDiff: 0 };
    const y = YDAY_DEMO[stage];
    return {
      demo: true, none: false,
      mlDiff: day.totalMl - (Number(y.ml) || 0),
      sleepDiff: day.sleepMin - (Number(y.sleepMin) || 0)
    };
  }
  function fmtSignedMl(d) { return d ? ((d > 0 ? '+' : '-') + Math.abs(d) + 'ml') : '그대로'; }
  function fmtSignedMinutes(d) { return d ? ((d > 0 ? '+' : '-') + fmtDur(Math.abs(d))) : '그대로'; }
  function ydayDiffClass(d) { return d > 0 ? 'is-up' : (d < 0 ? 'is-down' : 'is-flat'); }
  function yesterdayPillHtml(stage, day, now) {
    const yd = yesterdayCompare(stage, day, now);
    if (yd.none) {
      return '<div class="yday-pill" role="status" aria-label="어제 같은 기준 대비 한 줄 비교">' +
          '<span class="yday-ic" aria-hidden="true">🌱</span>' +
          '<span class="yday-txt"><b>새로 시작했어요</b> · 오늘 첫 기록을 남기면 어제와 비교해 드려요</span>' +
          '<span class="yday-tag">오늘 첫 기록</span>' +
        '</div>';
    }
    const same = yd.mlDiff === 0 && yd.sleepDiff === 0;
    return '<div class="yday-pill" role="status" aria-label="어제 같은 기준 대비 한 줄 비교">' +
        '<span class="yday-ic" aria-hidden="true">📊</span>' +
        '<span class="yday-txt">' +
          (same ? '<b>어제와 같은 하루예요</b> · 오늘도 잘하고 있어요'
                : '어제보다 수유 <em class="yday-em ' + ydayDiffClass(yd.mlDiff) + '">' + esc(fmtSignedMl(yd.mlDiff)) + '</em> · 수면 <em class="yday-em ' + ydayDiffClass(yd.sleepDiff) + '">' + esc(fmtSignedMinutes(yd.sleepDiff)) + '</em>') +
        '</span>' +
        '<span class="yday-tag" title="' + (yd.demo ? '어제 기록이 아직 없어 예시 기준으로 비교했어요' : '어제 저장된 기록과 비교했어요') + '">' + (yd.demo ? '예시 기준' : '어제 기록') + '</span>' +
      '</div>';
  }

  /* 마지막 경과 시간 — 공동양육자 인수인계용 */
  function fmtAgoShort(ms) {
    const m = Math.max(0, Math.floor(ms / 60000));
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    const h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }
  function fmtElapsedAgo(ms) { return ms < 60000 ? '방금' : fmtElapsed(ms) + ' 전'; }
  function elapsedChipText(kind, day, now) {
    if (kind === 'diaper-short' || kind === 'diaper') {
      if (day.lastDiaper == null) return kind === 'diaper-short' ? '기록 전' : '오늘 기록 없음';
      return kind === 'diaper-short' ? fmtAgoShort(now - day.lastDiaper) : fmtElapsedAgo(now - day.lastDiaper);
    }
    if (kind === 'sleep') {
      if (day.sleeping) return '자는 중 · ' + (now - day.sleepStart < 60000 ? '방금' : fmtElapsed(now - day.sleepStart) + '째');
      return day.lastSleepEnd != null ? fmtElapsedAgo(now - day.lastSleepEnd) : '오늘 기록 없음';
    }
    if (kind === 'feed-long') return day.lastMilk != null ? fmtElapsedAgo(now - day.lastMilk) : '오늘 기록 없음';
    return '';
  }
  function lastStripHtml(day, now) {
    return '<div class="last-strip" role="status" aria-label="마지막 기록 경과 시간">' +
        '<span class="last-chip is-diaper">💧 마지막 기저귀 <b data-elapsed="diaper-long">' + esc(elapsedChipText('diaper', day, now)) + '</b></span>' +
        '<span class="last-chip is-sleep">🌙 마지막 수면 <b data-elapsed="sleep-long">' + esc(elapsedChipText('sleep', day, now)) + '</b></span>' +
      '</div>';
  }

  function statusText(day, now) {
    let feedPart;
    if (day.lastMilk == null) feedPart = '오늘 첫 수유 전';
    else {
      const ms = now - day.lastMilk;
      feedPart = ms < 60000 ? '방금 수유' : fmtElapsed(ms) + ' 전 수유';
    }
    return feedPart + ' · 오늘 기저귀 ' + day.diaperTotal + '회';
  }

  function getLastTemp(now) {
    const raw = lsGet(ck(K.tempLast));
    if (raw) {
      try {
        const o = JSON.parse(raw);
        if (o && typeof o.value === 'number' && isFinite(o.value)) {
          return { value: o.value, at: typeof o.at === 'number' ? o.at : now, base: false, voice: !!o.voice };
        }
      } catch (e) { /* ignore */ }
    }
    if (resetFlag('hospital')) return { value: null, at: 0, base: false, empty: true };
    return { value: 36.8, at: Math.min(todayAt(9, 0, now), now), base: true };
  }
  function hasTempReading(t) { return !!t && typeof t.value === 'number' && isFinite(t.value); }

  function tempStatus(v) {
    if (v >= 39.0) return { label: '고열', cls: 'is-fever' };
    if (v >= 38.0) return { label: '발열', cls: 'is-fever' };
    if (v >= 37.5) return { label: '미열', cls: 'is-mild' };
    return { label: '정상', cls: '' };
  }

  function getAllergy(id) {
    const def = ALLERGY_DEFAULT[id] || { status: 'idle', days: 0 };
    const raw = lsGet(ck(K.allergyPrefix + id));
    if (raw) {
      try {
        const o = JSON.parse(raw);
        if (o && o.status) return { status: o.status, days: Number(o.days) || 0 };
      } catch (e) { /* ignore */ }
    }
    if (resetFlag('food')) return { status: 'idle', days: 0 };
    return { status: def.status, days: def.days };
  }
  function isFoodDone(id) { return lsGet(ck(K.foodPrefix + id)) != null; }

  /* ---------- 💉 예방접종 기록 & 요약 ---------- */
  function ymd(ts) {
    const d = new Date(ts == null ? Date.now() : ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function vaxDateFromYmd(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0).getTime() : Date.now();
  }
  function vaxFmtDate(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!m) return '';
    const y = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
    return (y !== new Date().getFullYear() ? y + '년 ' : '') + mo + '월 ' + da + '일';
  }
  function vaxFmtDay(ts) {
    const d = new Date(ts);
    const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + wd + ')';
  }
  function vaxRecord(id) {
    const raw = lsGet(ck(K.vaxPrefix + id));
    if (raw == null || raw === '') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { date: raw, at: 0 };
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        const date = (typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) ? o.date : '';
        return { date: date, at: Number(o.at) || 0 };
      }
    } catch (e) { /* ignore */ }
    const n = Number(raw);
    if (isFinite(n) && n > 0) return { date: ymd(n), at: n };
    return { date: '', at: 0 };
  }
  function vaxSummary(stage, now) {
    now = now || Date.now();
    const age = ageDaysFor(stage);
    const list = VAX_DOSES.map(function (d, i) {
      const rec = vaxRecord(d.id);
      const it = { d: d, id: d.id, idx: i, title: vaxTitle(d), group: vaxGroup(d.group), rec: rec, diff: 0, left: 0 };
      if (rec) it.state = 'done';
      else if (age < d.start) { it.state = 'upcoming'; it.diff = d.start - age; }
      else if (age <= d.end) { it.state = 'due'; it.left = d.end - age; }
      else { it.state = 'overdue'; it.diff = age - d.end; }
      it.date = now + (d.start - age) * 86400000;
      it.endDate = now + (d.end - age) * 86400000;
      return it;
    });
    const done = list.filter(function (x) { return x.state === 'done'; });
    const due = list.filter(function (x) { return x.state === 'due'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const upcoming = list.filter(function (x) { return x.state === 'upcoming'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const overdue = list.filter(function (x) { return x.state === 'overdue'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const nextUp = upcoming[0] || null;
    const nextGroup = nextUp ? upcoming.filter(function (x) { return x.d.start === nextUp.d.start; }) : [];
    const expected = list.filter(function (x) { return x.d.start <= age; });
    const doneExpected = expected.filter(function (x) { return x.state === 'done'; }).length;
    const pct = expected.length ? Math.round(doneExpected / expected.length * 100) : 0;
    const soon = !!nextUp && nextUp.diff <= 31;
    const dueGroupIds = [];
    due.forEach(function (x) { if (dueGroupIds.indexOf(x.d.group) < 0) dueGroupIds.push(x.d.group); });

    let tileBig, tileUnit;
    if (soon) { tileBig = 'D-' + nextUp.diff; tileUnit = vaxGroup(nextUp.d.group).short; }
    else if (due.length) { tileBig = due.length + '종'; tileUnit = vaxGroup(due[0].d.group).short; }
    else if (nextUp) { tileBig = 'D-' + nextUp.diff; tileUnit = vaxGroup(nextUp.d.group).short; }
    else { tileBig = '완료'; tileUnit = '전 일정'; }

    const sub = [];
    const subShort = [];
    if (soon) {
      sub.push('다가오는 ' + nextGroup.length + '종 · ' + vaxGroup(nextUp.d.group).summary);
      subShort.push('다가오는 ' + nextGroup.length + '종 · ' + vaxFmtDay(nextUp.date));
    } else if (due.length) {
      sub.push('이번 달 챙길 ' + due.length + '종 · ' + dueGroupIds.map(function (g) { return vaxGroup(g).label; }).join(' · '));
      subShort.push('이번 달 챙길 ' + due.length + '종 · ' + dueGroupIds.map(function (g) { return vaxGroup(g).label; }).join(' · '));
    } else if (nextUp) {
      sub.push('다음 ' + vaxGroup(nextUp.d.group).label + ' ' + nextGroup.length + '종 · D-' + nextUp.diff);
      subShort.push('다음 ' + vaxGroup(nextUp.d.group).label + ' ' + nextGroup.length + '종 · D-' + nextUp.diff);
    } else if (done.length) {
      sub.push('표준 일정 모두 완료');
      subShort.push('표준 일정 모두 완료');
    }
    if (overdue.length) { sub.push('지난 일정 ' + overdue.length + '종 기록 확인'); subShort.push('지난 일정 ' + overdue.length + '종 기록 확인'); }
    else if (expected.length) { sub.push('차례 온 접종 ' + doneExpected + '/' + expected.length + ' 완료'); subShort.push('차례 온 접종 ' + doneExpected + '/' + expected.length + ' 완료'); }

    const chips = (soon || !due.length ? nextGroup : due).slice(0, 8).map(function (x) { return x.title; });

    return {
      age: age, list: list, done: done, due: due, dueGroupIds: dueGroupIds, upcoming: upcoming, overdue: overdue,
      nextUp: nextUp, nextGroup: nextGroup, expected: expected, doneExpected: doneExpected, pct: pct, soon: soon,
      tileBig: tileBig, tileUnit: tileUnit, sub: sub, subShort: subShort, chips: chips
    };
  }

  /* ---------- 🩺 영유아·치아검진 요약 & 행 ---------- */
  function checkupSummary(stage, now, kind) {
    now = now || Date.now();
    const age = ageDaysFor(stage);
    const pool = kind ? CHECKUP_ITEMS.filter(function (d) { return d.kind === kind; }) : CHECKUP_ITEMS;
    const list = pool.map(function (d) {
      const i = CHECKUP_ITEMS.indexOf(d);
      const rec = vaxRecord(d.id);
      const it = { d: d, id: d.id, idx: i, rec: rec, diff: 0, left: 0 };
      if (rec) it.state = 'done';
      else if (age < d.start) { it.state = 'upcoming'; it.diff = d.start - age; }
      else if (age <= d.end) { it.state = 'due'; it.left = d.end - age; }
      else { it.state = 'overdue'; it.diff = age - d.end; }
      it.date = now + (d.start - age) * 86400000;
      it.endDate = now + (d.end - age) * 86400000;
      return it;
    });
    const done = list.filter(function (x) { return x.state === 'done'; });
    const due = list.filter(function (x) { return x.state === 'due'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const upcoming = list.filter(function (x) { return x.state === 'upcoming'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const overdue = list.filter(function (x) { return x.state === 'overdue'; }).sort(function (a, b) { return a.d.start - b.d.start || a.idx - b.idx; });
    const nextUp = upcoming[0] || null;
    const expected = kind ? list.slice() : list.filter(function (x) { return x.d.start <= age; });
    const doneExpected = expected.filter(function (x) { return x.state === 'done'; }).length;
    return { age: age, kind: kind || 'all', list: list, done: done, due: due, upcoming: upcoming, overdue: overdue, nextUp: nextUp, expected: expected, doneExpected: doneExpected };
  }
  function checkupTileContent(s) {
    let tileBig, tileUnit;
    const sub = [], subShort = [];
    let chips = [];
    if (s.due.length) {
      tileBig = s.due[0].d.round; tileUnit = '검진 시기';
      const line = '지금 대상 · ' + s.due[0].d.name + (s.due.length > 1 ? ' 외 ' + (s.due.length - 1) + '건' : '');
      sub.push(line); subShort.push('지금 대상 · ' + s.due[0].d.name);
      chips = s.due.slice(0, 3).map(function (x) { return x.d.name; });
    } else if (s.nextUp) {
      tileBig = 'D-' + s.nextUp.diff; tileUnit = s.nextUp.d.round;
      sub.push('다음 검진 · ' + s.nextUp.d.name + ' (' + s.nextUp.d.period + ')');
      subShort.push('다음 ' + s.nextUp.d.name + ' · ' + vaxFmtDay(s.nextUp.date));
      chips = [s.nextUp.d.name, s.nextUp.d.period];
    } else {
      tileBig = '완료'; tileUnit = '전 일정';
      sub.push('표준 검진 일정 모두 완료'); subShort.push('표준 검진 일정 모두 완료');
    }
    if (s.overdue.length) { sub.push('지난 일정 ' + s.overdue.length + '건 기록 확인'); subShort.push('지난 일정 ' + s.overdue.length + '건 기록 확인'); }
    else if (s.expected.length) { sub.push('검진 완료 ' + s.doneExpected + '/' + s.expected.length + '건'); subShort.push('검진 완료 ' + s.doneExpected + '/' + s.expected.length + '건'); }
    const pct = s.expected.length ? Math.round(s.doneExpected / s.expected.length * 100) : 0;
    return { big: tileBig, unit: tileUnit, sub: sub, subShort: subShort, chips: chips, pct: pct };
  }
  function checkupRowHtml(it, now) {
    const d = it.d;
    const done = it.state === 'done';
    const isHealth = d.kind === 'health';
    const meta = done ? checkupMeta(d.id) : { height: '', weight: '', memo: '' };
    const memo = meta.memo;
    let tag, tagCls, when;
    if (done) {
      tag = '완료'; tagCls = 'is-done';
      const dot = it.rec && it.rec.date ? it.rec.date.replace(/-/g, '.') : '';
      when = dot ? '검진 완료 · ' + dot : '검진 완료';
    } else if (it.state === 'due') {
      tag = '지금'; tagCls = 'is-due';
      when = vaxFmtDate(ymd(it.endDate)) + '까지 · 기한 D-' + it.left;
    } else if (it.state === 'upcoming') {
      tag = 'D-' + it.diff; tagCls = 'is-soon';
      when = vaxFmtDay(it.date) + ' · 생후 ' + d.start + '일';
    } else {
      tag = '확인 필요'; tagCls = 'is-overdue';
      when = '표준 시기 지남 · 기록 없음';
    }
    const cls = done ? 'is-done' : (it.state === 'due' ? 'is-due' : (it.state === 'overdue' ? 'is-overdue' : 'is-upcoming'));
    return '<li class="vax-row chk-row ' + cls + '">' +
        '<button type="button" class="vax-check" data-act="checkup-toggle" data-check="' + d.id + '" aria-pressed="' + done + '" aria-label="' + esc(d.name + (done ? ' 검진 완료 해제' : ' 검진 완료로 체크')) + '">' +
          '<span class="check-box" aria-hidden="true"><svg class="ic"><use href="#i-check"></use></svg></span>' +
          '<span class="vax-copy">' +
            '<span class="vax-line"><b class="vax-name">' + esc(d.name) + '</b><span class="vax-tag ' + tagCls + '">' + esc(tag) + '</span></span>' +
            '<span class="vax-meta">' + esc(d.kindLabel + ' · ' + d.period) + '</span>' +
            (isHealth && d.peer ? '<span class="vax-peer">📏 또래 평균 키 ' + d.peer.hMin + '~' + d.peer.hMax + 'cm · 몸무게 ' + d.peer.wMin + '~' + d.peer.wMax + 'kg</span>' : '') +
            '<span class="vax-when">' + esc(when) + '</span>' +
            (memo ? '<span class="vax-memo">📝 ' + esc(memo) + '</span>' : '') +
          '</span>' +
          '<span class="vax-cta">' + (done ? '완료 ✓' : '검진 완료') + '</span>' +
        '</button>' +
        (done ? '<div class="vax-date-bar"><label class="vax-date-label" for="chkd-' + d.id + '">검진일</label><input type="date" id="chkd-' + d.id + '" class="vax-date-input" data-vax-date="' + d.id + '" aria-label="' + esc(d.name + ' 검진일 선택') + '" value="' + esc((it.rec && it.rec.date) || ymd(now)) + '" max="' + ymd(now) + '"></div>' : '') +
        (done && isHealth ? '<div class="vax-measure-bar">' +
          '<label class="vax-measure-field" for="chkh-' + d.id + '"><span>키</span><input type="number" inputmode="decimal" step="0.1" min="20" max="200" id="chkh-' + d.id + '" class="vax-measure-input" data-check-height="' + d.id + '" placeholder="예: 72" value="' + esc(meta.height) + '"><em>cm</em></label>' +
          '<label class="vax-measure-field" for="chkw-' + d.id + '"><span>몸무게</span><input type="number" inputmode="decimal" step="0.1" min="1" max="100" id="chkw-' + d.id + '" class="vax-measure-input" data-check-weight="' + d.id + '" placeholder="예: 8.8" value="' + esc(meta.weight) + '"><em>kg</em></label>' +
        '</div>' : '') +
        (done && isHealth ? (function () {
          const cmp = peerCompare(d, meta.height, meta.weight);
          return '<div class="vax-compare" role="status">' +
            (cmp.length
              ? cmp.map(function (c) { return '<span class="chk-badge' + (c.ok ? '' : ' is-out') + '">' + esc(c.text) + '</span>'; }).join('')
              : '<span class="vax-compare-empty">키 · 몸무게를 적으면 또래 평균과 비교해 드려요</span>') +
            '<span class="vax-compare-note">또래 기준: 키 ' + d.peer.hMin + '~' + d.peer.hMax + 'cm · 몸무게 ' + d.peer.wMin + '~' + d.peer.wMax + 'kg · 참고용이라 아이마다 성장 속도는 달라요</span>' +
          '</div>';
        })() : '') +
        (done ? '<div class="vax-memo-bar"><label class="vax-date-label" for="chkm-' + d.id + '">메모</label><input type="text" id="chkm-' + d.id + '" class="vax-memo-input" data-check-memo="' + d.id + '" maxlength="120" placeholder="예: 키 72cm · 몸무게 8.8kg · 정상" aria-label="' + esc(d.name + ' 검진 메모') + '" value="' + esc(memo) + '"></div>' : '') +
      '</li>';
  }

  /* ---------- 🔔 예방접종 시기 미리 알림 (D-7 · D-3 · 당일) ---------- */
  function vaxRemindSettings() {
    let o = null;
    try { o = JSON.parse(lsGet('bh_vremind') || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    return { d7: o.d7 !== false, d3: o.d3 !== false, d0: o.d0 !== false };
  }
  function saveVaxRemindSettings(o) { lsSet('bh_vremind', JSON.stringify(o)); }
  function vaxRemindersDue(age, settings) {
    const st = settings || vaxRemindSettings();
    const out = [];
    VAX_DOSES.forEach(function (d) {
      if (vaxRecord(d.id)) return;
      const left = d.start - age;
      if ((left === 7 && st.d7) || (left === 3 && st.d3) || (left === 0 && st.d0)) out.push({ d: d, left: left });
    });
    return out;
  }
  function vaxImminentItems(age) {
    return VAX_DOSES.filter(function (d) {
      if (vaxRecord(d.id)) return false;
      const left = d.start - age;
      return left >= 0 && left <= 7;
    }).sort(function (a, b) { return a.start - b.start; });
  }
  function vaxNotifPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission || 'default';
  }
  let _lastVaxRemindCheck = 0;
  function maybeFireVaxReminders(now) {
    if (now - _lastVaxRemindCheck < 30000) return;
    _lastVaxRemindCheck = now;
    const stage = getStage();
    const age = ageDaysFor(stage);
    const due = vaxRemindersDue(age);
    if (!due.length) return;
    if (vaxNotifPermission() !== 'granted') return;
    const dayKey = ymd(now);
    let marks = {};
    try { marks = JSON.parse(lsGet('bh_vremind_marks') || '{}') || {}; } catch (e) { marks = {}; }
    const childId = activeChildId();
    const fresh = due.filter(function (x) { return !marks[dayKey + '|' + childId + '|' + x.d.id + '|' + x.left]; });
    if (!fresh.length) return;
    const groups = {};
    fresh.forEach(function (x) { (groups[x.left] = groups[x.left] || []).push(x); });
    Object.keys(groups).forEach(function (k) {
      const left = Number(k);
      const list = groups[k];
      const label = left === 0 ? '오늘' : 'D-' + left;
      const names = list.slice(0, 4).map(function (x) { return vaxTitle(x.d); }).join(' · ') + (list.length > 4 ? ' 등 ' + list.length + '종' : '');
      const when = vaxFmtDay(now + left * 86400000).replace(/\s*\(.*\)$/, '');
      const body = getName() + ' · ' + label + ' 접종 시기 — ' + names + (left === 0 ? '' : ' · ' + when);
      try {
        new Notification('애기어때 예방접종 알림', { body: body, tag: 'ssukssuki-vax-' + childId + '-' + left + '-' + dayKey });
      } catch (e) { /* ignore */ }
      toast('🔔 ' + label + ' 예방접종 알림 · ' + names);
    });
    fresh.forEach(function (x) { marks[dayKey + '|' + childId + '|' + x.d.id + '|' + x.left] = 1; });
    lsSet('bh_vremind_marks', JSON.stringify(marks));
  }

  /* ---------- 📅 예방접종 일정 .ics 캘린더 파일 ---------- */
  function icsEsc(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function icsStamp(now) {
    const d = new Date(now);
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z';
  }
  function icsDayAt(now, offsetDays) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }
  function vaxIcsEvents(stage, now) {
    const age = ageDaysFor(stage);
    const upcoming = VAX_DOSES.filter(function (d) { return !vaxRecord(d.id) && d.start > age; })
      .sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    const starts = [];
    upcoming.forEach(function (d) { if (starts.indexOf(d.start) < 0) starts.push(d.start); });
    const pick = starts.slice(0, 3);
    return upcoming.filter(function (d) { return pick.indexOf(d.start) >= 0; })
      .map(function (d) { return { d: d, left: d.start - age }; });
  }
  function buildVaxIcs(stage, now) {
    const name = getName();
    const events = vaxIcsEvents(stage, now);
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ssukssuki//Vaccination Schedule//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsEsc(name + ' 예방접종 일정 · 애기어때')
    ];
    events.forEach(function (ev) {
      const d = ev.d;
      const g = vaxGroup(d.group);
      const start = icsDayAt(now, ev.left);
      const end = icsDayAt(now, ev.left + 1);
      lines.push(
        'BEGIN:VEVENT',
        'UID:ssukssuki-vax-' + d.id + '-' + start + '@ssukssuki',
        'DTSTAMP:' + icsStamp(now),
        'DTSTART;VALUE=DATE:' + start,
        'DTEND;VALUE=DATE:' + end,
        'SUMMARY:' + icsEsc('💉 ' + name + ' · ' + vaxTitle(d)),
        'DESCRIPTION:' + icsEsc('질병관리청 표준예방접종 일정 · ' + g.label + ' · ' + d.note + ' · 생후 ' + d.start + '~' + d.end + '일'),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', 'DESCRIPTION:' + icsEsc('내일은 ' + vaxTitle(d) + ' 접종 시기예요'), 'END:VALARM',
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }
  function downloadVaxIcs(stage, now) {
    const events = vaxIcsEvents(stage, now);
    if (!events.length) { toast('다가오는 예방접종 일정이 없어요'); return; }
    const ics = buildVaxIcs(stage, now);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'ssukssuki-vaccination.ics';
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 2000);
    toast('📅 예방접종 일정 ' + events.length + '개를 캘린더 파일(.ics)로 준비했어요');
  }

  function getUploadedPhotos() {
    const out = [];
    lsKeys().forEach(function (k) {
      if (k.indexOf(K.photoPrefix) !== 0) return;
      if (!keyInChildScope(k)) return;
      try {
        const o = JSON.parse(lsGet(k));
        if (o && o.id && o.data) out.push(o);
      } catch (e) { /* ignore */ }
    });
    return out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  /* ---------- 📷 성장컷 앨범 꾸미기 — 스티커 · 프레임 · D+/개월 배지 ---------- */
  const PHOTO_STICKERS = [
    { id: 'none', label: '없음' },
    { id: 'smile', label: '첫 미소' },
    { id: 'd50', label: 'D+50' },
    { id: 'baekil', label: '백일' },
    { id: 'heart', label: '💛' },
    { id: 'sparkle', label: '✨' }
  ];
  const PHOTO_FRAMES = [
    { id: 'cream', label: '크림', color: '#F6F4EF', ink: '#1A1918' },
    { id: 'sage', label: '세이지', color: '#5B6E58', ink: '#F6F4EF' },
    { id: 'blush', label: '블러시', color: '#E7B6AE', ink: '#3A1E19' },
    { id: 'sky', label: '스카이', color: '#9DBED6', ink: '#122633' },
    { id: 'mono', label: '모노', color: '#1A1918', ink: '#F6F4EF' }
  ];
  function photoStickerLabel(id) { const s = PHOTO_STICKERS.find(function (x) { return x.id === id; }); return s ? s.label : ''; }
  function photoFrame(id) { return PHOTO_FRAMES.find(function (x) { return x.id === id; }) || PHOTO_FRAMES[0]; }
  function photoDecoOf(p) {
    const d = p && p.deco && typeof p.deco === 'object' ? p.deco : {};
    return {
      frame: PHOTO_FRAMES.some(function (f) { return f.id === d.frame; }) ? d.frame : 'cream',
      sticker: PHOTO_STICKERS.some(function (s) { return s.id === d.sticker; }) ? d.sticker : 'none',
      badge: d.badge !== false
    };
  }
  function photoDayNumber(stage, dateStr, now) {
    const today = startOfToday(now || Date.now());
    let d = today;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0).getTime();
    const diff = Math.round((today - startOfToday(d)) / 86400000);
    return Math.max(0, ageDaysFor(stage) - diff);
  }
  function photoAgeTag(stage, dateStr, now) {
    const day = photoDayNumber(stage, dateStr, now);
    return 'D+' + day + ' · ' + ageMonthsText(day);
  }
  function updatePhotoRecord(pid, patch) {
    const raw = lsGet(ck(K.photoPrefix + pid));
    if (!raw) return null;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return null; }
    if (!rec) return null;
    Object.assign(rec, patch);
    lsSet(ck(K.photoPrefix + pid), JSON.stringify(rec));
    return rec;
  }
  function photoDecoDataUrl(photo, stage) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () {
        try {
          const maxSide = 1080;
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.round((img.naturalWidth || 1) * scale), h = Math.round((img.naturalHeight || 1) * scale);
          const border = Math.max(10, Math.round(w * 0.035));
          const c = document.createElement('canvas');
          c.width = w + border * 2; c.height = h + border * 2;
          const ctx = c.getContext('2d');
          const deco = photoDecoOf(photo);
          const fr = photoFrame(deco.frame);
          ctx.fillStyle = fr.color; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, border, border, w, h);
          if (deco.badge) {
            const text = photoAgeTag(stage, photo.date);
            const fs = Math.max(16, Math.round(c.width * 0.042));
            ctx.font = '800 ' + fs + 'px Pretendard, "Noto Sans KR", sans-serif';
            const tw = ctx.measureText(text).width;
            const padX = Math.round(fs * 0.7), bh = Math.round(fs * 1.9);
            const x = border + Math.round(c.width * 0.02), y = border + Math.round(c.width * 0.02);
            ctx.fillStyle = fr.id === 'mono' ? '#F6F4EF' : '#1A1918';
            snsRoundRect(ctx, x, y, tw + padX * 2, bh, bh / 2); ctx.fill();
            ctx.fillStyle = fr.id === 'mono' ? '#1A1918' : '#F6F4EF';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(text, x + padX, y + bh / 2 + 1);
          }
          if (deco.sticker !== 'none') {
            const st = photoStickerLabel(deco.sticker);
            const fs = Math.max(20, Math.round(c.width * 0.075));
            ctx.font = '900 ' + fs + 'px Pretendard, "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const sx = c.width / 2, sy = c.height - border - Math.round(c.height * 0.09);
            const tw2 = ctx.measureText(st).width;
            const ph = Math.round(fs * 1.5);
            ctx.fillStyle = 'rgba(26,25,24,0.72)';
            snsRoundRect(ctx, sx - tw2 / 2 - fs * 0.5, sy - ph / 2, tw2 + fs, ph, ph / 2); ctx.fill();
            ctx.fillStyle = '#F6F4EF';
            ctx.fillText(st, sx, sy + 1);
          }
          resolve(c.toDataURL('image/png'));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error('decode')); };
      img.src = photo.data;
    });
  }
  function saveDecoratedPhoto(pid) {
    const raw = pid ? lsGet(ck(K.photoPrefix + pid)) : null;
    if (!raw) return;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (e) { return; }
    if (!rec || !rec.data) return;
    photoDecoDataUrl(rec, getStage()).then(function (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'ssukssuki-photo-' + photoAgeTag(getStage(), rec.date).replace(/[^0-9A-Za-z가-힣]+/g, '_') + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('꾸민 성장컷을 PNG로 저장했어요');
    }).catch(function () { toast('사진을 저장하지 못했어요 · 다시 시도해 주세요'); });
  }
  function allPhotos() {
    const ups = getUploadedPhotos().map(function (p) {
      const at = p.at || Date.now();
      const dateOk = typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date);
      return {
        id: p.id, tag: TAGS[p.tag] ? p.tag : 'smile', time: fmtTime(at), caption: p.caption || '방금 올린 사진', src: p.data, uploaded: true,
        at: at, date: dateOk ? p.date : ymd(at), memo: typeof p.memo === 'string' ? p.memo : '', deco: photoDecoOf(p)
      };
    });
    if (resetFlag('photo')) return ups;
    return ups.concat(SAMPLE_PHOTOS);
  }

  /* =========================================================
     🏥 주변 소아과 · 치과 — 실제 병원 데이터(/api/clinics) 연동
     ========================================================= */
  function clinicCtx(key) { return CLINIC_CTX[key] || CLINIC_CTX.hospital; }
  function clinicActCtx(el) {
    const c = el && el.dataset ? el.dataset.ctx : '';
    return (c === 'vax' || c === 'chk') ? c : 'hospital';
  }
  function clinicKeyByInputId(id) {
    if (id === 'vaxClinicQuery') return 'vax';
    if (id === 'chkClinicQuery') return 'chk';
    return 'hospital';
  }
  function clinicKindOf(key) {
    const c = clinicCtx(key);
    return c.fixedKind || c.state.kind || 'pediatric';
  }
  function clinicNoun(key) {
    return clinicKindOf(key) === 'dental' ? '치과' : '소아과';
  }
  function clinicNameWord(key) {
    return key === 'hospital' ? '병원' : clinicNoun(key);
  }
  function clinicTelHref(tel) {
    return 'tel:' + String(tel || '').replace(/[^\d+]/g, '');
  }
  function clinicNaverHref(c) {
    const parts = [c.name, c.sido, c.sgg, c.dong].filter(Boolean);
    return 'https://map.naver.com/p/search/' + encodeURIComponent(parts.join(' '));
  }
  function fmtClinicDist(km) {
    if (km == null || !isFinite(km)) return '';
    if (km < 1) return Math.max(10, Math.round(km * 100)) + 'm';
    return (Math.round(km * 10) / 10).toFixed(1) + 'km';
  }
  function clinicCardHtml(c) {
    const dist = fmtClinicDist(c.distanceKm);
    let badge = '';
    if (c.night) badge = '<span class="clinic-badge is-night">🌙 달빛어린이병원</span>';
    else if (c.type === '치과병원') badge = '<span class="clinic-badge is-type">🏥 치과병원</span>';
    const metaBits = ['<span class="clinic-tel-txt">☎ ' + esc(c.tel) + '</span>'];
    if (dist) metaBits.push('<span class="clinic-dist">' + esc(dist) + '</span>');
    return '<li class="clinic-card' + (c.night ? ' is-night' : '') + '">' +
        '<div class="clinic-top"><b class="clinic-name">' + esc(c.name) + '</b>' + badge + '</div>' +
        '<div class="clinic-meta">' +
          '<div class="clinic-meta-row">' + metaBits.join('<span class="clinic-dot" aria-hidden="true">·</span>') + '</div>' +
          '<div class="clinic-addr">' + esc(c.addr) + '</div>' +
          (c.night && c.hours ? '<div class="clinic-hours">' + esc(c.hours) + '</div>' : '') +
        '</div>' +
        '<div class="clinic-actions">' +
          '<a class="btn btn-sm btn-primary clinic-btn-tel" href="' + esc(clinicTelHref(c.tel)) + '" aria-label="' + esc(c.name + ' 전화 걸기 ' + c.tel) + '">📞 바로 전화</a>' +
          '<a class="btn btn-sm btn-soft clinic-btn-naver" href="' + esc(clinicNaverHref(c)) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(c.name + ' 네이버 지도에서 보기') + '">🟢 네이버</a>' +
        '</div>' +
      '</li>';
  }
  function clinicStatusHtml(key) {
    const st = clinicCtx(key).state;
    const noun = clinicNoun(key);
    if (st.loading) return '<span class="clinic-loading">불러오는 중…</span>';
    if (st.message) return esc(st.message);
    if (st.mode === 'nearby') return '내 위치 기준 가까운 순 ' + st.items.length + '곳';
    if (st.mode === 'search') {
      return "'" + esc(st.q) + "' 검색 결과 " + st.items.length + '곳' +
        (st.total > st.items.length ? ' (전체 ' + st.total.toLocaleString() + '곳)' : '');
    }
    if (st.mode === 'night') {
      return '🌙 달빛어린이병원 · 야간·휴일 진료 ' + st.items.length + '곳' +
        (st.total > st.items.length ? ' (전국 ' + st.total + '곳)' : '');
    }
    if (key === 'hospital') return '내 위치를 누르거나 구·동 이름으로 검색해 보세요';
    return '내 위치를 누르거나 구·동 이름으로 검색해 보면 가까운 ' + noun + '를 찾아 드려요';
  }
  function clinicResultsHtml(key) {
    const st = clinicCtx(key).state;
    if (st.loading || st.message) return '';
    if (!st.items.length) {
      return '<li class="clinic-empty">검색 결과가 없어요 · 구·동 이름이나 ' + clinicNameWord(key) + ' 이름을 바꿔 검색해 보세요 (예: 강남, 판교, 해운대' + (key === 'hospital' ? ', 달빛' : '') + ')</li>';
    }
    return st.items.map(clinicCardHtml).join('');
  }
  function clinicPaint(key) {
    const cid = clinicCtx(key).id;
    const st = document.getElementById(cid + 'Status');
    if (st) st.innerHTML = clinicStatusHtml(key);
    const list = document.getElementById(cid + 'List');
    if (list) list.innerHTML = clinicResultsHtml(key);
  }
  function clinicRequest(key, params) {
    const st = clinicCtx(key).state;
    st.seq += 1;
    const seq = st.seq;
    st.loading = true;
    st.message = '';
    clinicPaint(key);
    const qs = new URLSearchParams();
    if (params.lat != null && params.lng != null) {
      qs.set('lat', String(Math.round(params.lat * 1e6) / 1e6));
      qs.set('lng', String(Math.round(params.lng * 1e6) / 1e6));
    }
    if (params.q) qs.set('q', params.q);
    qs.set('limit', String(params.limit || 20));
    if (clinicKindOf(key) === 'dental') qs.set('kind', 'dental');
    return fetch('/api/clinics?' + qs.toString(), { headers: { Accept: 'application/json' } })
      .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
      .then(function (r) {
        if (seq !== st.seq) return;
        if (!r.ok || !r.body || !r.body.ok) throw new Error((r.body && r.body.error) || '목록을 불러오지 못했어요');
        st.loading = false;
        st.items = Array.isArray(r.body.items) ? r.body.items : [];
        st.total = Number(r.body.total) || st.items.length;
        st.nightCount = Number(r.body.nightCount) || 0;
        st.loaded = true;
        clinicPaint(key);
      })
      .catch(function (err) {
        if (seq !== st.seq) return;
        st.loading = false;
        st.items = [];
        st.total = 0;
        st.message = ((err && err.message) ? err.message : '목록을 불러오지 못했어요') + ' · 잠시 후 다시 시도해 주세요.';
        clinicPaint(key);
      });
  }
  function loadClinicsNight() {
    clinicState.mode = 'night';
    clinicState.q = CLINIC_DEFAULT_Q;
    clinicState.draft = CLINIC_DEFAULT_Q;
    const p = { q: CLINIC_DEFAULT_Q, limit: 12 };
    if (clinicState.origin) { p.lat = clinicState.origin.lat; p.lng = clinicState.origin.lng; }
    return clinicRequest('hospital', p);
  }
  function loadClinicsSearch(key, raw) {
    const st = clinicCtx(key).state;
    const q = String(raw == null ? st.draft : raw).trim();
    if (!q) {
      st.message = '구·동 이름이나 ' + clinicNameWord(key) + ' 이름을 입력해 주세요 (예: 강남, 판교, 해운대)';
      clinicPaint(key);
      const inp = document.getElementById(clinicCtx(key).id + 'Query');
      if (inp) inp.focus();
      return Promise.resolve();
    }
    st.mode = 'search';
    st.q = q;
    st.draft = q;
    const p = { q: q, limit: 20 };
    if (st.origin) { p.lat = st.origin.lat; p.lng = st.origin.lng; }
    return clinicRequest(key, p);
  }
  function loadClinicsNearby(key) {
    const st = clinicCtx(key).state;
    const qid = clinicCtx(key).id + 'Query';
    st.mode = 'nearby';
    st.q = '';
    st.draft = '';
    const qi = document.getElementById(qid);
    if (qi) qi.value = '';
    if (!navigator.geolocation) {
      st.loading = false;
      st.message = '이 기기에서는 위치를 쓸 수 없어요 · 구·동 이름으로 검색하면 바로 찾을 수 있어요';
      clinicPaint(key);
      const inp = document.getElementById(qid);
      if (inp) inp.focus();
      return;
    }
    st.seq += 1;
    const seq = st.seq;
    st.loading = true;
    st.message = '';
    clinicPaint(key);
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        if (seq !== st.seq) return;
        st.origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        st.loading = false;
        clinicRequest(key, { lat: st.origin.lat, lng: st.origin.lng, limit: 20 });
      },
      function (err) {
        if (seq !== st.seq) return;
        st.loading = false;
        st.items = [];
        st.total = 0;
        if (err && err.code === 1) st.message = '위치 권한이 꺼져 있어요 · 아래 검색창에 구·동 이름을 넣으면 바로 찾을 수 있어요 (예: 강남, 분당)';
        else if (err && err.code === 2) st.message = '지금은 위치를 확인할 수 없어요 · 구·동 이름으로 검색해 주세요';
        else if (err && err.code === 3) st.message = '위치 확인이 오래 걸리고 있어요 · 다시 눌러 주거나 구·동 이름으로 검색해 주세요';
        else st.message = '위치를 가져오지 못했어요 · 구·동 이름으로 검색해 주세요';
        clinicPaint(key);
        const inp = document.getElementById(qid);
        if (inp) inp.focus();
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }
  function ensureClinicsLoaded() {
    if (clinicState.loading || clinicState.loaded) return;
    if (clinicState.mode === 'idle') loadClinicsNight();
  }
  function clinicCtxAttr(key) {
    const ac = clinicCtx(key).actCtx;
    return ac ? ' data-ctx="' + ac + '"' : '';
  }
  function chkClinicKindTabsHtml() {
    const kind = clinicKindOf('chk');
    return '<div class="chk-tabs clinic-kind-tabs" role="tablist" aria-label="검진 병원 종류 선택">' +
        '<button type="button" role="tab" class="chk-tab' + (kind !== 'dental' ? ' is-active' : '') + '" aria-selected="' + (kind !== 'dental') + '" data-act="chk-clinic-kind" data-kind="pediatric">🩺 영유아검진 소아과</button>' +
        '<button type="button" role="tab" class="chk-tab' + (kind === 'dental' ? ' is-active' : '') + '" aria-selected="' + (kind === 'dental') + '" data-act="chk-clinic-kind" data-kind="dental">🦷 치아검진 치과</button>' +
      '</div>';
  }
  function clinicHeadingHtml(key) {
    if (key === 'vax') return '💉 근처 예방접종 소아과 찾기 <span>실제 병원 정보</span>';
    if (key === 'chk') return '🏥 근처 검진 병원 찾기 <span>' + (clinicKindOf('chk') === 'dental' ? '🦷 치과 · 실제 병원 정보' : '🩺 소아과 · 실제 병원 정보') + '</span>';
    return '주변 소아과 <span>실제 병원 정보</span>';
  }
  function clinicSourceHtml(key) {
    if (key === 'vax') return '건강보험심사평가원 전국 병의원 현황(2026.6) 기준 실제 소아청소년과 정보예요. 예방접종 백신 보유(위탁의료기관 지정)·접종 가능 시간은 방문 전 전화로 꼭 확인하세요.';
    if (key === 'chk') return '건강보험심사평가원 전국 병의원 현황(2026.6 소아청소년과 · 2026.9 치과의원·치과병원) 기준 실제 병원 정보예요. 영유아 검진 지정기관 여부·예약 가능 시간은 방문 전 전화나 네이버로 확인하세요.';
    return '건강보험심사평가원 전국 병의원 현황(2026.6) · E-Gen 달빛어린이병원(2026.11) 기준 실제 병원 정보예요. 운영 시간·전화번호는 바뀔 수 있으니 방문 전 전화로 확인하세요.';
  }
  function clinicSectionHtml(key) {
    key = key || 'hospital';
    const ctx = clinicCtx(key);
    const st = ctx.state;
    const id = ctx.id;
    const noun = clinicNoun(key);
    const attr = clinicCtxAttr(key);
    const quickItems = (key === 'chk' && clinicKindOf('chk') === 'dental') ? ctx.quick.concat(['소아치과']) : ctx.quick;
    const quick = quickItems.map(function (q) {
      const pressed = (st.mode === 'night' && q === '달빛') || (st.mode === 'search' && st.q === q);
      return '<button type="button" class="clinic-quick' + (q === '달빛' ? ' is-night' : '') + '" data-act="clinic-quick"' + attr + ' data-q="' + esc(q) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + (q === '달빛' ? '🌙 달빛어린이병원' : esc(q)) + '</button>';
    }).join('');
    const aria = key === 'vax' ? '근처 예방접종 소아과 찾기' : (key === 'chk' ? '근처 검진 병원 찾기' : '주변 소아과 찾기');
    return '<section class="clinic-sec' + (key === 'hospital' ? '' : ' clinic-sec-tab') + '" id="' + id + 'Sec" aria-label="' + esc(aria) + '">' +
        '<h3 class="sect-title">' + clinicHeadingHtml(key) + '</h3>' +
        (key === 'chk' ? chkClinicKindTabsHtml() : '') +
        '<div class="clinic-tools">' +
          '<button type="button" class="btn btn-primary btn-block clinic-locate-btn" data-act="clinic-locate"' + attr + '>📍 내 위치로 주변 ' + noun + ' 찾기</button>' +
          '<div class="clinic-search">' +
            '<input type="search" id="' + id + 'Query" class="clinic-input" value="' + esc(st.draft) + '" placeholder="구·동 이름으로 찾기 (예: 강남, 판교, 해운대)" aria-label="' + esc('지역·동네·' + (noun === '치과' ? '치과명' : '병원명') + '으로 ' + noun + ' 찾기') + '" autocomplete="off" enterkeyhint="search">' +
            '<button type="button" class="btn btn-soft clinic-search-btn" data-act="clinic-search"' + attr + ' aria-label="' + esc(noun + ' 검색') + '"><svg class="ic" aria-hidden="true"><use href="#i-search"></use></svg><span>찾기</span></button>' +
          '</div>' +
          '<div class="clinic-quick-row" role="group" aria-label="빠른 검색">' + quick + '</div>' +
        '</div>' +
        '<p class="clinic-status" id="' + id + 'Status" role="status" aria-live="polite">' + clinicStatusHtml(key) + '</p>' +
        '<ul class="clinic-list" id="' + id + 'List">' + clinicResultsHtml(key) + '</ul>' +
        '<p class="fine clinic-source">' + esc(clinicSourceHtml(key)) + '</p>' +
      '</section>';
  }
  function chkClinicSetKind(kind) {
    const k = kind === 'dental' ? 'dental' : 'pediatric';
    if (chkClinicState.kind === k) return false;
    chkClinicState.kind = k;
    chkClinicState.seq += 1;
    chkClinicState.items = [];
    chkClinicState.total = 0;
    chkClinicState.loaded = false;
    chkClinicState.loading = false;
    chkClinicState.message = '';
    chkClinicState.mode = 'idle';
    chkClinicState.q = '';
    chkClinicState.draft = '';
    return true;
  }
  // 검진 병원 종류(소아과 ↔ 치과)를 바꾼 뒤 이전에 보던 결과를 이어서 다시 찾는다.
  // ('소아치과' 검색어를 소아과에 그대로 쓰는 것처럼 반대 종류에 맞지 않는 검색어는 비워 둔다)
  function chkClinicResume(prevMode, prevQ) {
    if (prevMode === 'nearby' && chkClinicState.origin) { loadClinicsNearby('chk'); return; }
    if (prevMode === 'search' && prevQ) {
      const kind = clinicKindOf('chk');
      const mismatched = (kind === 'pediatric' && prevQ.indexOf('치과') >= 0) || (kind === 'dental' && /소아과|소아청소년과/.test(prevQ));
      if (!mismatched) loadClinicsSearch('chk', prevQ);
    }
  }

  function cartCount() {
    return lsKeys().filter(function (k) { return k.indexOf(K.cartPrefix) === 0 && keyInChildScope(k) && lsGet(k) === '1'; }).length;
  }

  /* =========================================================
     🆕 🌙 새벽 수유 나이트 모드
     ========================================================= */
  function isNightMode() { return lsGet(K.night) === '1'; }
  function isNightHours(now) {
    const h = new Date(now || Date.now()).getHours();
    return h >= 21 || h < 6;
  }
  function updateThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    let color = '#F7F5F0';
    try {
      const v = window.getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
      if (v) color = v;
    } catch (e) { /* ignore */ }
    if (isNightMode()) color = '#0F0A06';
    meta.setAttribute('content', color);
  }
  function applyNight() {
    const on = isNightMode();
    const root = document.documentElement;
    if (on) root.setAttribute('data-night', 'on');
    else root.removeAttribute('data-night');
    const btn = $('#nightBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
      const use = btn.querySelector('use');
      if (use) use.setAttribute('href', on ? '#i-sun' : '#i-night');
      const nightTime = isNightHours();
      btn.classList.toggle('has-hint', !on && nightTime);
      btn.setAttribute('aria-label', on ? '새벽 모드 끄기 · 밝은 모드로 보기' : (nightTime ? '지금 새벽 시간이에요 · 새벽 모드 켜기' : '새벽 모드 켜기'));
      btn.setAttribute('title', on ? '새벽 모드 끄기 · 밝은 모드로 보기' : '새벽 수유 저조도 새벽 모드');
    }
    updateThemeColor();
  }
  function setNightMode(on, opts) {
    const prev = isNightMode();
    if (prev === !!on) return;
    lsSet(K.night, on ? '1' : '0');
    applyNight();
    renderBoard();
    if (openWidget) renderPanel();
    if (!opts || !opts.silent) {
      toast(on ? '🌙 새벽 수유 저조도 모드를 켰어요 · 눈부심을 줄였어요' : '새벽 모드를 껐어요');
    }
  }
  function nightHintHtml() {
    if (!isNightHours()) return '';
    if (isNightMode()) {
      return '<div class="night-note"><svg class="ic" aria-hidden="true"><use href="#i-night"></use></svg><span>새벽 수유 저조도 모드 사용 중 · 눈부심을 줄인 앰버 팔레트로 보고 있어요.</span></div>';
    }
    return '<button type="button" class="night-cta" data-act="night-on"><svg class="ic" aria-hidden="true"><use href="#i-night"></use></svg><span><b>지금 새벽 시간이에요</b> · 저조도 새벽 모드로 바꿔 수유해요</span><svg class="ic night-cta-arrow" aria-hidden="true"><use href="#i-chevron-right"></use></svg></button>';
  }

  /* =========================================================
     🆕 👨‍👩‍👧 공동양육자 공유
     ========================================================= */
  function cpRole(id) {
    const raw = lsGet(K.coparentPrefix + id);
    if (raw === 'co' || raw === 'view' || raw === 'off') return raw;
    const m = COPARENTS.find(function (x) { return x.id === id; });
    return m ? m.roleDefault : 'off';
  }
  function cloudFamily() {
    const c = window.SsukssukiCloud;
    return (c && c.getFamily) ? c.getFamily() : null;
  }
  function cpConnected() {
    const c = window.SsukssukiCloud;
    if (c && c.getShareMembers) {
      if (cloudFamily()) return c.getShareMembers();
      return [];
    }
    return COPARENTS.filter(function (m) { return cpRole(m.id) !== 'off'; });
  }
  function cpBadgeText() {
    const c = window.SsukssukiCloud;
    const fam = cloudFamily();
    if (c && fam) {
      const others = c.getOtherMembers ? c.getOtherMembers() : [];
      if (!others.length) return '초대 코드 ' + fam.invite_code;
      if (others.length === 1) return others[0].name + ' 연결됨';
      return others.map(function (m) { return m.name; }).join(' · ') + ' 연결됨';
    }
    const list = cpConnected();
    if (!list.length) return '공동양육자 초대';
    if (list.length === 1) return list[0].name + ' 연결됨';
    return list.map(function (m) { return m.name; }).join(' · ') + ' 연결됨';
  }
  function cpStageCode() {
    return getStage() === 'newborn' ? '42d' : (getStage() === 'solids' ? '6m' : '13m');
  }
  function cpInviteText() {
    const c = window.SsukssukiCloud;
    if (c && c.getInviteText && cloudFamily()) return c.getInviteText();
    const name = getName();
    return '[애기어때] ' + name + ' 가족 공간 초대\n' +
      name + '의 수유·수면·기저귀·예방접종·성장컷 기록을 가족과 함께 남길 수 있어요.\n' +
      '같이 기록하면 실시간으로 동기화돼요. 6자리 초대 코드로 참여해 주세요.\n' +
      '초대 코드: 가족 공간에서 확인';
  }
  function legalLinksHtml() {
    return '<div class="legal-links" aria-label="약관 및 고객지원">' +
      '<a href="/privacy">개인정보처리방침</a><span class="legal-dot" aria-hidden="true">·</span>' +
      '<a href="/terms">이용약관·의료 면책</a><span class="legal-dot" aria-hidden="true">·</span>' +
      '<a href="/support">고객지원·데이터 삭제</a></div>';
  }
  function renderCoparentModal() {
    const body = $('#coparentBody');
    if (!body) return;
    const cloud = window.SsukssukiCloud;
    if (cloud && cloud.renderFamilyModalHtml) {
      body.innerHTML = cloud.renderFamilyModalHtml() + legalLinksHtml();
      return;
    }
    const conn = cpConnected();
    const members = COPARENTS.map(function (m) {
      const role = cpRole(m.id);
      const on = role !== 'off';
      const roleBtns = ['co', 'view', 'off'].map(function (r) {
        return '<button type="button" class="cp-role' + (role === r ? ' is-on' : '') + '" data-act="cp-role" data-member="' + m.id + '" data-role="' + r + '" aria-pressed="' + (role === r) + '">' + CP_ROLES[r].label + '</button>';
      }).join('');
      const statusLine = on
        ? m.status + ' · ' + (role === 'co' ? '오늘 기록 12개 함께 작성' : '오늘 기록 12개 열람 중')
        : '초대 전 · 연결 해제됨';
      return '<div class="cp-member' + (on ? '' : ' is-off') + '">' +
          '<div class="cp-m-head">' +
            '<span class="cp-av cp-av-' + m.id + '" aria-hidden="true">' + esc(m.short) + '</span>' +
            '<span class="cp-m-txt"><b>' + esc(m.name) + '</b><span>' + esc(statusLine) + '</span></span>' +
            '<span class="cp-status' + (on ? ' is-on' : '') + '">' + (on ? '연결됨' : '해제됨') + '</span>' +
          '</div>' +
          '<div class="cp-role-row" role="group" aria-label="' + esc(m.name) + ' 역할">' + roleBtns + '</div>' +
          '<p class="cp-role-desc">' + esc(CP_ROLES[role].desc) + '</p>' +
        '</div>';
    }).join('');
    body.innerHTML =
      '<div class="cp-sync"><span class="cp-sync-dot" aria-hidden="true"></span><span><b>' + conn.length + '명</b> 연결됨 · 방금 동기화됨</span></div>' +
      '<div class="cp-members">' + members + '</div>' +
      '<div class="cp-kakao">' +
        '<div class="cp-kakao-head"><span class="cp-kakao-badge">TALK</span>카카오톡 초대 미리보기</div>' +
        '<div class="cp-bubble">' +
          '<b>[애기어때] ' + esc(getName()) + ' 가족 공간 초대</b>' +
          '<p class="cp-bubble-text">' + esc(getName()) + '의 수유·수면·기저귀·예방접종·성장컷 기록을 가족과 함께 남길 수 있어요.\n같이 기록하면 실시간으로 동기화돼요. 6자리 초대 코드로 참여해 주세요.' + '\n초대 코드: 가족 공간에서 확인' + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" data-act="cp-copy"><svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>초대 문구 복사</button>' +
        (cpFlash ? '<p class="cp-flash" role="status">' + esc(cpFlash) + '</p>' : '') +
        '<p class="cf-hint">카카오톡으로 직접 보내려면 복사한 초대 문구를 대화방에 붙여넣어 주세요. 복사 버튼이 안 되면 위 미리보기 문구를 길게 눌러 복사해 주세요.</p>' +
      '</div>' + legalLinksHtml();
  }
  function openCoparentModal() {
    cpFlash = '';
    renderCoparentModal();
    const modal = $('#coparentModal');
    if (modal) modal.hidden = false;
    const closeBtn = $('#coparentClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeCoparentModal() {
    const modal = $('#coparentModal');
    if (modal) modal.hidden = true;
    window.clearTimeout(cpFlashTimer);
    cpFlash = '';
  }

  /* =========================================================
     🆕 ⏰ 골든타임 예측
     ========================================================= */
  function fmtLive(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    if (h) return h + ':' + pad2(m) + ':' + pad2(ss);
    return pad2(m) + ':' + pad2(ss);
  }
  function goldenState(label, target, win, now) {
    const start = target - win, end = target + win;
    if (now < start) {
      return { state: 'upcoming', label: label, target: target, start: start, end: end, ms: start - now };
    }
    if (now <= end) {
      return { state: 'now', label: label, target: target, start: start, end: end, ms: 0 };
    }
    return { state: 'overdue', label: label, target: target, start: start, end: end, ms: now - end };
  }
  function goldenInfo(stage, day, now) {
    const cfg = GOLDEN_CFG[stage] || GOLDEN_CFG.newborn;
    const h = new Date(now).getHours();
    const sleepLabel = (h >= 19 || h < 6) ? '밤잠' : '낮잠';
    let feed = null;
    if (day.lastMilk != null) {
      feed = goldenState('수유', day.lastMilk + cfg.feedMin * 60000, cfg.feedWin * 60000, now);
    }
    let nap = null;
    if (day.sleeping) {
      nap = { state: 'sleeping', label: sleepLabel, since: day.sleepStart };
    } else {
      const sleeps = day.logs.filter(function (l) { return l.type === 'sleep' && l.end; });
      if (sleeps.length) {
        const lastEnd = Math.max.apply(null, sleeps.map(function (l) { return l.end; }));
        if (lastEnd <= now) {
          nap = goldenState(sleepLabel, lastEnd + cfg.wakeMin * 60000, cfg.wakeWin * 60000, now);
        }
      }
    }
    return { feed: feed, nap: nap, cfg: cfg, sleepLabel: sleepLabel };
  }
  function goldenFullText(pred, now) {
    if (!pred) return '';
    if (pred.state === 'sleeping') return pred.label + ' 수면 중 · ' + fmtLive(now - pred.since) + '째';
    if (pred.state === 'upcoming') return pred.label + ' 골든타임 ' + fmtTime(pred.start) + '–' + fmtTime(pred.end) + ' · ' + fmtLive(pred.ms) + ' 후';
    if (pred.state === 'now') return pred.label + ' 골든타임 지금 · ' + fmtTime(pred.start) + '–' + fmtTime(pred.end);
    return pred.label + ' 골든타임 지금 · ' + fmtLive(pred.ms) + ' 지남 (' + fmtTime(pred.start) + '–' + fmtTime(pred.end) + ')';
  }
  function goldenShortText(pred, now) {
    if (!pred) return '';
    if (pred.state === 'sleeping') return pred.label + ' 수면 중 · ' + fmtLive(now - pred.since);
    if (pred.state === 'upcoming') return pred.label + ' 골든타임까지 ' + fmtLive(pred.ms);
    if (pred.state === 'now') return pred.label + ' 골든타임 지금!';
    return pred.label + ' 골든타임 지금 · ' + fmtLive(pred.ms) + ' 지남';
  }
  function goldenCardHtml(stage, day, now) {
    const info = goldenInfo(stage, day, now);
    function row(kind, pred, emptyTxt, hint) {
      const live = pred ? goldenFullText(pred, now) : emptyTxt;
      const urgent = !!pred && (pred.state === 'now' || pred.state === 'overdue');
      return '<div class="golden-row' + (urgent ? ' is-urgent' : '') + '">' +
          '<span class="g-k ' + (kind === 'feed' ? 'g-k-feed' : 'g-k-nap') + '" aria-hidden="true">' + (kind === 'feed' ? '수유' : '수면') + '</span>' +
          '<span class="g-main"><b data-golden-live="' + kind + '">' + esc(live) + '</b><small>' + esc(hint) + '</small></span>' +
        '</div>';
    }
    return '<div class="golden-card" role="group" aria-label="다음 골든타임 예측">' +
        '<div class="golden-head"><span class="golden-title"><svg class="ic" aria-hidden="true"><use href="#i-clock"></use></svg>다음 골든타임 예측</span><span class="golden-live"><span class="pulse-dot" aria-hidden="true"></span>실시간</span></div>' +
        '<div class="golden-rows">' +
          row('feed', info.feed, '오늘 첫 수유를 기록하면 골든타임을 예측해요', info.cfg.feedHint) +
          row('nap', info.nap, '수면 기록을 남기면 골든타임을 예측해요', info.cfg.sleepHint) +
        '</div>' +
      '</div>';
  }
  function updateGoldenLive(now, stage, day) {
    stage = stage || getStage();
    day = day || computeDay(stage, now);
    const info = goldenInfo(stage, day, now);
    $$('[data-golden-live]').forEach(function (el) {
      const kind = el.getAttribute('data-golden-live');
      const pred = kind === 'feed' ? info.feed : info.nap;
      const short = el.getAttribute('data-golden-short') === '1';
      let txt;
      if (!pred) txt = short
        ? (kind === 'feed' ? '첫 수유를 기록해 주세요' : '수면을 기록해 주세요')
        : (kind === 'feed' ? '첫 수유를 기록하면 골든타임을 예측해요' : '수면 기록을 남기면 골든타임을 예측해요');
      else txt = short ? goldenShortText(pred, now) : goldenFullText(pred, now);
      if (el.textContent !== txt) el.textContent = txt;
      const urgent = !!pred && (pred.state === 'now' || pred.state === 'overdue');
      const row = el.closest('[data-golden-row], .golden-row, .golden-line');
      if (row) row.classList.toggle('is-urgent', urgent);
    });
  }
  function heroSubHtml(stage, day, now) {
    const info = goldenInfo(stage, day, now);
    const feed = info.feed, nap = info.nap;
    const feedUrgent = !!feed && (feed.state === 'now' || feed.state === 'overdue');
    const napUrgent = !!nap && (nap.state === 'now' || nap.state === 'overdue');
    return '<span class="w-sub">' +
        '<span class="golden-line' + (feedUrgent ? ' is-urgent' : '') + '" data-golden-row="feed"><svg class="ic" aria-hidden="true"><use href="#i-clock"></use></svg><span data-golden-live="feed" data-golden-short="1">' + esc(feed ? goldenShortText(feed, now) : '첫 수유를 기록해 주세요') + '</span></span>' +
        '<span class="golden-line is-secondary' + (napUrgent ? ' is-urgent' : '') + '" data-golden-row="nap"><svg class="ic" aria-hidden="true"><use href="#i-clock"></use></svg><span data-golden-live="nap" data-golden-short="1">' + esc(nap ? goldenShortText(nap, now) : '수면을 기록해 주세요') + '</span></span>' +
      '</span>';
  }
  /* =========================================================
     🆕 🎙️ 말로 기록 — Web Speech + 문장 파서 fallback
     ========================================================= */
  function voiceParse(raw) {
    const src = String(raw || '').trim();
    if (!src) return { ok: false, actions: [], labels: [], text: '' };
    let t = ' ' + src.replace(/\s+/g, ' ') + ' ';
    const actions = [], labels = [];

    // 체온 (예: 체온 37.4 / 37.4도)
    let m = t.match(/(?:체온|열|온도)\s*(?:은|는|이|가|좀)?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)\s*(?:도|°c|°|씨)?/i) ||
            t.match(/(3[4-9]\.\d|4[0-2]\.\d)\s*(?:도|°c|°|씨)/i);
    if (m) {
      const v = Math.round(Number(m[1] || m[2]) * 10) / 10;
      if (v >= 35 && v <= 42) {
        actions.push({ type: 'temp', value: v });
        labels.push('체온 ' + v.toFixed(1) + '°C');
        t = t.replace(m[0], ' ');
      }
    }
    // 해열제
    if (/해열제/.test(t)) {
      actions.push({ type: 'med' });
      labels.push('해열제 투약');
      t = t.replace(/해열제\s*(?:를|은|는|이|가)?\s*(?:먹였어요|먹였어|먹임|투약했어요|투약|줬어요|줬어|시작)?/, ' ');
    }
    // 수면 종료 / 시작
    if (/(?:수면|잠)\s*(?:종료|끝|끝났|깼|깨어)|깼어요?|일어났어?/.test(t)) {
      actions.push({ type: 'sleep-end' });
      labels.push('수면 종료');
      t = t.replace(/(?:수면|잠)\s*(?:종료|끝|끝났|깼|깨어)|깼어요?|일어났어?/g, ' ');
    } else if (/(?:수면|잠)\s*(?:시작|재우|잤)|잠들었어?|재웠어?/.test(t)) {
      actions.push({ type: 'sleep-start' });
      labels.push('수면 시작');
      t = t.replace(/(?:수면|잠)\s*(?:시작|재우|잤)|잠들었어?|재웠어?/g, ' ');
    }
    // 분유 (예: 분유 140ml / 분유)
    m = t.match(/분유\s*(?:는|를|가|은)?\s*(\d{1,3})?\s*(?:ml|미리|밀리|밀리리터|미리리터)?/i);
    if (m) {
      const amt = clamp(m[1] ? Number(m[1]) : 120, 20, 400);
      actions.push({ type: 'formula', amount: amt });
      labels.push('분유 ' + amt + 'ml');
      t = t.replace(m[0], ' ');
    }
    // 모유 (예: 모유 15분)
    m = t.match(/모유\s*(?:는|를|가|은)?\s*(\d{1,3})?\s*(?:분|분간)?/);
    if (m) {
      const mins = clamp(m[1] ? Number(m[1]) : 15, 1, 120);
      actions.push({ type: 'breast', mins: mins });
      labels.push('모유 ' + mins + '분');
      t = t.replace(m[0], ' ');
    }
    // 대변 / 소변
    if (/(?:대변|똥|응가)/.test(t)) {
      let note = '';
      if (/묽/.test(t)) note = '묽음';
      else if (/단단|딱딱|굳/.test(t)) note = '단단';
      else if (/보통|정상/.test(t)) note = '보통';
      actions.push({ type: 'diaper_poop', note: note });
      labels.push('대변 기저귀' + (note ? ' · ' + note : ''));
      t = t.replace(/(?:기저귀\s*)?(?:대변|똥|응가)\s*(?:묽음|묽|보통|정상|단단|딱딱|굳)?\s*(?:기저귀|했어요|했어)?/g, ' ');
    }
    if (/(?:쉬|오줌|소변)/.test(t)) {
      actions.push({ type: 'diaper_pee' });
      labels.push('소변 기저귀');
      t = t.replace(/(?:기저귀\s*)?(?:쉬|오줌|소변)\s*(?:했어요|했어|기저귀)?/g, ' ');
    }
    // 숫자 + ml만 말한 경우
    if (!actions.length) {
      const bare = t.match(/(\d{2,3})\s*(?:ml|미리|밀리)/i);
      if (bare) {
        const amt = clamp(Number(bare[1]), 20, 400);
        actions.push({ type: 'formula', amount: amt });
        labels.push('분유 ' + amt + 'ml');
      }
    }
    return { ok: actions.length > 0, actions: actions, labels: labels, text: labels.join(' · ') };
  }
  function voicePreviewText(raw) {
    const s = String(raw || '').trim();
    if (!s) return '‘분유 140ml’처럼 말하거나 적어 주세요';
    const p = voiceParse(s);
    if (!p.ok) return '문장을 알아듣지 못했어요 · 예: “분유 140ml”, “기저귀 쉬”, “체온 37.4”';
    return '이렇게 기록돼요: ' + p.text;
  }
  function updateVoicePreview(text) {
    const el = $('#voicePreview');
    if (!el) return;
    const s = String(text || '').trim();
    const p = voiceParse(s);
    el.classList.toggle('is-err', !!s && !p.ok);
    el.classList.toggle('is-ok', !!p.ok);
    el.textContent = voicePreviewText(s);
  }
  function voiceContext() {
    const c = (voiceModal && voiceModal.context) || openWidget || 'feed';
    return VOICE_SAMPLES[c] ? c : 'feed';
  }
  function updateVoiceMicUi() {
    const btn = $('#voiceModal .voice-mic');
    const st = $('#voiceMicState');
    const listening = !!(voiceModal && voiceModal.listening);
    if (btn) {
      btn.classList.toggle('is-listening', listening);
      btn.setAttribute('aria-pressed', String(listening));
      btn.setAttribute('aria-label', listening ? '듣기 멈추기' : '말로 기록하기');
    }
    if (st) st.textContent = listening ? '듣고 있어요 · 말해 보세요' : '눌러서 말하기';
  }
  function renderVoiceModal() {
    const body = $('#voiceBody');
    if (!body) return;
    const ctx = voiceContext();
    const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    const listening = !!(voiceModal && voiceModal.listening);
    const err = voiceModal && voiceModal.error;
    const status = listening ? '듣고 있어요 · 말해 보세요'
      : (err ? '마이크를 쓸 수 없어요 · 아래에 적거나 예시를 눌러 주세요'
        : (supported ? '눌러서 말하기' : '이 화면은 마이크 대신 문장·예시로 기록해요'));
    const samples = VOICE_SAMPLES[ctx].map(function (s) {
      return '<button type="button" class="voice-chip" data-act="voice-sample" data-text="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('');
    body.innerHTML =
      '<p class="voice-ctx"><span class="voice-ctx-dot" aria-hidden="true"></span>' + esc(getName()) + ' · ' + esc(VOICE_CTX_LABEL[ctx]) + ' · 한마디면 기록 끝!</p>' +
      '<div class="voice-mic-wrap">' +
        '<button type="button" class="voice-mic' + (listening ? ' is-listening' : '') + '" data-act="voice-mic" aria-pressed="' + listening + '" aria-label="' + (listening ? '듣기 멈추기' : '말로 기록하기') + '">' +
          '<svg class="ic" aria-hidden="true"><use href="#i-mic"></use></svg>' +
        '</button>' +
        '<span class="voice-mic-state" id="voiceMicState">' + esc(status) + '</span>' +
      '</div>' +
      '<div class="voice-input-row">' +
        '<label class="sr-only" for="voiceText">말로 기록할 문장</label>' +
        '<input class="cf-input" id="voiceText" type="text" maxlength="80" autocomplete="off" placeholder="예: 분유 140ml, 기저귀 쉬, 체온 37.4" value="' + esc(voiceModal && voiceModal.text ? voiceModal.text : '') + '">' +
        '<button type="button" class="btn btn-primary" data-act="voice-submit">기록</button>' +
      '</div>' +
      '<p class="voice-preview" id="voicePreview" aria-live="polite"></p>' +
      '<div class="voice-samples-wrap"><span class="voice-samples-label">예시 문장 · 누르면 바로 기록</span>' +
        '<div class="voice-samples" role="group" aria-label="예시 문장">' + samples + '</div></div>' +
      '<p class="cf-hint">' + (supported
        ? 'Web Speech API가 준비돼 있어요. 앱 화면에서 마이크 권한이 막혀 있으면 아래에 문장을 적거나 예시를 눌러도 똑같이 기록돼요.'
        : '이 브라우저에서는 음성 인식을 쓸 수 없어요. 대신 문장을 적거나 예시를 누르면 바로 기록돼요.') + '</p>';
    updateVoicePreview(voiceModal && voiceModal.text ? voiceModal.text : '');
  }
  function openVoiceModal(ctx) {
    voiceModal = { context: VOICE_SAMPLES[ctx] ? ctx : 'feed', listening: false, text: '', error: '', rec: null };
    renderVoiceModal();
    const modal = $('#voiceModal');
    if (modal) modal.hidden = false;
    const inp = $('#voiceText');
    if (inp) window.setTimeout(function () { try { inp.focus(); } catch (e) { /* ignore */ } }, 40);
  }
  function closeVoiceModal() {
    if (voiceModal && voiceModal.rec) { try { voiceModal.rec.stop(); } catch (e) { /* ignore */ } }
    voiceModal = null;
    const modal = $('#voiceModal');
    if (modal) modal.hidden = true;
  }
  function toggleVoiceListening() {
    if (!voiceModal) return;
    if (voiceModal.listening && voiceModal.rec) { try { voiceModal.rec.stop(); } catch (e) { /* ignore */ } return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      voiceModal.error = 'unsupported';
      renderVoiceModal();
      const inp = $('#voiceText');
      if (inp) inp.focus();
      toast('이 화면에서는 마이크를 쓸 수 없어요 · 아래에 적거나 예시를 눌러 주세요');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'ko-KR'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      let finalText = '';
      rec.onstart = function () { if (!voiceModal) return; voiceModal.listening = true; voiceModal.error = ''; updateVoiceMicUi(); };
      rec.onresult = function (ev) {
        if (!voiceModal) return;
        let interim = '', fin = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript;
        }
        if (fin) finalText += fin;
        const txt = (finalText + interim).trim();
        voiceModal.text = txt;
        const inp = $('#voiceText');
        if (inp) inp.value = txt;
        updateVoicePreview(txt);
      };
      rec.onerror = function (ev) {
        if (!voiceModal) return;
        voiceModal.listening = false;
        voiceModal.rec = null;
        voiceModal.error = (ev && ev.error) ? ev.error : 'speech-error';
        renderVoiceModal();
        toast('마이크를 쓰지 못했어요 · 아래에 문장을 적어 주세요');
      };
      rec.onend = function () {
        if (!voiceModal) return;
        voiceModal.listening = false;
        voiceModal.rec = null;
        updateVoiceMicUi();
      };
      voiceModal.rec = rec;
      voiceModal.listening = true;
      voiceModal.error = '';
      rec.start();
      updateVoiceMicUi();
    } catch (e) {
      if (voiceModal) { voiceModal.listening = false; voiceModal.error = 'speech-error'; renderVoiceModal(); }
    }
  }
  function applyVoiceActions(parsed) {
    const now = Date.now();
    let applied = 0;
    const notes = [];
    parsed.actions.forEach(function (a) {
      if (a.type === 'formula') { addLog('formula', { amount: a.amount, voice: true }); applied++; }
      else if (a.type === 'breast') { addLog('breast', { mins: a.mins, voice: true }); applied++; }
      else if (a.type === 'diaper_pee') { addLog('diaper_pee', { voice: true }); applied++; }
      else if (a.type === 'diaper_poop') { addLog('diaper_poop', Object.assign({ voice: true }, a.note ? { note: a.note } : {})); applied++; }
      else if (a.type === 'temp') {
        lsSet(ck(K.tempLast), JSON.stringify({ value: a.value, at: now, voice: true }));
        sliderTemp = a.value;
        applied++;
      } else if (a.type === 'med') {
        recordMedDose(getMedSelectedClass(), now);
        applied++;
      } else if (a.type === 'sleep-start') {
        const st = Number(lsGet(ck(K.sleepStart))) || 0;
        if (st > 0 && st <= now) notes.push('이미 수면 중이에요');
        else { lsSet(ck(K.sleepStart), now); applied++; }
      } else if (a.type === 'sleep-end') {
        const st = Number(lsGet(ck(K.sleepStart))) || 0;
        if (st > 0 && st <= now) {
          const rec = { id: newId('l'), type: 'sleep', at: st, end: now, voice: true };
          lsSet(K.logPrefix + rec.id + childSuffix(), JSON.stringify(rec));
          lsRemove(ck(K.sleepStart));
          applied++;
        } else {
          notes.push('수면 중이 아니라 종료를 기록하지 못했어요');
        }
      }
    });
    return { applied: applied, notes: notes };
  }
  function submitVoiceText(raw) {
    const input = $('#voiceText');
    const text = String(raw == null ? ((input && input.value) || '') : raw).trim();
    if (!text) { toast('기록할 문장을 말하거나 적어 주세요'); return; }
    const parsed = voiceParse(text);
    if (!parsed.ok) {
      const pv = $('#voicePreview');
      if (pv) { pv.classList.add('is-err'); pv.textContent = '문장을 알아듣지 못했어요 · 예: “분유 140ml”, “기저귀 쉬”, “체온 37.4”'; }
      if (input) input.focus();
      toast('문장을 알아듣지 못했어요 · 예시를 눌러 보세요');
      return;
    }
    const res = applyVoiceActions(parsed);
    closeVoiceModal();
    renderHeader();
    renderBoard();
    if (openWidget) renderPanel();
    updateStatus();
    toast(parsed.text + ' 기록했어요' + (res.notes && res.notes.length ? ' · ' + res.notes.join(' · ') : ''));
  }

  /* =========================================================
     Header & homeboard rendering
     ========================================================= */
  function renderHeader() {
    const list = getChildren();
    const cur = activeChild();
    const stage = cur.stage;
    const name = cur.name;
    const bar = $('#childBar');
    if (bar) {
      bar.innerHTML = list.map(function (c) {
        const on = c.id === cur.id;
        const col = esc(c.color || '#5B6E58');
        const av = c.photo
          ? '<span class="cp-av has-photo" aria-hidden="true"><img src="' + esc(c.photo) + '" alt=""></span>'
          : '<span class="cp-av" aria-hidden="true">' + esc(c.emoji || '🌙') + '</span>';
        return '<span class="child-slot' + (on ? ' is-active' : '') + '" style="--cp-color:' + col + '">' +
            '<button type="button" class="child-pill' + (on ? ' is-active' : '') + '" data-child="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' + esc(c.name + (on ? ' · 탭하면 아이 설정' : ' 홈보드로 전환')) + '">' +
              av + '<span class="cp-name">' + esc(c.name) + '</span>' +
            '</button>' +
            '<button type="button" class="child-edit" data-child-edit="' + esc(c.id) + '" aria-label="' + esc(c.name + ' 아이 설정 편집') + '" title="아이 설정 편집"><svg class="ic" aria-hidden="true"><use href="#i-pencil"></use></svg></button>' +
          '</span>';
      }).join('') +
      '<button type="button" class="child-add" id="childAddBtn" aria-label="아이 추가"><svg class="ic" aria-hidden="true"><use href="#i-plus"></use></svg>아이 추가</button>';
    }
    $('#ageLine').textContent = ageLineText(stage);
    $$('#stageSwitch button[data-stage]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.stage === stage));
    });
    document.title = name + ' 홈보드 · 애기어때';
    renderFooterCoparent();
    updateStatus();
  }

  /* 홈 푸터의 공동양육자 초대 버튼 — 가족 코드·연결 멤버 상태를 그대로 반영 */
  function renderFooterCoparent() {
    const btn = $('#footCoparent');
    if (!btn) return;
    const txt = cpBadgeText();
    const label = btn.querySelector('.foot-coparent-txt');
    if (label && label.textContent !== txt) label.textContent = txt;
    btn.setAttribute('aria-label', '공동양육자 초대 열기 · ' + txt);
    const connected = !!cloudFamily() || cpConnected().length > 0;
    btn.classList.toggle('is-connected', connected);
    const dot = btn.querySelector('.cp-dot');
    if (dot) dot.hidden = !connected;
  }

  /* ⚙️ 홈 폴더 설정 모달 */
  let tileModalBuilt = false;
  function ensureTileModal() {
    if (tileModalBuilt) return $('#tileModal');
    const m = document.createElement('div');
    m.className = 'modal';
    m.id = 'tileModal';
    m.hidden = true;
    m.innerHTML = '<div class="modal-card tile-modal-card" role="dialog" aria-modal="true" aria-labelledby="tileModalTitle">' +
        '<div class="modal-head"><h2 class="modal-title" id="tileModalTitle">⚙️ 홈 폴더 설정</h2>' +
        '<button type="button" class="modal-x" id="tileModalClose" aria-label="닫기"><svg class="ic" aria-hidden="true"><use href="#i-x"></use></svg></button></div>' +
        '<div class="modal-body" id="tileModalBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m) { closeTileModal(); return; }
      if (e.target.closest('#tileModalClose') || e.target.closest('#tileModalDone')) { closeTileModal(); return; }
      const tg = e.target.closest('[data-tile-toggle]');
      if (tg) { toggleTile(tg.getAttribute('data-tile-toggle')); return; }
      const mv = e.target.closest('[data-tile-move]');
      if (mv) { if (!mv.disabled) moveTile(mv.getAttribute('data-tile-key'), mv.getAttribute('data-tile-move')); return; }
      const allCancel = e.target.closest('[data-tile-reset-cancel]');
      if (allCancel) { clearTileResetArm(); renderTileModal(); return; }
      const allBtn = e.target.closest('[data-tile-reset-all]');
      if (allBtn) {
        if (!tileResetArmed) {
          tileResetArmed = true;
          window.clearTimeout(tileResetTimer);
          tileResetTimer = window.setTimeout(function () {
            if (tileResetArmed) { tileResetArmed = false; const tm = $('#tileModal'); if (tm && !tm.hidden) renderTileModal(); }
          }, 4200);
          renderTileModal();
          const b = $('#tileModal [data-tile-reset-all]');
          if (b) b.focus({ preventScroll: true });
        } else {
          wipeAllRecords();
          clearTileResetArm();
          closeTileModal();
          activeQ = null; photoFilter = 'all'; photoAgeFilter = 'all'; teaserOpen = false;
          resetCheckState(); commOpenPost = null; commCmtDraft = '';
          renderHeader(); renderBoard(); updateStatus();
          if (openWidget) renderPanel({ resetScroll: true });
          toast('모든 아이 · 8개 탭 기록을 0으로 비웠어요 · 이제 내 아이로 새로 시작해요');
        }
        return;
      }
      if (e.target.closest('[data-tile-reset]') || e.target.closest('[data-tile-all]')) {
        resetTiles();
      }
    });
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeTileModal(); });
    tileModalBuilt = true;
    return m;
  }
  function tileLabel(key) { return WIDGETS[key] ? WIDGETS[key].name : key; }
  function renderTileModal() {
    const body = $('#tileModalBody');
    if (!body) return;
    const hidden = hiddenTiles();
    const heroKey = ORDER.newborn[0];
    const movable = storedTileOrder();
    const order = [heroKey].concat(movable);
    const rows = order.map(function (k) {
      const on = hidden.indexOf(k) < 0;
      const isHero = k === heroKey;
      const mi = movable.indexOf(k);
      const canUp = !isHero && mi > 0;
      const canDown = !isHero && mi >= 0 && mi < movable.length - 1;
      return '<div class="tile-row' + (isHero ? ' is-pinned' : '') + '" data-tile-row="' + k + '">' +
        '<div class="tile-toggle' + (on ? ' is-on' : '') + '">' +
          '<button type="button" class="tile-toggle-btn" data-tile-toggle="' + k + '" aria-pressed="' + on + '" aria-label="' + esc(tileLabel(k) + (on ? ' 폴더 숨기기' : ' 폴더 켜기')) + '">' +
            '<span class="tile-toggle-name">' + esc(tileLabel(k)) + (isHero ? '<span class="tile-pin">히어로</span>' : '') + '</span>' +
            '<span class="tile-toggle-state">' + (on ? '보임' : '숨김') + '</span>' +
            '<span class="tile-switch" aria-hidden="true"></span>' +
          '</button>' +
          '<button type="button" class="tile-move" data-tile-move="up" data-tile-key="' + k + '" aria-label="' + esc(tileLabel(k) + ' 위로 이동') + '"' + (canUp ? '' : ' disabled') + '>▲</button>' +
          '<button type="button" class="tile-move" data-tile-move="down" data-tile-key="' + k + '" aria-label="' + esc(tileLabel(k) + ' 아래로 이동') + '"' + (canDown ? '' : ' disabled') + '>▼</button>' +
        '</div>' +
      '</div>';
    }).join('');
    const resetZone = '<div class="modal-reset-zone" role="group" aria-label="모든 탭 기록 초기화">' +
        '<b class="modal-reset-title">🌱 내 아이로 새로 시작하기</b>' +
        '<p class="modal-reset-desc">모든 아이의 8개 탭 기록(수유·수면 · 기저귀 · 병원·체온 · 필수예방접종 · 이유식 · 성장컷 · 영유아·치아검진 · 사운드&동화)을 한 번에 0으로 비워요. 아이 이름 · 생년월일 · D-day · 폴더 설정은 그대로 남아요.</p>' +
        '<button type="button" class="modal-reset-all' + (tileResetArmed ? ' is-armed' : '') + '" data-tile-reset-all>' +
          (tileResetArmed ? '한 번 더 누르면 모든 아이 · 8개 탭 기록을 전부 비워요' : '모든 탭 기록 0으로 비우기 (내 아이로 재설정)') + '</button>' +
        (tileResetArmed ? '<button type="button" class="modal-reset-cancel" data-tile-reset-cancel>취소</button>' : '') +
      '</div>';
    body.innerHTML = '<p class="cf-hint">홈 화면에 보여 줄 폴더를 고르고 <b>▲ ▼</b>로 순서를 바꿔요 · 홈 보드에서 타일을 <b>길게 눌러</b>도 바로 순서를 바꿀 수 있어요 · 수유·수면은 히어로 카드로 맨 위 고정 · 끈 폴더는 홈에서 빠지고 남은 폴더가 빈칸 없이 채워져요.</p>' +
      '<div class="tile-toggle-list">' + rows + '</div>' +
      resetZone +
      '<div class="cf-actions"><button type="button" class="btn btn-soft" data-tile-reset>기본 순서 · 전체 켜기</button>' +
      '<button type="button" class="btn btn-primary" id="tileModalDone">완료</button></div>' +
      legalLinksHtml();
  }
  function moveTile(key, dir) {
    const movable = storedTileOrder();
    const i = movable.indexOf(key);
    if (i < 0) return;
    const j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= movable.length) return;
    const tmp = movable[i]; movable[i] = movable[j]; movable[j] = tmp;
    saveTileOrder(movable);
    renderTileModal();
    renderBoard();
    toast(tileLabel(key) + (dir === 'up' ? ' 폴더를 위로 옮겼어요' : ' 폴더를 아래로 옮겼어요'));
    // 같은 화살표 버튼에 포커스를 유지해 연속으로 순서를 바꿀 수 있게
    const btn = document.querySelector('#tileModal [data-tile-move="' + dir + '"][data-tile-key="' + key + '"]');
    if (btn && !btn.disabled) btn.focus({ preventScroll: true });
  }
  function resetTiles() {
    saveHiddenTiles([]);
    lsRemove(TILE_ORDER_LS_KEY);
    renderTileModal();
    renderBoard();
    toast('기본 순서로 되돌리고 8개 폴더를 모두 켰어요');
  }
  function toggleTile(key) {
    const hidden = hiddenTiles();
    const i = hidden.indexOf(key);
    if (i >= 0) hidden.splice(i, 1);
    else {
      if (hidden.length >= ORDER.newborn.length - 1) { toast('최소 1개 폴더는 보여 줘야 해요'); return; }
      hidden.push(key);
    }
    saveHiddenTiles(hidden);
    renderTileModal();
    renderBoard();
    toast(tileLabel(key) + (hidden.indexOf(key) >= 0 ? ' 폴더를 숨겼어요' : ' 폴더를 켰어요'));
  }
  function openTileModal() {
    clearTileResetArm();
    const m = ensureTileModal();
    renderTileModal();
    m.hidden = false;
    const c = m.querySelector('.modal-card'); if (c) c.scrollTop = 0;
    const closeBtn = $('#tileModalClose'); if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeTileModal() {
    clearTileResetArm();
    const m = $('#tileModal');
    if (m) m.hidden = true;
  }

  function updateStatus() {
    const now = Date.now();
    const stage = getStage();
    const day = computeDay(stage, now);
    const txt = statusText(day, now);
    const el = $('#statusText');
    if (el && el.textContent !== txt) el.textContent = txt;
    const setAllText = function (sel, val) { $$(sel).forEach(function (n) { if (n.textContent !== val) n.textContent = val; }); };
    setAllText('[data-elapsed="diaper-short"]', elapsedChipText('diaper-short', day, now));
    setAllText('[data-elapsed="diaper-long"]', elapsedChipText('diaper', day, now));
    setAllText('[data-elapsed="sleep-long"]', elapsedChipText('sleep', day, now));
    setAllText('[data-elapsed="feed-long"]', elapsedChipText('feed-long', day, now));

    if (openWidget === 'feed' && day.sleeping) {
      $$('[data-sleep-elapsed]').forEach(function (n) { n.textContent = fmtTimer(now - day.sleepStart); });
    }
    const tmNow = activeFeedTimer(now);
    $$('[data-timer-elapsed]').forEach(function (n) { if (tmNow) n.textContent = fmtTimer(now - tmNow.startedAt); });
    $$('[data-feed-timer-badge]').forEach(function (n) {
      if (tmNow) {
        const txt = timerBadgeText(tmNow, now);
        if (n.hidden) n.hidden = false;
        if (n.textContent !== txt) n.textContent = txt;
      } else if (!n.hidden) {
        n.hidden = true;
      }
    });
    const lastMedNow = getLastMed();
    if (lastMedNow) {
      const medMs = now - lastMedNow.at;
      $$('[data-med-elapsed]').forEach(function (n) { n.textContent = fmtMedElapsed(medMs); });
      const pct = clamp(Math.round(medMs / MED_SAME_MIN * 100), 0, 100) + '%';
      $$('[data-med-progress]').forEach(function (n) { n.style.width = pct; });
      $$('[data-med-countdown]').forEach(function (n) {
        const kind = n.getAttribute('data-med-countdown') === '2h' ? '2h' : '1h';
        const cs = medCheckState(now, lastMedNow.at, kind);
        if (n.textContent !== cs.text) n.textContent = cs.text;
        if (n.getAttribute('data-med-check-state') !== cs.state) n.setAttribute('data-med-check-state', cs.state);
        const cell = n.closest('.feed-med-check');
        if (cell) { cell.classList.toggle('is-wait', cs.state === 'wait'); cell.classList.toggle('is-due', cs.state === 'due'); cell.classList.toggle('is-over', cs.state === 'over'); }
      });
      $$('[data-med-next]').forEach(function (n) {
        const isCross = n.getAttribute('data-med-next') === 'cross';
        const nr = medNextReady(now, lastMedNow.at + (isCross ? MED_CROSS_MIN : MED_SAME_MIN));
        if (n.textContent !== nr.text) n.textContent = nr.text;
        n.classList.toggle('is-ready', nr.ready);
      });
    }
    checkMedAlerts(now);
    maybeFireVaxReminders(now);
    $$('#board [data-med-tile-badge]').forEach(function (tileMedBadge) {
      const tw = tileMedBadge.closest('.widget');
      const mb = (tw && tw.dataset.widget === 'feed') ? medHeroBadge(now) : medTileBadge(now);
      if (!mb) tileMedBadge.hidden = true;
      else if (tileMedBadge.textContent !== mb.text || tileMedBadge.hidden) {
        tileMedBadge.hidden = false;
        tileMedBadge.textContent = mb.text;
        tileMedBadge.classList.toggle('is-urgent', !!mb.urgent);
      }
    });
    if (document.querySelector('[data-golden-live]')) updateGoldenLive(now, stage, day);
  }

  function widgetContent(key, stage, day, now, isHero) {
    if (key === 'feed') {
      let big = '첫 수유';
      if (day.lastMilk != null) big = fmtFeedShort(now - day.lastMilk);
      const elapsedH = Math.max(1, (now - startOfToday(now)) / 3600000);
      const pace = Math.round((day.totalMl / elapsedH * 24) / 10) * 10;
      const pct = clamp(Math.round(pace / 700 * 100), 0, 100);
      const feedMedBadge = medHeroBadge(now);
      const tmNow = activeFeedTimer(now);
      const timerBadge = timerBadgeText(tmNow, now);
      return {
        big: big, unit: '', icon: 'ci-feed',
        ring: isHero ? { pct: pct, icon: 'ci-feed' } : null,
        medBadge: feedMedBadge,
        timerBadge: timerBadge,
        pill: day.totalMl > 0 ? '분유 ' + day.totalMl + 'ml' : '첫 수유 전',
        aria: (day.lastMilk != null ? '마지막 수유 ' + fmtElapsed(now - day.lastMilk) + ' 전' : '오늘 첫 수유 전') +
          ', 오늘 분유 ' + day.totalMl + 'ml, 수면 ' + fmtDur(day.sleepMin) + (timerBadge ? ', ' + timerBadge : '') + (feedMedBadge ? ', ' + feedMedBadge.text : '')
      };
    }
    if (key === 'diaper') {
      return {
        big: String(day.diaperTotal), unit: '회', icon: 'i-diaper',
        pill: '소변 ' + day.pee + ' · 대변 ' + day.poop,
        aria: '오늘 기저귀 ' + day.diaperTotal + '회, 소변 ' + day.pee + '회, 대변 ' + day.poop + '회' +
          (day.lastDiaper != null ? ', 마지막 기저귀 ' + fmtElapsed(now - day.lastDiaper) + ' 전' : '')
      };
    }
    if (key === 'food') {
      const allMeals = foodMeals();
      const todayMeals = foodMealsToday(now);
      const lastMeal = allMeals[0] || null;
      const totTxt = foodTotalText(todayMeals);
      if (todayMeals.length > 0 || stage !== 'newborn') {
        const cnt = todayMeals.length;
        return {
          big: String(cnt), unit: '회', icon: 'ci-food',
          ring: isHero ? { pct: Math.min(100, Math.round(cnt / 3 * 100)), icon: 'ci-food' } : null,
          pill: lastMeal ? '최근 · ' + foodTrimName(lastMeal.name, 9) : '오늘 이유식',
          age: lastMeal ? '최근 · ' + foodTrimName(lastMeal.name, 10) : '오늘 기록 전',
          aria: '오늘 이유식 ' + cnt + '회' + (totTxt ? ', 총 ' + totTxt : '') + (lastMeal ? ', 최근 ' + lastMeal.name : '')
        };
      }
      const left = Math.max(0, STAGES.solids.days - ageDaysFor(stage));
      return { big: left > 0 ? 'D-' + left : 'D-DAY', unit: '', icon: 'ci-food', pill: left > 0 ? '6개월부터' : '이유식 시작 시기', aria: left > 0 ? '이유식까지 D-' + left + ', 6개월부터 시작해요' : '이유식 시작 시기예요' };
    }
    if (key === 'hospital') {
      const t = getLastTemp(now);
      const mb = medTileBadge(now);
      if (!hasTempReading(t)) {
        return {
          big: '—', unit: '°', gauge: 0, icon: 'i-thermo', medBadge: mb,
          pill: '체온 기록 없음',
          aria: '체온 기록 없음' + (mb ? ', ' + mb.text : '')
        };
      }
      const st = tempStatus(t.value);
      const gauge = clamp(Math.round((t.value - 35.5) / 4.5 * 100), 0, 100);
      return {
        big: t.value.toFixed(1), unit: '°', gauge: gauge, icon: 'i-thermo', medBadge: mb,
        pill: st.label === '정상' ? '정상 체온' : st.label + ' 주의',
        aria: '체온 ' + t.value.toFixed(1) + '도, ' + st.label + (mb ? ', ' + mb.text : '')
      };
    }
    if (key === 'shopping') {
      const cats = SHOP[stage] || [];
      const total = cats.reduce(function (s, c) { return s + c.items.length; }, 0);
      const cc = cartCount();
      const lb = (LOOKBOOK[stage] || [])[0];
      return {
        big: cc > 0 ? '찜 ' + cc : total + '픽', unit: '', obj: 'look', photo: lb ? lb.img : '/assets/trend-shop-1.jpg',
        pill: 'MZ 육아템',
        aria: '트렌드 육아템 ' + total + '픽' + (cc > 0 ? ', 찜 ' + cc + '개' : '') + ', 룩북 ' + (lb ? lb.title : '')
      };
    }
    if (key === 'photo') {
      const photos = allPhotos();
      const counts = { smile: 0, ootd: 0, roll: 0, afterfeed: 0 };
      photos.forEach(function (p) { if (counts[p.tag] != null) counts[p.tag]++; });
      const topTag = TAG_ORDER.slice().sort(function (a, b) { return counts[b] - counts[a]; })[0];
      const cover = photos[0];
      const photoAge = snsDDay(stage) + ' · ' + ageMonthsText(Math.max(0, ageDaysFor(stage)));
      return {
        big: String(photos.length), unit: '컷', age: photoAge, obj: photos.length ? 'photo' : '', photo: cover ? cover.src : '',
        aria: '오늘 성장컷 ' + photos.length + '컷, ' + photoAge + (photos.length ? ', #' + (TAGS[topTag] || '웃는얼굴') + ' 무드' : ', 사진 없음')
      };
    }
    if (key === 'sound') {
      const t = sfxCurrentTrack();
      if (sfx.playing && t) {
        const rem = sfx.timerEnd ? Math.max(0, sfx.timerEnd - now) : 0;
        return {
          big: fmtTimer(sfx.timerEnd ? rem : Math.max(0, now - sfx.startedAt)),
          unit: sfx.timerEnd ? '남음' : '재생 중', obj: 'sfx', sfxPlaying: true,
          pill: '수면 사운드',
          aria: t.title + ' 재생 중' + (sfx.timerEnd ? ', 수면 타이머 ' + fmtTimer(rem) + ' 남음' : '')
        };
      }
      return {
        big: String(SFX_TRACKS.length), unit: '가지', obj: 'sfx',
        pill: '수면 사운드 · 자장가',
        aria: '자장가 · 백색소음 · 동요 · 클래식 · 구연동화 · 영어노래 ' + SFX_TRACKS.length + '가지, 지금 재생 중 아님'
      };
    }
    if (key === 'community') {
      const total = commAllPosts(now).length;
      return {
        big: String(total), unit: '이야기', icon: 'i-chat',
        pill: '오늘 이야기',
        aria: '엄마 커뮤니티, 오늘 이야기 ' + total + '개 · 공감과 댓글, 새 글 쓰기'
      };
    }
    if (key === 'vaccine') {
      const v = vaxSummary(stage, now);
      let aria = '필수예방접종, ' + v.tileBig + ' ' + v.tileUnit + ', 이번 달 챙길 ' + v.due.length + '종, 완료 ' + v.doneExpected + '/' + v.expected.length;
      if (v.overdue.length) aria += ', 지난 일정 ' + v.overdue.length + '종 확인 필요';
      return { big: v.tileBig, unit: '', pill: v.tileUnit === '전 일정' ? '일정 완료' : v.tileUnit + ' 접종', icon: 'i-syringe', gauge: v.pct, sub: v.sub, subShort: v.subShort, chips: v.chips, aria: aria };
    }
    if (key === 'checkup') {
      const c = checkupSummary(stage, now);
      const ct = checkupTileContent(c);
      let aria = '영유아·치아검진, ' + ct.big + ' ' + ct.unit + ', 지금 대상 ' + c.due.length + '건, 완료 ' + c.doneExpected + '/' + c.expected.length + '건';
      if (c.overdue.length) aria += ', 지난 일정 ' + c.overdue.length + '건 확인 필요';
      return { big: ct.big, unit: '', pill: ct.unit === '검진 시기' ? '지금 검진 시기' : (ct.unit === '전 일정' ? '검진 완료' : ct.unit + ' 검진'), icon: 'i-shield', gauge: ct.pct, sub: ct.sub, subShort: ct.subShort, chips: ct.chips, aria: aria };
    }
    // sns
    const dday = snsDDay(stage);
    const ddayAge = ageMonthsText(Math.max(0, ageDaysFor(stage)));
    return {
      big: dday, unit: '카드', age: ddayAge, obj: 'story', photo: snsPhotoFor('ootd', stage).src,
      aria: '#인스타스토리 · ' + dday + ' (' + ddayAge + ') 카드 준비됨, 1-tap 카드 만들기'
    };
  }

  function ringHtml(ring) {
    const C = 2 * Math.PI * 30;
    const off = C * (1 - clamp(ring.pct, 0, 100) / 100);
    return '<span class="w-ring" aria-hidden="true">' +
      '<svg class="ring-svg" viewBox="0 0 72 72" focusable="false">' +
        '<circle class="ring-track" cx="36" cy="36" r="30"></circle>' +
        '<circle class="ring-fill" cx="36" cy="36" r="30" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"></circle>' +
      '</svg>' +
      (ring.icon ? '<svg class="ci-ic w-ring-ic" aria-hidden="true"><use href="#' + ring.icon + '"></use></svg>' : '') +
    '</span>';
  }

  const TILE_BADGE_ICONS = {
    feed: 'ci-feed', diaper: 'ci-diaper', food: 'ci-food', hospital: 'ci-hospital', vaccine: 'ci-vaccine',
    checkup: 'ci-checkup', photo: 'ci-photo', sound: 'ci-sound', shopping: 'i-bag', sns: 'i-share', community: 'i-chat'
  };

  function tileMaterial(key, stage, isHero) {
    if (isHero) return 'mat-obsidian';
    if (key === 'diaper') return 'mat-sage';
    if (key === 'checkup') return 'mat-sage';
    if (key === 'vaccine') return 'mat-limestone';
    if (key === 'food') return 'mat-terracotta';
    if (key === 'hospital') return 'mat-limestone';
    if (key === 'photo') return 'mat-porcelain';
    if (key === 'shopping') return 'mat-limestone';
    if (key === 'sns') return 'mat-obsidian';
    return 'mat-porcelain';
  }

  /* ⚙️ 홈 폴더 설정 — 숨긴 타일은 홈 그리드에서 빠지고 남은 타일이 빈칸 없이 채워진다.
     순서는 bh_tiles_order에 저장된 나머지 7개 타일 순서이고, 수유·수면은 항상 맨 위 히어로 카드로 고정된다(월령 단계별 히어로 포함). */
  const TILE_ORDER_LS_KEY = 'bh_tiles_order';
  function hiddenTiles() {
    let arr = null;
    try { arr = JSON.parse(lsGet('bh_tiles_hidden') || '[]'); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (k) { return ORDER.newborn.indexOf(k) >= 0; });
  }
  function saveHiddenTiles(arr) { lsSet('bh_tiles_hidden', JSON.stringify(arr)); }
  function defaultMovableOrder() { return ORDER.newborn.slice(1); }
  function storedTileOrder() {
    let arr = null;
    try { arr = JSON.parse(lsGet(TILE_ORDER_LS_KEY) || 'null'); } catch (e) { arr = null; }
    const base = defaultMovableOrder();
    let out = [];
    if (Array.isArray(arr)) {
      arr.forEach(function (k) { if (base.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k); });
    }
    // 옛 기본값이 그대로 저장돼 있으면(사용자가 순서를 바꾼 적 없음) 새 빈도순 기본값으로 자동 이전한다.
    if (out.length === LEGACY_DEFAULT_MOVABLE.length && out.every(function (k, i) { return k === LEGACY_DEFAULT_MOVABLE[i]; })) {
      lsRemove(TILE_ORDER_LS_KEY);
      out = [];
    }
    base.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  function saveTileOrder(arr) { lsSet(TILE_ORDER_LS_KEY, JSON.stringify(arr)); }
  function fullTileOrder(stage) {
    const hero = ORDER[stage][0];
    const pinned = ORDER.newborn[0];
    const rest = storedTileOrder().slice();
    // 월령 단계 히어로(이유식·유아기는 food)가 맨 위로 오면, 저장된 순서에서 그 자리를 수유·수면이 이어받는다.
    if (hero !== pinned) {
      const hi = rest.indexOf(hero);
      if (hi >= 0) rest[hi] = pinned; else rest.push(pinned);
    }
    ORDER[stage].forEach(function (k) { if (k !== hero && rest.indexOf(k) < 0) rest.push(k); });
    return [hero].concat(rest.filter(function (k) { return k !== hero; }));
  }
  function visibleOrder(stage) {
    const hidden = hiddenTiles();
    const full = fullTileOrder(stage);
    let list = full.filter(function (k) { return hidden.indexOf(k) < 0; });
    if (!list.length) list = [full[0]];
    return list;
  }
  function tileFlowClasses(visible, heroKey) {
    const out = {};
    const desktop = window.innerWidth >= 900;
    const rest = visible.filter(function (k) { return k !== heroKey; });
    function add(k, c) { if (!k) return; out[k] = (out[k] ? out[k] + ' ' : '') + c; }
    if (!desktop) {
      if (rest.length % 2 === 1) add(rest[rest.length - 1], 'is-wide');
    } else {
      const n = rest.length;
      const r = n % 4;
      if (n === 0) add(heroKey, 'is-solo');
      else if (n === 1) add(rest[0], 'is-tall');
      else if (r === 1) add(rest[n - 1], 'is-full');
      else if (r === 2) { add(rest[n - 2], 'is-wide'); add(rest[n - 1], 'is-wide'); }
      else if (r === 3) add(rest[n - 1], 'is-wide');
    }
    if (visible.length === 1) add(visible[0], 'is-solo');
    return out;
  }

  function renderBoard() {
    if (reorderDrag) cancelReorderDrag();
    const stage = getStage();
    const now = Date.now();
    const day = computeDay(stage, now);
    const heroKey = ORDER[stage][0];
    const order = visibleOrder(stage);
    const hasHero = order.indexOf(heroKey) >= 0;
    const flowCls = tileFlowClasses(order, heroKey);
    const board = $('#board');
    board.dataset.stage = stage;
    board.classList.add('flow');
    board.classList.toggle('has-hero', hasHero);
    board.classList.toggle('is-solo', order.length === 1);
    board.innerHTML = order.map(function (key, idx) {
      const w = WIDGETS[key];
      const isHero = key === heroKey;
      const extraCls = flowCls[key] ? ' ' + flowCls[key] : '';
      const c = widgetContent(key, stage, day, now, isHero);
      const mat = tileMaterial(key, stage, isHero);
      const ariaLabel = esc(w.name + ' 위젯 열기. ' + c.aria);
      let visual = '';
      if (c.obj === 'sfx') {
        visual = '<span class="w-obj is-sfx" aria-hidden="true"><span class="eq"><i></i><i></i><i></i><i></i><i></i></span></span>';
      } else if (c.obj && c.photo) {
        visual = '<span class="w-obj is-' + c.obj + '" aria-hidden="true"><img src="' + esc(c.photo) + '" alt=""></span>';
      } else if (c.ring) {
        visual = ringHtml(c.ring);
      }
      const badgeIcon = TILE_BADGE_ICONS[key] || c.icon || 'i-daisy';
      const badgeCls = badgeIcon.indexOf('ci-') === 0 ? 'ci-ic w-badge-ic' : 'ic w-badge-ic';
      const badgeHtml = '<span class="w-badge" aria-hidden="true"><svg class="' + badgeCls + '" aria-hidden="true"><use href="#' + badgeIcon + '"></use></svg></span>';
      const subHtml = (c.sub && c.sub.length)
        ? '<span class="w-sub vax-sub" aria-hidden="true">' +
            '<span class="vax-sub-long">' + c.sub.map(function (line, i) {
              return '<span class="golden-line' + (i === 0 ? '' : ' is-secondary') + '"><span>' + esc(line) + '</span></span>';
            }).join('') + '</span>' +
            '<span class="vax-sub-short">' + c.subShort.map(function (line, i) {
              return '<span class="golden-line' + (i === 0 ? '' : ' is-secondary') + '"><span>' + esc(line) + '</span></span>';
            }).join('') + '</span>' +
          '</span>' +
          '<span class="vax-chips" aria-hidden="true">' + c.chips.map(function (t) { return '<span class="vax-chip">' + esc(t) + '</span>'; }).join('') + '</span>'
        : '';
      const ageHtml = c.age ? '<span class="w-age">' + esc(c.age) + '</span>' : '';
      const pillHtml = c.pill
        ? '<span class="w-pill">' + esc(c.pill) + '</span>'
        : (c.age ? '<span class="w-pill w-age">' + esc(c.age) + '</span>' : '');
      const endHtml = '<span class="w-end"><span class="w-val"><span class="w-big">' + esc(c.big) + '</span>' + (c.unit ? '<span class="w-unit">' + esc(c.unit) + '</span>' : '') + '</span>' + pillHtml + '</span>';
      if (isHero) {
        return '<div class="widget objet ' + mat + ' is-hero' + extraCls + '" data-widget="' + key + '" data-hero="1" role="group" aria-label="' + esc(w.name + ' 위젯') + '">' +
          '<button type="button" class="w-hit" data-hero-open="1" aria-label="' + ariaLabel + '"></button>' +
          '<span class="w-top"><span class="w-name">' + esc(w.name) + '</span>' +
            (c.medBadge ? '<span class="w-med-badge' + (c.medBadge.urgent ? ' is-urgent' : '') + '" data-med-tile-badge>' + esc(c.medBadge.text) + '</span>' : '') +
          '</span>' +
          heroSubHtml(stage, day, now) +
          (key === 'feed' ? '<span class="w-timer-line" data-feed-timer-badge' + (c.timerBadge ? '' : ' hidden') + '>' + esc(c.timerBadge || '⏱') + '</span>' : '') +
          visual +
          '<span class="w-val"><span class="w-big">' + esc(c.big) + '</span>' + (c.unit ? '<span class="w-unit">' + esc(c.unit) + '</span>' : '') + ageHtml + '</span>' +
        '</div>';
      }
      return '<button type="button" class="widget objet ' + mat + (c.sfxPlaying ? ' is-playing' : '') + extraCls + '" data-widget="' + key + '" aria-label="' + ariaLabel + '">' +
        '<span class="w-top"><span class="w-name">' + esc(w.name) + '</span>' +
          (key === 'diaper' ? '<span class="w-elapsed" data-elapsed="diaper-short" aria-hidden="true">' + esc(day.lastDiaper != null ? fmtAgoShort(now - day.lastDiaper) : '기록 전') + '</span>' : '') +
          (c.medBadge ? '<span class="w-med-badge' + (c.medBadge.urgent ? ' is-urgent' : '') + '" data-med-tile-badge>' + esc(c.medBadge.text) + '</span>' : '') +
        '</span>' +
        subHtml +
        (key === 'feed' ? '<span class="w-timer-line" data-feed-timer-badge' + (c.timerBadge ? '' : ' hidden') + '>' + esc(c.timerBadge || '⏱') + '</span>' : '') +
        badgeHtml +
        visual +
        endHtml +
      '</button>';
    }).join('');
    // 순서 편집(롱프레스) 모드 상태를 다시 칠한 타일에도 이어서 적용
    board.classList.toggle('is-reordering', reorderMode);
    if (reorderMode && reorderSelected) {
      const sel = board.querySelector('.widget[data-widget="' + reorderSelected + '"]');
      if (sel) sel.classList.add('is-reorder-selected');
      else reorderSelected = null;
    }
  }

  /* =========================================================
     ✋ 홈 보드 길게 눌러(롱프레스) 순서 편집 — 드래그 & 드롭 · 두 타일 눌러 맞바꾸기
     - 약 400ms 이상 누르면 편집 모드 진입(짧은 탭은 기존처럼 패널 열기, 스크롤 이동 시 롱프레스 취소)
     - 수유·수면(히어로)은 폴더 설정과 동일하게 맨 위 고정, 나머지 타일 순서를 bh_tiles_order에 저장
     - 변경 즉시 보드 · 패널 상단 전환 탭(#panelSwitch) · ⚙️ 폴더 설정 모달 순서까지 동기화
     ========================================================= */
  const REORDER_PRESS_MS = 400;
  const REORDER_MOVE_TOLERANCE = 10;
  let reorderMode = false;
  let reorderSelected = null;
  let reorderPress = null;
  let reorderDrag = null;
  let reorderBarBuilt = false;
  let suppressNextClick = false;
  let suppressClickTimer = 0;
  let reorderStartedAt = 0;

  function reorderHeroKey() { return ORDER[getStage()][0]; }
  function suppressClickBriefly() {
    suppressNextClick = true;
    window.clearTimeout(suppressClickTimer);
    suppressClickTimer = window.setTimeout(function () { suppressNextClick = false; }, 500);
  }
  function ensureReorderBar() {
    if (reorderBarBuilt) return $('#reorderBar');
    const home = $('.home');
    if (!home) return null;
    const bar = document.createElement('div');
    bar.className = 'reorder-bar';
    bar.id = 'reorderBar';
    bar.hidden = true;
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.innerHTML = '<span class="reorder-hint">원하는 위치로 드래그하거나 두 타일을 눌러 바꾸세요</span>' +
      '<button type="button" class="reorder-done" id="reorderDone" aria-label="순서 편집 완료">완료</button>';
    const foot = $('.board-foot');
    if (foot && foot.parentNode === home) home.insertBefore(bar, foot.nextSibling); else home.appendChild(bar);
    bar.addEventListener('click', function (e) {
      if (e.target.closest('#reorderDone')) { e.preventDefault(); exitReorderMode(); }
    });
    reorderBarBuilt = true;
    return bar;
  }
  function updateReorderBar() {
    const bar = reorderBarBuilt ? $('#reorderBar') : ensureReorderBar();
    const foot = $('.board-foot');
    if (bar) {
      const hint = bar.querySelector('.reorder-hint');
      if (hint) hint.textContent = reorderSelected ? '바꿀 타일을 누르거나 끌어다 놓으세요' : '원하는 위치로 드래그하거나 두 타일을 눌러 바꾸세요';
      bar.hidden = !reorderMode;
    }
    if (foot) {
      if (reorderMode) {
        // 숨기기 직전 푸터 높이를 그대로 안내 바 높이로 맞춰 보드가 1px도 움직이지 않게 한다
        const h = foot.offsetHeight;
        if (bar && h > 0) bar.style.height = h + 'px';
        foot.hidden = true;
      } else {
        foot.hidden = false;
      }
    }
    const board = $('#board'); if (board) board.classList.toggle('is-reordering', reorderMode);
  }
  function enterReorderMode() {
    if (reorderMode) return;
    reorderMode = true;
    reorderSelected = null;
    reorderStartedAt = Date.now();
    updateReorderBar();
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* ignore */ }
  }
  function exitReorderMode() {
    if (!reorderMode) return;
    cancelReorderDrag();
    if (reorderPress) { window.clearTimeout(reorderPress.timer); reorderPress = null; }
    reorderMode = false;
    reorderSelected = null;
    $$('#board .widget').forEach(function (el) {
      el.classList.remove('is-reorder-selected', 'is-reorder-target', 'is-reorder-dragging', 'is-reorder-poked');
    });
    updateReorderBar();
  }
  /* 화면의 타일 key → bh_tiles_order 저장 슬롯 key. 히어로는 고정(null), 이유식·유아기의 수유·수면 타일은 food 슬롯을 쓴다. */
  function reorderStorageKey(tileKey) {
    const hero = reorderHeroKey();
    if (tileKey === hero) return null;
    if (hero !== 'feed' && tileKey === 'feed') return 'food';
    return tileKey;
  }
  function renderPanelSwitch(w, stage) {
    const sw = $('#panelSwitch');
    if (!sw) return;
    sw.innerHTML = fullTileOrder(stage).map(function (key) {
      const m = WIDGETS[key];
      const on = key === 'checkup' ? (w === 'vaccine' && vaxFolder === 'checkup')
        : (key === 'vaccine' ? (w === 'vaccine' && vaxFolder === 'vax') : key === w);
      return '<button type="button" class="sw-pill tone-' + m.tone + (on ? ' is-active' : '') + '" data-switch="' + key + '" aria-pressed="' + on + '">' +
        '<svg class="' + (m.icon.indexOf('ci-') === 0 ? 'ci-ic sw-pill-ic' : 'ic sw-pill-ic') + '" aria-hidden="true"><use href="#' + m.icon + '"></use></svg><span>' + esc(m.name) + '</span></button>';
    }).join('');
  }
  function syncOrderUI() {
    if (openWidget) renderPanelSwitch(openWidget, getStage());
    const tm = tileModalBuilt ? $('#tileModal') : null;
    if (tm && !tm.hidden) renderTileModal();
  }
  function applyReorderSelection() {
    $$('#board .widget').forEach(function (el) {
      el.classList.toggle('is-reorder-selected', reorderMode && reorderSelected === el.dataset.widget);
    });
    updateReorderBar();
  }
  function swapTiles(tileA, tileB) {
    const ka = reorderStorageKey(tileA), kb = reorderStorageKey(tileB);
    if (!ka || !kb || ka === kb) return false;
    const movable = storedTileOrder();
    const ia = movable.indexOf(ka), ib = movable.indexOf(kb);
    if (ia < 0 || ib < 0) return false;
    const tmp = movable[ia]; movable[ia] = movable[ib]; movable[ib] = tmp;
    saveTileOrder(movable);
    reorderSelected = null;
    renderBoard();
    syncOrderUI();
    applyReorderSelection();
    return true;
  }
  function handleReorderTapKey(key) {
    if (!reorderMode || !WIDGETS[key]) return;
    if (key === reorderHeroKey()) {
      toast(WIDGETS[key].name + '은(는) 맨 위 히어로 카드로 고정돼 있어요');
      return;
    }
    if (!reorderSelected) { reorderSelected = key; applyReorderSelection(); return; }
    if (reorderSelected === key) { reorderSelected = null; applyReorderSelection(); return; }
    const a = reorderSelected;
    reorderSelected = null;
    if (swapTiles(a, key)) toast(tileLabel(a) + ' ↔ ' + tileLabel(key) + ' 순서를 바꿨어요');
    else applyReorderSelection();
  }
  function cancelPendingReorderPress() {
    if (!reorderPress) return;
    window.clearTimeout(reorderPress.timer);
    reorderPress = null;
  }
  function startReorderDrag(press, e) {
    const board = $('#board');
    const el = board.querySelector('.widget[data-widget="' + press.key + '"]');
    if (!el || el.classList.contains('is-hero')) return;
    const rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.classList.add('reorder-ghost');
    ghost.classList.remove('is-reorder-selected', 'is-reorder-poked', 'is-reorder-dragging');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.position = 'fixed';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    ghost.style.margin = '0';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '9999';
    document.body.appendChild(ghost);
    el.classList.add('is-reorder-dragging');
    el.classList.remove('is-reorder-selected');
    board.classList.add('is-dragging');
    reorderDrag = {
      pointerId: press.pointerId, key: press.key, el: el, ghost: ghost,
      originX: rect.left, originY: rect.top,
      offsetX: press.startX - rect.left, offsetY: press.startY - rect.top,
      targetKey: null
    };
    updateReorderDrag(e.clientX, e.clientY);
  }
  function updateReorderDrag(x, y) {
    const d = reorderDrag; if (!d) return;
    const tx = x - d.offsetX - d.originX;
    const ty = y - d.offsetY - d.originY;
    d.ghost.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(1.035) rotate(-.6deg)';
    let target = null;
    const hero = reorderHeroKey();
    $$('#board .widget').forEach(function (el) {
      if (el === d.el || el.dataset.widget === hero) return;
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) target = el.dataset.widget;
    });
    if (target !== d.targetKey) {
      $$('#board .widget.is-reorder-target').forEach(function (el) { el.classList.remove('is-reorder-target'); });
      d.targetKey = target;
      if (target) {
        const tEl = $('#board .widget[data-widget="' + target + '"]');
        if (tEl) tEl.classList.add('is-reorder-target');
      }
    }
  }
  function cancelReorderDrag() {
    const d = reorderDrag; if (!d) return;
    reorderDrag = null;
    if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
    if (d.el) d.el.classList.remove('is-reorder-dragging');
    const board = $('#board');
    if (board) {
      board.classList.remove('is-dragging');
      $$('#board .widget.is-reorder-target').forEach(function (el) { el.classList.remove('is-reorder-target'); });
    }
  }
  function finishReorderDrag(x, y) {
    const d = reorderDrag; if (!d) return;
    updateReorderDrag(x, y);
    const targetKey = d.targetKey;
    const key = d.key;
    cancelReorderDrag();
    suppressClickBriefly();
    if (targetKey && targetKey !== key) {
      if (swapTiles(key, targetKey)) toast(tileLabel(key) + ' ↔ ' + tileLabel(targetKey) + ' 순서를 바꿨어요');
    }
    applyReorderSelection();
  }

  /* =========================================================
     🎧 사운드 & 동화 — audio player engine & sleep timer
     ========================================================= */
  function fmtAgo(ms) {
    if (ms < 60000) return '방금';
    return fmtElapsed(ms) + ' 전';
  }

  function sfxVolume() {
    if (sfx.vol == null) {
      const raw = lsGet(K.soundVol);
      const n = raw != null ? Number(raw) : NaN;
      sfx.vol = isFinite(n) ? clamp(n, 0, 1) : 0.65;
    }
    return sfx.vol;
  }
  function sfxTab() {
    if (!sfx.tab) {
      const t = ssGet('bh_sfx_tab');
      sfx.tab = SFX_TABS.some(function (x) { return x.id === t; }) ? t : 'lullaby';
    }
    return sfx.tab;
  }
  function sfxTracksIn(tab) { return SFX_TRACKS.filter(function (t) { return t.tab === tab; }); }
  function sfxTrackById(id) { return SFX_TRACKS.find(function (t) { return t.id === id; }) || null; }
  function sfxMoment(id) { return SFX_MOMENTS.find(function (m) { return m.id === id; }) || null; }
  function sfxTabMeta(id) { return SFX_TABS.find(function (m) { return m.id === id; }) || null; }
  function sfxFavs() {
    const raw = lsGet(K.soundFavs);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return typeof x === 'string' && !!sfxTrackById(x); });
    } catch (e) { return []; }
  }
  function sfxIsFav(id) { return sfxFavs().indexOf(id) >= 0; }
  function sfxToggleFav(id) {
    const t = sfxTrackById(id);
    if (!t) return;
    const list = sfxFavs();
    const i = list.indexOf(id);
    if (i >= 0) {
      list.splice(i, 1);
      lsSet(K.soundFavs, JSON.stringify(list));
      toast(t.title + ' · 즐겨찾기에서 뺐어요');
    } else {
      list.push(id);
      lsSet(K.soundFavs, JSON.stringify(list));
      toast('♥ ' + t.title + ' · 즐겨찾기에 담았어요');
    }
  }
  function sfxMode() {
    return lsGet(K.soundMode) === 'repeat' ? 'repeat' : 'continue';
  }
  function sfxContextList() {
    if (sfx.filter) {
      if (sfx.filter.type === 'favs') return SFX_TRACKS.filter(function (t) { return sfxIsFav(t.id); });
      if (sfx.filter.type === 'moment') return SFX_TRACKS.filter(function (t) { return (t.moments || []).indexOf(sfx.filter.id) >= 0; });
    }
    return sfxTracksIn(sfxTab());
  }
  function sfxCurrentTrack() {
    let t = sfx.trackId ? sfxTrackById(sfx.trackId) : null;
    if (!t) {
      const saved = ssGet('bh_sfx_track');
      t = saved ? sfxTrackById(saved) : null;
    }
    if (!t) t = sfxTracksIn(sfxTab())[0] || SFX_TRACKS[0];
    sfx.trackId = t.id;
    return t;
  }
  function sfxAudioEl() {
    if (!sfxAudio) {
      sfxAudio = new Audio();
      sfxAudio.preload = 'none';
      sfxAudio.addEventListener('ended', function () {
        if (!sfx.playing) return;
        if (sfxMode() === 'continue') {
          // 연속 재생: 현재 목록(상황 추천 · 즐겨찾기 · 카테고리)의 다음 소리로 이어서 재생
          sfxStep(1);
          return;
        }
        sfx.playing = false;
        sfx.startedAt = 0;
        try { sfxAudio.currentTime = 0; } catch (e) { /* ignore */ }
        refreshSoundUI();
        toast('재생이 끝났어요 · 잘 자요, 우리 아가');
      });
      sfxAudio.addEventListener('loadedmetadata', function () { updateSfxProgress(); });
      sfxAudio.addEventListener('error', function () {
        if (!sfx.playing) return;
        sfx.playing = false;
        refreshSoundUI();
        toast('소리를 불러오지 못했어요 · 다시 눌러 주세요');
      });
    }
    return sfxAudio;
  }
  function sfxBeginPlay() {
    const a = sfxAudioEl();
    a.volume = sfxVolume();
    let p = null;
    try { p = a.play(); } catch (e) { p = null; }
    const done = function () {
      sfx.playing = true;
      if (!sfx.startedAt) sfx.startedAt = Date.now();
      refreshSoundUI();
    };
    const fail = function () {
      sfx.playing = false;
      refreshSoundUI();
      toast('소리를 바로 재생하지 못했어요 · 한 번 더 눌러 주세요');
    };
    if (p && p.then) p.then(done).catch(fail);
    else done();
  }
  function sfxPick(id) {
    const t = sfxTrackById(id);
    if (!t) return;
    if (sfx.filter && !sfxContextList().some(function (x) { return x.id === t.id; })) sfx.filter = null;
    const a = sfxAudioEl();
    if (a.dataset.track === t.id && sfx.playing) {
      try { a.pause(); } catch (e) { /* ignore */ }
      sfx.playing = false;
      refreshSoundUI('[data-act="sfx-pick"][data-track="' + t.id + '"]');
      return;
    }
    sfxFocusSel = '[data-act="sfx-pick"][data-track="' + t.id + '"]';
    sfx.trackId = t.id;
    sfx.tab = t.tab;
    ssSet('bh_sfx_track', t.id);
    ssSet('bh_sfx_tab', t.tab);
    if (a.dataset.track !== t.id || !a.src) {
      a.src = t.file;
      a.dataset.track = t.id;
      a.loop = sfxMode() === 'repeat';
      try { a.currentTime = 0; } catch (e) { /* ignore */ }
    }
    if (!sfx.playing) sfx.startedAt = Date.now();
    sfxBeginPlay();
  }
  function sfxToggle() {
    const t = sfxCurrentTrack();
    const a = sfxAudioEl();
    if (sfx.playing) {
      try { a.pause(); } catch (e) { /* ignore */ }
      sfx.playing = false;
      refreshSoundUI('[data-act="sfx-toggle"]');
      return;
    }
    sfxFocusSel = '[data-act="sfx-toggle"]';
    if (a.dataset.track === t.id && a.src) {
      if (!sfx.startedAt) sfx.startedAt = Date.now();
      sfxBeginPlay();
    } else {
      sfxPick(t.id);
    }
  }
  function sfxStep(dir) {
    const cur = sfxCurrentTrack();
    const list = sfxContextList();
    if (!list.length) return;
    let i = list.findIndex(function (t) { return t.id === cur.id; });
    let next;
    if (i < 0) next = dir > 0 ? list[0] : list[list.length - 1];
    else next = list[(i + dir + list.length) % list.length];
    const a = sfxAudioEl();
    const wasPlaying = sfx.playing;
    sfx.trackId = next.id;
    sfx.tab = next.tab;
    ssSet('bh_sfx_track', next.id);
    ssSet('bh_sfx_tab', next.tab);
    a.src = next.file;
    a.dataset.track = next.id;
    a.loop = sfxMode() === 'repeat';
    try { a.currentTime = 0; } catch (e) { /* ignore */ }
    if (wasPlaying) {
      sfx.startedAt = Date.now();
      sfxFocusSel = '[data-act="sfx-pick"][data-track="' + next.id + '"]';
      sfxBeginPlay();
    } else {
      sfx.playing = false;
      sfx.startedAt = 0;
      refreshSoundUI('[data-act="sfx-pick"][data-track="' + next.id + '"]');
    }
  }
  function sfxSetTimer(min) {
    min = Number(min) || 0;
    sfx.timerEnd = min > 0 ? Date.now() + min * 60000 : 0;
    refreshSoundUI('[data-act="sfx-timer"][data-min="' + min + '"]');
    if (min > 0) toast('수면 타이머 ' + min + '분 · 조용히 멈춰 드릴게요');
    else toast('수면 타이머를 껐어요');
  }
  function scrollSoundListIntoView() {
    if (openWidget !== 'sound') return;
    const a = $('#paneAction');
    const head = a && a.querySelector('.sfx-list-head');
    if (!a || !head) return;
    const dy = head.getBoundingClientRect().top - a.getBoundingClientRect().top;
    const top = Math.max(0, a.scrollTop + dy - 4);
    if (a.scrollTo) {
      try { a.scrollTo({ top: top, behavior: prefersReducedMotion ? 'auto' : 'smooth' }); return; } catch (e) { /* ignore */ }
    }
    a.scrollTop = top;
  }
  function refreshSoundUI(sel) {
    if (sel !== undefined) sfxFocusSel = sel;
    renderBoard();
    if (openWidget === 'sound') renderPanel();
    updateSoundTileLive(Date.now());
    if (sfxFocusSel) {
      const s = sfxFocusSel;
      sfxFocusSel = null;
      restoreFocus(s);
    }
  }
  function updateSoundTileLive(now) {
    const tile = $('#board .widget[data-widget="sound"]');
    if (!tile) return;
    const playing = sfx.playing;
    tile.classList.toggle('is-playing', playing);
    const big = tile.querySelector('.w-big'), unit = tile.querySelector('.w-unit');
    if (!big || !unit) return;
    if (playing) {
      if (sfx.timerEnd) {
        big.textContent = fmtTimer(Math.max(0, sfx.timerEnd - now));
        unit.textContent = '남음';
      } else {
        big.textContent = fmtTimer(Math.max(0, now - sfx.startedAt));
        unit.textContent = '재생 중';
      }
    } else {
      big.textContent = String(SFX_TRACKS.length);
      unit.textContent = '가지';
    }
  }
  function updateSfxProgress() {
    const a = sfxAudio;
    if (!a) return;
    const t = sfxCurrentTrack();
    const dur = (a.duration && isFinite(a.duration) && a.duration > 0) ? a.duration : (t.dur || 0);
    const cur = a.currentTime || 0;
    const fill = $('#sfxProgFill');
    if (fill && dur > 0) fill.style.width = clamp(cur / dur * 100, 0, 100).toFixed(1) + '%';
    const ec = $('#sfxTimeCur');
    if (ec) ec.textContent = fmtTimer(cur * 1000);
    const ed = $('#sfxTimeDur');
    if (ed) ed.textContent = fmtTimer(dur * 1000);
  }
  function updateSfxTick(now) {
    if (sfx.timerEnd && now >= sfx.timerEnd) {
      if (sfxAudio) { try { sfxAudio.pause(); } catch (e) { /* ignore */ } }
      const was = sfx.playing;
      sfx.playing = false;
      sfx.timerEnd = 0;
      sfx.startedAt = 0;
      refreshSoundUI();
      if (was) toast('수면 타이머가 끝나 소리를 멈췄어요');
      return;
    }
    updateSoundTileLive(now);
    if (openWidget === 'sound') {
      const leftEl = $('#sfxTimerLeft');
      if (leftEl) leftEl.textContent = sfx.timerEnd ? fmtTimer(sfx.timerEnd - now) + ' 후 자동 종료' : '';
      updateSfxProgress();
    }
  }
  function soundRecForStage(stage) {
    if (stage === 'newborn') {
      return { trackId: 'noise-womb', text: '생후 2개월 전 아기는 엄마 배 속 소리(심장박동·자궁음)에 가장 편안해해요. 잠들 무렵 15~30분만 틀어 두고, 소리 상자는 아기 얼굴에서 1m 이상 떨어뜨려 50dB 안팎으로 맞춰 주세요.' };
    }
    if (stage === 'solids') {
      return { trackId: 'lul-brahms', text: '6개월 전후는 낮잠과 밤잠 루틴이 자리 잡는 시기예요. 잠자리에 눕기 전 느린 3박자 자장가를 15분쯤 들려주고, 수면 타이머로 조용히 꺼 주세요.' };
    }
    return { trackId: 'song-row', text: '13개월 무렵은 말이 폭발하는 시기예요. 낮에는 Twinkle·ABC 같은 영어 노래를 짧게, 잠자는 시간에는 잔잔한 자장가와 빗소리를 15~30분만 들려주세요.' };
  }

  /* =========================================================
     💬 엄마 커뮤니티 — posts, likes & comments
     ========================================================= */
  function commSavedPosts() {
    const raw = lsGet(K.commPosts);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (p) { return p && p.id && p.text; });
    } catch (e) { return []; }
  }
  function commAllPosts(now) {
    const saved = commSavedPosts().map(function (p) { return Object.assign({ sample: false }, p, { at: p.at || now }); });
    const samples = CM_SAMPLE.map(function (p) { return Object.assign({ sample: true }, p, { at: now - (p.minAgo || 0) * 60000 }); });
    return samples.concat(saved).sort(function (a, b) { return b.at - a.at; });
  }
  function commCommentsFor(p, now) {
    const out = (p.comments || []).map(function (c) {
      return { author: c.author, init: c.init, tone: c.tone, text: c.text, at: now - (c.minAgo || 0) * 60000 };
    });
    const raw = lsGet(K.commCmtPrefix + p.id);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach(function (c) { if (c && c.text) out.push(c); });
      } catch (e) { /* ignore */ }
    }
    return out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
  }
  function commAddPost(cat, text) {
    const list = commSavedPosts();
    const name = getName();
    const post = {
      id: nextLocalId('u'), cat: cat || 'talk', author: name + '맘', init: name.slice(0, 1), tone: 'sage',
      meta: ageLineText(getStage()), text: String(text).slice(0, 400), at: Date.now(), likes: 0, comments: []
    };
    list.push(post);
    lsSet(K.commPosts, JSON.stringify(list));
    return post;
  }
  function commAddComment(postId, text) {
    let arr = [];
    const raw = lsGet(K.commCmtPrefix + postId);
    if (raw) { try { const a = JSON.parse(raw); if (Array.isArray(a)) arr = a; } catch (e) { /* ignore */ } }
    const name = getName();
    arr.push({ author: name + '맘', init: name.slice(0, 1), tone: 'sage', text: String(text).slice(0, 120), at: Date.now() });
    lsSet(K.commCmtPrefix + postId, JSON.stringify(arr));
  }

  /* =========================================================
     Child add / edit sheet
     ========================================================= */
  function childModalAgeState(m) {
    if (!m.birthDate) {
      const st = STAGES[m.stage] || STAGES.newborn;
      return { line: st.ageLine, preview: '생년월일을 넣으면 오늘 기준 생후 일수 · 개월이 자동으로 계산돼요 (지금은 ' + st.tab + ' 기준)', rec: null, days: null };
    }
    const d = daysSinceBirth(m.birthDate);
    if (d == null) return { line: STAGES[m.stage].ageLine, preview: '날짜를 다시 확인해 주세요', rec: null, days: null };
    if (d < 0) return { line: '출산까지 D-' + (-d), preview: '출생 예정일까지 D-' + (-d) + ' · 태어나면 생후 0일부터 시작해요', rec: 'newborn', days: d };
    return { line: '생후 ' + d + '일 · ' + ageMonthsText(d), preview: '오늘 기준 생후 ' + d + '일 · ' + ageMonthsText(d), rec: stageFromAgeDays(d), days: d };
  }
  function stageKorean(id) { return id === 'solids' ? '이유식기' : (id === 'toddler' ? '유아기' : '신생아'); }
  function updateChildModalLive() {
    const m = childModal;
    if (!m) return;
    const age = childModalAgeState(m);
    const p1 = $('#cfAgePreview'); if (p1) p1.textContent = age.preview;
    const p2 = $('#cfProfileAge'); if (p2) p2.textContent = age.line;
    const clearBtn = $('#cfBirthClear'); if (clearBtn) clearBtn.hidden = !m.birthDate;
    const auto = $('#cfStageAuto'); if (auto) auto.hidden = !(age.rec && age.rec === m.stage);
    $$('#childModal [data-act="cf-stage"]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.stage === m.stage));
      b.classList.toggle('is-rec', !!(age.rec && b.dataset.stage === age.rec));
    });
    const hint = $('#cfStageHint');
    if (hint) {
      hint.textContent = age.rec
        ? (age.rec === m.stage
          ? '생년월일 기준 ' + stageKorean(age.rec) + ' 단계가 잘 맞아요 · 다른 단계 버튼을 누르면 언제든 바꿀 수 있어요.'
          : '생년월일 기준으로는 ' + stageKorean(age.rec) + ' 단계가 맞아요 · 위 단계 버튼으로 언제든 직접 바꿀 수 있어요.')
        : '생년월일을 넣으면 개월 수에 맞는 단계를 자동으로 골라 드려요 · 위 단계 버튼으로 언제든 직접 바꿀 수 있어요.';
    }
  }
  function compressChildPhoto(file) {
    return new Promise(function (resolve) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) { resolve(''); return; }
      const reader = new FileReader();
      reader.onerror = function () { resolve(''); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { resolve(''); };
        img.onload = function () {
          try {
            const nw = img.naturalWidth || img.width || 1, nh = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, CHILD_PHOTO_MAX / Math.max(nw, nh));
            const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL('image/jpeg', 0.82));
          } catch (e) { resolve(''); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function handleChildPhotoPick(file) {
    if (!file || !childModal) return;
    toast('아이 사진을 줄이는 중…');
    compressChildPhoto(file).then(function (dataUrl) {
      if (!childModal) return;
      if (!dataUrl) { toast('사진을 불러오지 못했어요 · 다른 사진으로 다시 시도해 주세요'); return; }
      childModal.photo = dataUrl;
      renderChildModal();
      toast('아이 사진을 200px 썸네일로 담았어요');
    });
  }
  function handleChildBirthInput(val) {
    if (!childModal) return;
    childModal.birthDate = validYmdStr(val);
    if (!childModal.stageTouched) {
      const d = daysSinceBirth(childModal.birthDate);
      if (d != null) childModal.stage = stageFromAgeDays(d);
    }
    updateChildModalLive();
  }
  function openChildModal(mode, id) {
    if (mode === 'edit') {
      const c = getChildren().find(function (x) { return x.id === id; });
      if (!c) return;
      childModal = { mode: 'edit', id: c.id, name: c.name, stage: c.stage, emoji: c.emoji, color: c.color, birthDate: c.birthDate || '', gender: c.gender || '', feeding: c.feeding || '', photo: c.photo || '', confirmDelete: false, confirmReset: false, confirmResetAll: false, stageTouched: false };
    } else {
      const n = getChildren().length;
      childModal = { mode: 'add', id: null, name: '', stage: 'newborn', emoji: CHILD_EMOJIS[n % CHILD_EMOJIS.length], color: CHILD_COLORS[n % CHILD_COLORS.length], birthDate: '', gender: '', feeding: '', photo: '', confirmDelete: false, confirmReset: false, confirmResetAll: false, stageTouched: false };
    }
    renderChildModal();
    const modal = $('#childModal');
    modal.hidden = false;
    const inp = $('#cfName');
    if (inp) {
      inp.value = childModal.name;
      window.setTimeout(function () { try { inp.focus(); } catch (e) { /* ignore */ } }, 40);
    }
  }
  function closeChildModal() {
    childModal = null;
    const modal = $('#childModal');
    if (modal) modal.hidden = true;
  }
  function renderChildModal() {
    const m = childModal;
    if (!m) return;
    $('#childModalTitle').textContent = m.mode === 'edit' ? '아이 설정' : '아이 추가';
    const stages = [
      { id: 'newborn', label: '신생아 · 42일' },
      { id: 'solids', label: '이유식기 · 6개월' },
      { id: 'toddler', label: '유아기 · 13개월' }
    ];
    const total = getChildren().length;
    const canDelete = m.mode === 'edit' && total > 1;
    const onlyOne = m.mode === 'edit' && total <= 1;
    const age = childModalAgeState(m);
    const col = esc(m.color || '#5B6E58');
    const avatarInner = m.photo ? '<img src="' + esc(m.photo) + '" alt="">' : esc(m.emoji || '🌙');
    const body = $('#childModalBody');
    body.innerHTML =
      '<div class="cf-profile">' +
          '<span class="cf-avatar' + (m.photo ? ' has-photo' : '') + '" id="cfAvatar" style="--cp-color:' + col + '" aria-hidden="true">' + avatarInner + '</span>' +
          '<div class="cf-profile-txt">' +
            '<b id="cfProfileName">' + esc(m.name.trim() || '새 아이') + '</b>' +
            '<span id="cfProfileAge">' + esc(age.line) + '</span>' +
          '</div>' +
          '<div class="cf-photo-btns">' +
            '<label class="btn btn-sm btn-soft cf-photo-btn" for="cfPhotoInput"><svg class="ic" aria-hidden="true"><use href="#i-camera"></use></svg>' + (m.photo ? '사진 바꾸기' : '사진 올리기') + '</label>' +
            '<input class="sr-only" id="cfPhotoInput" type="file" accept="image/*" aria-label="아이 사진 올리기">' +
            (m.photo ? '<button type="button" class="btn btn-sm btn-ghost cf-photo-rm" data-act="cf-photo-remove">빼기</button>' : '') +
          '</div>' +
        '</div>' +
      '<p class="cf-hint">사진은 이 기기에만 200px 썸네일로 압축 저장돼요 · 사진 대신 아래 아이콘·컬러로도 꾸밀 수 있어요.</p>' +
      '<div class="cf-field"><label class="cf-label" for="cfName">이름</label>' +
        '<input class="cf-input" id="cfName" type="text" maxlength="10" autocomplete="off" placeholder="예: 우리 서아, 뚜아" value="' + esc(m.name) + '"></div>' +
      '<div class="cf-field"><label class="cf-label" for="cfBirth">생년월일 · 출생 예정일</label>' +
        '<div class="cf-birth-row">' +
          '<input class="cf-input" id="cfBirth" type="date" min="2000-01-01" max="2099-12-31" value="' + esc(m.birthDate) + '" aria-describedby="cfAgePreview">' +
          '<button type="button" class="btn btn-sm btn-ghost" id="cfBirthClear" data-act="cf-birth-clear" aria-label="생년월일 비우기"' + (m.birthDate ? '' : ' hidden') + '>비우기</button>' +
        '</div>' +
        '<div class="cf-age-live" role="status"><span class="cf-age-dot" aria-hidden="true">🍼</span><span id="cfAgePreview">' + esc(age.preview) + '</span></div>' +
        '<p class="cf-hint">태어난 날짜를 넣으면 <b>생후 일수 · 예방접종 · 검진 · 이유식 D-day · 성장컷 D+</b>가 실제 날짜에 맞춰 바로 바뀌어요. 아직 태어나지 않았다면 출생 예정일을 넣어 주세요.</p></div>' +
      '<div class="cf-field"><span class="cf-label">월령 단계 <em class="cf-auto" id="cfStageAuto"' + (age.rec && age.rec === m.stage ? '' : ' hidden') + '>생년월일 자동 추천</em></span>' +
        '<div class="cf-chips" role="group" aria-label="월령 단계">' + stages.map(function (s) {
          return '<button type="button" class="cf-chip" data-act="cf-stage" data-stage="' + s.id + '" aria-pressed="' + (m.stage === s.id) + '">' + esc(s.label) + '</button>';
        }).join('') + '</div>' +
        '<p class="cf-hint" id="cfStageHint"></p></div>' +
      '<div class="cf-field"><span class="cf-label">성별</span>' +
        '<div class="cf-chips" role="group" aria-label="성별">' + CHILD_GENDERS.map(function (g) {
          return '<button type="button" class="cf-chip" data-act="cf-gender" data-gender="' + g.id + '" aria-pressed="' + (m.gender === g.id) + '">' + esc(g.label) + '</button>';
        }).join('') + '</div></div>' +
      '<div class="cf-field"><span class="cf-label">수유 방식</span>' +
        '<div class="cf-chips" role="group" aria-label="수유 방식">' + CHILD_FEEDINGS.map(function (f) {
          return '<button type="button" class="cf-chip" data-act="cf-feeding" data-feeding="' + f.id + '" aria-pressed="' + (m.feeding === f.id) + '">' + esc(f.label) + '</button>';
        }).join('') + '</div>' +
        '<p class="cf-hint">모유·분유를 고르면 수유·수면 기록의 ⚙️ 버튼 맞춤에서 안 쓰는 버튼을 자동으로 맞춰 드려요 · 언제든 다시 바꿀 수 있어요.</p></div>' +
      '<div class="cf-field"><span class="cf-label">대표 아이콘</span>' +
        '<div class="cf-emoji-row" role="group" aria-label="대표 아이콘">' + CHILD_EMOJIS.map(function (em) {
          return '<button type="button" class="cf-emoji" data-act="cf-emoji" data-emoji="' + em + '" aria-pressed="' + (!m.photo && m.emoji === em) + '" aria-label="' + em + ' 아이콘">' + em + '</button>';
        }).join('') + '</div>' +
        (m.photo ? '<p class="cf-hint">지금은 사진이 아이콘 대신 보여요 · 아이콘을 누르면 사진 대신 그 아이콘으로 바뀌어요.</p>' : '') + '</div>' +
      '<div class="cf-field"><span class="cf-label">대표 컬러</span>' +
        '<div class="cf-swatches" role="group" aria-label="대표 컬러">' + CHILD_COLORS.map(function (co) {
          return '<button type="button" class="cf-swatch" data-act="cf-color" data-color="' + co + '" style="--sw:' + co + '" aria-pressed="' + (m.color === co) + '" aria-label="대표 컬러 ' + co + '"></button>';
        }).join('') + '</div></div>' +
      '<div class="cf-actions">' +
        (canDelete ? '<button type="button" class="btn btn-sm cf-danger" data-act="cf-delete">' + (m.confirmDelete ? '정말 지울까요?' : '이 아이 지우기') + '</button>' : '') +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="cf-cancel">취소</button>' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="cf-save">' + (m.mode === 'edit' ? '저장' : '추가하기') + '</button>' +
      '</div>' +
      (onlyOne ? '<p class="cf-hint cf-single-hint">아이가 한 명일 때는 지우지 않고 편집만 할 수 있어요 · 이름·생년월일·사진·아이콘은 자유롭게 바꿀 수 있어요.</p>' : '') +
      (m.mode === 'edit' ? '<div class="cf-reset-all-row" role="group" aria-label="모든 탭 기록 초기화">' +
        '<b class="cf-reset-all-title">🌱 내 아이로 새로 시작하기 · 모든 기록 0으로</b>' +
        '<p class="cf-reset-all-desc">모든 아이의 8개 탭 기록(수유·수면 · 기저귀 · 병원·체온 · 필수예방접종 · 이유식 · 성장컷 · 영유아·치아검진 · 사운드&동화)을 한 번에 0으로 비워요. 이름 · 생년월일 · D-day · 설정은 그대로 남아요.</p>' +
        '<button type="button" class="cf-reset-all-btn' + (m.confirmResetAll ? ' is-armed' : '') + '" data-act="cf-reset-all">' + (m.confirmResetAll ? '한 번 더 누르면 모든 아이 · 8개 탭 기록을 전부 비워요' : '모든 탭 기록 0으로 비우기 (내 아이로 재설정)') + '</button>' +
        (m.confirmResetAll ? '<button type="button" class="cf-reset-all-cancel" data-act="cf-reset-all-cancel">취소</button>' : '') +
      '</div>' : '') +
      (m.mode === 'edit' ? '<div class="cf-reset-row"><p class="cf-reset-hint">아이 재설정 — 이름 · 생년월일 · 사진을 <b>신생아 · 돌쟁이</b> 기본 세팅으로 되돌리고, 8개 탭 모든 기록도 0으로 비워요.</p>' +
        '<button type="button" class="cf-reset-btn' + (m.confirmReset ? ' is-armed' : '') + '" data-act="cf-reset-samples">' + (m.confirmReset ? '한 번 더 누르면 기본 세팅으로 되돌리고 모든 기록을 비워요' : '기본 세팅(신생아 · 돌쟁이)으로 되돌리기') + '</button></div>' : '') +
      '';
    updateChildModalLive();
  }

  /* =========================================================
     Split-screen panel rendering
     ========================================================= */
  function getQa(widget, stage) {
    const set = QA[widget];
    if (!set) return [];
    return set[stage] || set.both || (stage === 'toddler' ? set.solids : null) || [];
  }

  function qaHtml(widget, stage) {
    const list = getQa(widget, stage);
    const activeIdx = (activeQ && activeQ.widget === widget) ? activeQ.idx : -1;
    return '<div class="qa-block">' +
      '<h3 class="qa-title">바로 물어보기</h3>' +
      '<div class="qa-chips">' + list.map(function (q, i) {
        return '<button type="button" class="qa-chip" data-act="qa" data-q="' + i + '" aria-expanded="' + (i === activeIdx) + '">' + esc(q.q) + '</button>';
      }).join('') + '</div>' +
      (activeIdx >= 0 && list[activeIdx] ? '<div class="qa-answer" role="region"><b>' + esc(list[activeIdx].q) + '</b><p>' + esc(list[activeIdx].a) + '</p></div>' : '') +
      '</div>';
  }

  function disclaimerHtml() {
    return '<p class="disclaimer">' + esc(DISCLAIMER) + '</p>';
  }

  /* ---------- Feed action ---------- */
  function buildFeedAction(stage, day, now) {
    const running = day.sleeping;
    const hid = feedHidden();
    const draft = feedDraftState();
    const shown = function (k) { return hid.indexOf(k) < 0; };
    const items = day.logs.filter(function (l) { return l.type === 'formula' || l.type === 'breast' || l.type === 'pump' || l.type === 'sleep'; })
      .slice().sort(function (a, b) { return b.at - a.at; });
    const rows = items.map(function (l) {
      let ic = 'i-bottle', cls = '', label = '', note = '';
      if (l.type === 'formula') { label = '분유 ' + (l.amount || 0) + 'ml'; note = l.note || ''; }
      else if (l.type === 'breast') { ic = 'i-heart'; cls = ' is-heart'; label = '모유 수유' + (l.mins ? ' · ' + l.mins + '분' : ''); note = l.note || ''; }
      else if (l.type === 'pump') { ic = 'i-bottle'; label = '유축 ' + (l.amount || 0) + 'ml'; note = l.note || ''; }
      else { ic = 'i-moon'; cls = ' is-moon'; label = '수면 · ' + fmtDur(Math.max(1, (l.end - l.at) / 60000)); note = fmtTime(l.at) + ' ~ ' + fmtTime(l.end); }
      const sub = l.base ? (note ? note + ' · 기본 예시 기록' : '기본 예시 기록') : (l.voice ? (note ? note + ' · 말로 기록' : '말로 기록') : (note ? note + ' · 내가 기록' : '내가 기록'));
      const right = l.base
        ? '<span class="base-tag">예시</span>'
        : '<button type="button" class="tl-del" data-act="del-log" data-id="' + esc(l.id) + '" aria-label="' + fmtTime(l.at) + ' ' + esc(label) + ' 기록 삭제"><svg class="ic" aria-hidden="true"><use href="#i-x"></use></svg></button>';
      return '<li class="tl-item">' +
        '<span class="tl-time">' + fmtTime(l.at) + '</span>' +
        '<svg class="ic tl-ic' + cls + '" aria-hidden="true"><use href="#' + ic + '"></use></svg>' +
        '<span class="tl-main"><b>' + esc(label) + '</b><span>' + esc(sub) + '</span></span>' +
        right + '</li>';
    }).join('');

    const btns = [];
    if (shown('formula')) btns.push('<button type="button" class="btn btn-primary btn-xl span2" data-act="log-formula"><svg class="ic" aria-hidden="true"><use href="#i-bottle"></use></svg>분유 +120ml</button>');
    if (shown('breast')) btns.push('<button type="button" class="btn btn-soft" data-act="log-breast"><svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg>모유 기록</button>');
    if (shown('pump')) btns.push('<button type="button" class="btn btn-soft" data-act="log-pump"><svg class="ic" aria-hidden="true"><use href="#i-bottle"></use></svg>유축 +80ml</button>');
    if (shown('sleep')) btns.push('<button type="button" class="btn ' + (running ? 'btn-running' : 'btn-soft') + '" data-act="toggle-sleep"><svg class="ic" aria-hidden="true"><use href="#i-moon"></use></svg>' +
      (running ? '수면 종료 · <span data-sleep-elapsed>' + fmtTimer(now - day.sleepStart) + '</span>' : '수면 시작') + '</button>');
    if (shown('pee')) btns.push('<button type="button" class="btn btn-soft" data-act="log-pee"><svg class="ic" aria-hidden="true"><use href="#i-droplet"></use></svg>소변</button>');
    if (shown('poop')) btns.push('<button type="button" class="btn btn-soft" data-act="log-poop"><svg class="ic" aria-hidden="true"><use href="#i-diaper"></use></svg>대변</button>');

    const fitChips = FEED_BTN_DEFS.map(function (d) {
      const on = shown(d.key);
      return '<button type="button" class="fit-chip" data-act="feed-fit-key" data-key="' + d.key + '" aria-pressed="' + on + '">' + esc(d.label) + '</button>';
    }).join('');
    const hiddenNames = FEED_BTN_DEFS.filter(function (d) { return !shown(d.key); }).map(function (d) { return d.label; });
    const fitSummary = hiddenNames.length ? '숨김: ' + hiddenNames.join(' · ') : '6개 버튼 모두 보여요';

    const directRows = [];
    if (shown('formula')) directRows.push(
      '<div class="direct-row" data-direct-row="formula">' +
        '<span class="direct-label">분유</span>' +
        '<span class="direct-field"><input class="direct-input" id="feedMlInput" data-feed-field="ml" type="number" inputmode="numeric" min="10" max="400" step="5" value="' + esc(draft.ml) + '" aria-label="분유 양 ml"><span class="direct-unit">ml</span></span>' +
        '<button type="button" class="btn btn-primary btn-sm direct-btn" data-act="log-formula-direct">기록</button>' +
      '</div>');
    if (shown('breast')) directRows.push(
      '<div class="direct-row" data-direct-row="breast">' +
        '<span class="direct-label">모유</span>' +
        '<span class="direct-field"><input class="direct-input" id="feedBreastInput" data-feed-field="breast" type="number" inputmode="numeric" min="1" max="120" step="1" value="' + esc(draft.breast) + '" aria-label="모유 수유 시간 분"><span class="direct-unit">분</span></span>' +
        '<button type="button" class="btn btn-primary btn-sm direct-btn" data-act="log-breast-direct">기록</button>' +
      '</div>');
    if (shown('pump')) directRows.push(
      '<div class="direct-row" data-direct-row="pump">' +
        '<span class="direct-label">유축</span>' +
        '<span class="direct-field"><input class="direct-input" id="feedPumpInput" data-feed-field="pump" type="number" inputmode="numeric" min="10" max="300" step="5" value="' + esc(draft.pump) + '" aria-label="유축 양 ml"><span class="direct-unit">ml</span></span>' +
        '<button type="button" class="btn btn-primary btn-sm direct-btn" data-act="log-pump-direct">기록</button>' +
      '</div>');
    if (shown('sleep')) directRows.push(
      '<div class="direct-row" data-direct-row="sleep">' +
        '<span class="direct-label">수면</span>' +
        '<span class="direct-field"><input class="direct-input" id="feedSleepMinInput" data-feed-field="sleepMin" type="number" inputmode="numeric" min="5" max="720" step="5" value="' + esc(draft.sleepMin) + '" aria-label="수면 시간 분"><span class="direct-unit">분</span></span>' +
        '<input class="direct-time" id="feedSleepStart" data-feed-field="sleepStart" type="time" value="' + esc(draft.sleepStart) + '" aria-label="잠든 시각 · 비우면 지금부터">' +
        '<button type="button" class="btn btn-primary btn-sm direct-btn" data-act="log-sleep-direct">기록</button>' +
      '</div>');

    return feedTimerCardHtml(now) +
      '<div class="stat-row">' +
        '<div class="stat"><b>' + day.totalMl + '<small>ml</small></b><span>오늘 분유</span></div>' +
        '<div class="stat"><b>' + day.breastCount + '<small>회</small></b><span>모유</span></div>' +
        '<div class="stat"><b>' + fmtDur(day.sleepMin) + '</b><span>오늘 수면</span></div>' +
      '</div>' +
      yesterdayPillHtml(stage, day, now) +
      lastStripHtml(day, now) +
      feedCopyLastHtml(items, now) +
      dayTimelineCardHtml(stage, day, now) +
      '<div class="voice-row">' +
        '<button type="button" class="btn btn-soft btn-block voice-btn" data-act="voice-open" aria-label="말로 기록 · 예: 분유 140ml"><svg class="ic" aria-hidden="true"><use href="#i-mic"></use></svg>말로 기록<span class="voice-btn-hint">“분유 140ml” 한마디면 끝</span></button>' +
      '</div>' +
      '<div class="fit-bar">' +
        '<button type="button" class="fit-btn' + (feedFitOpen ? ' is-open' : '') + '" data-act="feed-fit-toggle" aria-expanded="' + feedFitOpen + '" aria-controls="feedFitPanel">⚙️ 버튼 맞춤</button>' +
        '<span class="fit-summary">' + esc(fitSummary) + '</span>' +
      '</div>' +
      (feedFitOpen
        ? '<div class="fit-panel" id="feedFitPanel" role="group" aria-label="수유·수면 기록 버튼 맞춤">' +
            '<p class="fit-head">안 쓰는 버튼은 꺼 두면 기록 화면이 깔끔해져요 · 설정은 이 기기에 저장돼요</p>' +
            '<div class="fit-chips">' + fitChips + '</div>' +
            '<div class="fit-actions"><button type="button" class="btn btn-soft btn-sm" data-act="feed-fit-all">모두 보이기</button><button type="button" class="btn btn-primary btn-sm" data-act="feed-fit-done">맞춤 완료</button></div>' +
          '</div>'
        : '') +
      '<div class="action-grid">' + (btns.length ? btns.join('') : '<p class="empty span2">보이는 버튼이 없어요 · ⚙️ 버튼 맞춤에서 다시 켜 주세요</p>') + '</div>' +
      '<div class="direct-card">' +
        '<div class="direct-head"><b>✏️ 직접 입력</b><span>' + (day.pumpCount > 0 ? '오늘 유축 ' + day.pumpMl + 'ml · ' + day.pumpCount + '회' : '원하는 양·시간을 숫자로 적어 기록해요') + '</span></div>' +
        (directRows.length ? directRows.join('') : '<p class="fine">직접 입력할 버튼이 숨겨져 있어요 · ⚙️ 버튼 맞춤에서 켜 주세요</p>') +
      '</div>' +
      '<h3 class="sect-title">오늘 기록 <span>' + items.length + '개 · 새 기록은 맨 위에</span></h3>' +
      (rows ? '<ul class="timeline">' + rows + '</ul>' : '<p class="empty">아직 오늘 기록이 없어요. 위 버튼을 눌러 첫 기록을 남겨 보세요.</p>');
  }

  function buildFeedGuide(stage, day, now) {
    const elapsedH = Math.max(1, (now - startOfToday(now)) / 3600000);
    const pace = Math.round((day.totalMl / elapsedH * 24) / 10) * 10;
    let title, line, assess, sinceMsg;
    const sinceMs = day.lastMilk != null ? now - day.lastMilk : null;
    const sinceH = sinceMs != null ? sinceMs / 3600000 : null;
    if (stage === 'newborn') {
      title = '6주 아기 수유 리듬';
      line = '생후 6주 아기는 보통 3~3.5시간 간격으로 수유해요. 하루 6~8회, 400~700ml가 대략적인 범위예요.';
      if (day.totalMl === 0) assess = '오늘 아직 수유 기록이 없어요. 첫 수유를 기록하면 양을 함께 살펴볼게요.';
      else if (elapsedH < 8) assess = '오늘 지금까지 ' + day.totalMl + 'ml를 먹었어요. 아직 오전이라 하루가 더 지나야 적정 범위인지 알 수 있어요.';
      else if (pace < 350) assess = '지금 페이스면 하루 약 ' + pace + 'ml로 조금 적어 보여요. 아이가 배고파 보이면 한 번 더 챙겨 주세요.';
      else if (pace <= 780) assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 적정 범위예요.';
      else assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 넉넉한 편이에요. 토하거나 불편해하면 간격을 조금 늘려 보세요.';
      if (sinceH == null) sinceMsg = '첫 수유를 기록하면 다음 수유 시간을 알려드려요.';
      else if (sinceH < 2.5) sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 다음 수유까지 30분~1시간 여유가 있어요.';
      else if (sinceH <= 3.5) sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 곧 수유할 시간이에요.';
      else sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 3시간 반이 넘었어요. 배고파할 수 있으니 챙겨 주세요.';
    } else if (stage === 'toddler') {
      title = '13개월 식사·수면 리듬';
      line = '13개월 아기는 하루 3끼 식사 + 우유·분유 2~3회(약 400~500ml)가 흔해요. 식사는 20분 안에 마치고 물을 조금씩 곁들여요.';
      if (day.totalMl === 0) assess = '오늘 아직 우유·분유 기록이 없어요. 첫 수유를 기록하면 양을 함께 살펴볼게요.';
      else if (elapsedH < 8) assess = '오늘 지금까지 ' + day.totalMl + 'ml를 마셨어요. 하루가 더 지나야 적정 범위인지 알 수 있어요.';
      else if (pace < 300) assess = '지금 페이스면 하루 약 ' + pace + 'ml로 조금 적어 보여요. 식사량과 함께 살펴봐요.';
      else if (pace <= 600) assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 적정 범위예요.';
      else assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 넉넉한 편이에요. 낮 식사 양을 조절해 보세요.';
      if (sinceH == null) sinceMsg = '첫 수유를 기록하면 다음 시간을 알려드려요.';
      else if (sinceH < 3) sinceMsg = '마지막 우유 후 ' + fmtElapsed(sinceMs) + ' — 여유 있어요.';
      else if (sinceH <= 5) sinceMsg = '마지막 우유 후 ' + fmtElapsed(sinceMs) + ' — 곧 다음 식사·우유 시간이에요.';
      else sinceMsg = '마지막 우유 후 ' + fmtElapsed(sinceMs) + ' — 간식이나 물을 조금 챙겨 주세요.';
    } else {
      title = '6개월 수유·수면 리듬';
      line = '생후 6개월은 이유식 1~2회를 시작하는 시기예요. 분유·모유는 하루 3~4회, 500~700ml를 유지해요.';
      if (day.totalMl === 0) assess = '오늘 아직 분유 기록이 없어요. 첫 수유를 기록하면 양을 함께 살펴볼게요.';
      else if (elapsedH < 8) assess = '오늘 지금까지 ' + day.totalMl + 'ml를 먹었어요. 아직 오전이라 하루가 더 지나야 적정 범위인지 알 수 있어요.';
      else if (pace < 450) assess = '지금 페이스면 하루 약 ' + pace + 'ml로 조금 적어 보여요. 이유식 양과 함께 살펴봐요.';
      else if (pace <= 820) assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 적정 범위예요.';
      else assess = '오늘 ' + day.totalMl + 'ml — 지금 페이스면 하루 약 ' + pace + 'ml로 넉넉한 편이에요. 이유식 양을 조절해 보세요.';
      if (sinceH == null) sinceMsg = '첫 수유를 기록하면 다음 수유 시간을 알려드려요.';
      else if (sinceH < 3) sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 다음 수유까지 여유가 있어요.';
      else if (sinceH <= 4.5) sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 다음 수유 시간이 다가와요.';
      else sinceMsg = '마지막 수유 후 ' + fmtElapsed(sinceMs) + ' — 배고파할 수 있어요.';
    }
    const sleepMsg = (stage === 'newborn'
      ? '수면: 6주 아기는 하루 14~17시간 자요.'
      : (stage === 'toddler' ? '수면: 13개월 아기는 하루 11~14시간(낮잠 1~2회)이 흔해요.' : '수면: 6개월 아기는 하루 12~16시간(낮잠 2~3회)이 흔해요.')) +
      ' 오늘 ' + fmtDur(day.sleepMin) + ' 잤어요.' + (day.sleeping ? ' 지금 수면 중이에요.' : '');

    const alertClass = (stage === 'newborn' && sinceH != null && sinceH > 3.5) ? ' is-warn' : '';
    return goldenCardHtml(stage, day, now) +
      '<div class="ai-card' + alertClass + '">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>' + esc(title) + '</b></div>' +
        '<p>' + esc(line) + '</p>' +
        '<p><strong>' + esc(assess) + '</strong></p>' +
        '<p>' + esc(sinceMsg) + '</p>' +
      '</div>' +
      nightHintHtml() +
      '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-moon"></use></svg><span>' + esc(sleepMsg) + '</span></div>';
  }

  /* =========================================================
     🩺 사진 상태 점검 — 배변(대변) · 병원·체온(피부 발진)
     ========================================================= */
  const MED_WARN_HEAD = '⚕️ 주의:';
  const MED_WARN_BODY = '이 점검 결과는 육아 참고용 안내이며 의학적 진단이 아닙니다. 아이의 정확한 상태 확인과 치료는 반드시 소아청소년과 의사의 직접 진료를 받으셔야 가장 정확합니다.';
  function medWarnHtml() {
    return '<div class="med-warn" role="note"><p><strong>' + MED_WARN_HEAD + '</strong> ' + esc(MED_WARN_BODY) + '</p></div>';
  }

  const STOOL_CHECK = {
    key: 'stool', inputId: 'stoolPhotoInput', clearAct: 'stool-clear', chipAct: 'stool-chip', chipAttr: 'scheck',
    title: '대변 사진 상태 점검',
    sub: '사진을 올리고 눈으로 본 상태를 함께 골라 보세요',
    uploadLabel: '대변 사진 올리기',
    uploadHint: '기저귀에 싼 대변을 찍어 올려 주세요',
    previewAlt: '올린 대변 사진 미리보기',
    chipsLabel: '눈으로 본 대변 상태 (여러 개 고를 수 있어요)',
    resultAria: '대변 사진 상태 점검 결과',
    resultPrefix: '점검 결과',
    careTitle: '집에서 볼 수 있는 케어 팁',
    redTitle: '소아과 즉시 진료가 필요한 위험 신호',
    sampleMap: { yellow: 'golden', brown: 'golden', green: 'green', red: 'blood', dark: 'blood', white: 'white' },
    chips: [
      {
        id: 'golden', label: '황금/겨자색', level: 'ok',
        title: '황금·겨자색 — 정상 범위로 보여요',
        desc: '모유수유 아기에게 흔한 노란 황금빛·겨자색 변은 정상 범위예요. 묽기와 횟수가 평소와 비슷하고 아이가 잘 먹고 잘 자면 크게 걱정하지 않아도 돼요.',
        care: [
          '변 색은 모유·분유·이유식에 따라 조금씩 달라져요. 작은 알갱이가 섞여도 정상이에요.',
          '평소와 비교해 횟수·묽기·냄새가 달라졌는지 함께 살펴봐요.',
          '피부가 붉어지지 않게 기저귀는 자주 갈아 주세요.'
        ],
        red: []
      },
      {
        id: 'green', label: '녹변', level: 'warn',
        title: '녹변 — 대부분 괜찮아요',
        desc: '철분이 든 분유, 녹황색 이유식, 장이 빨리 비워질 때 녹색 변을 볼 수 있어요. 아이가 잘 먹고 컨디션이 좋으면 크게 걱정하지 않아도 돼요.',
        care: [
          '최근 먹인 분유·이유식·철분제를 바꿨는지 떠올려 보세요.',
          '묽은 녹변이 잦거나 냄새가 심하면 수분 섭취와 횟수를 함께 확인해요.',
          '녹변 자체보다 아이의 컨디션과 소변량을 보는 게 중요해요.'
        ],
        red: ['녹색 점액변이 계속되거나 피가 섞이면 소아과 진료']
      },
      {
        id: 'watery', label: '묽은변/물설사', level: 'warn',
        title: '묽은변·물설사 — 수분 보충을 먼저 챙겨요',
        desc: '변에 물이 배어 나오거나 하루 여러 번 묽은 변을 보면 수분이 빠르게 부족해질 수 있어요. 모유·분유는 평소대로 자주 먹이고, 소변 횟수와 기저귀 무게를 함께 확인해 주세요.',
        care: [
          '소아과 안내에 따라 경구수액(ORS)을 조금씩 자주 먹여요.',
          '기저귀를 자주 갈고 엉덩이는 물로 씻어 잘 말려요.',
          '설사 중에는 새 음식·과일주스·단 음료는 피해요.'
        ],
        red: ['하루 6~8회 이상 물설사가 잦거나 6~8시간 이상 소변이 없으면 즉시 진료']
      },
      {
        id: 'mucus', label: '점액변', level: 'warn',
        title: '점액변 — 조금은 흔할 수 있어요',
        desc: '변 표면에 맑은 젤리 같은 점액이 조금 묻어 나오는 건 장 점막이 정상적으로 분비하는 것일 수 있어요. 이유식 시작기나 콧물·묽은 변과 함께일 때도 흔해요.',
        care: [
          '점액의 양과 색(맑음·노랑·피)을 사진으로 남겨 두세요.',
          '새로 시작한 음식이 있으면 잠시 멈추고 지켜봐요.',
          '묽은 변·열이 함께 있으면 수분을 자주 챙겨요.'
        ],
        red: ['점액에 피가 섞이거나 2~3일 넘게 계속되고 보채면 소아과 진료']
      },
      {
        id: 'white', label: '흰색/회백색', level: 'alert',
        title: '흰색·회백색 변 — 바로 소아과 진료가 필요해요',
        desc: '흰색·회백색(분필색) 변은 담즙이 장으로 나오지 못하는 드물지만 심각한 원인일 수 있어요. 기다리지 말고 오늘 바로 소아청소년과에 보여 주세요.',
        care: [
          '흰 변이 나온 기저귀(또는 사진)를 챙겨 병원에 가져가요.',
          '소변 색이 진한 노란색·갈색인지, 피부나 눈 흰자위가 노래 보이는지 함께 확인해요.'
        ],
        red: ['흰색·회백색 변은 원인이 확인될 때까지 바로 소아과·응급실 진료']
      },
      {
        id: 'blood', label: '검정/혈변', level: 'alert',
        title: '검정·혈변 — 피가 섞였을 수 있어요',
        desc: '신생아 태변 시기를 지났는데 새까만 변이 나오거나, 붉은 피·선홍색 점이 섞인 변은 위장관 출혈일 수 있어요. 기저귀를 사진으로 찍어 두고 바로 소아청소년과에 보여 주세요.',
        care: [
          '해당 기저귀를 싸 들고 병원에 가요. 사진도 함께 보여 주세요.',
          '아이가 창백하거나 보채고 축 처지면 응급실로 바로 가요.'
        ],
        red: ['검정변·혈변은 즉시 소아과 진료 (창백·축 처짐이면 응급실)']
      }
    ],
    alwaysRed: [
      '회백색·흰색 변, 검정색 변(신생아 태변 제외), 붉은 피가 섞인 변',
      '잦은 물설사와 함께 6~8시간 이상 소변이 없거나 입이 마르고 축 처짐',
      '24시간 넘게 소변이 없거나, 토하면서 잘 못 먹고 보챔'
    ]
  };

  const RASH_CHECK = {
    key: 'rash', inputId: 'rashPhotoInput', clearAct: 'rash-clear', chipAct: 'rash-chip', chipAttr: 'rcheck',
    title: '피부 발진 사진 점검',
    sub: '사진을 올리고 부위와 양상을 함께 골라 보세요',
    uploadLabel: '피부 발진 사진 올리기',
    uploadHint: '발진 부위를 또렷하게 찍어 올려 주세요',
    previewAlt: '올린 피부 발진 사진 미리보기',
    chipsLabel: '발진 부위·양상 (여러 개 고를 수 있어요)',
    resultAria: '피부 발진 사진 점검 결과',
    resultPrefix: '점검 결과',
    careTitle: '보습·통풍 케어 팁',
    redTitle: '즉시 병원·응급실 방문이 필요한 신호',
    sampleMap: {},
    chips: [
      {
        id: 'face', label: '얼굴·볼 태열', level: 'warn',
        title: '얼굴·볼 태열 — 보습과 통풍부터 챙겨요',
        desc: '생후 몇 주~몇 달 아기 볼과 이마에 붉고 거친 발진이 흔해요. 흔히 태열이라 부르며 피부 장벽이 자리를 잡으면서 점차 좋아지는 경우가 많아요.',
        care: [
          '세안 후 3분 안에 무향 보습제를 듬뿍 발라 주세요.',
          '방 온도 20~22°C·습도 50~60%를 유지하고 땀이 나지 않게 해 주세요.',
          '목욕은 미지근한 물로 짧게, 수건으로 두드리듯 물기를 닦아요.',
          '손톱을 짧게 깎아 긁지 않게 해 주세요.'
        ],
        red: ['진물·노란 딱지가 앉거나, 2주 넘게 번지고 아이가 밤에 못 잘 만큼 가려워하면 소아과·피부과 진료']
      },
      {
        id: 'diaper', label: '기저귀 부위', level: 'warn',
        title: '기저귀 부위 발진 — 자주 갈고 잘 말려요',
        desc: '기저귀가 닿는 부위가 붉고 매끈해지는 기저귀 발진은 젖은 기저귀와 마찰로 흔하게 생겨요. 기저귀를 자주 갈고 물로 씻어 잘 말려 주세요.',
        care: [
          '2~3시간마다 자주 갈고, 대변은 바로 갈아요.',
          '물티슈 대신 미지근한 물로 씻기고 두드려 말려요.',
          '산화아연 성분 보호 크림을 두껍게 발라 주세요.',
          '기저귀를 잠시 풀어 공기가 통하게 해 주세요.'
        ],
        red: ['물집·노란 딱지·진물, 고름이 생기거나 3일 넘게 계속되고 아파하면 소아과 진료']
      },
      {
        id: 'spots', label: '붉은 반점·두드러기', level: 'warn',
        title: '붉은 반점·두드러기 — 모양과 번짐을 살펴요',
        desc: '새 음식·새 옷·세제·열·땀 등에 의해 생길 수 있어요. 두드러기는 모기물처럼 부풀어 오르다 사라지기도 해요. 같은 곳을 하루 한 번씩 같은 각도로 사진을 찍어 두면 변화를 보여 주기 좋아요.',
        care: [
          '최근 새로 먹인 음식·새 옷·세제를 떠올려 적어 두고 일단 피해요.',
          '시원하게 해 주고 긁지 않게 해요.',
          '사진을 찍어 번지는 범위와 시간을 비교해요.'
        ],
        red: ['짧은 시간에 온몸으로 빠르게 번지거나 입술·눈꺼풀·혀가 붓고 숨이 가쁘면 즉시 119 응급실']
      },
      {
        id: 'blister', label: '물집·진물', level: 'alert',
        title: '물집·진물 — 병원 상담이 필요해요',
        desc: '물집, 노란 딱지, 진물은 세균·바이러스 감염이나 습진이 덧났을 수 있어요. 터뜨리지 말고 소아청소년과·피부과에 보여 주세요.',
        care: [
          '물집을 터뜨리지 말고, 진물이 옷에 묻으면 자주 갈아요.',
          '손을 씻고 부위를 만지지 않게 해요.',
          '목욕·세제 자극을 줄이고 긁지 않게 해 주세요.'
        ],
        red: ['물집·진물·고름이 생기거나 번지면 소아과·피부과 진료']
      },
      {
        id: 'fever', label: '38도 이상 발열 동반', level: 'alert',
        title: '발열 동반 — 생후 3개월 미만은 즉시 진료',
        desc: '발진과 발열이 함께 있으면 단순 태열이 아닐 수 있어요. 생후 3개월 미만 아기는 38.0°C 이상이면 지체 없이 소아과·응급실로 가야 해요.',
        care: [
          '체온과 발진이 생긴 시각을 적어 두세요.',
          '수분을 조금씩 자주 먹여요.',
          '해열제는 소아과 안내대로 먹여요.'
        ],
        red: ['생후 3개월 미만은 38.0°C 이상이면 즉시 응급실']
      }
    ],
    alwaysRed: [
      '입술·혀·눈꺼풀·목이 붓고 숨이 가쁘거나 쌕쌕거림 (즉시 119)',
      '빠르게 온몸으로 번지는 두드러기·반점',
      '고름·물집·진물이 번지거나 통증이 심함',
      '38도 이상 발열 동반 (특히 생후 3개월 미만은 즉시)',
      '축 처지고 잘 안 깨거나 경련·멍한 상태'
    ]
  };

  function rgbHex(r, g, b) {
    function h2(n) { const s = Math.max(0, Math.min(255, Math.round(n))).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + h2(r) + h2(g) + h2(b);
  }
  function rgbHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = 60 * (((g - b) / d) % 6);
      else if (mx === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return { h: h, s: mx ? d / mx : 0, v: mx };
  }

  /* 사진의 가운데 영역에서 대표 색감을 샘플링한다 — 참고용 보조 */
  function samplePhotoColor(dataUrl) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onerror = function () { resolve(null); };
      img.onload = function () {
        try {
          const c = document.createElement('canvas');
          const sw = Math.min(64, img.naturalWidth || img.width || 64);
          const sh = Math.min(64, img.naturalHeight || img.height || 64);
          c.width = sw; c.height = sh;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, sw, sh);
          const d = ctx.getImageData(0, 0, sw, sh).data;
          const x0 = Math.floor(sw * 0.2), x1 = Math.ceil(sw * 0.8);
          const y0 = Math.floor(sh * 0.2), y1 = Math.ceil(sh * 0.8);
          let r = 0, g = 0, b = 0, n = 0, whiteCount = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * sw + x) * 4;
              if (d[i + 3] < 128) continue;
              const pr = d[i], pg = d[i + 1], pb = d[i + 2];
              const mx = Math.max(pr, pg, pb), mn = Math.min(pr, pg, pb);
              const v = mx / 255, s = mx ? (mx - mn) / mx : 0;
              if (s < 0.06 && v > 0.94) continue; // 기저귀·배경 하이라이트 제외
              r += pr; g += pg; b += pb; n++;
              if (s < 0.10 && v > 0.78) whiteCount++;
            }
          }
          if (!n) { resolve({ hex: '#E9E4DA', label: '색감을 읽지 못했어요', kind: 'unknown' }); return; }
          const ar = r / n, ag = g / n, ab = b / n;
          const hex = rgbHex(ar, ag, ab);
          const hsv = rgbHsv(ar, ag, ab);
          let kind = 'other', label = '기타 색감';
          if (whiteCount / n > 0.72 && hsv.s < 0.16) { kind = 'white'; label = '흰색·회백색 계열'; }
          else if (hsv.v < 0.2) { kind = 'dark'; label = '검정·짙은색 계열'; }
          else if (hsv.s < 0.14 && hsv.v > 0.7) { kind = 'white'; label = '흰색·회백색 계열'; }
          else if ((hsv.h < 12 || hsv.h >= 340) && hsv.s > 0.3) { kind = 'red'; label = '붉은색 계열'; }
          else if (hsv.h >= 12 && hsv.h < 38) { if (hsv.v < 0.5) { kind = 'brown'; label = '갈색 계열'; } else { kind = 'yellow'; label = '노란·황금 계열'; } }
          else if (hsv.h >= 38 && hsv.h < 72) { kind = 'yellow'; label = '노란·황금 계열'; }
          else if (hsv.h >= 72 && hsv.h < 170) { kind = 'green'; label = '녹색 계열'; }
          else if (hsv.h >= 170 && hsv.h < 260) { kind = 'other'; label = '푸른·보라 계열'; }
          else if (hsv.v < 0.45) { kind = 'dark'; label = '검정·짙은색 계열'; }
          resolve({ hex: hex, label: label, kind: kind });
        } catch (e) { resolve(null); }
      };
      img.src = dataUrl;
    });
  }

  function checkTabsHtml(widget, active, logLabel, photoLabel) {
    function tab(id, label) {
      const on = active === id;
      return '<button type="button" class="check-tab' + (on ? ' is-active' : '') + '" role="tab" id="' + widget + 'Tab-' + id + '" aria-selected="' + on + '" data-act="' + widget + '-tab" data-tab="' + id + '">' + label + '</button>';
    }
    return '<div class="check-tabs" role="tablist" aria-label="' + (widget === 'diaper' ? '기저귀 패널 보기' : '병원·체온 패널 보기') + '">' +
        tab('log', logLabel) + tab('photo', photoLabel) +
      '</div>';
  }

  function checkPhotoHtml(cfg, st) {
    if (!st.photo) {
      return '<label class="btn btn-soft btn-block upload-btn check-upload" for="' + cfg.inputId + '">' +
          '<svg class="ic" aria-hidden="true"><use href="#i-camera"></use></svg>' + esc(cfg.uploadLabel) +
          '<span class="check-upload-hint">' + esc(cfg.uploadHint) + '</span>' +
        '</label>' +
        '<input type="file" id="' + cfg.inputId + '" class="sr-only" accept="image/*">';
    }
    const color = st.color;
    const sw = color && color.hex ? color.hex : '#E9E4DA';
    const label = color && color.label ? color.label : '색감을 읽지 못했어요';
    return '<div class="check-photo">' +
        '<div class="check-photo-frame"><img src="' + st.photo + '" alt="' + esc(cfg.previewAlt) + '"></div>' +
        '<div class="check-photo-info">' +
          '<div class="check-swatch-row"><span class="check-swatch" style="background:' + sw + '" aria-hidden="true"></span>' +
            '<div><b>사진 대표 색감</b><span>' + esc(label) + '</span></div></div>' +
          '<p class="check-photo-note">조명·배경에 따라 달라 보일 수 있어요 · 참고용 보조</p>' +
        '</div>' +
      '</div>' +
      '<div class="check-photo-btns">' +
        '<label class="btn btn-sm btn-soft" for="' + cfg.inputId + '">사진 다시 고르기</label>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="' + cfg.clearAct + '">지우기</button>' +
      '</div>' +
      '<input type="file" id="' + cfg.inputId + '" class="sr-only" accept="image/*">';
  }

  function checkChipsHtml(cfg, st) {
    const chips = cfg.chips.map(function (c) {
      const on = !!st.chips[c.id];
      return '<button type="button" class="check-chip level-' + c.level + '" data-act="' + cfg.chipAct + '" data-' + cfg.chipAttr + '="' + c.id + '" aria-pressed="' + on + '">' +
          (c.level === 'alert' ? '<span class="check-chip-flag" aria-hidden="true">⚠</span>' : '') +
          esc(c.label) +
        '</button>';
    }).join('');
    return '<div class="check-chips-block">' +
        '<div class="check-chips-label" id="' + cfg.key + 'ChipsLabel">' + esc(cfg.chipsLabel) + '</div>' +
        '<div class="check-chips" role="group" aria-labelledby="' + cfg.key + 'ChipsLabel">' + chips + '</div>' +
      '</div>';
  }

  function checkResultHtml(cfg, st) {
    const chosen = cfg.chips.filter(function (c) { return st.chips[c.id]; });
    const hasPhoto = !!st.photo;
    let entries = chosen.slice();
    let fromPhoto = false;
    if (!entries.length) {
      if (!hasPhoto) return '';
      const kind = st.color && st.color.kind;
      const mappedId = kind ? cfg.sampleMap[kind] : null;
      if (mappedId) {
        entries = cfg.chips.filter(function (c) { return c.id === mappedId; });
        fromPhoto = entries.length > 0;
      }
    }
    const rank = { ok: 0, warn: 1, alert: 2 };
    let level = 'info';
    if (entries.length) {
      level = entries.reduce(function (acc, c) { return rank[c.level] > rank[acc] ? c.level : acc; }, 'ok');
    }
    const care = [], red = [];
    function pushUnique(arr, item) { if (item && arr.indexOf(item) === -1) arr.push(item); }
    entries.forEach(function (c) { c.care.forEach(function (t) { pushUnique(care, t); }); });
    entries.forEach(function (c) { c.red.forEach(function (t) { pushUnique(red, t); }); });
    cfg.alwaysRed.forEach(function (t) { pushUnique(red, t); });

    const colorOk = st.color && st.color.hex && st.color.kind && st.color.kind !== 'unknown';
    const colorLine = colorOk
      ? '<p class="check-src"><span class="check-swatch check-swatch-sm" style="background:' + st.color.hex + '" aria-hidden="true"></span>사진 대표 색감: ' + esc(st.color.label || '') + ' (참고용 보조)</p>'
      : '';

    let head = '', intro = '';
    if (entries.length) {
      const labels = entries.map(function (c) { return c.label; }).join(' · ');
      const levelLabel = level === 'alert' ? '진료 필요 신호' : (level === 'warn' ? '주의 깊게 살펴보기' : '정상 범위 참고');
      head = '<div class="check-result-top"><span class="check-level level-' + level + '">' + levelLabel + '</span>' +
          '<b>' + esc(cfg.resultPrefix) + ' · ' + esc(labels) + '</b></div>';
      if (fromPhoto) {
        intro = '<p class="check-result-intro">사진 색감으로 본 참고 결과예요. 사진은 조명과 배경에 따라 달라 보일 수 있으니, 위 칩에서 눈으로 본 상태를 꼭 함께 확인해 주세요.</p>';
      } else if (chosen.length > 1) {
        intro = '<p class="check-result-intro">' + chosen.length + '가지 상태를 함께 골랐어요. 고른 상태를 모두 합쳐서 안내해 드려요.</p>';
      }
    } else {
      head = '<div class="check-result-top"><span class="check-level level-info">사진 참고 안내</span><b>사진을 불러왔어요 · 상태 칩을 골라 주세요</b></div>';
      intro = '<p class="check-result-intro">사진에서 대표 색감을 읽지 못했어요. 위 칩에서 눈으로 본 상태를 골라 주면 더 자세히 안내해 드려요.</p>';
    }

    const descHtml = entries.length
      ? '<div class="check-block check-desc"><h4>이런 상태로 보여요</h4><ul>' +
          entries.map(function (c) { return '<li><b>' + esc(c.title) + '</b><span>' + esc(c.desc) + '</span></li>'; }).join('') +
        '</ul></div>'
      : '';
    const careHtml = care.length
      ? '<div class="check-block check-care"><h4>🏠 ' + esc(cfg.careTitle) + '</h4><ul>' +
          care.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
        '</ul></div>'
      : '';
    const redHtml = '<div class="check-block check-red"><h4>🚨 ' + esc(cfg.redTitle) + '</h4><ul>' +
        red.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
      '</ul></div>';

    return '<div class="check-result is-' + level + '" id="checkResult" role="region" aria-live="polite" aria-label="' + esc(cfg.resultAria) + '">' +
        head + intro + descHtml + careHtml + redHtml + medWarnHtml() + colorLine +
      '</div>';
  }

  function buildCheckSectionHtml(cfg, st) {
    return '<section class="check-card" aria-labelledby="' + cfg.key + 'CheckTitle">' +
        '<div class="check-head">' +
          '<span class="check-head-ic" aria-hidden="true"><svg class="ic"><use href="#i-camera"></use></svg></span>' +
          '<div class="check-head-txt"><h3 id="' + cfg.key + 'CheckTitle">' + esc(cfg.title) + '</h3><p>' + esc(cfg.sub) + '</p></div>' +
        '</div>' +
        checkPhotoHtml(cfg, st) +
        medWarnHtml() +
        checkChipsHtml(cfg, st) +
        checkResultHtml(cfg, st) +
        '<p class="check-privacy">올린 사진은 서버에 저장·전송되지 않고 이 화면에서만 확인해요.</p>' +
      '</section>';
  }

  function resetCheckState() {
    stoolCheck = { photo: null, color: null, chips: {} };
    rashCheck = { photo: null, color: null, chips: {} };
    diaperTab = 'log';
    hospitalTab = 'log';
  }

  function scrollCheckResultIntoView() {
    const a = $('#paneAction');
    const r = $('#checkResult');
    if (!a || !r) return;
    const ar = a.getBoundingClientRect(), rr = r.getBoundingClientRect();
    if (rr.top > ar.bottom - 80 || rr.bottom < ar.top + 20) {
      a.scrollTop += (rr.top - ar.top) - 10;
    }
  }

  async function prepareCheckPhoto(file, kind) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) {
      toast('이미지 파일만 올릴 수 있어요');
      return;
    }
    const st = kind === 'stool' ? stoolCheck : rashCheck;
    try {
      const data = await resizeImageFile(file, 720, 0.82);
      const color = await samplePhotoColor(data);
      st.photo = data;
      st.color = color;
      const w = kind === 'stool' ? 'diaper' : 'hospital';
      if (openWidget === w) {
        renderPanel();
        scrollCheckResultIntoView();
      }
      toast(kind === 'stool'
        ? '대변 사진을 불러왔어요 · 색감과 상태를 함께 확인해 보세요'
        : '피부 발진 사진을 불러왔어요 · 부위와 양상을 함께 골라 보세요');
    } catch (err) {
      toast('사진을 불러오지 못했어요 · 다른 사진으로 다시 시도해 주세요');
    }
  }

  /* ---------- Diaper action ---------- */
  function buildDiaperAction(stage, day, now) {
    const tabs = checkTabsHtml('diaper', diaperTab, '📋 기저귀 기록', '📷 대변 사진 상태 점검');
    if (diaperTab === 'photo') return tabs + buildCheckSectionHtml(STOOL_CHECK, stoolCheck);
    const logs = day.logs.filter(function (l) { return l.type === 'diaper_pee' || l.type === 'diaper_poop'; })
      .slice().sort(function (a, b) { return b.at - a.at; });
    const rows = logs.map(function (l) {
      const isPoop = l.type === 'diaper_poop';
      const label = isPoop ? '대변 기저귀' : '소변 기저귀';
      const note = l.note ? l.note : '';
      const sub = l.base ? (note ? note + ' · 기본 예시 기록' : '기본 예시 기록') : (l.voice ? (note ? note + ' · 말로 기록' : '말로 기록') : (note ? note + ' · 내가 기록' : '내가 기록'));
      const right = l.base
        ? '<span class="base-tag">예시</span>'
        : '<button type="button" class="tl-del" data-act="del-log" data-id="' + esc(l.id) + '" aria-label="' + fmtTime(l.at) + ' ' + label + ' 기록 삭제"><svg class="ic" aria-hidden="true"><use href="#i-x"></use></svg></button>';
      return '<li class="tl-item">' +
        '<span class="tl-time">' + fmtTime(l.at) + '</span>' +
        '<svg class="ic tl-ic ' + (isPoop ? 'is-poop' : 'is-pee') + '" aria-hidden="true"><use href="#' + (isPoop ? 'i-diaper' : 'i-droplet') + '"></use></svg>' +
        '<span class="tl-main"><b>' + label + '</b><span>' + esc(sub) + '</span></span>' +
        right + '</li>';
    }).join('');

    return tabs + '<div class="stat-row">' +
        '<div class="stat"><b>' + day.pee + '<small>회</small></b><span>오늘 소변</span></div>' +
        '<div class="stat"><b>' + day.poop + '<small>회</small></b><span>오늘 대변</span></div>' +
        '<div class="stat"><b>' + day.diaperTotal + '<small>회</small></b><span>오늘 전체</span></div>' +
      '</div>' +
      lastStripHtml(day, now) +
      '<div class="note-pick"><span>대변 상태를 골라 두면 다음 대변 기록에 함께 남아요</span>' +
        '<div class="chip-row">' + ['묽음', '보통', '단단'].map(function (n) {
          return '<button type="button" class="mini-chip" data-act="stool-note" data-note="' + n + '" aria-pressed="' + (pendingStoolNote === n) + '">' + n + '</button>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="voice-row">' +
        '<button type="button" class="btn btn-soft btn-block voice-btn" data-act="voice-open" aria-label="말로 기록 · 예: 기저귀 쉬"><svg class="ic" aria-hidden="true"><use href="#i-mic"></use></svg>말로 기록<span class="voice-btn-hint">“기저귀 쉬” 한마디면 끝</span></button>' +
      '</div>' +
      '<div class="action-grid">' +
        '<button type="button" class="btn btn-primary btn-xl" data-act="log-pee"><svg class="ic" aria-hidden="true"><use href="#i-droplet"></use></svg>소변 기록</button>' +
        '<button type="button" class="btn btn-primary btn-xl" data-act="log-poop"><svg class="ic" aria-hidden="true"><use href="#i-diaper"></use></svg>대변 기록</button>' +
      '</div>' +
      '<h3 class="sect-title">오늘 기저귀 기록 <span>' + logs.length + '개</span></h3>' +
      (rows ? '<ul class="timeline">' + rows + '</ul>' : '<p class="empty">아직 오늘 기저귀 기록이 없어요. 위 버튼을 눌러 남겨 보세요.</p>');
  }

  function buildDiaperGuide(stage, day, now) {
    const elapsedH = Math.max(1, (now - startOfToday(now)) / 3600000);
    const pace = Math.round((day.diaperTotal / elapsedH * 24));
    let title, line, assess, poopLine;
    if (stage === 'newborn') {
      title = '6주 아기 기저귀 리듬';
      line = '생후 6주 아기는 하루 6~8번 기저귀를 갈아요. 소변이 하루 6회 이상이면 수분이 충분하다는 신호예요.';
      assess = day.diaperTotal === 0 ? '오늘 아직 기저귀 기록이 없어요.'
        : '오늘 소변 ' + day.pee + '회 · 대변 ' + day.poop + '회 — 지금 페이스면 하루 ' + pace + '회로 ' +
          (pace < 5 ? '조금 적어 보여요. 수유량과 함께 살펴봐요.' : (pace > 10 ? '조금 잦아요. 대변 상태를 함께 봐 주세요.' : '잘 맞고 있어요.'));
      poopLine = '대변은 황금빛 묽은 변이 정상이에요. 하루 여러 번 묽게 보는 것도 흔해요.';
    } else if (stage === 'toddler') {
      title = '13개월 기저귀·배변 리듬';
      line = '13개월 아기는 하루 4~6번 기저귀를 갈아요. 어른 변에 가까워지고 배변 신호를 보이기 시작해요.';
      assess = day.diaperTotal === 0 ? '오늘 아직 기저귀 기록이 없어요.'
        : '오늘 소변 ' + day.pee + '회 · 대변 ' + day.poop + '회 — 지금 페이스면 하루 ' + pace + '회로 ' +
          (pace < 3 ? '조금 적어 보여요. 수분과 식사량을 함께 살펴봐요.' : (pace > 8 ? '조금 잦아요. 변 상태를 함께 봐 주세요.' : '잘 맞고 있어요.'));
      poopLine = '변 냄새가 달라지거나 조금 굳는 건 정상이에요. 3일 이상 안 보거나 힘들어하면 소아과에 상담하세요.';
    } else {
      title = '6개월 아기 기저귀 리듬';
      line = '6개월 아기는 하루 5~7번 기저귀를 갈아요. 이유식을 시작하면 변이 조금 굳어질 수 있어요.';
      assess = day.diaperTotal === 0 ? '오늘 아직 기저귀 기록이 없어요.'
        : '오늘 소변 ' + day.pee + '회 · 대변 ' + day.poop + '회 — 지금 페이스면 하루 ' + pace + '회로 ' +
          (pace < 4 ? '조금 적어 보여요. 수유량과 함께 살펴봐요.' : (pace > 9 ? '조금 잦아요. 대변 상태를 함께 봐 주세요.' : '잘 맞고 있어요.'));
      poopLine = '이유식 후 변이 조금 단단해질 수 있어요. 물을 조금씩 먹이고, 2~3일 이상 굳으면 소아과에 상담하세요.';
    }
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>' + esc(title) + '</b></div>' +
        '<p>' + esc(line) + '</p>' +
        '<p><strong>' + esc(assess) + '</strong></p>' +
        '<p>' + esc(poopLine) + '</p>' +
      '</div>' +
      '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>혈변이나 희고 회색 변, 24시간 동안 소변이 없으면 바로 소아과에 보여 주세요.</span></div>';
  }

  /* ---------- Food action · 🥣 이유식 v2 ----------
     수기 기록(bh_meal_<id>) · 먹은 메뉴 히스토리 · 먹어본 재료/알레르기 보드 · 단계별 추천 메뉴 & 초간단 레시피
     bh_meal_ 값은 { id, type:'meal', at, slot, name, amount, unit, portion, ingredients[], reaction, memo } JSON.
     가족 공간에는 care_logs(category 'food', payload.type 'meal')로 동기화됩니다. */
  const FOOD_SLOTS = [
    { id: 'breakfast', label: '아침', emoji: '🌅' },
    { id: 'lunch', label: '점심', emoji: '☀️' },
    { id: 'dinner', label: '저녁', emoji: '🌙' },
    { id: 'snack', label: '간식', emoji: '🍎' }
  ];
  const FOOD_PORTIONS = [
    { id: 'full', label: '완식', emoji: '🙌' },
    { id: 'half', label: '반식', emoji: '🤏' },
    { id: 'little', label: '조금', emoji: '🥄' }
  ];
  const FOOD_REACTIONS = [
    { id: 'good', label: '잘 먹음', short: '잘 먹음', emoji: '😊', cls: 'is-good' },
    { id: 'refuse', label: '거부', short: '거부', emoji: '😣', cls: 'is-refuse' },
    { id: 'caution', label: '알레르기·발진 주의', short: '알레르기·발진 주의', emoji: '⚠️', cls: 'is-caution' }
  ];
  const FOOD_COMMON_ING = ['쌀', '소고기', '닭고기', '애호박', '당근', '브로콜리', '고구마', '감자', '두부', '달걀노른자', '달걀', '사과', '바나나', '오트밀', '배', '시금치', '양배추', '생선살', '완두콩', '우유', '치즈'];

  /* 단계별 추천 메뉴 — 초기 4~6개월 / 중기 7~8개월 / 후기 9~11개월 / 완료기 12개월+ / 유아식 13개월+ */
  const FOOD_STAGES = [
    { id: 'early', label: '초기', months: '4~6개월', note: '10배죽에서 시작해 곱게 갈아 숟가락에 적응해요', items: [
      { name: '쌀미음 10배죽', ing: ['쌀'], steps: ['쌀 10g을 30분 불려 물 100ml와 함께 10~15분 끓여요.', '체에 거르거나 곱게 갈아 체온 정도로 식혀요.'], tip: '첫 이유식은 오전에 1~2숟갈부터 · 남긴 건 버리고 새로 만들어요.' },
      { name: '소고기 미음', ing: ['쌀', '소고기'], steps: ['소고기 안심 한 조각을 푹 삶아 곱게 갈아요.', '쌀미음에 소고기 1숟갈을 넣어 한 번 더 끓여요.'], tip: '철분 보충은 소고기부터 · 3일 동안 같은 양으로 반응을 살펴요.' },
      { name: '애호박 미음', ing: ['애호박', '쌀'], steps: ['애호박 껍질과 씨를 빼고 푹 쪄요.', '곱게 갈아 쌀미음 2숟갈에 섞어요.'], tip: '처음엔 1숟갈부터 · 3일 규칙으로 알레르기 반응을 봐요.' },
      { name: '브로콜리 퓨레', ing: ['브로콜리'], steps: ['브로콜리 송이 부분만 데쳐 곱게 갈아요.', '쌀미음이나 모유에 섞어 미온으로 줘요.'], tip: '먹은 뒤 초록빛 변이 나와도 대부분 괜찮아요.' },
      { name: '고구마 퓨레', ing: ['고구마'], steps: ['고구마를 푹 삶아 껍질을 벗겨요.', '체에 곱게 내려 따뜻한 물로 농도를 맞춰요.'], tip: '자연 단맛으로 잘 먹어요 · 변비에 도움이 돼요.' },
      { name: '사과 퓨레', ing: ['사과'], steps: ['사과 껍질과 씨를 빼고 약불에 익혀요.', '곱게 갈아 20g을 간식으로 줘요.'], tip: '생사과는 7개월 이후 · 초기엔 꼭 익혀서 줘요.' }
    ] },
    { id: 'mid', label: '중기', months: '7~8개월', note: '7배죽 · 으깬 2~3mm 입자와 토핑으로 넓혀요', items: [
      { name: '소고기 애호박죽', ing: ['쌀', '소고기', '애호박'], steps: ['쌀 15g에 물 100ml를 넣어 7배죽을 끓여요.', '소고기와 애호박을 2mm로 다져 마지막 5분 함께 끓여요.'], tip: '고기와 채소를 따로 익혀 토핑으로 올려도 좋아요.' },
      { name: '닭고기 두부죽', ing: ['쌀', '닭고기', '두부'], steps: ['닭 안심을 푹 삶아 식힌 뒤 잘게 찢어요.', '으깬 두부를 넣고 7배죽에 2분간 끓여요.'], tip: '닭은 기름과 힘줄을 빼고 · 두부는 끓는 물에 데쳐 폼알데하이드를 줄여요.' },
      { name: '고구마 브로콜리죽', ing: ['쌀', '고구마', '브로콜리'], steps: ['고구마와 브로콜리를 푹 삶아 으깨요.', '쌀과 함께 끓여 2~3mm 입자가 느껴지게 으깨요.'], tip: '씹는 연습을 시작하는 시기 · 입자를 천천히 굵게 해요.' },
      { name: '달걀 노른자죽', ing: ['쌀', '달걀노른자'], steps: ['완숙 노른자를 체에 내려요.', '죽에 1/2개씩 넣어 3일 동안 반응을 살펴요.'], tip: '노른자를 먼저 · 흰자는 돌 전후로 천천히 시도해요.' },
      { name: '바나나 오트밀', ing: ['바나나', '오트밀'], steps: ['오트밀을 물에 불려 10분 끓여요.', '으깬 바나나를 섞어 따뜻할 때 줘요.'], tip: '아침·간식으로 좋아요 · 바나나 씨와 껍질은 빼요.' },
      { name: '완두콩 감자죽', ing: ['쌀', '감자', '완두콩'], steps: ['감자와 완두콩을 푹 삶아 껍질을 벗겨요.', '체에 내린 뒤 7배죽에 섞어요.'], tip: '완두콩 껍질은 질겨요 · 체에 한 번 걸러 주세요.' }
    ] },
    { id: 'late', label: '후기', months: '9~11개월', note: '5배죽 · 5mm 입자와 손으로 집어 먹는 핑거푸드', items: [
      { name: '연두부 소고기 진죽', ing: ['쌀', '소고기', '연두부'], steps: ['쌀 20g에 물 100ml를 넣어 5배죽을 끓여요.', '다진 소고기를 기름 없이 볶아 넣고, 연두부는 마지막에 으깨 넣어요.'], tip: '고기를 볶아 넣으면 감칠맛이 나요 · 약불로 타지 않게 저어요.' },
      { name: '닭고기 채소 진밥', ing: ['쌀', '닭고기', '당근', '애호박'], steps: ['당근과 애호박을 5mm로 썰어 푹 삶아요.', '진밥에 잘게 찢은 닭고기와 채소를 섞어 한입 크기로 줘요.'], tip: '스스로 집어 먹는 연습 · 식판에 한입 크기로 올려 줘요.' },
      { name: '생선살 미역죽', ing: ['쌀', '생선살', '미역'], steps: ['흰살생선을 쪄서 가시를 꼼꼼히 빼고 부숴요.', '불린 미역을 다져 5배죽에 함께 끓여요.'], tip: '대구·동태 같은 흰살생선부터 · 3일 동안 반응을 봐요.' },
      { name: '소고기 단호박 진밥', ing: ['쌀', '소고기', '단호박'], steps: ['단호박을 쪄서 5mm로 깍둑썰어요.', '진밥에 다진 소고기와 단호박을 섞어요.'], tip: '단호박 단맛이 고기 거부를 줄여 줘요.' },
      { name: '두부 달걀 흰자 진밥', ing: ['쌀', '두부', '달걀흰자'], steps: ['달걀 흰자를 완전히 익혀 잘게 부숴요.', '으깬 두부와 함께 진밥에 섞어요.'], tip: '흰자는 소량부터 3일 동안 · 알레르기 반응을 살펴요.' },
      { name: '치즈 핑거푸드', ing: ['쌀', '당근', '치즈'], steps: ['당근을 손가락 크기로 썰어 쪄요.', '진밥을 한입 크기로 빚어 저염 치즈를 곁들여요.'], tip: '질식 예방을 위해 항상 한입 크기로 · 아기용 저염 치즈를 써요.' }
    ] },
    { id: 'done', label: '완료기', months: '12개월+', note: '진밥 · 간은 아주 약하게, 스스로 먹는 힘을 키워요', items: [
      { name: '소고기 무국 진밥', ing: ['쌀', '소고기', '무'], steps: ['무를 얇게 썰어 다시마육수로 국물을 내요.', '다진 소고기를 익혀 진밥에 국물과 함께 말아 줘요.'], tip: '국물 간은 아주 약하게 · 소금 대신 다시마육수로 감칠맛을 내요.' },
      { name: '계란말이 곁들인 진밥', ing: ['달걀', '당근', '쌀'], steps: ['달걀에 다진 당근을 섞어 약불로 얇게 부쳐요.', '손가락 크기로 썰어 진밥과 함께 내요.'], tip: '달걀은 완전히 익혀요 · 식용유는 최소로만 둘러요.' },
      { name: '고등어 무조림 진밥', ing: ['생선살', '무', '쌀'], steps: ['고등어 살은 가시를 꼼꼼히 빼고 잘게 부숴요.', '무를 푹 익혀 같이 졸인 뒤 진밥과 내요.'], tip: '간장 대신 국물로만 간해요 · 생선은 가시를 꼭 확인해요.' },
      { name: '닭가슴살 야채밥', ing: ['쌀', '닭고기', '브로콜리', '당근'], steps: ['닭가슴살과 채소를 잘게 다져 볶아요.', '진밥에 섞어 한입 크기로 주세요.'], tip: '숟가락과 포크를 함께 주면 스스로 먹는 즐거움이 커져요.' },
      { name: '두부 버섯 진밥', ing: ['쌀', '두부', '버섯'], steps: ['버섯을 얇게 다져 푹 익혀요.', '으깬 두부와 함께 진밥에 섞어요.'], tip: '버섯은 잘게 다져요 · 씹기 쉬운 표고버섯부터.' },
      { name: '우유 오트밀 푸딩', ing: ['우유', '오트밀'], steps: ['우유 100ml에 불린 오트밀을 넣고 약불에서 저어요.', '걸쭉해지면 식혀서 간식으로 줘요.'], tip: '우유는 12개월 이후 · 소량부터 반응을 살펴요.' }
    ] },
    { id: 'toddler', label: '유아식', months: '13개월+', note: '어른 밥보다 무르게 · 간은 어른의 1/4로', items: [
      { name: '소고기 애호박 볶음밥', ing: ['쌀', '소고기', '애호박', '당근'], steps: ['소고기와 채소를 잘게 다져 볶아요.', '무른 밥을 넣고 간은 아주 약하게 해요.'], tip: '간은 어른의 1/4로 · 소금 대신 육수로 간을 맞춰요.' },
      { name: '미니 닭고기 완자', ing: ['닭고기', '당근', '두부'], steps: ['닭고기·두부·당근을 곱게 다져 반죽해요.', '기름 없이 팬에 약불로 앞뒤로 익혀요.'], tip: '한입 크기로 빚어요 · 입에 넣고 씹는 연습에 좋아요.' },
      { name: '달걀 토마토 볶음밥', ing: ['달걀', '토마토', '쌀'], steps: ['토마토 껍질과 씨를 빼고 다져 익혀요.', '달걀과 무른 밥을 넣어 고루 섞어요.'], tip: '토마토는 푹 익히면 산도가 줄어요.' },
      { name: '고구마 치즈 미니전', ing: ['고구마', '치즈', '달걀'], steps: ['고구마를 쪄서 으깨요.', '달걀과 치즈를 섞어 약불에 얇게 부쳐요.'], tip: '손으로 집어 먹는 간식 · 기름 없이 부쳐요.' },
      { name: '연두부 된장국밥', ing: ['두부', '쌀', '애호박'], steps: ['된장을 아주 조금 넣어 무르게 끓여요.', '밥을 말아 미온으로 식혀요.'], tip: '된장·간장은 아주 소량 · 국물보다 건더기 위주로 줘요.' },
      { name: '닭고기 야채 우동', ing: ['닭고기', '우동', '당근'], steps: ['우동 면을 2cm로 잘라요.', '닭고기와 채소를 넣고 국물과 함께 끓여요.'], tip: '면은 꼭 잘라 질식 예방 · 국물은 싱겁게.' }
    ] }
  ];

  let foodDraft = null;         // 수기 기록 폼 초안 (편집 중이면 editId)
  let foodHistFilter = 'all';   // all | today | 7d
  let foodHistIng = '';         // 재료 칩 필터
  let foodRecipeStage = '';     // '' 이면 월령에 맞는 단계 자동 선택

  function foodSlotForHour(h) {
    if (h >= 5 && h < 11) return 'breakfast';
    if (h >= 11 && h < 16) return 'lunch';
    if (h >= 16 && h < 21) return 'dinner';
    return 'snack';
  }
  function foodSlotLabel(id) { const s = FOOD_SLOTS.find(function (x) { return x.id === id; }); return s ? s.label : '식사'; }
  function foodSlotEmoji(id) { const s = FOOD_SLOTS.find(function (x) { return x.id === id; }); return s ? s.emoji : '🍽️'; }
  function foodPortionLabel(id) { const p = FOOD_PORTIONS.find(function (x) { return x.id === id; }); return p ? p.label : ''; }
  function foodReactionMeta(id) { return FOOD_REACTIONS.find(function (x) { return x.id === id; }) || null; }

  function foodDraftState() {
    if (!foodDraft) {
      const d = new Date();
      foodDraft = {
        name: '', amount: '', unit: 'g', portion: '', slot: foodSlotForHour(d.getHours()),
        time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
        ingredients: [], reaction: '', memo: '', ingCustom: '', editId: ''
      };
    }
    return foodDraft;
  }

  /* 이 아이의 이유식 기록 전체 — 최신순 */
  function foodMeals() {
    const cid = activeChildId();
    const out = [];
    lsKeys().forEach(function (k) {
      if (k.indexOf(K.mealPrefix) !== 0 || !keyInChildScope(k, cid)) return;
      const raw = lsGet(k);
      if (!raw) return;
      try {
        const o = JSON.parse(raw);
        if (o && o.type === 'meal' && o.id && typeof o.at === 'number' && o.name) out.push(o);
      } catch (e) { /* ignore */ }
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out;
  }
  function foodMealsToday(now) {
    const t0 = startOfToday(now);
    return foodMeals().filter(function (m) { return m.at >= t0 && m.at < t0 + 86400000; });
  }
  function foodTotals(meals) {
    let g = 0, ml = 0;
    meals.forEach(function (m) {
      const n = Number(m.amount);
      if (!isFinite(n) || n <= 0) return;
      if (m.unit === 'ml') ml += n; else g += n;
    });
    return { g: g, ml: ml };
  }
  function foodTotalText(meals) {
    const t = foodTotals(meals);
    const parts = [];
    if (t.g > 0) parts.push(Math.round(t.g) + 'g');
    if (t.ml > 0) parts.push(Math.round(t.ml) + 'ml');
    return parts.join(' · ');
  }
  function foodTrimName(name, n) {
    const s = String(name || '');
    return s.length > n ? s.slice(0, n) + '…' : s;
  }
  /* 기록된 메뉴의 재료를 자동 집계 — 주의(알레르기·발진)가 있으면 먼저 */
  function foodIngredientStats(meals) {
    const map = {};
    meals.forEach(function (m) {
      const ings = Array.isArray(m.ingredients) ? m.ingredients : [];
      ings.forEach(function (rawName) {
        const name = String(rawName || '').trim();
        if (!name) return;
        if (!map[name]) map[name] = { name: name, count: 0, firstAt: m.at, lastAt: m.at, caution: false };
        const st = map[name];
        st.count += 1;
        if (m.at < st.firstAt) st.firstAt = m.at;
        if (m.at > st.lastAt) st.lastAt = m.at;
        if (m.reaction === 'caution') st.caution = true;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return (b.caution ? 1 : 0) - (a.caution ? 1 : 0) || b.count - a.count || a.firstAt - b.firstAt; });
  }
  function foodDayLabel(ts, now) {
    const t0 = startOfToday(now), d0 = startOfToday(ts);
    const diff = Math.round((t0 - d0) / 86400000);
    const d = new Date(ts);
    const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    let prefix = '';
    if (diff === 0) prefix = '오늘 · ';
    else if (diff === 1) prefix = '어제 · ';
    else if (d.getFullYear() !== new Date(now).getFullYear()) prefix = d.getFullYear() + '년 ';
    return prefix + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + wd + ')';
  }
  function foodAutoRecipeStage(stage) {
    const m = ageMonthsFromDays(Math.max(0, ageDaysFor(stage)));
    if (m < 7) return 'early';
    if (m <= 8) return 'mid';
    if (m <= 11) return 'late';
    if (m === 12) return 'done';
    return 'toddler';
  }

  function foodFormHtml() {
    const d = foodDraftState();
    const editing = !!d.editId;
    const slotChips = FOOD_SLOTS.map(function (s) {
      return '<button type="button" class="ff-chip" data-act="food-slot" data-slot="' + s.id + '" aria-pressed="' + (d.slot === s.id) + '">' + s.emoji + ' ' + esc(s.label) + '</button>';
    }).join('');
    const portionChips = FOOD_PORTIONS.map(function (p) {
      return '<button type="button" class="ff-chip ff-portion" data-act="food-portion" data-portion="' + p.id + '" aria-pressed="' + (d.portion === p.id) + '">' + p.emoji + ' ' + esc(p.label) + '</button>';
    }).join('');
    const reactionChips = FOOD_REACTIONS.map(function (r) {
      return '<button type="button" class="ff-chip ff-reaction" data-act="food-reaction" data-reaction="' + r.id + '" aria-pressed="' + (d.reaction === r.id) + '">' + r.emoji + ' ' + esc(r.label) + '</button>';
    }).join('');
    const ingPool = FOOD_COMMON_ING.concat(d.ingredients.filter(function (x) { return FOOD_COMMON_ING.indexOf(x) < 0; }));
    const ingChips = ingPool.map(function (name) {
      const on = d.ingredients.indexOf(name) >= 0;
      return '<button type="button" class="ff-chip ff-ing" data-act="food-ing" data-ing="' + esc(name) + '" aria-pressed="' + on + '">' + esc(name) + '</button>';
    }).join('');
    return '<div class="ff-card' + (editing ? ' is-edit' : '') + '" id="foodForm">' +
        '<div class="ff-head"><b>' + (editing ? '✏️ 기록 수정 중' : '✏️ 이유식 수기 기록') + '</b><span>' + (editing ? '고친 뒤 수정 저장을 눌러요' : '오늘 만든 메뉴를 직접 적어요') + '</span></div>' +
        '<label class="ff-field" for="foodName"><span class="ff-label">메뉴명</span>' +
          '<input class="ff-input" id="foodName" data-food-field="name" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="예: 소고기 애호박죽" value="' + esc(d.name) + '" aria-label="이유식 메뉴명">' +
        '</label>' +
        '<div class="ff-field"><span class="ff-label">섭취량 <small>숫자로 적고 완식·반식·조금을 눌러요</small></span>' +
          '<div class="ff-amount-row">' +
            '<input class="ff-input ff-num" id="foodAmount" data-food-field="amount" type="number" inputmode="decimal" min="0" max="500" step="5" placeholder="0" value="' + esc(d.amount) + '" aria-label="섭취량 숫자">' +
            '<span class="ff-unit" role="group" aria-label="섭취량 단위">' +
              '<button type="button" data-act="food-unit" data-unit="g" aria-pressed="' + (d.unit !== 'ml') + '">g</button>' +
              '<button type="button" data-act="food-unit" data-unit="ml" aria-pressed="' + (d.unit === 'ml') + '">ml</button>' +
            '</span>' +
            portionChips +
          '</div>' +
        '</div>' +
        '<div class="ff-field"><span class="ff-label">식사 구분 · 시각</span>' +
          '<div class="ff-row">' + slotChips +
            '<input class="ff-input ff-time" id="foodTime" data-food-field="time" type="time" value="' + esc(d.time) + '" aria-label="식사 시각">' +
          '</div>' +
        '</div>' +
        '<div class="ff-field"><span class="ff-label">재료 태그 <small>눌러서 담아요 · 여러 개 선택</small></span>' +
          '<div class="ff-chips">' + ingChips + '</div>' +
          '<div class="ff-row ff-ing-add">' +
            '<input class="ff-input" id="foodIngCustom" data-food-field="ingCustom" type="text" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="직접 재료 추가 (예: 병아리콩)" value="' + esc(d.ingCustom) + '" aria-label="직접 재료 추가">' +
            '<button type="button" class="btn btn-sm btn-soft ff-ing-btn" data-act="food-ing-add">추가</button>' +
          '</div>' +
        '</div>' +
        '<div class="ff-field"><span class="ff-label">아기 반응 · 한 줄 메모</span>' +
          '<div class="ff-chips">' + reactionChips + '</div>' +
          '<input class="ff-input" id="foodMemo" data-food-field="memo" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="한 줄 메모 (예: 애호박 처음 먹어봄)" value="' + esc(d.memo) + '" aria-label="이유식 한 줄 메모">' +
        '</div>' +
        '<div class="ff-actions">' +
          (editing ? '<button type="button" class="btn btn-soft ff-cancel" data-act="food-edit-cancel">취소</button>' : '') +
          '<button type="button" class="btn btn-primary ff-save" data-act="food-save">' + (editing ? '수정 저장' : '오늘 기록 저장') + '</button>' +
        '</div>' +
        '<p class="ff-hint">저장하면 가족 공간에도 함께 동기화되고, 재료는 먹어본 재료 보드에 자동으로 쌓여요.</p>' +
      '</div>';
  }

  function foodMealItemHtml(m) {
    const slot = foodSlotLabel(m.slot);
    const slotEmoji = foodSlotEmoji(m.slot);
    const amtN = Number(m.amount);
    const amtTxt = (m.amount != null && m.amount !== '' && isFinite(amtN) && amtN > 0) ? (amtN + (m.unit === 'ml' ? 'ml' : 'g')) : '';
    const portion = foodPortionLabel(m.portion);
    const r = foodReactionMeta(m.reaction);
    const ings = Array.isArray(m.ingredients) ? m.ingredients : [];
    return '<li class="fh-item">' +
        '<div class="fh-top">' +
          '<span class="fh-slot">' + slotEmoji + ' ' + esc(slot) + '</span>' +
          '<b class="fh-name">' + esc(m.name) + '</b>' +
          (amtTxt ? '<span class="fh-amt">' + esc(amtTxt) + '</span>' : '') +
        '</div>' +
        '<div class="fh-meta">' +
          '<span class="fh-time">' + fmtTime(m.at) + '</span>' +
          (portion ? '<span class="fh-badge is-portion">' + esc(portion) + '</span>' : '') +
          (r ? '<span class="fh-badge ' + r.cls + '">' + r.emoji + ' ' + esc(r.short) + '</span>' : '') +
        '</div>' +
        (ings.length ? '<div class="fh-ings">' + ings.map(function (x) { return '<span class="fh-ing">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
        (m.memo ? '<p class="fh-memo">📝 ' + esc(m.memo) + '</p>' : '') +
        '<div class="fh-actions">' +
          '<button type="button" class="fh-act fh-recopy" data-act="food-recopy" data-meal="' + esc(m.id) + '" aria-label="' + esc(m.name + ' ' + amtTxt + ' 지금 시각으로 다시 먹이기 · 1탭 복사') + '"><svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>다시 먹이기</button>' +
          '<button type="button" class="fh-act" data-act="food-edit" data-meal="' + esc(m.id) + '"><svg class="ic" aria-hidden="true"><use href="#i-pencil"></use></svg>수정</button>' +
          '<button type="button" class="fh-act is-del" data-act="food-del" data-meal="' + esc(m.id) + '"><svg class="ic" aria-hidden="true"><use href="#i-trash"></use></svg>삭제</button>' +
        '</div>' +
      '</li>';
  }

  function foodHistoryHtml(meals, now) {
    const filters = [{ id: 'all', label: '전체' }, { id: 'today', label: '오늘' }, { id: '7d', label: '최근 7일' }].map(function (f) {
      return '<button type="button" class="filter-chip" data-act="food-hist-filter" data-filter="' + f.id + '" aria-pressed="' + (foodHistFilter === f.id) + '">' + f.label + '</button>';
    }).join('');
    let list = meals.slice();
    const t0 = startOfToday(now);
    if (foodHistFilter === 'today') list = list.filter(function (m) { return m.at >= t0 && m.at < t0 + 86400000; });
    else if (foodHistFilter === '7d') list = list.filter(function (m) { return m.at >= t0 - 6 * 86400000; });
    if (foodHistIng) list = list.filter(function (m) { return Array.isArray(m.ingredients) && m.ingredients.indexOf(foodHistIng) >= 0; });
    const dayKeys = [];
    list.forEach(function (m) { const k = ymd(m.at); if (dayKeys.indexOf(k) < 0) dayKeys.push(k); });
    const groups = dayKeys.map(function (k) {
      const items = list.filter(function (m) { return ymd(m.at) === k; });
      const totTxt = foodTotalText(items);
      return '<div class="fh-group">' +
          '<div class="fh-day"><b>' + esc(foodDayLabel(items[0].at, now)) + '</b><span>' + items.length + '회' + (totTxt ? ' · ' + esc(totTxt) : '') + '</span></div>' +
          '<ul class="fh-list">' + items.map(foodMealItemHtml).join('') + '</ul>' +
        '</div>';
    }).join('');
    return '<div id="foodHistory">' +
        '<h3 class="sect-title">먹은 메뉴 히스토리 <span>총 ' + list.length + '개 · 최신순</span></h3>' +
        '<div class="fh-filters" role="group" aria-label="히스토리 날짜 필터">' + filters +
          (foodHistIng ? '<button type="button" class="fh-active-ing" data-act="food-ing-filter-clear" data-ing="' + esc(foodHistIng) + '">‘' + esc(foodHistIng) + '’ 메뉴만 ✕</button>' : '') +
        '</div>' +
        (list.length ? groups : '<p class="empty">' + (meals.length ? '조건에 맞는 이유식 기록이 없어요.' : '아직 저장한 이유식 기록이 없어요. 위 수기 기록에 오늘 만든 메뉴를 적어 보세요!') + '</p>') +
      '</div>';
  }

  function foodIngBoardHtml(meals) {
    const stats = foodIngredientStats(meals);
    const cautionN = stats.filter(function (x) { return x.caution; }).length;
    const chips = stats.map(function (st) {
      const on = foodHistIng === st.name;
      return '<button type="button" class="fb-chip ' + (st.caution ? 'is-caution' : 'is-safe') + '" data-act="food-ing-filter" data-ing="' + esc(st.name) + '" aria-pressed="' + on + '" aria-label="' + esc(st.name) + ' ' + (st.caution ? '주의' : '안전') + ', ' + st.count + '회">' +
          esc(st.name) +
          '<span class="fb-st">' + (st.caution ? '⚠️ 주의' : '✅ 안전') + '</span>' +
          '<em>' + st.count + '회</em>' +
        '</button>';
    }).join('');
    return '<div id="foodIngBoard">' +
        '<h3 class="sect-title">먹어본 재료 · 알레르기 체크 <span>' + stats.length + '가지' + (cautionN ? ' · 주의 ' + cautionN : '') + '</span></h3>' +
        '<div class="fb-card">' +
          (stats.length
            ? '<div class="fb-chips">' + chips + '</div>'
            : '<p class="empty">이유식을 기록하면 재료가 자동으로 모여요. 처음 먹는 재료는 3일 동안 같은 양으로 살펴봐요.</p>') +
          '<p class="fb-tip"><span aria-hidden="true">🌱</span><span><b>새 재료 3일 규칙</b> — 처음 먹는 재료는 하루 1~2숟갈부터, 3일 동안 같은 양으로 먹여 보고 발진·구토·설사를 살펴요. 이상이 있으면 바로 멈추고 사진을 남겨 소아과에 상담하세요. 기록에서 <b>⚠️ 알레르기·발진 주의</b>를 고른 메뉴의 재료는 <b>주의</b>로 표시되고, 재료를 누르면 그 재료가 든 메뉴만 모아 볼 수 있어요.</span></p>' +
        '</div>' +
      '</div>';
  }

  function foodRecipeStageHtml(stage) {
    const auto = foodAutoRecipeStage(stage);
    const autoStage = FOOD_STAGES.find(function (s) { return s.id === auto; }) || FOOD_STAGES[0];
    const tab = FOOD_STAGES.some(function (s) { return s.id === foodRecipeStage; }) ? foodRecipeStage : auto;
    const cur = FOOD_STAGES.find(function (s) { return s.id === tab; }) || FOOD_STAGES[0];
    const tabs = FOOD_STAGES.map(function (s) {
      return '<button type="button" class="fr-tab" data-act="food-recipe" data-step="' + s.id + '" aria-pressed="' + (s.id === tab) + '">' + esc(s.label) + ' <small>' + esc(s.months) + '</small></button>';
    }).join('');
    const cards = cur.items.map(function (it, i) {
      return '<article class="fr-card">' +
          '<div class="fr-head"><b class="fr-name">' + esc(it.name) + '</b></div>' +
          '<div class="fr-ings">' + it.ing.map(function (x) { return '<span class="fr-ing">' + esc(x) + '</span>'; }).join('') + '</div>' +
          '<ol class="fr-steps">' + it.steps.map(function (s2, si) { return '<li><span>' + (si + 1) + '</span><em>' + esc(s2) + '</em></li>'; }).join('') + '</ol>' +
          '<p class="fr-tip">💡 ' + esc(it.tip) + '</p>' +
          '<button type="button" class="btn btn-primary btn-sm fr-add" data-act="food-use" data-step="' + cur.id + '" data-idx="' + i + '">+ 오늘 기록에 넣기</button>' +
        '</article>';
    }).join('');
    return '<div id="foodRecipes">' +
        '<h3 class="sect-title">단계별 추천 메뉴 · 초간단 레시피 <span>' + cur.items.length + '가지</span></h3>' +
        '<div class="fr-tabs" role="group" aria-label="이유식 단계 선택">' + tabs + '</div>' +
        '<p class="fr-stage-note"><b>' + esc(cur.label) + ' ' + esc(cur.months) + '</b>' +
          (tab === auto ? ' · 지금 ' + esc(getName()) + ' 월령에 맞춘 단계예요' : ' · 지금 월령 추천은 ' + esc(autoStage.label) + ' 단계예요') +
          ' — ' + esc(cur.note) + '</p>' +
        '<div class="fr-list">' + cards + '</div>' +
      '</div>';
  }

  function buildFoodAction(stage, day, now) {
    const meals = foodMeals();
    const today = foodMealsToday(now);
    const stats = foodIngredientStats(meals);
    const cautionN = stats.filter(function (x) { return x.caution; }).length;
    const totTxt = foodTotalText(today);
    const statHtml = '<div class="stat-row food-stats">' +
        '<div class="stat"><b>' + today.length + '<small>회</small></b><span>오늘 이유식</span></div>' +
        '<div class="stat"><b' + (totTxt.length > 5 ? ' class="is-sm"' : '') + '>' + esc(totTxt || '—') + '</b><span>총 섭취량</span></div>' +
        '<div class="stat"><b>' + stats.length + '<small>가지</small></b><span>먹어본 재료' + (cautionN ? ' ⚠️' + cautionN : '') + '</span></div>' +
      '</div>';
    let newbornHtml = '';
    if (stage === 'newborn') {
      const ageNow = Math.max(0, ageDaysFor(stage));
      const left = Math.max(0, STAGES.solids.days - ageNow);
      const ready = READY_SIGNS.map(function (s) {
        const on = lsGet(ck(K.readyPrefix + s.id)) === '1';
        return '<li><button type="button" class="check-btn" data-act="ready-toggle" data-ready="' + s.id + '" aria-pressed="' + on + '">' +
          '<span class="check-box" aria-hidden="true"><svg class="ic"><use href="#i-check"></use></svg></span>' +
          '<span class="check-text"><b>' + esc(s.text) + '</b></span>' +
          '<span class="check-state">' + (on ? '확인!' : '체크') + '</span>' +
          '</button></li>';
      }).join('');
      newbornHtml = '<div class="wait-card">' +
          '<b class="wait-big">이유식은 아직 준비 단계예요</b>' +
          '<p>' + esc(getName()) + '는 ' + esc(ageDaysText(stage)) + (left > 0 ? ', 이유식 시작까지 약 <strong>' + left + '일</strong> 남았어요.' : ' — 지금이 이유식 시작 시기예요.') + ' 위 수기 기록과 추천 메뉴는 미리 적어 두고 연습해 보세요.</p>' +
          '<button type="button" class="btn btn-primary btn-block" data-act="switch-solids">이유식기(6개월) 화면 미리 보기</button>' +
        '</div>' +
        '<h3 class="sect-title">시작 준비 신호 <span>눌러서 체크</span></h3>' +
        '<ul class="check-list">' + ready + '</ul>';
    }
    return statHtml +
      foodFormHtml() +
      foodHistoryHtml(meals, now) +
      foodIngBoardHtml(meals) +
      foodRecipeStageHtml(stage) +
      newbornHtml;
  }

  function buildFoodGuide(stage, day, now) {
    const meals = foodMeals();
    const today = foodMealsToday(now);
    const stats = foodIngredientStats(meals);
    const totTxt = foodTotalText(today);
    const caution = stats.filter(function (x) { return x.caution; });
    let card;
    if (!meals.length) {
      card = '<div class="ai-card">' +
          '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>' + (stage === 'newborn' ? '이유식 미리 보기' : '오늘의 이유식 시작') + '</b></div>' +
          '<p>' + (stage === 'newborn' ? '이유식은 만 4~6개월부터 시작해요. 목을 가누고 음식에 관심을 보이면 <strong>쌀미음 10배죽</strong>을 한 숟가락부터 시작해요.' : '오늘 먹인 이유식을 <strong>이유식 수기 기록</strong>에 남겨 보세요. 먹은 메뉴와 재료가 차곡차곡 쌓여 히스토리와 재료 보드가 만들어져요.') + '</p>' +
          '<p><strong>단계별 추천 메뉴</strong>에서 <strong>+ 오늘 기록에 넣기</strong>를 누르면 메뉴와 재료가 폼에 바로 채워져요.</p>' +
        '</div>';
    } else {
      card = '<div class="ai-card' + (caution.length ? ' is-warn' : '') + '">' +
          '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>오늘의 이유식</b></div>' +
          '<p>오늘 <strong>' + today.length + '회</strong>' + (totTxt ? ' · 총 <strong>' + esc(totTxt) + '</strong>' : '') + '. ' + (today[0] ? '최근 메뉴는 <strong>' + esc(today[0].name) + '</strong>이에요.' : '오늘은 아직 기록 전이에요.') + '</p>' +
          '<p>지금까지 <strong>' + stats.length + '가지 재료</strong>를 먹어 봤어요.' + (caution.length ? ' ⚠️ 주의 재료: <strong>' + esc(caution.map(function (x) { return x.name; }).join(', ')) + '</strong> — 잠시 멈추고 소아과에 상담하세요.' : ' 새 재료는 3일 간격으로 하나씩 살펴봐요.') + '</p>' +
        '</div>';
    }
    const tip = '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>새 재료는 한 번에 하나씩 3일 동안 같은 양으로 먹여 보고, 발진·구토·설사가 있으면 바로 멈추고 소아과에 상담하세요.</span></div>';
    return goldenCardHtml(stage, day, now) + card + nightHintHtml() + tip;
  }

  /* =========================================================
     💊 해열제 투약 타이머 · 교차복용 · 케어 팁
     ========================================================= */
  const MED_CLASSES = [
    { id: 'acetaminophen', short: '아세트아미노펜', label: '아세트아미노펜', brands: '타이레놀·챔프 빨강 등' },
    { id: 'ibuprofen', short: '이부프로펜계', label: '이부프로펜·덱시부프로펜', brands: '부루펜·맥시부펜 등' }
  ];
  const MED_HOUR = 3600 * 1000;
  const MED_SAME_MIN = 4 * MED_HOUR;   // 같은 성분 최소 간격
  const MED_CROSS_MIN = 2 * MED_HOUR;  // 다른 계열 교차 최소 간격
  const MED_CARE_NOTE = '정확한 용량과 진료는 소아과 의사가 가장 정확합니다.';

  function medClassById(id) {
    return MED_CLASSES.filter(function (c) { return c.id === id; })[0] || MED_CLASSES[0];
  }
  function getMedSelectedClass() {
    return lsGet(ck(K.medClass)) === 'ibuprofen' ? 'ibuprofen' : 'acetaminophen';
  }
  function getMedDoses() {
    const now = Date.now();
    const out = { acetaminophen: 0, ibuprofen: 0 };
    MED_CLASSES.forEach(function (c) {
      const raw = lsGet(ck(K.medDosePrefix + c.id));
      if (raw) {
        try {
          const o = JSON.parse(raw);
          if (o && typeof o.at === 'number' && o.at <= now) out[c.id] = o.at;
        } catch (e) { /* ignore */ }
      }
    });
    if (!out.acetaminophen && !out.ibuprofen) {
      const legacy = Number(lsGet(ck(K.medAt))) || 0;
      if (legacy > 0 && legacy <= now) out.acetaminophen = legacy;
    }
    return out;
  }
  function getLastMed() {
    const doses = getMedDoses();
    let best = null;
    MED_CLASSES.forEach(function (c) {
      const at = doses[c.id];
      if (at && (!best || at > best.at)) best = { classId: c.id, at: at };
    });
    return best;
  }
  function recordMedDose(classId, at) {
    const cid = classId === 'ibuprofen' ? 'ibuprofen' : 'acetaminophen';
    const ts = Math.min(Number(at) || Date.now(), Date.now());
    lsSet(ck(K.medDosePrefix + cid), JSON.stringify({ at: ts }));
    const last = getLastMed();
    if (last) lsSet(ck(K.medAt), last.at);
  }
  function clearMedDoses() {
    MED_CLASSES.forEach(function (c) { lsRemove(ck(K.medDosePrefix + c.id)); });
    lsRemove(ck(K.medAt));
  }
  function medTimingInfo(now) {
    const selId = getMedSelectedClass();
    const sel = medClassById(selId);
    const other = MED_CLASSES.filter(function (c) { return c.id !== selId; })[0];
    const doses = getMedDoses();
    const sameAt = doses[selId] || 0;
    const otherAt = doses[other.id] || 0;
    const sameNextAt = sameAt ? sameAt + MED_SAME_MIN : 0;
    const crossNextAt = otherAt ? otherAt + MED_CROSS_MIN : 0;
    return {
      selId: selId, sel: sel, other: other, doses: doses, last: getLastMed(),
      sameAt: sameAt, otherAt: otherAt,
      sameNextAt: sameNextAt, crossNextAt: crossNextAt,
      sameReady: !sameAt || now >= sameNextAt,
      crossReady: !otherAt || now >= crossNextAt
    };
  }
  function medAlertInfo(now) {
    const last = getLastMed();
    if (!last) return null;
    const ms = now - last.at;
    if (ms < MED_HOUR || ms >= MED_SAME_MIN) return null;
    const cls = medClassById(last.classId);
    if (ms < 2 * MED_HOUR) {
      return { level: 1, at: last.at, cls: cls, text: '⏰ 투약 1시간 경과 — 체온을 재 보세요!', sub: cls.short + ' 투약 후 ' + fmtElapsed(ms) + ' 경과' };
    }
    return { level: 2, at: last.at, cls: cls, text: '⏰ 투약 2시간 경과 — 체온을 다시 재 보세요! 열이 계속 높으면 교차복용 가능 시점이에요', sub: cls.short + ' 투약 후 ' + fmtElapsed(ms) + ' 경과' };
  }
  function medAlertMarksLoad(at) {
    try {
      const raw = ssGet('bh_med_alert_marks');
      const o = raw ? JSON.parse(raw) : null;
      if (o && o.at === at) return { at: at, one: !!o.one, two: !!o.two };
    } catch (e) { /* ignore */ }
    return { at: at, one: false, two: false };
  }
  function medAlertMarksSave(m) { ssSet('bh_med_alert_marks', JSON.stringify(m)); }
  function medNotifySupported() { return typeof window.Notification === 'function'; }
  function medNotifyPermission() {
    if (!medNotifySupported()) return 'unsupported';
    return window.Notification.permission || 'default';
  }
  function fireMedAlert(text, tag) {
    toast(text);
    try {
      if (medNotifySupported() && window.Notification.permission === 'granted') {
        new window.Notification('애기어때 · 해열제 타이머', { body: text, tag: tag });
      }
    } catch (e) { /* ignore */ }
  }
  function checkMedAlerts(now) {
    const info = medAlertInfo(now);
    const banner = document.querySelector('#medAlertBanner');
    if (banner) {
      if (info) {
        const t = banner.querySelector('[data-med-banner-text]');
        const sub = banner.querySelector('[data-med-banner-sub]');
        if (t && t.textContent !== info.text) t.textContent = info.text;
        if (sub && sub.textContent !== info.sub) sub.textContent = info.sub;
        banner.classList.toggle('is-level-2', info.level === 2);
        banner.dataset.level = String(info.level);
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    }
    if (!info) return;
    const marks = medAlertMarksLoad(info.at);
    if (info.level === 1) {
      if (!marks.one) {
        marks.one = true;
        medAlertMarksSave(marks);
        fireMedAlert('⏰ 투약 1시간 경과 — 체온을 재 보세요!', 'ssukssuki-med-1h');
      }
    } else if (info.level === 2) {
      if (!marks.two) {
        marks.one = true; marks.two = true;
        medAlertMarksSave(marks);
        fireMedAlert('⏰ 투약 2시간 경과 — 체온을 다시 재 보세요! 열이 계속 높으면 교차복용 가능 시점이에요', 'ssukssuki-med-2h');
      }
    }
  }
  function fmtMedElapsed(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    if (h > 0) return h + '시간 ' + pad2(m) + '분 ' + pad2(ss) + '초';
    return m + '분 ' + pad2(ss) + '초';
  }
  function medTileBadge(now) {
    const last = getLastMed();
    if (!last) return null;
    const ms = now - last.at;
    if (ms < 0 || ms >= 6 * MED_HOUR) return null;
    if (ms < MED_HOUR) return { text: '투약 ' + fmtElapsed(ms) + ' 경과', urgent: false };
    if (ms < 2 * MED_HOUR) return { text: '투약 1h+ · 체온 체크', urgent: true };
    if (ms < MED_SAME_MIN) return { text: '투약 2h+ · 교차복용 가능', urgent: true };
    return { text: '투약 4h+ · 같은 계열 가능', urgent: false };
  }
  /* 수유·수면 홈 타일 · 패널에도 해열제 투약 상태를 함께 노출 (병원·체온과 같은 저장소를 실시간 공유) */
  function medHeroBadge(now) {
    const last = getLastMed();
    if (!last) return null;
    const ms = now - last.at;
    if (ms < 0 || ms >= 6 * MED_HOUR) return null;
    if (ms < MED_HOUR) {
      return { text: '💊 해열제 ' + fmtElapsed(ms) + ' 경과 · 1h 체온 체크까지 ' + fmtElapsed(MED_HOUR - ms), urgent: false };
    }
    if (ms < 2 * MED_HOUR) {
      return { text: '💊 해열제 ' + fmtElapsed(ms) + ' 경과 · 2h 체온 체크·교차복용까지 ' + fmtElapsed(2 * MED_HOUR - ms), urgent: true };
    }
    if (ms < MED_SAME_MIN) {
      return { text: '💊 해열제 ' + fmtElapsed(ms) + ' 경과 · 교차복용 가능', urgent: true };
    }
    return { text: '💊 해열제 ' + fmtElapsed(ms) + ' 경과 · 같은 계열 복용 가능', urgent: false };
  }
  function medCheckState(now, lastAt, kind) {
    const target1 = lastAt + MED_HOUR;
    const target2 = lastAt + 2 * MED_HOUR;
    if (kind === '1h') {
      if (now < target1) return { state: 'wait', text: fmtMedElapsed(target1 - now) + ' 남음' };
      if (now < target2) return { state: 'due', text: '지금 체온 체크!' };
      return { state: 'over', text: '체온 체크 지남' };
    }
    if (now < target2) return { state: 'wait', text: fmtMedElapsed(target2 - now) + ' 남음' };
    if (now < lastAt + MED_SAME_MIN) return { state: 'due', text: '지금 체온 체크 · 교차복용 가능' };
    return { state: 'due', text: '지금 체온 체크!' };
  }
  function medNextReady(now, targetAt) {
    if (!targetAt || now >= targetAt) return { ready: true, text: '지금 가능' };
    return { ready: false, text: fmtTime(targetAt) + ' 이후 · 약 ' + fmtElapsed(targetAt - now) + ' 후' };
  }
  function medWhenLabel() {
    if (medCustomAt) return fmtTime(medCustomAt) + ' 투약 기록';
    if (medOffsetMin > 0) return medOffsetMin >= 60 ? Math.floor(medOffsetMin / 60) + '시간 전 투약 기록' : medOffsetMin + '분 전 투약 기록';
    return '지금 투약';
  }
  function medWhenAt(now) {
    if (medCustomAt) return medCustomAt;
    return now - medOffsetMin * 60000;
  }
  let medNotifyAsked = false;
  function requestMedNotify() {
    if (medNotifyAsked) return;
    if (!medNotifySupported()) { toast('이 브라우저에서는 알림을 쓸 수 없어요 · 화면 배너로 알려드릴게요'); return; }
    medNotifyAsked = true;
    let called = false;
    const done = function (res) {
      if (called) return;
      called = true;
      medNotifyAsked = false;
      if (openWidget === 'hospital') renderPanel();
      toast(res === 'granted' ? '알림을 켰어요 · 투약 1시간·2시간 경과 시 알려드릴게요' : '알림이 허용되지 않아 화면 배너로 알려드릴게요');
    };
    try {
      const p = window.Notification.requestPermission(done);
      if (p && typeof p.then === 'function') p.then(done);
    } catch (e) { done('denied'); }
  }

  function medBannerHtml(now) {
    const info = medAlertInfo(now);
    return '<div class="med-banner' + (info && info.level === 2 ? ' is-level-2' : '') + '" id="medAlertBanner" role="alert"' + (info ? '' : ' hidden') + ' data-level="' + (info ? info.level : 0) + '">' +
        '<span class="med-banner-ic" aria-hidden="true">⏰</span>' +
        '<div class="med-banner-txt">' +
          '<b data-med-banner-text>' + esc(info ? info.text : '') + '</b>' +
          '<span data-med-banner-sub>' + esc(info ? info.sub : '') + '</span>' +
        '</div>' +
      '</div>';
  }

  function medNextTimeText(targetAt, now) {
    if (!targetAt || now >= targetAt) return '지금 가능';
    return fmtTime(targetAt) + ' 이후 · 약 ' + fmtElapsed(targetAt - now) + ' 후';
  }

  function buildMedCardHtml(now) {
    const info = medTimingInfo(now);
    const last = info.last;
    const sel = info.sel;
    const selId = info.selId;
    let statusHtml;

    if (last) {
      const lcls = medClassById(last.classId);
      const ms = Math.max(0, now - last.at);
      statusHtml = '<div class="med-status is-active">' +
          '<b><span class="med-class-tag tone-' + lcls.id + '">' + esc(lcls.short) + '</span> 투약 후 <span data-med-elapsed>' + fmtMedElapsed(ms) + '</span> 경과</b>' +
          '<span>' + fmtTime(last.at) + ' 투약 · 같은 계열은 4~6시간 간격 · 1시간·2시간 경과 알림이 켜져 있어요</span>' +
        '</div>' +
        '<div class="med-progress" aria-hidden="true">' +
          '<div class="med-progress-track"><span class="med-progress-fill" data-med-progress style="width:' + clamp(Math.round(ms / MED_SAME_MIN * 100), 0, 100) + '%"></span>' +
            '<i class="med-progress-mark" style="left:25%">1h</i><i class="med-progress-mark" style="left:50%">2h</i><i class="med-progress-mark" style="left:100%">4h</i></div>' +
        '</div>';
    } else {
      statusHtml = '<div class="med-status">' +
          '<b>아직 투약 기록이 없어요</b>' +
          '<span>계열을 고르고 아래 버튼을 누르면 경과 시간을 재고 1시간·2시간에 알려드려요</span>' +
        '</div>';
    }

    const classBtns = MED_CLASSES.map(function (c) {
      const on = c.id === selId;
      return '<button type="button" class="med-class-btn tone-' + c.id + (on ? ' is-on' : '') + '" data-act="med-class" data-class="' + c.id + '" aria-pressed="' + on + '">' +
          '<b>' + esc(c.label) + '</b><small>' + esc(c.brands) + '</small>' +
        '</button>';
    }).join('');

    const whenChips = [0, 60, 120].map(function (m) {
      const on = !medCustomAt && medOffsetMin === m;
      const lb = m === 0 ? '방금 전' : (m / 60) + '시간 전';
      return '<button type="button" class="med-when-chip" data-act="med-when" data-min="' + m + '" aria-pressed="' + on + '">' + lb + '</button>';
    }).join('');
    const customVal = medCustomAt ? fmtTime(medCustomAt) : '';

    const sameTxt = info.sameAt
      ? (info.sameReady ? '지금 가능 · ' + fmtTime(info.sameAt) + ' 투약 (4시간 경과)' : medNextTimeText(info.sameNextAt, now))
      : '기록 없음 · 지금 가능';
    const crossTxt = info.otherAt
      ? (info.crossReady ? '지금 가능 · ' + fmtTime(info.otherAt) + ' 투약 (2시간 경과)' : medNextTimeText(info.crossNextAt, now))
      : '기록 없음 · 지금 가능';

    const nextHtml = '<div class="med-next" role="group" aria-label="다음 복용 가능 시점">' +
        '<div class="med-next-row"><span class="med-next-k">같은 계열 · ' + esc(sel.short) + '</span><b class="' + (info.sameReady ? 'is-ready' : '') + '">' + esc(sameTxt) + '</b><small>같은 성분은 4~6시간 간격</small></div>' +
        '<div class="med-next-row"><span class="med-next-k">다른 계열 · ' + esc(info.other.short) + '</span><b class="' + (info.crossReady ? 'is-ready' : '') + '">' + esc(crossTxt) + '</b><small>다른 계열은 최소 2시간 간격 교차복용</small></div>' +
      '</div>';

    const perm = medNotifyPermission();
    let notifyHtml;
    if (perm === 'granted') {
      notifyHtml = '<p class="med-notify is-on">🔔 알림 켜짐 · 1시간·2시간 경과 시 브라우저 알림과 화면 배너로 알려드려요</p>';
    } else if (perm === 'denied') {
      notifyHtml = '<p class="med-notify is-off">🔕 브라우저 알림이 꺼져 있어 화면 배너로 알려드려요 · 브라우저 설정에서 알림을 허용할 수 있어요</p>';
    } else if (perm === 'unsupported') {
      notifyHtml = '<p class="med-notify is-off">화면 배너로 1시간·2시간 경과를 알려드려요</p>';
    } else {
      notifyHtml = '<div class="med-notify-row"><p class="med-notify">1시간·2시간 경과 알림을 브라우저 알림으로도 받아 보세요</p><button type="button" class="btn btn-sm btn-soft" data-act="med-notify-on">🔔 알림 허용</button></div>';
    }

    return '<div class="med-card" id="medCard">' +
        '<div class="med-card-head"><b>💊 해열제 투약 타이머</b><span>같은 성분 4~6시간 · 교차 최소 2시간</span></div>' +
        '<div class="med-class-row" role="group" aria-label="해열제 계열 선택">' + classBtns + '</div>' +
        statusHtml +
        nextHtml +
        '<div class="med-when-block">' +
          '<div class="med-when-label">투약 시각 <span>밀린 기록은 시간을 조정해 남겨 주세요</span></div>' +
          '<div class="med-when-row" role="group" aria-label="투약 시각 빠르게 선택">' + whenChips +
            '<label class="med-time-label" for="medTimeInput">직접 선택<input type="time" id="medTimeInput" value="' + esc(customVal) + '" aria-label="투약 시각 직접 선택"></label>' +
          '</div>' +
        '</div>' +
        '<div class="med-actions">' +
          '<button type="button" class="btn btn-primary btn-block" data-act="med-start">' + esc(medWhenLabel() + ' · ' + sel.short) + '</button>' +
          (last ? '<button type="button" class="btn btn-sm btn-ghost" data-act="med-clear">투약 기록 지우기</button>' : '') +
        '</div>' +
        notifyHtml +
      '</div>';
  }

  function medCareHtml() {
    return '<div class="med-care" id="medCare">' +
        '<div class="med-care-head"><b>🌡️ 해열제 교차복용 & 케어 팁</b></div>' +
        '<div class="med-care-rule">' +
          '<p><b>같은 성분</b>은 4~6시간 간격으로 · <b>다른 계열</b>(아세트아미노펜 ↔ 이부프로펜·덱시부프로펜)은 <b>최소 2시간 간격</b>으로 교차복용할 수 있어요.</p>' +
          '<p>생후 6개월 미만 아기는 이부프로펜계 복용 전 꼭 소아과에 상담하세요.</p>' +
        '</div>' +
        '<div class="med-care-col">' +
          '<div class="med-care-card is-down">' +
            '<h4>🌤️ 열이 좀 내렸을 때</h4>' +
            '<ul>' +
              '<li>아이가 잠들었으면 억지로 깨워 추가 해열제를 먹이지 않아요.</li>' +
              '<li>땀을 식힌 뒤 마른 옷으로 갈아입혀요.</li>' +
              '<li>물을 조금씩 자주 먹여 수분을 보충해요.</li>' +
              '<li>실내 22~24℃, 얇은 옷으로 덥지 않게 유지해요.</li>' +
            '</ul>' +
          '</div>' +
          '<div class="med-care-card is-up">' +
            '<h4>🔥 열이 안 내릴 때</h4>' +
            '<ul>' +
              '<li>미온수 수건으로 목·겨드랑이·사타구니를 닦아 줘요. (찬물·알코올 금지)</li>' +
              '<li>생후 3개월 미만은 38℃ 이상, 아이가 축 처지거나 호흡이 가쁘면 즉시 병원에 가요.</li>' +
              '<li>같은 성분 4~6시간, 다른 계열은 최소 2시간 간격을 지켜 교차복용 여부를 확인해요.</li>' +
            '</ul>' +
            '<p class="med-care-warn"><strong>⚕️ 주의:</strong> ' + esc(MED_CARE_NOTE) + '</p>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function resetMedDraft() {
    medOffsetMin = 0;
    medCustomAt = null;
  }

  /* ---------- Hospital action & guide ---------- */
  function buildHospitalAction(stage, day, now) {
    const tabs = checkTabsHtml('hospital', hospitalTab, '🌡️ 체온·해열제 기록', '📷 피부 발진 사진 점검');
    if (hospitalTab === 'photo') return tabs + buildCheckSectionHtml(RASH_CHECK, rashCheck);
    const t = getLastTemp(now);
    const hasT = hasTempReading(t);
    const st = hasT ? tempStatus(t.value) : { label: '기록 없음', cls: '' };
    const sv = clamp(sliderTemp == null ? (hasT ? t.value : 36.8) : sliderTemp, 35.5, 40);
    function presetPressed(v) { return (hasT && !t.base && Math.abs(t.value - v) < 0.05) ? 'true' : 'false'; }
    return tabs + medBannerHtml(now) + '<div class="temp-card">' +
        '<div class="temp-now">' +
          '<span class="temp-val" id="tempVal">' + (hasT ? t.value.toFixed(1) : '—') + '<small>°C</small></span>' +
          '<span class="temp-status ' + st.cls + '">' + st.label + '</span>' +
        '</div>' +
        '<p class="temp-note">' + (hasT ? (t.base ? '기본 예시 체온' : '오늘 ' + fmtTime(t.at) + ' 기록' + (t.voice ? ' · 말로 기록' : '')) : '아직 체온 기록이 없어요 · 아래에서 오늘 체온을 기록해 보세요') + ' · 생후 3개월 미만은 38.0°C 이상이면 바로 진료!</p>' +
        '<div class="preset-row">' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="temp-preset" data-temp="36.8" aria-pressed="' + presetPressed(36.8) + '">36.8°C</button>' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="temp-preset" data-temp="37.5" aria-pressed="' + presetPressed(37.5) + '">37.5°C</button>' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="temp-preset" data-temp="38.2" aria-pressed="' + presetPressed(38.2) + '">38.2°C</button>' +
        '</div>' +
        '<div class="range-label"><label for="tempSlider">직접 맞추기</label><output id="tempOut" for="tempSlider">' + sv.toFixed(1) + '°C</output></div>' +
        '<input type="range" id="tempSlider" min="35.5" max="40" step="0.1" value="' + sv.toFixed(1) + '" aria-label="체온 직접 맞추기">' +
        '<button type="button" class="btn btn-soft btn-block" data-act="record-temp">이 체온 기록하기</button>' +
      '</div>' +
      '<div class="voice-row">' +
        '<button type="button" class="btn btn-soft btn-block voice-btn" data-act="voice-open" aria-label="말로 기록 · 예: 체온 37.4"><svg class="ic" aria-hidden="true"><use href="#i-mic"></use></svg>말로 기록<span class="voice-btn-hint">“체온 37.4” 한마디면 끝</span></button>' +
      '</div>' +
      buildMedCardHtml(now) +
      medCareHtml();
  }

  function buildHospitalGuide(stage, day, now) {
    const t = getLastTemp(now);
    const hasT = hasTempReading(t);
    const v = hasT ? t.value : null;
    let cardCls = '', title = '체온·발열 대응', msg = '';
    const under3m = stage === 'newborn';
    if (!hasT) {
      msg = '아직 체온 기록이 없어요. 체온을 기록하면 열 대응 안내를 보여 드려요. ' + (under3m ? '생후 3개월 미만은 38.0°C 이상이면 바로 진료받아야 해요.' : '해열제는 같은 성분 기준 4~6시간 간격을 지켜요.');
    } else if (v >= 38.0) {
      cardCls = ' is-alert';
      if (under3m) {
        msg = '지금 ' + v.toFixed(1) + '°C · 생후 3개월 미만 아기는 38.0°C 이상이면 즉시 소아과나 응급실에 연락하세요. 해열제를 임의로 먹이기 전에 전화 상담이 먼저예요.';
      } else {
        msg = '지금 ' + v.toFixed(1) + '°C · 발열이에요. 아이가 힘들어하면 소아과 지시대로 해열제를 쓰고, 38.5°C가 넘거나 축 처지면 진료를 받으세요. 생후 3개월 미만은 38.0°C 이상이면 즉시 진료예요.';
      }
    } else if (v >= 37.5) {
      cardCls = ' is-warn';
      msg = '지금 ' + v.toFixed(1) + '°C · 미열 범위예요. 수분을 자주 먹이고 30~60분 뒤 다시 재 보세요. ' + (under3m ? '생후 3개월 미만은 38.0°C가 넘으면 바로 진료받아야 해요.' : '생후 3개월 미만은 38.0°C가 넘으면 바로 진료예요.');
    } else {
      msg = '지금 ' + v.toFixed(1) + '°C · 정상 체온이에요. 해열제는 보통 38.0°C 이상이거나 아이가 힘들어할 때 소아과 지시대로 먹여요. ' + (under3m ? '생후 3개월 미만은 38.0°C 이상이면 바로 진료받아야 해요.' : '해열제는 같은 성분 기준 4~6시간 간격을 지켜요.');
    }
    const medInfo = medTimingInfo(now);
    let medMsg;
    if (medInfo.last) {
      const lc = medClassById(medInfo.last.classId);
      medMsg = '마지막 투약 ' + lc.short + ' · ' + fmtTime(medInfo.last.at) + ' · ' + fmtElapsed(now - medInfo.last.at) + ' 경과. 지금 고른 ' + medInfo.sel.short + '은 같은 계열 ' +
        (medInfo.sameReady ? '지금 가능' : fmtTime(medInfo.sameNextAt) + ' 이후') + ', 다른 계열 ' + medInfo.other.short + ' 교차는 ' +
        (medInfo.crossReady ? '지금 가능' : fmtTime(medInfo.crossNextAt) + ' 이후') + '이에요. 같은 성분 4~6시간, 다른 계열 최소 2시간 간격을 지켜요.';
    } else {
      medMsg = '해열제를 이미 먹였다면 위의 투약 타이머에서 계열을 고르고 기록해 두세요. 같은 성분은 4~6시간, 다른 계열은 최소 2시간 간격이에요.';
    }

    return '<div class="ai-card' + cardCls + '">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>' + title + '</b></div>' +
        '<p><strong>' + esc(msg) + '</strong></p>' +
        '<p>' + esc(medMsg) + '</p>' +
      '</div>' +
      clinicSectionHtml();
  }

  /* ---------- 💉 필수 국가예방접종 action & guide ---------- */
  function vaxRowHtml(it) {
    const d = it.d;
    const done = it.state === 'done';
    const now = Date.now();
    let tag, tagCls, when;
    if (done) {
      tag = '완료'; tagCls = 'is-done';
      const dotDate = it.rec && it.rec.date ? it.rec.date.replace(/-/g, '.') : '';
      when = dotDate ? '접종 완료 · ' + dotDate : '접종 완료';
    } else if (it.state === 'due') {
      tag = '지금'; tagCls = 'is-due';
      when = vaxFmtDate(ymd(it.date)) + '까지 · 기한 D-' + it.left;
    } else if (it.state === 'upcoming') {
      tag = 'D-' + it.diff; tagCls = 'is-soon';
      when = vaxFmtDay(it.date) + ' · 생후 ' + d.start + '일';
    } else {
      tag = '확인 필요'; tagCls = 'is-overdue';
      when = '표준 시기 지남 · 기록 없음';
    }
    const meta = d.disease + ' · ' + d.note;
    const cls = done ? 'is-done' : (it.state === 'due' ? 'is-due' : (it.state === 'overdue' ? 'is-overdue' : 'is-upcoming'));
    return '<li class="vax-row ' + cls + '">' +
        '<button type="button" class="vax-check" data-act="vax-toggle" data-vax="' + d.id + '" aria-pressed="' + done + '" aria-label="' + esc(it.title + (done ? ' 접종 완료 해제' : ' 접종 완료로 체크')) + '">' +
          '<span class="check-box" aria-hidden="true"><svg class="ic"><use href="#i-check"></use></svg></span>' +
          '<span class="vax-copy">' +
            '<span class="vax-line"><b class="vax-name">' + esc(it.title) + '</b><span class="vax-tag ' + tagCls + '">' + esc(tag) + '</span></span>' +
            '<span class="vax-meta">' + esc(meta) + '</span>' +
            '<span class="vax-when">' + esc(when) + '</span>' +
          '</span>' +
          '<span class="vax-cta">' + (done ? '완료 ✓' : '접종 완료') + '</span>' +
        '</button>' +
        (done ? '<div class="vax-date-bar"><label class="vax-date-label" for="vaxd-' + d.id + '">접종일</label><input type="date" id="vaxd-' + d.id + '" class="vax-date-input" data-vax-date="' + d.id + '" aria-label="' + esc(it.title + ' 접종일 선택') + '" value="' + esc((it.rec && it.rec.date) || ymd(now)) + '" max="' + ymd(now) + '"></div>' : '') +
      '</li>';
  }

  function vaxSummaryCardHtml(s) {
    const dueN = s.due.length;
    const overdueN = s.overdue.length;
    let eyebrow, badge, title, names, when;
    if (s.soon) {
      const g = vaxGroup(s.nextUp.d.group);
      eyebrow = '다가오는 접종';
      badge = 'D-' + s.nextUp.diff;
      title = g.label + ' · ' + s.nextGroup.length + '종';
      names = g.summary;
      when = vaxFmtDay(s.nextUp.date) + ' · 생후 ' + s.nextUp.d.start + '일';
    } else if (dueN) {
      eyebrow = '이번 달 챙길 접종';
      badge = dueN + '종';
      title = s.dueGroupIds.map(function (id) { return vaxGroup(id).label; }).join(' · ');
      names = s.dueGroupIds.map(function (id) { return vaxGroup(id).summary; }).join(' / ');
      const lastDue = s.due.slice().sort(function (a, b) { return a.d.end - b.d.end; })[0];
      when = (s.nextUp ? '다음 ' + s.nextUp.title + ' · D-' + s.nextUp.diff + ' · ' : '') + '가장 빠른 기한 ' + vaxFmtDate(ymd(lastDue.endDate));
    } else if (s.nextUp) {
      const g = vaxGroup(s.nextUp.d.group);
      eyebrow = '다가오는 접종';
      badge = 'D-' + s.nextUp.diff;
      title = g.label + ' · ' + s.nextGroup.length + '종';
      names = g.summary;
      when = vaxFmtDay(s.nextUp.date) + ' · 생후 ' + s.nextUp.d.start + '일';
    } else {
      eyebrow = '필수 국가예방접종';
      badge = '완료';
      title = '표준 일정을 모두 마쳤어요';
      names = '질병관리청 표준예방접종 일정 ' + VAX_DOSES.length + '종';
      when = '다음 일정은 소아과에서 안내받아요.';
    }
    return '<section class="vax-sum" aria-label="예방접종 요약">' +
        '<div class="vax-sum-top">' +
          '<span class="vax-sum-eyebrow"><svg class="ic" aria-hidden="true"><use href="#i-syringe"></use></svg>' + esc(eyebrow) + '</span>' +
          '<span class="vax-sum-dday">' + esc(badge) + '</span>' +
        '</div>' +
        '<b class="vax-sum-title">' + esc(title) + '</b>' +
        '<p class="vax-sum-names">' + esc(names) + '</p>' +
        '<p class="vax-sum-when">' + esc(when) + '</p>' +
        '<div class="vax-sum-cells">' +
          '<div class="vax-cell"><span>이번 달 챙길</span><b>' + dueN + '<small>종</small></b></div>' +
          '<div class="vax-cell"><span>완료</span><b>' + s.doneExpected + '<small>/' + s.expected.length + '종</small></b></div>' +
          '<div class="vax-cell' + (overdueN ? ' is-warn' : '') + '"><span>지난 일정</span><b>' + overdueN + '<small>종</small></b></div>' +
        '</div>' +
      '</section>';
  }

  function vaxFolderTabsHtml() {
    const on = vaxFolder === 'checkup';
    return '<div class="vax-folder-tabs" role="tablist" aria-label="예방접종 · 검진 폴더">' +
        '<button type="button" role="tab" class="vax-folder-tab' + (!on ? ' is-active' : '') + '" data-act="vax-folder" data-folder="vax" aria-selected="' + (!on) + '">💉 필수예방접종</button>' +
        '<button type="button" role="tab" class="vax-folder-tab' + (on ? ' is-active' : '') + '" data-act="vax-folder" data-folder="checkup" aria-selected="' + on + '">🩺 영유아·치아검진</button>' +
      '</div>';
  }

  function vaxImminentHtml(age, now) {
    const items = vaxImminentItems(age);
    if (!items.length) return '';
    const minLeft = items[0].start - age;
    const same = items.filter(function (d) { return d.start === items[0].start; });
    const names = same.slice(0, 5).map(vaxTitle).join(' · ') + (same.length > 5 ? ' 등 ' + same.length + '종' : '');
    const g = vaxGroup(same[0].group);
    const day = vaxFmtDay(now + minLeft * 86400000);
    return '<div class="vax-imminent" role="status" aria-live="polite">' +
        '<b>🔔 ' + (minLeft === 0 ? '오늘' : 'D-' + minLeft) + ' 접종 시기 임박 · ' + esc(g.label) + '</b>' +
        '<span>' + esc(names) + '</span>' +
        '<span>' + esc(day) + ' · 생후 ' + same[0].start + '일 — 접종 수첩과 예방접종도우미 기록을 챙겨 주세요.</span>' +
      '</div>';
  }

  function vaxRemindCardHtml(now) {
    const st = vaxRemindSettings();
    const perm = vaxNotifPermission();
    let permText, permBtn = '';
    if (perm === 'granted') permText = '알림 권한 켜짐';
    else if (perm === 'denied') permText = '알림 차단됨';
    else if (perm === 'unsupported') permText = '이 브라우저는 알림 미지원';
    else {
      permText = '알림 권한 필요';
      permBtn = '<button type="button" class="btn btn-soft btn-sm" data-act="vax-remind-perm">알림 허용</button>';
    }
    const note = perm === 'granted'
      ? '켜 둔 시점(D-7 · D-3 · 당일)에 다가오는 접종을 브라우저 알림과 화면 배너로 알려드려요.'
      : '알림 권한을 허용하면 켜 둔 시점(D-7 · D-3 · 당일)에 브라우저 알림으로 알려드려요. 화면 배너는 D-7 이내이면 언제든 표시돼요.';
    return '<section class="vax-remind" aria-label="예방접종 시기 미리 알림">' +
        '<div class="vax-remind-head"><svg class="ic" aria-hidden="true"><use href="#i-clock"></use></svg><b>예방접종 시기 미리 알림</b><span class="vax-remind-perm">' + esc(permText) + '</span></div>' +
        '<div class="vax-remind-toggles" role="group" aria-label="알림 시점 토글">' +
          '<button type="button" class="vax-rem-chip" data-act="vax-remind-toggle" data-offset="7" aria-pressed="' + st.d7 + '">D-7 알림</button>' +
          '<button type="button" class="vax-rem-chip" data-act="vax-remind-toggle" data-offset="3" aria-pressed="' + st.d3 + '">D-3 알림</button>' +
          '<button type="button" class="vax-rem-chip" data-act="vax-remind-toggle" data-offset="0" aria-pressed="' + st.d0 + '">당일 알림</button>' +
        '</div>' +
        '<p class="vax-rem-note">' + esc(note) + '</p>' +
        '<div class="vax-rem-actions">' +
          '<button type="button" class="btn btn-soft btn-sm vax-ics-btn" data-act="vax-ics">📅 캘린더 알림 추가</button>' +
          permBtn +
        '</div>' +
      '</section>';
  }

  function checkupSummaryCardHtml(s) {
    const dueN = s.due.length, overdueN = s.overdue.length;
    let eyebrow, badge, title, names, when;
    if (dueN) {
      eyebrow = '지금 검진 대상';
      badge = s.due[0].d.round;
      title = s.due[0].d.name + (dueN > 1 ? ' 외 ' + (dueN - 1) + '건' : '');
      names = s.due.map(function (x) { return x.d.period; }).join(' · ');
      when = '검진 기한 ' + vaxFmtDate(ymd(s.due[0].endDate)) + ' · 지금 받을 수 있어요';
    } else if (s.nextUp) {
      eyebrow = '다음 검진 시기';
      badge = 'D-' + s.nextUp.diff;
      title = s.nextUp.d.name;
      names = s.nextUp.d.period;
      when = vaxFmtDay(s.nextUp.date) + '부터 · 생후 ' + s.nextUp.d.start + '일';
    } else {
      eyebrow = s.kind === 'oral' ? '영유아 구강(치아)검진' : (s.kind === 'health' ? '영유아 건강검진' : '영유아·치아검진');
      badge = '완료';
      title = overdueN ? '기록 없는 지난 검진을 확인해 주세요' : '표준 검진 시기를 모두 마쳤어요';
      names = s.kind === 'oral' ? '영유아 구강검진 1~4차' : (s.kind === 'health' ? '영유아 건강검진 1~8차' : '영유아 건강검진 1~8차 · 영유아 구강검진 1~4차');
      when = s.kind === 'oral' ? '다음 구강검진 시기는 치과·보건소 안내를 받아요.' : '다음 검진 시기는 소아과·보건소 안내를 받아요.';
    }
    const sumLabel = s.kind === 'oral' ? '영유아 구강(치아)검진 요약' : (s.kind === 'health' ? '영유아 건강검진 요약' : '영유아·치아검진 요약');
    return '<section class="vax-sum chk-sum" aria-label="' + sumLabel + '">' +
        '<div class="vax-sum-top">' +
          '<span class="vax-sum-eyebrow"><svg class="ic" aria-hidden="true"><use href="#i-shield"></use></svg>' + esc(eyebrow) + '</span>' +
          '<span class="vax-sum-dday">' + esc(badge) + '</span>' +
        '</div>' +
        '<b class="vax-sum-title">' + esc(title) + '</b>' +
        '<p class="vax-sum-names">' + esc(names) + '</p>' +
        '<p class="vax-sum-when">' + esc(when) + '</p>' +
        '<div class="vax-sum-cells">' +
          '<div class="vax-cell"><span>지금 대상</span><b>' + dueN + '<small>건</small></b></div>' +
          '<div class="vax-cell"><span>완료</span><b>' + s.doneExpected + '<small>/' + s.expected.length + '건</small></b></div>' +
          '<div class="vax-cell' + (overdueN ? ' is-warn' : '') + '"><span>지난 일정</span><b>' + overdueN + '<small>건</small></b></div>' +
        '</div>' +
      '</section>';
  }

  /* 월령별 발달 상태 체크 — 현재 아이 월령에 맞는 항목을 자동 강조 */
  const DEV_CHECK = {
    newborn: [
      { domain: '대근육', items: ['엎드렸을 때 고개를 잠깐 들 수 있어요', '팔다리를 활발하게 움직여요'] },
      { domain: '소근육', items: ['손을 입 가까이 가져가요', '엄마 손가락을 잡아요'] },
      { domain: '언어', items: ['옹알이(아·우)로 소리를 내요', '큰 소리에 반응해요'] },
      { domain: '사회성', items: ['눈을 맞추고 미소로 반응해요', '안아 주면 차분해져요'] }
    ],
    solids: [
      { domain: '대근육', items: ['도움 없이 앉아 있을 수 있어요', '배 밀고 기거나 네발로 기어요'] },
      { domain: '소근육', items: ['물건을 한 손에서 다른 손으로 옮겨요', '붙잡고 일어서려 해요'] },
      { domain: '언어', items: ['“아아·바바” 옹알이를 해요', '이름을 부르면 고개를 돌려요'] },
      { domain: '사회성', items: ['낯가림을 시작해요', '까꿍 놀이에 웃어요'] }
    ],
    toddler: [
      { domain: '대근육', items: ['혼자서 잘 걸어요', '공을 발로 차거나 계단을 기어 올라가요'] },
      { domain: '소근육', items: ['크레용으로 끄적일 수 있어요', '블록을 2~3개 쌓아요'] },
      { domain: '언어', items: ['엄마·아빠 같은 단어를 말해요', '간단한 지시를 이해해요'] },
      { domain: '사회성', items: ['손짓·몸짓으로 원하는 걸 표현해요', '다른 아이에게 관심을 보여요'] }
    ]
  };
  const BABY_MOMENTS = {
    newborn: '눈을 맞추고 옹알이가 시작되는 시기예요 · 오늘 스킨십 놀이 5분!',
    solids: '뒤집고 기어 다니며 이유식에 관심을 보이는 시기예요 · 오늘 까꿍 놀이 5분!',
    toddler: '걸음마와 첫 단어가 쑥쑥 자라는 시기예요 · 오늘 바깥 산책 10분!'
  };
  function babyMomentHtml(stage) {
    const ageNow = ageDaysFor(stage);
    const days = Math.max(0, ageNow);
    return '<section class="moment-card" aria-label="지금 우리 아기 다정한 요약">' +
        '<span class="moment-sprout" aria-hidden="true">🌱</span>' +
        '<div class="moment-txt">' +
          '<b>' + (ageNow < 0 ? '출산까지 D-' + (-ageNow) + ' · 기다리는 우리 아기는' : '생후 ' + days + '일 지금 우리 아기는') + '</b>' +
          '<p>' + esc(BABY_MOMENTS[stage] || BABY_MOMENTS.newborn) + '</p>' +
        '</div>' +
      '</section>';
  }
  function devItemKey(stage, gi, ii) { return stage + '_' + gi + '_' + ii; }
  function devCheckHtml(stage) {
    const dev = DEV_CHECK[stage] || DEV_CHECK.newborn;
    let total = 0, done = 0;
    dev.forEach(function (g, gi) { g.items.forEach(function (t, ii) { total++; if (lsGet(ck(K.devPrefix + devItemKey(stage, gi, ii))) === '1') done++; }); });
    return '<h3 class="sect-title">' + esc(getName()) + ' 월령 발달 체크 <span>도장 ' + done + '/' + total + ' · 눌러서 완료 도장</span></h3>' +
      '<div class="dev-check" role="list" aria-label="월령별 발달 상태 체크">' +
      dev.map(function (g, gi) {
        return '<div class="dev-row is-current" role="listitem"><span class="dev-domain">' + esc(g.domain) + '</span>' +
            '<ul class="dev-items">' + g.items.map(function (t, ii) {
              const key = devItemKey(stage, gi, ii);
              const on = lsGet(ck(K.devPrefix + key)) === '1';
              return '<li><button type="button" class="dev-item' + (on ? ' is-stamped' : '') + (devStampFx === key ? ' is-fresh' : '') + '" data-act="dev-stamp" data-dev="' + key + '" aria-pressed="' + on + '">' +
                  '<span class="dev-txt">' + esc(t) + '</span>' +
                  '<span class="dev-stamp" aria-hidden="true">짱!</span>' +
                '</button></li>';
            }).join('') + '</ul></div>';
      }).join('') +
      '</div>' +
      '<p class="fine">발달은 아이마다 속도가 달라요 · 체크는 참고용이고, 걱정되는 점은 영유아 검진에서 꼭 상담해 주세요.</p>';
  }

  function checkupSubTabsHtml() {
    const onOral = checkupTab === 'oral';
    return '<div class="chk-tabs" role="tablist" aria-label="건강검진 · 치아검진">' +
        '<button type="button" role="tab" id="chkTab-health" class="chk-tab' + (!onOral ? ' is-active' : '') + '" aria-selected="' + (!onOral) + '" aria-controls="chkPane-health" data-act="checkup-tab" data-tab="health">🩺 건강검진 (1~8차)</button>' +
        '<button type="button" role="tab" id="chkTab-oral" class="chk-tab' + (onOral ? ' is-active' : '') + '" aria-selected="' + onOral + '" aria-controls="chkPane-oral" data-act="checkup-tab" data-tab="oral">🦷 치아검진 (1~4차)</button>' +
      '</div>';
  }

  function buildCheckupAction(stage, now) {
    const nowT = now || Date.now();
    const isOral = checkupTab === 'oral';
    const kind = isOral ? 'oral' : 'health';
    const s = checkupSummary(stage, nowT, kind);
    const items = s.list;
    const doneN = items.filter(function (x) { return x.state === 'done'; }).length;
    const paneStart = '<div class="chk-pane" id="chkPane-' + kind + '" role="tabpanel" aria-labelledby="chkTab-' + kind + '">';
    if (isOral) {
      return checkupSubTabsHtml() + paneStart +
        checkupSummaryCardHtml(s) +
        '<h3 class="sect-title">영유아 구강(치아)검진 <span>1~4차 · 완료 ' + doneN + '/' + items.length + '</span></h3>' +
        '<ul class="vax-list">' + items.map(function (x) { return checkupRowHtml(x, nowT); }).join('') + '</ul>' +
        '<p class="fine">영유아 구강검진은 생후 18개월 이후 30개월마다 이어서 받아요 · 정확한 검진 가능 기간과 비용은 국민건강보험공단·치과에서 확인해 주세요.</p>' +
        clinicSectionHtml('chk') +
        '</div>';
    }
    return checkupSubTabsHtml() + paneStart +
      babyMomentHtml(stage) +
      checkupSummaryCardHtml(s) +
      devCheckHtml(stage) +
      '<h3 class="sect-title">영유아 건강검진 <span>1~8차 · 완료 ' + doneN + '/' + items.length + '</span></h3>' +
      '<ul class="vax-list">' + items.map(function (x) { return checkupRowHtml(x, nowT); }).join('') + '</ul>' +
      '<p class="fine">영유아 건강검진은 국가 건강검진으로 권장 시기에 맞춰 받아요 · 정확한 검진 가능 기간과 문진표는 국민건강보험공단·소아과에서 확인해 주세요.</p>' +
      clinicSectionHtml('chk') +
      '</div>';
  }

  function buildVaccineAction(stage, day, now) {
    if (vaxFolder === 'checkup') return vaxFolderTabsHtml() + buildCheckupAction(stage, now);
    const s = vaxSummary(stage, now);
    const filter = (vaxFilter === 'all' || vaxFilter === 'done') ? vaxFilter : 'upcoming';
    const chips =
      '<button type="button" class="filter-chip" data-act="vax-filter" data-filter="upcoming" aria-pressed="' + (filter === 'upcoming') + '">다가오는 접종 ' + (s.due.length + s.nextGroup.length) + '</button>' +
      '<button type="button" class="filter-chip" data-act="vax-filter" data-filter="all" aria-pressed="' + (filter === 'all') + '">전체 월령 ' + VAX_DOSES.length + '</button>' +
      '<button type="button" class="filter-chip" data-act="vax-filter" data-filter="done" aria-pressed="' + (filter === 'done') + '">완료함 ' + s.done.length + '</button>';
    let body = '';
    if (filter === 'all') {
      VAX_GROUPS.forEach(function (g) {
        const items = s.list.filter(function (x) { return x.d.group === g.id; });
        if (!items.length) return;
        const grpDue = items.filter(function (x) { return x.state === 'due'; }).length;
        const grpDone = items.filter(function (x) { return x.state === 'done'; }).length;
        body += '<h3 class="sect-title">' + esc(g.label) + ' <span>' + items.length + '종' + (grpDue ? ' · 지금 ' + grpDue + '종' : '') + (grpDone ? ' · 완료 ' + grpDone : '') + '</span></h3>' +
          '<ul class="vax-list">' + items.map(vaxRowHtml).join('') + '</ul>';
      });
    } else if (filter === 'done') {
      if (!s.done.length) {
        body = '<p class="empty">아직 완료 기록이 없어요.<br>접종한 항목을 ‘접종 완료’로 눌러 기록해 보세요.</p>';
      } else {
        const doneSorted = s.done.slice().sort(function (a, b) {
          const da = (a.rec && a.rec.date) || '', db = (b.rec && b.rec.date) || '';
          return db < da ? -1 : (db > da ? 1 : 0);
        });
        body = '<h3 class="sect-title">완료한 접종 <span>' + doneSorted.length + '종</span></h3>' +
          '<ul class="vax-list">' + doneSorted.map(vaxRowHtml).join('') + '</ul>';
      }
    } else {
      const parts = [];
      if (s.due.length) {
        parts.push('<h3 class="sect-title">이번 달 챙길 접종 <span>' + s.due.length + '종 · 지금이 접종 시기</span></h3>' +
          '<ul class="vax-list">' + s.due.map(vaxRowHtml).join('') + '</ul>');
      }
      if (s.nextUp) {
        const g = vaxGroup(s.nextUp.d.group);
        parts.push('<h3 class="sect-title">다가오는 접종 <span>' + esc(g.label) + ' · ' + s.nextGroup.length + '종 · D-' + s.nextUp.diff + '</span></h3>' +
          '<ul class="vax-list">' + s.nextGroup.map(vaxRowHtml).join('') + '</ul>');
      }
      if (s.overdue.length) {
        parts.push('<h3 class="sect-title">지난 일정 확인 <span>' + s.overdue.length + '종 · 이미 맞았다면 체크</span></h3>' +
          '<ul class="vax-list">' + s.overdue.map(vaxRowHtml).join('') + '</ul>');
      }
      if (!parts.length) parts.push('<p class="empty">다가오는 접종이 없어요.</p>');
      body = parts.join('');
    }
    return vaxFolderTabsHtml() + vaxSummaryCardHtml(s) +
      vaxImminentHtml(s.age, now) +
      vaxRemindCardHtml(now) +
      '<div class="filter-row vax-tabs" role="group" aria-label="예방접종 목록 필터">' + chips + '</div>' +
      body +
      '<p class="fine">질병관리청 국가필수예방접종(NIP) 표준예방접종 일정 기준이에요 · 아이마다 접종 시기와 백신 종류(혼합백신 · RV1/RV5 · 일본뇌염 불활성화/약독화)는 소아과에서 확인해 주세요.</p>' +
      clinicSectionHtml('vax');
  }

  function buildCheckupGuide(stage, now) {
    const isOral = checkupTab === 'oral';
    const s = checkupSummary(stage, now, isOral ? 'oral' : 'health');
    const name = getName();
    let lead;
    if (s.due.length) lead = '지금 ' + esc(name) + '는 <strong>' + esc(ageLineText(stage)) + '</strong> · <strong>' + esc(s.due[0].d.name) + '</strong> 대상 시기예요 (' + esc(s.due[0].d.period) + '). 검진 기한은 ' + esc(vaxFmtDate(ymd(s.due[0].endDate))) + '까지예요.';
    else if (s.nextUp) lead = '다음 검진은 <strong>' + esc(s.nextUp.d.name) + '</strong> · ' + esc(s.nextUp.d.period) + ' · ' + esc(vaxFmtDay(s.nextUp.date)) + '부터예요 (D-' + s.nextUp.diff + ').';
    else lead = isOral ? '지금은 남은 구강검진 일정을 모두 마쳤어요.' : '지금은 남은 건강검진 일정을 모두 마쳤어요.';
    const headTitle = isOral ? '영유아 구강(치아)검진 준비' : '영유아 건강검진 준비';
    const intro = isOral
      ? '구강검진 당일에는 아이 건강수첩과 예방접종 수첩을 챙기고, 평소 칫솔질 횟수·간식 습관·씹는 모습을 메모해 가면 좋아요.'
      : '검진 당일에는 아이 건강수첩, 예방접종 수첩, 문진표를 챙기고 평소 수면·수유·식사·배변을 메모해 가면 좋아요.';
    const steps = isOral
      ? [
          ['치과 검진기관 확인', '구강검진은 검진기관으로 지정된 치과에서 받아요. 아이가 편한 시간에 예약해 주세요.'],
          ['치아 상태 · 칫솔질 습관', '충치(우식)와 칫솔질 습관을 확인하고, 불소 도포·불소 치약 사용법을 물어보세요.'],
          ['받은 날짜 · 소견 기록', '받은 날짜와 치과에서 들은 내용을 ‘치아검진’ 탭에 남겨 두면 다음 검진에 챙기기 쉬워요.']
        ]
      : [
          ['건강수첩 · 문진표', '문진표는 검진기관에서 받거나 건강보험공단에서 미리 작성할 수 있어요.'],
          ['성장 · 발달 확인', '키·몸무게·머리둘레를 재고 발달 선별검사를 함께 해요. 궁금한 점은 메모해 가서 물어보세요.'],
          ['받은 날짜 · 키·몸무게 기록', '검진일을 누르면 키·몸무게와 또래 평균 비교를 적을 수 있어요. 다음 검진에서 비교하기 좋아요.']
        ];
    const sub = isOral ? '영유아 구강검진 1~4차 · 국가 무료 구강검진' : '영유아 건강검진 1~8차 · 국가 무료 건강검진';
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-shield"></use></svg><b>' + headTitle + '</b></div>' +
        '<p>' + lead + '</p>' +
        '<p>' + esc(intro) + '</p>' +
      '</div>' +
      '<h3 class="sect-title">검진 전 이렇게 챙겨요 <span>' + sub + '</span></h3>' +
      '<div class="recipe-list">' +
        steps.map(function (st, i) { return '<div class="recipe"><span class="r-step">' + (i + 1) + '</span><div><b>' + esc(st[0]) + '</b><span>' + esc(st[1]) + '</span></div></div>'; }).join('') +
      '</div>' +
      '<div class="vax-nip"><div class="vax-nip-txt"><b>국민건강보험공단</b><span>' + (isOral ? '구강검진 기간 조회 · 검진기관 찾기' : '영유아 검진 기간 조회 · 검진기관 찾기') + '</span></div>' +
        '<a class="btn btn-sm btn-soft" href="https://www.nhis.or.kr" target="_blank" rel="noopener noreferrer">공단 홈페이지</a></div>' +
      '<p class="fine">검진 시기와 항목은 국민건강보험공단과 검진기관 안내를 확인해 주세요.</p>';
  }

  function buildVaccineGuide(stage, day, now) {
    if (vaxFolder === 'checkup') return buildCheckupGuide(stage, now);
    const s = vaxSummary(stage, now);
    const t = getLastTemp(now);
    const hasT = hasTempReading(t);
    const ts = hasT ? tempStatus(t.value) : null;
    const fever = hasT && t.value >= 37.5;
    let tempMsg;
    if (!hasT) tempMsg = '아직 체온 기록이 없어요. 접종 전에 체온을 한 번 재서 기록해 두면 좋아요.';
    else if (t.value >= 38.0) tempMsg = '지금은 발열이 있어요. 접종 전에 소아과에 먼저 전화해 일정을 조정하세요.';
    else if (fever) tempMsg = '미열이에요. 컨디션을 살피고 접종 전 소아과에 한 번 확인해 주세요.';
    else tempMsg = '컨디션이 좋으면 예방접종을 받을 수 있어요. 접종 수첩과 편한 옷을 챙기세요.';
    const overdueTip = s.overdue.length
      ? '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>기록이 없는 지난 일정이 ' + s.overdue.length + '종 있어요 (' +
          esc(s.overdue.slice(0, 4).map(function (x) { return x.title; }).join(', ') + (s.overdue.length > 4 ? ' 등' : '')) +
          '). 이미 맞았다면 왼쪽 목록에서 완료 체크하고 접종일을 남겨 주세요.</span></div>'
      : '';
    return '<div class="ai-card' + (fever ? ' is-warn' : '') + '">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-thermo"></use></svg><b>접종 전 · 오늘 체온 체크</b></div>' +
        (hasT
          ? '<p>지금 체온 <strong>' + t.value.toFixed(1) + '°C · ' + esc(ts.label) + '</strong> (' + (t.base ? '기본 예시 체온' : fmtTime(t.at) + ' 기록' + (t.voice ? ' · 말로 기록' : '')) + ')</p>'
          : '<p>지금 체온 <strong>기록 없음</strong></p>') +
        '<p>' + esc(tempMsg) + '</p>' +
        '<button type="button" class="btn btn-soft btn-block vax-guide-btn" data-act="vax-open-hospital"><svg class="ic" aria-hidden="true"><use href="#i-thermo"></use></svg>병원·체온 위젯에서 체온·해열제 기록하기</button>' +
      '</div>' +
      overdueTip +
      '<h3 class="sect-title">접종 후 이렇게 챙겨요 <span>24~48시간</span></h3>' +
      '<div class="recipe-list">' +
        '<div class="recipe"><span class="r-step">1</span><div><b>병원에서 30분 지켜봐요</b><span>접종 후 30분은 병원에 머물며 급한 이상 반응이 없는지 확인해요.</span></div></div>' +
        '<div class="recipe"><span class="r-step">2</span><div><b>발열 · 붓기 · 보채기</b><span>24~48시간 안에 미열, 접종 부위 붉어짐·붓기, 보채는 모습이 흔해요. 대부분 1~2일 안에 가라앉아요.</span></div></div>' +
        '<div class="recipe"><span class="r-step">3</span><div><b>38.0°C 이상이면</b><span>생후 3개월 미만은 38.0°C 이상이면 바로 진료! 그 이후 월령은 소아과 지시대로 체중에 맞는 해열제를 먹여요.</span></div></div>' +
        '<div class="recipe"><span class="r-step">4</span><div><b>목욕 · 접종 부위</b><span>당일 목욕은 미지근한 물로 짧게 괜찮아요. 접종 부위는 문지르지 말고 깨끗하게 유지해요.</span></div></div>' +
      '</div>' +
      '<div class="vax-nip">' +
        '<div class="vax-nip-txt"><b>질병관리청 예방접종도우미</b><span>내 아이 접종 기록 조회 · 가까운 위탁의료기관 찾기</span></div>' +
        '<span class="nip-link-slot"></span>' +
      '</div>' +
      '<p class="fine">접종 여부와 시기는 소아과·보건소에서 최종 확인하세요. 인플루엔자는 생후 6개월부터 매년(첫 해 4주 간격 2회) 접종해요.</p>';
  }

  /* ---------- Shopping action & guide ---------- */
  function currentShop(stage) {
    const cats = SHOP[stage];
    if (!cats.some(function (c) { return c.id === shopCat; })) shopCat = cats[0].id;
    return { cats: cats, cat: cats.find(function (c) { return c.id === shopCat; }) };
  }

  function buildShoppingAction(stage, day, now) {
    const s = currentShop(stage);
    const cats = s.cats.map(function (c) {
      const on = c.id === shopCat;
      return '<button type="button" class="cat-btn" data-act="shop-cat" data-cat="' + c.id + '" aria-pressed="' + on + '">' +
          '<span><b>' + esc(c.name) + '</b><span>' + esc(c.sub) + ' · ' + c.items.length + '픽</span></span>' +
          '<svg class="ic cat-arrow" aria-hidden="true"><use href="#i-chevron-right"></use></svg>' +
        '</button>';
    }).join('');
    return '<div class="trend-legend" aria-label="트렌드 태그">' +
        ['#성수쇼룸감성', '#국민템', '#OOTD'].map(function (t) { return '<span class="trend-pill">' + esc(t) + '</span>'; }).join('') +
      '</div>' +
      '<h3 class="sect-title">MZ 육아 픽 룩북 <span>하트 탭 = 1초 북마크</span></h3>' +
      lookbookHtml(stage) +
      '<h3 class="sect-title">' + (stage === 'newborn' ? '신생아 요즘 엄마 픽' : (stage === 'toddler' ? '13개월 유아 요즘 엄마 픽' : '6개월 요즘 엄마 픽')) + ' <span>찜한 것 ' + cartCount() + '개</span></h3>' +
      '<div class="cat-list">' + cats + '</div>' +
      '<p class="fine">카테고리를 고르면 아래 AI 코치가 요즘 엄마들이 왜 찾는지와 추천 픽을 보여드려요.</p>';
  }

  function buildShoppingGuide(stage, day, now) {
    const s = currentShop(stage);
    const cat = s.cat;
    const items = cat.items.map(function (it) {
      const inCart = lsGet(ck(K.cartPrefix + it.sku)) === '1';
      return '<li class="item-card">' +
          (it.tag ? '<span class="item-tag">' + esc(it.tag) + '</span>' : '') +
          '<div class="item-top"><div><b>' + esc(it.name) + '</b><div class="item-spec">' + esc(it.spec) + '</div></div><span class="item-price">' + fmtWon(it.price) + '</span></div>' +
          '<div class="item-why">' + esc(it.why) + '</div>' +
          '<div class="item-actions"><button type="button" class="btn btn-sm ' + (inCart ? 'cart-btn' : 'btn-soft cart-btn') + '" data-act="cart" data-sku="' + it.sku + '" aria-pressed="' + inCart + '">' + (inCart ? '담았어요' : '담기') + '</button></div>' +
        '</li>';
    }).join('');
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>요즘 엄마들은 왜 찾나요?</b></div>' +
        '<p>' + esc(cat.reason) + '</p>' +
      '</div>' +
      '<h3 class="sect-title">' + esc(cat.name) + ' 추천 픽 <span>' + cat.items.length + '개</span></h3>' +
      '<ul class="item-list">' + items + '</ul>' +
      '<p class="fine">예시 상품·가격이에요 · 실제 구매 연결은 다음 단계에서 판매처로 이어져요.</p>';
  }

  /* ---------- Photo action & guide ---------- */
  function photoCardHtml(p, stage, now) {
    const tagLabel = TAGS[p.tag] || TAGS.smile;
    if (!p.uploaded) {
      return '<figure class="photo-card is-sample">' +
          '<img src="' + p.src + '" alt="' + esc(tagLabel + ' 사진 · ' + p.time + ' · ' + p.caption) + '">' +
          '<figcaption class="photo-cap">' +
            '<div class="photo-meta"><span class="photo-tag">#' + esc(tagLabel) + '</span><span class="photo-time">' + esc(p.time) + '</span></div>' +
            '<div class="photo-note">' + esc(p.caption) + '</div>' +
          '</figcaption>' +
        '</figure>';
    }
    const deco = photoDecoOf(p);
    const ageTag = photoAgeTag(stage, p.date, now);
    const sticker = deco.sticker !== 'none' ? photoStickerLabel(deco.sticker) : '';
    const pid = esc(p.id);
    return '<figure class="photo-card has-deco" data-photo-card="' + pid + '">' +
        '<div class="photo-frame pframe-' + deco.frame + '" data-photo-frame="' + pid + '">' +
          '<img src="' + p.src + '" alt="' + esc(tagLabel + ' 사진 · ' + p.date + ' · ' + p.caption) + '">' +
          (deco.badge ? '<span class="photo-badge">' + esc(ageTag) + '</span>' : '') +
          (sticker ? '<span class="photo-sticker">' + esc(sticker) + '</span>' : '') +
        '</div>' +
        '<figcaption class="photo-cap">' +
          '<div class="photo-meta"><span class="photo-tag">#' + esc(tagLabel) + '</span><span class="photo-time">' + esc(p.date) + '</span></div>' +
          '<div class="photo-age-line">' + esc(ageTag) + '</div>' +
          (p.memo ? '<div class="photo-note">📝 ' + esc(p.memo) + '</div>' : '<div class="photo-note photo-caption">' + esc(p.caption) + '</div>') +
          '<div class="photo-editor">' +
            '<div class="pe-row">' +
              '<label class="pe-field"><span>촬영일</span><input type="date" id="pd-' + pid + '" class="pe-input" data-photo-date="' + pid + '" aria-label="촬영일 선택" value="' + esc(p.date) + '" max="' + ymd(now) + '"></label>' +
              '<label class="pe-field pe-grow"><span>메모</span><input type="text" id="pm-' + pid + '" class="pe-input" data-photo-memo="' + pid + '" maxlength="60" placeholder="예: 첫 뒤집기 · 50일" value="' + esc(p.memo) + '"></label>' +
            '</div>' +
            '<div class="pe-chips-row"><span class="pe-label">배지</span>' +
              '<button type="button" class="pe-chip' + (deco.badge ? ' is-on' : '') + '" data-act="photo-badge" data-photo="' + pid + '" aria-pressed="' + deco.badge + '">D+일수 · 개월수</button>' +
            '</div>' +
            '<div class="pe-chips-row"><span class="pe-label">스티커</span>' +
              PHOTO_STICKERS.map(function (s) {
                return '<button type="button" class="pe-chip' + (deco.sticker === s.id ? ' is-on' : '') + '" data-act="photo-sticker" data-photo="' + pid + '" data-sticker="' + s.id + '" aria-pressed="' + (deco.sticker === s.id) + '">' + esc(s.label) + '</button>';
              }).join('') +
            '</div>' +
            '<div class="pe-chips-row"><span class="pe-label">프레임</span>' +
              PHOTO_FRAMES.map(function (f) {
                return '<button type="button" class="pe-swatch' + (deco.frame === f.id ? ' is-on' : '') + '" data-act="photo-frame" data-photo="' + pid + '" data-frame="' + f.id + '" aria-pressed="' + (deco.frame === f.id) + '" aria-label="' + esc(f.label + ' 프레임') + '"><i style="background:' + f.color + '"></i>' + esc(f.label) + '</button>';
              }).join('') +
            '</div>' +
            '<div class="photo-actions">' +
              '<button type="button" class="btn btn-soft btn-sm photo-save-btn" data-act="photo-decorate-save" data-photo="' + pid + '">⬇️ 꾸민 사진 저장</button>' +
              '<div class="photo-row-btns">' +
                '<button type="button" class="photo-tag-btn" data-act="photo-tag" data-photo="' + pid + '">태그 바꾸기 · #' + esc(tagLabel) + '</button>' +
                '<button type="button" class="photo-del-btn" data-act="photo-del" data-photo="' + pid + '" aria-label="' + esc('이 사진 삭제 · ' + p.caption + ' · ' + p.date) + '"><svg class="ic" aria-hidden="true"><use href="#i-trash"></use></svg>삭제</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</figcaption>' +
      '</figure>';
  }

  function buildPhotoAction(stage, day, now) {
    const photos = allPhotos();
    const counts = { all: photos.length, smile: 0, ootd: 0, roll: 0, afterfeed: 0 };
    photos.forEach(function (p) { if (counts[p.tag] != null) counts[p.tag]++; });
    const ageLabels = [];
    photos.forEach(function (p) {
      if (!p.uploaded) return;
      const lbl = ageMonthsText(photoDayNumber(stage, p.date, now));
      if (ageLabels.indexOf(lbl) < 0) ageLabels.push(lbl);
    });
    if (photoAgeFilter !== 'all' && ageLabels.indexOf(photoAgeFilter) < 0) photoAgeFilter = 'all';
    const shown = photos.filter(function (p) {
      if (photoFilter !== 'all' && p.tag !== photoFilter) return false;
      if (photoAgeFilter !== 'all') {
        if (!p.uploaded) return false;
        if (ageMonthsText(photoDayNumber(stage, p.date, now)) !== photoAgeFilter) return false;
      }
      return true;
    });
    const filters = ['all', 'smile', 'ootd', 'roll', 'afterfeed'].map(function (f) {
      return '<button type="button" class="filter-chip" data-act="filter" data-filter="' + f + '" aria-pressed="' + (photoFilter === f) + '">' + (f === 'all' ? '' : '#') + esc(TAGS[f]) + ' ' + counts[f] + '</button>';
    }).join('');
    const ageFilters = ['all'].concat(ageLabels).map(function (a) {
      return '<button type="button" class="filter-chip" data-act="photo-age-filter" data-age="' + esc(a) + '" aria-pressed="' + (photoAgeFilter === a) + '">' + (a === 'all' ? '월령 전체' : esc(a)) + '</button>';
    }).join('');
    const grid = shown.length ? shown.map(function (p) { return photoCardHtml(p, stage, now); }).join('') : '<p class="empty">' + (photos.length ? '이 조건의 사진이 아직 없어요. 사진을 추가하거나 다른 필터를 골라 보세요.' : '아직 성장컷이 없어요 · 📷 바로 찍기나 🖼️ 사진 올리기로 첫 컷을 남겨 보세요.') + '</p>';
    const pickIds = ['look-ootd', (LOOKBOOK[stage] && LOOKBOOK[stage][0]) ? LOOKBOOK[stage][0].id : ''].filter(Boolean);
    return '<h3 class="sect-title">MZ 육아 픽 무드 <span>하트 탭 = 1초 북마크</span></h3>' +
      lookbookHtml(stage, pickIds) +
      '<div class="photo-head"><b>오늘의 성장컷</b><span>오늘 ' + photos.length + '컷 · AI 자동 정리</span></div>' +
      '<div class="photo-pick-row">' +
        '<label class="btn btn-primary upload-btn" for="photoCameraInput">📷 바로 찍기</label>' +
        '<label class="btn btn-soft upload-btn" for="photoInput">🖼️ 사진 올리기</label>' +
      '</div>' +
      '<input type="file" id="photoCameraInput" class="sr-only" accept="image/*" capture="environment">' +
      '<input type="file" id="photoInput" class="sr-only" accept="image/*">' +
      (uploadError ? '<p class="upload-error" role="alert">' + esc(uploadError) + '</p>' : '') +
      '<div class="filter-row" role="group" aria-label="사진 태그 필터">' + filters + '</div>' +
      '<div class="filter-row photo-age-filter" role="group" aria-label="사진 월령 필터">' + ageFilters + '</div>' +
      '<div class="photo-grid">' + grid + '</div>';
  }

  function buildPhotoGuide(stage, day, now) {
    const photos = allPhotos();
    const counts = { smile: 0, ootd: 0, roll: 0, afterfeed: 0 };
    photos.forEach(function (p) { if (counts[p.tag] != null) counts[p.tag]++; });
    const topTag = TAG_ORDER.slice().sort(function (a, b) { return counts[b] - counts[a]; })[0];
    const cover = photos[0];
    const lastShare = Number(lsGet(ck(K.lastShare))) || 0;
    const members = [
      { cls: 'a-mom', init: '엄', name: '엄마 (예원)', idle: '지금 함께 보는 중' },
      { cls: 'a-dad', init: '아', name: '아빠', idle: '1시간 전 확인' },
      { cls: 'a-gma', init: '할', name: '할머니', idle: '오늘 2번 열람' }
    ].map(function (m) {
      return '<li class="family-item">' +
          '<span class="avatar ' + m.cls + '" aria-hidden="true">' + m.init + '</span>' +
          '<span class="family-text"><b>' + m.name + '</b><span>' + (lastShare ? '방금 공유받음' : m.idle) + '</span></span>' +
          '<span class="share-on">공유 중</span>' +
        '</li>';
    }).join('');
    const moodCard = '<div class="mood-card">' +
        '<div class="mood-head"><b>오늘의 무드 카드</b><span>스토리 카드</span></div>' +
        '<div class="mood-body">' +
          (cover ? '<span class="mood-frame"><img src="' + cover.src + '" alt=""></span>' : '') +
          (photos.length
            ? '<p class="mood-quote">“오늘 가장 많이 담긴 순간은 #' + esc(TAGS[topTag] || TAGS.smile) + '”<br>' + esc(getName()) + '의 하루를 스토리 카드로 담았어요.</p>'
            : '<p class="mood-quote">아직 성장컷이 없어요.<br>' + esc(getName()) + '의 첫 순간을 사진으로 남겨 보세요.</p>') +
        '</div>' +
      '</div>';

    return moodCard +
      '<h3 class="sect-title">가족 공유 <span>엄마 · 아빠 · 할머니</span></h3>' +
      '<ul class="family-list">' + members + '</ul>' +
      '<button type="button" class="btn btn-primary btn-block" data-act="share-family">' +
        '<svg class="ic" aria-hidden="true"><use href="#i-share"></use></svg>' +
        (lastShare ? '오늘의 무드 카드 다시 공유하기' : '오늘의 무드 카드 1탭으로 가족에게 공유') +
      '</button>' +
      (lastShare ? '<p class="fine">' + fmtElapsed(now - lastShare) + ' 전에 가족 3명에게 공유했어요.</p>' : '<p class="fine">공유하면 가족 알림으로 오늘의 무드 카드가 가요.</p>') +
      '<div class="ai-card" style="margin-top:12px">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>오늘의 자동 정리</b></div>' +
        (photos.length
          ? '<p>#웃는얼굴 ' + counts.smile + '장 · #OOTD ' + counts.ootd + '장 · #첫뒤집기 ' + counts.roll + '장 · #수유 후 ' + counts.afterfeed + '장. 오늘의 무드는 <strong>#' + esc(TAGS[topTag] || TAGS.smile) + '</strong>이에요.</p>'
          : '<p>아직 사진이 없어요. 첫 성장컷을 올리면 오늘의 무드를 정리해 드려요.</p>') +
      '</div>';
  }

  /* =========================================================
     SNS 스튜디오 — card maker, AI caption & monetization
     ========================================================= */
  function snsState() {
    const tpl = lsGet(K.snsTpl);
    const ratio = lsGet(K.snsRatio);
    const tone = lsGet(K.snsTone);
    return {
      tpl: (tpl === 'ootd' || tpl === 'item') ? tpl : 'growth',
      ratio: ratio === 'feed' ? 'feed' : 'story',
      tone: (tone === 'mz' || tone === 'info') ? tone : 'diary',
      grain: lsGet(K.snsGrain) !== '0',
      dday: lsGet(K.snsDday) !== '0',
      mark: lsGet(K.snsMark) !== '0'
    };
  }

  function snsDDay(stage) { return 'D+' + Math.max(0, ageDaysFor(stage)); }
  function snsDays(stage) { return Math.max(0, ageDaysFor(stage)); }
  function snsAgeWord(stage) { return ageWordText(ageDaysFor(stage)); }

  function snsPhotoFor(kind, stage) {
    const ups = getUploadedPhotos();
    if (kind === 'growth') {
      if (ups.length) return { src: ups[0].data, uploaded: true };
      return { src: '/assets/trend-photo-2.jpg', uploaded: false };
    }
    if (kind === 'ootd') {
      const ootd = ups.find(function (p) { return p.tag === 'ootd'; });
      if (ootd) return { src: ootd.data, uploaded: true };
      if (ups.length) return { src: ups[0].data, uploaded: true };
      return { src: '/assets/trend-photo-1.jpg', uploaded: false };
    }
    return { src: '/assets/trend-shop-1.jpg', uploaded: false };
  }

  function snsItemPick(stage) {
    const cats = SHOP[stage] || [];
    let booked = null, first = null;
    cats.forEach(function (c) {
      c.items.forEach(function (it) {
        if (!first) first = it;
        if (lsGet(ck(K.cartPrefix + it.sku)) === '1') booked = it;
      });
    });
    const item = booked || first || { sku: 'nb-swaddle', name: '버터플라이 스와들 스카프', spec: '모로반사 진정 · 0~3개월', price: 32900, tag: '#인스타인기', why: '밤 수면 루틴의 첫 단추' };
    return { item: item, booked: !!booked };
  }

  const SNS_OOTD = { title: '크림 니트 & 버킷햇 룩', mood: '#오하운' };

  function snsSummary(day) {
    return '분유 ' + day.totalMl + 'ml · 수면 ' + fmtDur(day.sleepMin) + ' · 기저귀 ' + day.diaperTotal + '회';
  }

  function snsHashtags(stage, tpl, tone) {
    const ddayTag = snsAgeHashtag(stage);
    if (tone === 'diary') {
      if (tpl === 'growth') return ['#육아일기', '#성장기록', '#인스타스토리', ddayTag];
      if (tpl === 'ootd') return ['#아기OOTD', '#오늘의무드', '#육아일기', '#성수쇼룸감성'];
      return ['#육아일기', '#내돈내산', '#육아템', '#애기어때홈보드'];
    }
    if (tone === 'mz') {
      if (tpl === 'growth') return ['#오하운', '#육아기록', '#아기스타그램', '#담백육아'];
      if (tpl === 'ootd') return ['#오하운', '#아기OOTD', '#육아기록', '#크림니트룩'];
      return ['#오하운', '#육아기록', '#내돈내산', '#육아템픽'];
    }
    if (tpl === 'growth') return ['#육아정보', '#성장기록', '#내돈내산', '#육아템추천', '#공구문의'];
    if (tpl === 'ootd') return ['#아기OOTD', '#내돈내산', '#육아템추천', '#공구문의'];
    return ['#내돈내산', '#육아템추천', '#공구예정', '#공구문의', '#육아정보'];
  }

  function snsCaption(stage, day, now, st) {
    const name = getName();
    const dday = snsDDay(stage);
    const days = snsDays(stage);
    const sum = snsSummary(day);
    let text;
    if (st.tpl === 'growth') {
      if (st.tone === 'diary') {
        text = '오늘은 ' + name + '가 세상에 온 지 ' + days + '일째 되는 날 🤍\n' +
          sum + '. 숫자로 남기면 작아 보여도, ' + name + '에게는 하루 종일 정성을 다 쏟은 시간이에요.\n' +
          '창가에 비친 빛처럼 포근한 하루였길. 내일은 오늘보다 한 뼘 더 자란 ' + name + '를 만나요.';
      } else if (st.tone === 'mz') {
        text = name + ' ' + dday + ' 기록 ✨\n' +
          sum + '\n' +
          '성장은 숫자로 남겨야 직성이 풀려서 오늘도 인스타가 기록 담당. 오하운은 내일도 계속된다 🤍';
      } else {
        text = name + ' ' + dday + ' 성장 기록 공유해요 🍼\n' +
          '· ' + sum + '\n' +
          '· ' + snsAgeWord(stage) + ' 아기들은 이 정도 페이스가 일반적이에요.\n' +
          '같은 개월수 엄마들께 도움 되라고 정리해 두니 저장해 두세요! 공구·육아템 정보 문의는 댓글이나 DM으로 주세요.';
      }
    } else if (st.tpl === 'ootd') {
      if (st.tone === 'diary') {
        text = '오늘의 ' + name + '는 ' + SNS_OOTD.title + ' 🍂\n' +
          '창가 햇살 아래 앉혀 두니 그냥 화보가 돼 버렸어요. 오늘의 무드는 성수 쇼룸 감성.\n' +
          '작은 버킷햇이 참 잘 어울리는 요즘이에요 🤍';
      } else if (st.tone === 'mz') {
        text = '오늘의 #아기OOTD · ' + SNS_OOTD.title + '\n' +
          '오하운은 못 참지. 성수 쇼룸에서 막 찍어 온 듯한 무드 🤍\n' +
          '오늘의 무드는 ‘크림 + 베이지’, 저장해 두고 겨울 룩북으로 써먹기.';
      } else {
        text = '오늘의 #아기OOTD 공유해요 👗\n' +
          '· ' + SNS_OOTD.title + ' 조합\n' +
          '· 무향 세제로 세탁해서 더 포근해요\n' +
          '· 버킷햇은 6개월 기준 70~80 사이즈예요\n' +
          '오늘 입은 아이템 정보 필요하면 댓글로 ‘OOTD 문의’ 남겨 주세요!';
      }
    } else {
      const item = snsItemPick(stage).item;
      if (st.tone === 'diary') {
        text = '드디어 내돈내산으로 데려온 ' + item.name + ' 🤍\n' +
          item.why + '. 직접 써 보고 나니 왜 다들 추천하는지 알겠어요.\n' +
          item.name + '와 함께하는 요즘, ' + name + '의 하루가 한결 편안해졌어요.';
      } else if (st.tone === 'mz') {
        text = item.name + ' 내돈내산 후기 🛍️\n' +
          item.spec + ' · ' + fmtWon(item.price) + '\n' +
          '이 가격이면 가성비 인정. 공구 예정 있으니 알림 켜 두세요 🤍';
      } else {
        text = '내돈내산 #육아템 픽 · ' + item.name + '\n' +
          '· ' + item.spec + '\n' +
          '· 가격 ' + fmtWon(item.price) + '\n' +
          '· 한 줄 후기: ' + item.why + '\n' +
          '직접 써 보니 만족도 높아요. 공구 예정 있어요. 필요하신 분은 댓글에 ‘공구 문의’ 남겨 주세요!';
      }
    }
    const tags = snsHashtags(stage, st.tpl, st.tone);
    return { text: text, tags: tags, full: text + '\n\n' + tags.join(' ') };
  }

  function snsStoryText(stage, day, now, st) {
    const name = getName();
    const dday = snsDDay(stage);
    if (st.tpl === 'growth') {
      return '✨ ' + name + '의 ' + dday + ' 성장 기록\n분유 ' + day.totalMl + 'ml · 수면 ' + fmtDur(day.sleepMin) + '\n#성장기록 #인스타스토리 #육아기록';
    }
    if (st.tpl === 'ootd') {
      return '👗 오늘의 #아기OOTD\n' + SNS_OOTD.title + ' · ' + SNS_OOTD.mood + '\n#아기OOTD #오늘의무드';
    }
    const item = snsItemPick(stage).item;
    return '🛍️ 내돈내산 ' + item.name + '\n' + item.spec + ' · ' + fmtWon(item.price) + '\n#내돈내산 #육아템추천 #공구예정';
  }

  function snsCardHtml(stage, day, now, st) {
    const name = getName();
    const dday = snsDDay(stage);
    const badge = st.dday ? '<span class="sns-dday">' + esc(dday) + ' · ' + esc(ageMonthsText(Math.max(0, ageDaysFor(stage)))) + '</span>' : '';
    const mark = st.mark ? '<span class="sns-mark"><svg class="ic" aria-hidden="true"><use href="#i-daisy"></use></svg>' + esc(name) + ' 홈보드</span>' : '';
    let inner = '';
    if (st.tpl === 'growth') {
      const ph = snsPhotoFor('growth', stage);
      inner =
        '<img class="sns-card-img" src="' + esc(ph.src) + '" alt="">' +
        '<span class="sns-scrim" aria-hidden="true"></span>' +
        '<span class="sns-card-top">' + badge + '</span>' +
        '<div class="sns-card-body">' +
          '<span class="sns-kicker">GROWING UP · ' + (stage === 'solids' ? '6 MONTHS' : (stage === 'toddler' ? '13 MONTHS' : '42 DAYS')) + '</span>' +
          '<h3 class="sns-title">' + esc(name) + '의<br>' + esc(dday) + ' 성장 기록</h3>' +
          '<p class="sns-line">분유 ' + day.totalMl + 'ml · 수면 ' + fmtDur(day.sleepMin) + '</p>' +
          '<div class="sns-tags"><span>#성장기록</span><span>#인스타스토리</span></div>' +
          mark +
        '</div>';
    } else if (st.tpl === 'ootd') {
      const ph = snsPhotoFor('ootd', stage);
      inner =
        '<div class="sns-photo-wrap">' +
          '<img class="sns-card-img" src="' + esc(ph.src) + '" alt="">' +
          '<span class="sns-card-top">' + badge + '<span class="sns-mini-tag">#OOTD</span></span>' +
        '</div>' +
        '<div class="sns-card-body">' +
          '<span class="sns-kicker">TODAY’S OOTD</span>' +
          '<h3 class="sns-title">오늘의<br>#아기OOTD</h3>' +
          '<p class="sns-line">' + esc(SNS_OOTD.title) + '</p>' +
          '<div class="sns-tags"><span>#오하운</span><span>#성수쇼룸감성</span></div>' +
          mark +
        '</div>';
    } else {
      const pick = snsItemPick(stage);
      inner =
        '<div class="sns-photo-wrap">' +
          '<img class="sns-card-img" src="/assets/trend-shop-1.jpg" alt="">' +
          '<span class="sns-card-top"><span class="sns-badge-pair"><span class="sns-badge-in">#내돈내산</span><span class="sns-badge-peach">#공구예정</span></span>' + badge + '</span>' +
        '</div>' +
        '<div class="sns-card-body">' +
          '<span class="sns-kicker">MOM’S PICK · 내돈내산</span>' +
          '<h3 class="sns-title">' + esc(pick.item.name) + '</h3>' +
          '<p class="sns-line">' + esc(pick.item.spec) + '</p>' +
          '<span class="sns-price">' + fmtWon(pick.item.price) + '</span>' +
          mark +
        '</div>';
    }
    return '<article class="sns-card is-' + st.tpl + (st.ratio === 'feed' ? ' is-feed' : '') + (st.grain ? ' is-grain' : '') + '" id="snsCard" data-tpl="' + esc(st.tpl) + '" data-ratio="' + esc(st.ratio) + '" aria-label="SNS 카드 미리보기">' +
      inner +
      (st.grain ? '<span class="sns-grain" aria-hidden="true"></span>' : '') +
    '</article>';
  }

  function snsFlashHtml(kind) {
    if (!snsFlash || snsFlash.kind !== kind) return '';
    return '<p class="sns-flash" role="status">' + esc(snsFlash.text) + '</p>';
  }

  function buildSnsAction(stage, day, now) {
    const st = snsState();
    const dday = snsDDay(stage);
    const tpls = [
      { id: 'growth', label: '✨ ' + dday + ' 성장 기록' },
      { id: 'ootd', label: '👗 오늘의 #아기OOTD' },
      { id: 'item', label: '🛍️ 내돈내산 #육아템 픽' }
    ];
    const tplBtns = tpls.map(function (t) {
      const on = st.tpl === t.id;
      return '<button type="button" class="sns-tpl-chip" data-act="sns-tpl" data-tpl="' + t.id + '" aria-pressed="' + on + '">' + esc(t.label) + '</button>';
    }).join('');

    const ratioBtns =
      '<button type="button" class="sns-seg-btn" data-act="sns-ratio" data-ratio="story" aria-pressed="' + (st.ratio === 'story') + '">스토리 9:16</button>' +
      '<button type="button" class="sns-seg-btn" data-act="sns-ratio" data-ratio="feed" aria-pressed="' + (st.ratio === 'feed') + '">피드 4:5</button>';

    function tog(key, on, label) {
      return '<button type="button" class="sns-toggle" data-act="sns-toggle" data-key="' + key + '" aria-pressed="' + on + '">' +
        '<span class="sns-toggle-dot" aria-hidden="true"></span>' + esc(label) + '</button>';
    }
    const toggles = tog('grain', st.grain, '필름 그레인') + tog('dday', st.dday, 'D-day 배지') + tog('mark', st.mark, '워터마크 (바이럴)');

    const saved = Number(lsGet(K.snsSaved)) || 0;
    const flashStory = snsFlash && snsFlash.kind === 'story';
    const storyTxt = snsStoryText(stage, day, now, st);

    return '<div class="sns-studio">' +
      '<div class="sns-tpl-row" role="group" aria-label="카드 템플릿 3종">' + tplBtns + '</div>' +
      '<div class="sns-preview-col">' +
        '<div class="sns-preview-head"><span>LIVE PREVIEW</span><b>' + (st.ratio === 'story' ? '스토리 9:16' : '피드 4:5') + '</b></div>' +
        '<div class="sns-stage">' + snsCardHtml(stage, day, now, st) + '</div>' +
      '</div>' +
      '<div class="sns-control-col">' +
        '<div class="sns-field"><span class="sns-field-label">프레임 비율</span><div class="sns-seg" role="group" aria-label="프레임 비율">' + ratioBtns + '</div></div>' +
        '<div class="sns-field"><span class="sns-field-label">감성 필터 · 스티커</span><div class="sns-toggle-row" role="group" aria-label="감성 필터 스티커">' + toggles + '</div></div>' +
        '<div class="sns-actions">' +
          '<button type="button" class="btn btn-primary sns-save" data-act="sns-save"><svg class="ic" aria-hidden="true"><use href="#i-download"></use></svg>이미지 카드 저장(미리보기)</button>' +
          '<button type="button" class="btn btn-soft" data-act="sns-copy-story"><svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>' + (flashStory ? '복사됐어요' : '스토리용 문구 복사') + '</button>' +
        '</div>' +
        snsFlashHtml('save') + snsFlashHtml('story') +
        '<div class="sns-story-box">' +
          '<div class="sns-caption-head"><b>스토리용 문구</b><span>길게 눌러 선택·복사</span></div>' +
          '<p class="sns-story-text" id="snsStoryText">' + esc(storyTxt) + '</p>' +
        '</div>' +
        '<p class="fine">' + (saved ? fmtElapsed(now - saved) + ' 전에 이미지 카드를 저장했어요. ' : '') + '미리보기 카드를 그대로 저장해 인스타 스토리·피드에 올려 보세요.</p>' +
      '</div>' +
    '</div>';
  }

  function buildSnsGuide(stage, day, now) {
    const st = snsState();
    const tone = SNS_TONES.find(function (t) { return t.id === st.tone; }) || SNS_TONES[0];
    const cap = snsCaption(stage, day, now, st);
    const tones = SNS_TONES.map(function (t) {
      return '<button type="button" class="sns-tone-btn" data-act="sns-tone" data-tone="' + t.id + '" aria-pressed="' + (t.id === st.tone) + '">' + esc(t.label) + '</button>';
    }).join('');
    const pick = snsItemPick(stage);
    const item = pick.item;
    const fee = Math.round(item.price * 0.05);
    const margin = Math.round(item.price * 0.20);
    const flashCap = snsFlash && snsFlash.kind === 'caption';
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>AI SNS 코치</b></div>' +
        '<p>고른 카드 템플릿과 오늘 기록으로 캡션을 만들었어요. 톤을 바꾸면 문구가 바로 바뀌어요.</p>' +
      '</div>' +
      '<div class="sns-tone-row" role="group" aria-label="캡션 톤 선택">' + tones + '</div>' +
      '<div class="sns-caption-card">' +
        '<div class="sns-caption-head"><b>추천 캡션 · ' + esc(tone.label) + '</b><span>해시태그 포함</span></div>' +
        '<p class="sns-caption-text">' + esc(cap.text) + '</p>' +
        '<p class="sns-caption-tags">' + esc(cap.tags.join(' ')) + '</p>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block sns-copy-btn" data-act="sns-copy-caption">' +
        '<svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>' + (flashCap ? '복사됐어요 ✓' : '캡션 + 해시태그 1탭 복사') +
      '</button>' +
      snsFlashHtml('caption') +
      '<h3 class="sect-title">SNS 공구 · 제휴 수익화 팁 <span>카드에 태그하면 수익으로</span></h3>' +
      '<div class="ai-card sns-money-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-bag"></use></svg><b>이렇게 수익이 돼요</b></div>' +
        '<ol class="sns-money-steps">' +
          '<li><span class="r-step">1</span><div><b>게시물에 아이템 태그</b><span>‘내돈내산 #육아템 픽’ 카드의 아이템(' + esc(item.name) + ' · ' + fmtWon(item.price) + ')을 스토리에 태그해요.</span></div></li>' +
          '<li><span class="r-step">2</span><div><b>제휴 링크 · 공구로 연결</b><span>태그를 누른 팔로워가 제휴 링크로 구매하면 3~10% 수수료, 공구로 모이면 15~30% 마진이 남아요.</span></div></li>' +
          '<li><span class="r-step">3</span><div><b>워터마크가 앱으로 데려와요</b><span>카드 속 ‘' + esc(getName()) + ' 홈보드’ 워터마크를 본 친구가 앱에 들어오면 바이럴 보상이 쌓여요.</span></div></li>' +
        '</ol>' +
        '<p class="sns-money-ex">예시 · ' + esc(item.name) + ' ' + fmtWon(item.price) + ' 기준: 제휴 5% 가정 시 약 ' + fmtWon(fee) + ' · 공구 20% 가정 시 약 ' + fmtWon(margin) + '</p>' +
      '</div>' +
      '<p class="disclaimer">' + esc(SNS_FINE) + '</p>';
  }

  /* ---------- 🎧 사운드 & 동화 action & guide ---------- */
  function sfxSection(tab) {
    const n = sfxTracksIn(tab).length;
    if (tab === 'lullaby') return { title: '🌙 월령별 추천 자장가', unit: n + '곡' };
    if (tab === 'noise') return { title: '🌊 백색소음', unit: n + '종' };
    if (tab === 'kids') return { title: '🧸 친숙한 동요', unit: n + '곡' };
    if (tab === 'classical') return { title: '🎹 잠자리 클래식', unit: n + '곡' };
    if (tab === 'story') return { title: '📖 잠자리 구연동화', unit: n + '편' };
    if (tab === 'song') return { title: '🎵 영어 노래', unit: n + '곡' };
    return { title: '소리 목록', unit: '' };
  }

  function buildSoundAction(stage, day, now) {
    const tab = sfxTab();
    const cur = sfxCurrentTrack();
    const filter = sfx.filter;
    const filterMoment = filter && filter.type === 'moment' ? sfxMoment(filter.id) : null;
    const filterFavs = !!(filter && filter.type === 'favs');
    const tabsHtml = SFX_TABS.map(function (t) {
      const sel = !filter && tab === t.id;
      return '<button type="button" class="sfx-tab" role="tab" data-act="sfx-tab" data-tab="' + t.id + '" aria-selected="' + sel + '">' +
          '<span class="sfx-tab-em" aria-hidden="true">' + t.emoji + '</span>' + esc(t.label) + '</button>';
    }).join('');

    const momentsHtml = '<div class="sfx-moments" role="group" aria-label="상황별 빠른 추천">' + SFX_MOMENTS.map(function (m) {
      const on = !!(filterMoment && filterMoment.id === m.id);
      return '<button type="button" class="sfx-moment" data-act="sfx-moment" data-moment="' + m.id + '" aria-pressed="' + on + '">' +
          '<span class="sfx-moment-em" aria-hidden="true">' + m.emoji + '</span><span class="sfx-moment-tx">' + esc(m.label) + '</span></button>';
    }).join('') + '</div>';

    const mode = sfxMode();
    const favCount = sfxFavs().length;
    const toolsHtml = '<div class="sfx-tools">' +
        '<div class="sfx-mode" role="group" aria-label="재생 방식">' +
          '<button type="button" class="sfx-mode-btn" data-act="sfx-mode" data-mode="continue" aria-pressed="' + (mode === 'continue') + '">연속 재생</button>' +
          '<button type="button" class="sfx-mode-btn" data-act="sfx-mode" data-mode="repeat" aria-pressed="' + (mode === 'repeat') + '">한 곡 반복</button>' +
        '</div>' +
        '<button type="button" class="sfx-favs-filter" data-act="sfx-favs-filter" aria-pressed="' + filterFavs + '">' +
          '<span class="sfx-favs-h" aria-hidden="true">♥</span> 내 즐겨찾기' + (favCount ? ' <b>' + favCount + '</b>' : '') +
        '</button>' +
      '</div>';

    const loaded = sfxAudio && sfxAudio.dataset.track === cur.id;
    const dur = (loaded && isFinite(sfxAudio.duration) && sfxAudio.duration > 0) ? sfxAudio.duration : (cur.dur || 0);
    const curPos = loaded ? (sfxAudio.currentTime || 0) : 0;
    const pct = dur > 0 ? clamp(curPos / dur * 100, 0, 100) : 0;

    const nowCard = '<div class="sfx-now">' +
        '<span class="sfx-now-art" aria-hidden="true">' + cur.emoji + '</span>' +
        '<span class="sfx-now-txt">' +
          '<span class="sfx-now-kicker">' + (sfx.playing ? '지금 재생 중' : '선택한 소리') + '</span>' +
          '<b class="sfx-now-title">' + esc(cur.title) + '</b>' +
          '<span class="sfx-now-sub">' + esc(cur.sub + ' · ' + cur.tag) + '</span>' +
        '</span>' +
        '<button type="button" class="sfx-play" data-act="sfx-toggle" aria-label="' + (sfx.playing ? '일시정지' : '재생') + '">' +
          '<svg class="ic" aria-hidden="true"><use href="#' + (sfx.playing ? 'i-pause' : 'i-play') + '"></use></svg>' +
        '</button>' +
      '</div>' +
      '<div class="sfx-bar">' +
        '<button type="button" class="sfx-skip" data-act="sfx-prev" aria-label="이전 소리"><svg class="ic" aria-hidden="true"><use href="#i-prev"></use></svg></button>' +
        '<span class="sfx-prog-wrap">' +
          '<span class="sfx-prog" aria-hidden="true"><span class="sfx-prog-fill" id="sfxProgFill" style="width:' + pct.toFixed(1) + '%"></span></span>' +
          '<span class="sfx-times"><span id="sfxTimeCur">' + fmtTimer(curPos * 1000) + '</span><span id="sfxTimeDur">' + fmtTimer(dur * 1000) + '</span></span>' +
        '</span>' +
        '<button type="button" class="sfx-skip" data-act="sfx-next" aria-label="다음 소리"><svg class="ic" aria-hidden="true"><use href="#i-next"></use></svg></button>' +
      '</div>';

    const vol = Math.round(sfxVolume() * 100);
    const volCard = '<div class="sfx-controls">' +
        '<svg class="ic sfx-vol-ic" aria-hidden="true"><use href="#i-volume"></use></svg>' +
        '<label class="sr-only" for="sfxVol">소리 크기</label>' +
        '<input type="range" class="sfx-vol" id="sfxVol" min="0" max="100" step="1" value="' + vol + '" aria-valuetext="' + vol + '퍼센트">' +
        '<output class="sfx-vol-out" id="sfxVolOut" for="sfxVol">' + vol + '%</output>' +
      '</div>';

    const timerLeft = sfx.timerEnd ? fmtTimer(Math.max(0, sfx.timerEnd - now)) + ' 후 자동 종료' : '';
    const timerChoices = [{ m: 0, label: '끄기' }, { m: 15, label: '15분' }, { m: 30, label: '30분' }, { m: 60, label: '60분' }];
    const timerCard = '<div class="sfx-timer">' +
        '<div class="sfx-timer-head"><b>수면 타이머</b><span id="sfxTimerLeft">' + esc(timerLeft) + '</span></div>' +
        '<div class="sfx-timer-row" role="group" aria-label="수면 타이머">' + timerChoices.map(function (c) {
          const on = (sfx.timerMin || 0) === c.m;
          return '<button type="button" class="sfx-timer-chip" data-act="sfx-timer" data-min="' + c.m + '" aria-pressed="' + on + '">' + c.label + '</button>';
        }).join('') + '</div>' +
      '</div>';

    const listTracks = sfxContextList();
    const list = listTracks.map(function (t) {
      const on = t.id === cur.id;
      const fav = sfxIsFav(t.id);
      const cat = sfxTabMeta(t.tab);
      const subTxt = filter ? ((cat ? cat.label + ' · ' : '') + t.sub) : t.sub;
      return '<li class="sfx-row">' +
          '<button type="button" class="sfx-track' + (on ? ' is-on' : '') + '" data-act="sfx-pick" data-track="' + t.id + '" aria-pressed="' + on + '">' +
            '<span class="sfx-track-art" aria-hidden="true">' + t.emoji + '</span>' +
            '<span class="sfx-track-main"><b>' + esc(t.title) + '</b><span>' + esc(subTxt) + '</span></span>' +
            '<span class="sfx-track-tag' + (t.night ? ' is-night' : '') + '">' + esc(t.tag) + '</span>' +
          '</button>' +
          '<button type="button" class="sfx-fav' + (fav ? ' is-on' : '') + '" data-act="sfx-fav" data-track="' + t.id + '" aria-pressed="' + fav + '" aria-label="' + esc(t.title) + ' 즐겨찾기">' +
            '<svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg>' +
          '</button>' +
        '</li>';
    }).join('');
    const listHtml = list || '<li class="sfx-empty">' + (filterFavs ? '아직 즐겨찾기한 소리가 없어요 · 곡 옆 ♥를 눌러 모아 보세요' : '조건에 맞는 소리가 없어요') + '</li>';

    let secTitle, secUnit, clearBtn = '';
    if (filterMoment) {
      secTitle = filterMoment.emoji + ' ' + filterMoment.label + ' 추천';
      secUnit = listTracks.length + '곡';
      clearBtn = '<button type="button" class="sfx-clear" data-act="sfx-filter-clear">전체 보기</button>';
    } else if (filterFavs) {
      secTitle = '♥ 내 즐겨찾기';
      secUnit = listTracks.length + '곡';
      clearBtn = '<button type="button" class="sfx-clear" data-act="sfx-filter-clear">전체 보기</button>';
    } else {
      const sec = sfxSection(tab);
      secTitle = sec.title;
      secUnit = sec.unit;
    }

    let fine;
    if (filter) {
      fine = '상황별 추천은 카테고리를 넘나들며 골라 보여드려요 · 이 페이지에서 바로 합성·재생되는 오리지널 음원이에요 · 아기와 1m 이상 거리를 두고 들려주세요.';
    } else if (tab === 'song') {
      fine = '전래 동요 멜로디를 오르골·토이피아노로 편곡한 오리지널 연주예요 · Baby Shark 같은 최신 인기곡은 저작권 보호로 넣지 않았어요.';
    } else if (tab === 'story') {
      fine = '구연가 목소리로 낭독한 오리지널 창작 동화예요 · 아기와 1m 이상 거리를 두고 적당한 크기로 들려주세요.';
    } else if (tab === 'kids') {
      fine = '친숙한 동요 멜로디를 오르골·토이피아노로 편곡해 이 페이지에서 바로 합성·재생한 오리지널 연주예요.';
    } else if (tab === 'classical') {
      fine = '저작권이 만료된 공개 도메인 클래식 악보(Mutopia Project)를 피아노·오르골 톤으로 편곡해 이 페이지에서 바로 합성·재생한 오리지널 연주예요.';
    } else if (tab === 'noise') {
      fine = '이 페이지에서 바로 합성·재생되는 오리지널 백색소음이에요 · 아기와 1m 이상 거리를 두고 50dB 안팎으로 들려주세요.';
    } else {
      fine = '이 페이지에서 바로 합성·재생되는 오리지널 음원이에요 · 이어폰보다 스피커로, 아기와 1m 이상 거리를 두고 들려주세요.';
    }

    return '<div class="sfx-tabs" role="tablist" aria-label="사운드 카테고리">' + tabsHtml + '</div>' +
      momentsHtml +
      (sfx.playing && !filter && cur.tab !== tab ? '<p class="sfx-note">다른 카테고리를 둘러보는 중이에요 · 지금 <b>' + esc(cur.title) + '</b> 재생이 계속돼요</p>' : '') +
      nowCard + toolsHtml + volCard + timerCard +
      '<div class="sfx-list-head"><h3 class="sect-title">' + esc(secTitle) + ' <span>' + esc(secUnit) + '</span></h3>' + clearBtn + '</div>' +
      '<ul class="sfx-list">' + listHtml + '</ul>' +
      '<p class="fine">' + esc(fine) + '</p>';
  }

  function buildSoundGuide(stage, day, now) {
    const rec = soundRecForStage(stage);
    const recTrack = sfxTrackById(rec.trackId) || SFX_TRACKS[0];
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>' + esc(getName() + ' · ' + ageTagFor(stage) + ' 수면 사운드') + '</b></div>' +
        '<p>' + esc(rec.text) + '</p>' +
        '<button type="button" class="btn btn-sm btn-primary btn-block" data-act="sfx-pick" data-track="' + rec.trackId + '" style="margin-top:4px">' +
          '<svg class="ic" aria-hidden="true"><use href="#i-play"></use></svg>' + esc(recTrack.title) + ' 바로 듣기</button>' +
      '</div>' +
      '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-alert"></use></svg><span>아기 침대에는 소리 상자·케이블을 두지 마세요. 잠든 뒤 20~30분이 지나면 줄이거나 꺼 주고, 귀를 세게 자극하는 소리는 피해요.</span></div>';
  }

  /* ---------- 💬 엄마 커뮤니티 action & guide ---------- */
  function cmPostHtml(p, now, me) {
    const liked = lsGet(K.commLikePrefix + p.id) === '1';
    const likes = (p.likes || 0) + (liked ? 1 : 0);
    const cmts = commCommentsFor(p, now);
    const open = commOpenPost === p.id;
    const catLabel = (CM_CATS.find(function (c) { return c.id === p.cat; }) || CM_CATS[1]).label;
    const avTone = p.tone === 'peach' ? ' c-peach' : (p.tone === 'stone' ? ' c-stone' : '');
    let thread = '';
    if (open) {
      const rows = cmts.map(function (c) {
        const t = c.tone === 'peach' ? ' c-peach' : (c.tone === 'stone' ? ' c-stone' : '');
        return '<div class="cm-cmt">' +
            '<span class="cm-av' + t + '" aria-hidden="true">' + esc(c.init || String(c.author || '댓').slice(0, 1)) + '</span>' +
            '<span class="cm-cmt-txt"><b>' + esc(c.author) + '</b>' + esc(c.text) + '<em>' + esc(fmtAgo(now - (c.at || now))) + '</em></span>' +
          '</div>';
      }).join('');
      thread = '<div class="cm-thread">' + rows +
          '<div class="cm-cmt-form">' +
            '<label class="sr-only" for="cmCmtInput">댓글 입력</label>' +
            '<input id="cmCmtInput" type="text" maxlength="120" value="' + esc(commCmtDraft) + '" placeholder="' + esc(me) + '(으)로 댓글 달기">' +
            '<button type="button" class="btn btn-sm btn-primary" data-act="cm-cmt-submit" data-post="' + esc(p.id) + '">등록</button>' +
          '</div>' +
        '</div>';
    }
    return '<li class="cm-post">' +
        '<div class="cm-head">' +
          '<span class="cm-av' + avTone + '" aria-hidden="true">' + esc(p.init || String(p.author || '?').slice(0, 1)) + '</span>' +
          '<span class="cm-who"><b>' + esc(p.author) + '</b><span>' + esc((p.meta ? p.meta + ' · ' : '') + fmtAgo(now - (p.at || now))) + '</span></span>' +
          '<span class="cm-cat">' + esc(catLabel) + '</span>' +
        '</div>' +
        '<p class="cm-body">' + esc(p.text) + '</p>' +
        '<div class="cm-actions">' +
          '<button type="button" class="cm-act' + (liked ? ' is-on' : '') + '" data-act="cm-like" data-post="' + esc(p.id) + '" aria-pressed="' + liked + '" aria-label="공감 ' + likes + '개"><svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg>공감 ' + likes + '</button>' +
          '<button type="button" class="cm-act" data-act="cm-open" data-post="' + esc(p.id) + '" aria-expanded="' + open + '"><svg class="ic" aria-hidden="true"><use href="#i-chat"></use></svg>댓글 ' + cmts.length + '</button>' +
        '</div>' +
        thread +
      '</li>';
  }

  function buildCommunityAction(stage, day, now) {
    const cat = commCat || 'all';
    const all = commAllPosts(now);
    const shown = cat === 'all' ? all : all.filter(function (p) { return p.cat === cat; });
    const me = getName() + '맘';

    const tabs = CM_CATS.map(function (c) {
      const n = c.id === 'all' ? all.length : all.filter(function (p) { return p.cat === c.id; }).length;
      return '<button type="button" class="cm-tab" data-act="cm-cat" data-cat="' + c.id + '" aria-pressed="' + (cat === c.id) + '">' + esc(c.label) + ' ' + n + '</button>';
    }).join('');

    let composer = '';
    if (commComposer) {
      const catBtns = CM_CATS.filter(function (c) { return c.id !== 'all'; }).map(function (c) {
        return '<button type="button" class="cf-chip" data-act="cm-postcat" data-cat="' + c.id + '" aria-pressed="' + (commDraftCat === c.id) + '">' + esc(c.label) + '</button>';
      }).join('');
      composer = '<div class="cm-composer">' +
          '<div class="cf-chips" role="group" aria-label="글 주제">' + catBtns + '</div>' +
          '<label class="sr-only" for="cmDraft">새 글 내용</label>' +
          '<textarea id="cmDraft" maxlength="400" placeholder="오늘 ' + esc(getName()) + ' 이야기를 나눠 주세요. (최대 400자)">' + esc(commDraft) + '</textarea>' +
          '<div class="cm-composer-foot">' +
            '<span>' + esc(me + ' · ' + ageLineText(stage)) + '</span>' +
            '<span style="display:inline-flex;gap:6px">' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="cm-cancel">취소</button>' +
              '<button type="button" class="btn btn-sm btn-primary" data-act="cm-submit">등록</button>' +
            '</span>' +
          '</div>' +
        '</div>';
    }

    const posts = shown.length
      ? shown.map(function (p) { return cmPostHtml(p, now, me); }).join('')
      : '<li class="empty">이 주제의 이야기가 아직 없어요. 첫 이야기를 남겨 보세요!</li>';

    return '<div class="cm-top">' +
        '<div class="cm-tabs" role="group" aria-label="커뮤니티 카테고리">' + tabs + '</div>' +
        '<button type="button" class="cm-write" data-act="cm-write" aria-expanded="' + commComposer + '"><svg class="ic" aria-hidden="true"><use href="#i-pencil"></use></svg>새 글</button>' +
      '</div>' +
      composer +
      '<ul class="cm-list">' + posts + '</ul>' +
      '<p class="fine">애기어때 엄마 커뮤니티예요 · 가족 코드로 연결하면 새 글·공감·댓글이 실시간으로 저장되고, 연결 전에는 이 기기에 저장돼요.</p>';
  }

  function buildCommunityGuide(stage, day, now) {
    const all = commAllPosts(now);
    const mine = commSavedPosts().length;
    return '<div class="ai-card">' +
        '<div class="ai-card-head"><svg class="ic" aria-hidden="true"><use href="#i-sparkle"></use></svg><b>오늘의 엄마 커뮤니티</b></div>' +
        '<p>오늘 <strong>' + esc(getName() + '맘') + '</strong>처럼 ' + esc(ageLineText(stage)) + ' 전후 엄마들이 모여 이야기하고 있어요. 지금 <strong>' + all.length + '개</strong>의 이야기가 올라와 있고, 인기 주제는 <strong>#수면루틴</strong>과 <strong>#이유식</strong>이에요.</p>' +
        '<p>짧게라도 오늘 하루를 남겨 두면 한 달 뒤의 나에게 큰 위로가 돼요.' + (mine ? ' 내가 쓴 글 ' + mine + '개가 보드에 남아 있어요.' : '') + '</p>' +
      '</div>' +
      '<div class="ai-tip"><svg class="ic" aria-hidden="true"><use href="#i-heart"></use></svg><span>서로의 육아 속도를 존중하는 말투로 나눠요. 광고·공구 글은 꼭 “공구·제휴”라고 표시해 주세요.</span></div>';
  }

  /* ---------- Clipboard (navigator.clipboard + graceful fallback) ---------- */
  function copyText(text) {
    return new Promise(function (resolve) {
      function fallback() {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          ta.style.top = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ta.setSelectionRange(0, text.length);
          const ok = document.execCommand('copy');
          document.body.removeChild(ta);
          resolve(!!ok);
        } catch (err) { resolve(false); }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
        } else fallback();
      } catch (err) { fallback(); }
    });
  }

  /* ---------- SNS card → PNG/JPG export (canvas) ---------- */
  function loadImageForCanvas(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('image')); };
      img.src = src;
    });
  }

  function snsRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function snsDrawCover(ctx, img, x, y, w, h, fx, fy) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale, sh = h / scale;
    const sx = clamp((fx == null ? 0.5 : fx) * (iw - sw), 0, iw - sw);
    const sy = clamp((fy == null ? 0.5 : fy) * (ih - sh), 0, ih - sh);
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function snsFitFont(ctx, text, weight, size, family, maxW) {
    let s = size;
    while (s > 28) {
      ctx.font = weight + ' ' + s + 'px ' + family;
      if (ctx.measureText(text).width <= maxW) break;
      s -= 4;
    }
    return s;
  }

  function snsWrapLines(ctx, text, maxW) {
    const lines = [];
    const chars = String(text).split('');
    let cur = '';
    chars.forEach(function (ch) {
      if (cur && ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; }
      else cur += ch;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function snsDaisy(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, r * 0.22); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 / 8) * i;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function snsPill(ctx, text, x, y, opts) {
    opts = opts || {};
    const font = opts.font || '800 34px Pretendard, "Noto Sans KR", sans-serif';
    const h = opts.h || 66;
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const padX = opts.padX != null ? opts.padX : 30;
    const w = tw + padX * 2;
    snsRoundRect(ctx, x, y, w, h, h / 2);
    if (opts.fill) { ctx.fillStyle = opts.fill; ctx.fill(); }
    if (opts.stroke) { ctx.strokeStyle = opts.stroke; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = opts.color || '#F7F5F0';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + padX, y + h / 2 + 1);
    return w;
  }

  function snsGrainCanvas(ctx, W, H) {
    const n = document.createElement('canvas'); n.width = 128; n.height = 128;
    const nc = n.getContext('2d');
    const id = nc.createImageData(128, 128);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = Math.floor(Math.random() * 42);
    }
    nc.putImageData(id, 0, 0);
    const pat = ctx.createPattern(n, 'repeat');
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawSnsCardCanvas(stage, day, now, st, photoImg) {
    const W = 1080;
    const H = st.ratio === 'story' ? 1920 : 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const name = getName();
    const dday = snsDDay(stage);
    const sans = 'Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
    const serif = 'Hahmlet, "Nanum Myeongjo", Georgia, serif';
    const pad = 72;
    const maxW = W - pad * 2;

    function drawMark(y, color) {
      if (!st.mark) return;
      snsDaisy(ctx, pad + 16, y - 12, 16, color);
      ctx.font = '700 34px ' + sans;
      ctx.fillStyle = color;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(name + ' 홈보드', pad + 46, y - 10);
    }

    if (st.tpl === 'growth') {
      snsDrawCover(ctx, photoImg, 0, 0, W, H, 0.48, 0.3);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(18,16,15,0.16)');
      g.addColorStop(0.26, 'rgba(18,16,15,0)');
      g.addColorStop(0.52, 'rgba(18,16,15,0.52)');
      g.addColorStop(0.76, 'rgba(18,16,15,0.94)');
      g.addColorStop(1, '#12100F');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      if (st.dday) snsPill(ctx, dday, pad, pad, { fill: '#F6F4EF', color: '#1A1918', font: '800 40px ' + sans, h: 76, padX: 34 });

      let y = H - pad;
      if (st.mark) { drawMark(y, 'rgba(247,245,240,0.72)'); y -= 74; }
      const tags = ['#성장기록', '#인스타스토리'];
      let tx = pad;
      ctx.font = '700 30px ' + sans;
      const tagH = 56;
      tags.forEach(function (t) {
        const tw = ctx.measureText(t).width + 44;
        snsRoundRect(ctx, tx, y - tagH, tw, tagH, tagH / 2);
        ctx.fillStyle = 'rgba(247,245,240,0.14)'; ctx.fill();
        ctx.strokeStyle = 'rgba(247,245,240,0.2)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#F7F5F0'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(t, tx + 22, y - tagH / 2 + 1);
        tx += tw + 14;
      });
      y -= tagH + 26;
      ctx.font = '600 42px ' + sans; ctx.fillStyle = 'rgba(247,245,240,0.88)'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('분유 ' + day.totalMl + 'ml · 수면 ' + fmtDur(day.sleepMin), pad, y - 8);
      y -= 42 + 34;
      const t1 = name + '의';
      const t2 = dday + ' 성장 기록';
      const s1 = st.ratio === 'story' ? 96 : 88;
      const f1 = snsFitFont(ctx, t1, 800, s1, serif, maxW);
      const f2 = snsFitFont(ctx, t2, 800, s1, serif, maxW);
      ctx.fillStyle = '#F7F5F0'; ctx.textBaseline = 'alphabetic';
      ctx.font = '800 ' + f2 + 'px ' + serif; ctx.fillText(t2, pad, y); y -= Math.round(f2 * 1.14);
      ctx.font = '800 ' + f1 + 'px ' + serif; ctx.fillText(t1, pad, y); y -= f1 + 26;
      ctx.font = '700 30px ' + sans; ctx.fillStyle = 'rgba(247,245,240,0.78)';
      ctx.fillText('GROWING UP · ' + (stage === 'solids' ? '6 MONTHS' : (stage === 'toddler' ? '13 MONTHS' : '42 DAYS')), pad, y - 6);
    } else if (st.tpl === 'ootd') {
      ctx.fillStyle = '#F7F5F0'; ctx.fillRect(0, 0, W, H);
      const inset = st.ratio === 'story' ? 52 : 44;
      const photoH = Math.round(H * (st.ratio === 'story' ? 0.66 : 0.60));
      ctx.save();
      snsRoundRect(ctx, inset, inset, W - inset * 2, photoH, 46); ctx.clip();
      snsDrawCover(ctx, photoImg, inset, inset, W - inset * 2, photoH, 0.5, 0.3);
      ctx.restore();
      if (st.dday) snsPill(ctx, dday, inset + 28, inset + 28, { fill: '#F6F4EF', color: '#1A1918', font: '800 40px ' + sans, h: 76, padX: 34 });
      ctx.font = '800 34px ' + sans;
      const ootdTxt = '#OOTD';
      const ow = ctx.measureText(ootdTxt).width + 44;
      snsPill(ctx, ootdTxt, W - inset - 28 - ow, inset + 28, { fill: 'rgba(24,22,21,0.84)', color: '#F7F5F0', font: '800 34px ' + sans, h: 66, padX: 22 });

      let y = inset + photoH + 78;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = '700 30px ' + sans; ctx.fillStyle = '#9E4126';
      ctx.fillText('TODAY’S OOTD', pad, y); y += 74;
      ctx.font = '800 92px ' + serif; ctx.fillStyle = '#181615';
      ctx.fillText('오늘의 #아기OOTD', pad, y); y += 76;
      ctx.font = '600 42px ' + sans; ctx.fillStyle = '#3F3A34';
      ctx.fillText(SNS_OOTD.title, pad, y); y += 60;
      ctx.font = '700 30px ' + sans;
      let tx = pad;
      ['#오하운', '#성수쇼룸감성'].forEach(function (t) {
        const tw = ctx.measureText(t).width + 44;
        snsRoundRect(ctx, tx, y, tw, 56, 28); ctx.fillStyle = '#E6ECE2'; ctx.fill();
        ctx.fillStyle = '#3F4F3D'; ctx.textBaseline = 'middle'; ctx.fillText(t, tx + 22, y + 29);
        ctx.textBaseline = 'alphabetic';
        tx += tw + 14;
      });
      if (st.mark) drawMark(H - 68, '#6B655C');
    } else {
      const item = snsItemPick(stage).item;
      ctx.fillStyle = '#1A1918'; ctx.fillRect(0, 0, W, H);
      const photoH = Math.round(H * (st.ratio === 'story' ? 0.52 : 0.48));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, photoH); ctx.clip();
      snsDrawCover(ctx, photoImg, 0, 0, W, photoH, 0.5, 0.5);
      ctx.restore();
      let bx = pad;
      bx += snsPill(ctx, '#내돈내산', bx, pad, { fill: '#F6F4EF', color: '#1A1918', font: '800 34px ' + sans, h: 66, padX: 26 }) + 14;
      snsPill(ctx, '#공구예정', bx, pad, { fill: '#D96B4B', color: '#181615', font: '800 34px ' + sans, h: 66, padX: 26 });
      if (st.dday) {
        ctx.font = '800 40px ' + sans;
        const dw = ctx.measureText(dday).width + 68;
        snsPill(ctx, dday, W - pad - dw, pad, { fill: '#F6F4EF', color: '#1A1918', font: '800 40px ' + sans, h: 76, padX: 34 });
      }

      let y = photoH + 96;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = '700 30px ' + sans; ctx.fillStyle = '#D9A18A';
      ctx.fillText('MOM’S PICK · 내돈내산', pad, y); y += 70;
      ctx.fillStyle = '#F7F5F0';
      const titleSize = st.ratio === 'story' ? 88 : 80;
      ctx.font = '800 ' + titleSize + 'px ' + serif;
      const lines = snsWrapLines(ctx, item.name, maxW);
      lines.slice(0, 2).forEach(function (ln) {
        const fs = snsFitFont(ctx, ln, 800, titleSize, serif, maxW);
        ctx.font = '800 ' + fs + 'px ' + serif;
        ctx.fillText(ln, pad, y); y += Math.round(fs * 1.12);
      });
      y += 6;
      ctx.font = '600 40px ' + sans; ctx.fillStyle = '#C9C2B6';
      ctx.fillText(item.spec, pad, y); y += 78;
      ctx.font = '800 70px ' + sans; ctx.fillStyle = '#F7F5F0';
      ctx.fillText(fmtWon(item.price), pad, y);
      if (st.mark) drawMark(H - 68, 'rgba(247,245,240,0.62)');
    }

    if (st.grain) snsGrainCanvas(ctx, W, H);
    return c;
  }

  async function saveSnsCard(stage, now) {
    try {
      const st = snsState();
      const day = computeDay(stage, now);
      const name = getName();
      let src = '/assets/trend-shop-1.jpg';
      if (st.tpl === 'growth') src = snsPhotoFor('growth', stage).src;
      else if (st.tpl === 'ootd') src = snsPhotoFor('ootd', stage).src;
      const img = await loadImageForCanvas(src);
      const canvas = drawSnsCardCanvas(stage, day, now, st, img);
      const url = canvas.toDataURL('image/jpeg', 0.92);
      const a = document.createElement('a');
      a.href = url;
      a.download = name + '-' + (st.tpl === 'growth' ? snsDDay(stage) + '-성장기록' : (st.tpl === 'ootd' ? '아기OOTD' : '육아템픽')) + '-' + (st.ratio === 'story' ? '스토리' : '피드') + '.jpg';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 0);
      lsSet(K.snsSaved, now);
      snsFlash = { kind: 'save', text: '이미지 카드를 저장했어요 · 공유 시트에서 인스타로 보내 보세요', at: Date.now() };
      toast('이미지 카드를 저장했어요 · ' + (st.ratio === 'story' ? '스토리 9:16' : '피드 4:5'));
    } catch (err) {
      snsFlash = { kind: 'save', text: '이미지로 저장하지 못했어요 · 화면을 캡처해서 올려 주세요', at: Date.now() };
      toast('이미지로 저장하지 못했어요 · 화면 캡처를 이용해 주세요');
    }
    if (openWidget === 'sns') renderPanel();
    window.clearTimeout(snsFlashTimer);
    snsFlashTimer = window.setTimeout(function () {
      snsFlash = null;
      if (openWidget === 'sns') renderPanel();
    }, 3400);
  }

  const ACTION_BUILDERS = {
    feed: buildFeedAction, diaper: buildDiaperAction, food: buildFoodAction,
    hospital: buildHospitalAction, shopping: buildShoppingAction, photo: buildPhotoAction,
    sns: buildSnsAction, sound: buildSoundAction, community: buildCommunityAction,
    vaccine: buildVaccineAction
  };
  const GUIDE_BUILDERS = {
    feed: buildFeedGuide, diaper: buildDiaperGuide, food: buildFoodGuide,
    hospital: buildHospitalGuide, shopping: buildShoppingGuide, photo: buildPhotoGuide,
    sns: buildSnsGuide, sound: buildSoundGuide, community: buildCommunityGuide,
    vaccine: buildVaccineGuide
  };
  const PANE_HINTS = {
    feed: '탭하면 바로 저장', diaper: '탭하면 바로 저장', food: '수기 기록 · 추천 메뉴',
    hospital: '탭하면 바로 저장', shopping: '트렌드 카테고리 선택', photo: '무드 필터 · 사진 추가',
    sns: '인스타·릴스 공유 스튜디오', sound: '자장가·소음·동요·클래식·동화·영어', community: '공감 · 댓글 · 새 글',
    vaccine: '완료 체크 · 접종일 기록'
  };

  /* ---------- Focus-driven dynamic split (72 : 28) ---------- */
  function syncPaneFocusUI() {
    const panel = $('#panel');
    if (!panel) return;
    panel.dataset.paneFocus = paneFocus;
    $$('.seam-btn', panel).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.focusSet === paneFocus));
    });
  }
  function setPaneFocus(next) {
    if (next !== 'work' && next !== 'guide') return false;
    const changed = paneFocus !== next;
    paneFocus = next;
    syncPaneFocusUI();
    return changed;
  }

  /* ---------- 🧹 탭별 초기화 버튼 (패널 상단 인라인 2단 확인) ---------- */
  function activeResetTabKey(w) {
    if (w === 'vaccine') return vaxFolder === 'checkup' ? 'checkup' : 'vaccine';
    return TAB_RESET_META[w] ? w : null;
  }
  function resetRowHtml(w) {
    const key = activeResetTabKey(w);
    if (!key) return '';
    const meta = TAB_RESET_META[key];
    const armedId = activeChildId() + ':' + key;
    const armed = tabResetArmed === armedId && Date.now() <= tabResetExpiresAt;
    if (armed) {
      return '<div class="tab-reset-row is-armed" role="group" aria-label="이 탭 초기화 확인">' +
          '<span class="tab-reset-txt"><b>' + esc(getName()) + ' · ' + esc(meta.label) + ' 초기화</b>' +
            '<small>이 탭 기록을 모두 0으로 비워요 · 되돌릴 수 없어요</small></span>' +
          '<span class="tab-reset-btns">' +
            '<button type="button" class="tab-reset-cancel" data-act="tab-reset-cancel">취소</button>' +
            '<button type="button" class="tab-reset-btn is-armed" data-act="tab-reset" data-tab="' + key + '">네, 비우기</button>' +
          '</span>' +
        '</div>';
    }
    const restore = (key === 'photo' && resetFlag('photo'))
      ? '<button type="button" class="tab-reset-restore" data-act="tab-reset-restore" data-tab="photo">샘플 다시 불러오기</button>'
      : '';
    return '<div class="tab-reset-row" role="group" aria-label="이 탭 초기화">' +
        '<span class="tab-reset-txt">이 탭 기록만 0으로 비워요</span>' +
        '<span class="tab-reset-btns">' + restore +
          '<button type="button" class="tab-reset-btn" data-act="tab-reset" data-tab="' + key + '">이 탭 초기화</button>' +
        '</span>' +
      '</div>';
  }

  function renderPanel(opts) {
    opts = opts || {};
    if (!openWidget) return;
    const stage = getStage();
    const now = Date.now();
    const day = computeDay(stage, now);
    const w = openWidget;
    const meta = WIDGETS[w];

    $('#panel').dataset.widget = w;
    syncPaneFocusUI();
    $('#panelCtx').textContent = getName() + ' · ' + ageCtxText(stage);
    let panelTitleText = meta.title;
    if (w === 'diaper' && diaperTab === 'photo') panelTitleText = '대변 사진 상태 점검';
    if (w === 'hospital' && hospitalTab === 'photo') panelTitleText = '피부 발진 사진 점검';
    if (w === 'vaccine' && vaxFolder === 'checkup') panelTitleText = '영유아 건강검진 · 구강검진';
    $('#panelTitle').textContent = panelTitleText;
    let hintText = PANE_HINTS[w] || '탭하면 바로 저장';
    if (w === 'diaper' && diaperTab === 'photo') hintText = '사진으로 상태 점검';
    if (w === 'hospital' && hospitalTab === 'photo') hintText = '사진으로 상태 점검';
    if (w === 'vaccine' && vaxFolder === 'checkup') hintText = '검진일 기록';
    $('#paneHint').textContent = hintText;
    const aiTitleEl = $('#aiTitleText');
    if (aiTitleEl) aiTitleEl.textContent = w === 'sns' ? 'AI SNS 코치' : (w === 'sound' ? '수면 사운드 코치' : (w === 'community' ? '커뮤니티 가이드' : 'AI 코치'));
    $('#aiStageTag').textContent = w === 'sns' ? '캡션 · 수익화 연결' : (w === 'community' ? 'MZ맘 커뮤니티' : ageTagFor(stage));

    renderPanelSwitch(w, stage);

    const a = $('#paneAction'), g = $('#paneGuideBody');
    const sa = opts.resetScroll ? 0 : a.scrollTop;
    const oldSc = coachScrollEl();
    const sg = opts.resetScroll ? 0 : (oldSc ? oldSc.scrollTop : g.scrollTop);
    a.innerHTML = resetRowHtml(w) + ACTION_BUILDERS[w](stage, day, now);
    devStampFx = null;
    g.classList.add('is-coach');
    g.innerHTML = coachGuideHtml(w, stage, day, now);
    if (w === 'hospital') {
      const slider = $('#tempSlider');
      if (slider && sliderTemp != null) {
        const sv = clamp(sliderTemp, 35.5, 40);
        slider.value = sv.toFixed(1);
      }
      // 주변 소아과: 처음 열 때 실제 병원 목록(/api/clinics)을 불러온다 (달빛어린이병원 기본).
      if (hospitalTab !== 'photo') ensureClinicsLoaded();
    }
    if (w === 'sound') {
      const vol = $('#sfxVol');
      if (vol) vol.value = String(Math.round(sfxVolume() * 100));
    }
    if (w === 'vaccine') {
      const tpl = document.getElementById('nipLinkTpl');
      if (tpl) {
        $$('.nip-link-slot', g).forEach(function (slot) {
          if (slot.parentNode) slot.parentNode.replaceChild(document.importNode(tpl.content, true), slot);
        });
      }
    }
    a.scrollTop = sa;
    const newSc = coachScrollEl();
    if (newSc) newSc.scrollTop = sg; else g.scrollTop = sg;
    if (w === 'sns') scrollSnsTplActive();
  }

  function scrollSwitcherActive() {
    const sw = $('#panelSwitch');
    const active = sw && sw.querySelector('.sw-pill.is-active');
    if (sw && active && active.scrollIntoView) {
      try { active.scrollIntoView({ block: 'nearest', inline: 'center', behavior: prefersReducedMotion ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
    }
  }

  function scrollSnsTplActive() {
    const chip = $('#paneAction .sns-tpl-chip[aria-pressed="true"]');
    if (chip && chip.scrollIntoView) {
      try { chip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: prefersReducedMotion ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
    }
  }

  /* =========================================================
     Panel open / close / switch
     ========================================================= */
  function openPanel(widgetKey) {
    clearTabResetArm();
    lastOpenTile = widgetKey;
    if (widgetKey === 'checkup') { vaxFolder = 'checkup'; checkupTab = 'health'; chkClinicSetKind('pediatric'); widgetKey = 'vaccine'; }
    else if (widgetKey === 'vaccine') { vaxFolder = 'vax'; }
    openWidget = widgetKey;
    activeQ = null;
    teaserOpen = false;
    coachClearArmedAt = 0;
    coachOpenKb = null;
    uploadError = '';
    sliderTemp = null;
    snsFlash = null;
    commOpenPost = null;
    commCmtDraft = '';
    vaxFilter = 'upcoming';
    diaperTab = 'log'; hospitalTab = 'log';
    feedFitOpen = false; devStampFx = null;
    timelineSel = ''; weekSelYmd = '';
    resetMedDraft();
    window.clearTimeout(snsFlashTimer);
    const panel = $('#panel');
    paneFocus = 'work';
    syncPaneFocusUI();
    panel.hidden = false;
    document.body.classList.add('panel-open');
    renderPanel({ resetScroll: true });
    const closeBtn = $('#panelClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
    scrollSwitcherActive();
  }

  function closePanel() {
    clearTabResetArm();
    const w = openWidget;
    coachClearArmedAt = 0;
    coachOpenKb = null;
    const pm = $('#photoModal');
    if (pm && !pm.hidden) { photoModalMode = null; photoDraft = null; photoDelete = null; photoModalReturnSel = null; pm.hidden = true; }
    const panel = $('#panel');
    panel.hidden = true;
    document.body.classList.remove('panel-open');
    openWidget = null;
    activeQ = null;
    teaserOpen = false;
    sliderTemp = null;
    feedFitOpen = false; devStampFx = null;
    snsFlash = null;
    commOpenPost = null;
    commCmtDraft = '';
    resetCheckState();
    resetMedDraft();
    window.clearTimeout(snsFlashTimer);
    if (w) {
      const t = $('#board [data-widget="' + (lastOpenTile || w) + '"]') || $('#board [data-widget="' + w + '"]');
      const f = t ? (t.querySelector('.w-hit') || t) : null;
      if (f && typeof f.focus === 'function') f.focus({ preventScroll: true });
    }
    lastOpenTile = null;
  }

  function switchWidget(key) {
    clearTabResetArm();
    const tileKey = key;
    if (key === 'checkup') { vaxFolder = 'checkup'; checkupTab = 'health'; chkClinicSetKind('pediatric'); key = 'vaccine'; }
    else if (key === 'vaccine') { vaxFolder = 'vax'; }
    if (!WIDGETS[key]) return;
    const pm = $('#photoModal');
    if (pm && !pm.hidden) { photoModalMode = null; photoDraft = null; photoDelete = null; photoModalReturnSel = null; pm.hidden = true; }
    openWidget = key;
    paneFocus = 'work';
    activeQ = null;
    teaserOpen = false;
    coachClearArmedAt = 0;
    coachOpenKb = null;
    uploadError = '';
    sliderTemp = null;
    snsFlash = null;
    commOpenPost = null;
    commCmtDraft = '';
    vaxFilter = 'upcoming';
    diaperTab = 'log'; hospitalTab = 'log';
    feedFitOpen = false; devStampFx = null;
    resetMedDraft();
    window.clearTimeout(snsFlashTimer);
    renderPanel({ resetScroll: true });
    scrollSwitcherActive();
    const pill = $('#panelSwitch [data-switch="' + tileKey + '"]');
    if (pill) pill.focus({ preventScroll: true });
  }

  /* =========================================================
     Stage switch (with FLIP reorder)
     ========================================================= */
  function animateFrom(firstRects) {
    if (prefersReducedMotion) return;
    $$('#board .widget').forEach(function (el) {
      const f = firstRects[el.dataset.widget];
      if (!f) return;
      const l = el.getBoundingClientRect();
      const dx = f.left - l.left, dy = f.top - l.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = 'none';
      el.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      window.requestAnimationFrame(function () {
        el.style.transition = 'transform .42s cubic-bezier(.2, .8, .2, 1)';
        el.style.transform = '';
        window.setTimeout(function () { el.style.transition = ''; }, 480);
      });
    });
  }

  function setStage(next, opts) {
    opts = opts || {};
    if (next !== 'newborn' && next !== 'solids' && next !== 'toddler') return;
    if (next === getStage()) return;
    const firstRects = {};
    $$('#board .widget').forEach(function (el) { firstRects[el.dataset.widget] = el.getBoundingClientRect(); });
    updateChild(activeChildId(), { stage: next });
    if (activeChildId() === 'main') lsSet(K.stage, next);
    shopCat = null;
    photoFilter = 'all';
    activeQ = null;
    teaserOpen = false;
    pendingStoolNote = '';
    sliderTemp = null;
    uploadError = '';
    renderHeader();
    renderBoard();
    animateFrom(firstRects);
    if (openWidget) renderPanel({ resetScroll: true });
    if (!opts.silent) {
      toast(next === 'toddler'
        ? '유아기(13개월) 모드 · 오늘의 이유식이 1순위로 올라왔어요'
        : (next === 'solids'
          ? '이유식기(6개월) 모드 · 이유식이 1순위로 올라왔어요'
          : '신생아(42일) 모드 · 수유·수면이 1순위로 올라왔어요'));
    }
  }

  /* =========================================================
     Toast
     ========================================================= */
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { t.hidden = true; }, 2300);
  }

  /* =========================================================
     🎨 6 무드 테마 — [data-theme] · 다크 모드는 [data-mode="dark"]
     ========================================================= */
  const THEMES = [
    { id: 'cream', name: '크림 마테', desc: '따뜻한 오트밀 · 세라믹 무광', prev: { bg: '#F7F5F0', line: 'rgba(24,22,21,.12)', hero: '#1A1918', dot: '#EBC3AC', a: '#F6F4EF', b: '#DDE3DA', c: '#EFE0D8', accent: '#D96B4B' } },
    { id: 'peach', name: '블러쉬 피치', desc: '살구빛 · 더스티 로즈 무광', prev: { bg: '#FBF3ED', line: 'rgba(42,29,26,.12)', hero: '#2A1B18', dot: '#F1B79F', a: '#FFF8F4', b: '#F4DFE3', c: '#F9DDCD', accent: '#D06E4E' } },
    { id: 'sage', name: '세이지 포레스트', desc: '차분한 세이지 그린 · 린넨', prev: { bg: '#F2F5EC', line: 'rgba(27,36,28,.12)', hero: '#1D2A20', dot: '#CBE0BF', a: '#F8FBF3', b: '#D6E3CD', c: '#EFE1D3', accent: '#5A7A54' } },
    { id: 'sky', name: '스카이 버터', desc: '공기 같은 파우더 블루 · 버터', prev: { bg: '#F1F6FA', line: 'rgba(23,34,43,.12)', hero: '#182833', dot: '#F3D792', a: '#F9FCFF', b: '#D5E7F3', c: '#FBF0CD', accent: '#B27E1F' } },
    { id: 'lavender', name: '라벤더 밀크', desc: '몽글몽글 라벤더 · 밀크 화이트', prev: { bg: '#F5F2FB', line: 'rgba(34,27,46,.12)', hero: '#221A30', dot: '#E9C6DA', a: '#FCFAFF', b: '#E2DAF3', c: '#F6E0EA', accent: '#B56A8A' } },
    { id: 'mono', name: '모던 모노', desc: '29CM 무드 아이보리 · 차콜', prev: { bg: '#F4F3F0', line: 'rgba(18,18,18,.12)', hero: '#161616', dot: '#D8B48A', a: '#FAF9F7', b: '#E2E0DC', c: '#EFE6DA', accent: '#B38256' } }
  ];
  function themeById(id) {
    return THEMES.find(function (t) { return t.id === id; }) || THEMES[0];
  }
  function getThemeId() {
    const saved = lsGet(K.theme);
    return THEMES.some(function (t) { return t.id === saved; }) ? saved : 'cream';
  }
  function legacyColorMode() {
    const saved = lsGet(K.theme);
    return (saved === 'light' || saved === 'dark') ? saved : null;
  }
  function getSavedColorMode() {
    const m = lsGet(K.mode);
    if (m === 'light' || m === 'dark') return m;
    return legacyColorMode();
  }
  function migrateLegacyMode() {
    const m = lsGet(K.mode);
    if (m !== 'light' && m !== 'dark') {
      const legacy = legacyColorMode();
      if (legacy) lsSet(K.mode, legacy);
    }
  }
  function effectiveTheme() {
    const saved = getSavedColorMode();
    if (saved) return saved;
    return (mqDark && mqDark.matches) ? 'dark' : 'light';
  }
  function applyTheme() {
    const root = document.documentElement;
    const id = getThemeId();
    const eff = effectiveTheme();
    root.setAttribute('data-theme', id);
    root.setAttribute('data-mode', eff);
    const btn = $('#themeBtn');
    if (btn) {
      btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#' + (eff === 'dark' ? 'i-sun' : 'i-moon') + '"></use></svg>';
      btn.setAttribute('aria-label', eff === 'dark' ? '밝은 모드로 보기' : '어두운 모드로 보기');
    }
    const pbtn = $('#paletteBtn');
    if (pbtn) {
      const th = themeById(id);
      pbtn.setAttribute('aria-label', '테마 선택 · 지금 ' + th.name);
      pbtn.setAttribute('title', '테마 선택 · ' + th.name);
    }
    updateThemeColor();
  }

  /* ---------- 테마 선택 시트 ---------- */
  let themeModalOpener = null;
  function themeSwatchHtml(th) {
    const p = th.prev;
    const style = '--tp-bg:' + p.bg + ';--tp-line:' + p.line + ';--tp-hero:' + p.hero + ';--tp-dot:' + p.dot + ';--tp-a:' + p.a + ';--tp-b:' + p.b + ';--tp-c:' + p.c + ';--tp-accent:' + p.accent;
    return '<span class="theme-prev" style="' + style + '" aria-hidden="true">' +
      '<span class="theme-prev-board">' +
        '<span class="tp-tile tp-hero"><i class="tp-accent"></i></span>' +
        '<span class="tp-tile tp-a"></span>' +
        '<span class="tp-tile tp-b"></span>' +
        '<span class="tp-tile tp-c"></span>' +
      '</span>' +
    '</span>';
  }
  function themeNoteText() {
    if (isNightMode()) return '지금은 새벽 모드예요. 새벽 모드를 끄면 고른 테마가 그대로 보여요.';
    if (effectiveTheme() === 'dark') return '지금은 어두운 모드예요. 밝은 모드로 바꾸면 고른 테마가 그대로 보여요.';
    return '누르면 홈보드에 바로 적용되고 이 기기에 저장돼요.';
  }
  function renderThemeModal() {
    const body = $('#themeModalBody');
    if (!body) return;
    const cur = getThemeId();
    body.innerHTML =
      '<p class="theme-sub">홈보드 분위기를 골라 보세요 · <b id="themeNowName">' + esc(themeById(cur).name) + '</b> 적용 중</p>' +
      '<div class="theme-grid" role="group" aria-label="테마 6종">' +
        THEMES.map(function (th) {
          const on = th.id === cur;
          return '<button type="button" class="theme-opt" data-act="theme-pick" data-theme="' + th.id + '" aria-pressed="' + on + '">' +
            themeSwatchHtml(th) +
            '<span class="theme-meta"><b>' + esc(th.name) + '</b><span>' + esc(th.desc) + '</span></span>' +
            '<span class="theme-check" aria-hidden="true"><svg class="ic"><use href="#i-check"></use></svg></span>' +
          '</button>';
        }).join('') +
      '</div>' +
      '<p class="theme-foot"><svg class="ic" aria-hidden="true"><use href="#i-moon"></use></svg><span id="themeFootText">' + esc(themeNoteText()) + '</span></p>';
  }
  function updateThemeModalSelection() {
    const cur = getThemeId();
    $$('#themeModal .theme-opt').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.theme === cur));
    });
    const nm = $('#themeNowName');
    if (nm) nm.textContent = themeById(cur).name;
    const ft = $('#themeFootText');
    if (ft) ft.textContent = themeNoteText();
  }
  function openThemeModal() {
    themeModalOpener = (document.activeElement && typeof document.activeElement.focus === 'function') ? document.activeElement : $('#paletteBtn');
    renderThemeModal();
    const modal = $('#themeModal');
    if (!modal) return;
    modal.hidden = false;
    const cur = modal.querySelector('.theme-opt[aria-pressed="true"]') || modal.querySelector('.theme-opt');
    if (cur) window.setTimeout(function () { try { cur.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 40);
  }
  function closeThemeModal() {
    const modal = $('#themeModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    const op = (themeModalOpener && document.contains(themeModalOpener)) ? themeModalOpener : $('#paletteBtn');
    if (op && typeof op.focus === 'function') op.focus({ preventScroll: true });
  }
  function pickTheme(id) {
    if (!THEMES.some(function (t) { return t.id === id; })) return;
    migrateLegacyMode();
    lsSet(K.theme, id);
    applyTheme();
    updateThemeModalSelection();
  }

  /* =========================================================
     Focus helper after panel re-render
     ========================================================= */
  function focusSelectorFor(el) {
    if (!el || !el.dataset) return null;
    if (el.dataset.act) {
      let sel = '[data-act="' + el.dataset.act + '"]';
      if (el.dataset.food) sel += '[data-food="' + el.dataset.food + '"]';
      if (el.dataset.sku) sel += '[data-sku="' + el.dataset.sku + '"]';
      if (el.dataset.clinic) sel += '[data-clinic="' + el.dataset.clinic + '"]';
      if (el.dataset.cat) sel += '[data-cat="' + el.dataset.cat + '"]';
      if (el.dataset.q != null && el.dataset.act === 'qa') sel += '[data-q="' + el.dataset.q + '"]';
      if (el.dataset.kb) sel += '[data-kb="' + el.dataset.kb + '"]';
      if (el.dataset.photo) sel += '[data-photo="' + el.dataset.photo + '"]';
      if (el.dataset.temp) sel += '[data-temp="' + el.dataset.temp + '"]';
      if (el.dataset.filter) sel += '[data-filter="' + el.dataset.filter + '"]';
      if (el.dataset.ready) sel += '[data-ready="' + el.dataset.ready + '"]';
      if (el.dataset.note) sel += '[data-note="' + el.dataset.note + '"]';
      if (el.dataset.tpl) sel += '[data-tpl="' + el.dataset.tpl + '"]';
      if (el.dataset.ratio && el.dataset.act) sel += '[data-ratio="' + el.dataset.ratio + '"]';
      if (el.dataset.tone) sel += '[data-tone="' + el.dataset.tone + '"]';
      if (el.dataset.key) sel += '[data-key="' + el.dataset.key + '"]';
      if (el.dataset.tab) sel += '[data-tab="' + el.dataset.tab + '"]';
      if (el.dataset.track) sel += '[data-track="' + el.dataset.track + '"]';
      if (el.dataset.moment) sel += '[data-moment="' + el.dataset.moment + '"]';
      if (el.dataset.mode) sel += '[data-mode="' + el.dataset.mode + '"]';
      if (el.dataset.min != null && (el.dataset.act === 'sfx-timer' || el.dataset.act === 'med-when')) sel += '[data-min="' + el.dataset.min + '"]';
      if (el.dataset.class) sel += '[data-class="' + el.dataset.class + '"]';
      if (el.dataset.post) sel += '[data-post="' + el.dataset.post + '"]';
      if (el.dataset.vax) sel += '[data-vax="' + el.dataset.vax + '"]';
      if (el.dataset.scheck) sel += '[data-scheck="' + el.dataset.scheck + '"]';
      if (el.dataset.rcheck) sel += '[data-rcheck="' + el.dataset.rcheck + '"]';
      if (el.dataset.unit) sel += '[data-unit="' + el.dataset.unit + '"]';
      if (el.dataset.portion) sel += '[data-portion="' + el.dataset.portion + '"]';
      if (el.dataset.slot) sel += '[data-slot="' + el.dataset.slot + '"]';
      if (el.dataset.reaction) sel += '[data-reaction="' + el.dataset.reaction + '"]';
      if (el.dataset.ing) sel += '[data-ing="' + el.dataset.ing + '"]';
      if (el.dataset.step) sel += '[data-step="' + el.dataset.step + '"]';
      if (el.dataset.meal) sel += '[data-meal="' + el.dataset.meal + '"]';
      return sel;
    }
    if (el.dataset.vaxDate) return '[data-vax-date="' + el.dataset.vaxDate + '"]';
    if (el.dataset.switch) return '[data-switch="' + el.dataset.switch + '"]';
    return null;
  }
  function restoreFocus(sel) {
    if (!sel) return;
    const panel = $('#panel');
    const t = panel ? panel.querySelector(sel) : null;
    if (t && typeof t.focus === 'function') t.focus({ preventScroll: true });
  }

  /* =========================================================
     Data mutations
     ========================================================= */
  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function addLog(type, extra) {
    const now = Date.now();
    const rec = Object.assign({ id: newId('l'), type: type, at: now }, extra || {});
    lsSet(K.logPrefix + rec.id + childSuffix(), JSON.stringify(rec));
    return rec;
  }

  function toggleSleep() {
    const now = Date.now();
    const cur = activeFeedTimer(now);
    if (cur) {
      if (cur.kind !== 'sleep') { toast('모유 타이머가 진행 중이에요 · 먼저 저장하거나 취소해 주세요'); return; }
      const r = finishFeedTimer();
      if (r) toast('수면을 기록했어요 · ' + fmtDur(r.mins));
      return;
    }
    startFeedTimer('sleep');
    toast('수면을 시작했어요 · 다 자면 다시 눌러 주세요');
  }

  async function resizeImageFile(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('read')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error('decode')); };
        img.onload = function () {
          try {
            const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
            const scale = Math.min(1, maxSide / Math.max(w, h));
            const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = cw; canvas.height = ch;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FAF8F5';
            ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (e) { reject(e); }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Photo upload confirmation & delete sheet ---------- */
  function photoModalShareHtml() {
    const conn = cpConnected();
    if (!conn.length) {
      return '<div class="pm-share is-off">' +
          '<span class="pm-share-avs" aria-hidden="true"><svg class="ic"><use href="#i-users"></use></svg></span>' +
          '<span class="pm-share-txt"><b>가족 공유가 꺼져 있어요</b><span>연결된 가족이 없어 이 기기에만 저장돼요</span></span>' +
        '</div>';
    }
    return '<div class="pm-share">' +
        '<span class="pm-share-avs" aria-hidden="true">' + conn.map(function (m) {
          return '<span class="cp-av cp-av-' + esc(m.id) + '">' + esc(m.short) + '</span>';
        }).join('') + '</span>' +
        '<span class="pm-share-txt"><b>가족 공유 앨범에 올라가요</b>' +
          '<span>' + esc(conn.map(function (m) { return m.name; }).join(' · ')) + ' · ' + conn.length + '명과 함께 봐요</span></span>' +
      '</div>';
  }

  function photoUploadBodyHtml(d) {
    const conn = cpConnected();
    const tags = TAG_ORDER.map(function (tg) {
      return '<button type="button" class="filter-chip pm-tag" data-act="photo-draft-tag" data-tag="' + tg + '" aria-pressed="' + (d.tag === tg) + '">#' + esc(TAGS[tg]) + '</button>';
    }).join('');
    return '<div class="pm-preview"><img src="' + d.data + '" alt="올릴 사진 미리보기"></div>' +
      photoModalShareHtml() +
      '<div class="cf-field">' +
        '<span class="cf-label" id="pmTagLabel">태그</span>' +
        '<div class="pm-tags" role="group" aria-labelledby="pmTagLabel">' + tags + '</div>' +
      '</div>' +
      '<label class="cf-field" for="photoDraftNote">' +
        '<span class="cf-label">짧은 메모 (선택)</span>' +
        '<input type="text" id="photoDraftNote" class="cf-input" maxlength="40" autocomplete="off" placeholder="예: 아침부터 깔깔 웃었어요" value="' + esc(d.caption) + '">' +
      '</label>' +
      (d.error ? '<p class="upload-error" role="alert">' + esc(d.error) + '</p>' : '') +
      '<p class="cf-hint">' + (conn.length
        ? '아직 올리지 않았어요 · 올리기를 누르면 위 가족의 공유 앨범에 추가돼요.'
        : '아직 올리지 않았어요 · 올리기를 누르면 이 기기에 저장돼요.') + '</p>' +
      '<div class="cf-actions">' +
        '<button type="button" class="btn btn-soft" data-act="photo-draft-repick">다시 고르기</button>' +
        '<button type="button" class="btn btn-primary" data-act="photo-draft-confirm">' + (conn.length ? '가족 앨범에 올리기' : '이 기기에 저장하기') + '</button>' +
      '</div>';
  }

  function photoDeleteBodyHtml(d) {
    const conn = cpConnected();
    const names = conn.map(function (m) { return m.name; }).join(' · ');
    return '<div class="pm-del">' +
        '<div class="pm-del-thumb"><img src="' + d.src + '" alt="삭제할 사진"></div>' +
        '<p class="pm-del-q">이 사진을 가족 앨범에서 삭제할까요?</p>' +
        '<p class="pm-del-sub">' + (conn.length
          ? esc(names) + '의 앨범에서도 함께 사라져요 · 되돌릴 수 없어요'
          : '삭제하면 되돌릴 수 없어요') + '</p>' +
      '</div>' +
      '<div class="cf-actions">' +
        '<button type="button" class="btn btn-soft" data-act="photo-del-cancel">취소</button>' +
        '<button type="button" class="btn cf-danger" data-act="photo-del-confirm">삭제하기</button>' +
      '</div>';
  }

  function renderPhotoModal() {
    const modal = $('#photoModal');
    if (!modal) return;
    const title = $('#photoModalTitle'), body = $('#photoModalBody');
    if (!title || !body) return;
    if (photoModalMode === 'upload' && photoDraft) {
      title.textContent = '성장컷 올리기';
      body.innerHTML = photoUploadBodyHtml(photoDraft);
    } else if (photoModalMode === 'delete' && photoDelete) {
      title.textContent = '성장컷 삭제';
      body.innerHTML = photoDeleteBodyHtml(photoDelete);
    }
  }

  function openPhotoModal(mode, returnSel) {
    photoModalMode = mode;
    photoModalReturnSel = returnSel || null;
    renderPhotoModal();
    const modal = $('#photoModal');
    if (modal) {
      modal.hidden = false;
      const card = modal.querySelector('.modal-card');
      if (card) card.scrollTop = 0;
    }
    const closeBtn = $('#photoModalClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closePhotoModal() {
    const modal = $('#photoModal');
    const wasOpen = !!(modal && !modal.hidden);
    if (modal) modal.hidden = true;
    const sel = photoModalReturnSel;
    photoModalMode = null;
    photoDraft = null;
    photoDelete = null;
    photoModalReturnSel = null;
    if (wasOpen && sel) {
      const t = $('#panel').querySelector(sel);
      if (t && typeof t.focus === 'function') t.focus({ preventScroll: true });
    }
  }

  async function preparePhotoUpload(file) {
    if (!file || photoPreparing) return;
    uploadError = '';
    if (file.type && file.type.indexOf('image/') !== 0) {
      uploadError = '이미지 파일만 추가할 수 있어요.';
      renderPanel(true);
      return;
    }
    photoPreparing = true;
    try {
      const data = await resizeImageFile(file, 800, 0.78);
      if (openWidget !== 'photo' || $('#panel').hidden) return;
      photoDraft = { data: data, tag: 'smile', caption: '', date: ymd(Date.now()), error: '' };
      openPhotoModal('upload', null);
    } catch (e) {
      uploadError = '사진을 불러오지 못했어요. 다른 사진으로 다시 골라 주세요.';
      renderPanel(true);
    } finally {
      photoPreparing = false;
    }
  }

  function confirmPhotoUpload() {
    if (!photoDraft) return;
    const note = String(photoDraft.caption || '').trim().slice(0, 40);
    const tag = TAG_ORDER.indexOf(photoDraft.tag) >= 0 ? photoDraft.tag : 'smile';
    const id = newId('p');
    const rec = { id: id, data: photoDraft.data, tag: tag, at: Date.now(), caption: note || '방금 올린 사진',
      date: photoDraft.date || ymd(Date.now()), memo: '', deco: { frame: 'cream', sticker: 'none', badge: true } };
    let saved = false;
    try { saved = lsSet(ck(K.photoPrefix + id), JSON.stringify(rec)); } catch (e) { saved = false; }
    if (!saved) {
      photoDraft.error = '사진을 저장하지 못했어요. 큰 사진은 줄여서 다시 올려 주세요.';
      renderPhotoModal();
      return;
    }
    const conn = cpConnected();
    closePhotoModal();
    uploadError = '';
    renderBoard();
    if (openWidget === 'photo') renderPanel();
    updateStatus();
    const f = document.querySelector('#paneAction [data-act="photo-del"][data-photo="' + id + '"]');
    if (f) f.focus({ preventScroll: true });
    toast(conn.length
      ? '가족 앨범에 성장컷을 올렸어요 · ' + conn.map(function (m) { return m.name; }).join(' · ')
      : '성장컷을 이 기기에 저장했어요');
  }

  function confirmPhotoDelete() {
    if (!photoDelete) return;
    const id = photoDelete.id;
    lsRemove(ck(K.photoPrefix + id));
    closePhotoModal();
    uploadError = '';
    renderBoard();
    if (openWidget === 'photo') renderPanel();
    updateStatus();
    const next = document.querySelector('#paneAction [data-act="photo-del"]');
    if (next) next.focus({ preventScroll: true });
    else {
      const pill = document.querySelector('#panelSwitch [data-switch="photo"]');
      if (pill) pill.focus({ preventScroll: true });
    }
    toast('성장컷을 삭제했어요');
  }

  /* =========================================================
     Event wiring
     ========================================================= */
  /* ---- ✋ 홈 보드 롱프레스 순서 편집 (Pointer Events · iOS Safari) ---- */
  function setupReorderInteractions() {
    ensureReorderBar();
    const board = $('#board');
    if (!board) return;

    // iOS Safari 길게 누르기 콜아웃/이미지 드래그 방지
    board.addEventListener('contextmenu', function (e) { if (reorderMode || reorderPress) e.preventDefault(); });
    board.addEventListener('dragstart', function (e) { if (reorderMode || reorderPress) e.preventDefault(); });

    board.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const card = e.target.closest ? e.target.closest('.widget') : null;
      if (!card || card.closest('#board') !== board) return;
      if (reorderPress || reorderDrag) return; // 멀티터치·중복 제스처 방지
      const key = card.dataset.widget;
      if (reorderMode) {
        // 편집 모드에서는 바로 드래그/탭 받기 시작 (400ms 기다리지 않음)
        reorderPress = { pointerId: e.pointerId, key: key, startX: e.clientX, startY: e.clientY, active: true, timer: 0 };
        return;
      }
      const press = { pointerId: e.pointerId, key: key, startX: e.clientX, startY: e.clientY, active: false, timer: 0 };
      press.timer = window.setTimeout(function () {
        if (reorderPress !== press) return;
        press.active = true;
        enterReorderMode();
        suppressClickBriefly();
        const el = board.querySelector('.widget[data-widget="' + press.key + '"]');
        if (el) {
          el.classList.add('is-reorder-poked');
          window.setTimeout(function () { el.classList.remove('is-reorder-poked'); }, 320);
        }
      }, REORDER_PRESS_MS);
      reorderPress = press;
    });

    document.addEventListener('pointermove', function (e) {
      const press = reorderPress;
      if (!press || press.pointerId !== e.pointerId) return;
      const dx = e.clientX - press.startX, dy = e.clientY - press.startY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (!press.active) {
        // 롱프레스 전 손가락 이동 = 스크롤/스와이프 의도 → 롱프레스 취소
        if (dist > REORDER_MOVE_TOLERANCE) cancelPendingReorderPress();
        return;
      }
      if (!reorderMode) return;
      if (!reorderDrag) {
        if (dist < 6) return;
        if (reorderStorageKey(press.key) == null) return; // 히어로는 끌 수 없음
        startReorderDrag(press, e);
      }
      if (reorderDrag && reorderDrag.pointerId === e.pointerId) updateReorderDrag(e.clientX, e.clientY);
    }, { passive: true });

    document.addEventListener('pointerup', function (e) {
      const press = reorderPress;
      if (!press || press.pointerId !== e.pointerId) return;
      window.clearTimeout(press.timer);
      reorderPress = null;
      if (reorderDrag && reorderDrag.pointerId === e.pointerId) {
        finishReorderDrag(e.clientX, e.clientY);
        return;
      }
      if (press.active && reorderMode) {
        suppressClickBriefly();
        handleReorderTapKey(press.key);
      }
    });

    document.addEventListener('pointercancel', function (e) {
      if (reorderPress && reorderPress.pointerId === e.pointerId) cancelPendingReorderPress();
      if (reorderDrag && reorderDrag.pointerId === e.pointerId) cancelReorderDrag();
    });

    // 드래그·편집 중 iOS Safari 스크롤/바운스 막기
    document.addEventListener('touchmove', function (e) {
      if (reorderDrag || (reorderPress && reorderPress.active)) {
        try { e.preventDefault(); } catch (err) { /* ignore */ }
      }
    }, { passive: false });
  }

  function init() {
    applyTheme();
    applyNight();
    renderHeader();
    renderBoard();
    setupReorderInteractions();

    /* ---- Top bar ---- */
    $('#themeBtn').addEventListener('click', function () {
      migrateLegacyMode();
      lsSet(K.mode, effectiveTheme() === 'dark' ? 'light' : 'dark');
      applyTheme();
      updateThemeModalSelection();
    });
    $('#paletteBtn').addEventListener('click', openThemeModal);
    $('#themeModalClose').addEventListener('click', closeThemeModal);
    $('#themeModal').addEventListener('click', function (e) {
      if (e.target === $('#themeModal')) { closeThemeModal(); return; }
      const el = e.target.closest('[data-act]');
      if (!el) return;
      if (el.dataset.act === 'theme-pick') {
        pickTheme(el.dataset.theme);
        const f = $('#themeModal .theme-opt[data-theme="' + el.dataset.theme + '"]');
        if (f) f.focus({ preventScroll: true });
      }
    });
    $('#themeModal').addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const focusables = $$('button, [href], input, select, textarea', $('#themeModal')).filter(function (el) {
        return !el.disabled && el.offsetParent !== null;
      });
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    $('#nightBtn').addEventListener('click', function () {
      setNightMode(!isNightMode());
      const btn = $('#nightBtn');
      if (btn) btn.focus({ preventScroll: true });
    });
    if (mqDark && mqDark.addEventListener) {
      mqDark.addEventListener('change', function () {
        if (!getSavedColorMode()) { applyTheme(); updateThemeModalSelection(); }
      });
    }
    if (isNightHours() && !isNightMode() && ssGet('bh_night_hint') !== '1') {
      ssSet('bh_night_hint', '1');
      window.setTimeout(function () {
        toast('🌙 지금 새벽 시간이에요 · 오른쪽 새벽 버튼으로 저조도 모드 켜기');
      }, 900);
    }

    /* ---- Child switcher & add/edit sheet ---- */
    function refocusModal(sel) {
      const modal = $('#childModal');
      const t = modal ? modal.querySelector(sel) : null;
      if (t && typeof t.focus === 'function') t.focus({ preventScroll: true });
    }
    $('#childBar').addEventListener('click', function (e) {
      const add = e.target.closest('#childAddBtn');
      if (add) { openChildModal('add'); return; }
      const edit = e.target.closest('[data-child-edit]');
      if (edit) { openChildModal('edit', edit.dataset.childEdit); return; }
      const pill = e.target.closest('.child-pill');
      if (!pill) return;
      const id = pill.dataset.child;
      if (id === activeChildId()) openChildModal('edit', id);
      else switchChild(id);
    });
    $('#childModalClose').addEventListener('click', closeChildModal);
    $('#childModal').addEventListener('click', function (e) {
      if (e.target === $('#childModal')) { closeChildModal(); return; }
      const el = e.target.closest('[data-act]');
      if (!el || !childModal) return;
      const act = el.dataset.act;
      if (act === 'cf-stage') {
        childModal.stage = el.dataset.stage;
        childModal.stageTouched = true;
        renderChildModal();
        refocusModal('[data-act="cf-stage"][data-stage="' + el.dataset.stage + '"]');
      } else if (act === 'cf-gender') {
        childModal.gender = validGender(el.dataset.gender);
        renderChildModal();
        refocusModal('[data-act="cf-gender"][data-gender="' + childModal.gender + '"]');
      } else if (act === 'cf-feeding') {
        childModal.feeding = validFeeding(el.dataset.feeding);
        renderChildModal();
        refocusModal('[data-act="cf-feeding"][data-feeding="' + childModal.feeding + '"]');
      } else if (act === 'cf-emoji') {
        childModal.emoji = el.dataset.emoji;
        childModal.photo = '';
        renderChildModal();
        refocusModal('[data-act="cf-emoji"][data-emoji="' + el.dataset.emoji + '"]');
      } else if (act === 'cf-color') {
        childModal.color = el.dataset.color;
        renderChildModal();
        refocusModal('[data-act="cf-color"][data-color="' + el.dataset.color + '"]');
      } else if (act === 'cf-photo-remove') {
        childModal.photo = '';
        renderChildModal();
        refocusModal('#cfPhotoInput');
      } else if (act === 'cf-birth-clear') {
        childModal.birthDate = '';
        renderChildModal();
        refocusModal('#cfBirth');
      } else if (act === 'cf-cancel') {
        closeChildModal();
      } else if (act === 'cf-delete') {
        if (!childModal.confirmDelete) {
          childModal.confirmDelete = true;
          renderChildModal();
          refocusModal('[data-act="cf-delete"]');
        } else {
          const editId = childModal.id;
          const removed = getChildren().find(function (c) { return c.id === editId; });
          if (deleteChild(editId)) {
            closeChildModal();
            activeQ = null; shopCat = null; photoFilter = 'all'; teaserOpen = false;
            resetCheckState(); commOpenPost = null; commCmtDraft = '';
            renderHeader();
            renderBoard();
            if (openWidget) renderPanel({ resetScroll: true });
            updateStatus();
            toast((removed ? removed.name : '아이') + '를 목록에서 지웠어요 · ' + getChildren().length + '명 남았어요');
          }
        }
      } else if (act === 'cf-reset-all') {
        if (!childModal.confirmResetAll) {
          childModal.confirmResetAll = true;
          renderChildModal();
          refocusModal('[data-act="cf-reset-all"]');
        } else {
          wipeAllRecords();
          closeChildModal();
          activeQ = null; photoFilter = 'all'; photoAgeFilter = 'all'; teaserOpen = false;
          resetCheckState(); commOpenPost = null; commCmtDraft = '';
          renderHeader(); renderBoard(); updateStatus();
          if (openWidget) renderPanel({ resetScroll: true });
          toast('모든 아이 · 8개 탭 기록을 0으로 비웠어요 · 이제 내 아이로 새로 시작해요');
        }
      } else if (act === 'cf-reset-all-cancel') {
        if (childModal) { childModal.confirmResetAll = false; renderChildModal(); refocusModal('[data-act="cf-reset-all"]'); }
      } else if (act === 'cf-reset-samples') {
        if (!childModal.confirmReset) {
          childModal.confirmReset = true;
          renderChildModal();
          refocusModal('[data-act="cf-reset-samples"]');
        } else {
          resetSampleChildren();
          closeChildModal();
          activeQ = null; shopCat = null; photoFilter = 'all'; teaserOpen = false;
          resetCheckState(); commOpenPost = null; commCmtDraft = '';
          renderHeader();
          renderBoard();
          if (openWidget) renderPanel({ resetScroll: true });
          updateStatus();
          toast('신생아 · 돌쟁이 기본 세팅으로 되돌리고 모든 기록을 0으로 비웠어요');
        }
      } else if (act === 'cf-save') {
        const inp = $('#cfName');
        const name = ((inp && inp.value) || childModal.name || '').trim().slice(0, 10);
        if (!name) { toast('아이 이름을 적어 주세요'); if (inp) inp.focus(); return; }
        const data = { name: name, stage: childModal.stage, emoji: childModal.emoji, color: childModal.color, birthDate: childModal.birthDate || '', gender: childModal.gender, feeding: childModal.feeding, photo: childModal.photo || '' };
        if (childModal.mode === 'add') {
          const c = addChild(data);
          applyFeedingFit(c.id, data.feeding);
          setActiveChild(c.id);
          closeChildModal();
          activeQ = null; shopCat = null; photoFilter = 'all'; teaserOpen = false;
          resetCheckState(); commOpenPost = null; commCmtDraft = '';
          renderHeader();
          renderBoard();
          if (openWidget) renderPanel({ resetScroll: true });
          updateStatus();
          toast(c.name + ' 추가! · ' + childAgeLine(c) + ' 홈보드가 열렸어요');
        } else {
          const editId = childModal.id;
          updateChild(editId, data);
          applyFeedingFit(editId, data.feeding);
          closeChildModal();
          renderHeader();
          renderBoard();
          if (openWidget) renderPanel();
          updateStatus();
          const saved = getChildren().find(function (c) { return c.id === editId; });
          toast('아이 설정을 저장했어요 · ' + name + ' (' + childAgeLine(saved) + ')');
        }
      }
    });
    $('#childModal').addEventListener('input', function (e) {
      if (!childModal || !e.target) return;
      if (e.target.id === 'cfName') {
        childModal.name = e.target.value;
        const pn = $('#cfProfileName');
        if (pn) pn.textContent = e.target.value.trim() || '새 아이';
      } else if (e.target.id === 'cfBirth') {
        handleChildBirthInput(e.target.value);
      }
    });
    $('#childModal').addEventListener('change', function (e) {
      if (!childModal || !e.target) return;
      if (e.target.id === 'cfPhotoInput') handleChildPhotoPick(e.target.files && e.target.files[0]);
      else if (e.target.id === 'cfBirth') handleChildBirthInput(e.target.value);
    });
    $('#childModal').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'cfName') {
        e.preventDefault();
        const btn = $('#childModal [data-act="cf-save"]');
        if (btn) btn.click();
      }
    });

    $('#stageSwitch').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-stage]');
      if (!b) return;
      _lastVaxRemindCheck = 0;
      setStage(b.dataset.stage);
    });

    /* ---- Co-parent invite sheet ---- */
    $('#coparentClose').addEventListener('click', closeCoparentModal);
    $('#coparentModal').addEventListener('click', function (e) {
      if (e.target === $('#coparentModal')) { closeCoparentModal(); return; }
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'cp-role') {
        const member = el.dataset.member, role = el.dataset.role;
        const m = COPARENTS.find(function (x) { return x.id === member; });
        if (!m || (role !== 'co' && role !== 'view' && role !== 'off')) return;
        lsSet(K.coparentPrefix + member, role);
        renderCoparentModal();
        renderBoard();
        if (openWidget === 'feed') renderPanel();
        updateStatus();
        const f = $('#coparentModal [data-act="cp-role"][data-member="' + member + '"][data-role="' + role + '"]');
        if (f) f.focus({ preventScroll: true });
        const msg = role === 'co' ? m.name + ' · 함께 기록할 수 있게 바꿨어요'
          : (role === 'view' ? m.name + ' · 보기만 하도록 바꿨어요' : m.name + ' · 연결을 해제했어요');
        toast(msg);
      } else if (act === 'cp-copy') {
        copyText(cpInviteText()).then(function (ok) {
          cpFlash = ok ? '복사됐어요 · 카카오톡 대화방에 붙여넣어 주세요' : '복사가 안 됐어요 · 위 미리보기 문구를 길게 눌러 복사해 주세요';
          renderCoparentModal();
          toast(ok ? '초대 문구를 복사했어요' : '복사가 안 되면 미리보기 문구를 길게 눌러 주세요');
          window.clearTimeout(cpFlashTimer);
          cpFlashTimer = window.setTimeout(function () {
            cpFlash = '';
            const cm = $('#coparentModal');
            if (cm && !cm.hidden) renderCoparentModal();
          }, 3000);
        });
      }
    });

    /* ---- Voice log sheet ---- */
    $('#voiceClose').addEventListener('click', closeVoiceModal);
    $('#voiceModal').addEventListener('click', function (e) {
      if (e.target === $('#voiceModal')) { closeVoiceModal(); return; }
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'voice-mic') {
        toggleVoiceListening();
      } else if (act === 'voice-submit') {
        submitVoiceText();
      } else if (act === 'voice-sample') {
        const txt = el.dataset.text || '';
        const inp = $('#voiceText');
        if (inp) inp.value = txt;
        if (voiceModal) voiceModal.text = txt;
        submitVoiceText(txt);
      }
    });
    $('#voiceModal').addEventListener('input', function (e) {
      if (e.target && e.target.id === 'voiceText' && voiceModal) {
        voiceModal.text = e.target.value;
        updateVoicePreview(e.target.value);
      }
    });
    $('#voiceModal').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'voiceText') {
        e.preventDefault();
        submitVoiceText(e.target.value);
      }
    });

    /* ---- Photo upload confirm / delete sheet ---- */
    $('#photoModalClose').addEventListener('click', function () { closePhotoModal(); });
    $('#photoModal').addEventListener('click', function (e) {
      if (e.target === $('#photoModal')) { closePhotoModal(); return; }
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'photo-draft-tag') {
        if (!photoDraft) return;
        const tg = el.dataset.tag;
        if (TAG_ORDER.indexOf(tg) < 0) return;
        photoDraft.tag = tg;
        photoDraft.error = '';
        renderPhotoModal();
        const f = $('#photoModal [data-act="photo-draft-tag"][data-tag="' + tg + '"]');
        if (f) f.focus({ preventScroll: true });
      } else if (act === 'photo-draft-repick') {
        closePhotoModal();
        const inp = $('#photoInput');
        if (inp) { inp.value = ''; inp.click(); }
      } else if (act === 'photo-draft-confirm') {
        confirmPhotoUpload();
      } else if (act === 'photo-del-cancel') {
        closePhotoModal();
      } else if (act === 'photo-del-confirm') {
        confirmPhotoDelete();
      }
    });
    $('#photoModal').addEventListener('input', function (e) {
      if (e.target && e.target.id === 'photoDraftNote' && photoDraft) {
        photoDraft.caption = e.target.value.slice(0, 40);
      }
    });
    $('#photoModal').addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const focusables = $$('button, [href], input, select, textarea', $('#photoModal')).filter(function (el) {
        return !el.disabled && el.offsetParent !== null;
      });
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    /* ---- Homeboard ---- */
    const footEl = document.querySelector('.board-foot');
    if (footEl) footEl.addEventListener('click', function (e) {
      const tilesBtn = e.target.closest('#footTiles');
      if (tilesBtn) { e.preventDefault(); openTileModal(); return; }
      const cpBtn = e.target.closest('[data-coparent-open]');
      if (cpBtn) { e.preventDefault(); openCoparentModal(); }
    });
    window.addEventListener('resize', function () {
      window.clearTimeout(_tileResizeTimer);
      _tileResizeTimer = window.setTimeout(function () { renderBoard(); }, 120);
    });
    $('#board').addEventListener('click', function (e) {
      if (reorderMode) {
        // 편집 모드: 롱프레스/드래그 직후 딸려오는 클릭은 무시, 빈 공간 탭은 편집 종료
        if (suppressNextClick) { suppressNextClick = false; e.preventDefault(); e.stopPropagation(); return; }
        if (Date.now() - reorderStartedAt < 300) return;
        const rCard = e.target.closest ? e.target.closest('.widget') : null;
        if (!rCard) { exitReorderMode(); return; }
        handleReorderTapKey(rCard.dataset.widget);
        return;
      }
      const cpBtn = e.target.closest('[data-coparent-open]');
      if (cpBtn) { e.preventDefault(); e.stopPropagation(); openCoparentModal(); return; }
      const quick = e.target.closest('[data-quick]');
      if (quick) {
        const now = Date.now();
        if (quick.dataset.quick === 'log-formula') {
          addLog('formula', { amount: 120 });
          toast('분유 120ml를 기록했어요');
        } else if (quick.dataset.quick === 'toggle-food') {
          const id = quick.dataset.food;
          if (id && !isFoodDone(id)) {
            lsSet(ck(K.foodPrefix + id), now);
            const f = FOODS.find(function (x) { return x.id === id; });
            toast((f ? f.name : '이유식') + ' 완료!');
          }
        }
        renderBoard();
        renderHeader();
        return;
      }
      const card = e.target.closest('.widget');
      if (!card) return;
      openPanel(card.dataset.widget);
    });

    /* ---- Panel controls ---- */
    $('#panelBack').addEventListener('click', closePanel);
    $('#panelClose').addEventListener('click', closePanel);

    $('#panelSwitch').addEventListener('click', function (e) {
      const b = e.target.closest('[data-switch]');
      if (!b) return;
      if (b.getAttribute('aria-pressed') === 'true') return;
      switchWidget(b.dataset.switch);
    });

    /* ---- Focus-driven dynamic split: 탭·포커스한 쪽을 72%로 넓힌다 (스크롤로는 바뀌지 않음) ----
       포인터로 누르는 중(mousedown→focusin)에는 비율을 바꾸지 않고 click에서 바꿔,
       레이아웃이 먼저 움직여 버튼 클릭을 놓치는 일을 막는다. 키보드 포커스·프로그램 포커스는 즉시 반영. */
    let panePointerActive = false;
    let panePointerTimer = 0;
    function panePointerDown() { panePointerActive = true; window.clearTimeout(panePointerTimer); }
    function panePointerUp() {
      // 터치는 touchend 뒤에 mousedown·focusin이 조금 늦게 따라오므로, click이 끝날 때까지 누름 상태를 유지한다
      window.clearTimeout(panePointerTimer);
      panePointerTimer = window.setTimeout(function () { panePointerActive = false; }, 500);
    }
    document.addEventListener('pointerdown', panePointerDown, true);
    document.addEventListener('touchstart', panePointerDown, { capture: true, passive: true });
    document.addEventListener('pointerup', panePointerUp, true);
    document.addEventListener('pointercancel', panePointerUp, true);
    document.addEventListener('touchend', panePointerUp, { capture: true, passive: true });
    document.addEventListener('touchcancel', panePointerUp, { capture: true, passive: true });
    document.addEventListener('click', function () {
      window.clearTimeout(panePointerTimer);
      panePointerTimer = window.setTimeout(function () { panePointerActive = false; }, 0);
    }, false);
    $('#panel').addEventListener('click', function (e) {
      const t = e.target;
      if (!t || !t.closest) return;
      const fBtn = t.closest('[data-focus-set]');
      if (fBtn) { setPaneFocus(fBtn.dataset.focusSet); return; }
      if (t.closest('.split-bottom')) setPaneFocus('guide');
      else if (t.closest('.split-top')) setPaneFocus('work');
    });
    $('#panel').addEventListener('focusin', function (e) {
      if (panePointerActive) return;
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.split-bottom')) setPaneFocus('guide');
      else if (t.closest('.split-top')) setPaneFocus('work');
    });

    /* ---- Slider & field live sync (no re-render while typing/dragging) ---- */
    $('#panel').addEventListener('input', function (e) {
      const t = e.target;
      if (!t) return;
      if (t.id === 'tempSlider') {
        sliderTemp = Number(t.value);
        const out = $('#tempOut');
        if (out) out.textContent = sliderTemp.toFixed(1) + '°C';
      } else if (t.id === 'sfxVol') {
        sfx.vol = clamp(Number(t.value) / 100, 0, 1);
        lsSet(K.soundVol, sfx.vol);
        const out = $('#sfxVolOut');
        if (out) out.textContent = Math.round(sfx.vol * 100) + '%';
        if (sfxAudio) sfxAudio.volume = sfx.vol;
      } else if (t.id === 'cmDraft') {
        commDraft = t.value;
      } else if (t.id === 'cmCmtInput') {
        commCmtDraft = t.value;
      } else if (t.id === 'coachInput') {
        coachDraft = t.value;
        updateCoachLive();
      } else if (t.id === 'clinicQuery' || t.id === 'vaxClinicQuery' || t.id === 'chkClinicQuery') {
        clinicCtx(clinicKeyByInputId(t.id)).state.draft = t.value;
      } else if (t.getAttribute && t.getAttribute('data-food-field')) {
        const fd = foodDraftState();
        fd[t.getAttribute('data-food-field')] = t.value;
      }
    });

    /* ---- AI 코치: 직접 질문 전송 / 실시간 지식 검색 ---- */
    $('#panel').addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'coachForm') {
        e.preventDefault();
        submitCoachInput();
      }
    });
    $('#panel').addEventListener('keydown', function (e) {
      if (e.target && e.target.id === 'coachInput' && e.key === 'Enter') {
        e.preventDefault();
        submitCoachInput();
      }
      if (e.target && (e.target.id === 'clinicQuery' || e.target.id === 'vaxClinicQuery' || e.target.id === 'chkClinicQuery') && e.key === 'Enter') {
        e.preventDefault();
        loadClinicsSearch(clinicKeyByInputId(e.target.id), e.target.value);
      }
      if (e.target && e.target.id === 'foodIngCustom' && e.key === 'Enter') {
        e.preventDefault();
        const addBtn = $('#paneAction [data-act="food-ing-add"]');
        if (addBtn) addBtn.click();
      }
    });

    /* ---- File upload ---- */
    $('#panel').addEventListener('change', function (e) {
      if (e.target && (e.target.id === 'photoInput' || e.target.id === 'photoCameraInput')) {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        preparePhotoUpload(f);
        return;
      }
      if (e.target && e.target.dataset && e.target.dataset.photoDate) {
        const pid = e.target.dataset.photoDate;
        const v = /^\d{4}-\d{2}-\d{2}$/.test(e.target.value || '') ? e.target.value : ymd(Date.now());
        updatePhotoRecord(pid, { date: v });
        renderPanel();
        restoreFocus('[data-photo-date="' + pid + '"]');
        toast('촬영일을 ' + v.replace(/-/g, '.') + '(으)로 저장했어요 · ' + photoAgeTag(getStage(), v));
      }
      if (e.target && e.target.dataset && e.target.dataset.photoMemo) {
        const pid = e.target.dataset.photoMemo;
        const memo = String(e.target.value || '').trim().slice(0, 60);
        updatePhotoRecord(pid, { memo: memo });
        renderPanel();
        restoreFocus('[data-photo-memo="' + pid + '"]');
        toast(memo ? '사진 메모를 저장했어요' : '사진 메모를 지웠어요');
      }
      if (e.target && e.target.id === 'medTimeInput') {
        const mt = /^(\d{2}):(\d{2})$/.exec(e.target.value || '');
        if (mt) {
          const nowT = Date.now();
          let ts = todayAt(Number(mt[1]), Number(mt[2]), nowT);
          if (ts > nowT + 5 * 60000) ts -= 24 * 3600 * 1000;
          medCustomAt = ts;
          medOffsetMin = 0;
          renderPanel();
          toast(fmtTime(ts) + '로 투약 시각을 맞췄어요 · 아래 기록 버튼을 눌러 주세요');
        }
        return;
      }
      if (e.target && (e.target.id === 'stoolPhotoInput' || e.target.id === 'rashPhotoInput')) {
        const f = e.target.files && e.target.files[0];
        const kind = e.target.id === 'stoolPhotoInput' ? 'stool' : 'rash';
        e.target.value = '';
        prepareCheckPhoto(f, kind);
        return;
      }
      if (e.target && e.target.dataset && e.target.dataset.vaxDate) {
        const vid = e.target.dataset.vaxDate;
        const found = findScheduleItem(vid);
        const v = /^\d{4}-\d{2}-\d{2}$/.test(e.target.value || '') ? e.target.value : '';
        if (found && v) {
          lsSet(ck(K.vaxPrefix + vid), JSON.stringify({ date: v, at: vaxDateFromYmd(v) }));
          renderPanel();
          restoreFocus('[data-vax-date="' + vid + '"]');
          toast(found.label + (found.type === 'checkup' ? ' 검진일을 ' : ' 접종일을 ') + vaxFmtDate(v) + '(으)로 저장했어요');
        }
      }
      if (e.target && e.target.dataset && e.target.dataset.checkMemo) {
        const cid = e.target.dataset.checkMemo;
        const item = CHECKUP_ITEMS.find(function (x) { return x.id === cid; });
        if (item) {
          const memo = String(e.target.value || '').trim().slice(0, 120);
          saveCheckupMeta(cid, { memo: memo });
          renderPanel();
          restoreFocus('[data-check-memo="' + cid + '"]');
          toast(item.name + (memo ? ' 메모를 저장했어요' : ' 메모를 지웠어요'));
        }
      }
      if (e.target && e.target.dataset && (e.target.dataset.checkHeight || e.target.dataset.checkWeight)) {
        const isH = !!e.target.dataset.checkHeight;
        const cid = isH ? e.target.dataset.checkHeight : e.target.dataset.checkWeight;
        const item = CHECKUP_ITEMS.find(function (x) { return x.id === cid; });
        if (item) {
          const raw = String(e.target.value || '').trim().slice(0, 6);
          const num = parseFloat(raw);
          const val = raw && isFinite(num) && num > 0 ? String(Math.round(num * 10) / 10) : '';
          saveCheckupMeta(cid, isH ? { height: val } : { weight: val });
          renderPanel();
          restoreFocus(isH ? '[data-check-height="' + cid + '"]' : '[data-check-weight="' + cid + '"]');
          toast(item.name + (isH ? ' 키 ' : ' 몸무게 ') + (val ? val + (isH ? 'cm' : 'kg') + '를 저장했어요' : '기록을 지웠어요'));
        }
      }
    });

    /* ---- Panel typing: 직접 입력 값 초안 유지 ---- */
    $('#panel').addEventListener('input', function (e) {
      const t = e.target;
      const f = t && t.getAttribute ? t.getAttribute('data-feed-field') : null;
      if (!f) return;
      const d = feedDraftState();
      d[f] = t.value;
    });
    $('#panel').addEventListener('input', function (e) {
      const t = e.target;
      const ff = t && t.getAttribute ? t.getAttribute('data-food-field') : null;
      if (!ff) return;
      const fd = foodDraftState();
      fd[ff] = t.value;
    });

    /* ---- Panel action delegation ---- */
    $('#panel').addEventListener('click', function (e) {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      const now = Date.now();
      const stage = getStage();
      let msg = null;
      let keepScroll = true;

      /* ---- 🏥 주변 소아과 · 치과: 내 위치 · 지역 검색 · 빠른 검색 ---- */
      if (act === 'clinic-locate') { loadClinicsNearby(clinicActCtx(el)); return; }
      if (act === 'clinic-search') {
        const ck1 = clinicActCtx(el);
        const ctx1 = clinicCtx(ck1);
        const inp = document.getElementById(ctx1.id + 'Query');
        loadClinicsSearch(ck1, inp ? inp.value : ctx1.state.draft);
        return;
      }
      if (act === 'clinic-quick') {
        const ck2 = clinicActCtx(el);
        const ctx2 = clinicCtx(ck2);
        const qq = el.dataset.q || '';
        ctx2.state.draft = qq;
        const inp = document.getElementById(ctx2.id + 'Query');
        if (inp) inp.value = qq;
        if (qq === '달빛') loadClinicsNight();
        else loadClinicsSearch(ck2, qq);
        return;
      }
      if (act === 'chk-clinic-kind') {
        const kind = el.dataset.kind === 'dental' ? 'dental' : 'pediatric';
        if (chkClinicState.kind !== kind) {
          const prevMode = chkClinicState.mode, prevQ = chkClinicState.q;
          chkClinicSetKind(kind);
          renderPanel();
          restoreFocus('[data-act="chk-clinic-kind"][data-kind="' + kind + '"]');
          toast(kind === 'dental' ? '🦷 치아검진 치과로 바꿨어요' : '🩺 영유아검진 소아과로 바꿨어요');
          chkClinicResume(prevMode, prevQ);
        }
        return;
      }

      /* ---- 🧹 탭별 초기화 (인라인 2단 확인) · 샘플 사진 다시 불러오기 ---- */
      if (act === 'tab-reset' || act === 'tab-reset-cancel' || act === 'tab-reset-restore') {
        const tabKey = el.dataset.tab || activeResetTabKey(openWidget);
        if (!tabKey || !TAB_RESET_META[tabKey]) return;
        if (act === 'tab-reset-cancel') {
          clearTabResetArm();
          renderPanel();
          const rb = $('#paneAction [data-act="tab-reset"]');
          if (rb) rb.focus({ preventScroll: true });
          return;
        }
        if (act === 'tab-reset-restore') {
          if (tabKey === 'photo') {
            setResetFlag('photo', false);
            photoFilter = 'all'; photoAgeFilter = 'all';
            renderPanel(); renderBoard(); updateStatus();
            const rbtn = $('#paneAction [data-act="tab-reset"]');
            if (rbtn) rbtn.focus({ preventScroll: true });
            toast('샘플 사진 ' + SAMPLE_PHOTOS.length + '컷을 다시 불러왔어요');
          }
          return;
        }
        const armedId = activeChildId() + ':' + tabKey;
        if (tabResetArmed !== armedId || now > tabResetExpiresAt) {
          tabResetArmed = armedId;
          tabResetExpiresAt = now + 4000;
          window.clearTimeout(tabResetTimer);
          tabResetTimer = window.setTimeout(function () {
            if (tabResetArmed === armedId) {
              tabResetArmed = null; tabResetExpiresAt = 0;
              if (openWidget) renderPanel();
            }
          }, 4200);
          renderPanel();
          const rbtn2 = $('#paneAction [data-act="tab-reset"]');
          if (rbtn2) rbtn2.focus({ preventScroll: true });
        } else {
          const nm = getName();
          const meta = TAB_RESET_META[tabKey];
          resetTabFor(tabKey);
          clearTabResetArm();
          renderHeader(); renderBoard(); updateStatus();
          renderPanel();
          toast(nm + ' · ' + meta.done);
        }
        return;
      }
      if (tabResetArmed) clearTabResetArm();

      if (act === 'diaper-tab' || act === 'hospital-tab') {
        const nextTab = el.dataset.tab === 'photo' ? 'photo' : 'log';
        if (act === 'diaper-tab') diaperTab = nextTab; else hospitalTab = nextTab;
        renderPanel({ resetScroll: true });
        const a0 = $('#paneAction'); if (a0) a0.scrollTop = 0;
        restoreFocus('[data-act="' + act + '"][data-tab="' + nextTab + '"]');
        return;
      }
      /* ---- 🩺 사진 상태 점검: 상태 칩 · 비우기 ---- */
      if (act === 'stool-chip' || act === 'rash-chip') {
        const isStool = act === 'stool-chip';
        const stChk = isStool ? stoolCheck : rashCheck;
        const cid = isStool ? el.dataset.scheck : el.dataset.rcheck;
        if (!cid) return;
        const hadResult = !!$('#checkResult');
        if (stChk.chips[cid]) delete stChk.chips[cid]; else stChk.chips[cid] = 1;
        const fselChk = focusSelectorFor(el);
        renderPanel();
        renderBoard();
        restoreFocus(fselChk);
        if (!hadResult) scrollCheckResultIntoView();
        return;
      }
      if (act === 'stool-clear' || act === 'rash-clear') {
        if (act === 'stool-clear') stoolCheck = { photo: null, color: null, chips: {} };
        else rashCheck = { photo: null, color: null, chips: {} };
        renderPanel({ resetScroll: true });
        const a1 = $('#paneAction'); if (a1) a1.scrollTop = 0;
        toast(act === 'stool-clear' ? '대변 사진과 선택을 비웠어요' : '피부 발진 사진과 선택을 비웠어요');
        return;
      }
      if (act === 'coparent-open') { openCoparentModal(); return; }
      if (act === 'voice-open') { openVoiceModal(openWidget); return; }
      if (act === 'night-on') { setNightMode(true); return; }

      /* ---- ⏱ 실시간 타이머 · 🕒 일과표 · 📅 7일 리듬 · 🔁 직전 기록 복사 ---- */
      if (act === 'timer-start') {
        const kind = el.dataset.kind;
        if (!startFeedTimer(kind)) return;
        renderPanel(); renderBoard(); updateStatus();
        restoreFocus('[data-act="timer-finish"]');
        toast(feedTimerLabel(kind) + ' 타이머를 시작했어요 · 끝나면 기록 저장을 눌러 주세요');
        return;
      }
      if (act === 'timer-finish') {
        const r = finishFeedTimer();
        renderPanel(); renderBoard(); updateStatus();
        if (!r) return;
        restoreFocus('[data-act="timer-start"]');
        toast(r.kind === 'sleep'
          ? '수면을 기록했어요 · ' + fmtDur(r.mins)
          : '모유(' + (r.rec.side === 'right' ? '오른쪽' : '왼쪽') + ') ' + r.mins + '분을 기록했어요');
        return;
      }
      if (act === 'timer-cancel') {
        clearFeedTimer();
        renderPanel(); renderBoard(); updateStatus();
        restoreFocus('[data-act="timer-start"]');
        toast('타이머를 취소했어요 · 기록하지 않았어요');
        return;
      }
      if (act === 'tl-pick') {
        timelineSel = el.dataset.tlid || '';
        renderPanel();
        restoreFocus('[data-act="tl-pick"][data-tlid="' + timelineSel + '"]');
        return;
      }
      if (act === 'wr-pick') {
        weekSelYmd = el.dataset.ymd || '';
        renderPanel();
        restoreFocus('[data-act="wr-pick"][data-ymd="' + weekSelYmd + '"]');
        return;
      }
      if (act === 'copy-last-feed') {
        const dayNow = computeDay(stage, now);
        const src = dayNow.logs.find(function (l) { return l.id === el.dataset.id; });
        if (!src) { renderPanel(); toast('직전 기록을 찾을 수 없어요'); return; }
        let copyMsg = '';
        if (src.type === 'sleep') {
          const dur = Math.max(60000, src.end - src.at);
          const rec = { id: newId('l'), type: 'sleep', at: now - dur, end: now };
          lsSet(K.logPrefix + rec.id + childSuffix(), JSON.stringify(rec));
          copyMsg = '직전 수면 ' + fmtDur(Math.round(dur / 60000)) + ' 그대로 다시 기록했어요';
        } else {
          const extra = {};
          if (src.type === 'formula' || src.type === 'pump') {
            extra.amount = Number(src.amount) || (src.type === 'formula' ? 120 : 80);
            const fld = src.type === 'formula' ? 'ml' : 'pump';
            feedDraftState()[fld] = extra.amount; feedLastSet(fld, extra.amount);
          }
          if (src.type === 'breast') {
            extra.mins = Number(src.mins) || 15;
            if (src.side === 'left' || src.side === 'right') extra.side = src.side;
            feedDraftState().breast = extra.mins; feedLastSet('breast', extra.mins);
          }
          addLog(src.type, extra);
          copyMsg = feedLastCopyDesc(src) + ' 그대로 다시 기록했어요';
        }
        renderPanel({ resetScroll: true });
        renderBoard(); updateStatus();
        toast(copyMsg);
        return;
      }
      if (act === 'photo-del') {
        const pid = el.dataset.photo;
        const raw = pid ? lsGet(ck(K.photoPrefix + pid)) : null;
        if (!raw) { renderPanel(); toast('이미 삭제된 사진이에요'); return; }
        try {
          const p = JSON.parse(raw);
          if (!p || !p.data) { renderPanel(); toast('이미 삭제된 사진이에요'); return; }
          photoDelete = {
            id: pid, src: p.data, time: fmtTime(p.at || Date.now()),
            caption: p.caption || '방금 올린 사진', tag: TAGS[p.tag] ? p.tag : 'smile'
          };
          openPhotoModal('delete', '[data-act="photo-del"][data-photo="' + pid + '"]');
        } catch (err) { /* ignore */ }
        return;
      }

      /* ---- 💉 예방접종 · 🩺 영유아·치아검진 폴더 ---- */
      if (act === 'checkup-tab') {
        const t = el.dataset.tab === 'oral' ? 'oral' : 'health';
        if (checkupTab !== t) {
          checkupTab = t;
          const prevMode = chkClinicState.mode, prevQ = chkClinicState.q;
          const kindChanged = chkClinicSetKind(t === 'oral' ? 'dental' : 'pediatric');
          renderPanel({ resetScroll: true });
          const a1 = $('#paneAction'); if (a1) a1.scrollTop = 0;
          const sc1 = coachScrollEl(); if (sc1) sc1.scrollTop = 0; else { const g1 = $('#paneGuideBody'); if (g1) g1.scrollTop = 0; }
          restoreFocus('[data-act="checkup-tab"][data-tab="' + checkupTab + '"]');
          if (kindChanged) chkClinicResume(prevMode, prevQ);
        }
        return;
      }
      if (act === 'vax-folder') {
        const f = el.dataset.folder === 'checkup' ? 'checkup' : 'vax';
        if (vaxFolder !== f) {
          vaxFolder = f;
          if (f === 'checkup') { checkupTab = 'health'; chkClinicSetKind('pediatric'); }
          renderPanel({ resetScroll: true });
          const a0 = $('#paneAction'); if (a0) a0.scrollTop = 0;
          const sc0 = coachScrollEl(); if (sc0) sc0.scrollTop = 0; else { const g0 = $('#paneGuideBody'); if (g0) g0.scrollTop = 0; }
          restoreFocus('[data-act="vax-folder"][data-folder="' + vaxFolder + '"]');
        }
        return;
      }
      if (act === 'vax-remind-toggle') {
        const off = Number(el.dataset.offset);
        const st = vaxRemindSettings();
        if (off === 7) st.d7 = !st.d7;
        else if (off === 3) st.d3 = !st.d3;
        else st.d0 = !st.d0;
        saveVaxRemindSettings(st);
        _lastVaxRemindCheck = 0;
        renderPanel();
        restoreFocus('[data-act="vax-remind-toggle"][data-offset="' + off + '"]');
        toast((off === 0 ? '당일' : 'D-' + off) + ' 접종 알림을 ' + ((off === 7 ? st.d7 : (off === 3 ? st.d3 : st.d0)) ? '켰어요' : '껐어요'));
        return;
      }
      if (act === 'vax-remind-perm') {
        if (typeof Notification === 'undefined') { toast('이 브라우저는 알림을 지원하지 않아요 · 캘린더 알림(.ics)을 이용해 주세요'); return; }
        Promise.resolve(Notification.requestPermission()).then(function (p) {
          _lastVaxRemindCheck = 0;
          renderPanel();
          restoreFocus('[data-act="vax-remind-toggle"]');
          toast(p === 'granted' ? '예방접종 알림을 허용했어요 · D-7 · D-3 · 당일 알림을 보내드려요' : '알림 권한이 허용되지 않았어요 · 기기 설정에서 허용하거나 캘린더 알림(.ics)을 추가해 주세요');
        });
        return;
      }
      if (act === 'vax-ics') {
        downloadVaxIcs(stage, now);
        return;
      }
      if (act === 'checkup-toggle') {
        const cid = el.dataset.check;
        const item = CHECKUP_ITEMS.find(function (x) { return x.id === cid; });
        if (!item) return;
        const key = ck(K.vaxPrefix + cid);
        const fselC = focusSelectorFor(el);
        if (lsGet(key) != null) {
          lsRemove(key);
          lsRemove(ck('bh_chkmeta_' + cid));
          toast(item.name + ' 검진 완료를 해제했어요');
        } else {
          lsSet(key, JSON.stringify({ date: ymd(now), at: now }));
          toast(item.name + ' 검진 완료! · ' + ymd(now).replace(/-/g, '.') + ' 기록');
        }
        renderPanel();
        renderBoard();
        updateStatus();
        restoreFocus(fselC);
        const ae2 = document.activeElement;
        if (!ae2 || !ae2.closest || !ae2.closest('#paneAction')) {
          const firstC = $('#paneAction .vax-check') || $('#panelSwitch .sw-pill.is-active');
          if (firstC) firstC.focus({ preventScroll: true });
        }
        return;
      }
      /* ---- 💉 예방접종: 필터 · 완료 체크 · 접종일 · 병원 위젯 연동 ---- */
      if (act === 'vax-filter') {
        const f = el.dataset.filter;
        vaxFilter = (f === 'all' || f === 'done') ? f : 'upcoming';
        renderPanel({ resetScroll: true });
        const a0 = $('#paneAction'); if (a0) a0.scrollTop = 0;
        restoreFocus('[data-act="vax-filter"][data-filter="' + vaxFilter + '"]');
        return;
      }
      if (act === 'vax-toggle') {
        const vid = el.dataset.vax;
        const dose = VAX_DOSES.find(function (x) { return x.id === vid; });
        if (!dose) return;
        const key = ck(K.vaxPrefix + vid);
        const fselV = focusSelectorFor(el);
        if (lsGet(key) != null) {
          lsRemove(key);
          toast(dose.name + ' ' + dose.dose + ' 접종 완료를 해제했어요');
        } else {
          lsSet(key, JSON.stringify({ date: ymd(now), at: now }));
          if (vaxFilter !== 'all') vaxFilter = 'done';
          toast(dose.name + ' ' + dose.dose + ' 접종 완료! · ' + ymd(now).replace(/-/g, '.') + ' 기록');
        }
        renderPanel();
        renderBoard();
        updateStatus();
        restoreFocus(fselV);
        const ae = document.activeElement;
        if (!ae || !ae.closest || !ae.closest('#paneAction')) {
          const first = $('#paneAction .vax-check') || $('#panelSwitch .sw-pill.is-active');
          if (first) first.focus({ preventScroll: true });
        }
        return;
      }
      if (act === 'vax-open-hospital') {
        switchWidget('hospital');
        return;
      }

      /* ---- SNS studio: async save / copy actions ---- */
      if (act === 'sns-save') {
        saveSnsCard(stage, now);
        return;
      }
      if (act === 'sns-copy-story' || act === 'sns-copy-caption') {
        const kind = act === 'sns-copy-story' ? 'story' : 'caption';
        const st = snsState();
        const day = computeDay(stage, now);
        const text = kind === 'story' ? snsStoryText(stage, day, now, st) : snsCaption(stage, day, now, st).full;
        const fsel0 = focusSelectorFor(el);
        copyText(text).then(function (ok) {
          snsFlash = {
            kind: kind,
            text: ok ? '복사됐어요 · 인스타에 붙여넣어 보세요'
              : (kind === 'story' ? '복사가 안 됐어요 · 아래 스토리용 문구를 길게 눌러 복사해 주세요' : '복사가 안 됐어요 · 추천 캡션을 길게 눌러 복사해 주세요'),
            at: Date.now()
          };
          if (openWidget === 'sns') renderPanel();
          restoreFocus(fsel0);
          toast(ok
            ? (kind === 'story' ? '스토리 문구를 복사했어요' : '캡션과 해시태그를 복사했어요')
            : '복사가 안 되면 화면의 문구를 길게 눌러 직접 복사해 주세요');
          window.clearTimeout(snsFlashTimer);
          snsFlashTimer = window.setTimeout(function () {
            snsFlash = null;
            if (openWidget === 'sns') renderPanel();
          }, 2880);
        });
        return;
      }

      /* ---- 🍼 수유·수면 버튼 맞춤 · 💮 발달 도장 ---- */
      if (act === 'feed-fit-toggle') {
        feedFitOpen = !feedFitOpen;
        renderPanel();
        restoreFocus('[data-act="feed-fit-toggle"]');
        return;
      }
      if (act === 'feed-fit-done') {
        feedFitOpen = false;
        renderPanel();
        restoreFocus('[data-act="feed-fit-toggle"]');
        return;
      }
      if (act === 'feed-fit-all') {
        saveFeedHidden([]);
        renderPanel();
        restoreFocus('[data-act="feed-fit-all"]');
        toast('기록 버튼 6개를 모두 보여요');
        return;
      }
      if (act === 'feed-fit-key') {
        const fkey = el.dataset.key;
        const curH = feedHidden();
        const wasHidden = curH.indexOf(fkey) >= 0;
        saveFeedHidden(wasHidden ? curH.filter(function (k) { return k !== fkey; }) : curH.concat([fkey]));
        renderPanel();
        restoreFocus('[data-act="feed-fit-key"][data-key="' + fkey + '"]');
        const fdef = FEED_BTN_DEFS.find(function (d) { return d.key === fkey; });
        toast((fdef ? fdef.label : fkey) + ' 버튼을 ' + (wasHidden ? '다시 보여요' : '숨겼어요'));
        return;
      }
      if (act === 'dev-stamp') {
        const dkey = el.dataset.dev;
        const dk = ck(K.devPrefix + dkey);
        if (lsGet(dk) === '1') { lsRemove(dk); toast('도장을 지웠어요'); }
        else { lsSet(dk, '1'); devStampFx = dkey; toast('발달 도장을 찍었어요 · 짱!'); }
        renderPanel();
        restoreFocus('[data-act="dev-stamp"][data-dev="' + dkey + '"]');
        return;
      }

      if (act === 'log-formula') {
        addLog('formula', { amount: 120 });
        msg = '분유 120ml를 기록했어요';
      } else if (act === 'log-breast') {
        addLog('breast', { mins: 15 });
        msg = '모유 수유를 기록했어요 · 15분';
      } else if (act === 'log-pump') {
        addLog('pump', { amount: 80 });
        msg = '유축 80ml를 기록했어요';
      } else if (act === 'log-formula-direct') {
        const mlv = parseFloat((document.getElementById('feedMlInput') || {}).value);
        if (!isFinite(mlv) || mlv < 10 || mlv > 400) { toast('분유 양은 10~400ml 사이로 입력해 주세요'); return; }
        const ml = Math.round(mlv);
        feedDraftState().ml = ml; feedLastSet('ml', ml);
        addLog('formula', { amount: ml });
        msg = '분유 ' + ml + 'ml를 기록했어요';
      } else if (act === 'log-breast-direct') {
        const bv = parseFloat((document.getElementById('feedBreastInput') || {}).value);
        if (!isFinite(bv) || bv < 1 || bv > 120) { toast('모유 수유 시간은 1~120분 사이로 입력해 주세요'); return; }
        const mins = Math.round(bv);
        feedDraftState().breast = mins; feedLastSet('breast', mins);
        addLog('breast', { mins: mins });
        msg = '모유 수유 ' + mins + '분을 기록했어요';
      } else if (act === 'log-pump-direct') {
        const pv = parseFloat((document.getElementById('feedPumpInput') || {}).value);
        if (!isFinite(pv) || pv < 10 || pv > 300) { toast('유축 양은 10~300ml 사이로 입력해 주세요'); return; }
        const pml = Math.round(pv);
        feedDraftState().pump = pml; feedLastSet('pump', pml);
        addLog('pump', { amount: pml });
        msg = '유축 ' + pml + 'ml를 기록했어요';
      } else if (act === 'log-sleep-direct') {
        const sv = parseFloat((document.getElementById('feedSleepMinInput') || {}).value);
        if (!isFinite(sv) || sv < 5 || sv > 720) { toast('수면 시간은 5~720분 사이로 입력해 주세요'); return; }
        const smins = Math.round(sv);
        const startRaw = String(((document.getElementById('feedSleepStart') || {}).value) || '').trim();
        let at = now - smins * 60000;
        if (/^\d{2}:\d{2}$/.test(startRaw)) {
          const hm = startRaw.split(':');
          at = todayAt(Number(hm[0]), Number(hm[1]), now);
          if (at >= now) { toast('잠든 시각은 지금보다 빨라야 해요'); return; }
          if (at < startOfToday(now)) { toast('오늘 잠든 시각으로 입력해 주세요'); return; }
        }
        const srec = { id: newId('l'), type: 'sleep', at: at, end: now };
        lsSet(K.logPrefix + srec.id + childSuffix(), JSON.stringify(srec));
        feedDraftState().sleepMin = smins; feedLastSet('sleepMin', smins);
        feedDraftState().sleepStart = startRaw; feedLastSet('sleepStart', startRaw);
        msg = '수면 ' + fmtDur(Math.max(1, (now - at) / 60000)) + '을 기록했어요';
      } else if (act === 'toggle-sleep') {
        toggleSleep();
        msg = null;
      } else if (act === 'log-pee') {
        addLog('diaper_pee', {});
        msg = '소변 기저귀를 기록했어요';
      } else if (act === 'log-poop') {
        const extra = pendingStoolNote ? { note: pendingStoolNote } : {};
        addLog('diaper_poop', extra);
        msg = '대변 기저귀를 기록했어요' + (pendingStoolNote ? ' · ' + pendingStoolNote : '');
        pendingStoolNote = '';
      } else if (act === 'del-log') {
        lsRemove(K.logPrefix + el.dataset.id + childSuffix());
        msg = '기록을 지웠어요';
      } else if (act === 'stool-note') {
        pendingStoolNote = pendingStoolNote === el.dataset.note ? '' : el.dataset.note;
        msg = null;
      /* ---- 🥣 이유식 v2: 수기 기록 · 히스토리 · 재료 보드 · 추천 메뉴 ---- */
      } else if (act === 'food-unit' || act === 'food-portion' || act === 'food-slot' || act === 'food-reaction' || act === 'food-ing' || act === 'food-ing-add' || act === 'food-edit-cancel' || act === 'food-hist-filter' || act === 'food-ing-filter-clear' || act === 'food-del') {
        const d = foodDraftState();
        if (act === 'food-unit') {
          d.unit = el.dataset.unit === 'ml' ? 'ml' : 'g';
        } else if (act === 'food-portion') {
          const p = el.dataset.portion;
          d.portion = d.portion === p ? '' : (p || '');
        } else if (act === 'food-slot') {
          d.slot = el.dataset.slot || d.slot;
        } else if (act === 'food-reaction') {
          const r = el.dataset.reaction;
          d.reaction = d.reaction === r ? '' : (r || '');
        } else if (act === 'food-ing') {
          const ing = String(el.dataset.ing || '').trim();
          if (ing) {
            const i = d.ingredients.indexOf(ing);
            if (i >= 0) d.ingredients.splice(i, 1);
            else if (d.ingredients.length < 16) d.ingredients.push(ing);
          }
        } else if (act === 'food-ing-add') {
          const inp = $('#foodIngCustom');
          const raw = String((inp && inp.value) || d.ingCustom || '').trim().replace(/\s+/g, ' ').slice(0, 12);
          if (!raw) { toast('추가할 재료를 적어 주세요 · 예: 병아리콩'); if (inp) inp.focus(); return; }
          if (d.ingredients.indexOf(raw) < 0 && d.ingredients.length < 16) d.ingredients.push(raw);
          d.ingCustom = '';
          msg = '재료 ‘' + raw + '’을(를) 담았어요';
        } else if (act === 'food-edit-cancel') {
          foodDraft = null;
          msg = '수정을 취소했어요';
          keepScroll = false;
        } else if (act === 'food-hist-filter') {
          const f2 = el.dataset.filter;
          foodHistFilter = (f2 === 'today' || f2 === '7d') ? f2 : 'all';
          msg = null;
        } else if (act === 'food-ing-filter-clear') {
          foodHistIng = '';
          msg = '재료 필터를 풀었어요';
        } else if (act === 'food-del') {
          const did = el.dataset.meal;
          const rec = foodMeals().find(function (m) { return m.id === did; });
          if (rec) {
            lsRemove(ck(K.mealPrefix + did));
            if (foodDraft && foodDraft.editId === did) foodDraft = null;
            msg = '‘' + rec.name + '’ 기록을 지웠어요';
          }
        }
      } else if (act === 'food-recopy') {
        const srcMeal = foodMeals().find(function (m) { return m.id === el.dataset.meal; });
        if (!srcMeal) { renderPanel(); toast('이미 삭제된 기록이에요'); return; }
        const nd2 = new Date(now);
        const amtN = Number(srcMeal.amount);
        const hasAmt = srcMeal.amount != null && srcMeal.amount !== '' && isFinite(amtN) && amtN > 0;
        const copyRec = {
          id: newId('m'), type: 'meal', at: now,
          slot: foodSlotForHour(nd2.getHours()),
          name: String(srcMeal.name || '').slice(0, 40), amount: hasAmt ? amtN : null,
          unit: srcMeal.unit === 'ml' ? 'ml' : 'g',
          portion: FOOD_PORTIONS.some(function (p) { return p.id === srcMeal.portion; }) ? srcMeal.portion : '',
          ingredients: (Array.isArray(srcMeal.ingredients) ? srcMeal.ingredients : []).map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 16),
          reaction: '', memo: ''
        };
        lsSet(ck(K.mealPrefix + copyRec.id), JSON.stringify(copyRec));
        msg = '‘' + copyRec.name + '’' + (hasAmt ? ' ' + amtN + copyRec.unit : '') + '을 지금 시각으로 다시 기록했어요';
      } else if (act === 'food-edit') {
        const rec = foodMeals().find(function (m) { return m.id === el.dataset.meal; });
        if (!rec) { renderPanel(); toast('이미 삭제된 기록이에요'); return; }
        foodDraft = {
          name: rec.name, amount: rec.amount != null ? String(rec.amount) : '', unit: rec.unit === 'ml' ? 'ml' : 'g',
          portion: rec.portion || '', slot: rec.slot || foodSlotForHour(new Date(rec.at).getHours()), time: fmtTime(rec.at),
          ingredients: Array.isArray(rec.ingredients) ? rec.ingredients.slice() : [], reaction: rec.reaction || '',
          memo: rec.memo || '', ingCustom: '', editId: rec.id
        };
        renderPanel({ resetScroll: true });
        renderBoard(); updateStatus();
        restoreFocus('#foodName');
        toast('기록을 불러왔어요 · 고친 뒤 수정 저장을 눌러 주세요');
        return;
      } else if (act === 'food-use') {
        const st2 = FOOD_STAGES.find(function (s) { return s.id === el.dataset.step; });
        const rec = st2 && st2.items[Number(el.dataset.idx)];
        if (!rec) return;
        const nd = new Date(now);
        foodDraft = {
          name: rec.name, amount: '', unit: 'g', portion: '', slot: foodSlotForHour(nd.getHours()),
          time: pad2(nd.getHours()) + ':' + pad2(nd.getMinutes()), ingredients: rec.ing.slice(),
          reaction: '', memo: '', ingCustom: '', editId: ''
        };
        renderPanel({ resetScroll: true });
        const a3 = $('#paneAction'); if (a3) a3.scrollTop = 0;
        restoreFocus('#foodName');
        toast(rec.name + ' · 재료 ' + rec.ing.length + '가지를 폼에 채웠어요 · 양만 넣고 저장!');
        return;
      } else if (act === 'food-save') {
        const d = foodDraftState();
        const name = String(d.name || '').trim();
        if (!name) { toast('메뉴명을 적어 주세요 · 예: 소고기 애호박죽'); const ni = $('#foodName'); if (ni) ni.focus(); return; }
        const amtRaw = String(d.amount == null ? '' : d.amount).trim();
        let amt = null;
        if (amtRaw !== '') {
          const n = Number(amtRaw.replace(',', '.'));
          if (!isFinite(n) || n < 0 || n > 500) { toast('섭취량은 0~500 사이 숫자로 적어 주세요'); const ai = $('#foodAmount'); if (ai) ai.focus(); return; }
          amt = Math.round(n * 10) / 10;
        }
        const existing = d.editId ? foodMeals().find(function (m) { return m.id === d.editId; }) : null;
        const nd = new Date(now);
        const timeStr = /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : (pad2(nd.getHours()) + ':' + pad2(nd.getMinutes()));
        const baseDate = existing ? new Date(existing.at) : nd;
        const hm = timeStr.split(':');
        const at = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), Number(hm[0]), Number(hm[1]), 0, 0).getTime();
        const slotOk = FOOD_SLOTS.some(function (s) { return s.id === d.slot; });
        const rec = {
          id: existing ? existing.id : newId('m'), type: 'meal', at: at,
          slot: slotOk ? d.slot : foodSlotForHour(new Date(at).getHours()),
          name: name.slice(0, 40), amount: amt, unit: d.unit === 'ml' ? 'ml' : 'g',
          portion: FOOD_PORTIONS.some(function (p) { return p.id === d.portion; }) ? d.portion : '',
          ingredients: (Array.isArray(d.ingredients) ? d.ingredients : []).map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 16),
          reaction: FOOD_REACTIONS.some(function (r) { return r.id === d.reaction; }) ? d.reaction : '',
          memo: String(d.memo || '').trim().slice(0, 80)
        };
        if (existing) rec.createdAt = existing.createdAt || existing.at;
        lsSet(ck(K.mealPrefix + rec.id), JSON.stringify(rec));
        foodDraft = null;
        foodHistIng = '';
        keepScroll = false;
        msg = (existing ? '수정했어요 · ' : '저장했어요 · ') + rec.name + (amt != null ? ' ' + amt + rec.unit : '') + (rec.portion ? ' (' + foodPortionLabel(rec.portion) + ')' : '');
      } else if (act === 'food-ing-filter') {
        const ing = String(el.dataset.ing || '');
        foodHistIng = foodHistIng === ing ? '' : ing;
        renderPanel(); renderBoard(); updateStatus();
        if (foodHistIng) {
          const h = $('#foodHistory'), a4 = $('#paneAction');
          if (h && a4) {
            const top = h.getBoundingClientRect().top - a4.getBoundingClientRect().top + a4.scrollTop - 8;
            a4.scrollTop = Math.max(0, top);
          }
        }
        restoreFocus(focusSelectorFor(el));
        toast(foodHistIng ? '‘' + foodHistIng + '’이(가) 든 메뉴만 모아 봤어요' : '재료 필터를 풀었어요');
        return;
      } else if (act === 'toggle-food') {
        const id = el.dataset.food;
        if (isFoodDone(id)) { lsRemove(ck(K.foodPrefix + id)); msg = '체크를 풀었어요'; }
        else {
          lsSet(ck(K.foodPrefix + id), now);
          const f = FOODS.find(function (x) { return x.id === id; });
          msg = (f ? f.name + ' ' : '') + '완료!';
        }
      } else if (act === 'allergy-ok') {
        const id = el.dataset.food;
        const cur = getAllergy(id);
        if (cur.status === 'testing') {
          const days = Math.min(3, (cur.days || 0) + 1);
          const f = FOODS.find(function (x) { return x.id === id; });
          const nm = f ? f.short : id;
          if (days >= 3) {
            lsSet(ck(K.allergyPrefix + id), JSON.stringify({ status: 'pass', days: 3 }));
            msg = nm + ' 3일 테스트 통과! 다음 재료로 넘어가도 좋아요';
          } else {
            lsSet(ck(K.allergyPrefix + id), JSON.stringify({ status: 'testing', days: days }));
            msg = nm + ' ' + days + '일차 이상 없음 — 내일 ' + (days + 1) + '일차도 이어서 확인해요';
          }
        }
      } else if (act === 'allergy-react') {
        const id = el.dataset.food;
        lsSet(ck(K.allergyPrefix + id), JSON.stringify({ status: 'react', days: getAllergy(id).days || 0 }));
        msg = '발진·설사를 기록했어요 · 잠시 멈추고 소아과에 상담하세요';
      } else if (act === 'allergy-start') {
        const id = el.dataset.food;
        lsSet(ck(K.allergyPrefix + id), JSON.stringify({ status: 'testing', days: 1 }));
        const f = FOODS.find(function (x) { return x.id === id; });
        msg = (f ? f.short : '새 재료') + ' 테스트를 오늘부터 시작해요 · 1일차';
      } else if (act === 'allergy-reset') {
        lsRemove(ck(K.allergyPrefix + el.dataset.food));
        msg = '기록을 지웠어요';
      } else if (act === 'ready-toggle') {
        const id = el.dataset.ready;
        if (lsGet(ck(K.readyPrefix + id)) === '1') lsRemove(ck(K.readyPrefix + id));
        else lsSet(ck(K.readyPrefix + id), '1');
      } else if (act === 'switch-solids') {
        keepScroll = false;
        setStage('solids');
        renderBoard();
      } else if (act === 'open-med-timer') {
        switchWidget('hospital');
        window.setTimeout(function () {
          const card = $('#medCard');
          const pane = $('#paneAction');
          if (card && pane) pane.scrollTop = Math.max(0, card.offsetTop - 10);
        }, 40);
        return;
      } else if (act === 'med-quick-add') {
        const cid = el.dataset.class === 'ibuprofen' ? 'ibuprofen' : 'acetaminophen';
        const cls = medClassById(cid);
        lsSet(ck(K.medClass), cid);
        recordMedDose(cid, now);
        resetMedDraft();
        msg = cls.short + ' 투약을 기록했어요 · 1시간·2시간 뒤 알려드릴게요';
      } else if (act === 'med-class') {
        const cid = el.dataset.class === 'ibuprofen' ? 'ibuprofen' : 'acetaminophen';
        lsSet(ck(K.medClass), cid);
        msg = medClassById(cid).short + ' 계열 선택 · 다음 가능 시점을 계산했어요';
      } else if (act === 'med-when') {
        medOffsetMin = Number(el.dataset.min) || 0;
        medCustomAt = null;
        msg = null;
      } else if (act === 'med-notify-on') {
        requestMedNotify();
        return;
      } else if (act === 'temp-preset') {
        const v = Number(el.dataset.temp);
        sliderTemp = v;
        lsSet(ck(K.tempLast), JSON.stringify({ value: v, at: now }));
        msg = v.toFixed(1) + '°C를 기록했어요';
      } else if (act === 'record-temp') {
        const slider = $('#tempSlider');
        const v = sliderTemp != null ? sliderTemp : (slider ? Number(slider.value) : 36.8);
        sliderTemp = v;
        lsSet(ck(K.tempLast), JSON.stringify({ value: v, at: now }));
        msg = v.toFixed(1) + '°C를 기록했어요';
      } else if (act === 'med-start') {
        const cid = getMedSelectedClass();
        const cls = medClassById(cid);
        const at = medWhenAt(now);
        recordMedDose(cid, at);
        resetMedDraft();
        msg = at < now - 60000
          ? fmtTime(at) + ' ' + cls.short + ' 투약을 기록했어요 · 지금 ' + fmtElapsed(now - at) + ' 경과'
          : cls.short + ' 투약을 기록했어요 · 1시간·2시간 뒤 알려드릴게요';
      } else if (act === 'med-clear') {
        clearMedDoses();
        resetMedDraft();
        msg = '투약 기록을 지웠어요';
      } else if (act === 'shop-cat') {
        shopCat = el.dataset.cat;
        msg = null;
      } else if (act === 'cart') {
        const sku = el.dataset.sku;
        if (lsGet(ck(K.cartPrefix + sku)) === '1') { lsRemove(ck(K.cartPrefix + sku)); msg = '담은 것을 뺐어요'; }
        else { lsSet(ck(K.cartPrefix + sku), '1'); msg = '아이템을 담았어요'; }
      } else if (act === 'food-recipe') {
        foodRecipeStage = el.dataset.step || '';
        msg = null;
      } else if (act === 'filter') {
        photoFilter = el.dataset.filter;
        msg = null;
      } else if (act === 'photo-age-filter') {
        photoAgeFilter = el.dataset.age || 'all';
        msg = null;
      } else if (act === 'photo-badge') {
        const pid = el.dataset.photo;
        const raw = lsGet(ck(K.photoPrefix + pid));
        if (raw) {
          try {
            const o = JSON.parse(raw);
            const d = photoDecoOf(o); d.badge = !d.badge; o.deco = d;
            lsSet(ck(K.photoPrefix + pid), JSON.stringify(o));
            msg = d.badge ? 'D+일수 · 개월수 배지를 켰어요' : 'D+일수 · 개월수 배지를 껐어요';
          } catch (err) { /* ignore */ }
        }
      } else if (act === 'photo-sticker') {
        const pid = el.dataset.photo;
        const raw = lsGet(ck(K.photoPrefix + pid));
        const stId = el.dataset.sticker;
        if (raw) {
          try {
            const o = JSON.parse(raw);
            const d = photoDecoOf(o); d.sticker = stId; o.deco = d;
            lsSet(ck(K.photoPrefix + pid), JSON.stringify(o));
            msg = stId === 'none' ? '스티커를 지웠어요' : '스티커 · ' + photoStickerLabel(stId);
          } catch (err) { /* ignore */ }
        }
      } else if (act === 'photo-frame') {
        const pid = el.dataset.photo;
        const raw = lsGet(ck(K.photoPrefix + pid));
        const frId = el.dataset.frame;
        if (raw) {
          try {
            const o = JSON.parse(raw);
            const d = photoDecoOf(o); d.frame = frId; o.deco = d;
            lsSet(ck(K.photoPrefix + pid), JSON.stringify(o));
            msg = '프레임 색을 ' + photoFrame(frId).label + '(으)로 바꿨어요';
          } catch (err) { /* ignore */ }
        }
      } else if (act === 'photo-decorate-save') {
        saveDecoratedPhoto(el.dataset.photo);
        return;
      } else if (act === 'photo-tag') {
        const id = el.dataset.photo;
        const raw = lsGet(ck(K.photoPrefix + id));
        if (raw) {
          try {
            const o = JSON.parse(raw);
            const cur = TAG_ORDER.indexOf(o.tag);
            o.tag = TAG_ORDER[(cur + 1) % TAG_ORDER.length];
            lsSet(ck(K.photoPrefix + id), JSON.stringify(o));
            msg = '태그를 ' + TAGS[o.tag] + '(으)로 바꿨어요';
          } catch (err) { /* ignore */ }
        }
      } else if (act === 'share-family') {
        lsSet(ck(K.lastShare), now);
        msg = '가족 3명에게 오늘의 무드 카드를 공유했어요';
      } else if (act === 'toggle-teaser') {
        teaserOpen = !teaserOpen;
        msg = null;
      } else if (act === 'coach-tab') {
        const tab = el.dataset.tab === 'kb' ? 'kb' : 'chat';
        coachTab = tab;
        ssSet('bh_coach_tab', tab);
        coachDraft = '';
        coachOpenKb = null;
        coachClearArmedAt = 0;
        renderPanel();
        const sc0 = coachScrollEl(); if (sc0) sc0.scrollTop = 0;
        const tabBtn = $('#panel [data-act="coach-tab"][data-tab="' + tab + '"]');
        if (tabBtn) tabBtn.focus({ preventScroll: true });
        return;
      } else if (act === 'coach-quick') {
        coachAsk(el.dataset.q || '');
        return;
      } else if (act === 'coach-kb-ask') {
        const kb = coachKbById(el.dataset.kb);
        if (kb) coachAsk(kb.ask || kb.title);
        return;
      } else if (act === 'coach-kb-cat') {
        coachCat = el.dataset.cat || 'all';
        const fselC = focusSelectorFor(el);
        renderPanel();
        const scC = coachScrollEl();
        const rowC = scC ? scC.querySelector('.kb-cat-row') : null;
        if (scC && rowC) {
          const sr = scC.getBoundingClientRect(), rr = rowC.getBoundingClientRect();
          scC.scrollTop = Math.max(0, scC.scrollTop + (rr.top - sr.top) - 4);
        }
        restoreFocus(fselC);
        return;
      } else if (act === 'coach-kb-toggle') {
        const kbId = el.dataset.kb;
        coachOpenKb = coachOpenKb === kbId ? null : kbId;
        const fselK = focusSelectorFor(el);
        renderPanel();
        restoreFocus(fselK);
        return;
      } else if (act === 'coach-quote-next') {
        coachQuoteNext(now);
        const fselQ = focusSelectorFor(el);
        renderPanel();
        restoreFocus(fselQ);
        return;
      } else if (act === 'coach-clear') {
        if (coachClearArmedAt && now - coachClearArmedAt < 4000) {
          lsRemove(coachChatKey());
          coachClearArmedAt = 0;
          renderPanel();
          toast('이 아이의 AI 코치 대화를 지웠어요');
        } else {
          coachClearArmedAt = now;
          toast('한 번 더 누르면 ' + getName() + '의 대화가 지워져요');
        }
        return;
      } else if (act === 'qa') {
        const idx = Number(el.dataset.q);
        if (activeQ && activeQ.widget === openWidget && activeQ.idx === idx) activeQ = null;
        else activeQ = { widget: openWidget, idx: idx };
        msg = null;
      } else if (act === 'sns-tpl') {
        const tpl = el.dataset.tpl;
        if (tpl === 'growth' || tpl === 'ootd' || tpl === 'item') lsSet(K.snsTpl, tpl);
        msg = null;
      } else if (act === 'sns-ratio') {
        const ratio = el.dataset.ratio === 'feed' ? 'feed' : 'story';
        lsSet(K.snsRatio, ratio);
        msg = ratio === 'feed' ? '피드 4:5 비율로 바꿨어요' : '스토리 9:16 비율로 바꿨어요';
      } else if (act === 'sns-toggle') {
        const key = el.dataset.key;
        if (key === 'grain') {
          const on = lsGet(K.snsGrain) !== '0';
          lsSet(K.snsGrain, on ? '0' : '1');
          msg = on ? '필름 그레인을 껐어요' : '필름 그레인을 켰어요';
        } else if (key === 'dday') {
          const on = lsGet(K.snsDday) !== '0';
          lsSet(K.snsDday, on ? '0' : '1');
          msg = on ? 'D-day 배지를 숨겼어요' : 'D-day 배지를 켰어요';
        } else if (key === 'mark') {
          const on = lsGet(K.snsMark) !== '0';
          lsSet(K.snsMark, on ? '0' : '1');
          msg = on ? '워터마크를 껐어요' : '워터마크를 켰어요 · 바이럴 준비 완료';
        }
      } else if (act === 'sns-tone') {
        const tone = el.dataset.tone;
        if (tone === 'diary' || tone === 'mz' || tone === 'info') lsSet(K.snsTone, tone);
        msg = null;
      } else if (act === 'sfx-tab') {
        const tab = el.dataset.tab;
        if (SFX_TABS.some(function (t) { return t.id === tab; })) {
          sfx.tab = tab;
          sfx.filter = null;
          ssSet('bh_sfx_tab', tab);
          // while something is playing, browsing another tab keeps the music running
          if (!sfx.playing) {
            const first = sfxTracksIn(tab)[0];
            if (first) { sfx.trackId = first.id; ssSet('bh_sfx_track', first.id); }
          }
          window.setTimeout(scrollSoundListIntoView, 40);
        }
        msg = null;
      } else if (act === 'sfx-moment') {
        const mid = el.dataset.moment;
        if (!sfxMoment(mid)) return;
        const same = sfx.filter && sfx.filter.type === 'moment' && sfx.filter.id === mid;
        sfx.filter = same ? null : { type: 'moment', id: mid };
        if (!same) toast(sfxMoment(mid).emoji + ' ' + sfxMoment(mid).label + ' 추천을 모아서 보여드려요');
        refreshSoundUI('[data-act="sfx-moment"][data-moment="' + mid + '"]');
        window.setTimeout(scrollSoundListIntoView, 40);
        return;
      } else if (act === 'sfx-favs-filter') {
        const same = sfx.filter && sfx.filter.type === 'favs';
        sfx.filter = same ? null : { type: 'favs' };
        refreshSoundUI('[data-act="sfx-favs-filter"]');
        window.setTimeout(scrollSoundListIntoView, 40);
        return;
      } else if (act === 'sfx-filter-clear') {
        sfx.filter = null;
        refreshSoundUI();
        window.setTimeout(scrollSoundListIntoView, 40);
        return;
      } else if (act === 'sfx-fav') {
        sfxToggleFav(el.dataset.track);
        refreshSoundUI('[data-act="sfx-fav"][data-track="' + el.dataset.track + '"]');
        return;
      } else if (act === 'sfx-mode') {
        const mode = el.dataset.mode === 'repeat' ? 'repeat' : 'continue';
        lsSet(K.soundMode, mode);
        if (sfxAudio) sfxAudio.loop = mode === 'repeat';
        toast(mode === 'repeat' ? '한 곡 반복 · 이 소리를 계속 반복해요' : '연속 재생 · 다음 소리로 이어서 들려드려요');
        refreshSoundUI('[data-act="sfx-mode"][data-mode="' + mode + '"]');
        return;
      } else if (act === 'sfx-pick') {
        sfxPick(el.dataset.track);
        return;
      } else if (act === 'sfx-toggle') {
        sfxToggle();
        return;
      } else if (act === 'sfx-prev') {
        sfxStep(-1);
        return;
      } else if (act === 'sfx-next') {
        sfxStep(1);
        return;
      } else if (act === 'sfx-timer') {
        sfx.timerMin = Number(el.dataset.min) || 0;
        sfxSetTimer(sfx.timerMin);
        return;
      } else if (act === 'cm-cat') {
        commCat = el.dataset.cat || 'all';
        commOpenPost = null;
        msg = null;
      } else if (act === 'cm-write') {
        commComposer = !commComposer;
        if (commComposer) { commDraft = ''; commDraftCat = commCat !== 'all' ? commCat : 'talk'; }
        msg = null;
      } else if (act === 'cm-cancel') {
        commComposer = false;
        commDraft = '';
        msg = null;
      } else if (act === 'cm-postcat') {
        commDraftCat = el.dataset.cat || 'talk';
        msg = null;
      } else if (act === 'cm-submit') {
        const txt = (commDraft || '').trim();
        if (!txt) { toast('내용을 한 줄 적어 주세요'); return; }
        commAddPost(commDraftCat, txt);
        commComposer = false;
        commDraft = '';
        if (commCat !== 'all' && commCat !== commDraftCat) commCat = 'all';
        msg = '커뮤니티에 글을 올렸어요';
      } else if (act === 'cm-like') {
        const pid = el.dataset.post;
        const key = K.commLikePrefix + pid;
        if (lsGet(key) === '1') { lsRemove(key); msg = null; }
        else { lsSet(key, '1'); msg = '공감했어요 ♡'; }
      } else if (act === 'cm-open') {
        const pid = el.dataset.post;
        commOpenPost = commOpenPost === pid ? null : pid;
        commCmtDraft = '';
        msg = null;
      } else if (act === 'cm-cmt-submit') {
        const pid = el.dataset.post;
        const txt = (commCmtDraft || '').trim();
        if (!txt) { toast('댓글을 한 줄 적어 주세요'); return; }
        commAddComment(pid, txt);
        commCmtDraft = '';
        msg = '댓글을 달았어요';
      }

      if (!act) return;

      const fsel = focusSelectorFor(el);
      if (act === 'shop-cat' || act === 'cm-cat' || act === 'cm-submit' || act === 'cm-write' || act === 'cm-cancel') {
        renderPanel(true);
        const g = $('#paneGuideBody'); if (g) g.scrollTop = 0;
      } else if (act === 'toggle-teaser' || act === 'qa' || act === 'filter' || act === 'photo-tag' || act === 'photo-age-filter' || act === 'photo-badge' || act === 'photo-sticker' || act === 'photo-frame' || act === 'cm-postcat' || act === 'cm-like' || act === 'cm-open' || act === 'cm-cmt-submit') {
        renderPanel(true);
      } else if (act.indexOf('sns-') === 0) {
        renderPanel();
      } else {
        renderPanel({ resetScroll: !keepScroll });
        renderBoard();
      }
      updateStatus();
      restoreFocus(fsel);
      if (msg) toast(msg);
    });

    /* ---- Keyboard ---- */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (reorderMode) { exitReorderMode(); return; }
        const thm = $('#themeModal');
        if (thm && !thm.hidden) { closeThemeModal(); return; }
        const pm = $('#photoModal');
        if (pm && !pm.hidden) { closePhotoModal(); return; }
        const vm = $('#voiceModal');
        if (vm && !vm.hidden) { closeVoiceModal(); return; }
        const cm = $('#coparentModal');
        if (cm && !cm.hidden) { closeCoparentModal(); return; }
        const modal = $('#childModal');
        if (modal && !modal.hidden) { closeChildModal(); return; }
        if (openWidget) closePanel();
      }
    });

    /* ---- Focus trap inside the panel ---- */
    $('#panel').addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const focusables = $$('button, [href], input, select, textarea', $('#panel')).filter(function (el) {
        return !el.disabled && el.offsetParent !== null;
      });
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    /* ---- Live clock ticker ---- */
    let _lastNightHour = new Date().getHours();
    window.setInterval(function () {
      updateStatus();
      const now = Date.now();
      const curHour = new Date(now).getHours();
      if (curHour !== _lastNightHour) { _lastNightHour = curHour; applyNight(); }
      if (sfx.playing || sfx.timerEnd) updateSfxTick(now);
      const panelOpen = !$('#panel').hidden;
      if (!panelOpen) {
        const stage = getStage();
        const day = computeDay(stage, now);
        const wFeed = $('#board .widget[data-widget="feed"]');
        if (wFeed && day.lastMilk != null) {
          const ms = now - day.lastMilk;
          const big = wFeed.querySelector('.w-big');
          const txt = fmtFeedShort(ms);
          if (big && big.textContent !== txt) big.textContent = txt;
        }
      }
    }, 1000);
  }

  window.__sssRefresh = function () {
    _childrenCache = null;
    renderHeader();
    renderBoard();
    if (openWidget) renderPanel();
    updateStatus();
  };
  window.__sssRefreshCoparentModal = function () {
    const m = $('#coparentModal');
    if (m && !m.hidden) renderCoparentModal();
  };
  window.__sssToast = function (msg) { toast(msg); };
  window.__sssOpenWidget = function (key) {
    if (!WIDGETS[key]) return;
    const target = key === 'checkup' ? 'vaccine' : key;
    if (openWidget === target && (key !== 'checkup' || vaxFolder === 'checkup')) return;
    if (openWidget) switchWidget(key);
    else openPanel(key);
  };
  window.__sssRerenderHeader = renderHeader;
  window.__sssBoardReady = true;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  if (window.__sssRefreshCoparentModal) {
    const cm = $('#coparentModal');
    if (cm && !cm.hidden) renderCoparentModal();
  }
  window.dispatchEvent(new Event('sss-board-ready'));
})();
