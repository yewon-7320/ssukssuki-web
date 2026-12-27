import { randomUUID } from "crypto";
import { getSupabaseAdmin, isSupabaseConfigured, PHOTO_BUCKET } from "./supabase";
import type {
  CareCategory,
  CareLogRow,
  ChildInput,
  ChildRow,
  CommentRow,
  CreateFamilyInput,
  FamilyRow,
  FamilySnapshot,
  JoinFamilyInput,
  MemberRow,
  PhotoRow,
  PostRow,
  SnapshotComment,
  SnapshotLog,
  SnapshotPhoto,
  SnapshotPost,
  SnapshotVax,
  StorageMode,
  VaxRow,
} from "./types";
import { stageDaysFor } from "./types";

export class StoreError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "StoreError";
    this.status = status;
  }
}

const CARE_CATEGORIES: CareCategory[] = ["feed", "sleep", "diaper", "food", "temp", "hospital"];
const POST_CATEGORIES = ["talk", "qa", "review"];

function nowIso(): string {
  return new Date().toISOString();
}

function cleanText(value: unknown, max: number, fallback = ""): string {
  const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  if (!s) return fallback;
  return s.slice(0, max);
}

function cleanCode(value: unknown): string {
  return String(value == null ? "" : value).replace(/[^0-9]/g, "").slice(0, 6);
}

function isCareCategory(v: unknown): v is CareCategory {
  return typeof v === "string" && (CARE_CATEGORIES as string[]).includes(v);
}

function cleanStage(value: unknown): "newborn" | "solids" | "toddler" {
  if (value === "solids" || value === "toddler") return value;
  return "newborn";
}

function cleanJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    try {
      const s = JSON.stringify(value);
      if (s.length <= 20000) return value as Record<string, unknown>;
    } catch {
      /* ignore */
    }
  }
  return {};
}

function dateFromStageDays(stageDays: number): string {
  const d = new Date(Date.now() - Math.max(0, stageDays) * 86400000);
  return d.toISOString().slice(0, 10);
}

