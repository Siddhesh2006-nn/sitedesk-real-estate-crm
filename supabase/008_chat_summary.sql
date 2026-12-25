begin;
create or replace view public.sd_chat_summary with (security_invoker=true) as
with history as (
 select lead_id, direction, created_at, id, status,
 left(coalesce(nullif(trim(body),''),template_name,msg_type,'Attachment'),320) as excerpt,
 case when direction='in' then array_remove(array[
 case when body ~* '(discount|negotiat|reduce|best price|kam karo)' then 'Price negotiation' end,
 case when body ~* '(loan|emi\M|finance|payment plan)' then 'Financing' end,
 case when body ~* '(price|budget|cost|lakh|crore|kitna)' then 'Pricing' end,
 case when body ~* '(bhk|sqft|floor plan|carpet)' then 'Unit details' end,
 case when body ~* '(visit|appointment|reschedul|booking)' then 'Site visit' end,
 case when body ~* '(brochure|photos?|pdf|video)' then 'Property files' end,
 case when body ~* '(senior|advisor|human|call me)' then 'Advisor contact' end
 ],null) end topics
 from public.re_messages
 where public.sd_owner() and (direction='in' or status in ('read','sent','delivered'))
), ranked as (
 select *,row_number() over(partition by lead_id,direction order by created_at desc,id desc) rn
 from history
)
select lead_id id,count(*) message_count,min(created_at) started_at,max(created_at) latest_at,
 max(excerpt) filter(where direction='in' and rn=1) buyer,
 max(created_at) filter(where direction='in') buyer_at,
 max(excerpt) filter(where direction='out' and rn=1) reply,
 max(created_at) filter(where direction='out') reply_at,
 (array_agg(excerpt order by created_at desc,id desc) filter(where direction='in' and rn>1 and cardinality(topics)>0))[1] earlier,
 array(select topic from history h cross join lateral unnest(h.topics) topic where h.lead_id=r.lead_id group by topic order by max(h.created_at) desc, topic limit 5) topics
from ranked r group by lead_id;
revoke all on public.sd_chat_summary from public,anon,authenticated;
grant select on public.sd_chat_summary to authenticated;
notify pgrst,'reload schema';
commit;
