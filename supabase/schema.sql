-- ============================================================
-- 쑥쑥이 (ssukssuki-web) — Supabase 1회 세팅 SQL
-- Supabase Dashboard > SQL Editor 에 전체 붙여넣고 RUN 하세요.
-- ============================================================

create extension if not exists "pgcrypto";

-- 0) updated_at 자동 갱신 함수
create or replace function public.ssukssuki_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1) 가족 공간 + 6자리 초대 코드
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique check (invite_code ~ '^[0-9]{6}$'),
  name text not null default '우리 가족',
  created_at timestamptz not null default now()
);

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  role text not null default '엄마',
  display_name text not null default '엄마',
  member_key text,
  created_at timestamptz not null default now()
);
create index if not exists family_members_family_idx on public.family_members(family_id);
create index if not exists family_members_member_key_idx on public.family_members(member_key);

-- 2) 아이 (연년생 다자녀)
create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  client_id text not null default 'main',
  name text not null,
  birth_date date,
  stage text not null default 'newborn' check (stage in ('newborn', 'solids', 'toddler')),
  stage_days integer not null default 42,
  avatar_emoji text not null default '🌙',
  color text not null default '#5B6E58',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, client_id)
);
create index if not exists children_family_idx on public.children(family_id);

-- 3) 수유·수면·배변·이유식·체온·병원 기록
create table if not exists public.care_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  local_id text,
  category text not null check (category in ('feed', 'sleep', 'diaper', 'food', 'temp', 'hospital')),
  payload jsonb not null default '{}'::jsonb,
  recorded_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, local_id)
);
create index if not exists care_logs_family_idx on public.care_logs(family_id, created_at desc);
create index if not exists care_logs_child_idx on public.care_logs(child_id, created_at desc);
create index if not exists care_logs_category_idx on public.care_logs(category);

-- 4) 질병관리청 국가필수예방접종 37종 완료/접종일
create table if not exists public.vaccinations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  dose_id text not null,
  vaccinated_date date not null,
  updated_at timestamptz not null default now(),
  unique (family_id, child_id, dose_id)
);
create index if not exists vaccinations_family_idx on public.vaccinations(family_id);

-- 5) 성장컷 (growth-photos 비공개 버킷 + 서명 URL)
create table if not exists public.growth_photos (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  local_id text,
  storage_path text not null,
  tag text not null default 'smile',
  memo text not null default '',
  uploaded_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, local_id)
);
create index if not exists growth_photos_family_idx on public.growth_photos(family_id, created_at desc);

-- 6) 엄마 커뮤니티 — 실글쓰기·공감·댓글
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid references public.families(id) on delete set null,
  category text not null default 'talk' check (category in ('talk', 'qa', 'review')),
  author_name text not null default '쑥쑥이맘',
  author_init text not null default '쑥',
  author_tone text not null default 'sage',
  meta text not null default '',
  text text not null,
  likes integer not null default 0,
  liked_by text[] not null default array[]::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_posts_created_idx on public.community_posts(created_at desc);

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  family_id uuid references public.families(id) on delete set null,
  author_name text not null default '쑥쑥이맘',
  author_init text not null default '쑥',
  author_tone text not null default 'sage',
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists community_comments_post_idx on public.community_comments(post_id, created_at);

-- 7) updated_at 트리거
drop trigger if exists trg_children_updated on public.children;
create trigger trg_children_updated before update on public.children
for each row execute function public.ssukssuki_touch_updated_at();

drop trigger if exists trg_care_logs_updated on public.care_logs;
create trigger trg_care_logs_updated before update on public.care_logs
for each row execute function public.ssukssuki_touch_updated_at();

drop trigger if exists trg_vaccinations_updated on public.vaccinations;
create trigger trg_vaccinations_updated before update on public.vaccinations
for each row execute function public.ssukssuki_touch_updated_at();

drop trigger if exists trg_growth_photos_updated on public.growth_photos;
create trigger trg_growth_photos_updated before update on public.growth_photos
for each row execute function public.ssukssuki_touch_updated_at();

drop trigger if exists trg_community_posts_updated on public.community_posts;
create trigger trg_community_posts_updated before update on public.community_posts
for each row execute function public.ssukssuki_touch_updated_at();

-- 8) 행 수준 보안: 서버(service_role 키)만 접근, 브라우저(anon) 정책은 열지 않음
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.children enable row level security;
alter table public.care_logs enable row level security;
alter table public.vaccinations enable row level security;
alter table public.growth_photos enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;

-- 9) 비공개 성장컷 버킷 (growth-photos) — 서버가 발급한 서명 URL로만 열람
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'growth-photos',
  'growth-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

-- 10) service_role 권한 (지난번 permission denied 오류 방지용으로 미리 부여)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant usage on schema storage to service_role;
grant all privileges on all tables in schema storage to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on routines to service_role;
