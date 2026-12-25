begin;
create function public.sd_owner() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from auth.users u join public.re_staff s on lower(s.email)=lower(u.email)
where u.id=auth.uid() and u.email_confirmed_at is not null and s.active and s.role='owner' and (s.user_id is null or s.user_id=u.id));
$$;
revoke all on function public.sd_owner() from public,anon;
grant execute on function public.sd_owner() to authenticated;
create table public.sd_tasks(id uuid primary key default gen_random_uuid(),lead_id uuid references public.re_leads not null, stage_key text not null,due timestamptz not null,status text default 'pending',created_at timestamptz default now());
create table public.sd_outbox(id uuid primary key default gen_random_uuid(),lead_id uuid references public.re_leads not null,body text not null check(length(trim(body)) between 1 and 1500),status text default 'queued',reason text,wa_message_id text,created_at timestamptz default now());
alter table public.sd_tasks enable row level security;
alter table public.sd_outbox enable row level security;
revoke all on public.sd_tasks,public.sd_outbox from anon,authenticated;
grant select on public.re_leads to authenticated;
create policy sd_owner_read on public.re_leads for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_leads;
grant select on public.re_messages to authenticated;
create policy sd_owner_read on public.re_messages for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_messages;
grant select on public.re_staff to authenticated;
create policy sd_owner_read on public.re_staff for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_staff;
grant select on public.re_projects to authenticated;
create policy sd_owner_read on public.re_projects for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_projects;
grant select on public.re_site_visits to authenticated;
create policy sd_owner_read on public.re_site_visits for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_site_visits;
grant select on public.re_reminder_log to authenticated;
create policy sd_owner_read on public.re_reminder_log for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_reminder_log;
grant select on public.re_followup_log to authenticated;
create policy sd_owner_read on public.re_followup_log for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_followup_log;
grant select on public.sd_tasks to authenticated;
create policy sd_owner_read on public.sd_tasks for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_tasks;
grant select on public.sd_outbox to authenticated;
create policy sd_owner_read on public.sd_outbox for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_outbox;
create function public.sd_action(a jsonb) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare lid uuid:=nullif(a->>'lead_id','')::uuid; op text:=a->>'type'; st text:=a->>'status'; ph text:=regexp_replace(a->>'phone','[ ()+-]','','g'); dt timestamptz;
begin
if not public.sd_owner() then raise exception 'Owner login required'; end if;
if lid is not null then perform 1 from public.re_leads where id=lid for update; if not found then raise exception 'Unknown lead';end if;
elsif op<>'lead' then raise exception 'Select a lead';end if;
case op
when 'lead' then
 if length(trim(coalesce(a->>'name','')))=0 or ph !~ '^[1-9][0-9]{7,14}$' or (a->>'budget_max')::numeric<0 then raise exception 'Check name, international phone and budget';end if;
 if lid is null then
 insert into public.re_leads(phone,name,source,opt_in) values(ph,a->>'name','sitedesk',false) returning id into lid;
 elsif not exists(select from public.re_leads where id=lid and phone=ph) then raise exception 'Phone changes require new consent. Create a separate lead.';end if;
 update public.re_leads set name=a->>'name',notes=a->>'notes',project_interest=a->>'project_interest',assigned_staff_id=nullif(a->>'assigned_staff_id','')::uuid,budget_max=nullif((a->>'budget_max')::numeric,0),status=st,opt_in=case when st='opted_out' then false else opt_in end where id=lid;
when 'visit' then
 dt:=(a->>'visit_at')::timestamptz;
 if dt<=now() or exists(select from public.re_site_visits where lead_id=lid and status in ('booked','confirmed') and visit_at>now()) then raise exception 'Choose a future time and cancel any existing upcoming visit first';end if;
 insert into public.re_site_visits(lead_id,project_id,visit_at,notes,status) values(lid,(a->>'project_id')::uuid,dt,a->>'notes','booked');
 update public.re_leads set status='visit_booked' where id=lid;
when 'result' then
 update public.re_site_visits set status=st where id=(a->>'id')::uuid and lead_id=lid and st in ('completed','confirmed','cancelled','no_show') and status in ('booked','confirmed','rescheduled');
 if not found then raise exception 'Visit unavailable';end if;
 update public.re_leads set status=case when st='completed' then 'visited' when st='confirmed' then 'visit_booked' else 'contacted' end where id=lid and status='visit_booked';
when 'pause' then update public.re_leads set ai_paused_until=case when ai_paused_until>now() then null else now()+interval '24 hours' end where id=lid;
when 'task' then insert into public.sd_tasks(lead_id,stage_key,due) values(lid,a->>'task',(a->>'due')::timestamptz);
when 'done' then update public.sd_tasks set status='completed' where id=(a->>'id')::uuid and lead_id=lid;
when 'message' then
 if not exists(select from public.re_leads where id=lid and opt_in and status<>'opted_out' and last_inbound_at>now()-interval '24 hours') then raise exception 'Wait for an opted-in WhatsApp message within 24 hours';end if;
 insert into public.sd_outbox(id,lead_id,body) values((a->>'request_id')::uuid,lid,a->>'body') on conflict do nothing;
else raise exception 'Unsupported action';end case;
return lid;
end $$;
revoke all on function public.sd_action(jsonb) from public,anon;
grant execute on function public.sd_action(jsonb) to authenticated;
create function public.sd_claim() returns table(job_id uuid,lead_id uuid,mode text,text text) language plpgsql security definer set search_path=pg_catalog,public as $$
begin
update public.sd_outbox o set status='blocked',reason='Consent or delivery window expired' where o.status='queued' and (o.created_at<now()-interval '10 minutes' or not exists(select from public.re_leads l where l.id=o.lead_id and l.opt_in and l.status<>'opted_out' and l.last_inbound_at>now()-interval '24 hours'));
return query update public.sd_outbox o set status='processing' where o.id=(select q.id from public.sd_outbox q where q.status='queued' order by q.created_at limit 1 for update skip locked) returning o.id,o.lead_id,'text'::text,o.body;
end $$;
create function public.sd_finish(p_id uuid,p_sent boolean,p_reason text,p_sid text) returns boolean language sql security definer set search_path='' as $$
update public.sd_outbox set status=case when p_sent then 'submitted' else 'failed' end,reason=p_reason,wa_message_id=p_sid where id=p_id and status='processing' returning true;
$$;
revoke all on function public.sd_claim(),public.sd_finish(uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function public.sd_claim(),public.sd_finish(uuid,boolean,text,text) to service_role;
commit;
