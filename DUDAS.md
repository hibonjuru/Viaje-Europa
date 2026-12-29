# Dudas y hallazgos pospuestos — Rama `cleanup`

Este documento agrupa los hallazgos de `auditoria/1.md` a `auditoria/5.md` que **no se modificaron** por ser dudosos, no comprobables en este entorno (sin navegador interactivo, móvil real, corpus de archivos RAW o proyecto Supabase/iCloud/Gemini en vivo), o por requerir una decisión de producto/arquitectura o cambios en `supabase/` (prohibidos porque el proyecto Supabase se comparte con otra app).

*(Los hallazgos puramente de seguridad —RLS/Storage en `supabase/`, SRI/CSP en `index.html`, PAT en `localStorage`, API key en query string, límites anti ZIP-bomb/path traversal y lockfile/pinning SHA en workflows— fueron omitidos por instrucción explícita.)*

---

## Grupo 1 — `js/app.js`

1. **`[MEDIO]` `js/app.js:156-176` y `js/app.js:241-248` — Semántica de zona horaria en `parseIsoParts()` y `toDatetimeLocalValue()`**
   - **Motivo:** `parseIsoParts` distingue timestamps sin sufijo (convención *wall-clock* EXIF de cámaras/teléfonos, cubierta por tests) de ISO con `Z`/offset (donde usa `getUTC*`), mientras `toDatetimeLocalValue` usa hora local del navegador cuando falta `iso`. Cambiar esta semántica sin pruebas reales en distintos husos horarios puede desfasar fechas existentes en el editor.
   - **Decisión requerida:** confirmar si las fechas con offset explícito deben mostrarse en hora local del dispositivo o mantenerse en UTC/wall-clock.

2. **`[MEDIO]` `js/app.js:388` — Colisión de `dismissKey` cuando falta `lastRequestReviewedAt`**
   - **Motivo:** `clearClientRejectedLock(lockId)` ya limpia las claves `${lockId}:*` cuando el visitante reintenta subir otra foto o el servidor vuelve a reportar `pending`. El caso extremo (un segundo rechazo desde otro dispositivo sin pasar por `pending` local y sin `lastRequestReviewedAt`) requiere que el RPC de backend garantice `lastRequestReviewedAt` o `lastRequestId`.
   - **Decisión requerida:** verificar contra backend real si `viaje_get_shared_trip` siempre rellena `last_request_reviewed_at` al rechazar.

3. **`[MEDIO]` `js/app.js:110, 430-476` — Política de evicción para `state.photoUrlCache`**
   - **Motivo:** a diferencia de `state.aiThumbCache` (ya acotada a 100 entradas LRU), `photoUrlCache` respalda `blob:` URLs activas en nodos `<img>` montados en el DOM (diario, portadas de parada y lightbox). Revocar entradas por LRU sin rastrear visibilidad/referencias DOM (`IntersectionObserver`) rompería imágenes visibles.
   - **Decisión requerida:** diseñar evicción vinculada a visibilidad/paginación y probar en móvil con galerías de 500+ fotos.

---

## Grupo 2 — `js/storage.js`, `js/cloud.js`, `scripts/cloud-worker.js`

