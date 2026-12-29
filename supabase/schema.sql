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

-- ============================================================================
-- 4. STOP LOCKS & UNLOCK REQUESTS (v24 · 100% aditivo e idempotente)
-- ============================================================================

-- Helper de normalización de nombres de lugares sin dependencias externas (sin unaccent)
create or replace function public.viaje_norm_place(txt text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    trim(
      lower(
        translate(
          coalesce(txt, ''),
          'áéíóúüñÁÉÍÓÚÜÑàèìòùâêîôûçÀÈÌÒÙÂÊÎÔÛÇ',
          'aeiouunAEIOUUNaeiouaeioucAEIOUAEIOUC'
        )
      )
    ),
    '\s+',
    ' ',
    'g'
  );
$$;

-- Candados por parada y enlace compartido (share_token)
create table if not exists public.viaje_stop_locks (
  id text primary key,
  trip_id text not null references public.viaje_trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  share_token text not null,
  stop_key text,
  place_norm text not null,
  display_title text not null,
  country text,
  lat double precision,
  lng double precision,
  start_at text,
  clue_text text not null default '',
  is_locked boolean not null default true,
  unlocked_at timestamptz,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_viaje_stop_locks_unique_place
  on public.viaje_stop_locks(trip_id, share_token, place_norm);

create index if not exists idx_viaje_stop_locks_trip_token
  on public.viaje_stop_locks(trip_id, share_token);

drop trigger if exists trg_viaje_stop_locks_updated_at on public.viaje_stop_locks;
create trigger trg_viaje_stop_locks_updated_at
  before update on public.viaje_stop_locks
  for each row execute function public.viaje_set_updated_at();

-- Solicitudes de desbloqueo enviadas por visitantes
create table if not exists public.viaje_unlock_requests (
  id text primary key,
  lock_id text not null references public.viaje_stop_locks(id) on delete cascade,
  trip_id text not null references public.viaje_trips(id) on delete cascade,
  owner_id uuid references auth.users not null,
  share_token text not null,
  stop_key text,
  place_norm text not null,
  message text,
  photo_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_viaje_unlock_requests_owner_status
  on public.viaje_unlock_requests(owner_id, status, created_at desc);

create index if not exists idx_viaje_unlock_requests_lock_status
  on public.viaje_unlock_requests(lock_id, status);

-- RLS (solo el propietario tiene acceso directo; los visitantes pasan por RPC)
alter table public.viaje_stop_locks enable row level security;
alter table public.viaje_unlock_requests enable row level security;

drop policy if exists "viaje_stop_locks_owner_all" on public.viaje_stop_locks;
create policy "viaje_stop_locks_owner_all"
  on public.viaje_stop_locks
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "viaje_unlock_requests_owner_all" on public.viaje_unlock_requests;
create policy "viaje_unlock_requests_owner_all"
  on public.viaje_unlock_requests
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Helper SECURITY DEFINER para validar candado activo en Storage policy sin exponer SELECT anónimo
create or replace function public.viaje_has_active_stop_lock(p_trip_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.viaje_trips t
    join public.viaje_stop_locks l
      on l.trip_id = t.id
     and l.share_token = t.share_token
    where t.id = p_trip_id
      and t.is_public = true
      and l.is_locked = true
      and l.unlocked_at is null
  );
$$;

revoke all on function public.viaje_has_active_stop_lock(text) from public;
grant execute on function public.viaje_has_active_stop_lock(text) to anon, authenticated;

-- Storage policies para trip-photos/unlocks/<trip_id>/...
drop policy if exists "viaje_trip_photos_unlocks_anon_insert" on storage.objects;
create policy "viaje_trip_photos_unlocks_anon_insert"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'unlocks'
    and coalesce((storage.foldername(name))[2], '') <> ''
    and public.viaje_has_active_stop_lock((storage.foldername(name))[2])
  );

drop policy if exists "viaje_trip_photos_unlocks_owner_select" on storage.objects;
create policy "viaje_trip_photos_unlocks_owner_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'unlocks'
    and exists (
      select 1
      from public.viaje_trips t
      where t.id = (storage.foldername(name))[2]
        and t.owner_id = auth.uid()
    )
  );

drop policy if exists "viaje_trip_photos_unlocks_owner_delete" on storage.objects;
create policy "viaje_trip_photos_unlocks_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and (storage.foldername(name))[1] = 'unlocks'
    and exists (
      select 1
      from public.viaje_trips t
      where t.id = (storage.foldername(name))[2]
        and t.owner_id = auth.uid()
    )
  );

