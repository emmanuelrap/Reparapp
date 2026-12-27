-- Incremental after SQL33, SQL34, SQL35 and SQL21. Monthly plans by number of workshops, paid with
-- Mercado Pago, a 7-day trial and the day-8 lock on new jobs. Run once as postgres.
-- Every business that already exists when this runs is exempt from the trial and the lock.
-- No card data is stored here: Mercado Pago keeps it. No keys live in this file.
begin;
do $gate$ begin
 if to_regclass('private.business_subscriptions') is null or to_regclass('private.business_settings') is null or not exists(select 1 from information_schema.columns where table_schema='private' and table_name='subscription_locations' and column_name='closed_at') then raise exception 'Install SQL21, SQL33, SQL34 and SQL35 first';end if;
 if to_regclass('private.billing_prices') is not null then raise exception 'Billing already exists; do not reinstall';end if;
end;$gate$;

-- Prices in cents per month by number of workshops. Must match apps/mobile/src/domain/plans.ts.
create table private.billing_prices(
 locations integer primary key check(locations between 1 and 10),
 amount_cents integer not null check(amount_cents > 0)
);
insert into private.billing_prices values
 (1,16900),(2,24900),(3,29900),(4,34900),(5,38900),(6,42900),(7,45900),(8,48900),(9,51900),(10,54900);

-- Businesses that keep working without a plan (for example, the ones already in use today).
create table private.billing_exempt(
 business_id uuid primary key references public.businesses(id),
 reason text not null,
 created_at timestamptz not null default now()
);
insert into private.billing_exempt(business_id,reason) select id,'existing_before_billing' from public.businesses;

-- One trial per owner. A trial key (normalized email or phone) can be used by one owner only.
create table private.billing_trials(
 owner_id uuid primary key references auth.users(id),
 starts_at timestamptz not null default now(),
 ends_at timestamptz not null
);
create table private.billing_trial_keys(
 key text primary key,
 owner_id uuid not null references auth.users(id)
);

-- Checkouts started from the app, and the Mercado Pago subscription each one became.
create table private.billing_checkouts(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references private.subscription_accounts(id),
 actor_id uuid not null references auth.users(id),
 locations integer not null references private.billing_prices(locations),
 amount_cents integer not null,
 preapproval_id text unique,
 status text not null default 'created',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
-- Every notification already handled, so a repeated one changes nothing.
create table private.billing_events(
 event_key text primary key,
 received_at timestamptz not null default now()
);

do $tables$ declare t text;begin
 foreach t in array array['billing_prices','billing_exempt','billing_trials','billing_trial_keys','billing_checkouts','billing_events'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end;$tables$;

-- Plans paid by number of workshops.
do $plan$ declare c text;begin
 select conname into c from pg_constraint where conrelid='private.business_subscriptions'::regclass and contype='c' and pg_get_constraintdef(oid) like '%plan_code%';
 if c is not null then execute format('alter table private.business_subscriptions drop constraint %I',c);end if;
end;$plan$;
alter table private.business_subscriptions add constraint business_subscriptions_plan_code_check check(plan_code in('personal','business','enterprise','locations'));
-- From now on only Mercado Pago activates plans; the simulated payment is turned off.
update private.subscription_settings set simulation_enabled=false where singleton;

create function private.normalized_email(raw text) returns text language sql immutable set search_path='' as $$
 select case when split_part(lower(raw),'@',2) in ('gmail.com','googlemail.com')
  then replace(split_part(split_part(lower(raw),'@',1),'+',1),'.','')||'@gmail.com'
  else split_part(split_part(lower(raw),'@',1),'+',1)||'@'||split_part(lower(raw),'@',2) end
$$;
create function private.normalized_phone(raw text) returns text language sql immutable set search_path='' as $$
 select nullif(right(regexp_replace(coalesce(raw,''),'[^0-9]','','g'),10),'')
$$;

-- Starts the trial when someone becomes owner for the first time. A reused email gets no trial.
create function private.start_billing_trial() returns trigger language plpgsql security definer set search_path='' as $body$
declare k text; used boolean;
begin
 if new.role<>'owner' or exists(select 1 from private.billing_trials where owner_id=new.user_id) then return new; end if;
 select 'email:'||private.normalized_email(email) into k from auth.users where id=new.user_id and email_confirmed_at is not null;
 used := k is null or exists(select 1 from private.billing_trial_keys where key=k and owner_id<>new.user_id);
 insert into private.billing_trials(owner_id,ends_at) values(new.user_id, case when used then now() else now()+interval '7 days' end);
 if k is not null then insert into private.billing_trial_keys values(k,new.user_id) on conflict do nothing; end if;
 return new;
end;$body$;
create trigger business_owner_trial after insert on public.business_members for each row execute function private.start_billing_trial();

-- A business phone already used by another owner's trial ends this owner's trial.
create function private.check_trial_phone() returns trigger language plpgsql security definer set search_path='' as $body$
declare k text; owner uuid;
begin
 k := 'phone:'||private.normalized_phone(new.fields->>'contact_phone');
 if k is null then return new; end if;
 select user_id into owner from public.business_members where business_id=new.business_id and role='owner' and is_active limit 1;
 if owner is null then return new; end if;
 if exists(select 1 from private.billing_trial_keys where key=k and owner_id<>owner) then
  update private.billing_trials set ends_at=least(ends_at,now()) where owner_id=owner;
 else
  insert into private.billing_trial_keys values(k,owner) on conflict do nothing;
 end if;
 return new;
end;$body$;
create trigger business_settings_trial_phone after insert or update on private.business_settings for each row execute function private.check_trial_phone();

-- Which open workshops stay active when the plan covers fewer than are open.
alter table private.subscription_locations add column billing_kept boolean not null default false;
create function private.active_billing_locations(acc uuid, cap integer) returns table(business_id uuid)
language sql stable security definer set search_path='' as $$
 select l.business_id from private.subscription_locations l join public.businesses b on b.id=l.business_id
 where l.account_id=acc and l.closed_at is null
 order by l.billing_kept desc, b.created_at, b.id limit cap
$$;
revoke all on function private.active_billing_locations(uuid,integer) from public,anon,authenticated,service_role;

-- Can this business register new jobs? Reading and editing existing data is never blocked.
create function private.business_can_add_jobs(biz uuid) returns boolean language plpgsql stable security definer set search_path='' as $body$
declare acc uuid; s private.business_subscriptions; open_count integer; owner uuid;
begin
 if exists(select 1 from private.billing_exempt where business_id=biz) then return true; end if;
 select account_id into acc from private.subscription_locations where business_id=biz;
 if acc is not null then
  select * into s from private.business_subscriptions where account_id=acc;
  if found and s.period_end>now() then
   -- With more open workshops than the plan covers, only the ones the owner keeps stay active;
   -- until the owner chooses, the oldest ones. The others keep their data and can be read.
   return exists(select 1 from private.active_billing_locations(acc,s.max_locations) a where a.business_id=biz);
  end if;
 end if;
 select user_id into owner from public.business_members where business_id=biz and role='owner' and is_active limit 1;
 return exists(select 1 from private.billing_trials where owner_id=owner and ends_at>now());
end;$body$;
revoke all on function private.business_can_add_jobs(uuid) from public,anon,authenticated,service_role;

create function private.check_job_plan() returns trigger language plpgsql security definer set search_path='' as $body$
begin
 if not private.business_can_add_jobs(new.business_id) then raise exception using message='PLAN_REQUIRED'; end if;
 return new;
end;$body$;
create trigger jobs_require_plan before insert on public.jobs for each row execute function private.check_job_plan();

-- Called only by the mp-checkout Edge Function, with the user already verified by it.
-- The amount always comes from billing_prices, never from the app.
create function public.billing_prepare_checkout(p_actor uuid, p_business uuid, p_locations integer) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare acc uuid; price integer; checkout uuid; mail text;
begin
 if not exists(select 1 from public.business_members where business_id=p_business and user_id=p_actor and role='owner' and is_active) then raise exception using message='ACCESS_DENIED'; end if;
 select amount_cents into price from private.billing_prices where locations=p_locations;
 if price is null then raise exception using message='VALIDATION_ERROR'; end if;
 select email into mail from auth.users where id=p_actor and email_confirmed_at is not null;
 if mail is null then raise exception using message='ACCESS_DENIED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,38));
 select account_id into acc from private.subscription_locations where business_id=p_business;
 if acc is null then
  select id into acc from private.subscription_accounts where owner_id=p_actor order by created_at limit 1;
  if acc is null then acc:=gen_random_uuid(); insert into private.subscription_accounts(id,owner_id) values(acc,p_actor); end if;
  insert into private.subscription_locations(business_id,account_id) values(p_business,acc);
 elsif not exists(select 1 from private.subscription_accounts where id=acc and owner_id=p_actor) then
  raise exception using message='ACCESS_DENIED';
 end if;
 insert into private.billing_checkouts(account_id,actor_id,locations,amount_cents) values(acc,p_actor,p_locations,price) returning id into checkout;
 return jsonb_build_object('checkout_id',checkout,'amount_cents',price,'locations',p_locations,'payer_email',mail);
end;$body$;

create function public.billing_attach_preapproval(p_checkout uuid, p_preapproval text) returns void
language sql security definer set search_path='' as $$
 update private.billing_checkouts set preapproval_id=p_preapproval, status='pending', updated_at=now() where id=p_checkout and preapproval_id is null
$$;

-- Called only by the mp-webhook Edge Function with the subscription as Mercado Pago reports it
-- after querying its API. Applying the same state twice changes nothing.
create function public.billing_apply_preapproval(p_event_key text, p_preapproval jsonb) returns jsonb
language plpgsql security definer set search_path='' as $body$
declare c private.billing_checkouts; st text; next_date timestamptz; amount numeric; until timestamptz;
begin
 insert into private.billing_events(event_key) values(p_event_key) on conflict do nothing;
 if not found then return jsonb_build_object('applied',false,'reason','duplicate'); end if;
 select * into c from private.billing_checkouts where preapproval_id=p_preapproval->>'id' and id::text=p_preapproval->>'external_reference' for update;
 if not found then return jsonb_build_object('applied',false,'reason','unknown'); end if;
 st := p_preapproval->>'status';
 amount := (p_preapproval->'auto_recurring'->>'transaction_amount')::numeric;
 if amount is null or round(amount*100)<>c.amount_cents or (p_preapproval->'auto_recurring'->>'currency_id') is distinct from 'MXN' then
  update private.billing_checkouts set status='amount_mismatch', updated_at=now() where id=c.id;
  return jsonb_build_object('applied',false,'reason','amount_mismatch');
 end if;
 update private.billing_checkouts set status=st, updated_at=now() where id=c.id;
 if st<>'authorized' then return jsonb_build_object('applied',false,'reason',st); end if;
 next_date := nullif(p_preapproval->>'next_payment_date','')::timestamptz;
 -- Access lasts until the next charge plus 3 days of grace for a late payment.
 until := coalesce(next_date, now()+interval '1 month') + interval '3 days';
 insert into private.business_subscriptions(account_id,plan_code,terms_version,version,period_start,period_end,source,max_locations,max_workers_per_location)
  values(c.account_id,'locations',1,1,now(),until,'provider',c.locations,5)
 on conflict(account_id) do update set plan_code='locations', version=private.business_subscriptions.version+1,
  period_end=greatest(private.business_subscriptions.period_end,excluded.period_end), source='provider', max_locations=excluded.max_locations, max_workers_per_location=5;
 return jsonb_build_object('applied',true,'until',until);
end;$body$;

-- The owner reads and chooses which workshops stay active. Only the account owner can.
create function private.kept_locations_scope(p_request jsonb, out acc uuid, out cap integer) language plpgsql stable security definer set search_path='' as $body$
declare biz uuid;
begin
 if auth.uid() is null then raise exception using message='AUTH_REQUIRED'; end if;
 begin biz := (p_request->>'business_id')::uuid; exception when others then raise exception using message='VALIDATION_ERROR'; end;
 select l.account_id into acc from private.subscription_locations l join private.subscription_accounts a on a.id=l.account_id where l.business_id=biz and a.owner_id=auth.uid();
 if acc is null then raise exception using message='ACCESS_DENIED'; end if;
 select max_locations into cap from private.business_subscriptions where account_id=acc;
 if cap is null then raise exception using message='REFERENCE_UNAVAILABLE'; end if;
end;$body$;
revoke all on function private.kept_locations_scope(jsonb) from public,anon,authenticated,service_role;

create function public.read_kept_locations(p_request jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $body$
declare sc record;
begin
 sc := private.kept_locations_scope(p_request);
 return jsonb_build_object('max_locations',sc.cap,'locations',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'active',a.business_id is not null) order by b.created_at,b.id)
  from private.subscription_locations l join public.businesses b on b.id=l.business_id
  left join private.active_billing_locations(sc.acc,sc.cap) a on a.business_id=l.business_id
  where l.account_id=sc.acc and l.closed_at is null),'[]'::jsonb));
