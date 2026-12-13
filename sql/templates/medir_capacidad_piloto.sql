-- Aggregate pilot usage only; run on an explicitly approved target.
begin read only;
set local statement_timeout = '15s';
-- Fail rather than return a misleading partial total under RLS.
set local row_security = off;
select
 (select count(*) from public.jobs where created_at >= now() - interval '30 days') as jobs_created_30d,
 (select count(*) from public.job_media where state = 'ready' and kind = 'photo') as ready_photos,
 (select count(*) from public.job_media where state = 'ready' and kind = 'video') as ready_videos,
 (select coalesce(sum(size_bytes),0) from public.job_media where state = 'ready') as ready_registered_bytes,
 (select coalesce(sum(size_bytes),0) from public.job_media where state = 'ready' and created_at >= now() - interval '30 days') as ready_registered_bytes_created_30d,
 (select coalesce(sum(size_bytes),0) from public.job_media where state = 'pending') as pending_declared_bytes,
 (select count(*) from private.message_preparations where created_at >= now() - interval '30 days') as message_preparations_30d;
commit;
