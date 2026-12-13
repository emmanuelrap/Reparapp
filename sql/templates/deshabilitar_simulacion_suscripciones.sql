-- Manual commercial release gate. Run only on the confirmed target as postgres.
-- Stops new simulated checkouts; does not enable real payments or rewrite receipts.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
lock table private.subscription_settings in access exclusive mode;
do $disable$
begin
 if current_user <> 'postgres' or to_regprocedure('public.subscription_checkout(jsonb)') is null then
  raise exception 'Run as postgres only on the confirmed subscription target';
 end if;
 update private.subscription_settings set simulation_enabled = false
 where singleton and simulation_enabled;
 if (select simulation_enabled from private.subscription_settings where singleton) is distinct from false then
  raise exception 'Cannot verify subscription simulation is disabled';
 end if;
end;
$disable$;
commit;
select false as simulated_checkout_enabled;
