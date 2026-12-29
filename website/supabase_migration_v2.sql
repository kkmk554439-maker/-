-- =====================================================================
-- ArabPatch PS4/PS5 — Safe Migration v2 (Idempotent)
-- يعمل بأمان فوق قاعدة البيانات الحالية دون حذف أي حساب أو لعبة أو تعليق.
-- نفّذه مرة واحدة في: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. أعمدة الحظر وسببه في جدول profiles
alter table public.profiles add column if not exists is_banned boolean not null default false;
alter table public.profiles add column if not exists ban_reason text default '';

-- 2. أعمدة القصة وروابط التحميل المنظمة في جدول games
alter table public.games add column if not exists story_ar text default '';
alter table public.games add column if not exists story_en text default '';
alter table public.games add column if not exists links jsonb not null default '[]'::jsonb;

-- 3. أعمدة الهيرو التحفيزي والتحكم في الشات والإعلانات في site_settings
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

-- 4. دوال الأمان المساعدة لسياسات RLS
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

-- 5. جدول الشفرات ورفع الفريمات (إن لم يكن موجوداً) + ملاحظة المطوّر
create table if not exists public.game_cheats (
  id uuid primary key default gen_random_uuid(),
  game_title text not null,
  platform text not null default 'PS4' check (platform in ('PS4', 'PS5')),
  cusa text not null default '',
  game_version text not null default '01.00',
  cheat_type text not null default 'fps' check (cheat_type in ('fps', 'cheat', 'performance', 'other')),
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

-- 6. فرض الحظر ومنع الكتابة عند إيقاف الشات على مستوى قاعدة البيانات (RLS)
drop policy if exists "Authenticated users can send chat messages" on public.chat_messages;
create policy "Authenticated users can send chat messages"
  on public.chat_messages for insert
  with check (
    auth.uid() = user_id
    and public.is_not_banned()
    and (public.is_chat_enabled() or public.is_admin())
  );

drop policy if exists "Authenticated users can add game comments" on public.game_comments;
create policy "Authenticated users can add game comments"
  on public.game_comments for insert
  with check (auth.uid() = user_id and public.is_not_banned());

-- 7. منع العضو العادي من تغيير رتبته أو فك حظره بنفسه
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

-- 8. تفعيل Realtime للجداول المطلوبة بأمان
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_comments') then
    alter publication supabase_realtime add table public.game_comments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_cheats') then
    alter publication supabase_realtime add table public.game_cheats;
  end if;
end $$;

-- 9. تحديث صلاحيات الأدوار
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.games, public.game_cheats, public.site_settings, public.chat_messages, public.game_comments to anon;
grant select, insert, update, delete on public.profiles, public.games, public.game_cheats, public.site_settings, public.chat_messages, public.game_comments to authenticated;
