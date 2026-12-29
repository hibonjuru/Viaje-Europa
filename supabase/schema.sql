-- ============================================================================
-- Viaje a Europa · Atlas 3D de Recuerdos
-- Esquema Supabase Postgres + RLS + Storage Bucket (100% aislado con prefijo viaje_)
--
-- SEGURIDAD DE COEXISTENCIA:
-- Este script es 100% seguro de ejecutar directamente en el SQL Editor del
-- proyecto Supabase de `cajero-pos` (u otra app existente): todas las tablas,
-- índices, funciones, triggers y políticas usan el prefijo `viaje_` y no
-- modifican, eliminan ni colisionan con ninguna tabla existente.
-- Además es completamente idempotente (puede re-ejecutarse sin errores).
-- ============================================================================

-- ============================================================================
-- 1. TABLAS (prefijo viaje_)
-- ============================================================================

create table if not exists public.viaje_trips (
  id text primary key,
  owner_id uuid references auth.users not null,
  title text,
  subtitle text,
  settings jsonb not null default '{}'::jsonb,
  stop_overrides jsonb not null default '{}'::jsonb,
  camera_clock_offsets jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  share_token text unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.viaje_photos (
  id text primary key,
  trip_id text not null references public.viaje_trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  data jsonb not null default '{}'::jsonb,
  thumb_path text,
  full_path text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.viaje_notes (
  id text primary key,
  trip_id text not null references public.viaje_trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Índices con prefijo idx_viaje_* para sincronización incremental y consultas por viaje
create index if not exists idx_viaje_trips_owner_id on public.viaje_trips(owner_id);
create index if not exists idx_viaje_trips_share_token on public.viaje_trips(share_token) where share_token is not null;
create index if not exists idx_viaje_photos_trip_updated on public.viaje_photos(trip_id, updated_at);
create index if not exists idx_viaje_photos_owner_id on public.viaje_photos(owner_id);
create index if not exists idx_viaje_notes_trip_updated on public.viaje_notes(trip_id, updated_at);
create index if not exists idx_viaje_notes_owner_id on public.viaje_notes(owner_id);

-- Trigger automático para mantener updated_at al día
create or replace function public.viaje_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_viaje_trips_updated_at on public.viaje_trips;
create trigger trg_viaje_trips_updated_at
  before update on public.viaje_trips
  for each row execute function public.viaje_set_updated_at();

drop trigger if exists trg_viaje_photos_updated_at on public.viaje_photos;
create trigger trg_viaje_photos_updated_at
  before update on public.viaje_photos
  for each row execute function public.viaje_set_updated_at();

drop trigger if exists trg_viaje_notes_updated_at on public.viaje_notes;
create trigger trg_viaje_notes_updated_at
  before update on public.viaje_notes
  for each row execute function public.viaje_set_updated_at();

-- ============================================================================
-- 2. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.viaje_trips enable row level security;
alter table public.viaje_photos enable row level security;
alter table public.viaje_notes enable row level security;

-- VIAJE_TRIPS: El propietario tiene acceso completo (SELECT, INSERT, UPDATE, DELETE)
drop policy if exists "viaje_trips_owner_all" on public.viaje_trips;
create policy "viaje_trips_owner_all"
  on public.viaje_trips
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- VIAJE_TRIPS: Lectura pública/anónima únicamente si el viaje está marcado como público
drop policy if exists "viaje_trips_public_select" on public.viaje_trips;
create policy "viaje_trips_public_select"
  on public.viaje_trips
  for select
  to anon, authenticated
  using (is_public = true);

-- VIAJE_PHOTOS: El propietario tiene acceso completo
drop policy if exists "viaje_photos_owner_all" on public.viaje_photos;
create policy "viaje_photos_owner_all"
  on public.viaje_photos
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- VIAJE_PHOTOS: Lectura pública/anónima únicamente si el viaje padre es público y la foto no fue eliminada
drop policy if exists "viaje_photos_public_select" on public.viaje_photos;
create policy "viaje_photos_public_select"
  on public.viaje_photos
  for select
  to anon, authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.viaje_trips t
      where t.id = viaje_photos.trip_id
        and t.is_public = true
    )
  );

-- VIAJE_NOTES: El propietario tiene acceso completo
drop policy if exists "viaje_notes_owner_all" on public.viaje_notes;
create policy "viaje_notes_owner_all"
  on public.viaje_notes
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- VIAJE_NOTES: Lectura pública/anónima únicamente si el viaje padre es público y la nota no fue eliminada ni privada
drop policy if exists "viaje_notes_public_select" on public.viaje_notes;
create policy "viaje_notes_public_select"
  on public.viaje_notes
  for select
  to anon, authenticated
  using (
    deleted_at is null
    and coalesce(data->>'isPrivate', 'false') <> 'true'
    and coalesce(data->>'private', 'false') <> 'true'
    and exists (
      select 1
      from public.viaje_trips t
      where t.id = viaje_notes.trip_id
        and t.is_public = true
    )
  );

-- ============================================================================
-- 3. SUPABASE STORAGE BUCKET ('trip-photos') & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('trip-photos', 'trip-photos', false)
on conflict (id) do nothing;

-- Lectura de archivos propios bajo <owner_id>/...
drop policy if exists "viaje_trip_photos_owner_select" on storage.objects;
create policy "viaje_trip_photos_owner_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Subida de archivos propios bajo <owner_id>/...
drop policy if exists "viaje_trip_photos_owner_insert" on storage.objects;
create policy "viaje_trip_photos_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Actualización de archivos propios bajo <owner_id>/...
drop policy if exists "viaje_trip_photos_owner_update" on storage.objects;
create policy "viaje_trip_photos_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Eliminación de archivos propios bajo <owner_id>/...
drop policy if exists "viaje_trip_photos_owner_delete" on storage.objects;
create policy "viaje_trip_photos_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Buzón inbox temporal bajo inbox/<owner_id>/... (SELECT, INSERT, UPDATE, DELETE por el propietario)
drop policy if exists "viaje_trip_photos_inbox_select" on storage.objects;
create policy "viaje_trip_photos_inbox_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'inbox'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "viaje_trip_photos_inbox_insert" on storage.objects;
create policy "viaje_trip_photos_inbox_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'inbox'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "viaje_trip_photos_inbox_update" on storage.objects;
create policy "viaje_trip_photos_inbox_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'inbox'
    and (storage.foldername(name))[2] = auth.uid()::text
  )
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'inbox'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "viaje_trip_photos_inbox_delete" on storage.objects;
create policy "viaje_trip_photos_inbox_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'inbox'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- Lectura pública para thumb_path / full_path vinculados a fotos activas de viajes públicos
drop policy if exists "viaje_trip_photos_public_select" on storage.objects;
create policy "viaje_trip_photos_public_select"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'trip-photos'
    and exists (
      select 1
      from public.viaje_photos p
      join public.viaje_trips t on t.id = p.trip_id
      where t.is_public = true
        and p.deleted_at is null
        and (p.thumb_path = storage.objects.name or p.full_path = storage.objects.name)
    )
  );