function hashString(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i += 1) {
    h = ((h << 5) + h + input.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

export function storageMode(): StorageMode {
  return isSupabaseConfigured() ? "supabase" : "memory";
}

/* ============================================================
   In-memory demo store (Supabase env 없이도 전체 기능 동작)
   ============================================================ */
interface MemState {
  families: FamilyRow[];
  members: MemberRow[];
  children: ChildRow[];
  logs: CareLogRow[];
  vax: VaxRow[];
  photos: PhotoRow[];
  photoData: Map<string, string>;
  posts: PostRow[];
  comments: CommentRow[];
}

type GlobalWithStore = typeof globalThis & { __ssukssukiMemStore?: MemState };
const g = globalThis as GlobalWithStore;

function mem(): MemState {
  if (!g.__ssukssukiMemStore) {
    g.__ssukssukiMemStore = {
      families: [],
      members: [],
      children: [],
      logs: [],
      vax: [],
      photos: [],
      photoData: new Map(),
      posts: [],
      comments: [],
    };
  }
  return g.__ssukssukiMemStore;
}

function generateCode(existing: string[]): string {
  for (let i = 0; i < 40; i += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existing.includes(code)) return code;
  }
  throw new StoreError("초대 코드를 생성하지 못했어요. 다시 시도해 주세요.", 500);
}

function buildSnapshot(params: {
  family: FamilyRow;
  members: MemberRow[];
  children: ChildRow[];
  logs: CareLogRow[];
  vax: VaxRow[];
  photos: PhotoRow[];
  posts: PostRow[];
  comments: CommentRow[];
}): FamilySnapshot {
  const { family, members, children, logs, vax, photos, posts, comments } = params;
  const clientById = new Map<string, string>();
  children.forEach((c) => clientById.set(c.id, c.client_id));
  const childOf = (id: string | null | undefined): string =>
    (id && clientById.get(id)) || "main";
  const postIds = new Set(posts.map((p) => p.id));

  const snapChildren = children
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((c) => ({
      id: c.id,
      client_id: c.client_id,
      name: c.name,
      birth_date: c.birth_date,
      stage: c.stage,
      stage_days: c.stage_days,
      avatar_emoji: c.avatar_emoji,
      color: c.color,
      updated_at: c.updated_at,
    }));

  const snapLogs: SnapshotLog[] = logs
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((l) => ({
      id: l.id,
      child_client_id: childOf(l.child_id),
      local_id: l.local_id,
      category: l.category,
      payload: l.payload || {},
      recorded_by: l.recorded_by,
      created_at: l.created_at,
      updated_at: l.updated_at,
    }));

  const snapVax: SnapshotVax[] = vax.map((v) => ({
    id: v.id,
    child_client_id: childOf(v.child_id),
    dose_id: v.dose_id,
    vaccinated_date: v.vaccinated_date,
    updated_at: v.updated_at,
  }));

  const snapPhotos: SnapshotPhoto[] = photos
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => ({
      id: p.id,
      child_client_id: childOf(p.child_id),
      local_id: p.local_id,
      storage_path: p.storage_path,
      url: p.url || "",
      tag: p.tag,
      memo: p.memo,
      uploaded_by: p.uploaded_by,
      created_at: p.created_at,
      updated_at: p.updated_at,
    }));

  const snapPosts: SnapshotPost[] = posts
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => ({
      id: p.id,
      family_id: p.family_id,
      category: p.category,
      author_name: p.author_name,
      author_init: p.author_init,
      author_tone: p.author_tone,
      meta: p.meta,
      text: p.text,
      likes: p.likes,
      liked_by: Array.isArray(p.liked_by) ? p.liked_by : [],
      created_at: p.created_at,
      updated_at: p.updated_at,
    }));

  const snapComments: SnapshotComment[] = comments
    .filter((c) => postIds.has(c.post_id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((c) => ({
      id: c.id,
      post_id: c.post_id,
      author_name: c.author_name,
      author_init: c.author_init,
      author_tone: c.author_tone,
      text: c.text,
      created_at: c.created_at,
    }));

  const versionSource = [
    `m${members.length}:${members.map((m) => m.id).join(",")}`,
    `c${snapChildren.map((c) => c.client_id + c.updated_at).join(",")}`,
    `l${snapLogs.map((l) => l.id + l.updated_at).join(",")}`,
    `v${snapVax.map((v) => v.dose_id + v.child_client_id + v.vaccinated_date + v.updated_at).join(",")}`,
    `p${snapPhotos.map((p) => p.id + p.updated_at).join(",")}`,
    `cp${snapPosts.map((p) => p.id + p.updated_at + ":" + p.likes + ":" + p.liked_by.length).join(",")}`,
    `cc${snapComments.map((c) => c.id).join(",")}`,
  ].join("|");

  return {
    family,
    members: members
      .slice()
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((m) => ({
        id: m.id,
        family_id: m.family_id,
        role: m.role,
        display_name: m.display_name,
        member_key: m.member_key,
        created_at: m.created_at,
      })),
    children: snapChildren,
    logs: snapLogs,
    vaccinations: snapVax,
    photos: snapPhotos,
    community: { posts: snapPosts, comments: snapComments },
    version: hashString(versionSource),
  };
}

/* ============================================================
   Public service API (Supabase 또는 메모리 저장소 자동 선택)
   ============================================================ */

export async function createFamily(input: CreateFamilyInput): Promise<{
  storage: StorageMode;
  family: FamilyRow;
  member: MemberRow;
  snapshot: FamilySnapshot;
}> {
  const name = cleanText(input.name, 30, "우리 가족");
  const role = cleanText(input.role, 12, "엄마");
  const displayName = cleanText(input.displayName, 16, role);
  const memberKey = cleanText(input.memberKey, 64, randomUUID());
  const children = Array.isArray(input.children) ? input.children.slice(0, 8) : [];
  const logs = Array.isArray(input.logs) ? input.logs.slice(0, 400) : [];
  const vaccinations = Array.isArray(input.vaccinations) ? input.vaccinations.slice(0, 400) : [];

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);

    let family: FamilyRow | null = null;
    for (let attempt = 0; attempt < 8 && !family; attempt += 1) {
      const code = generateCode([]);
      const { data, error } = await sb
        .from("families")
        .insert({ invite_code: code, name })
        .select("*")
        .single();
      if (!error && data) {
        family = data as FamilyRow;
        break;
      }
      if (error && error.code !== "23505") {
        console.error("[createFamily family]", error);
        throw new StoreError(`가족 공간을 만들지 못했어요: ${error.message}`, 500);
      }
    }
    if (!family) throw new StoreError("초대 코드를 생성하지 못했어요.", 500);

    const { data: memberData, error: memberError } = await sb
      .from("family_members")
      .insert({
        family_id: family.id,
        role,
        display_name: displayName,
        member_key: memberKey,
      })
      .select("*")
      .single();
    if (memberError || !memberData) {
      console.error("[createFamily member]", memberError);
      throw new StoreError(`가족 구성원을 저장하지 못했어요: ${memberError?.message ?? ""}`, 500);
    }

    const childIdByClient = new Map<string, string>();
    for (const rawChild of children) {
      const saved = await upsertChildSupabase(sb, family.id, rawChild);
      if (saved) childIdByClient.set(saved.client_id, saved.id);
    }
    // 요청에 포함된 클라이언트 아이 ID가 no-op 이어도 매핑되도록 id 조회
    if (children.length) {
      const { data: existingChildren } = await sb
        .from("children")
        .select("id, client_id")
        .eq("family_id", family.id);
      (existingChildren || []).forEach((c: { id: string; client_id: string }) =>
        childIdByClient.set(c.client_id, c.id)
      );
    }

    const logRows = logs
      .filter((l) => l && l.localId && isCareCategory(l.category))
      .map((l) => ({
        family_id: family!.id,
        child_id: childIdByClient.get(l.childClientId || "main") ?? null,
        local_id: cleanText(l.localId, 80, randomUUID()),
        category: l.category,
        payload: cleanJsonObject(l.payload),
        recorded_by: cleanText(l.recordedBy, 32, displayName),
        created_at: l.createdAt || nowIso(),
      }));
    if (logRows.length) {
      const { error } = await sb
        .from("care_logs")
        .upsert(logRows, { onConflict: "family_id,local_id", ignoreDuplicates: true });
      if (error) console.error("[createFamily logs]", error);
    }

    const vaxRows = vaccinations
      .filter((v) => v && v.doseId && v.vaccinatedDate)
      .map((v) => ({
        family_id: family!.id,
        child_id: childIdByClient.get(v.childClientId || "main") ?? null,
        dose_id: cleanText(v.doseId, 40),
        vaccinated_date: v.vaccinatedDate.slice(0, 10),
      }))
      .filter((v) => v.child_id);
    if (vaxRows.length) {
      const { error } = await sb
        .from("vaccinations")
        .upsert(vaxRows, { onConflict: "family_id,child_id,dose_id", ignoreDuplicates: true });
      if (error) console.error("[createFamily vax]", error);
    }

    const snapshot = await getSnapshot(family.invite_code);
    if (!snapshot) throw new StoreError("가족 공간을 불러오지 못했어요.", 500);
    return { storage: "supabase", family, member: memberData as MemberRow, snapshot };
  }

  // ---- memory demo mode ----
  const state = mem();
  const family: FamilyRow = {
    id: randomUUID(),
    invite_code: generateCode(state.families.map((f) => f.invite_code)),
    name,
    created_at: nowIso(),
  };
  state.families.push(family);
  const member: MemberRow = {
    id: randomUUID(),
    family_id: family.id,
    role,
    display_name: displayName,
    member_key: memberKey,
    created_at: nowIso(),
  };
  state.members.push(member);

  const childIdByClient = new Map<string, string>();
  children.forEach((rawChild) => {
    const c = rawChild && rawChild.clientId ? rawChild : null;
    if (!c) return;
    const stage = cleanStage(c.stage);
    const row: ChildRow = {
      id: randomUUID(),
      family_id: family.id,
      client_id: cleanText(c.clientId, 40, "main"),
      name: cleanText(c.name, 10, "아이"),
      birth_date: c.birthDate || dateFromStageDays(stageDaysFor(stage)),
      stage,
      stage_days: Number(c.stageDays) || stageDaysFor(stage),
      avatar_emoji: cleanText(c.emoji, 8, "🌙"),
      color: cleanText(c.color, 16, "#5B6E58"),
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    state.children.push(row);
    childIdByClient.set(row.client_id, row.id);
  });

  logs.forEach((l) => {
    if (!l || !l.localId || !isCareCategory(l.category)) return;
    state.logs.push({
      id: randomUUID(),
      family_id: family.id,
      child_id: childIdByClient.get(l.childClientId || "main") ?? null,
      local_id: cleanText(l.localId, 80, randomUUID()),
      category: l.category,
      payload: cleanJsonObject(l.payload),
      recorded_by: cleanText(l.recordedBy, 32, displayName),
      created_at: l.createdAt || nowIso(),
      updated_at: nowIso(),
    });
  });

  vaccinations.forEach((v) => {
    if (!v || !v.doseId || !v.vaccinatedDate) return;
    const childId = childIdByClient.get(v.childClientId || "main");
    if (!childId) return;
    state.vax.push({
      id: randomUUID(),
      family_id: family.id,
      child_id: childId,
      dose_id: cleanText(v.doseId, 40),
      vaccinated_date: v.vaccinatedDate.slice(0, 10),
      updated_at: nowIso(),
    });
  });

  const snapshot = await getSnapshot(family.invite_code);
  if (!snapshot) throw new StoreError("가족 공간을 불러오지 못했어요.", 500);
  return { storage: "memory", family, member, snapshot };
}

