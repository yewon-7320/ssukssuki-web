import { handleError, jsonError, jsonOk, readJson } from "@/lib/api";
import {
  createComment,
  createPost,
  getSnapshot,
  storageMode,
  toggleLike,
} from "@/lib/family-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") || "";
    if (!/^\d{6}$/.test(code)) {
      return jsonError("가족 코드가 필요해요.", 400);
    }
    const snapshot = await getSnapshot(code);
    if (!snapshot) return jsonError("가족 공간을 찾지 못했어요.", 404);
    return jsonOk({ storage: storageMode(), community: snapshot.community });
  } catch (error) {
    return handleError("GET /api/community", error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const action = String(body.action || "post");
    const code = String(body.code || "");

    if (action === "comment") {
      const comment = await createComment({
        postId: String(body.postId || ""),
        code,
        authorName: body.authorName != null ? String(body.authorName) : "",
        authorInit: body.authorInit != null ? String(body.authorInit) : "",
        authorTone: body.authorTone != null ? String(body.authorTone) : "sage",
        text: String(body.text || ""),
      });
      return jsonOk({ comment });
    }

    if (action === "like") {
      const result = await toggleLike({
        postId: String(body.postId || ""),
        memberKey: String(body.memberKey || ""),
        liked: Boolean(body.liked),
      });
      return jsonOk({ liked: result.ok, post: result.post || null });
    }

    if (action !== "post") return jsonError("알 수 없는 요청이에요.", 400);

    const post = await createPost({
      code,
      category: String(body.category || "talk"),
      authorName: body.authorName != null ? String(body.authorName) : "",
      authorInit: body.authorInit != null ? String(body.authorInit) : "",
      authorTone: body.authorTone != null ? String(body.authorTone) : "sage",
      meta: body.meta != null ? String(body.meta) : "",
      text: String(body.text || ""),
    });
    return jsonOk({ post });
  } catch (error) {
    return handleError("POST /api/community", error);
  }
}
