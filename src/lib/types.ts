export type StorageMode = "supabase" | "memory";

export interface FamilyRow {
  id: string;
  invite_code: string;
  name: string;
  created_at: string;
}

export interface MemberRow {
  id: string;
  family_id: string;
  role: string;
  display_name: string;
  member_key: string | null;
  created_at: string;
}

export interface ChildRow {
  id: string;
  family_id: string;
  client_id: string;
  name: string;
  birth_date: string | null;
  stage: "newborn" | "solids" | "toddler";
  stage_days: number;
  avatar_emoji: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export type CareCategory = "feed" | "sleep" | "diaper" | "food" | "temp" | "hospital";

export interface CareLogRow {
  id: string;
  family_id: string;
  child_id: string | null;
  local_id: string | null;
  category: CareCategory;
  payload: Record<string, unknown>;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

export interface VaxRow {
  id: string;
  family_id: string;
  child_id: string | null;
  dose_id: string;
  vaccinated_date: string;
  updated_at: string;
}

export interface PhotoRow {
  id: string;
  family_id: string;
  child_id: string | null;
  local_id: string | null;
  storage_path: string;
  tag: string;
  memo: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  url?: string;
}

export interface PostRow {
  id: string;
  family_id: string | null;
  category: string;
  author_name: string;
  author_init: string;
  author_tone: string;
  meta: string;
  text: string;
  likes: number;
  liked_by: string[];
  created_at: string;
  updated_at: string;
}

export interface CommentRow {
  id: string;
  post_id: string;
  family_id: string | null;
  author_name: string;
  author_init: string;
  author_tone: string;
  text: string;
  created_at: string;
}

export interface SnapshotChild {
  id: string;
  client_id: string;
  name: string;
  birth_date: string | null;
  stage: "newborn" | "solids" | "toddler";
  stage_days: number;
  avatar_emoji: string;
  color: string;
  updated_at: string;
}

export interface SnapshotLog {
  id: string;
  child_client_id: string;
  local_id: string | null;
  category: CareCategory;
  payload: Record<string, unknown>;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

export interface SnapshotVax {
  id: string;
  child_client_id: string;
  dose_id: string;
  vaccinated_date: string;
  updated_at: string;
}

export interface SnapshotPhoto {
  id: string;
  child_client_id: string;
  local_id: string | null;
  storage_path: string;
  url: string;
  tag: string;
  memo: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
}

export interface SnapshotPost {
  id: string;
  family_id: string | null;
  category: string;
  author_name: string;
  author_init: string;
  author_tone: string;
  meta: string;
  text: string;
  likes: number;
  liked_by: string[];
  created_at: string;
  updated_at?: string;
}

export interface SnapshotComment {
  id: string;
  post_id: string;
  author_name: string;
  author_init: string;
  author_tone: string;
  text: string;
  created_at: string;
}

export interface FamilySnapshot {
  family: FamilyRow;
  members: MemberRow[];
  children: SnapshotChild[];
  logs: SnapshotLog[];
  vaccinations: SnapshotVax[];
  photos: SnapshotPhoto[];
  community: {
    posts: SnapshotPost[];
    comments: SnapshotComment[];
  };
  version: string;
}

export interface ChildInput {
  clientId: string;
  name: string;
  stage?: "newborn" | "solids" | "toddler";
  stageDays?: number;
  birthDate?: string | null;
  emoji?: string;
  color?: string;
}

export interface InitialLogInput {
  localId: string;
  childClientId: string;
  category: CareCategory;
  payload: Record<string, unknown>;
  recordedBy?: string;
  createdAt?: string;
}

export interface InitialVaxInput {
  childClientId: string;
  doseId: string;
  vaccinatedDate: string;
}

export interface CreateFamilyInput {
  name: string;
  role: string;
  displayName: string;
  memberKey: string;
  children?: ChildInput[];
  logs?: InitialLogInput[];
  vaccinations?: InitialVaxInput[];
}

export interface JoinFamilyInput {
  code: string;
  role: string;
  displayName: string;
  memberKey: string;
}

export function stageFromDays(days: number): "newborn" | "solids" | "toddler" {
  if (days >= 365) return "toddler";
  if (days >= 180) return "solids";
  return "newborn";
}

export function stageDaysFor(stage: string | undefined): number {
  if (stage === "toddler") return 407;
  if (stage === "solids") return 180;
  return 42;
}

export function stageForDays(days: number | undefined): "newborn" | "solids" | "toddler" {
  if (!days) return "newborn";
  return stageFromDays(days);
}
