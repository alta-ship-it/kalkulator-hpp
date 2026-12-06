-- Pandera Production Hub: database bersama untuk sinkron antar-HP.
-- Cara pakai: Supabase > SQL Editor > New query > tempel semua isi file ini > Run.
-- Aman dijalankan ulang.

create table if not exists public.members (
  ws text not null,
  email text not null,
  nama text,
  kode text,
  role text not null check (role in ('mkt', 'admin', 'owner')),
  primary key (ws, email)
);

create table if not exists public.kv (
  ws text not null,
  k text not null,
  v jsonb,
  srv bigint,
  by text,
  primary key (ws, k)
);

create table if not exists public.orders (
  ws text not null,
  id text not null,
  d jsonb,
  upd bigint,
  by text,
  del boolean not null default false,
  srv bigint,
  primary key (ws, id)
);

-- Lampiran (tech pack, desain, PO brand, surat jalan bertanda tangan). Isi file ada di Storage bucket 'lampiran', path <ws>/<id>.
create table if not exists public.files (
  ws text not null,
  id text not null,
  order_id text,
  kind text,
  name text,
  tag text,
  w integer,
  h integer,
  by text,
  del boolean not null default false,
  srv bigint,
  primary key (ws, id)
);

create table if not exists public.counters (
  ws text not null,
  k text not null,
  n integer not null default 0,
  primary key (ws, k)
);

-- Waktu server (milidetik) untuk menarik perubahan terbaru.
create or replace function public.set_srv() returns trigger language plpgsql as $$
begin
  new.srv := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  return new;
end $$;
drop trigger if exists kv_srv on public.kv;
create trigger kv_srv before insert or update on public.kv for each row execute function public.set_srv();
drop trigger if exists files_srv on public.files;
create trigger files_srv before insert or update on public.files for each row execute function public.set_srv();
drop trigger if exists orders_srv on public.orders;
create trigger orders_srv before insert or update on public.orders for each row execute function public.set_srv();

create or replace function public.my_email() returns text language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.my_role(p_ws text) returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where ws = p_ws and lower(email) = public.my_email()
$$;

-- Data anggota yang sedang masuk. Orang pertama yang masuk ke usaha yang belum punya anggota menjadi Owner.
create or replace function public.my_member(p_ws text) returns json
language plpgsql security definer set search_path = public as $$
declare r public.members;
begin
  if public.my_email() = '' then return null; end if;
  if not exists (select 1 from public.members where ws = p_ws) then
    insert into public.members (ws, email, nama, kode, role) values (p_ws, public.my_email(), 'Owner', 'OW', 'owner');
  end if;
  select * into r from public.members where ws = p_ws and lower(email) = public.my_email();
  if not found then return null; end if;
  return row_to_json(r);
end $$;

-- Nomor dokumen: simpan angka terbesar yang sudah dipakai.
create or replace function public.bump_seq(p_ws text, p_k text, p_n integer) returns integer
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if public.my_role(p_ws) is null then raise exception 'bukan anggota'; end if;
  insert into public.counters (ws, k, n) values (p_ws, p_k, p_n)
    on conflict (ws, k) do update set n = greatest(public.counters.n, excluded.n)
    returning n into v;
  return v;
end $$;

alter table public.members enable row level security;
alter table public.kv enable row level security;
alter table public.orders enable row level security;
alter table public.counters enable row level security;

drop policy if exists m_sel on public.members;
create policy m_sel on public.members for select to authenticated using (public.my_role(ws) is not null);
drop policy if exists m_own on public.members;
create policy m_own on public.members for all to authenticated using (public.my_role(ws) = 'owner') with check (public.my_role(ws) = 'owner');

-- Setelan usaha: semua anggota boleh baca (kecuali gaji untuk Marketing), hanya Owner dan Admin yang boleh ubah.
drop policy if exists kv_sel on public.kv;
create policy kv_sel on public.kv for select to authenticated
  using (public.my_role(ws) in ('owner', 'admin') or (public.my_role(ws) = 'mkt' and k not in ('gaji')));
