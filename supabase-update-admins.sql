-- Echara's Place — UPDATE: manage admins from the admin page
-- Paste into Supabase → SQL Editor → New query → Run (safe to run more than once)

-- ---------- Managing admins from the admin page ----------
drop policy if exists "admin add admins"    on public.admins;
drop policy if exists "admin remove admins" on public.admins;
create policy "admin add admins" on public.admins for insert
  with check (public.is_admin() and email = lower(email));
create policy "admin remove admins" on public.admins for delete
  using (public.is_admin() and lower(email) <> lower(auth.jwt() ->> 'email'));  -- you cannot remove yourself

-- Admin list with whether each person has created their login yet
create or replace function public.admin_list()
returns table (email text, has_account boolean, last_sign_in timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select a.email,
         exists (select 1 from auth.users u where lower(u.email) = a.email and u.email_confirmed_at is not null),
         (select max(u.last_sign_in_at) from auth.users u where lower(u.email) = a.email)
  from public.admins a
  where public.is_admin()
  order by a.email;
$$;
revoke all on function public.admin_list() from public, anon;
grant execute on function public.admin_list() to authenticated;
