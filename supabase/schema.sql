-- Viaje a Europa · Atlas 3D de Recuerdos
-- Esquema Supabase Postgres + RLS + Storage Bucket
-- Ejecutar en el SQL Editor del proyecto Supabase.

-- ============================================================================
-- 1. TABLAS
-- ============================================================================

create table if not exists public.trips (
  id text primary key,
  owner_id uuid references auth.users not null,
  title text,
  subtitle text,
  settings jsonb,
  stop_overrides jsonb,
  is_public boolean not null default false,
  share_token text unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.photos (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  data jsonb not null,
  thumb_path text,
  full_path text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.notes (
  id text primary key,
  trip_id text not null references public.trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Índices útiles para sincronización incremental y consultas por viaje
create index if not exists idx_trips_owner_id on public.trips(owner_id);
create index if not exists idx_trips_share_token on public.trips(share_token) where share_token is not null;
create index if not exists idx_photos_trip_updated on public.photos(trip_id, updated_at);
create index if not exists idx_photos_owner_id on public.photos(owner_id);
create index if not exists idx_notes_trip_updated on public.notes(trip_id, updated_at);
create index if not exists idx_notes_owner_id on public.notes(owner_id);

-- Trigger automático para mantener updated_at al día
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_trips_updated_at on public.trips;
create trigger trg_trips_updated_at
  before update on public.trips
  for each row execute function public.set_updated_at();

drop trigger if exists trg_photos_updated_at on public.photos;
create trigger trg_photos_updated_at
  before update on public.photos
  for each row execute function public.set_updated_at();

drop trigger if exists trg_notes_updated_at on public.notes;
create trigger trg_notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 2. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.trips enable row level security;
alter table public.photos enable row level security;
alter table public.notes enable row level security;

-- TRIPS: El propietario tiene acceso completo (SELECT, INSERT, UPDATE, DELETE)
drop policy if exists "trips_owner_all" on public.trips;
create policy "trips_owner_all"
  on public.trips
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- TRIPS: Lectura pública/anónima únicamente si el viaje está marcado como público
drop policy if exists "trips_public_select" on public.trips;
create policy "trips_public_select"
  on public.trips
  for select
  to anon, authenticated
  using (is_public = true);

-- PHOTOS: El propietario tiene acceso completo
drop policy if exists "photos_owner_all" on public.photos;
create policy "photos_owner_all"
  on public.photos
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- PHOTOS: Lectura pública/anónima únicamente si el viaje padre es público y la foto no fue eliminada
drop policy if exists "photos_public_select" on public.photos;
create policy "photos_public_select"
  on public.photos
  for select
  to anon, authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.trips t
      where t.id = photos.trip_id
        and t.is_public = true
    )
  );

-- NOTES: El propietario tiene acceso completo
drop policy if exists "notes_owner_all" on public.notes;
create policy "notes_owner_all"
  on public.notes
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- NOTES: Lectura pública/anónima únicamente si el viaje padre es público y la nota no fue eliminada
drop policy if exists "notes_public_select" on public.notes;
create policy "notes_public_select"
  on public.notes
  for select
  to anon, authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.trips t
      where t.id = notes.trip_id
        and t.is_public = true
    )
  );

-- ============================================================================
-- 3. SUPABASE STORAGE BUCKET ('trip-photos') & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('trip-photos', 'trip-photos', false)
on conflict (id) do nothing;

-- Lectura de archivos por el propietario bajo <owner_id>/...
drop policy if exists "trip_photos_owner_select" on storage.objects;
create policy "trip_photos_owner_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Lectura pública para assets vinculados a fotos activas de viajes públicos
drop policy if exists "trip_photos_public_select" on storage.objects;
create policy "trip_photos_public_select"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'trip-photos'
    and exists (
      select 1
      from public.photos p
      join public.trips t on t.id = p.trip_id
      where t.is_public = true
        and p.deleted_at is null
        and (p.thumb_path = storage.objects.name or p.full_path = storage.objects.name)
    )
  );

-- Subida de archivos por usuarios autenticados exclusivamente dentro de su carpeta <owner_id>/...
drop policy if exists "trip_photos_owner_insert" on storage.objects;
create policy "trip_photos_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Actualización de archivos propios bajo <owner_id>/...
drop policy if exists "trip_photos_owner_update" on storage.objects;
create policy "trip_photos_owner_update"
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
drop policy if exists "trip_photos_owner_delete" on storage.objects;
create policy "trip_photos_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
