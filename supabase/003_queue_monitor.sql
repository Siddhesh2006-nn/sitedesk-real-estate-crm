begin;
alter table public.sd_workflows add column last_poll timestamptz;
CREATE OR REPLACE FUNCTION public.sd_claim()
 RETURNS TABLE(job_id uuid, lead_id uuid, mode text, text text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
update public.sd_workflows set last_poll=clock_timestamp() where id='gMSrbYYS6qOSEsdI';
update public.sd_outbox o set status='blocked',reason='Consent or delivery window expired' where o.status='queued' and (o.created_at<now()-interval '10 minutes' or not exists(select from public.re_leads l where l.id=o.lead_id and l.opt_in and l.status<>'opted_out' and l.last_inbound_at>now()-interval '24 hours'));
return query update public.sd_outbox o set status='processing' where o.id=(select q.id from public.sd_outbox q where q.status='queued' order by q.created_at limit 1 for update skip locked) returning o.id,o.lead_id,'text'::text,o.body;
end $function$
;
commit;