export async function joinFamily(input: JoinFamilyInput): Promise<{
  storage: StorageMode;
  family: FamilyRow;
  member: MemberRow;
  snapshot: FamilySnapshot;
}> {
  const code = cleanCode(input.code);
  if (!/^[0-9]{6}$/.test(code)) {
    throw new StoreError("6자리 초대 코드를 확인해 주세요.", 400);
  }
  const role = cleanText(input.role, 12, "엄마");
  const displayName = cleanText(input.displayName, 16, role);
  const memberKey = cleanText(input.memberKey, 64, randomUUID());

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const { data: family, error } = await sb
      .from("families")
      .select("*")
      .eq("invite_code", code)
      .maybeSingle();
    if (error) {
      console.error("[joinFamily family]", error);
      throw new StoreError(`가족 공간을 찾지 못했어요: ${error.message}`, 500);
    }
    if (!family) throw new StoreError("초대 코드에 맞는 가족 공간이 없어요. 코드를 다시 확인해 주세요.", 404);

    const { data: existing } = await sb
      .from("family_members")
      .select("*")
      .eq("family_id", family.id)
      .eq("member_key", memberKey)
      .maybeSingle();
    let member = existing as MemberRow | null;
    if (member) {
      const { data: updated } = await sb
        .from("family_members")
        .update({ role, display_name: displayName })
        .eq("id", member.id)
        .select("*")
        .single();
      if (updated) member = updated as MemberRow;
    } else {
      const { data: inserted, error: memberError } = await sb
        .from("family_members")
        .insert({ family_id: family.id, role, display_name: displayName, member_key: memberKey })
        .select("*")
        .single();
      if (memberError || !inserted) {
        console.error("[joinFamily member]", memberError);
        throw new StoreError(`가족 공간에 합류하지 못했어요: ${memberError?.message ?? ""}`, 500);
      }
      member = inserted as MemberRow;
    }
    const snapshot = await getSnapshot(code);
    if (!snapshot) throw new StoreError("가족 공간을 불러오지 못했어요.", 500);
    return { storage: "supabase", family: family as FamilyRow, member: member!, snapshot };
  }

  const state = mem();
  const family = state.families.find((f) => f.invite_code === code);
  if (!family) {
    throw new StoreError("초대 코드에 맞는 가족 공간이 없어요. 코드를 다시 확인해 주세요.", 404);
  }
  let member = state.members.find(
    (m) => m.family_id === family.id && m.member_key === memberKey
  );
  if (member) {
    member.role = role;
    member.display_name = displayName;
  } else {
    member = {
      id: randomUUID(),
      family_id: family.id,
      role,
      display_name: displayName,
      member_key: memberKey,
      created_at: nowIso(),
    };
    state.members.push(member);
  }
  const snapshot = await getSnapshot(code);
  if (!snapshot) throw new StoreError("가족 공간을 불러오지 못했어요.", 500);
  return { storage: "memory", family, member, snapshot };
}

