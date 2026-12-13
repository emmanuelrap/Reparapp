-- SQL14: private job attachments. Install once, entire file, after SQL13.
-- Contract: docs/job-media-contract.md. Objects are uploaded through Storage API, never SQL.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $preflight$
begin
 if current_user <> 'postgres' then raise exception 'Run as postgres'; end if;
 if to_regprocedure('public.read_job_payments(jsonb)') is null then raise exception 'Install SQL13 first'; end if;
 if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then raise exception 'Storage is unavailable'; end if;
 if to_regclass('public.job_media') is not null or to_regprocedure('public.check_job_media()') is not null or exists(select 1 from storage.buckets where id='workshop-media') then raise exception 'Media already exists or is partial; do not reinstall'; end if;
 if not (select relrowsecurity from pg_class where oid='storage.objects'::regclass) then raise exception 'Storage RLS must be enabled'; end if;
 if not has_table_privilege('authenticated','storage.objects','SELECT') or not has_table_privilege('authenticated','storage.objects','INSERT') then raise exception 'Missing managed Storage privileges; stop and review'; end if;
end;
$preflight$;

create table public.job_media (
 id uuid primary key, business_id uuid not null, job_id uuid not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 kind text not null check(kind in ('photo','video')),
 category text not null check(category in ('vehicle','reception','progress')),
 caption text check(caption is null or (length(caption) between 1 and 500 and caption=btrim(caption))),
 object_path text not null unique, mime text not null,
 size_bytes integer not null, width integer not null check(width>0), height integer not null check(height>0),
 duration_ms integer, content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 state text not null default 'pending' check(state in ('pending','ready')),
 foreign key(business_id,job_id) references public.jobs(business_id,id),
 check(object_path=business_id::text || '/' || job_id::text || '/' || id::text || case when kind='photo' then '.jpg' else '.mp4' end),
 check((kind='photo' and mime='image/jpeg' and size_bytes between 1 and 5242880 and greatest(width,height)<=1600 and duration_ms is null)
    or (kind='video' and mime='video/mp4' and size_bytes between 1 and 20971520 and least(width,height)<=1080 and greatest(width,height)<=1920 and duration_ms is not null and duration_ms between 1 and 30000 and category<>'vehicle'))
);
create index job_media_job on public.job_media(business_id,job_id,created_at,id);
alter table public.job_media enable row level security;
revoke all on public.job_media from public,anon,authenticated,service_role;
grant select on public.job_media to authenticated;
grant insert(id,business_id,job_id,created_by,kind,category,caption,object_path,mime,size_bytes,width,height,duration_ms,content_hash) on public.job_media to authenticated;
grant update(state) on public.job_media to authenticated;

create policy media_read on public.job_media for select to authenticated using (
 exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select auth.uid()) and m.is_active) and
 exists(select 1 from public.profiles p where p.id=(select auth.uid()))
);
create policy media_insert on public.job_media for insert to authenticated with check (
 state='pending' and created_by=(select auth.uid()) and
 exists(select 1 from public.jobs j where j.id=job_media.job_id and j.business_id=job_media.business_id) and
 exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select auth.uid()) and m.is_active) and
 exists(select 1 from public.profiles p where p.id=(select auth.uid()))
);
create policy media_complete on public.job_media for update to authenticated using (
 created_by=(select auth.uid()) and
 exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select auth.uid()) and m.is_active) and
 exists(select 1 from public.profiles p where p.id=(select auth.uid()))
) with check (
 state='ready' and created_by=(select auth.uid()) and
 exists(select 1 from public.business_members m where m.business_id=job_media.business_id and m.user_id=(select auth.uid()) and m.is_active) and
 exists(select 1 from public.profiles p where p.id=(select auth.uid()))
);

-- Invoker trigger sees only objects the authenticated caller can read; no elevated Auth/Storage access.
create function public.check_job_media() returns trigger language plpgsql security invoker set search_path='' as $body$
declare metadata jsonb;
begin
 if tg_op='INSERT' then
  if new.state<>'pending' then raise exception using message='MEDIA_INVALID_STATE'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.business_id::text || ':' || new.job_id::text, 14));
  if (select count(*) from public.job_media where business_id=new.business_id and job_id=new.job_id)>=20 then raise exception using message='MEDIA_LIMIT'; end if;
 else
  if new.state<>'ready' then raise exception using message='MEDIA_INVALID_STATE'; end if;
  select o.metadata into metadata from storage.objects o where o.bucket_id='workshop-media' and o.name=new.object_path;
  if not found or not coalesce((metadata->>'size') ~ '^[0-9]+$',false) then
   raise exception using message='MEDIA_OBJECT_UNCONFIRMED';
  end if;
  if (metadata->>'size')::numeric <> new.size_bytes or (metadata->>'mimetype') is distinct from new.mime then
   raise exception using message='MEDIA_OBJECT_UNCONFIRMED';
  end if;
 end if;
 return new;
end;
$body$;
revoke all on function public.check_job_media() from public,anon,authenticated,service_role;
create trigger job_media_boundary before insert or update on public.job_media for each row execute function public.check_job_media();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('workshop-media','workshop-media',false,20971520,array['image/jpeg','video/mp4']);
create policy workshop_media_upload on storage.objects for insert to authenticated with check (
 bucket_id='workshop-media' and exists(select 1 from public.job_media m where m.object_path=storage.objects.name and m.state='pending' and m.created_by=(select auth.uid()))
);
create policy workshop_media_read on storage.objects for select to authenticated using (
 bucket_id='workshop-media' and exists(select 1 from public.job_media m where m.object_path=storage.objects.name and (m.state='ready' or m.created_by=(select auth.uid())))
);
-- Restrictive guards keep unrelated permissive Storage policies from opening this bucket.
create policy workshop_media_guard on storage.objects as restrictive for all to authenticated
 using(bucket_id<>'workshop-media' or exists(select 1 from public.job_media m where m.object_path=storage.objects.name and (m.state='ready' or m.created_by=(select auth.uid()))))
 with check(bucket_id<>'workshop-media' or exists(select 1 from public.job_media m where m.object_path=storage.objects.name and m.state='pending' and m.created_by=(select auth.uid())));
create policy workshop_media_no_replace on storage.objects as restrictive for update to authenticated,anon using(bucket_id<>'workshop-media') with check(bucket_id<>'workshop-media');
create policy workshop_media_no_delete on storage.objects as restrictive for delete to authenticated,anon using(bucket_id<>'workshop-media');
create policy workshop_media_no_anon on storage.objects as restrictive for all to anon using(bucket_id<>'workshop-media') with check(bucket_id<>'workshop-media');
do $verification$
begin
 if has_table_privilege('anon','public.job_media','SELECT,INSERT,UPDATE,DELETE') or has_any_column_privilege('anon','public.job_media','INSERT,UPDATE')
    or has_table_privilege('authenticated','public.job_media','DELETE') or has_column_privilege('authenticated','public.job_media','object_path','UPDATE')
    or (select public from storage.buckets where id='workshop-media') then raise exception 'Media boundary verification failed'; end if;
end;
$verification$;
commit;
notify pgrst, 'reload schema';
select not public as private_media_bucket, file_size_limit=20971520 as upload_limit_ready,
 has_column_privilege('authenticated','public.job_media','state','UPDATE') as authenticated_media_complete,
 has_table_privilege('anon','public.job_media','SELECT') as anon_media_read
 from storage.buckets where id='workshop-media';
