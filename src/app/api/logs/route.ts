import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import { deleteLog, upsertLog } from "@/lib/family-store";
import type { CareCategory } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "upsert");
    const code = String(body.code || "");

    if (action === "delete") {
      await deleteLog(code, String(body.localId || ""));
      return jsonOk({ deleted: true });
    }

    const raw = (body.log && typeof body.log === "object" ? body.log : body) as Record<string, unknown>;
    const localId = String(raw.localId ?? raw.local_id ?? "");
    const category = String(raw.category ?? "") as CareCategory;
    const childClientId = String(raw.childClientId ?? raw.child_client_id ?? "main");
    if (!localId) return jsonError("기록 ID가 없어요.", 400);

    const log = await upsertLog(code, {
      localId,
      childClientId,
      category,
      payload:
        raw.payload && typeof raw.payload === "object"
          ? (raw.payload as Record<string, unknown>)
          : {},
      recordedBy: raw.recordedBy != null ? String(raw.recordedBy) : raw.recorded_by != null ? String(raw.recorded_by) : "",
      createdAt: raw.createdAt != null ? String(raw.createdAt) : raw.created_at != null ? String(raw.created_at) : undefined,
    });
    return jsonOk({ log });
  } catch (error) {
    return handleError("POST /api/logs", error);
  }
}
