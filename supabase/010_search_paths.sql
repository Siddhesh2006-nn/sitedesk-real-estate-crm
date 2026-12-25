-- Verified against the pre-010 function backup. Restore with scripts/rollback-search-paths.sql on this revision only.
begin;
do $guard$
begin
 if exists (select from pg_catalog.pg_roles r cross join pg_catalog.pg_namespace n
   where r.rolname in ('anon','authenticated') and n.nspname in ('public','extensions')
   and pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE')) then
   raise exception 'Client roles must not have CREATE on trusted schemas';
 end if;
end;
$guard$;
alter function public.re_action(text,uuid,jsonb) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_agent_context(uuid,text,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_alert_emails(uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_alert_payload(text,uuid,uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_alert_state(uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_assign_lead_trg() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_book_site_visit(uuid,uuid,timestamp with time zone,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_booking_link_info(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_close_past_visits() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_create_booking_link(uuid,uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_create_escalation(uuid,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_daily_digest() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_daily_summaries(date) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_due_followups(integer,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_due_reminders(integer,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_escalate_with_context(uuid,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_get_available_slots(uuid,date,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_get_config() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_human_handoff_text(uuid,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_inr_short(numeric) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_intent_action(uuid,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_is_hinglish(uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_kb_match(extensions.vector,uuid,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_leads_before_write() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_list_job(text,text,jsonb,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_daily_summary(uuid,date,text,text,jsonb,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_error(text,text,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_followup(uuid,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_inbound(uuid,text,text,text,jsonb) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_outbound(uuid,text,text,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_log_reminder(uuid,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_mark_alerted(text,uuid,uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_mark_visit_synced(uuid,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_norm_payment(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_norm_ptype(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_norm_purpose(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_norm_timeline(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_parse_inr(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_pick_media(uuid,text,text,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_price_text(numeric,numeric) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_project_card(uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_resolve_project(uuid,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_resume_ai(uuid) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_rule(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_set_opt(uuid,boolean) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_setting_int(text,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_setting_text(text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_setting(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_slots_range(uuid,date,integer) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_sync_assigned_to_trg() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_to_num(text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_unsynced_visits() set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_update_lead_fields(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_update_msg_status(text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.re_upsert_lead(text,text,text,text,text,text,text) set search_path = pg_catalog, public, extensions, pg_temp;
commit;
