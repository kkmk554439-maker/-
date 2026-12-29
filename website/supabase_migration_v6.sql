-- ArabPatch migration v6 (additive only, safe to re-run)
-- Adds optional download-detail fields. Run manually in Supabase SQL editor.
-- Nothing is deleted or altered in existing rows.
alter table public.games add column if not exists translator text;
alter table public.games add column if not exists source text;
alter table public.games add column if not exists file_name text;
alter table public.games add column if not exists firmware_required text;
alter table public.games add column if not exists link_last_checked_at timestamptz;
alter table public.games add column if not exists compatibility_notes text;
