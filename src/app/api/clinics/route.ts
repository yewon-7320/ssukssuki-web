import { NextRequest, NextResponse } from "next/server";
import clinicData from "@/data/clinics.json";
import { jsonError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ClinicRecord = {
  id: string;
  name: string;
  type: string;
  addr: string;
  tel: string;
  lat: number;
  lng: number;
  sido: string;
  sgg: string;
  dong: string;
  night: boolean;
  hours: string;
  dalbit: string;
};

type ClinicDataset = {
  generatedAt: string;
  sources: Array<{ name: string; referenceDate: string; via?: string }>;
  count: number;
  nightCount: number;
  clinics: ClinicRecord[];
};

const dataset = clinicData as unknown as ClinicDataset;
const CLINICS: ClinicRecord[] = dataset.clinics;

// 검색용 사전 인덱스(병원명 + 주소 + 시도/시군구/동) — 요청마다 문자열을 다시 합치지 않는다.
const HAYSTACK: string[] = CLINICS.map((c) =>
  `${c.name} ${c.addr} ${c.sido} ${c.sgg} ${c.dong}`.replace(/\s+/g, " ").toLowerCase()
);
// 이름이 아닌 '지역(주소·시도·시군구·동)'만으로 매칭되는지 판별하는 인덱스
const LOCATION_HAYSTACK: string[] = CLINICS.map((c) =>
  `${c.addr} ${c.sido} ${c.sgg} ${c.dong}`.replace(/\s+/g, " ").toLowerCase()
);
// 행정구역(시도·시군구·동) 이름에 직접 매칭되는지 판별하는 인덱스 (예: '강남' → 강남구)
const REGION_HAYSTACK: string[] = CLINICS.map((c) => `${c.sido} ${c.sgg} ${c.dong}`.toLowerCase());

// '달빛'·'야간'은 야간·휴일 진료(달빛어린이병원) 필터 토큰으로 쓴다.
const NIGHT_TOKENS = new Set([
  "달빛",
  "달빛어린이병원",
  "달빛어린이",
  "야간",
  "야간진료",
  "야간소아과",
  "밤",
  "휴일",
  "주말",
]);

// 모든 항목이 소아청소년과라서 의미가 없는 일반어는 검색 토큰에서 건너뛴다.
const GENERIC_TOKENS = new Set(["소아과", "소아청소년과", "소아", "어린이", "병원", "의원", "진료"]);

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

/** 두 좌표 사이의 대원 거리(km) — Haversine 공식 */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function parseCoord(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;

    // ---------- 좌표 ----------
    const rawLat = parseCoord(sp.get("lat"));
    const rawLng = parseCoord(sp.get("lng"));
    let lat: number | null = null;
    let lng: number | null = null;
    if (rawLat !== null || rawLng !== null) {
      if (rawLat === null || rawLng === null || Number.isNaN(rawLat) || Number.isNaN(rawLng)) {
        return jsonError("lat·lng 좌표를 숫자로 함께 보내 주세요.", 400);
      }
      if (Math.abs(rawLat) > 90 || Math.abs(rawLng) > 180) {
        return jsonError("lat·lng 좌표 범위가 올바르지 않아요.", 400);
      }
      lat = rawLat;
      lng = rawLng;
    }

    // ---------- 검색어 ----------
    const q = (sp.get("q") || "").trim().slice(0, 60);
    let nightOnly = false;
    const tokens: string[] = [];
    if (q) {
      for (const raw of q.toLowerCase().split(/\s+/)) {
        const tk = raw.replace(/[,]/g, "").trim();
        if (!tk) continue;
        if (NIGHT_TOKENS.has(tk)) {
          nightOnly = true;
          continue;
        }
        if (GENERIC_TOKENS.has(tk)) continue;
        tokens.push(tk);
      }
    }
    if (sp.get("night") === "1" || sp.get("night") === "true") nightOnly = true;

    // ---------- 결과 개수 ----------
    const limitRaw = Number(sp.get("limit"));
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 20;

    // ---------- 필터 ----------
    // tier 0 = 시도·시군구·동 이름이 직접 일치, 1 = 주소에 일치, 2 = 병원 이름에만 일치
    const matched: Array<{ i: number; tier: number }> = [];
    for (let i = 0; i < CLINICS.length; i++) {
      const c = CLINICS[i];
      if (nightOnly && !c.night) continue;
      let tier = 0;
      if (tokens.length) {
        const hay = HAYSTACK[i];
        const locHay = LOCATION_HAYSTACK[i];
        const regHay = REGION_HAYSTACK[i];
        let ok = true;
        let inRegion = true;
        let inLocation = true;
        for (const tk of tokens) {
          if (!hay.includes(tk)) {
            ok = false;
            break;
          }
          if (!regHay.includes(tk)) inRegion = false;
          if (!locHay.includes(tk)) inLocation = false;
        }
        if (!ok) continue;
        tier = inRegion ? 0 : inLocation ? 1 : 2;
      }
      matched.push({ i, tier });
    }

    // ---------- 정렬 · 거리 계산 ----------
    type Item = ClinicRecord & { distanceKm: number | null };
    let items: Item[];
    if (lat !== null && lng !== null) {
      const scored = matched.map(({ i }) => ({ i, km: haversineKm(lat as number, lng as number, CLINICS[i].lat, CLINICS[i].lng) }));
      scored.sort((a, b) => a.km - b.km || CLINICS[a.i].name.localeCompare(CLINICS[b.i].name, "ko"));
      items = scored.slice(0, limit).map(({ i, km }) => ({
        ...CLINICS[i],
        distanceKm: Math.round(km * 100) / 100,
      }));
    } else {
      // 좌표가 없으면: 검색어가 '지역(주소·동)'에도 있는 병원을 먼저 → 달빛어린이병원 → 데이터셋 순서(시도→시군구→이름)
      const ordered = tokens.length
        ? matched.slice().sort((a, b) => {
            if (a.tier !== b.tier) return a.tier - b.tier;
            const an = CLINICS[a.i].night ? 0 : 1;
            const bn = CLINICS[b.i].night ? 0 : 1;
            return an - bn;
          })
        : matched;
      items = ordered.slice(0, limit).map(({ i }) => ({ ...CLINICS[i], distanceKm: null }));
    }

    const payload = {
      ok: true,
      query: { q, lat, lng, limit, nightOnly },
      count: items.length,
      total: matched.length,
      datasetCount: CLINICS.length,
      nightCount: dataset.nightCount,
      generatedAt: dataset.generatedAt,
      sources: dataset.sources,
      items,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("[clinics]", error);
    return jsonError(
      error instanceof Error ? error.message : "소아과 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
      500
    );
  }
}
