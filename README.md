# Viaje a Europa · Atlas 3D de Recuerdos

**Viaje-Europa** es un atlas 3D editorial y diario de viaje interactivo construido como aplicación web progresiva (**PWA** *zero-build*) lista para ejecutarse de forma local o publicarse directamente en **GitHub Pages**.

Combina tres atmósferas visuales intercambiables —**Diario Editorial** (papel cálido por defecto), *Atlas Nocturno* y *Atlántico & Terracota*— para transformar tus fotografías y notas de ruta (desde Chile hacia Europa y regreso) en un recorrido cinematográfico sobre el globo terráqueo.

---

## Características principales

- **Tierra 3D interactiva con zoom de hasta `60×`**: navegación fluida sobre el globo con proyección de arcos geodésicos, etiquetas de ciudades, coordenadas DMS (`35°25'S · 71°39'W`) y agrupación automática de paradas cronológicas (incluyendo rutas ida y vuelta como paradas distintas).
- **Tour cinematográfico con vehículos vectoriales**: reproducción animada tramo a tramo con inferencia automática de transporte (`local`, `car`, `bus`, `train`, `flight`) y personalización manual por tramo (`stopOverrides.nextTransport`).
- **Soporte JPG, PNG, WebP, HEIC y RAW de cámara**: detección por firma binaria (incluso sin extensión) para `.CR2`, `.CR3`, `.NEF`, `.ARW`, `.DNG`, `.RAF`, `.ORF`, `.RW2`, `.PEF` y `.SRW`, extracción de JPEG embebido de alta resolución (`RAF`, `CR3 PRVW`, `TIFF/ARW`), lectura EXIF/GPS/XMP y compresión en el navegador.
- **Calibrador de reloj de cámara**: corrige desfases de fecha/hora por modelo de cámara (p. ej., reloj adelantado en años o husos horarios distintos) conservando `rawTakenAt`, con reversión segura y sin afectar las fotos de otros dispositivos como el teléfono.
- **Cascada inteligente de detección de ubicación en 4 niveles**:
  1. **Nivel 1 · Metadatos**: coordenadas EXIF GPS (`99%`), ciudad en XMP/IPTC (`86%`), pistas en el nombre de archivo y alerta de fecha futura sospechosa (`suspiciousFutureClock`).
  2. **Nivel 2 · Contexto temporal**: herencia desde fotos georreferenciadas vecinas (±6 h) o interpolación entre dos capturas cercanas antes y después.
  3. **Nivel 3 · Identificación visual híbrida**: firma visual local de 16 dimensiones por similitud coseno (`>= 0.82`), OCR opcional en el navegador y análisis opcional con **Gemini Flash Vision**.
  4. **Nivel 4 · Selección manual**: candidatos rápidos basados en las paradas del viaje y catálogo de ciudades de Chile y Europa.
- **Diario de notas y respaldo completo**: almacenamiento local en **IndexedDB** (`viaje_europa_db`) con exportación/importación JSON (incluyendo miniaturas e imágenes).
- **Modo solo lectura y enlaces compartidos**: sanitización automática (`sanitizeTripForReadOnly` / `exportBackupBundle({ readOnly: true })`) que excluye notas privadas y claves sensibles, compatible con carga estática (`?mode=readonly` desde `data/shared-trip.json`) o enlace público de Supabase (`?share=<token>`).

---

## Cómo probar en local

Como es una PWA *zero-build* (HTML, CSS y JS estándar sin empaquetador), basta servir la raíz del repositorio con cualquier servidor HTTP estático:

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080` en tu navegador. Si es la primera vez que abres la aplicación, puedes explorar inmediatamente la ruta de ejemplo precargada (**Talca → Curicó → Santiago → Barcelona → Madrid → París → Roma**).

---

## Publicación en GitHub Pages

1. Sube este repositorio a GitHub (rama `main`).
2. Ve a **Settings → Pages** en tu repositorio.
3. En **Source**, selecciona **Deploy from a branch**.
4. Elige **Branch: `main`** y carpeta **`/ (root)`**, y guarda los cambios.
5. El archivo `.nojekyll` en la raíz asegura que GitHub Pages sirva todos los módulos y recursos estáticos tal cual.

---

## Configuraciones opcionales

### 1. Gemini Flash Vision (reconocimiento visual por IA)

Si quieres identificar monumentos o ciudades en fotos sin GPS ni vecinas temporales:

1. Genera una clave gratuita en **Google AI Studio**.
2. Ingresa la clave desde los ajustes de ubicación dentro de la aplicación.
3. La clave se guarda **únicamente en el `localStorage` de tu navegador** (`viaje_europa_gemini_key`) y nunca se incluye en respaldos exportados ni en enlaces de solo lectura.

### 2. Supabase (sincronización en la nube y enlace público `?share=<token>`)

Para respaldar tus viajes entre dispositivos o publicar un enlace público de solo lectura:

1. Crea un proyecto en **Supabase** y ejecuta el script [`supabase/schema.sql`](supabase/schema.sql) en el **SQL Editor**. Este archivo crea las tablas `trips`, `photos` y `notes`, el bucket privado `trip-photos` y las políticas **RLS (Row Level Security)** para proteger tus datos privados y permitir lectura anónima únicamente cuando `is_public = true`.
2. Configura `url` y `anonKey` (clave pública `anon` de Supabase) en [`cloud-config.js`](cloud-config.js) o directamente desde el panel de nube en la interfaz de la app (`window.VIAJE_CLOUD_CONFIG`).
3. Una vez autenticado y sincronizado el viaje, activa la opción de compartir para generar el enlace público con parámetro `?share=<token>`. Los visitantes accederán en modo solo lectura sin ver notas privadas ni credenciales.

---

## Pruebas automatizadas y verificación de sintaxis

El proyecto incluye una suite de pruebas unitarias en Node.js sin dependencias externas (`tests/test_journey_engine.js`) y un flujo de CI en [`.github/workflows/tests.yml`](.github/workflows/tests.yml).

Para verificar la sintaxis de todos los scripts y ejecutar las pruebas localmente (Node.js 22+):

```bash
node --check cloud-config.js js/*.js tests/*.js
node tests/test_journey_engine.js
```
