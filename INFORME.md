# Informe final de remediación — Rama `cleanup` (Viaje-Europa)

- **Rama de trabajo:** `cleanup` (partiendo de `origin/main` en `be723db`, v27)
- **Estado de `main`:** intacto (sin merge ni push a `main`; GitHub Pages no se vio afectado).
- **Restricciones cumplidas:**
  - `supabase/` y la base de datos compartida **no fueron modificados** (`0` líneas cambiadas).
  - Todos los hallazgos de seguridad fueron omitidos según lo indicado.
  - No se dividieron archivos grandes, no se borraron tests ni migraciones, y no se alteraron formatos de IndexedDB, respaldo JSON ni enlaces `?share=`.
- **Verificación continua:** cada commit fue precedido por `node --check cloud-config.js js/*.js tests/*.js scripts/*.js` (**OK**) y `node tests/test_journey_engine.js` (**53/53 pasaron**).

---

## 1. Historial de commits en `cleanup`

| Fase / Grupo | Commit | Archivos modificados | Resumen |
|---|---|---|---|
| Base | `74f7b49` | `INVENTARIO.md` | Línea base verificada e inventario de funcionalidades |
| Auditoría G1–G5 | `b291cb0`..`50ea904` | `auditoria/1.md`..`5.md` | Reportes de auditoría de solo lectura (155 hallazgos) |
| **Fase 1 · Grupo 1** | `7bf50ff` | `js/app.js` | Fixes `[ALTO]` confirmados: races de caché/polling/modal, fuga `_unlockReqObjectUrls`, escritura en `previewReadOnly` y `touchTripUpdatedAt` |
| **Fase 1 · Grupo 2** | `0b7bac8` | `js/cloud.js` | Fix `[ALTO]` confirmado (#21): reconciliación de `updated_at` del servidor y comparación estricta `>` en `syncBidirectional` |
| **Fase 1 · Grupo 3** | `05d7ee2` | `js/journey-engine.js`, `js/globe-view.js` | Fixes `[ALTO]` confirmados: `inferTransportMode` alineado, `data: effectiveNote`, y soporte `Date`/ciclos en `stripSensitiveRecursive` |
| **Fase 1 · Grupo 4** | `21738bf` | `js/raw-extractor.js`, `js/location-detector.js` | Fixes `[ALTO]` confirmados: límite de profundidad `walkBoxes` en CR3 y `AbortController` timeout en `queryGeminiVision` |
| **Fase 2 · Grupo 1** | `90252b2` | `js/app.js` | Código muerto, deduplicación de caché/banners/reset, borrador en error de desbloqueo, cota `aiThumbCache`, timer de buzón y `console.warn` |
| **Fase 2 · Grupo 2** | `59b0a7f` | `js/storage.js`, `js/cloud.js`, `scripts/cloud-worker.js`, `.github/workflows/tests.yml` | Rama muerta, unificación helpers, persistencia `thumbPath`/`fullPath`, limpieza de `photo_blobs` en soft-delete, pre-decodificación backup, timeouts iCloud, limpieza WebPs huérfanos y `scripts/*.js` en CI |
| **Fase 2 · Grupo 3** | `0abcc39` | `js/journey-engine.js`, `js/globe-view.js`, `js/geo-data.js` | Deduplicación overrides/Haversine, `coverPhotoId` tras excursiones, antimeridiano ±180°, `stopLocks` dedup/país, `msToWallIso`, guardas `ctx`/km/`slerp`/`destroy()`, throttle y `finally` en `geo-data.js` |
| **Fase 2 · Grupo 4** | `9ace999` | `js/exif-processor.js`, `js/raw-extractor.js`, `js/zip-importer.js`, `js/location-detector.js` | Código muerto, `parseIfd` dedup, `'heis'`/`.avif`, Null Island `1e-6`, fechas calendario reales, cancelación tras `ICLOUD_TIMEOUT`, validación JSON/`confidence: 0`/400-403 en Gemini, timeouts CDN, throttle concurrente y `console.warn` |
| **Fase 2 · Grupo 5** | `dbc5ecf` | `index.html`, `styles.css` | Único `<h1>`, meta `mobile-web-app-capable`, eliminación de `src=""` vacíos, `-webkit-backdrop-filter` y fusión de regla duplicada en `prefers-reduced-motion` |

---

## 2. Fase 1 — `[ALTO]` (refutación previa + correcciones confirmadas)

### Resultado de la refutación escéptica
- **Confirmados y aplicados (11 ítems en Grupos 1–4):**
  - **Grupo 1 (`js/app.js`):**
    1. `ensurePhotoFullUrl` usaba `!state.lockedReadOnly` en vez de `!isReadOnly()` → corregido para evitar escrituras en IndexedDB en modo `previewReadOnly`.
    2. Race condition en `ensurePhotoThumbUrl`/`ensurePhotoFullUrl` tras `clearAllPhotoUrls()` y borrado incondicional en `pendingThumbLoads.finally()` → añadido `photoUrlCacheEpoch`, validación post-`await` (incluido `hydrateVisibleLazyThumbs`) y guarda `pendingThumbLoads.get(photo.id) === task`.
    3. Race conditions en polling (`refreshOwnerLocksAndRequests` y `refreshSharedTripState`) → añadidos `ownerPollEpoch` + `isStale()` (invalidado también en signout/clear/sample/import/`previewReadOnly`) y `sharedRefreshSeq` + validación de `shareToken`.
    4. Race condition en `loadViaAuthDownload` (`renderUnlockRequestsModal`) → añadido `unlockModalRenderToken` + validación `imgEl.isConnected` antes de `URL.createObjectURL`.
    5. Fuga de `state._unlockReqObjectUrls` cuando `reqs.length === 0` o al cerrar modal → extraído `revokeUnlockReqObjectUrls()` ejecutado antes del early return y en `closeModal('unlock-requests-modal')`.
    6. *(Coordinado con Grupo 2 #21)* Añadido `touchTripUpdatedAt()` tras los 6 `saveStopOverrides`/`saveCameraClockOffsets` para que los cambios locales no se pierdan al usar `>` en `syncBidirectional`.
  - **Grupo 2 (`js/cloud.js`):**
    7. (#21) `syncBidirectional` usaba `>=` y no reconciliaba el `updated_at` del servidor generado por trigger → cambiado a `>`, encadenamiento mock-safe `.select('updated_at')` y persistencia local del `updated_at` devuelto en trip, fotos, notas y `togglePublicShare`.
  - **Grupo 3 (`js/journey-engine.js`, `js/globe-view.js`):**
    8. (#7) `inferTransportMode(km)` en `globe-view.js` divergía de `journey-engine.js` en la ruta fallback → delega en `ViajeEngine.inferTransportMode` con fallback idéntico (`<30/<140/<360/<900`).
    9. (#13) `buildJourney` guardaba `data: n` en lugar de `data: effectiveNote` → corregido para conservar normalización metropolitana en notas.
    10. (#14, solo parte funcional) `stripSensitiveRecursive` rompía instancias `Date` (a `{}`) y lanzaba stack overflow ante referencias circulares → preserva `Date` y usa `WeakSet` de ancestros activos (manteniendo DAGs válidos y sin tocar `SENSITIVE_KEY_RE`).
  - **Grupo 4 (`js/raw-extractor.js`, `js/location-detector.js`):**
    11. `walkBoxes` en `findCr3PreviewCandidates` sin límite de profundidad → añadido `MAX_CR3_BOX_DEPTH = 32`.
    12. `queryGeminiVision` sin timeout de red → añadido `AbortController` + `timeoutMs` (20 s por defecto) con limpieza tras `res.json()` y en `finally`. *(La parte de `geo.searchCitiesOnline` fue **refutada** porque `js/geo-data.js` ya implementa `AbortController` de 5 s).*
- **Refutados u omitidos en Fase 1:**
  - `js/raw-extractor.js:56-80` (`readU16/U32` sin bounds checks): **refutado** — los 27 sitios de llamada ya verifican límites antes de leer.
  - `js/cloud.js:1296-1330` (#20 fallback `PGRST202`): **omitido** — comportamiento intencional exigido por `tests/test_journey_engine.js` y ligado a seguridad/BD.
  - `js/cloud.js:1523-1535` (#22 foto huérfana en `unlocks/`): **omitido → `DUDAS.md`** — `anon` carece de permiso `DELETE` en RLS y no se puede tocar `supabase/`.
  - `js/zip-importer.js` (ZIP-bombs), `supabase/schema.sql` (#1–#3) e `index.html` (SRI, CSP): **omitidos** por restricción de seguridad / `supabase/`.

---

## 3. Fase 2 — `[MEDIO]` y `[BAJO]` (resumen por grupo)

- **Grupo 1 (`js/app.js`):** eliminados `state.batchEditMode` y `formatFullDateTime`; extraídos `safeRevokeObjectUrl`, `setPhotoCacheEntry`, `markClientRejectedLock`, `showRejectedPhotoAlertBanner` y `resetTripUiState()` (corrigiendo limpieza de `aiThumbCache`/`sessionUploadedCount` en viaje de ejemplo); preservación de borrador de mensaje al fallar solicitud de desbloqueo (`state._unlockDraftMessages`); cota LRU de 100 entradas en `aiThumbCache`; rastreo con `clearTimeout` de `inboxProgressHideTimer`; `console.warn` en 5 bloques `catch` silenciosos.
- **Grupo 2 (`js/storage.js`, `js/cloud.js`, `scripts/cloud-worker.js`, `.github/workflows/tests.yml`):** eliminada rama inalcanzable `manualLockedIds.has(photoId)`; unificados `detectImageExt` y `extractICloudUrlFromTrip`; persistencia de `thumbPath`/`fullPath` tras upload en `syncBidirectional`; nuevo `ViajeStorage.deletePhotoBlobs(id)` llamado en soft-delete remoto; validación de longitud en fallback posicional de `signStoragePathsBatch`; pre-decodificación de blobs antes de `clearAll()` en `importBackupBundle`; `req.onblocked` con warning en IndexedDB `open()`; limpieza best-effort de WebPs huérfanos en worker si falla `upsert`; `fetchWithTimeout` (30 s / 60 s) para iCloud/CloudKit; `chunkSize` reducido a `0x2000` en `uint8ToBase64`; `console.warn` en `catch` críticos; añadido `scripts/*.js` a `node --check` en `.github/workflows/tests.yml`.
- **Grupo 3 (`js/journey-engine.js`, `js/globe-view.js`, `js/geo-data.js`):** unificado `resolveExplicitOverrideTransport` preservando `requireExactTarget = true` en tramos *onward* (evitando regresión en excursiones); eliminado `_styleCacheFrame` muerto y ramas `>= 60` inalcanzables en `formatDMS`; `haversineKm` con delegación a `ViajeGeo.distanceKm` y clamp anti-`NaN`; re-aplicación de `coverPhotoId` tras re-indexar excursiones; soporte antimeridiano ±180° en interpolación y centroide circular; deduplicación de `key` y fallback `meta.country` en placeholders `stopLocks`; guarda `±8.64e15` en `msToWallIso`; validación de `ctx === null`, `parseOptionalNonNegKm`, `slerpLatLng` antípodas y limpieza completa en `GlobeViewController.destroy()`; `waitForNominatimThrottle` en `searchCitiesOnline`, `clearTimeout` en `finally` tras `response.json()`, `NaN` en `findNearestCity`, y `console.warn` en `catch` de geocodificación.
- **Grupo 4 (`js/exif-processor.js`, `js/raw-extractor.js`, `js/zip-importer.js`, `js/location-detector.js`):** eliminados `scanLargestJpegInRange`, `sawMarkers` muerto y `term: 'Lisboa'`; `parseIfd` delega en `parseIfdWithNext`; soporte `'heis'` en `raw-extractor.js` y `.avif` en `zip-importer.js`; tolerancia Null Island `1e-6` en `parseBasicExif`; validación real de fechas de calendario en `normalizeExifDate`; dedup de `shiftTimestampConsistent` vía `parseWallOrIsoMs`; cancelación de stream/`FileReader` tras `ICLOUD_TIMEOUT`; timeout de 5 s en sniff HEIC y 20 s en loaders CDN; limpieza de `Image()` y eliminación de doble `ImageBitmap.close()`; guarda `ctx === null` y cota de `maxFullDim`; throttle sin carrera en `batchReverseGeocode`; en `queryGeminiVision`, corte en HTTP `400/401/403`, concatenación multipart de `parts`, validación de objeto/strings y fix `confidence: 0`; `console.warn` en `catch` clave.
- **Grupo 5 (`index.html`, `styles.css`):** un único `<h1>` (splash cambiado a `<p class="app-splash-title">`), añadido `<meta name="mobile-web-app-capable" content="yes" />`, eliminados 3 `src=""` vacíos en `<img>`, añadido `-webkit-backdrop-filter: blur(6px)` en `.raw-tag` y `.photo-mini-badge`, y fusionada regla duplicada `.app-splash-bar-fill` en `prefers-reduced-motion`.

Todos los hallazgos dudosos o dependientes de navegador/Supabase/corpus RAW real quedaron registrados en [`DUDAS.md`](DUDAS.md) (33 ítems).

---

## 4. Líneas antes y después (`origin/main` → `cleanup`)

| Archivo | Antes (`origin/main`) | Después (`cleanup`) | Diferencia |
|---|---:|---:|---:|
| `js/app.js` | 7.720 | 7.805 | +85 |
| `js/storage.js` | 969 | 993 | +24 |
| `js/cloud.js` | 1.686 | 1.792 | +106 |
| `scripts/cloud-worker.js` | 2.781 | 2.842 | +61 |
| `.github/workflows/tests.yml` | 24 | 24 | 0 |
| `js/journey-engine.js` | 2.820 | 2.858 | +38 |
| `js/globe-view.js` | 2.491 | 2.556 | +65 |
| `js/geo-data.js` | 1.023 | 1.032 | +9 |
| `js/exif-processor.js` | 1.696 | 1.837 | +141 |
| `js/raw-extractor.js` | 1.263 | 1.244 | -19 |
| `js/zip-importer.js` | 266 | 290 | +24 |
| `js/location-detector.js` | 1.326 | 1.400 | +74 |
| `index.html` | 1.338 | 1.339 | +1 |
| `styles.css` | 4.514 | 4.516 | +2 |
| **Total archivos modificados** | **29.917** | **30.528** | **+611** |

*Sin cambios:* `supabase/schema.sql`, `supabase/migrations_stop_locks.sql`, `tests/test_journey_engine.js`, `manifest.json`, `cloud-config.js`, `scripts/package.json`, `.github/workflows/process-inbox.yml`.

---

## 5. Checklist de pruebas manuales recomendadas (antes de considerar merge a `main`)

### Arranque, PWA y estilos
- [ ] Abrir la app en escritorio y móvil: verificar que el splash (`#app-splash`) muestra el título con el mismo estilo visual y desaparece normalmente al terminar la carga.
- [ ] Probar las 3 paletas visuales (*Diario Editorial*, *Atlas Nocturno*, *Atlántico & Terracota*) y verificar desenfoque en `.raw-tag` y `.photo-mini-badge` en Safari/iOS.
- [ ] Verificar en DevTools → Network que no haya solicitudes 404/duplicadas al documento raíz causadas por imágenes vacías al cargar.

### Globo 3D, itinerario y excursiones
- [ ] Explorar el viaje de ejemplo, activar el Tour cinematográfico y verificar que los vehículos y modos de transporte (`local`, `car`, `bus`, `train`, `flight`) coinciden entre el globo y el rail.
- [ ] Crear una excursión anidada (ej. Toledo dentro de Madrid) y comprobar: foto de portada (`coverPhotoId`) conservada tras re-indexar, notas normalizadas en la parada correcta y overrides de transporte en salida desde la base.
- [ ] Cargar el viaje de ejemplo y luego vaciar el viaje (`Limpiar viaje`): confirmar que el contador de subidas de sesión se reinicia y no quedan miniaturas ni estados de solicitudes previas.

### Ingesta de fotos, EXIF, RAW, ZIP y ubicación
- [ ] Subir fotos JPG/PNG/WebP, un HEIC, un `.AVIF` (directo y dentro de `.zip`) y al menos un archivo RAW de cámara (`.CR3`/`.RAF`/`.ARW`/`.NEF`).
- [ ] Probar búsqueda online de ciudad (`searchCitiesOnline`) escribiendo varias consultas seguidas y verificar que respeta el throttle sin HTTP 429.
- [ ] Probar identificación visual con Gemini Vision (opcional) comprobando respuesta normal y comportamiento ante red desconectada/lenta (timeout 20 s).

### Modo solo lectura, respaldo JSON e IndexedDB
- [ ] Activar **Previsualizar Solo Lectura**, abrir varias fotos en el lightbox y comprobar que no se escriben cambios en IndexedDB ni se muestran controles de edición.
- [ ] Exportar respaldo JSON completo y respaldo de solo lectura; reimportar en modo `merge` y en modo `replace` (y probar un archivo con base64 corrupto para confirmar que `replace` no borra los datos previos).

### Sincronización Supabase y candados/desbloqueo (`?share=`)
- [ ] Como propietario autenticado: editar un título de parada, un transporte y un offset de reloj de cámara → sincronizar dos veces seguidas y verificar que el 1.er sync sube el cambio y el 2.º sync no vuelve a re-subir ni descargar innecesariamente.
- [ ] Borrar una foto desde un dispositivo/sesión y sincronizar en otro: confirmar que desaparece del viaje y que no quedan blobs huérfanos en IndexedDB.
- [ ] Abrir `?share=<token>` con una parada bloqueada: enviar solicitud de desbloqueo con texto, provocar un error de red (modo offline) y confirmar que el mensaje escrito se conserva; luego volver online y enviar con éxito.
- [ ] Como propietario: abrir **Solicitudes de desbloqueo**, ver la vista previa de foto, aprobar/rechazar la última solicitud pendiente y cerrar/reabrir el modal verificando que no hay fugas de memoria ni imágenes rotas.
- [ ] Cambiar de viaje o cerrar sesión mientras corre el polling en vivo y confirmar que no reaparecen alertas/candados del viaje anterior.
