-- =============================================================
-- Echara's Place — menu database setup
-- Paste ALL of this into Supabase → SQL Editor → New query → Run
-- First create your admin login in Authentication → Users → Add user.
-- Safe to run again: it will not duplicate the menu.
-- =============================================================

-- ---------- Tables ----------
create table if not exists public.categories (
  id         bigint generated always as identity primary key,
  name       text not null,
  sort       int  not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id          bigint generated always as identity primary key,
  category_id bigint references public.categories(id) on delete cascade,
  name        text not null,
  description text,
  price       int  not null default 0,          -- naira; used when there are no options
  options     jsonb not null default '[]'::jsonb, -- e.g. [{"name":"Regular","price":3500}]
  image_url   text,
  available   boolean not null default true,
  sort        int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.settings (
  key   text primary key,
  value text
);

create table if not exists public.admins (
  email text primary key
);

-- ---------- Who is allowed to edit the menu ----------
-- Every login you created in Authentication → Users BEFORE running this becomes an admin.
-- To add another admin later, run:  insert into public.admins values ('their@email.com');
insert into public.admins (email)
  select lower(email) from auth.users where email is not null
on conflict do nothing;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- ---------- Security (anyone can READ, only admins can CHANGE) ----------
alter table public.categories enable row level security;
alter table public.items      enable row level security;
alter table public.settings   enable row level security;
alter table public.admins     enable row level security;

drop policy if exists "public read categories" on public.categories;
drop policy if exists "admin write categories" on public.categories;
drop policy if exists "public read items"      on public.items;
drop policy if exists "admin write items"      on public.items;
drop policy if exists "public read settings"   on public.settings;
drop policy if exists "admin write settings"   on public.settings;
drop policy if exists "admin read admins"      on public.admins;

create policy "public read categories" on public.categories for select using (true);
create policy "admin write categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "public read items"      on public.items      for select using (true);
create policy "admin write items"      on public.items      for all using (public.is_admin()) with check (public.is_admin());
create policy "public read settings"   on public.settings   for select using (true);
create policy "admin write settings"   on public.settings   for all using (public.is_admin()) with check (public.is_admin());
create policy "admin read admins"      on public.admins     for select using (public.is_admin());

-- ---------- Photo storage ----------
insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

drop policy if exists "public read menu images"  on storage.objects;
drop policy if exists "admin upload menu images" on storage.objects;
drop policy if exists "admin update menu images" on storage.objects;
drop policy if exists "admin delete menu images" on storage.objects;
create policy "public read menu images"  on storage.objects for select using (bucket_id = 'menu-images');
create policy "admin upload menu images" on storage.objects for insert with check (bucket_id = 'menu-images' and public.is_admin());
create policy "admin update menu images" on storage.objects for update using (bucket_id = 'menu-images' and public.is_admin());
create policy "admin delete menu images" on storage.objects for delete using (bucket_id = 'menu-images' and public.is_admin());

-- ---------- Shop settings ----------
insert into public.settings (key, value) values
  ('whatsapp',        '2348067744116'),
  ('phone_display',   '0806 774 4116 | 0803 896 8938'),
  ('bank_name',       'OPAY'),
  ('account_number',  '6559615074'),
  ('account_name',    'ECHARA ENTERPRISES NIG LTD'),
  ('delivery_fee',    '0'),          -- 0 = "confirmed on WhatsApp"
  ('location',        'KASU, Kaduna'),
  ('notice',          '')            -- optional banner, e.g. "Closed on Friday"
on conflict (key) do nothing;

-- ---------- Starting menu (from the A3 poster) ----------
do $$
declare c bigint;
begin
  if exists (select 1 from public.categories) then return; end if;

  insert into public.categories (name, sort) values ('Rice & Yam', 1) returning id into c;
  insert into public.items (category_id, name, price, sort) values
    (c, 'Golden Yam', 3000, 1),
    (c, 'Standard Jollof Rice', 3000, 2),
    (c, 'White Rice', 3000, 3),
    (c, 'Chinese Egg Rice', 4000, 4);

  insert into public.categories (name, sort) values ('Noodles', 2) returning id into c;
  insert into public.items (category_id, name, price, options, sort) values
    (c, 'Vegetable Noodles', 1000, '[]', 1),
    (c, 'Egg Noodles', 1500, '[{"name":"1 Egg","price":1500},{"name":"2 Eggs","price":2000}]', 2),
    (c, 'Special Noodles', 4000, '[]', 3);

  insert into public.categories (name, sort) values ('Spaghetti / Pasta', 3) returning id into c;
  insert into public.items (category_id, name, price, sort) values
    (c, 'Chicken Spaghetti', 3600, 1),
    (c, 'Shredded Beef Spaghetti', 3000, 2),
    (c, 'Vegetable Spaghetti', 2500, 3);

  insert into public.categories (name, sort) values ('Shawarma', 4) returning id into c;
  insert into public.items (category_id, name, price, options, sort) values
    (c, 'Shawarma', 3500, '[{"name":"Regular","price":3500},{"name":"Premium","price":4500}]', 1);

  insert into public.categories (name, sort) values ('Chicken & Pepper Chicken', 5) returning id into c;
  insert into public.items (category_id, name, price, options, sort) values
    (c, 'Chicken Parts', 1500, '[{"name":"Small","price":1500},{"name":"Big","price":2500}]', 1),
    (c, 'Pepper Chicken', 6000, '[{"name":"Half","price":6000},{"name":"Full","price":12000}]', 2);

  insert into public.categories (name, sort) values ('Local Delicacies', 6) returning id into c;
  insert into public.items (category_id, name, description, price, sort) values
    (c, 'Amala', 'with Ewedu and Gbegiri', 2000, 1),
    (c, 'Masa', 'with Karkashi', 1500, 2),
    (c, 'Semo', 'with Egusi', 2000, 3);

  insert into public.categories (name, sort) values ('Drinks & Beverages', 7) returning id into c;
  insert into public.items (category_id, name, price, sort) values
    (c, 'Arabian Tea (1 Litre)', 2500, 1),
    (c, 'Ginger Tea (1 Litre)', 2500, 2),
    (c, 'Zobo (Hibiscus Juice)', 1000, 3),
    (c, 'Soft Drinks', 500, 4),
    (c, '5Alive (Big)', 2000, 5),
    (c, 'Bottle Water', 300, 6);
end $$;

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
