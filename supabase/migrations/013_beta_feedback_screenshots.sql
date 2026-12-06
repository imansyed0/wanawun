-- Beta feedback: let Android testers attach a screenshot. TEMPORARY, like 011:
-- drop the bucket, its policies and the column when the beta ends.
--
-- iOS testers send screenshots through TestFlight; Android has nothing like it
-- (Play has no feedback API), so the in-app feedback form takes one image.
--
-- Write-only from the app, the same as the beta_feedback table: anyone may
-- upload into the bucket, but there is no select/update/delete policy, so a
-- tester can't list or read anyone else's screenshots (or their own back).
-- The bucket is private; read it with the service role
-- (scripts/beta-feedback.mjs downloads with `supabase storage cp --linked`).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'beta-feedback-screenshots',
  'beta-feedback-screenshots',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- One flat folder of random names: "<uuid>.<ext>". The app makes the uuid, so
-- an upload can't overwrite or guess another tester's file.
create policy "Anyone can upload a beta feedback screenshot" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'beta-feedback-screenshots'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );

-- Where the row's screenshot is in the bucket above. Null when none was attached
-- (always on iOS, and for rows sent before this).
alter table public.beta_feedback
  add column screenshot_path text check (
    screenshot_path is null
    or screenshot_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );
