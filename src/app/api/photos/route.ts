import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import { deletePhoto, uploadPhoto } from "@/lib/family-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "upload");
    const code = String(body.code || "");

    if (action === "delete") {
      await deletePhoto(code, String(body.localId || ""));
      return jsonOk({ deleted: true });
    }

    const localId = String(body.localId || "");
    const dataUrl = String(body.dataUrl || "");
    if (!localId || !dataUrl) return jsonError("사진 데이터가 없어요.", 400);
    const photo = await uploadPhoto(code, {
      childClientId: String(body.childClientId ?? "main"),
      localId,
      tag: body.tag != null ? String(body.tag) : "smile",
      memo: body.memo != null ? String(body.memo) : "",
      uploadedBy: body.uploadedBy != null ? String(body.uploadedBy) : "",
      dataUrl,
    });
    return jsonOk({ photo });
  } catch (error) {
    return handleError("POST /api/photos", error);
  }
}