export async function getSnapshot(codeInput: string): Promise<FamilySnapshot | null> {
  const code = cleanCode(codeInput);
  if (!/^[0-9]{6}$/.test(code)) return null;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return null;
    const { data: family, error } = await sb
      .from("families")
      .select("*")
      .eq("invite_code", code)
      .maybeSingle();
    if (error) {
      console.error("[getSnapshot family]", error);
      throw new StoreError(`가족 공간을 불러오지 못했어요: ${error.message}`, 500);
    }
    if (!family) return null;
    const fam = family as FamilyRow;

    const [membersRes, childrenRes, logsRes, vaxRes, photosRes, postsRes] = await Promise.all([
      sb.from("family_members").select("*").eq("family_id", fam.id),
      sb.from("children").select("*").eq("family_id", fam.id),
      sb
        .from("care_logs")
        .select("*")
        .eq("family_id", fam.id)
        .order("updated_at", { ascending: false })
        .limit(600),
      sb.from("vaccinations").select("*").eq("family_id", fam.id).limit(600),
      sb.from("growth_photos").select("*").eq("family_id", fam.id).order("created_at", { ascending: false }).limit(300),
      sb.from("community_posts").select("*").order("created_at", { ascending: false }).limit(200),
    ]);
    for (const res of [membersRes, childrenRes, logsRes, vaxRes, photosRes, postsRes]) {
      if (res.error) {
        console.error("[getSnapshot query]", res.error);
        throw new StoreError(`가족 데이터를 불러오지 못했어요: ${res.error.message}`, 500);
      }
    }
    const posts = (postsRes.data || []) as PostRow[];
    let comments: CommentRow[] = [];
    if (posts.length) {
      const { data: commentData, error: commentError } = await sb
        .from("community_comments")
        .select("*")
        .in("post_id", posts.map((p) => p.id))
        .order("created_at", { ascending: true })
        .limit(1000);
      if (commentError) console.error("[getSnapshot comments]", commentError);
      comments = (commentData || []) as CommentRow[];
    }
    let photos = (photosRes.data || []) as PhotoRow[];
    if (photos.length) {
      const paths = photos.map((p) => p.storage_path);
      const { data: signed } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600);
      const urlByPath = new Map<string, string>();
      (signed || []).forEach((s: { path?: string | null; signedUrl?: string | null }) => {
        if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
      });
      photos = photos.map((p) => ({ ...p, url: urlByPath.get(p.storage_path) || "" }));
    }

    return buildSnapshot({
      family: fam,
      members: (membersRes.data || []) as MemberRow[],
      children: (childrenRes.data || []) as ChildRow[],
      logs: (logsRes.data || []) as CareLogRow[],
      vax: (vaxRes.data || []) as VaxRow[],
      photos,
      posts,
      comments,
    });
  }

  const state = mem();
  const family = state.families.find((f) => f.invite_code === code);
  if (!family) return null;
  const photos = state.photos
    .filter((p) => p.family_id === family.id)
    .map((p) => ({ ...p, url: state.photoData.get(p.storage_path) || p.url || "" }));
  return buildSnapshot({
    family,
    members: state.members.filter((m) => m.family_id === family.id),
    children: state.children.filter((c) => c.family_id === family.id),
    logs: state.logs.filter((l) => l.family_id === family.id),
    vax: state.vax.filter((v) => v.family_id === family.id),
    photos,
    posts: state.posts.slice(),
    comments: state.comments.slice(),
  });
}

async function findFamilyId(codeInput: string): Promise<FamilyRow> {
  const code = cleanCode(codeInput);
  if (!/^[0-9]{6}$/.test(code)) throw new StoreError("가족 코드가 올바르지 않아요.", 400);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const { data, error } = await sb.from("families").select("*").eq("invite_code", code).maybeSingle();
    if (error) throw new StoreError(`가족 공간을 불러오지 못했어요: ${error.message}`, 500);
    if (!data) throw new StoreError("가족 공간을 찾지 못했어요.", 404);
    return data as FamilyRow;
  }
  const family = mem().families.find((f) => f.invite_code === code);
  if (!family) throw new StoreError("가족 공간을 찾지 못했어요.", 404);
  return family;
}

