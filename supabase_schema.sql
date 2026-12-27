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
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'member');

drop policy if exists "Users can update own display_name" on public.profiles;
create policy "Users can update own display_name"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

-- إنشاء profile تلقائياً عند تسجيل أي مستخدم جديد
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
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

-- 2. جدول الشات العام المباشر (Chat Messages)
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
  on public.chat_messages for select
  using (true);

drop policy if exists "Authenticated users can send chat messages" on public.chat_messages;
create policy "Authenticated users can send chat messages"
  on public.chat_messages for insert
  with check (auth.uid() = user_id);

drop policy if exists "Owner or admin can delete chat messages" on public.chat_messages;
create policy "Owner or admin can delete chat messages"
  on public.chat_messages for delete
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- 3. جدول تعليقات الألعاب / الباتشات (Game Comments)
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
  on public.game_comments for select
  using (true);

drop policy if exists "Authenticated users can add game comments" on public.game_comments;
create policy "Authenticated users can add game comments"
  on public.game_comments for insert
  with check (auth.uid() = user_id);

drop policy if exists "Owner or admin can delete game comments" on public.game_comments;
create policy "Owner or admin can delete game comments"
  on public.game_comments for delete
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- 4. تفعيل التحديث الفوري (Realtime) للشات والتعليقات
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_comments'
  ) then
    alter publication supabase_realtime add table public.game_comments;
  end if;
end $$;

-- لمنح نفسك صلاحية المشرف (Admin) بعد التسجيل، نفّذ السطر التالي بعد استبدال البريد:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'your-email@example.com');
