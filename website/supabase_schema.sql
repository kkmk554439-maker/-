-- =====================================================================
-- ArabPatch PS4/PS5 — Supabase Schema v2 (Safe / Idempotent)
-- يعمل سواء على قاعدة جديدة أو فوق القاعدة الحالية بدون حذف أي بيانات.
-- نفّذه داخل: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. جدول الملفات الشخصية (Profiles)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  role text not null default 'member' check (role in ('member', 'admin')),
  is_banned boolean not null default false,
  ban_reason text default '',
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists is_banned boolean not null default false;
alter table public.profiles add column if not exists ban_reason text default '';

-- دوال مساعدة آمنة لمنع تكرار الاستعلامات وتجنب recursion في RLS
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_not_banned()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and coalesce(is_banned, false) = false
  );
$$;

create or replace function public.is_chat_enabled()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select chat_enabled from public.site_settings where id = 1), true);
$$;

alter table public.profiles enable row level security;

drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
  on public.profiles for select using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'member' and is_banned = false);

drop policy if exists "Users can update own display_name" on public.profiles;
drop policy if exists "Users update own name or admin updates profiles" on public.profiles;
create policy "Users update own name or admin updates profiles"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = id
      and role = (select role from public.profiles where id = auth.uid())
      and is_banned = (select is_banned from public.profiles where id = auth.uid())
    )
  );

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, role, is_banned)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)),
    'member',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. جدول الألعاب والباتشات (Games)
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
  story_ar text default '',
  story_en text default '',
  install_steps_ar jsonb not null default '[]'::jsonb,
  install_steps_en jsonb not null default '[]'::jsonb,
  notes_ar text default '',
  notes_en text default '',
  download_url text default '',
  links jsonb not null default '[]'::jsonb,
  support_url text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.games add column if not exists story_ar text default '';
alter table public.games add column if not exists story_en text default '';
alter table public.games add column if not exists links jsonb not null default '[]'::jsonb;

alter table public.games enable row level security;

drop policy if exists "Public reads published games or admin reads all" on public.games;
create policy "Public reads published games or admin reads all"
  on public.games for select
  using (published = true or public.is_admin());

drop policy if exists "Admin can insert games" on public.games;
create policy "Admin can insert games"
  on public.games for insert
  with check (public.is_admin());

drop policy if exists "Admin can update games" on public.games;
create policy "Admin can update games"
  on public.games for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin can delete games" on public.games;
create policy "Admin can delete games"
  on public.games for delete
  using (public.is_admin());

-- 3. جدول الشفرات ورفع الفريمات (Game Cheats & 60FPS Patches)
create table if not exists public.game_cheats (
  id uuid primary key default gen_random_uuid(),
  game_title text not null,
  platform text not null default 'PS4' check (platform in ('PS4', 'PS5')),
  cusa text not null default '',
  game_version text not null default '01.00',
  cheat_type text not null default 'fps' check (cheat_type in ('fps', 'cheat', 'performance')),
  title_ar text not null,
  title_en text default '',
  description_ar text default '',
  description_en text default '',
  code text default '',
  file_url text default '',
  author_note text default '',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.game_cheats add column if not exists author_note text default '';
create index if not exists idx_game_cheats_platform on public.game_cheats (platform, cheat_type);
create index if not exists idx_game_cheats_cusa on public.game_cheats (cusa);

alter table public.game_cheats enable row level security;

drop policy if exists "Public reads published cheats or admin reads all" on public.game_cheats;
create policy "Public reads published cheats or admin reads all"
  on public.game_cheats for select
  using (published = true or public.is_admin());

drop policy if exists "Admin can insert cheats" on public.game_cheats;
create policy "Admin can insert cheats"
  on public.game_cheats for insert
  with check (public.is_admin());

drop policy if exists "Admin can update cheats" on public.game_cheats;
create policy "Admin can update cheats"
  on public.game_cheats for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin can delete cheats" on public.game_cheats;
create policy "Admin can delete cheats"
  on public.game_cheats for delete
  using (public.is_admin());

-- 4. جدول إعدادات الموقع (Site Settings)
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  site_name_ar text not null default 'عرب باتش',
  site_name_en text not null default 'ArabPatch',
  logo_url text default '',
  hero_badge_ar text default 'باتشات تعريب فقط (.pkg) • PS4 & PS5',
  hero_badge_en text default 'Localization Patches Only (.pkg) • PS4 & PS5',
  hero_title_ar text default 'سوف تتعلم وتستمتع بلغتك المفضلة العربية',
  hero_title_en text default 'Learn & Enjoy Every Game in Arabic',
  hero_subtitle_ar text default 'عِش تفاصيل كل قصة بلغتك الأم — مكتبة مجانية لتعريبات PS4 وPS5 وشفرات رفع الفريمات مع مجتمع متعاون.',
  hero_subtitle_en text default 'Live every story in your native language — free PS4 & PS5 Arabic patches, 60FPS cheats, and community chat.',
  support_url text default '',
  whatsapp_url text default '',
  discord_url text default '',
  github_url text default '',
  chat_enabled boolean not null default true,
  ads_enabled boolean not null default false,
  ad_banner_image text default '',
  ad_banner_url text default '',
  ad_code text default '',
  updated_at timestamptz not null default now()
);