async function findChildId(
  sb: ReturnType<typeof getSupabaseAdmin>,
  familyId: string,
  clientId: string
): Promise<string | null> {
  if (!sb) return null;
  const { data } = await sb
    .from("children")
    .select("id")
    .eq("family_id", familyId)
    .eq("client_id", clientId)
    .maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

async function upsertChildSupabase(
  sb: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  familyId: string,
  input: ChildInput
): Promise<ChildRow | null> {
  const clientId = cleanText(input.clientId, 40, "main");
  const stage = cleanStage(input.stage);
  const stageDays = Number(input.stageDays) || stageDaysFor(stage);
  const row = {
    family_id: familyId,
    client_id: clientId,
    name: cleanText(input.name, 10, "아이"),
    birth_date: input.birthDate || dateFromStageDays(stageDays),
    stage,
    stage_days: stageDays,
    avatar_emoji: cleanText(input.emoji, 8, "🌙"),
    color: cleanText(input.color, 16, "#5B6E58"),
  };
  const { data, error } = await sb
    .from("children")
    .upsert(row, { onConflict: "family_id,client_id" })
    .select("*")
    .single();
  if (error) {
    console.error("[upsertChild]", error);
    throw new StoreError(`아이 정보를 저장하지 못했어요: ${error.message}`, 500);
  }
  return data as ChildRow;
}

export async function upsertChild(code: string, input: ChildInput): Promise<ChildRow> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const family = await findFamilyId(code);
    const saved = await upsertChildSupabase(sb, family.id, input);
    if (!saved) throw new StoreError("아이 정보를 저장하지 못했어요.", 500);
    return saved;
  }
  const state = mem();
  const family = await findFamilyId(code);
  const clientId = cleanText(input.clientId, 40, "main");
  const stage = cleanStage(input.stage);
  const stageDays = Number(input.stageDays) || stageDaysFor(stage);
  let child = state.children.find(
    (c) => c.family_id === family.id && c.client_id === clientId
  );
  if (child) {
    child.name = cleanText(input.name, 10, child.name);
    child.stage = stage;
    child.stage_days = stageDays;
    child.birth_date = input.birthDate || dateFromStageDays(stageDays);
    child.avatar_emoji = cleanText(input.emoji, 8, child.avatar_emoji);
    child.color = cleanText(input.color, 16, child.color);
    child.updated_at = nowIso();
  } else {
    child = {
      id: randomUUID(),
      family_id: family.id,
      client_id: clientId,
      name: cleanText(input.name, 10, "아이"),
      birth_date: input.birthDate || dateFromStageDays(stageDays),
      stage,
      stage_days: stageDays,
      avatar_emoji: cleanText(input.emoji, 8, "🌙"),
      color: cleanText(input.color, 16, "#5B6E58"),
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    state.children.push(child);
  }
  return child;
}

export async function deleteChild(code: string, clientIdInput: string): Promise<void> {
  const clientId = cleanText(clientIdInput, 40, "");
  if (!clientId) throw new StoreError("삭제할 아이 ID가 없어요.", 400);
  const family = await findFamilyId(code);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const { error } = await sb
      .from("children")
      .delete()
      .eq("family_id", family.id)
      .eq("client_id", clientId);
    if (error) throw new StoreError(`아이 정보를 삭제하지 못했어요: ${error.message}`, 500);
    return;
  }
  const state = mem();
  const ids = state.children
    .filter((c) => c.family_id === family.id && c.client_id === clientId)
    .map((c) => c.id);
  state.children = state.children.filter((c) => !ids.includes(c.id));
  state.logs = state.logs.filter((l) => !l.child_id || !ids.includes(l.child_id));
  state.vax = state.vax.filter((v) => !v.child_id || !ids.includes(v.child_id));
  const removedPhotos = state.photos.filter((p) => p.child_id && ids.includes(p.child_id));
  removedPhotos.forEach((p) => state.photoData.delete(p.storage_path));
  state.photos = state.photos.filter((p) => !p.child_id || !ids.includes(p.child_id));
}

export interface LogInput {
  localId: string;
  childClientId?: string;
  category: CareCategory;
  payload?: Record<string, unknown>;
  recordedBy?: string;
  createdAt?: string;
}

export async function upsertLog(code: string, input: LogInput): Promise<CareLogRow> {
  if (!isCareCategory(input.category)) throw new StoreError("기록 종류가 올바르지 않아요.", 400);
  const localId = cleanText(input.localId, 90, "");
  if (!localId) throw new StoreError("기록 ID가 없어요.", 400);
  const childClientId = cleanText(input.childClientId, 40, "main");
  const family = await findFamilyId(code);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const childId = await findChildId(sb, family.id, childClientId);
    const row = {
      family_id: family.id,
      child_id: childId,
      local_id: localId,
      category: input.category,
      payload: cleanJsonObject(input.payload),
      recorded_by: cleanText(input.recordedBy, 32, ""),
      created_at: input.createdAt || nowIso(),
    };
    const { data, error } = await sb
      .from("care_logs")
      .upsert(row, { onConflict: "family_id,local_id" })
      .select("*")
      .single();
    if (error) {
      console.error("[upsertLog]", error);
      throw new StoreError(`기록을 저장하지 못했어요: ${error.message}`, 500);
    }
    return data as CareLogRow;
  }

  const state = mem();
  const childId =
    state.children.find((c) => c.family_id === family.id && c.client_id === childClientId)?.id ?? null;
  let log = state.logs.find((l) => l.family_id === family.id && l.local_id === localId);
  if (log) {
    log.category = input.category;
    log.payload = cleanJsonObject(input.payload);
    log.recorded_by = cleanText(input.recordedBy, 32, log.recorded_by);
    log.child_id = childId;
    log.updated_at = nowIso();
  } else {
    log = {
      id: randomUUID(),
      family_id: family.id,
      child_id: childId,
      local_id: localId,
      category: input.category,
      payload: cleanJsonObject(input.payload),
      recorded_by: cleanText(input.recordedBy, 32, ""),
      created_at: input.createdAt || nowIso(),
      updated_at: nowIso(),
    };
    state.logs.push(log);
  }
  return log;
}