drop policy if exists kv_ins on public.kv;
create policy kv_ins on public.kv for insert to authenticated with check (public.my_role(ws) in ('owner', 'admin'));
drop policy if exists kv_upd on public.kv;
create policy kv_upd on public.kv for update to authenticated
  using (public.my_role(ws) in ('owner', 'admin')) with check (public.my_role(ws) in ('owner', 'admin'));

-- Order: Owner dan Admin melihat semua, Marketing hanya order miliknya.
drop policy if exists o_sel on public.orders;
create policy o_sel on public.orders for select to authenticated
  using (public.my_role(ws) in ('owner', 'admin') or (public.my_role(ws) = 'mkt' and lower(by) = public.my_email()));
drop policy if exists o_ins on public.orders;
create policy o_ins on public.orders for insert to authenticated
  with check (public.my_role(ws) in ('owner', 'admin') or (public.my_role(ws) = 'mkt' and lower(by) = public.my_email()));
drop policy if exists o_upd on public.orders;
create policy o_upd on public.orders for update to authenticated
  using (public.my_role(ws) in ('owner', 'admin') or (public.my_role(ws) = 'mkt' and lower(by) = public.my_email()))
  with check (public.my_role(ws) in ('owner', 'admin') or (public.my_role(ws) = 'mkt' and lower(by) = public.my_email()));

-- Lampiran: Owner dan Admin semua, Marketing hanya lampiran order miliknya atau yang dia unggah.
alter table public.files enable row level security;
create or replace function public.file_ok(p_ws text, p_order text, p_by text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role(p_ws) in ('owner', 'admin')
    or (public.my_role(p_ws) = 'mkt' and (lower(coalesce(p_by, '')) = public.my_email()
      or exists (select 1 from public.orders o where o.ws = p_ws and o.id = p_order and lower(o.by) = public.my_email())))
$$;
drop policy if exists f_sel on public.files;
create policy f_sel on public.files for select to authenticated using (public.file_ok(ws, order_id, by));
drop policy if exists f_ins on public.files;
create policy f_ins on public.files for insert to authenticated with check (public.file_ok(ws, order_id, by));
drop policy if exists f_upd on public.files;
create policy f_upd on public.files for update to authenticated using (public.file_ok(ws, order_id, by)) with check (public.file_ok(ws, order_id, by));

insert into storage.buckets (id, name, public) values ('lampiran', 'lampiran', false) on conflict (id) do nothing;
drop policy if exists lamp_ins on storage.objects;
create policy lamp_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'lampiran' and public.my_role(split_part(name, '/', 1)) is not null);
drop policy if exists lamp_upd on storage.objects;
create policy lamp_upd on storage.objects for update to authenticated
  using (bucket_id = 'lampiran' and public.my_role(split_part(name, '/', 1)) is not null);
drop policy if exists lamp_sel on storage.objects;
create policy lamp_sel on storage.objects for select to authenticated
  using (bucket_id = 'lampiran' and (public.my_role(split_part(name, '/', 1)) in ('owner', 'admin')
    or exists (select 1 from public.files f where f.ws = split_part(objects.name, '/', 1) and f.id = split_part(objects.name, '/', 2) and public.file_ok(f.ws, f.order_id, f.by))));
drop policy if exists lamp_del on storage.objects;
create policy lamp_del on storage.objects for delete to authenticated
  using (bucket_id = 'lampiran' and public.my_role(split_part(name, '/', 1)) in ('owner', 'admin'));

drop policy if exists c_sel on public.counters;
create policy c_sel on public.counters for select to authenticated using (public.my_role(ws) is not null);

grant select, insert, update, delete on public.members, public.kv, public.orders, public.files to authenticated;
grant select on public.counters to authenticated;
grant execute on function public.my_member(text), public.bump_seq(text, text, integer), public.my_role(text), public.my_email(), public.file_ok(text, text, text) to authenticated;
revoke execute on function public.my_member(text), public.bump_seq(text, text, integer) from anon;
