begin;
create table public.sd_alert_mail(id uuid primary key references public.re_escalations(id),subject text,body_html text,created_at timestamptz default now());
create table public.sd_publications(id uuid primary key references public.re_projects(id),body text,created_at timestamptz default now());
create table public.sd_workflows(id text primary key,name text,active boolean,last_run timestamptz,status text,checked_at timestamptz default now());

grant select on public.re_units to authenticated;
create policy sd_owner_read on public.re_units for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_units;

grant select on public.re_media to authenticated;
create policy sd_owner_read on public.re_media for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_media;

grant select on public.re_message_files to authenticated;
create policy sd_owner_read on public.re_message_files for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_message_files;

grant select on public.re_escalations to authenticated;
create policy sd_owner_read on public.re_escalations for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_escalations;

grant select on public.re_lead_sources to authenticated;
create policy sd_owner_read on public.re_lead_sources for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_lead_sources;

grant select on public.re_rejected_leads to authenticated;
create policy sd_owner_read on public.re_rejected_leads for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_rejected_leads;

grant select on public.re_daily_summary_log to authenticated;
create policy sd_owner_read on public.re_daily_summary_log for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_daily_summary_log;

grant select on public.re_error_log to authenticated;
create policy sd_owner_read on public.re_error_log for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.re_error_log;
alter table public.sd_alert_mail enable row level security;
revoke all on public.sd_alert_mail from anon,authenticated;
grant all on public.sd_alert_mail to service_role;
grant select on public.sd_alert_mail to authenticated;
create policy sd_owner_read on public.sd_alert_mail for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_alert_mail;
alter table public.sd_publications enable row level security;
revoke all on public.sd_publications from anon,authenticated;
grant all on public.sd_publications to service_role;
grant select on public.sd_publications to authenticated;
create policy sd_owner_read on public.sd_publications for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_publications;
alter table public.sd_workflows enable row level security;
revoke all on public.sd_workflows from anon,authenticated;
grant all on public.sd_workflows to service_role;
grant select on public.sd_workflows to authenticated;
create policy sd_owner_read on public.sd_workflows for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_workflows;
create policy sd_vault on storage.objects for select to authenticated using(bucket_id='re-media' and (select public.sd_owner()));
create policy sd_upload on storage.objects for insert to authenticated with check(bucket_id='re-media' and (storage.foldername(name))[1]='projects' and (select public.sd_owner()));
create function public.sd_desk(a jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare op text:=a->>'type'; lid uuid:=nullif(a->>'lead_id','')::uuid; pid uuid:=nullif(a->>'project_id','')::uuid; v uuid; result jsonb; ph text; item jsonb; low numeric:=nullif(a->>'min_price','')::numeric*100000; high numeric:=nullif(a->>'max_price','')::numeric*100000;
begin
 if not public.sd_owner() then raise exception 'Owner access required'; end if;
 case op
 when 'lead' then
 ph:=regexp_replace(a->>'phone','[ ()+-]','','g');
 if lid is null and exists(select from re_leads where phone=ph) then
 select id into lid from re_leads where phone=ph;
 insert into re_lead_sources(lead_id,source) values(lid,coalesce(nullif(a->>'source',''),'crm'));
 return jsonb_build_object('id',lid,'duplicate',true);
 end if;
 lid:=sd_action(a);
 update re_leads set email=nullif(a->>'email',''),source=coalesce(nullif(a->>'source',''),'crm'),project_id=pid,project_interest=(select name from re_projects where id=pid),location_pref=nullif(a->>'location_pref',''),property_type=nullif(a->>'property_type',''),budget_min=nullif(a->>'budget_min','')::numeric,timeline=nullif(a->>'timeline',''),visit_ready=coalesce((a->>'visit_ready')::boolean,false) where id=lid;
 if nullif(a->>'lead_id','') is null then insert into re_lead_sources(lead_id,source) values(lid,coalesce(nullif(a->>'source',''),'crm')); end if;
 return jsonb_build_object('id',lid);
 when 'slots' then
 return coalesce((select jsonb_agg(s order by slot_at) from re_get_available_slots(pid,(a->>'date')::date,1) s),'[]');
 when 'link' then
 return to_jsonb(re_setting_text('booking_page_base','')||'?t='||re_create_booking_link(lid,pid));
 when 'book' then
 perform 1 from re_leads where id=lid for update;
 if not found then raise exception 'Choose a lead';end if;
 result:=re_book_site_visit(lid,pid,(a->>'visit_at')::timestamptz,a->>'notes');
 if result->>'ok'<>'true' then raise exception 'Slot unavailable. Refresh availability.';end if;
 return result;
 when 'resolve' then
 update re_escalations set resolved_at=now() where id=(a->>'id')::uuid and lead_id=lid and resolved_at is null;
 if not found then raise exception 'Already resolved or missing';end if;
 when 'assign' then
 update re_leads set assigned_staff_id=nullif(a->>'assigned_staff_id','')::uuid where id=lid;
 when 'property' then
 if low<=0 or high<low or length(trim(a->>'name'))=0 or (a->>'units')::int<1 then raise exception 'Check name, prices and units';end if;
 insert into re_projects(name,city,location,property_types,price_min,price_max,rera_no,highlights,active,demo_data) values(a->>'name',a->>'city',a->>'location',array[a->>'unit_type'],low,coalesce(high,low),a->>'rera_no',a->>'highlights',false,false) returning id into pid;
 insert into re_units(project_id,unit_type,price,available_count) values(pid,a->>'unit_type',low,(a->>'units')::int);
 return jsonb_build_object('id',pid);
 when 'asset' then
 if a->>'path' not like 'projects/'||pid::text||'/%' then raise exception 'Invalid file path'; end if;
 insert into re_media(project_id,kind,caption,url,active) values(pid,a->>'kind',a->>'caption','storage:'||(a->>'path'),false);
 when 'publish' then
 update re_projects set active=true where id=pid and not active and demo_data is not true;
 if not found then raise exception 'Listing unavailable or already published';end if;
 insert into sd_publications(id,body) values(pid,a->>'body');
 when 'unit' then
 update re_units set available_count=(a->>'count')::int where id=(a->>'id')::uuid and project_id=pid and (a->>'count')::int>=0;
 if not found then raise exception 'Check unit and count';end if;
 else raise exception 'Unknown action';
 end case;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.sd_desk(jsonb) from public,anon;
grant execute on function public.sd_desk(jsonb) to authenticated;
commit;
