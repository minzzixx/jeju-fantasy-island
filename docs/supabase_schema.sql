-- 환상의 섬, 제주 — Supabase 데이터 구조 + 접근 규칙(RLS)
-- 비밀번호는 Supabase Auth(auth.users)가 bcrypt 해시로 저장합니다. 이 SQL의 표에는 비밀번호가 없습니다.

-- (새 프로젝트의 기본 템플릿 profiles 표와 트리거가 있으면 먼저 지움. 데이터가 없을 때만 실행!)
drop table if exists public.profiles cascade;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9]{4,12}$'),
  nickname text not null default '' check (char_length(nickname) <= 6),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.island_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  awake_count int not null default 0,
  score int not null default 0,
  island jsonb not null default '{}'::jsonb,
  village jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.course_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  age int, stamina text, start_area text, weather text,
  picks text[] not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  oreum_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, oreum_id)
);
create table if not exists public.oreums (
  id text primary key,
  name text not null,
  minutes int, min_age int,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.app_notices (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- 가입하면 profiles 행을 자동으로 만듦 (아이디·닉네임은 가입 때 메타데이터로 받음)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, nickname)
  values (new.id, lower(coalesce(new.raw_user_meta_data->>'username', '')), left(coalesce(new.raw_user_meta_data->>'nickname', ''), 6));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- 관리자 확인 (관리자 여부는 화면에서 못 바꾸고, Supabase 화면에서만 지정)
create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- 접근 규칙 켜기: 규칙을 켜지 않으면 누구나 읽고 고칠 수 있음
alter table public.profiles enable row level security;
alter table public.island_progress enable row level security;
alter table public.course_history enable row level security;
alter table public.favorites enable row level security;
alter table public.oreums enable row level security;
alter table public.app_notices enable row level security;

create policy "profiles: own select" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles: own update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "progress: own" on public.island_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "course: own" on public.course_history for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "favorites: own" on public.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "oreums: public read" on public.oreums for select to anon, authenticated using (true);
create policy "oreums: admin write" on public.oreums for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "notices: published read" on public.app_notices for select to anon, authenticated using (published or public.is_admin());
create policy "notices: admin write" on public.app_notices for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 권한: 로그인 안 한 사람(anon)은 오름·공지 읽기만. 본인 닉네임 외에는 profiles를 못 고침(관리자 여부 포함)
revoke all on public.profiles, public.island_progress, public.course_history, public.favorites, public.oreums, public.app_notices from anon, authenticated;
grant select on public.oreums, public.app_notices to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (nickname) on public.profiles to authenticated;
grant select, insert, update, delete on public.island_progress, public.course_history, public.favorites to authenticated;
grant insert, update, delete on public.oreums, public.app_notices to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 가입 트리거가 profiles 행을 만들 수 있도록
grant usage on schema public to supabase_auth_admin;
grant execute on function public.handle_new_user() to supabase_auth_admin;
grant insert on public.profiles to supabase_auth_admin;

-- 기본 템플릿이 만들어 둔 가입 트리거(handle_new_profile)가 있으면 지움 (우리 트리거와 겹쳐 가입이 실패함)
do $$ declare r record; begin
  for r in select t.tgname from pg_trigger t join pg_proc p on p.oid = t.tgfoid
           where t.tgrelid = 'auth.users'::regclass and not t.tgisinternal and p.proname = 'handle_new_profile' loop
    execute format('drop trigger %I on auth.users', r.tgname);
  end loop;
end $$;
