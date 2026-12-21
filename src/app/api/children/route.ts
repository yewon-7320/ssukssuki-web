import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import { deleteChild, upsertChild } from "@/lib/family-store";
import type { ChildInput } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "upsert");
    const code = String(body.code || "");

    if (action === "delete") {
      await deleteChild(code, String(body.clientId || ""));
      return jsonOk({ deleted: true });
    }

    const raw = (body.child && typeof body.child === "object" ? body.child : body) as Record<
      string,
      unknown
    >;
    const input: ChildInput = {
      clientId: String(raw.clientId ?? raw.client_id ?? ""),
      name: String(raw.name ?? ""),
      stage: (raw.stage as ChildInput["stage"]) || undefined,
      stageDays: raw.stageDays != null ? Number(raw.stageDays) : raw.stage_days != null ? Number(raw.stage_days) : undefined,
      birthDate: raw.birthDate ? String(raw.birthDate) : null,
      emoji: raw.emoji != null ? String(raw.emoji) : raw.avatar_emoji != null ? String(raw.avatar_emoji) : undefined,
      color: raw.color != null ? String(raw.color) : undefined,
    };
    if (!input.clientId || !input.name) {
      return jsonError("아이 이름과 ID가 필요해요.", 400);
    }
    const child = await upsertChild(code, input);
    return jsonOk({ child });
  } catch (error) {
    return handleError("POST /api/children", error);
  }
}