-- RPC público: devuelve viaje compartido filtrando fotos y notas de paradas bloqueadas (cero spoilers)
create or replace function public.viaje_get_shared_trip(p_share_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text := nullif(trim(coalesce(p_share_token, '')), '');
  v_trip public.viaje_trips%rowtype;
  v_settings jsonb;
  v_stop_locks jsonb;
  v_photos jsonb;
  v_notes jsonb;
begin
  if v_token is null then
    return null;
  end if;

  select *
  into v_trip
  from public.viaje_trips t
  where t.share_token = v_token
    and t.is_public = true
  limit 1;

  if not found then
    return null;
  end if;

  v_settings := coalesce(v_trip.settings, '{}'::jsonb)
    - 'icloudSharedAlbumUrl'
    - 'icloudLastSyncAt'
    - 'icloudLastSyncSummary'
    - 'icloudAlbumToken'
    - 'geminiApiKey'
    - 'apiKey'
    - 'editKey'
    - 'token'
    - 'accessToken'
    - 'refreshToken'
    - 'secret'
    - 'password'
    - 'privateKey'
    - 'shareSecret'
    - 'writerToken'
    - 'ownerKey';

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'trip_id', l.trip_id,
        'share_token', l.share_token,
        'stop_key', l.stop_key,
        'place_norm', l.place_norm,
        'display_title', l.display_title,
        'country', coalesce(nullif(trim(l.country), ''), ps.first_country),
        'lat', coalesce(l.lat, ps.first_lat),
        'lng', coalesce(l.lng, ps.first_lng),
        'start_at', coalesce(nullif(trim(l.start_at), ''), ps.first_taken_at),
        'clue_text', coalesce(l.clue_text, ''),
        'is_locked', l.is_locked,
        'unlocked_at', l.unlocked_at,
        'updated_at', l.updated_at,
        'photo_count', coalesce(ps.photo_count, 0),
        'note_count', coalesce(ns.note_count, 0),
        'has_pending_request', exists (
          select 1
          from public.viaje_unlock_requests r
          where r.lock_id = l.id
            and r.status = 'pending'
        ),
        'last_request_status', lr.status,
        'last_request_reviewed_at', lr.reviewed_at
      )
      order by coalesce(nullif(trim(l.start_at), ''), ps.first_taken_at) asc nulls last, l.display_title asc
    ),
    '[]'::jsonb
  )
  into v_stop_locks
  from public.viaje_stop_locks l
  left join lateral (
    select
      count(*)::int as photo_count,
      min(nullif(trim(p.data->>'takenAt'), '')) as first_taken_at,
      (array_agg(nullif(trim(p.data->>'country'), '') order by coalesce(p.data->>'takenAt', '') asc)
        filter (where nullif(trim(p.data->>'country'), '') is not null))[1] as first_country,
      (array_agg((p.data->>'lat')::double precision order by coalesce(p.data->>'takenAt', '') asc)
        filter (where coalesce(p.data->>'lat', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
                  and coalesce(p.data->>'lng', '') ~ '^-?[0-9]+(\.[0-9]+)?$'))[1] as first_lat,
      (array_agg((p.data->>'lng')::double precision order by coalesce(p.data->>'takenAt', '') asc)
        filter (where coalesce(p.data->>'lat', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
                  and coalesce(p.data->>'lng', '') ~ '^-?[0-9]+(\.[0-9]+)?$'))[1] as first_lng
    from public.viaje_photos p
    where p.trip_id = v_trip.id
      and p.deleted_at is null
      and public.viaje_norm_place(coalesce(nullif(trim(p.data->>'placeName'), ''), p.data->>'city', '')) = l.place_norm
  ) ps on true
  left join lateral (
    select count(*)::int as note_count
    from public.viaje_notes n
    where n.trip_id = v_trip.id
      and n.deleted_at is null
      and lower(coalesce(n.data->>'isPrivate', 'false')) <> 'true'
      and lower(coalesce(n.data->>'private', 'false')) <> 'true'
      and (
        public.viaje_norm_place(coalesce(nullif(trim(n.data->>'placeName'), ''), nullif(trim(n.data->>'city'), ''), '')) = l.place_norm
        or (
          public.viaje_norm_place(coalesce(nullif(trim(n.data->>'placeName'), ''), nullif(trim(n.data->>'city'), ''), '')) = ''
          and l.stop_key is not null
          and l.stop_key <> ''
          and coalesce(n.data->>'stopKey', '') = l.stop_key
        )
      )
  ) ns on true
  left join lateral (
    select r.status, r.reviewed_at
    from public.viaje_unlock_requests r
    where r.lock_id = l.id
    order by r.created_at desc
    limit 1
  ) lr on true
  where l.trip_id = v_trip.id
    and l.share_token = v_trip.share_token;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'trip_id', p.trip_id,
        'data', p.data,
        'thumb_path', p.thumb_path,
        'full_path', p.full_path,
        'updated_at', p.updated_at,
        'deleted_at', p.deleted_at
      )
      order by coalesce(p.data->>'takenAt', '') asc, p.id asc
    ),
    '[]'::jsonb
  )
  into v_photos
  from public.viaje_photos p
  where p.trip_id = v_trip.id
    and p.deleted_at is null
    and not exists (
      select 1
      from public.viaje_stop_locks l
      where l.trip_id = v_trip.id
        and l.share_token = v_trip.share_token
        and l.is_locked = true
        and l.unlocked_at is null
        and l.place_norm <> ''
        and l.place_norm = public.viaje_norm_place(coalesce(nullif(trim(p.data->>'placeName'), ''), p.data->>'city', ''))
    );

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'trip_id', n.trip_id,
        'data', n.data,
        'updated_at', n.updated_at,
        'deleted_at', n.deleted_at
      )
      order by coalesce(n.data->>'takenAt', n.data->>'createdAt', '') asc, n.id asc
    ),
    '[]'::jsonb
  )
  into v_notes
  from public.viaje_notes n
  where n.trip_id = v_trip.id
    and n.deleted_at is null
    and lower(coalesce(n.data->>'isPrivate', 'false')) <> 'true'
    and lower(coalesce(n.data->>'private', 'false')) <> 'true'
    and not exists (
      select 1
      from public.viaje_stop_locks l
      where l.trip_id = v_trip.id
        and l.share_token = v_trip.share_token
        and l.is_locked = true
        and l.unlocked_at is null
        and l.place_norm <> ''
        and (
          l.place_norm = public.viaje_norm_place(coalesce(nullif(trim(n.data->>'placeName'), ''), nullif(trim(n.data->>'city'), ''), ''))
          or (
            public.viaje_norm_place(coalesce(nullif(trim(n.data->>'placeName'), ''), nullif(trim(n.data->>'city'), ''), '')) = ''
            and l.stop_key is not null
            and l.stop_key <> ''
            and coalesce(n.data->>'stopKey', '') = l.stop_key
          )
        )
    );

  return jsonb_build_object(
    'trip', jsonb_build_object(
      'id', v_trip.id,
      'title', v_trip.title,
      'subtitle', v_trip.subtitle,
      'settings', v_settings,
      'is_public', v_trip.is_public,
      'share_token', v_trip.share_token,
      'updated_at', v_trip.updated_at
    ),
    'stop_overrides', coalesce(v_trip.stop_overrides, '{}'::jsonb),
    'photos', v_photos,
    'notes', v_notes,
    'stop_locks', v_stop_locks
  );