end;$body$;

create function public.choose_kept_locations(p_request jsonb) returns jsonb language plpgsql security definer set search_path='' as $body$
declare sc record; ids uuid[];
begin
 sc := private.kept_locations_scope(p_request);
 begin select array_agg(distinct v::uuid) into ids from jsonb_array_elements_text(p_request->'kept') v; exception when others then raise exception using message='VALIDATION_ERROR'; end;
 if ids is null or cardinality(ids)>sc.cap or exists(select 1 from unnest(ids) i where not exists(select 1 from private.subscription_locations l where l.business_id=i and l.account_id=sc.acc and l.closed_at is null))
  then raise exception using message='VALIDATION_ERROR'; end if;
 update private.subscription_locations set billing_kept = business_id = any(ids) where account_id=sc.acc;
 return public.read_kept_locations(p_request);
end;$body$;
revoke all on function public.read_kept_locations(jsonb),public.choose_kept_locations(jsonb) from public,anon;
grant execute on function public.read_kept_locations(jsonb),public.choose_kept_locations(jsonb) to authenticated;

revoke all on function public.billing_prepare_checkout(uuid,uuid,integer),public.billing_attach_preapproval(uuid,text),public.billing_apply_preapproval(text,jsonb) from public,anon,authenticated;
grant execute on function public.billing_prepare_checkout(uuid,uuid,integer),public.billing_attach_preapproval(uuid,text),public.billing_apply_preapproval(text,jsonb) to service_role;

select (select count(*) from private.billing_prices)=10 as prices_ready,
 (select count(*) from private.billing_exempt) as existing_businesses_exempt,
 (select simulation_enabled from private.subscription_settings) as simulation_still_on;
commit;
