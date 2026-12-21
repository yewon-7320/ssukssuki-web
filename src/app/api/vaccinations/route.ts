import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import { deleteVaccination, upsertVaccination } from "@/lib/family-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "upsert");
    const code = String(body.code || "");
    const childClientId = String(body.childClientId ?? "main");
    const doseId = String(body.doseId ?? "");

    if (action === "delete") {
      await deleteVaccination(code, { childClientId, doseId });
      return jsonOk({ deleted: true });
    }

    const vaccinatedDate = String(body.vaccinatedDate ?? body.date ?? "");
    if (!doseId || !/^\d{4}-\d{2}-\d{2}$/.test(vaccinatedDate)) {
      return jsonError("접종 항목과 접종일을 확인해 주세요.", 400);
    }
    const vaccination = await upsertVaccination(code, {
      childClientId,
      doseId,
      vaccinatedDate,
    });
    return jsonOk({ vaccination });
  } catch (error) {
    return handleError("POST /api/vaccinations", error);
  }
}
