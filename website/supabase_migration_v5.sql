-- =====================================================================
-- ArabPatch PS4/PS5 — Safe Migration v5 (Idempotent)
-- 1. يصلح صلاحية service_role على ai_api_keys (حل خطأ 42501 / 403)
-- 2. ينشئ جدول ai_chat_logs لسجل محادثات الزوار بحد أقصى للأطوال وRLS صارم
-- لا يحذف أي بيانات أو حسابات حالية.
-- نفّذه مرة واحدة في: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. التأكد من دالة is_admin() ومنح service_role صلاحية الوصول الكاملة على ai_api_keys
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

grant all on public.ai_api_keys to service_role;
revoke all on public.ai_api_keys from anon;
grant select, insert, update, delete on public.ai_api_keys to authenticated;

-- 2. جدول سجل محادثات الزوار (ai_chat_logs) بحماية المساحة المجانية (حد أقصى 500 / 1200 حرف)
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

-- RLS صارم: فقط المشرف admin يقرأ ويحذف؛ الـ Worker يسجّل عبر service_role؛ يُمنع anon والأعضاء العاديون تماماً
drop policy if exists "Admin only reads ai_chat_logs" on public.ai_chat_logs;
create policy "Admin only reads ai_chat_logs"
  on public.ai_chat_logs for select
  using (public.is_admin());

drop policy if exists "Admin only deletes ai_chat_logs" on public.ai_chat_logs;
create policy "Admin only deletes ai_chat_logs"
  on public.ai_chat_logs for delete
  using (public.is_admin());

revoke all on public.ai_chat_logs from anon;
grant select, delete on public.ai_chat_logs to authenticated;
grant all on public.ai_chat_logs to service_role;
