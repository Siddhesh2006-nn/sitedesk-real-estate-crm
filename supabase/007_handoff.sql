begin;
alter table public.re_leads add column if not exists sd_handoff text;
CREATE OR REPLACE FUNCTION public.sd_action(a jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
when 'handoff' then
 if length(a->>'note')>800 then raise exception 'Note too long'; end if;
 update public.re_leads set sd_handoff=nullif(trim(a->>'note'),'') where id=lid;
when 'pause' then update public.re_leads set ai_paused_until=case when coalesce((a->>'resume')::boolean,ai_paused_until>now()) then null else now()+interval '24 hours' end where id=lid;
when 'task' then insert into public.sd_tasks(lead_id,stage_key,due) values(lid,a->>'task',(a->>'due')::timestamptz);
when 'done' then update public.sd_tasks set status='completed' where id=(a->>'id')::uuid and lead_id=lid;
when 'message' then
 if not exists(select from public.re_leads where id=lid and opt_in and status<>'opted_out' and last_inbound_at>now()-interval '24 hours') then raise exception 'Wait for an opted-in WhatsApp message within 24 hours';end if;
 insert into public.sd_outbox(id,lead_id,body) values((a->>'request_id')::uuid,lid,a->>'body') on conflict do nothing;
 if found then update public.re_leads set ai_paused_until=greatest(ai_paused_until,now()+interval '24 hours') where id=lid;end if;
else raise exception 'Unsupported action';end case;
return lid;
end $function$
;
CREATE OR REPLACE FUNCTION public.re_agent_context(p_lead_id uuid, p_exclude_wa_id text DEFAULT NULL::text, p_history integer DEFAULT 14)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  l re_leads; tz text := re_setting_text('timezone', 'Asia/Kolkata');
  missing text[] := '{}'; hist jsonb; projs jsonb; had_out boolean; rec jsonb; upv jsonb;
begin
  select * into l from re_leads where id = p_lead_id;
  if l.id is null then return jsonb_build_object('error', 'lead_not_found'); end if;

  if l.budget_min is null and l.budget_max is null then missing := array_append(missing, 'budget'); end if;
  if l.location_pref is null then missing := array_append(missing, 'location'); end if;
  if l.property_type is null then missing := array_append(missing, 'property_type'); end if;
  if l.timeline is null then missing := array_append(missing, 'timeline'); end if;
  if l.purpose is null then missing := array_append(missing, 'purpose'); end if;
  if l.payment_mode is null then missing := array_append(missing, 'payment_mode'); end if;

  select coalesce(jsonb_agg(to_jsonb(x) - 'ts' order by x.ts), '[]'::jsonb) into hist from (
    select case when direction='in' then 'buyer'
           when exists(select 1 from public.sd_outbox o where o.lead_id=p_lead_id and o.wa_message_id=re_messages.wa_message_id) then 'advisor' else 'assistant' end as role,
           left(coalesce(body, ''), 600) as text,
           to_char(created_at at time zone tz, 'DD Mon HH24:MI') as at,
           created_at as ts
      from re_messages
     where lead_id = p_lead_id
       and (direction='in' or coalesce(status::text,'') not in ('failed','undelivered','canceled'))
       and (p_exclude_wa_id is null or wa_message_id is distinct from p_exclude_wa_id)
     order by created_at desc limit p_history
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'name', name, 'location', location, 'city', city,
           'price_range', re_price_text(price_min, price_max), 'types', coalesce((select jsonb_agg(u.unit_type || case when u.carpet_sqft is not null then ' ' || u.carpet_sqft || ' sqft' else '' end || ' from ' || re_inr_short(u.price) order by u.price) from re_units u where u.project_id = re_projects.id), to_jsonb(property_types)),
           'highlights', highlights, 'possession', possession, 'amenities', amenities, 'rera', rera_no)), '[]'::jsonb)
    into projs from re_projects where active;

  select coalesce(jsonb_agg(to_jsonb(r) - 'fit'), '[]'::jsonb) into rec from (
    select p.id, p.name, p.location, re_price_text(p.price_min, p.price_max) as price_range, p.property_types as types,
      (case when coalesce(l.budget_max, l.budget_min) is not null
              and coalesce(l.budget_max, l.budget_min) between p.price_min * 0.85 and p.price_max * 1.15 then 40 else 0 end
     + case when l.property_type is not null and exists (select 1 from unnest(p.property_types) t
              where lower(t) = lower(replace(l.property_type, ' ', ''))) then 30 else 0 end
     + case when l.location_pref is not null and (lower(p.location) like '%' || lower(split_part(l.location_pref, ' ', 1)) || '%'
              or lower(l.location_pref) like '%' || lower(split_part(p.location, ' ', 1)) || '%') then 30 else 0 end) as fit
    from re_projects p where p.active order by fit desc, p.name limit 3
  ) r;

  select jsonb_build_object('project', p.name, 'when', to_char(v.visit_at at time zone tz, 'Dy DD Mon, HH12:MI AM'), 'status', v.status)
    into upv from re_site_visits v join re_projects p on p.id = v.project_id
   where v.lead_id = p_lead_id and v.status in ('booked','confirmed') and v.visit_at > now()
   order by v.visit_at limit 1;

  select exists(select 1 from re_messages where lead_id = p_lead_id and direction = 'out') into had_out;

  return jsonb_build_object(
    'lead', jsonb_build_object(
      'id', l.id, 'name', l.name, 'phone', l.phone, 'language', l.language,
      'project_id', l.project_id, 'project_interest', l.project_interest,
      'budget', re_price_text(l.budget_min, l.budget_max), 'location_pref', l.location_pref,
      'property_type', l.property_type, 'timeline', l.timeline, 'purpose', l.purpose,
      'payment_mode', l.payment_mode, 'visit_ready', l.visit_ready,
      'score', l.score, 'bucket', l.bucket, 'status', l.status),
    'missing_fields', to_jsonb(missing),
    'history', hist, 'advisor_note',l.sd_handoff,
    'projects', projs,
    'recommended', rec,
    'upcoming_visit', upv,
    'first_contact', not had_out,
    'now_local', to_char(now() at time zone tz, 'Dy DD Mon YYYY, HH12:MI AM') || ' (' || tz || ')',
    'business', jsonb_build_object(
      'company_name', re_setting_text('company_name', 'our company'),
      'agent_name', re_setting_text('agent_name', 'Aarav'),
      'escalation_eta', re_setting_text('escalation_eta', 'shortly'),
      'visit_hours', re_setting('visit_hours')),
    'models', coalesce(re_setting('models'), '{}'::jsonb)
  );
end $function$
;
notify pgrst,'reload schema';
commit;
