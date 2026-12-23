import { COACH_DISCLAIMER, COACH_KB, COACH_QUOTES, QA, type CoachKbEntry } from "./coach-data";

export interface CoachDayContext {
  totalMl?: number;
  breastCount?: number;
  sleepMin?: number;
  sleeping?: boolean;
  pee?: number;
  poop?: number;
  diaperTotal?: number;
  lastMilkAgoMin?: number | null;
  foodDone?: number;
  foodTotal?: number;
  medAgoMin?: number | null;
}

export interface CoachRequestContext {
  question: string;
  child?: {
    name?: string;
    stage?: string;
    ageLine?: string;
    ageDays?: number;
  };
  day?: CoachDayContext;
  temp?: { value?: number; at?: number };
  vaccinations?: {
    doneExpected?: number;
    expected?: number;
    due?: string[];
    next?: { title?: string; diff?: number } | null;
  };
  recentLogs?: Array<{ type?: string; at?: number; amount?: number; mins?: number; note?: string }>;
  history?: Array<{ role?: string; text?: string }>;
  now?: number;
}

export interface CoachAnswer {
  text: string;
  red: string;
  kb: string;
  provider: "smart" | "openai" | "gemini";
  model?: string;
  quote: string;
}

const CAT_LABELS: Record<string, string> = {
  feed: "수유",
  sleep: "수면",
  diaper: "배변",
  health: "건강",
  food: "이유식",
  growth: "발달",
  siblings: "연년생",
  mom: "엄마",
};

const STAGES: Record<string, { ageLine: string; days: number; ageTag: string }> = {
  newborn: { ageLine: "생후 42일", days: 42, ageTag: "생후 42일 맞춤" },
  solids: { ageLine: "생후 6개월", days: 180, ageTag: "생후 6개월 맞춤" },
  toddler: { ageLine: "생후 13개월", days: 407, ageTag: "생후 13개월 맞춤" },
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function fmtElapsed(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 1) return "1분 미만";
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h < 24) return mm ? `${h}시간 ${mm}분` : `${h}시간`;
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh ? `${d}일 ${hh}시간` : `${d}일`;
}

function fmtDur(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm ? `${h}시간 ${mm}분` : `${h}시간`;
}

