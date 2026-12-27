-- Incremental after SQL14. Adds a total storage cap per business for photos and videos.
-- Existing files are kept; only new uploads past the cap are rejected with MEDIA_STORAGE_LIMIT.
-- No data, access or Storage policy changes. Run once as postgres in a new query.
begin;
do $gate$ begin
 if to_regclass('public.job_media') is null then raise exception 'Install SQL14 first';end if;
 if to_regclass('private.media_settings') is not null then raise exception 'Storage cap already exists; do not reinstall';end if;
end;$gate$;

create table private.media_settings(
 singleton boolean primary key default true check(singleton),
 business_bytes bigint not null check(business_bytes > 0)
);
insert into private.media_settings values(true, 2147483648); -- 2 GB per business
revoke all on private.media_settings from public, anon, authenticated, service_role;

-- Definer: must count every file of the business, including other people's pending uploads.
create function private.check_business_media_bytes() returns trigger language plpgsql security definer set search_path='' as $body$
declare used bigint; cap bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.business_id::text, 37));
 select business_bytes into cap from private.media_settings where singleton;
 select coalesce(sum(size_bytes), 0) into used from public.job_media where business_id = new.business_id;
 if cap is not null and used + new.size_bytes > cap then raise exception using message='MEDIA_STORAGE_LIMIT'; end if;
 return new;
end;
$body$;
revoke all on function private.check_business_media_bytes() from public, anon, authenticated, service_role;
create trigger job_media_business_bytes before insert on public.job_media for each row execute function private.check_business_media_bytes();

select (select business_bytes from private.media_settings) = 2147483648 as business_cap_ready,
 exists(select 1 from pg_catalog.pg_trigger where tgname = 'job_media_business_bytes') as trigger_ready,
 false as data_changed;
commit;