4. **`[ALTO]` `js/cloud.js:1523-1535` (#22) — Foto huérfana en Storage (`unlocks/`) si falla el RPC `viaje_submit_unlock_request`**
   - **Motivo:** verificado en `supabase/schema.sql:408-450` que el rol `anon` solo tiene `INSERT` (no `DELETE`) sobre `trip-photos/unlocks/...`. Una limpieza desde cliente fallaría por RLS, y ejecutar el RPC antes de subir la foto crearía solicitudes rotas si falla el upload. Requiere cambios en `supabase/` (o limpieza periódica en worker con service role).
   - **Decisión requerida:** evaluar limpieza periódica de `unlocks/` huérfanos desde el worker o mediante Edge Function/BD cuando se planifique mantenimiento de Supabase.

5. **`[MEDIO]` `js/cloud.js:1665-1712` (#23) — `reviewUnlockRequest` no atómico y sin verificación de filas afectadas**
   - **Motivo:** garantizar atomicidad entre `viaje_unlock_requests` y `viaje_stop_locks` y validar que `lockId` pertenece a `requestId` requiere un RPC transaccional en `supabase/`; añadir `.select('id')` para comprobar filas afectadas requiere validación contra Supabase/RLS real.
   - **Decisión requerida:** migrar la aprobación/rechazo a un RPC atómico en BD cuando se aprueben cambios en `supabase/`.

6. **`[MEDIO]` `js/storage.js:890-922` (#27 parcial) — Rollback atómico ante cuota excedida de IndexedDB en `importBackupBundle` (`replace`)**
   - **Motivo:** se pre-decodificaron los blobs antes de `clearAll()` para impedir pérdida de datos por base64 corrupto, pero IndexedDB sigue escribiendo en transacciones separadas por store; un `QuotaExceededError` a mitad de escritura dejaría la importación parcial.
   - **Decisión requerida:** evaluar una única transacción multi-store en `replace` y probar en navegadores móviles con cuota limitada.

7. **`[MEDIO]` `js/storage.js:206-210` (#28 parcial) — Política ante `req.onblocked` en IndexedDB `open()`**
   - **Motivo:** se añadió `console.warn` en `req.onblocked`, pero rechazar la promesa automáticamente tras un timeout podría fallar si el usuario cierra la otra pestaña unos segundos después.
   - **Decisión requerida:** confirmar si basta con el aviso o si debe mostrarse un mensaje en UI / rechazar tras N segundos.

8. **`[MEDIO]` `scripts/cloud-worker.js:2522-2650` (#30) — Exit code `0` ante fallos parciales en el worker**
   - **Motivo:** cambiar a `process.exitCode = 1` cuando `summary.failed > 0 || summary.icloud.failed > 0` haría fallar el cron de GitHub Actions cada 30 min indefinidamente si una sola foto corrupta permanece en `inbox/` (ya que no existe carpeta de cuarentena).
   - **Decisión requerida:** decidir entre mantener exit `0` con reporte JSON/logs, agregar flag `--fail-on-error`, o mover archivos fallidos a `inbox_failed/`.

9. **`[MEDIO]` `js/storage.js:717-728` (#33) — Pico de RAM en `exportBackupBundle`**
   - **Motivo:** convertir todos los blobs a data URLs en un único JSON en memoria es inherente al formato actual del respaldo JSON (no modificable por regla).
   - **Decisión requerida:** evaluar en el futuro un formato de respaldo ZIP/streaming opcional.

10. **`[MEDIO]` `js/cloud.js:686, 844` (#34) — Paginación `.range()` en `syncBidirectional` (`viaje_photos` y `viaje_notes`)**
    - **Motivo:** sin instancia real de Supabase para probar viajes >1000 filas y orden determinista (`.order('id')`), paginar podría romper mocks o suponer un `max_rows` distinto al configurado en PostgREST.
    - **Decisión requerida:** probar paginación `.order('id').range(...)` contra un viaje de prueba con >1000 fotos en Supabase.

11. **`[BAJO]` `js/cloud.js:174-204, 1727-1728` (#12) — Exports `initClient` y `getInitError`**
    - **Motivo:** forman parte de la API pública de diagnóstico de `ViajeCloud`; se conservaron para no romper posibles scripts/consola externos.

12. **`[BAJO]` `js/storage.js:656-681`, `js/cloud.js:321-329`, `js/journey-engine.js:2267`, `supabase/schema.sql:482-498` (#17) — Listas divergentes de claves sensibles**
    - **Motivo:** la llamada `sanitizeReadOnlyFallback` en `storage.js` resultó necesaria (no redundante). Unificar las listas entre cliente, motor y SQL involucra decisiones de seguridad y `supabase/`.

13. **`[BAJO]` `scripts/cloud-worker.js:824-835, 1759` (#35) — Retención de buffers RAW y registros CloudKit en RAM**
    - **Motivo:** mejora arquitectural de procesamiento por lotes/streaming; requiere pruebas con lotes reales de RAW y álbumes CloudKit extensos.

---

## Grupo 3 — `js/journey-engine.js`, `js/globe-view.js`, `js/geo-data.js`

14. **`[MEDIO]` `js/globe-view.js:659-680, 690-706, 1567-1568` (#30) — `getComputedStyle` y `getBoundingClientRect` por frame en `_draw()`**
    - **Motivo:** cachear tokens CSS con `MutationObserver` (`data-theme`) y métricas en `resize` requiere verificación visual en navegador real para confirmar que los cambios de tema, redimensionado y rotaciones móviles se reflejan sin desfase.

15. **`[BAJO]` `js/globe-view.js:721, 745, 987, 993, 997, 1085, 1092` (#3), `js/globe-view.js:2484-2495` (#4) y `js/geo-data.js:1003, 1014` (#6) — Métodos/exports públicos sin consumidores internos**
    - **Motivo:** `GlobeViewController` (`refreshLayout`, `latLngToScreen`, `setZoom`, `getZoom`, `getCamera`, `isPickMode`, `getTourState`), constantes/helpers exportados en `ViajeGlobeView` y `METRO_ALIASES`/`reverseGeocodeBigDataCloud` en `ViajeGeo` se conservan para no perder superficie de API pública ni herramientas de depuración.

16. **`[BAJO]` `js/globe-view.js:1825-1831` (#26) — Recorte geométrico de polígonos de continentes detrás del horizonte (`p.z < 0`)**
    - **Motivo:** reemplazar la proyección radial al limbo por clipping contra el plano `z = 0` es un cambio geométrico puramente visual; requiere inspección interactiva en navegador al rotar cerca de los polos y Asia/América.

17. **`[BAJO]` `js/geo-data.js:516, 881` (#28) — Semántica de `limit = 0` en `searchCities` y `searchCitiesOnline`**
    - **Motivo:** actualmente `Number(limit) || default` trata `0` como valor por defecto (`8` / `6`). Confirmar si se desea devolver `[]` cuando se pasa `0`.

18. **`[BAJO]` `js/geo-data.js:705` vs `774-794` (#29) — Radio `35 km` en fallback de país de Nominatim ausente en BigDataCloud**
    - **Motivo:** depende de respuestas reales de ambos proveedores en zonas fronterizas/costeras; requiere validación con coordenadas reales.

---

## Grupo 4 — `js/exif-processor.js`, `js/raw-extractor.js`, `js/zip-importer.js`, `js/location-detector.js`

19. **`[MEDIO]` `js/exif-processor.js:260-382` vs `scripts/cloud-worker.js:688-779` — Divergencia matemática en la firma visual 16D (`computeVisualSignature`)**
    - **Motivo:** difieren umbrales de luminancia (`0.33/0.67` vs `0.28/0.68`), peso de hue y escala de balance vertical. Unificarlas requiere decidir cuál es la versión canónica y si se recalculan firmas ya almacenadas en Supabase/IndexedDB.

20. **`[MEDIO]` `js/exif-processor.js` / `js/raw-extractor.js` vs `scripts/cloud-worker.js` y duplicados entre módulos IIFE**
    - **Motivo:** consolidar helpers EXIF/fecha/GPS/lugar y el patrón de carga CDN entre cliente y worker implica introducir módulos compartidos UMD/ESM o cambiar la carga sin bundler.

21. **`[MEDIO]` `js/exif-processor.js:1082-1106` — Umbral `+8h` comparando hora *wall-clock* (interpretada como UTC) con `Date.now()`**
    - **Motivo:** cubierto explícitamente por el test `8h future threshold filters mixed FUJIFILM X-T5 batch`; cambiar la referencia horaria requiere decisión explícita para viajes entre Chile y Europa.

22. **`[MEDIO]` Parser binario RAW sin corpus real de archivos `.CR2/.CR3/.NEF/.ARW/.RAF`**
    - `js/raw-extractor.js:284-319`: `findJpegEndDepthTracked` sin byte-stuffing `0xFF 0x00`.
    - `js/raw-extractor.js:407-450`: posible `O(N²)` en `scanJpegCandidatesInRange` ante falsos `FF D8 FF` (avanzar agresivamente sin corpus real arriesga perder previews embebidos válidos).
    - `js/raw-extractor.js:886-908`: `findTiffRegions` limitado a primeros 512 KB.
    - **Decisión requerida:** reunir muestras reales de cada formato RAW de cámara y añadir tests de regresión antes de modificar el escáner binario.

23. **`[MEDIO]` Timeouts y ciclo de vida de dependencias del navegador real**
    - `js/exif-processor.js:598-658, 694-702`: timeouts en `new Image()` y conversión WASM `heic2any` (en móviles antiguos un HEIC grande puede superar 20s; requiere pruebas en dispositivo real).
    - `js/location-detector.js:1166-1202`: timeout y ciclo de vida (`createWorker`/`terminate`) de `Tesseract.recognize` en navegador real.

24. **`[BAJO]` Exports públicos sin uso interno y fallbacks defensivos**
    - `retryFallbackGeocodes` (`js/exif-processor.js`), `isRawFilename` / `extractTiffIfdJpegCandidates` (`js/raw-extractor.js`), `loadJSZip` / `JSZIP_CDN_URL` (`js/zip-importer.js`).
    - Fallbacks `formatInfo.raw` (`js/exif-processor.js:1296`) y `filenameHints.date` (`js/exif-processor.js:1405`).
    - **Motivo:** conservados por compatibilidad con API pública y posibles mocks/llamadores externos.

25. **`[BAJO]` `js/zip-importer.js:156-170` — Colisión silenciosa de nombres base entre subcarpetas de un ZIP**
    - **Motivo:** dos fotos `d1/IMG_01.JPG` y `d2/IMG_01.JPG` reciben el mismo `name: 'IMG_01.JPG'`; cambiarlo afectaría nombres visibles, huellas rápidas y tests actuales.

---

## Grupo 5 — `index.html`, `styles.css`, `manifest.json`

26. **`[MEDIO]` `styles.css:3975-3983`, `4120-4126`, `4187-4190` — Superposición entre `#unlock-alert-banner` y `#toast-banner`**
    - **Motivo:** ambos se posicionan centrados arriba (`z-index: 130` vs `120`). Reubicar `#toast-banner` puede solapar `.mobile-tabbar`, `#mobile-peek-card` o `.desktop-dock`; requiere verificación visual en escritorio y móvil.

27. **`[MEDIO]` `styles.css:176-196`, `index.html:67-93` — `#app-splash` sin fallback CSS puro si falla la carga de `js/app.js`**
    - **Motivo:** `js/app.js` ya tiene failsafe JS de 15 s (`appSplashFailSafeTimer`); un fallback CSS puro podría ocultar el splash antes de tiempo en conexiones lentas. Requiere validación visual de arranque.

28. **`[MEDIO]` `index.html:5` — Viewport `maximum-scale=1.0, user-scalable=no`**
    - **Motivo:** compromiso entre accesibilidad WCAG 1.4.4 (zoom de texto) y evitar pinch-zoom involuntario de página sobre el canvas 3D en móvil. Requiere decisión UX y prueba táctil.

29. **`[MEDIO]` `index.html:205-220` — Controles interactivos anidados en `#mobile-peek-card`**
    - **Motivo:** `<div role="button">` contiene `<button id="peek-prev">` y `<button id="peek-next">` con `e.stopPropagation()` en `js/app.js:6670-6672`. Corregirlo requiere refactor coordinado de DOM + CSS + `js/app.js` y prueba móvil.

30. **`[MEDIO]` `index.html:420-430` (`.u-tab`) e `index.html:953-958` (`.s-tab`) — `role="tablist"` sin `role="tab"` ni `aria-selected`**
    - **Motivo:** `js/app.js:3140` y `5543` solo alternan `.active` sin actualizar `aria-selected`. Requiere cambio coordinado HTML + `js/app.js` y validación con lector de pantalla.

31. **`[MEDIO]` `manifest.json:17, 23` — `"purpose": "any maskable"` combinado**
    - **Motivo:** separar en entradas `any` y `maskable` sin revisar visualmente la zona segura del arte (~80%) o crear íconos `maskable` dedicados puede provocar recortes en Android.

32. **`[BAJO]` `index.html:408, 723, 778, 839, 941, 1197, 1294` — Modales sin `hidden`/`aria-hidden` en reposo**
    - **Motivo:** `styles.css:152-154` usa `[hidden] { display: none !important; }` y `openModal`/`openLightbox` solo alternan `.open`; requiere actualización coordinada en `index.html` + `js/app.js`.

33. **`[BAJO]` Otros ítems de layout/mantenimiento/rendimiento en HTML/CSS/PWA**
    - `styles.css:6, 121` y bloques `@media` fragmentados (reordenar arriesga especificidad sin inspección visual).
    - `styles.css:439-441`: `touch-action: none` en barras flotantes (intencional sobre el globo 3D).
    - `index.html`: 83 atributos `style="..."` inline (migrar a CSS requiere verificación visual).
    - `manifest.json`: campos opcionales (`id`, `categories`, `screenshots`) — cambiar `id` en PWA ya instalada puede afectar identidad en Chromium.
    - Rendimiento (`auditoria/5.md` §5): `styles.css` (98,9 KB), Google Fonts render-blocking, 16 `backdrop-filter`, peso de `icons/icon-512.png` (149,5 KB) y 11 scripts JS sin bundle/minificación (requiere decisión de pipeline de build y medición real en móvil).
