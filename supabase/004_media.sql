begin;
alter table public.sd_outbox add column media_id uuid references public.re_media(id), add column media_url text;
create function public.sd_media_reply(a jsonb) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare asset public.re_media; lid uuid; u text:=a->>'media_url'; base text:='https://yourprojectreference.supabase.co/storage/v1/object/';
begin
 if not public.sd_owner() then raise exception 'Owner required';end if;
 select m.* into asset from public.re_media m join public.re_projects p on p.id=m.project_id where m.id=(a->>'media_id')::uuid and p.active;
 if not found or u is null or length(a->>'body')>900 then raise exception 'Select a published project file and a shorter caption';end if;
 if not ((asset.url=u and starts_with(u,base||'public/brochures/')) or
 (starts_with(asset.url,'storage:projects/') and starts_with(u,base||'sign/re-media/'||substr(asset.url,9)||'?token='))) then raise exception 'Invalid project file';end if;
 lid:=public.sd_action(a||'{"type":"message"}'::jsonb);
 update public.sd_outbox set media_id=asset.id,media_url=u where id=(a->>'request_id')::uuid and lead_id=lid and status='queued' and media_id is null;
 return lid;
end $$;
revoke all on function public.sd_media_reply(jsonb) from public,anon;
grant execute on function public.sd_media_reply(jsonb) to authenticated;
drop function public.sd_claim();
CREATE OR REPLACE FUNCTION public.sd_claim()
 RETURNS TABLE(job_id uuid, lead_id uuid, mode text, text text, media_url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
update public.sd_workflows set last_poll=clock_timestamp() where id='gMSrbYYS6qOSEsdI';
update public.sd_outbox o set status='blocked',reason='Consent or delivery window expired' where o.status='queued' and (o.created_at<now()-interval '10 minutes' or not exists(select from public.re_leads l where l.id=o.lead_id and l.opt_in and l.status<>'opted_out' and l.last_inbound_at>now()-interval '24 hours'));
return query update public.sd_outbox o set status='processing' where o.id=(select q.id from public.sd_outbox q where q.status='queued' order by q.created_at limit 1 for update skip locked) returning o.id,o.lead_id,case when o.media_id is null then 'text'::text else 'media'::text end,o.body,o.media_url;
end $function$
;
revoke all on function public.sd_claim() from public,anon,authenticated;
grant execute on function public.sd_claim() to service_role;
create function public.sd_summary_preference(a jsonb) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.sd_owner() then raise exception 'Owner required';end if;
 update public.re_staff set receive_daily_summary=(a->>'enabled')::boolean where id=(a->>'id')::uuid and active;
 return found;
end $$;
revoke all on function public.sd_summary_preference(jsonb) from public,anon;
grant execute on function public.sd_summary_preference(jsonb) to authenticated;
commit;
