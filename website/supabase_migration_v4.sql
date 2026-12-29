-- =====================================================================
-- ArabPatch PS4/PS5 — Safe Migration v4 (Idempotent)
-- يضيف: site_requests (طلبات التعريب وبلاغات الروابط) + game_feedback (تصويت شغّال / فيها مشكلة)
-- لا يحذف أي بيانات أو حسابات أو ألعاب حالية.
-- نفّذه مرة واحدة في: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. التأكد من الدوال المساعدة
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

-- 2. جدول طلبات التعريب وبلاغات الروابط المعطلة (site_requests)
create table if not exists public.site_requests (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'request' check (type in ('request', 'broken_link')),
  game_title text not null check (char_length(trim(game_title)) between 1 and 140),
  platform text not null default 'PS4' check (platform in ('PS4', 'PS5', 'BOTH')),
  cusa text default '',
  message text default '' check (char_length(coalesce(message, '')) <= 1000),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists idx_site_requests_status on public.site_requests (status, created_at desc);

alter table public.site_requests enable row level security;

-- الجميع (زوار وأعضاء) يستطيعون الإرسال فقط؛ المشرف admin فقط يقرأ ويعدّل ويحذف
drop policy if exists "Anyone can insert site_requests" on public.site_requests;
create policy "Anyone can insert site_requests"
  on public.site_requests for insert
  with check (char_length(trim(game_title)) between 1 and 140);

drop policy if exists "Admin reads site_requests" on public.site_requests;
create policy "Admin reads site_requests"
  on public.site_requests for select
  using (public.is_admin());

drop policy if exists "Admin updates site_requests" on public.site_requests;
create policy "Admin updates site_requests"
  on public.site_requests for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin deletes site_requests" on public.site_requests;
create policy "Admin deletes site_requests"
  on public.site_requests for delete
  using (public.is_admin());

grant insert on public.site_requests to anon, authenticated;
grant select, update, delete on public.site_requests to authenticated;

-- 3. جدول مؤشر ثقة الباتش (game_feedback)
create table if not exists public.game_feedback (
  id uuid primary key default gen_random_uuid(),
  game_id text not null check (char_length(trim(game_id)) between 1 and 80),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote text not null check (vote in ('works', 'issue')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_id, user_id)
);

create index if not exists idx_game_feedback_game on public.game_feedback (game_id, vote);

alter table public.game_feedback enable row level security;

drop policy if exists "Everyone reads game_feedback" on public.game_feedback;
create policy "Everyone reads game_feedback"
  on public.game_feedback for select
  using (true);

drop policy if exists "Active members can insert own feedback" on public.game_feedback;
create policy "Active members can insert own feedback"
  on public.game_feedback for insert
  with check (auth.uid() = user_id and public.is_not_banned());

drop policy if exists "Active members can update own feedback" on public.game_feedback;
create policy "Active members can update own feedback"
  on public.game_feedback for update
  using (auth.uid() = user_id and public.is_not_banned())
  with check (auth.uid() = user_id and public.is_not_banned());

drop policy if exists "Owner or admin deletes feedback" on public.game_feedback;
create policy "Owner or admin deletes feedback"
  on public.game_feedback for delete
  using (auth.uid() = user_id or public.is_admin());

grant select on public.game_feedback to anon, authenticated;
grant insert, update, delete on public.game_feedback to authenticated;