alter table public.site_settings add column if not exists logo_url text default '';
alter table public.site_settings add column if not exists hero_badge_ar text default 'باتشات تعريب فقط (.pkg) • PS4 & PS5';
alter table public.site_settings add column if not exists hero_badge_en text default 'Localization Patches Only (.pkg) • PS4 & PS5';
alter table public.site_settings add column if not exists hero_title_ar text default 'سوف تتعلم وتستمتع بلغتك المفضلة العربية';
alter table public.site_settings add column if not exists hero_title_en text default 'Learn & Enjoy Every Game in Arabic';
alter table public.site_settings add column if not exists hero_subtitle_ar text default 'عِش تفاصيل كل قصة بلغتك الأم — مكتبة مجانية لتعريبات PS4 وPS5 وشفرات رفع الفريمات مع مجتمع متعاون.';
alter table public.site_settings add column if not exists hero_subtitle_en text default 'Live every story in your native language — free PS4 & PS5 Arabic patches, 60FPS cheats, and community chat.';
alter table public.site_settings add column if not exists whatsapp_url text default '';
alter table public.site_settings add column if not exists chat_enabled boolean not null default true;
alter table public.site_settings add column if not exists ads_enabled boolean not null default false;
alter table public.site_settings add column if not exists ad_banner_image text default '';
alter table public.site_settings add column if not exists ad_banner_url text default '';
alter table public.site_settings add column if not exists ad_code text default '';

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "Site settings readable by everyone" on public.site_settings;
create policy "Site settings readable by everyone"
  on public.site_settings for select using (true);

drop policy if exists "Admin can insert site settings" on public.site_settings;
create policy "Admin can insert site settings"
  on public.site_settings for insert
  with check (public.is_admin());

drop policy if exists "Admin can update site settings" on public.site_settings;
create policy "Admin can update site settings"
  on public.site_settings for update
  using (public.is_admin())
  with check (public.is_admin());

-- 5. جدول الشات العام المباشر (Chat Messages) — يمنع المحظورين ويحترم chat_enabled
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
  on public.chat_messages for insert
  with check (
    auth.uid() = user_id
    and public.is_not_banned()
    and (public.is_chat_enabled() or public.is_admin())
  );

drop policy if exists "Owner or admin can delete chat messages" on public.chat_messages;
create policy "Owner or admin can delete chat messages"
  on public.chat_messages for delete
  using (auth.uid() = user_id or public.is_admin());

-- 6. جدول تعليقات الألعاب / الباتشات (Game Comments) — يمنع المحظورين على مستوى RLS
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
  on public.game_comments for insert
  with check (auth.uid() = user_id and public.is_not_banned());

drop policy if exists "Owner or admin can delete game comments" on public.game_comments;
create policy "Owner or admin can delete game comments"
  on public.game_comments for delete
  using (auth.uid() = user_id or public.is_admin());

-- 7. جدول إحصائيات الزوار الحقيقيين (Site Visits)
create table if not exists public.site_visits (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  page text not null default '/',
  created_at timestamptz not null default now()
);

create index if not exists idx_site_visits_created_at on public.site_visits (created_at desc);

alter table public.site_visits enable row level security;

drop policy if exists "Anyone can record a visit" on public.site_visits;
create policy "Anyone can record a visit"
  on public.site_visits for insert
  with check (char_length(visitor_id) between 4 and 80);

drop policy if exists "Admin can read visits" on public.site_visits;
create policy "Admin can read visits"
  on public.site_visits for select
  using (public.is_admin());

-- 8. تفعيل Realtime
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_comments') then
    alter publication supabase_realtime add table public.game_comments;
  end if;
end $$;

-- 9. الصلاحيات (Grants)
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.games, public.game_cheats, public.site_settings, public.chat_messages, public.game_comments to anon;
grant select, insert, update, delete on public.profiles, public.games, public.game_cheats, public.site_settings, public.chat_messages, public.game_comments to authenticated;
grant insert on public.site_visits to anon, authenticated;
grant select on public.site_visits to authenticated;

-- 10. جدول مفاتيح الذكاء الاصطناعي والتبديل التلقائي (Admin Only RLS)
create table if not exists public.ai_api_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(trim(label)) between 1 and 80),
  provider text not null default 'gemini' check (provider in ('gemini', 'groq', 'openrouter')),
  api_key text not null check (char_length(trim(api_key)) >= 8),
  priority integer not null default 1 check (priority >= 1),
  daily_limit integer not null default 200 check (daily_limit >= 1),
  requests_today integer not null default 0 check (requests_today >= 0),
  last_reset_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'rate_limited', 'invalid', 'disabled')),
  cooldown_until timestamptz,
  last_error text default '',
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.ai_api_keys enable row level security;
revoke all on public.ai_api_keys from anon;
grant select, insert, update, delete on public.ai_api_keys to authenticated;
grant all on public.ai_api_keys to service_role;

-- 11. جدول سجل محادثات الزوار (Admin Read/Delete Only + Worker service_role Insert)
create table if not exists public.ai_chat_logs (
  id uuid primary key default gen_random_uuid(),
  session_id text not null default 'anon' check (char_length(session_id) <= 80),
  visitor_message text not null check (char_length(visitor_message) between 1 and 500),
  assistant_reply text not null default '' check (char_length(assistant_reply) <= 1200),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_chat_logs_created_at on public.ai_chat_logs (created_at desc);
alter table public.ai_chat_logs enable row level security;
revoke all on public.ai_chat_logs from anon;
grant select, delete on public.ai_chat_logs to authenticated;
grant all on public.ai_chat_logs to service_role;

-- لمنح نفسك صلاحية المشرف (Admin) بعد التسجيل:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'your-email@example.com');
