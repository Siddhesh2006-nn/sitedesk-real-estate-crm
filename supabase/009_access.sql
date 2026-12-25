-- The sole verified original owner is the only access administrator.
begin;
create table public.sd_access_requests (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null,
 status text not null default 'pending' check(status in ('pending','approved','revoked')),
 requested_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid
);
alter table public.sd_access_requests enable row level security;
revoke all on public.sd_access_requests from public,anon,authenticated;

create table public.sd_access_admin (
 singleton boolean primary key default true check(singleton),
 user_id uuid not null references auth.users(id) on delete cascade,
 email text not null
);
alter table public.sd_access_admin enable row level security;
revoke all on public.sd_access_admin from public,anon,authenticated;
insert into public.sd_access_admin(user_id,email)
select u.id,lower(u.email) from auth.users u join public.re_staff s
on s.user_id=u.id and lower(s.email)=lower(u.email)
where s.active and s.role='owner' and u.email_confirmed_at is not null;
do $$begin
 if not exists(select 1 from public.sd_access_admin) then raise exception 'Missing verified owner'; end if;
end$$;
create function public.sd_can_approve() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.sd_access_admin a
 join auth.users u on u.id=a.user_id and lower(u.email)=a.email
 join public.re_staff s on s.user_id=a.user_id and lower(s.email)=a.email
 where a.user_id=auth.uid() and u.email_confirmed_at is not null and s.active and s.role='owner');
$$;
revoke all on function public.sd_can_approve() from public,anon;
grant execute on function public.sd_can_approve() to authenticated;

create or replace function public.sd_owner() returns boolean language sql stable security definer set search_path='' as $$
select exists (
 select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 and (public.sd_can_approve()
 or exists(select 1 from public.sd_access_requests r where r.user_id=u.id and r.email=lower(u.email) and r.status='approved'
 and not exists(select 1 from public.re_staff s where s.user_id=u.id and s.role='owner')))
);
$$;
create function public.sd_request_access() returns text language plpgsql security definer set search_path='' as $$
declare address text; answer text;
begin
 select lower(email) into address from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if address is null then raise exception 'Verify your email first'; end if;
 if public.sd_owner() then return 'approved'; end if;
 if exists(select 1 from public.re_staff where user_id=auth.uid() and role='owner') then return 'revoked'; end if;
 insert into public.sd_access_requests as r(user_id,email) values(auth.uid(),address)
 on conflict(user_id) do update set email=excluded.email,
 status=case when r.status='revoked' then 'revoked' else 'pending' end,
 requested_at=now(),decided_at=null,decided_by=null
 where r.email<>excluded.email;
 select status into answer from public.sd_access_requests where user_id=auth.uid();
 return answer;
end;
$$;
create function public.sd_list_access() returns table(user_id uuid,email text,status text,requested_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.sd_can_approve() then raise exception 'Owner required'; end if;
 return query select r.user_id,r.email,r.status,r.requested_at from public.sd_access_requests r
 where r.user_id<>auth.uid() order by (r.status='pending') desc,r.requested_at desc;
end;
$$;
create function public.sd_decide_access(target uuid,address text,approve boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.sd_can_approve() or target=auth.uid() or approve is null then raise exception 'Owner required'; end if;
 update public.sd_access_requests r set status=case when approve then 'approved' else 'revoked' end,
 decided_by=auth.uid(),decided_at=now()
 where r.user_id=target and r.email=address and (not approve or exists(
 select 1 from auth.users u where u.id=target and lower(u.email)=address and u.email_confirmed_at is not null));
 if not found then raise exception 'Refresh the request list before deciding'; end if;
end;
$$;
revoke all on function public.sd_owner(),public.sd_request_access(),public.sd_list_access(),public.sd_decide_access(uuid,text,boolean) from public,anon;
grant execute on function public.sd_owner(),public.sd_request_access(),public.sd_list_access(),public.sd_decide_access(uuid,text,boolean) to authenticated;
commit;
