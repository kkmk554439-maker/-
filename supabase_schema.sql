-- =====================================================================
-- ArabPatch PS4 — Supabase Schema (Free Tier)
-- نفّذ هذا الملف كاملاً داخل: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. جدول الملفات الشخصية (Profiles)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
  on public.profiles for select using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'member');

drop policy if exists "Users can update own display_name" on public.profiles;
create policy "Users can update own display_name"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)),
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. جدول الألعاب والباتشات (Games) — الجميع يقرؤون المنشور فقط، وadmin فقط يتحكم بالكامل
create table if not exists public.games (
  id text primary key check (char_length(id) between 1 and 80),
  title text not null,
  platform text not null default 'PS4',
  cusa text not null default '',
  region text not null default 'USA' check (region in ('USA', 'EUR', 'JPN', 'ALL')),
  game_version text not null default '01.00',
  patch_version text not null default 'v1.0',
  file_size text not null default '',
  sha256 text default '',
  status text not null default 'wip' check (status in ('completed', 'wip')),
  progress integer not null default 0 check (progress between 0 and 100),
  published boolean not null default false,
  cover text default '',
  screenshots jsonb not null default '[]'::jsonb,
  description_ar text default '',
  description_en text default '',
  install_steps_ar jsonb not null default '[]'::jsonb,
  install_steps_en jsonb not null default '[]'::jsonb,
  notes_ar text default '',
  notes_en text default '',
  download_url text default '',
  support_url text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.games enable row level security;

drop policy if exists "Public reads published games or admin reads all" on public.games;
create policy "Public reads published games or admin reads all"
  on public.games for select
  using (
    published = true
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "Admin can insert games" on public.games;
create policy "Admin can insert games"
  on public.games for insert
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "Admin can update games" on public.games;
create policy "Admin can update games"
  on public.games for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "Admin can delete games" on public.games;
create policy "Admin can delete games"
  on public.games for delete
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- 3. جدول إعدادات الموقع (Site Settings) — يقرأه الجميع ويعدّله admin فقط
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  site_name_ar text not null default 'عرب باتش PS4',
  site_name_en text not null default 'ArabPatch PS4',
  support_url text default '',
  discord_url text default '',
  github_url text default '',
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "Site settings readable by everyone" on public.site_settings;
create policy "Site settings readable by everyone"
  on public.site_settings for select using (true);

drop policy if exists "Admin can update site settings" on public.site_settings;
create policy "Admin can update site settings"
  on public.site_settings for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- 4. جدول الشات العام المباشر (Chat Messages)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_created_at on public.chat_messages (created_at desc);

alter table public.chat_messages enable row level security;

drop policy if exists "Chat messages are viewable by everyone" on public.chat_messages;
create policy "Chat messages are viewable by everyone"
  on public.chat_messages for select using (true);

drop policy if exists "Authenticated users can send chat messages" on public.chat_messages;
create policy "Authenticated users can send chat messages"
  on public.chat_messages for insert with check (auth.uid() = user_id);

drop policy if exists "Owner or admin can delete chat messages" on public.chat_messages;
create policy "Owner or admin can delete chat messages"
  on public.chat_messages for delete
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- 5. جدول تعليقات الألعاب / الباتشات (Game Comments)
create table if not exists public.game_comments (
  id uuid primary key default gen_random_uuid(),
  game_id text not null check (char_length(game_id) between 1 and 80),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  tag text check (tag in ('works', 'issue') or tag is null),
  created_at timestamptz not null default now()
);

create index if not exists idx_game_comments_game_id on public.game_comments (game_id, created_at desc);

alter table public.game_comments enable row level security;

drop policy if exists "Game comments are viewable by everyone" on public.game_comments;
create policy "Game comments are viewable by everyone"
  on public.game_comments for select using (true);

drop policy if exists "Authenticated users can add game comments" on public.game_comments;
create policy "Authenticated users can add game comments"
  on public.game_comments for insert with check (auth.uid() = user_id);

drop policy if exists "Owner or admin can delete game comments" on public.game_comments;
create policy "Owner or admin can delete game comments"
  on public.game_comments for delete
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- 6. تفعيل التحديث الفوري (Realtime)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_comments') then
    alter publication supabase_realtime add table public.game_comments;
  end if;
end $$;

-- لمنح نفسك صلاحية المشرف (Admin) بعد التسجيل:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'your-email@example.com');