export async function deleteLog(code: string, localIdInput: string): Promise<void> {
  const localId = cleanText(localIdInput, 90, "");
  if (!localId) throw new StoreError("삭제할 기록 ID가 없어요.", 400);
  const family = await findFamilyId(code);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const { error } = await sb
      .from("care_logs")
      .delete()
      .eq("family_id", family.id)
      .eq("local_id", localId);
    if (error) throw new StoreError(`기록을 삭제하지 못했어요: ${error.message}`, 500);
    return;
  }
  const state = mem();
  state.logs = state.logs.filter(
    (l) => !(l.family_id === family.id && l.local_id === localId)
  );
}

export async function upsertVaccination(
  code: string,
  input: { childClientId?: string; doseId: string; vaccinatedDate: string }
): Promise<VaxRow> {
  const doseId = cleanText(input.doseId, 40, "");
  const date = cleanText(input.vaccinatedDate, 10, "");
  if (!doseId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new StoreError("접종일이 올바르지 않아요.", 400);
  }
  const childClientId = cleanText(input.childClientId, 40, "main");
  const family = await findFamilyId(code);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const childId = await findChildId(sb, family.id, childClientId);
    if (!childId) throw new StoreError("아이를 찾지 못했어요.", 404);
    const { data, error } = await sb
      .from("vaccinations")
      .upsert(
        { family_id: family.id, child_id: childId, dose_id: doseId, vaccinated_date: date },
        { onConflict: "family_id,child_id,dose_id" }
      )
      .select("*")
      .single();
    if (error) {
      console.error("[upsertVaccination]", error);
      throw new StoreError(`접종 기록을 저장하지 못했어요: ${error.message}`, 500);
    }
    return data as VaxRow;
  }

  const state = mem();
  const childId =
    state.children.find((c) => c.family_id === family.id && c.client_id === childClientId)?.id ?? null;
  if (!childId) throw new StoreError("아이를 찾지 못했어요.", 404);
  let row = state.vax.find(
    (v) => v.family_id === family.id && v.child_id === childId && v.dose_id === doseId
  );
  if (row) {
    row.vaccinated_date = date;
    row.updated_at = nowIso();
  } else {
    row = {
      id: randomUUID(),
      family_id: family.id,
      child_id: childId,
      dose_id: doseId,
      vaccinated_date: date,
      updated_at: nowIso(),
    };
    state.vax.push(row);
  }
  return row;
}

export async function deleteVaccination(
  code: string,
  input: { childClientId?: string; doseId: string }
): Promise<void> {
  const doseId = cleanText(input.doseId, 40, "");
  const childClientId = cleanText(input.childClientId, 40, "main");
  if (!doseId) throw new StoreError("삭제할 접종 ID가 없어요.", 400);
  const family = await findFamilyId(code);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const childId = await findChildId(sb, family.id, childClientId);
    if (!childId) return;
    const { error } = await sb
      .from("vaccinations")
      .delete()
      .eq("family_id", family.id)
      .eq("child_id", childId)
      .eq("dose_id", doseId);
    if (error) throw new StoreError(`접종 기록을 삭제하지 못했어요: ${error.message}`, 500);
    return;
  }
  const state = mem();
  const childId =
    state.children.find((c) => c.family_id === family.id && c.client_id === childClientId)?.id ?? null;
  state.vax = state.vax.filter(
    (v) => !(v.family_id === family.id && v.child_id === childId && v.dose_id === doseId)
  );
}

