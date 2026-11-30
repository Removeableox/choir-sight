-- Paste into Supabase SQL editor if sync returns 42501 permission denied.
-- Does NOT loosen RLS — only grants table privileges to the authenticated role.

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.progress to authenticated;
grant select, insert, update, delete on table public.attempts to authenticated;
