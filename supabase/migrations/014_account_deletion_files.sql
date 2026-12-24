-- Account deletion: find every stored file that belongs to a user.
--
-- Supabase refuses to delete an auth user who still owns storage objects, and
-- nothing cascades to storage, so the delete-account function has to remove the
-- files first. The storage schema isn't reachable through the API, hence this
-- lookup. The files themselves must be removed through the Storage API: deleting
-- rows from storage.objects in SQL would leave the audio behind.
create or replace function public.storage_files_of_user(user_id_input uuid)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.owner_id = user_id_input::text
     or (o.bucket_id = 'recordings' and o.name like user_id_input::text || '/%');
$$;

-- Server only. Functions are executable by everyone unless this is taken away.
revoke execute on function public.storage_files_of_user(uuid) from public, anon, authenticated;
grant execute on function public.storage_files_of_user(uuid) to service_role;