export async function uploadPhoto(
  code: string,
  input: {
    childClientId?: string;
    localId: string;
    tag?: string;
    memo?: string;
    uploadedBy?: string;
    dataUrl: string;
  }
): Promise<PhotoRow & { url: string }> {
  const localId = cleanText(input.localId, 80, "");
  if (!localId) throw new StoreError("사진 ID가 없어요.", 400);
  const dataUrl = String(input.dataUrl || "");
  const match = /^data:(image\/(?:jpeg|png|webp|heic|heif));base64,([\s\S]+)$/i.exec(dataUrl);
  if (!match) throw new StoreError("이미지 파일만 올릴 수 있어요.", 400);
  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 9 * 1024 * 1024) {
    throw new StoreError("사진은 9MB 이하만 올릴 수 있어요.", 413);
  }
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const childClientId = cleanText(input.childClientId, 40, "main");
  const tag = cleanText(input.tag, 16, "smile");
  const memo = cleanText(input.memo, 60, "방금 올린 사진");
  const uploadedBy = cleanText(input.uploadedBy, 32, "");
  const family = await findFamilyId(code);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const childId = await findChildId(sb, family.id, childClientId);
    const path = `${family.id}/${childClientId}/${localId}.${ext}`;
    const { error: uploadError } = await sb.storage
      .from(PHOTO_BUCKET)
      .upload(path, buffer, { contentType: mime, upsert: true });
    if (uploadError) {
      console.error("[uploadPhoto storage]", uploadError);
      throw new StoreError(`사진을 저장하지 못했어요: ${uploadError.message}`, 500);
    }
    const { data, error } = await sb
      .from("growth_photos")
      .upsert(
        {
          family_id: family.id,
          child_id: childId,
          local_id: localId,
          storage_path: path,
          tag,
          memo,
          uploaded_by: uploadedBy,
        },
        { onConflict: "family_id,local_id" }
      )
      .select("*")
      .single();
    if (error) {
      console.error("[uploadPhoto db]", error);
      throw new StoreError(`사진 기록을 저장하지 못했어요: ${error.message}`, 500);
    }
    const { data: signed } = await sb.storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600);
    return { ...(data as PhotoRow), url: signed?.signedUrl || "" };
  }

  const state = mem();
  const childId =
    state.children.find((c) => c.family_id === family.id && c.client_id === childClientId)?.id ?? null;
  const path = `memory/${family.id}/${childClientId}/${localId}.${ext}`;
  state.photoData.set(path, dataUrl);
  let row = state.photos.find((p) => p.family_id === family.id && p.local_id === localId);
  if (row) {
    row.storage_path = path;
    row.tag = tag;
    row.memo = memo;
    row.uploaded_by = uploadedBy;
    row.updated_at = nowIso();
  } else {
    row = {
      id: randomUUID(),
      family_id: family.id,
      child_id: childId,
      local_id: localId,
      storage_path: path,
      tag,
      memo,
      uploaded_by: uploadedBy,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    state.photos.push(row);
  }
  return { ...row, url: dataUrl };
}

export async function deletePhoto(code: string, localIdInput: string): Promise<void> {
  const localId = cleanText(localIdInput, 80, "");
  if (!localId) throw new StoreError("삭제할 사진 ID가 없어요.", 400);
  const family = await findFamilyId(code);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const { data: row } = await sb
      .from("growth_photos")
      .select("*")
      .eq("family_id", family.id)
      .eq("local_id", localId)
      .maybeSingle();
    if (row?.storage_path) {
      await sb.storage.from(PHOTO_BUCKET).remove([row.storage_path as string]);
    }
    const { error } = await sb
      .from("growth_photos")
      .delete()
      .eq("family_id", family.id)
      .eq("local_id", localId);
    if (error) throw new StoreError(`사진을 삭제하지 못했어요: ${error.message}`, 500);
    return;
  }
  const state = mem();
  const removed = state.photos.filter(
    (p) => p.family_id === family.id && p.local_id === localId
  );
  removed.forEach((p) => state.photoData.delete(p.storage_path));
  state.photos = state.photos.filter(
    (p) => !(p.family_id === family.id && p.local_id === localId)
  );
}

/* ============================================================
   엄마 커뮤니티
   ============================================================ */
export async function createPost(input: {
  code: string;
  category?: string;
  authorName?: string;
  authorInit?: string;
  authorTone?: string;
  meta?: string;
  text: string;
}): Promise<PostRow> {
  const text = cleanText(input.text, 400, "");
  if (!text) throw new StoreError("내용을 한 줄 적어 주세요.", 400);
  const category = POST_CATEGORIES.includes(String(input.category)) ? String(input.category) : "talk";
  const authorName = cleanText(input.authorName, 24, "애기어때맘");
  const authorInit = cleanText(input.authorInit, 2, authorName.slice(0, 1) || "쑥");
  const authorTone = ["peach", "stone", "sage"].includes(String(input.authorTone))
    ? String(input.authorTone)
    : "sage";
  const meta = cleanText(input.meta, 24, "");
  const family = await findFamilyId(input.code);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const { data, error } = await sb
      .from("community_posts")
      .insert({
        family_id: family.id,
        category,
        author_name: authorName,
        author_init: authorInit,
        author_tone: authorTone,
        meta,
        text,
      })
      .select("*")
      .single();
    if (error) {
      console.error("[createPost]", error);
      throw new StoreError(`글을 저장하지 못했어요: ${error.message}`, 500);
    }
    return data as PostRow;
  }

  const state = mem();
  const post: PostRow = {
    id: randomUUID(),
    family_id: family.id,
    category,
    author_name: authorName,
    author_init: authorInit,
    author_tone: authorTone,
    meta,
    text,
    likes: 0,
    liked_by: [],
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  state.posts.push(post);
  return post;
}

export async function createComment(input: {
  postId: string;
  code: string;
  authorName?: string;
  authorInit?: string;
  authorTone?: string;
  text: string;
}): Promise<CommentRow> {
  const text = cleanText(input.text, 120, "");
  if (!text) throw new StoreError("댓글을 한 줄 적어 주세요.", 400);
  const postId = cleanText(input.postId, 64, "");
  if (!postId) throw new StoreError("게시글을 찾지 못했어요.", 400);
  const authorName = cleanText(input.authorName, 24, "애기어때맘");
  const authorInit = cleanText(input.authorInit, 2, authorName.slice(0, 1) || "쑥");
  const authorTone = ["peach", "stone", "sage"].includes(String(input.authorTone))
    ? String(input.authorTone)
    : "sage";
  const family = await findFamilyId(input.code);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);
    const { data: post } = await sb.from("community_posts").select("id").eq("id", postId).maybeSingle();
    if (!post) throw new StoreError("게시글을 찾지 못했어요.", 404);
    const { data, error } = await sb
      .from("community_comments")
      .insert({
        post_id: postId,
        family_id: family.id,
        author_name: authorName,
        author_init: authorInit,
        author_tone: authorTone,
        text,
      })
      .select("*")
      .single();
    if (error) {
      console.error("[createComment]", error);
      throw new StoreError(`댓글을 저장하지 못했어요: ${error.message}`, 500);
    }
    return data as CommentRow;
  }

  const state = mem();
  const post = state.posts.find((p) => p.id === postId);
  if (!post) throw new StoreError("게시글을 찾지 못했어요.", 404);
  const comment: CommentRow = {
    id: randomUUID(),
    post_id: postId,
    family_id: family.id,
    author_name: authorName,
    author_init: authorInit,
    author_tone: authorTone,
    text,
    created_at: nowIso(),
  };
  state.comments.push(comment);
  return comment;
}

export async function toggleLike(input: {
  postId: string;
  memberKey: string;
  liked: boolean;
}): Promise<{ ok: boolean; post?: PostRow }> {
  const postId = cleanText(input.postId, 64, "");
  const memberKey = cleanText(input.memberKey, 64, "");
  if (!postId || !memberKey) return { ok: false };
  const liked = Boolean(input.liked);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) return { ok: false };
    const { data: post } = await sb.from("community_posts").select("*").eq("id", postId).maybeSingle();
    if (!post) return { ok: false };
    const existing = new Set<string>((post.liked_by as string[]) || []);
    if (liked) existing.add(memberKey);
    else existing.delete(memberKey);
    const likedBy = Array.from(existing);
    const { data, error } = await sb
      .from("community_posts")
      .update({ likes: likedBy.length, liked_by: likedBy })
      .eq("id", postId)
      .select("*")
      .single();
    if (error) {
      console.error("[toggleLike]", error);
      return { ok: false };
    }
    return { ok: true, post: data as PostRow };
  }
  const state = mem();
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return { ok: false };
  const existing = new Set<string>(post.liked_by || []);
  if (liked) existing.add(memberKey);
  else existing.delete(memberKey);
  post.liked_by = Array.from(existing);
  post.likes = post.liked_by.length;
  post.updated_at = nowIso();
  return { ok: true, post };
}

/* ============================================================
   🧹 내 아이로 재설정 — 가족 공간에 동기화된 기록 전부 비우기
   수유·수면·기저귀·병원·이유식 로그(care_logs) · 예방접종(vaccinations) ·
   성장컷 사진(growth_photos + storage)을 가족 단위로 0건으로 만든다.
   아이 프로필(children)과 커뮤니티 글은 남긴다.
   ============================================================ */
export interface ResetRecordsResult {
  storage: StorageMode;
  logs: number;
  vaccinations: number;
  photos: number;
}

export async function resetFamilyRecords(codeInput: string): Promise<ResetRecordsResult> {
  const family = await findFamilyId(codeInput);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new StoreError("Supabase 연결을 확인해 주세요.", 500);

    const { data: photoRows, error: photoReadError } = await sb
      .from("growth_photos")
      .select("storage_path")
      .eq("family_id", family.id);
    if (photoReadError) {
      throw new StoreError(`사진 목록을 불러오지 못했어요: ${photoReadError.message}`, 500);
    }
    const paths = ((photoRows || []) as { storage_path?: string | null }[])
      .map((row) => row.storage_path)
      .filter((p): p is string => typeof p === "string" && p.length > 0);
    if (paths.length) {
      const { error: removeError } = await sb.storage.from(PHOTO_BUCKET).remove(paths);
      if (removeError) console.error("[resetFamilyRecords storage]", removeError);
    }

    const logsRes = await sb.from("care_logs").delete({ count: "exact" }).eq("family_id", family.id);
    if (logsRes.error) throw new StoreError(`기록을 비우지 못했어요: ${logsRes.error.message}`, 500);
    const vaxRes = await sb.from("vaccinations").delete({ count: "exact" }).eq("family_id", family.id);
    if (vaxRes.error) throw new StoreError(`예방접종 기록을 비우지 못했어요: ${vaxRes.error.message}`, 500);
    const photoRes = await sb.from("growth_photos").delete({ count: "exact" }).eq("family_id", family.id);
    if (photoRes.error) throw new StoreError(`사진 기록을 비우지 못했어요: ${photoRes.error.message}`, 500);

    return {
      storage: "supabase",
      logs: logsRes.count || 0,
      vaccinations: vaxRes.count || 0,
      photos: photoRes.count || 0,
    };
  }

  const state = mem();
  const logsBefore = state.logs.length;
  const vaxBefore = state.vax.length;
  const photosBefore = state.photos.length;
  state.logs = state.logs.filter((l) => l.family_id !== family.id);
  state.vax = state.vax.filter((v) => v.family_id !== family.id);
  state.photos
    .filter((p) => p.family_id === family.id)
    .forEach((p) => state.photoData.delete(p.storage_path));
  state.photos = state.photos.filter((p) => p.family_id !== family.id);
  return {
    storage: "memory",
    logs: logsBefore - state.logs.length,
    vaccinations: vaxBefore - state.vax.length,
    photos: photosBefore - state.photos.length,
  };
}
