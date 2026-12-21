import { NextResponse } from "next/server";
import { StoreError } from "./family-store";

export function jsonOk(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json({ ok: true, ...payload }, { status });
}

export function jsonError(error: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...(extra || {}) }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const data = await request.json();
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
  } catch {
    /* ignore */
  }
  return {};
}

export function handleError(scope: string, error: unknown) {
  if (error instanceof StoreError) {
    return jsonError(error.message, error.status);
  }
  console.error(`[${scope}]`, error);
  return jsonError(
    error instanceof Error ? error.message : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.",
    500
  );
}
