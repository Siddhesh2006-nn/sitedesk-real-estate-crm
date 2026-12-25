begin;
insert into public.sd_runs(id,workflow_id,mode,status,started_at,stopped_at,node,error)
select e.execution_id::text,w.id,'error','error',e.created_at,e.created_at,e.node,left(e.message,1000)
from public.re_error_log e join public.sd_workflows w on w.name=e.workflow
where e.execution_id is not null on conflict(id) do nothing;
create function public.sd_claim_tracked(p_execution text,p_mode text)
returns table(job_id uuid,lead_id uuid,mode text,text text,media_url text)
language plpgsql security definer set search_path='' as $$
begin
 return query select * from public.sd_claim();
 if found then
 perform public.sd_log_run(p_execution,'gMSrbYYS6qOSEsdI',p_mode,'Every minute','running');
 else
 perform public.sd_log_run(p_execution,'gMSrbYYS6qOSEsdI',p_mode,'Every minute','success');
 end if;
end $$;
create function public.sd_finish_tracked(p_execution text,p_id uuid,p_sent boolean,p_reason text,p_sid text)
returns boolean language plpgsql security definer set search_path='' as $$
declare ok boolean;
begin
 ok:=public.sd_finish(p_id,p_sent,p_reason,p_sid);
 perform public.sd_log_run(p_execution,'gMSrbYYS6qOSEsdI','trigger','Every minute','success');
 return ok;
end $$;
revoke all on function public.sd_claim_tracked(text,text),public.sd_finish_tracked(text,uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function public.sd_claim_tracked(text,text),public.sd_finish_tracked(text,uuid,boolean,text,text) to service_role;
commit;