function coachNorm(s: unknown): string {
  return String(s == null ? "" : s)
    .toLowerCase()
    .replace(/[\s,·.?!~'"“”‘’()\-]/g, "");
}

function kbScore(e: CoachKbEntry, q: string, nq: string): number {
  let s = 0;
  const titleN = coachNorm(e.title);
  if (titleN === nq) s += 20;
  else if (nq.length >= 2 && titleN.indexOf(nq) !== -1) s += 9;
  (e.keys || []).forEach((k) => {
    const kn = coachNorm(k);
    if (!kn) return;
    if (nq === kn) s += 14;
    else if (nq.indexOf(kn) !== -1) s += 8 + Math.min(4, kn.length * 0.5);
    else if (kn.indexOf(nq) !== -1 && nq.length >= 2) s += 5;
  });
  const hayN = coachNorm(
    `${e.title} ${CAT_LABELS[e.cat] || ""} ${e.short} ${(e.tips || []).join(" ")} ${e.red || ""}`
  );
  const toks = String(q || "")
    .toLowerCase()
    .split(/[\s,.?!~·]+/)
    .filter((t) => t.length >= 2);
  let hit = 0;
  toks.forEach((t) => {
    if (hayN.indexOf(coachNorm(t)) !== -1) hit += 1;
  });
  s += hit * 2;
  if (hayN.indexOf(nq) !== -1 && nq.length >= 3) s += 3;
  return s;
}

function kbSearch(q: string, limit = 3): Array<{ e: CoachKbEntry; score: number }> {
  const nq = coachNorm(q);
  if (!nq) return [];
  const scored: Array<{ e: CoachKbEntry; score: number }> = [];
  COACH_KB.forEach((e) => {
    const sc = kbScore(e, q, nq);
    if (sc > 0) scored.push({ e, score: sc });
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

function coachQuote(now: number): string {
  const day = Math.floor(now / 86400000);
  const idx = ((day % COACH_QUOTES.length) + COACH_QUOTES.length) % COACH_QUOTES.length;
  return COACH_QUOTES[idx];
}

function detectCareCat(q: string): string {
  const s = String(q || "");
  if (/연년생|첫째|둘째|형제|자매/.test(s)) return "siblings";
  if (/엄마|산후|우울|번아웃|지쳐|지침|젖몸살|수유통/.test(s)) return "mom";
  if (/열|체온|기침|콧물|감기|해열|구토|호흡|경련|발진|태열|아토피|접종/.test(s)) return "health";
  if (/변비|대변|변|기저귀|소변|쉬|오줌|응가|설사/.test(s)) return "diaper";
  if (/수유|분유|모유|젖|트림|게워|토해|토함|배앓이/.test(s)) return "feed";
  if (/잠|수면|낮잠|밤중|밤에|원더윅스|퇴행/.test(s)) return "sleep";
  if (/이유식|음식|밥|재료|알레르기|편식/.test(s)) return "food";
  if (/뒤집|배밀|기어|걷|발달|옹알|말|눈맞춤/.test(s)) return "growth";
  return "";
}

function coachQaMatch(q: string): { q: string; a: string } | null {
  const nq = coachNorm(q);
  if (!nq) return null;
  let found: { q: string; a: string } | null = null;
  Object.keys(QA).forEach((w) => {
    if (found) return;
    const set = QA[w];
    Object.keys(set).forEach((k) => {
      if (found) return;
      (set[k] || []).forEach((item) => {
        if (found || !item || !item.q) return;
        const n = coachNorm(item.q);
        if (!n) return;
        if (
          n === nq ||
          (nq.length >= 4 && nq.indexOf(n) !== -1) ||
          (n.length >= 4 && n.indexOf(nq) !== -1)
        ) {
          found = item;
        }
      });
    });
  });
  return found;
}

function logContext(cat: string, day: CoachDayContext, now: number, temp?: { value?: number }): string {
  if (cat === "feed") {
    let s = `오늘 분유 ${day.totalMl ?? 0}ml · 모유 ${day.breastCount ?? 0}회를 기록했어요.`;
    if (day.lastMilkAgoMin != null) s += ` 마지막 수유 후 ${fmtElapsed(day.lastMilkAgoMin * 60000)} 지났어요.`;
    return s;
  }
  if (cat === "sleep") {
    return `오늘 ${fmtDur(day.sleepMin ?? 0)} 잤어요.${day.sleeping ? " 지금 수면 중이에요." : ""}`;
  }
  if (cat === "diaper") {
    return `오늘 소변 ${day.pee ?? 0}회 · 대변 ${day.poop ?? 0}회를 기록했어요.`;
  }
  if (cat === "health") {
    const value = typeof temp?.value === "number" ? temp.value : 36.8;
    let s = `오늘 마지막 체온은 ${value.toFixed(1)}°C예요.`;
    if (day.medAgoMin != null) s += ` 해열제를 먹인 지 ${fmtElapsed(day.medAgoMin * 60000)} 지났어요.`;
    return s;
  }
  if (cat === "food") {
    const total = day.foodTotal ?? 3;
    return `오늘 이유식 ${total}끼 중 ${day.foodDone ?? 0}끼를 완료했어요.`;
  }
  return "";
}

function vaccinationLine(vax?: CoachRequestContext["vaccinations"]): string {
  if (!vax) return "";
  const parts: string[] = [];
  if (typeof vax.expected === "number") {
    parts.push(`차례 온 접종 ${vax.doneExpected ?? 0}/${vax.expected} 완료`);
  }
  if (vax.due && vax.due.length) parts.push(`지금 챙길 접종 ${vax.due.slice(0, 6).join(", ")}`);
  if (vax.next?.title) {
    parts.push(`다음 접종 ${vax.next.title}${typeof vax.next.diff === "number" ? ` (D-${vax.next.diff})` : ""}`);
  }
  return parts.join(" · ");
}

export function smartCoachAnswer(ctx: CoachRequestContext): CoachAnswer {
  const q = String(ctx.question || "").trim().slice(0, 140);
  const stageKey = ctx.child?.stage && STAGES[ctx.child.stage] ? ctx.child.stage : "newborn";
  const stage = STAGES[stageKey];
  const name = (ctx.child?.name || "아이").trim().slice(0, 10);
  const ageLine = ctx.child?.ageLine || stage.ageLine;
  const now = ctx.now || Date.now();
  const day = ctx.day || {};
  const quote = coachQuote(now);

  const hits = kbSearch(q, 3);
  if (hits.length && hits[0].score >= 6) {
    const entry = hits[0].e;
    const parts: string[] = [];
    parts.push(`${name} 엄마, "${q}"에 대해 알려드릴게요.`);
    parts.push("");
    parts.push(`한 줄 정리 — ${entry.short}`);
    if (entry.tips && entry.tips.length) {
      parts.push("");
      parts.push("함께 챙기면 좋아요");
      entry.tips.forEach((t) => parts.push(`· ${t}`));
    }
    const sn = entry.stageNote && entry.stageNote[stageKey];
    if (sn) {
      parts.push("");
      parts.push(`지금 ${name} · ${ageLine} — ${sn}`);
    }
    const c = logContext(entry.cat, day, now, ctx.temp);
    if (c) {
      parts.push("");
      parts.push(`오늘 ${name} 기록 — ${c}`);
    }
    const vline = entry.cat === "health" ? vaccinationLine(ctx.vaccinations) : "";
    if (vline) {
      parts.push(`예방접종 — ${vline}`);
    }
    return {
      text: parts.join("\n"),
      red: entry.red || "",
      kb: entry.id,
      provider: "smart",
      quote,
    };
  }

  const qa = coachQaMatch(q);
  if (qa) {
    return {
      text: `${name} 엄마, 궁금하셨겠어요.\n\n${qa.a}`,
      red: "",
      kb: "",
      provider: "smart",
      quote,
    };
  }

  const cat = detectCareCat(q);
  const careMap: Record<string, string> = {
    feed: "수유 간격과 오늘 먹은 양을 적어 두고, 배고파 보이면 시계보다 아이 반응을 먼저 봐 주세요. 수유 뒤 트림을 시키고 15분 정도 세워 안아 주세요.",
    sleep: "낮에는 밝게, 밤에는 어둡고 조용하게 환경을 나누고, 잠들기 전 목욕 → 수유 → 조용한 노래 순으로 15~20분 루틴을 이어 주세요.",
    diaper: "기저귀는 자주 갈고 물기만 살짝 닦아 잘 말려 주세요. 변의 색·묽기·횟수와 소변 횟수를 기록으로 남겨 두면 진료에 도움이 돼요.",
    health: "체온을 30~60분 간격으로 다시 재고, 옷은 얇게 입혀 실내를 22~24°C·습도 50~60%로 맞춰 주세요. 물을 조금씩 자주 먹여 주세요.",
    food: "한 번에 한 재료만 3일 간격으로 시도하고, 고개를 돌리거나 입을 닫으면 억지로 먹이지 말고 다음 끼에 다시 시도해 주세요.",
    growth: "컨디션이 좋은 날 이번 주 모습을 사진·영상으로 남겨 한 달 전과 비교해 보세요. 또래보다 조금 느려도 아이만의 속도가 있어요.",
    siblings: "두 아이의 수유·낮잠 시간을 나란히 적어 겹치는 시간을 만들고, 하루 10분이라도 큰 아이와 둘만의 시간을 만들어 주세요.",
    mom: "잠든 틈에라도 물 한 잔 마시고 숨을 고르며, 힘든 날이 이틀 넘게 이어지면 가족이나 전문가에게 꼭 말해 주세요.",
  };
  const care = careMap[cat] || "평소처럼 수유·수면·기저귀 기록을 남기고, 어제와 달라진 점을 시간 순으로 적어 보세요.";
  const dayCtx =
    logContext(cat, day, now, ctx.temp) ||
    `분유 ${day.totalMl ?? 0}ml · 수면 ${fmtDur(day.sleepMin ?? 0)} · 기저귀 ${day.diaperTotal ?? 0}회를 기록했어요.`;
  const vline = vaccinationLine(ctx.vaccinations);
  const text =
    `${name} 엄마, "${q}"에 대해 차근차근 짚어 드릴게요.\n\n` +
    `1. 먼저 확인해 주세요 — 체온, 오늘 먹은 양과 횟수, 기저귀(소변·대변), 잠든 시간, 기분과 표정을 한 곳에 적어 보면 달라진 점이 더 빨리 보여요.\n` +
    `2. 집에서 해 주세요 — ${care}\n` +
    `3. 오늘 ${name}(${ageLine}) 기록 — ${dayCtx}` +
    (vline ? `\n4. 예방접종 — ${vline}` : "") +
    `\n\n증상이 언제부터인지, 체온·먹은 양처럼 숫자로 적을 수 있는 것들을 함께 알려 주시면 그 부분을 더 자세히 짚어 드릴게요.`;
  return {
    text,
    red: "이럴 땐 바로 병원에 — 생후 3개월 미만 38.0°C 이상, 숨이 가쁘거나 입술이 파래짐, 경련, 축 처지고 잘 깨지 않음, 반나절 넘게 수유·식사 거부, 24시간 소변 없음, 혈변·흰색 변, 발진이 퍼지면 지체 없이 소아과·응급실에 연락하세요.",
    kb: "",
    provider: "smart",
    quote,
  };
}

function buildLlmPrompt(ctx: CoachRequestContext): { system: string; user: string } {
  const stageKey = ctx.child?.stage && STAGES[ctx.child.stage] ? ctx.child.stage : "newborn";
  const system = [
    "당신은 한국의 올인원 육아 앱 '애기어때'의 AI 코치입니다.",
    "따뜻하고 차분한 존댓말로, 지치지 않은 엄마의 마음을 먼저 헤아리며 답하세요.",
    "아이 월령과 오늘의 실제 기록(수유·수면·기저귀·체온·예방접종)을 반드시 반영해 구체적으로 답하세요.",
    "의학적 진단을 하지 말고 참고 안내로 말하며, 응급 신호(3개월 미만 38°C 이상, 호흡곤란, 경련, 축 처짐, 반나절 이상 수유 거부, 혈변·흰색 변)가 해당되면 바로 소아과·응급실에 연락하라고 분명히 안내하세요.",
    "마크다운 기호(#, *, **) 없이 짧은 문단과 줄바꿈으로 350~550자 안에 정리하세요.",
    "마지막 줄에는 '참고용 안내예요 · 걱정되는 증상은 소아과에 상담하세요.'를 붙이세요.",
  ].join(" ");
  const context = {
    child: {
      name: ctx.child?.name || "아이",
      stage: stageKey,
      ageLine: ctx.child?.ageLine || STAGES[stageKey].ageLine,
      ageDays: ctx.child?.ageDays ?? STAGES[stageKey].days,
    },
    today: ctx.day || {},
    temperature: ctx.temp || null,
    vaccinations: ctx.vaccinations || null,
    recentLogs: (ctx.recentLogs || []).slice(-20),
    now: fmtTime(ctx.now || Date.now()),
  };
  const history = (ctx.history || [])
    .slice(-6)
    .map((h) => `${h.role === "user" ? "엄마" : "코치"}: ${String(h.text || "").slice(0, 300)}`)
    .join("\n");
  const user = [
    `[오늘의 아이 컨텍스트 JSON] ${JSON.stringify(context)}`,
    history ? `[최근 대화]\n${history}` : "",
    `[엄마의 질문] ${ctx.question}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, user };
}

async function askOpenAi(ctx: CoachRequestContext): Promise<{ text: string; model: string } | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const { system, user } = buildLlmPrompt(ctx);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        max_tokens: 700,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error("[coach openai]", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    return { text, model };
  } catch (err) {
    console.error("[coach openai]", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function askGemini(ctx: CoachRequestContext): Promise<{ text: string; model: string } | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const { system, user } = buildLlmPrompt(ctx);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0.6, maxOutputTokens: 800 },
        }),
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      console.error("[coach gemini]", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
    if (!text) return null;
    return { text, model };
  } catch (err) {
    console.error("[coach gemini]", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function answerCoach(ctx: CoachRequestContext): Promise<CoachAnswer> {
  const fallback = smartCoachAnswer(ctx);
  // 기본은 스마트 코치 즉답. LLM 키가 있을 때만 실제 모델을 호출하고, 실패하면 스마트 엔진으로 자연 폴백.
  if (process.env.OPENAI_API_KEY) {
    const res = await askOpenAi(ctx);
    if (res) {
      return {
        text: res.text,
        red: fallback.red,
        kb: fallback.kb,
        provider: "openai",
        model: res.model,
        quote: fallback.quote,
      };
    }
  }
  if (process.env.GEMINI_API_KEY) {
    const res = await askGemini(ctx);
    if (res) {
      return {
        text: res.text,
        red: fallback.red,
        kb: fallback.kb,
        provider: "gemini",
        model: res.model,
        quote: fallback.quote,
      };
    }
  }
  return fallback;
}

export { COACH_DISCLAIMER, COACH_KB, COACH_QUOTES, clamp };
