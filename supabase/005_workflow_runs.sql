begin;
alter table public.sd_workflows add column if not exists triggers text[] default '{}';
create table public.sd_runs (
 id text primary key, workflow_id text not null, mode text, trigger_name text, status text not null,
 started_at timestamptz not null, stopped_at timestamptz, node text, error text,
 updated_at timestamptz not null default now()
);
create index sd_runs_time on public.sd_runs(started_at desc);
alter table public.sd_runs enable row level security;
revoke all on public.sd_runs from anon,authenticated;
grant select on public.sd_runs to authenticated;
grant all on public.sd_runs to service_role;
create policy sd_owner_read on public.sd_runs for select to authenticated using ((select public.sd_owner()));
alter publication supabase_realtime add table public.sd_runs;
create function public.sd_log_run(p_id text,p_workflow text,p_mode text,p_trigger text,p_status text,p_started timestamptz default null,p_node text default null,p_error text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.sd_workflows where id=p_workflow) or p_id is null or p_id='' then return false;end if;
 insert into public.sd_runs as r(id,workflow_id,mode,trigger_name,status,started_at,stopped_at,node,error)
 values(p_id,p_workflow,p_mode,p_trigger,p_status,coalesce(p_started,clock_timestamp()),case when p_status in ('running','new','waiting') then null else clock_timestamp() end,p_node,left(p_error,1000))
 on conflict(id) do update set status=excluded.status,updated_at=now(),stopped_at=excluded.stopped_at,node=coalesce(excluded.node,r.node),error=coalesce(excluded.error,r.error)
 where r.workflow_id=excluded.workflow_id and (r.status in ('running','new','waiting') or excluded.status='error');
 return true;
end $$;
revoke all on function public.sd_log_run(text,text,text,text,text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.sd_log_run(text,text,text,text,text,timestamptz,text,text) to service_role;
create function public.sd_run_error() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.sd_log_run(new.execution_id::text,w.id,'error','', 'error',new.created_at,new.node,new.message) from public.sd_workflows w where w.name=new.workflow;
 return new;
end $$;
revoke all on function public.sd_run_error() from public,anon,authenticated;
create trigger sd_error_event after insert on public.re_error_log for each row execute function public.sd_run_error();
commit;
