# Inventario de funcionalidades y línea base — Viaje-Europa

- **Rama base:** `cleanup` creada desde `origin/main` (`be723db` — v27, PR #27)
- **Fecha de línea base:** 2026-12-29
- **Regla de auditoría:** solo lectura sobre código; sin merge ni push a `main`.

## Línea base verificada

- **Entorno:** Node `v22.23.5`
- **Sintaxis JS (`node --check cloud-config.js js/*.js tests/*.js scripts/*.js`):** OK (`0` errores)
- **Suite de pruebas (`node tests/test_journey_engine.js`):** **53 pasaron, 0 fallaron (total 53)**
- **Linters/formatters:** no configurados en el repositorio.

## Módulos y funcionalidades

### 1. Globo 3D e itinerario (`js/globe-view.js`, `js/journey-engine.js`, `js/geo-data.js`)
- Globo terráqueo interactivo con proyección 3D/zoom hasta `60×`, etiquetas de ciudades y coordenadas DMS.
- Agrupación automática cronológica de paradas (ida/vuelta como paradas distintas) y capítulos por país (`groupStopsByCountry`).
- Excursiones padre-hijo (`parentRangeId`) con arco de regreso y salida desde la parada base; fusión de barrios metropolitanos (ej. Londres) sin micro-tramos locales.
- Arcos geodésicos y tour cinematográfico con inferencia automática de transporte (`local`, `car`, `bus`, `train`, `flight`) y override manual (`stopOverrides.nextTransport`, `arrivalTransport`, `stableLegKey`).
- Gazetteer offline de ciudades/aeropuertos de Chile y Europa + búsqueda online (Nominatim / BigDataCloud) y normalización de países/banderas.
- Protección anti-null-island `(0,0)` y protección de ubicaciones manuales (`isManualLocationSource`, `manualLock`).

### 2. Ingesta multimedia y metadatos (`js/exif-processor.js`, `js/raw-extractor.js`, `js/zip-importer.js`)
- Soporte de JPG, PNG, WebP, HEIC (`heic2any` dinámico), archivos ZIP (`jszip` dinámico, extracción perezosa 1 a 1 filtrando basura macOS) y RAW por firma binaria (`.CR2`, `.CR3`, `.NEF`, `.ARW`, `.DNG`, `.RAF`, `.ORF`, `.RW2`, `.PEF`, `.SRW`).
- Extracción de JPEG embebido de alta resolución (`RAF`, `CR3 PRVW`, `TIFF/ARW`).
- Lectura de EXIF/GPS/XMP (`exifr`), compresión en navegador, generación de miniaturas y huella previa rápida (`buildQuickPreFingerprint`).
- Tolerancia a descargas iCloud (`ICLOUD_TIMEOUT`) y reutilización de bytes ya leídos (`opts.preReadBytes`).
- Detección y calibración de reloj de cámara por modelo (`shouldApplyCameraClockOffset`, umbral de fecha futura `+8h` conservando `rawTakenAt`).

### 3. Detección inteligente de ubicación (`js/location-detector.js`)
- Cascada de 4 niveles:
  1. **Metadatos:** GPS EXIF, ciudad XMP/IPTC, pistas en nombre de archivo (incl. CamelCase) y alerta de reloj futuro sospechoso.
  2. **Contexto temporal:** herencia/interpolación desde fotos georreferenciadas vecinas (sin auto-resolver silenciosamente `file_modified` o `import_time`).
  3. **Identificación visual híbrida:** firma visual local de 16 dimensiones por similitud coseno (ventana 48h), OCR opcional (`tesseract.js` dinámico) y Gemini Flash Vision opcional.
  4. **Selección manual:** candidatos rápidos del viaje y catálogo/búsqueda de ciudades.

### 4. Interfaz principal y experiencia editorial (`index.html`, `styles.css`, `js/app.js`, `manifest.json`)
- **PWA** con 3 temas visuales intercambiables (*Diario Editorial*, *Atlas Nocturno*, *Atlántico & Terracota*).
- **Splash screen de carga con marca** (`#app-splash`).
- **Vistas de itinerario y diario:** rail lateral, switch de vistas (`#rail-view-switch`), capítulos por país, paginación de 24 fotos en Diario, pestaña móvil (`#m-tab-tour`).
- **Modales y flujos interactivos:**
  - `#upload-modal`: subida de fotos/ZIP, sincronización por URL de álbum compartido de iCloud y bandeja de revisión de ubicaciones (`#review-tray-list`).
  - `#clock-modal`: calibrador de reloj de cámara con vista previa.
  - `#checkpoint-modal`: creación/edición de parada o nota manual y selección en globo (`#pick-banner`).
  - `#lightbox-modal`: visor de fotografía con reubicación (`#lb-relocate-panel`) y cambio de fecha (`#lb-date-panel`).
  - `#settings-modal`: diseño/temas, Gemini Vision, respaldo JSON, configuración Supabase y previsualización de solo lectura.
  - `#batch-edit-modal` + `#journal-batch-bar`: edición/desplazamiento de fecha/reubicación por lote.
  - `#unlock-requests-modal` + `#unlock-alert-banner`: revisión/aprobación/rechazo de solicitudes de desbloqueo y banner automático superior de alertas con polling en vivo.
  - `#toast-banner`: notificaciones efímeras de estado.

### 5. Persistencia local, respaldo y modo solo lectura (`js/storage.js`)
- Base de datos IndexedDB (`viaje_europa_db`) para viajes, fotos y notas.
- Exportación/importación de respaldo JSON completo, modo `merge` (conserva fotos/manualLock, fusiona rangos y omite duplicados) y modo solo lectura sanitizado (`sanitizeTripForReadOnly`).

### 6. Nube, enlaces compartidos y candados (`js/cloud.js`, `supabase/schema.sql`, `supabase/migrations_stop_locks.sql`, `cloud-config.js`)
- Integración Supabase Auth, Postgres con RLS y Storage privado (`trip-photos`).
- Tablas: `viaje_trips`, `viaje_photos`, `viaje_notes`, `viaje_stop_locks`, `viaje_unlock_requests`.
- Políticas RLS para propietario, buzón `inbox/`, acceso público cuando `is_public = true` y subidas/lecturas de solicitudes de desbloqueo (`unlocks/`).
- RPCs: `viaje_get_shared_trip(p_share_token)`, `viaje_submit_unlock_request(...)`, `viaje_has_active_stop_lock(p_trip_id)`, `viaje_norm_place(txt)`.
- Carga de viajes compartidos con URLs firmadas por lote (`createSignedUrls`), descarga diferida de alta resolución y fallback `PGRST202` cuando el RPC no existe.
- Candados por enlace compartido con reto fotográfico, vista previa de foto de desbloqueo y aprobación/rechazo manual.

### 7. Worker en la nube y CI/CD (`scripts/cloud-worker.js`, `scripts/package.json`, `.github/workflows/`)
- Worker Node.js aislado en `scripts/` (`@supabase/supabase-js`, `exifr`, `heic-convert`, `sharp`) para procesar fotos crudas del buzón `inbox/` en Supabase.
- Sincronización de álbumes compartidos de iCloud (formato clásico `webstream` y moderno iOS 26 `photos.icloud.com/shared/album` vía CloudKit con allowlist de hosts).
- Workflow [`process-inbox.yml`](.github/workflows/process-inbox.yml): ejecución manual y cron cada 30 min.
- Workflow [`tests.yml`](.github/workflows/tests.yml): `node --check` (`cloud-config.js js/*.js tests/*.js`) y `node tests/test_journey_engine.js`.
- Despliegue estático en GitHub Pages desde `main` raíz (`/`) con `.nojekyll`.

## Plan de auditoría (solo lectura)

- Grupo 1 → `auditoria/1.md`: `js/app.js`
- Grupo 2 → `auditoria/2.md`: `js/storage.js`, `js/cloud.js`, `scripts/`, `supabase/`, `.github/workflows/`
- Grupo 3 → `auditoria/3.md`: `js/journey-engine.js`, `js/globe-view.js`, `js/geo-data.js`
- Grupo 4 → `auditoria/4.md`: `js/exif-processor.js`, `js/raw-extractor.js`, `js/zip-importer.js`, `js/location-detector.js`
- Grupo 5 → `auditoria/5.md`: `index.html`, `styles.css`, `manifest.json`
