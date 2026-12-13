-- Ejecuta este archivo completo en Supabase > SQL Editor.

create extension if not exists pgcrypto;

-- ============ TABLAS ============
create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(),
  token text unique not null,
  name text not null,
  phone text,
  status text not null default 'pendiente' check (status in ('pendiente','confirmado','no_asiste')),
  companion_name text,
  companion_relation text check (companion_relation in ('esposa','esposo','familia')),
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Actualiza instalaciones anteriores: los "lugares" ya no existen y entra el acompañante.
alter table public.guests drop column if exists seats;
alter table public.guests add column if not exists companion_name text;
alter table public.guests add column if not exists companion_relation text;
do $$ begin
  alter table public.guests add constraint guests_companion_relation_check
    check (companion_relation in ('esposa','esposo','familia'));
exception when duplicate_object then null; end $$;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.guests(id) on delete cascade,
  author text not null,
  body text not null check (char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.guests(id) on delete cascade,
  author text not null,
  path text not null unique,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists photos_created_idx on public.photos (created_at desc);

create table if not exists public.admin_attempts (
  ip text primary key,
  fails int not null default 0,
  locked_until timestamptz
);

-- ============ RLS ============
-- guests y admin_attempts: sin politicas = el navegador no puede leerlas ni escribirlas.
alter table public.guests enable row level security;
alter table public.admin_attempts enable row level security;
alter table public.messages enable row level security;
alter table public.photos enable row level security;

drop policy if exists "ver mensajes visibles" on public.messages;
create policy "ver mensajes visibles" on public.messages for select to anon, authenticated using (not hidden);
drop policy if exists "ver fotos visibles" on public.photos;
create policy "ver fotos visibles" on public.photos for select to anon, authenticated using (not hidden);

-- ============ FUNCIONES (lo unico que el invitado puede hacer) ============
-- Cambia el tipo de retorno, hay que recrearlas.
drop function if exists public.get_invitation(text);
drop function if exists public.confirm_attendance(text, boolean, text);

create function public.get_invitation(p_token text)
returns table (id uuid, name text, status text, companion_name text, companion_relation text)
language sql security definer set search_path = public as $$
  select g.id, g.name, g.status, g.companion_name, g.companion_relation
  from public.guests g where g.token = p_token;
$$;

create function public.confirm_attendance(
  p_token text,
  p_attending boolean,
  p_message text,
  p_companion_name text default null,
  p_companion_relation text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  g public.guests;
  v_name text;
  v_rel text;
begin
  select * into g from public.guests where token = p_token;
  if not found then raise exception 'invitacion_invalida'; end if;

  v_rel := nullif(lower(trim(coalesce(p_companion_relation, ''))), '');
  v_name := nullif(trim(coalesce(p_companion_name, '')), '');

  -- El acompañante es opcional, pero si viene solo puede ser esposa, esposo o familia.
  if p_attending and v_rel is not null then
    if v_rel not in ('esposa', 'esposo', 'familia') then raise exception 'acompanante_invalido'; end if;
    if v_name is null then raise exception 'acompanante_sin_nombre'; end if;
  else
    v_name := null;
    v_rel := null;
  end if;

  update public.guests
     set status = case when p_attending then 'confirmado' else 'no_asiste' end,
         confirmed_at = now(),
         companion_name = v_name,
         companion_relation = v_rel
   where id = g.id;

  if p_message is not null and length(trim(p_message)) > 0 then
    delete from public.messages where guest_id = g.id;
    insert into public.messages (guest_id, author, body)
    values (g.id, g.name, left(trim(p_message), 500));
  end if;
end $$;

create or replace function public.can_upload(p_guest text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.guests where id::text = p_guest and status = 'confirmado');
$$;

create or replace function public.register_photo(p_token text, p_path text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.guests;
begin
  select * into g from public.guests where token = p_token and status = 'confirmado';
  if not found then raise exception 'no_autorizado'; end if;
  if split_part(p_path, '/', 1) <> g.id::text then raise exception 'ruta_invalida'; end if;
  insert into public.photos (guest_id, author, path) values (g.id, g.name, p_path);
end $$;

grant execute on function public.get_invitation(text) to anon, authenticated;
grant execute on function public.confirm_attendance(text, boolean, text, text, text) to anon, authenticated;
grant execute on function public.can_upload(text) to anon, authenticated;
grant execute on function public.register_photo(text, text) to anon, authenticated;

-- ============ STORAGE ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('album', 'album', true, 5242880, array['image/jpeg','image/webp','image/png'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg','image/webp','image/png'];

-- Solo invitados confirmados pueden subir, y solo dentro de su propia carpeta (id del invitado).
drop policy if exists "album subir confirmados" on storage.objects;
create policy "album subir confirmados" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'album' and public.can_upload((storage.foldername(name))[1]));

-- ============ TIEMPO REAL ============
do $$ begin
  alter publication supabase_realtime add table public.photos;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
