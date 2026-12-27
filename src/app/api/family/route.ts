import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import {
  createFamily,
  getSnapshot,
  joinFamily,
  resetFamilyRecords,
  storageMode,
} from "@/lib/family-store";
import type { ChildInput, InitialLogInput, InitialVaxInput } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") || "";
    const snapshot = await getSnapshot(code);
    if (!snapshot) {
      return jsonError("가족 공간을 찾지 못했어요. 초대 코드를 확인해 주세요.", 404);
    }
    return jsonOk({
      storage: storageMode(),
      snapshot,
      mode: storageMode() === "memory" ? "demo" : "live",
    });
  } catch (error) {
    return handleError("GET /api/family", error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "create");

    if (action === "join") {
      const result = await joinFamily({
        code: String(body.code || ""),
        role: String(body.role || "엄마"),
        displayName: String(body.displayName || ""),
        memberKey: String(body.memberKey || ""),
      });
      return jsonOk({
        storage: result.storage,
        mode: result.storage === "memory" ? "demo" : "live",
        family: result.family,
        member: result.member,
        snapshot: result.snapshot,
      });
    }

    /* 🧹 내 아이로 재설정 — 가족 공간에 동기화된 모든 기록을 서버에서도 비운다 */
    if (action === "reset-records") {
      const result = await resetFamilyRecords(String(body.code || ""));
      return jsonOk({
        storage: result.storage,
        mode: result.storage === "memory" ? "demo" : "live",
        deleted: { logs: result.logs, vaccinations: result.vaccinations, photos: result.photos },
      });
    }

    if (action !== "create") {
      return jsonError("알 수 없는 요청이에요.", 400);
    }

    const result = await createFamily({
      name: String(body.name || "우리 가족"),
      role: String(body.role || "엄마"),
      displayName: String(body.displayName || ""),
      memberKey: String(body.memberKey || ""),
      children: Array.isArray(body.children) ? (body.children as ChildInput[]) : [],
      logs: Array.isArray(body.logs) ? (body.logs as InitialLogInput[]) : [],
      vaccinations: Array.isArray(body.vaccinations)
        ? (body.vaccinations as InitialVaxInput[])
        : [],
    });
    return jsonOk({
      storage: result.storage,
      mode: result.storage === "memory" ? "demo" : "live",
      family: result.family,
      member: result.member,
      snapshot: result.snapshot,
    });
  } catch (error) {
    return handleError("POST /api/family", error);
  }
}