end;
$$;

revoke all on function public.viaje_get_shared_trip(text) from public;
grant execute on function public.viaje_get_shared_trip(text) to anon, authenticated;

-- RPC público: registra solicitud de desbloqueo de una parada bloqueada
create or replace function public.viaje_submit_unlock_request(
  p_share_token text,
  p_lock_id text,
  p_message text,
  p_photo_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text := nullif(trim(coalesce(p_share_token, '')), '');
  v_lock_id text := nullif(trim(coalesce(p_lock_id, '')), '');
  v_photo_path text := trim(coalesce(p_photo_path, ''));
  v_prefix text;
  v_trip public.viaje_trips%rowtype;
  v_lock public.viaje_stop_locks%rowtype;
  v_req_id text;
begin
  if v_token is null or v_lock_id is null then
    raise exception 'Missing share_token or lock_id';
  end if;

  select *
  into v_trip
  from public.viaje_trips t
  where t.share_token = v_token
    and t.is_public = true
  limit 1;

  if not found then
    raise exception 'Shared trip not found or not public';
  end if;

  select *
  into v_lock
  from public.viaje_stop_locks l
  where l.id = v_lock_id
    and l.trip_id = v_trip.id
    and l.share_token = v_token
    and l.is_locked = true
    and l.unlocked_at is null
  limit 1;

  if not found then
    raise exception 'Stop lock not found or already unlocked';
  end if;

  v_prefix := 'unlocks/' || v_trip.id || '/';
  if char_length(v_photo_path) <= char_length(v_prefix)
     or char_length(v_photo_path) > 300
     or left(v_photo_path, char_length(v_prefix)) <> v_prefix
     or position('..' in v_photo_path) > 0
     or position('\' in v_photo_path) > 0 then
    raise exception 'Invalid unlock photo path';
  end if;

  v_req_id := 'req_' || replace(gen_random_uuid()::text, '-', '');

  insert into public.viaje_unlock_requests (
    id,
    lock_id,
    trip_id,
    owner_id,
    share_token,
    stop_key,
    place_norm,
    message,
    photo_path,
    status
  ) values (
    v_req_id,
    v_lock.id,
    v_trip.id,
    v_trip.owner_id,
    v_trip.share_token,
    v_lock.stop_key,
    v_lock.place_norm,
    left(coalesce(p_message, ''), 500),
    v_photo_path,
    'pending'
  );

  return jsonb_build_object(
    'ok', true,
    'id', v_req_id,
    'status', 'pending'
  );
end;
$$;

revoke all on function public.viaje_submit_unlock_request(text, text, text, text) from public;
grant execute on function public.viaje_submit_unlock_request(text, text, text, text) to anon, authenticated;
