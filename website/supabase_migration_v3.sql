-- =====================================================================
-- ArabPatch PS4/PS5 — Safe Migration v3 (Idempotent)
-- يضيف: logo_url + جدول ai_api_keys (RLS للمشرف فقط) + Storage bucket site-assets
-- لا يحذف أي بيانات أو حسابات حالية.
-- نفّذه مرة واحدة في: Supabase Dashboard > SQL Editor > Run
-- =====================================================================

-- 1. إضافة حقل الشعار logo_url إلى site_settings
alter table public.site_settings add column if not exists logo_url text default '';

-- 2. التأكد من دالة is_admin()
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- 3. جدول مفاتيح الذكاء الاصطناعي والتبديل التلقائي (ai_api_keys)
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

create index if not exists idx_ai_api_keys_priority on public.ai_api_keys (priority asc, created_at asc);

alter table public.ai_api_keys enable row level security;

-- أمان صارم: منع الزوار والأعضاء العاديين تماماً — للمشرف admin فقط
drop policy if exists "Admin only reads ai_api_keys" on public.ai_api_keys;
create policy "Admin only reads ai_api_keys"
  on public.ai_api_keys for select
  using (public.is_admin());

drop policy if exists "Admin only inserts ai_api_keys" on public.ai_api_keys;
create policy "Admin only inserts ai_api_keys"
  on public.ai_api_keys for insert
  with check (public.is_admin());

drop policy if exists "Admin only updates ai_api_keys" on public.ai_api_keys;
create policy "Admin only updates ai_api_keys"
  on public.ai_api_keys for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin only deletes ai_api_keys" on public.ai_api_keys;
create policy "Admin only deletes ai_api_keys"
  on public.ai_api_keys for delete
  using (public.is_admin());

-- سحب أي صلاحية عن anon صراحةً
revoke all on public.ai_api_keys from anon;
grant select, insert, update, delete on public.ai_api_keys to authenticated;

-- 4. إنشاء Bucket عام باسم site-assets لشعار الموقع (PNG/JPG/WEBP بحد أقصى 2MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- سياسات التخزين: القراءة متاحة للجميع، الرفع والتعديل والحذف للمشرف admin فقط
drop policy if exists "Public reads site-assets" on storage.objects;
create policy "Public reads site-assets"
  on storage.objects for select
  using (bucket_id = 'site-assets');

drop policy if exists "Admin uploads site-assets" on storage.objects;
create policy "Admin uploads site-assets"
  on storage.objects for insert
  with check (bucket_id = 'site-assets' and public.is_admin());

drop policy if exists "Admin updates site-assets" on storage.objects;
create policy "Admin updates site-assets"
  on storage.objects for update
  using (bucket_id = 'site-assets' and public.is_admin())
  with check (bucket_id = 'site-assets' and public.is_admin());

drop policy if exists "Admin deletes site-assets" on storage.objects;
create policy "Admin deletes site-assets"
  on storage.objects for delete
  using (bucket_id = 'site-assets' and public.is_admin());
