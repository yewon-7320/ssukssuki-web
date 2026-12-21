import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import { answerCoach, type CoachRequestContext } from "@/lib/coach-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanNumber(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function cleanNumOrNull(value: unknown): number | null | undefined {
  if (value == null) return undefined;
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET() {
  return jsonOk({
    service: "ssukssuki-coach",
    providers: {
      openai: Boolean(process.env.OPENAI_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      smartEngine: true,
    },
    knowledgeCount: 26,
    quoteCount: 15,
  });
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const question = String(body.question || "").trim().slice(0, 300);
    if (!question) return jsonError("궁금한 점을 한 줄 적어 주세요.", 400);

    const childRaw = (body.child && typeof body.child === "object" ? body.child : {}) as Record<
      string,
      unknown
    >;
    const dayRaw = (body.day && typeof body.day === "object" ? body.day : {}) as Record<
      string,
      unknown
    >;
    const tempRaw = (body.temp && typeof body.temp === "object" ? body.temp : {}) as Record<
      string,
      unknown
    >;
    const vaxRaw = (
      body.vaccinations && typeof body.vaccinations === "object" ? body.vaccinations : {}
    ) as Record<string, unknown>;
    const nextRaw =
      vaxRaw.next && typeof vaxRaw.next === "object"
        ? (vaxRaw.next as Record<string, unknown>)
        : null;

    const ctx: CoachRequestContext = {
      question,
      child: {
        name: childRaw.name != null ? String(childRaw.name) : undefined,
        stage: childRaw.stage != null ? String(childRaw.stage) : undefined,
        ageLine: childRaw.ageLine != null ? String(childRaw.ageLine) : undefined,
        ageDays: cleanNumber(childRaw.ageDays),
      },
      day: {
        totalMl: cleanNumber(dayRaw.totalMl),
        breastCount: cleanNumber(dayRaw.breastCount),
        sleepMin: cleanNumber(dayRaw.sleepMin),
        sleeping: Boolean(dayRaw.sleeping),
        pee: cleanNumber(dayRaw.pee),
        poop: cleanNumber(dayRaw.poop),
        diaperTotal: cleanNumber(dayRaw.diaperTotal),
        lastMilkAgoMin: cleanNumOrNull(dayRaw.lastMilkAgoMin),
        foodDone: cleanNumber(dayRaw.foodDone),
        foodTotal: cleanNumber(dayRaw.foodTotal),
        medAgoMin: cleanNumOrNull(dayRaw.medAgoMin),
      },
      temp: {
        value: cleanNumber(tempRaw.value),
        at: cleanNumber(tempRaw.at),
      },
      vaccinations: {
        doneExpected: cleanNumber(vaxRaw.doneExpected),
        expected: cleanNumber(vaxRaw.expected),
        due: Array.isArray(vaxRaw.due) ? vaxRaw.due.slice(0, 10).map(String) : [],
        next: nextRaw
          ? { title: nextRaw.title != null ? String(nextRaw.title) : undefined, diff: cleanNumber(nextRaw.diff) }
          : null,
      },
      recentLogs: Array.isArray(body.recentLogs)
        ? (body.recentLogs as CoachRequestContext["recentLogs"])
        : [],
      history: Array.isArray(body.history)
        ? (body.history as CoachRequestContext["history"])
        : [],
    };

    const answer = await answerCoach(ctx);
    return jsonOk({
      provider: answer.provider,
      model: answer.model || null,
      text: answer.text,
      red: answer.red,
      kb: answer.kb,
      quote: answer.quote,
    });
  } catch (error) {
    return handleError("POST /api/coach", error);
  }
}
