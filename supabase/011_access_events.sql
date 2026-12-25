-- Realtime checks SELECT against the new row after revocation. Keep that
-- policy independent of sd_owner(), and never publish a full old record.
begin;
alter table public.sd_access_requests replica identity default;
grant select (user_id, status) on public.sd_access_requests to authenticated;
create policy sd_read_own_access_status on public.sd_access_requests
 for select to authenticated using (user_id = (select auth.uid()));
alter publication supabase_realtime add table public.sd_access_requests;
commit;
