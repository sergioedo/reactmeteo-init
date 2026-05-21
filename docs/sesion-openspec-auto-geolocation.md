# Sesión OpenSpec: geolocalización automática del navegador

Recorrido cronológico de una sesión completa con OpenSpec (`opsx:*`), aplicado al cambio `auto-browser-geolocation` sobre ReactMeteo. Incluye los prompts exactos del usuario, las preguntas formuladas por el asistente para alinear decisiones, y los ficheros que se crearon, editaron o movieron en cada paso (con extractos representativos).

> Fechas: 18–19 de mayo de 2026. Repositorio: `reactmeteo` (React 19 + Vite frontend, Express + Open-Meteo backend).

---

## Mapa rápido

| Fase | Comando | Salida principal |
|---|---|---|
| 1 | `/opsx:new` | scaffold + 3 preguntas de alineación |
| 2 | `/opsx:continue` ×4 | `proposal.md` → `design.md` → `specs/` → `tasks.md` |
| 4 | `/opsx:apply` | código backend + hook + widget; descubrimiento y pivote de proveedor |
| 5 | `/opsx:verify` | informe de 3 dimensiones (Completeness / Correctness / Coherence) |
| 6 | `/opsx:archive` | sync de delta specs + movimiento a `openspec/changes/archive/` |

---

## Fase 1 — `/opsx:new`: nacimiento del cambio

**Prompt:**
```
/opsx:new Geolocalización automática del navegador
```

**Qué hizo el comando:** ejecutó `openspec new change "auto-browser-geolocation"` con el schema por defecto (`spec-driven`), creando el directorio del cambio con metadatos de scaffold y mostrando la plantilla del primer artefacto (`proposal.md`).

### Fichero creado

- `openspec/changes/auto-browser-geolocation/.openspec.yaml` — marcador del schema y la fecha de creación.

```yaml
schema: spec-driven
created: 2026-05-18
```

### Preguntas del asistente antes de redactar el `proposal.md`

Para no inventar requisitos, el asistente formuló 3 preguntas mutuamente excluyentes antes de generar nada. Reproducidas literalmente:

1. **Trigger** — ¿Cuándo debe activarse la geolocalización del navegador?
   - Automático al cargar
   - Botón explícito "Usar mi ubicación"
   - Automático con opt-out persistido

2. **Backend API** — ¿Cómo viajan las coordenadas hasta el pronóstico?
   - Extender backend con `lat/lon` (recomendado)
   - Reverse-geocoding en el frontend

3. **Fallback** — ¿Qué pasa si el usuario rechaza el permiso o falla la geolocalización?
   - Mostrar input de ciudad sin error visible
   - Mostrar mensaje informativo + input
   - Solicitar ciudad por IP como segundo intento

**Respuestas del usuario:** `"1, si es viable, y 2"`, `"Extender backend con lat/lon"`, `"La más optima"`.

Interpretación que guió la propuesta: auto-prompt al cargar **+** botón manual coexistiendo, backend extendido, y fallback con mensaje informativo + input manual (sin IP).

---

## Fase 2 — `/opsx:continue` ×4: los artefactos

Cada invocación de `/opsx:continue` consultó el estado vía `openspec status --change <name> --json`, leyó las dependencias completadas, y generó el siguiente artefacto disponible.

### 2.1 — Primer `/opsx:continue` → `proposal.md`

**Prompt:** `/opsx:continue`

**Fichero creado:** `openspec/changes/auto-browser-geolocation/proposal.md` (30 líneas)

Estructura: `## Why`, `## What Changes`, `## Capabilities` (New + Modified), `## Impact`.

```markdown
## Why

Hoy el usuario debe teclear su ciudad cada vez que abre la app para ver el pronóstico,
lo que añade fricción innecesaria en un caso de uso ("¿qué tiempo hace donde estoy?")
que el navegador ya puede resolver de forma nativa. Activar la geolocalización del
navegador reduce el flujo a cero clics cuando el usuario concede permiso y conserva
la búsqueda manual como fallback.

## Capabilities

### New Capabilities

- `browser-geolocation`: detección automática de la ubicación del usuario en el frontend...
- `weather-by-coordinates`: extensión del endpoint `/weather` para aceptar latitud y longitud...
```

Las dos capabilities listadas aquí son contratos: cada una se materializa después en su propio `specs/<capability>/spec.md`.

### 2.2 — Segundo `/opsx:continue` → `design.md`

**Prompt:** `/opsx:continue`

**Fichero creado:** `openspec/changes/auto-browser-geolocation/design.md` (90 líneas)

Cubre `Context`, `Goals / Non-Goals`, **6 decisiones técnicas** con alternativas consideradas, `Risks / Trade-offs`, `Migration Plan` y `Open Questions`.

```markdown
### 1. Auto-prompt al montar + botón manual coexisten

Al montar `WeatherWidget` se invoca `navigator.geolocation.getCurrentPosition` una sola
vez. El botón "Usar mi ubicación" permanece visible siempre y permite reintentar bajo
demanda.

**Por qué:** el usuario pidió ambas opciones del menú ("1 si es viable, y 2"). El botón
cubre los casos en que el auto-prompt no se dispara (denegación previa persistida por
el navegador, navegación SPA sin recargar, cambio físico de ubicación).
```

Otras decisiones documentadas: opt-out en `localStorage`, `city` XOR `(lat, lon)` en el backend, estado `source` en el widget, opciones de `getCurrentPosition` (timeout 8s, no high-accuracy), cancelación por race condition.

### 2.3 — Tercer `/opsx:continue` → `specs/`

**Prompt:** `/opsx:continue`

**Ficheros creados** (138 líneas en total):

- `openspec/changes/auto-browser-geolocation/specs/browser-geolocation/spec.md` — 5 requisitos:
  1. Auto-detect on first load
  2. Manual "Usar mi ubicación" button
  3. Graceful degradation on geolocation failure
  4. Manual search cancels pending auto-geo
  5. Origin tracking for error messages

- `openspec/changes/auto-browser-geolocation/specs/weather-by-coordinates/spec.md` — 4 requisitos:
  1. `GET /weather` accepts latitude and longitude
  2. Input validation — mutually exclusive parameters
  3. Coordinate range validation
  4. Reverse-geocoding resolves location name

Formato delta con `## ADDED Requirements`, `### Requirement: <nombre>` y `#### Scenario: <nombre>` (exactamente 4 hashtags — clave para que OpenSpec lo parsee).

```markdown
## ADDED Requirements

### Requirement: GET /weather accepts latitude and longitude

The `GET /weather` endpoint SHALL accept `lat` and `lon` query parameters as an
alternative to `city`. When both `lat` and `lon` are present and valid, the endpoint
MUST return the forecast for those coordinates with the same response shape used for
city-based lookups: `{ location: { name, country }, hourly: { ... } }`.

#### Scenario: Valid coordinates return forecast

- **WHEN** the client sends `GET /weather?lat=40.4168&lon=-3.7038`
- **THEN** the server responds `200 OK` with `{ location: { name: "Madrid", country: "España" }, hourly: { ... } }`
```

### 2.4 — Cuarto `/opsx:continue` → `tasks.md`

**Prompt:** `/opsx:continue`

**Fichero creado:** `openspec/changes/auto-browser-geolocation/tasks.md` (34 líneas)

23 tareas en 4 grupos: **1. Backend** (1.1–1.7), **2. Frontend hook** (2.1–2.3), **3. Widget** (3.1–3.8), **4. Manual verification** (4.1–4.5). Formato `- [ ] X.Y descripción` para que `/opsx:apply` pueda trackear el progreso.

```markdown
## 1. Backend — coordinates support

- [ ] 1.1 Add input validation helper in `apps/backend/src/server.mjs` that enforces
       `city` XOR (`lat` AND `lon`); return `400 { error: "city_or_coords_required" }` otherwise
- [ ] 1.2 Add coordinate range validation (`lat` ∈ [-90, 90], `lon` ∈ [-180, 180], numeric);
       return `400 { error: "invalid_coords" }` on failure
- [ ] 1.3 Implement `getWeatherByCoords(lat, lon)` in `apps/backend/src/weather.mjs`...
```

A partir de este punto el cambio queda `4/4 artifacts complete` y desbloqueado para `/opsx:apply`.

---

## Fase 3 — Commits paso a paso _(fuera del alcance de este doc, por petición del usuario)_

5 commits con Conventional Commits en inglés, uno por artefacto del workflow. Visibles en `git log`.

---

## Fase 4 — `/opsx:apply`: implementación

**Prompt:** `/opsx:apply`

El comando leyó los 4 artefactos (`contextFiles`) y atacó las 23 tareas en orden. Cada tarea pasó de `- [ ]` a `- [x]` en `tasks.md` al completarse.

### Ficheros editados (backend)

- **`apps/backend/src/weather.mjs`** (+50 líneas) — nueva función `getWeatherByCoords(lat, lon)`, helper compartido `fetchForecast`, manejo de error `geocoding_failed`.

  ```js
  export async function getWeatherByCoords(latitude, longitude) {
    let geoJson;
    try {
      const geoRes = await fetch(
        `${REVERSE_GEOCODE_URL}?latitude=${latitude}&longitude=${longitude}&localityLanguage=es`
      );
      if (!geoRes.ok) {
        const err = new Error('geocoding_failed');
        err.code = 'geocoding_failed';
        throw err;
      }
      geoJson = await geoRes.json();
    } catch (err) {
      if (err?.code === 'geocoding_failed') throw err;
      ...
    }

    const name = geoJson?.city || geoJson?.locality || 'Tu ubicación';
    const country = geoJson?.countryName ?? '';
    const hourly = await fetchForecast(latitude, longitude);
    return { location: { name, country, latitude, longitude }, hourly };
  }
  ```

- **`apps/backend/src/server.mjs`** (+48 líneas) — validación `city XOR (lat, lon)`, rango de coords, dispatch a `502 geocoding_failed`.

  ```js
  app.get('/weather', async (req, res) => {
    try {
      const { city, lat, lon } = req.query;
      const hasCity = hasValue(city);
      const hasLat = hasValue(lat);
      const hasLon = hasValue(lon);

      const isCityQuery = hasCity && !hasLat && !hasLon;
      const isCoordsQuery = !hasCity && hasLat && hasLon;
      if (!isCityQuery && !isCoordsQuery) {
        return res.status(400).json({ error: 'city_or_coords_required' });
      }
      ...
    }
  });
  ```

### Ficheros creados (frontend)

- **`apps/frontend/src/hooks/useBrowserGeolocation.ts`** (87 líneas) — hook + tipos + helpers de `localStorage`.

  ```ts
  export type GeolocationErrorKind = "denied" | "unavailable" | "timeout" | "unsupported";

  export class GeolocationError extends Error {
    kind: GeolocationErrorKind;
    constructor(kind: GeolocationErrorKind) {
      super(kind);
      this.name = "GeolocationError";
      this.kind = kind;
    }
  }

  const POSITION_OPTIONS: PositionOptions = {
    timeout: 8000,
    maximumAge: 60000,
    enableHighAccuracy: false,
  };
  ```

### Ficheros editados (frontend)

- **`apps/frontend/src/components/WeatherWidget.tsx`** (+171/–42 líneas) — `useEffect` de auto-prompt, función `getWeatherByCoords` cliente, botón "Usar mi ubicación", `requestIdRef` para cancelación, error slot `geoError` separado del `error` de ciudad.

  ```tsx
  useEffect(() => {
    if (!geo.supported) return;
    if (isAutoPromptDisabled()) return;
    void requestGeolocation("auto-geo");
  }, []);

  const requestGeolocation = async (src: "auto-geo" | "manual-geo") => {
    const myId = ++requestIdRef.current;
    setSource(src);
    try {
      coords = await geo.request();
    } catch (err) {
      if (myId !== requestIdRef.current) return;
      if (err instanceof GeolocationError && err.kind === "denied") {
        disableAutoPrompt();
      }
      setGeoError(GEO_ERROR_MSG);
      return;
    }
    if (myId !== requestIdRef.current) return;
    await getWeatherByCoords(coords.lat, coords.lon, src, myId);
  };
  ```

### Pivote en plena implementación

Al ejecutar el primer `curl` contra coords reales (`?lat=40.4168&lon=-3.7038`) el servidor devolvió `502 geocoding_failed`. Investigación: **Open-Meteo no expone endpoint de reverse-geocoding** (sólo forward via `/v1/search`). El `design.md` y el `spec.md` de `weather-by-coordinates` lo daban por supuesto.

Decisión: cambiar el proveedor a **BigDataCloud** (`api.bigdatacloud.net/data/reverse-geocode-client`, sin API key). Cambio aplicado en 3 niveles:

- **Código** — `apps/backend/src/weather.mjs`: nueva URL + adaptación al payload (`geoJson.city`, `geoJson.countryName`).
- **Spec** — `specs/weather-by-coordinates/spec.md`: requisito reescrito de "Open-Meteo's reverse-geocoding endpoint" a "a reverse-geocoding service" para tratar el proveedor como detalle de implementación.
- **Design** — `design.md`: la Decisión 3 documenta explícitamente el descubrimiento y la elección de BigDataCloud.

Re-test con curl: `200 OK` con `{ location: { name: "Madrid", country: "España" } }`. ✓

### Verificación

- `npm run build` (frontend) y `npm run lint` ✓ sin errores.
- 7 invocaciones curl contra el backend (con `cors` instalado vía `--no-save` para suplir un gap preexistente en `apps/backend/package.json`) cubrieron todos los escenarios validables sin browser: city OK, coords OK, ambos, parcial, fuera de rango, no-numérico, vacío.

### Estado final del fichero `tasks.md`

20/23 marcadas como hechas. Las 3 restantes (`4.1`–`4.3`) son tests browser-only y quedan etiquetadas explícitamente como `PENDING USER`:

```markdown
- [ ] 4.1 Run `npm run dev` ... verify the auto-prompt fires on first load
       — **PENDING USER (browser-only)**
- [ ] 4.2 Deny the permission, reload, ... — **PENDING USER (browser-only)**
- [ ] 4.3 In DevTools, override geolocation to "Location unavailable" ...
       — **PENDING USER (browser-only)**
```

---

## Fase 5 — `/opsx:verify`: contraste código ↔ artefactos

**Prompt:** `/opsx:verify`

El comando emitió un informe de 3 dimensiones. No editó ningún fichero.

| Dimensión | Resultado |
|---|---|
| Completeness | 20/23 tareas, 9/9 requisitos implementados |
| Correctness  | 9/9 requisitos cubiertos, 12/13 escenarios verificables en código |
| Coherence    | 1 _warning_ + 2 _suggestions_, sin _criticals_ |

**Hallazgos principales (no bloqueantes):**

- _Warning:_ el estado `source` en `WeatherWidget.tsx` se asigna pero nunca se lee (`const [, setSource] = useState<Source>("idle")`). El requisito "Origin tracking for error messages" se cumple en la práctica vía los dos slots separados `error` / `geoError`, pero el campo `source` queda como dead state.
- _Suggestion:_ el botón se desactiva también durante `loading` de ciudad, más estricto que lo que pide la spec.
- _Suggestion:_ el cliente colapsa cualquier error de `/weather?lat=&lon=` a `GEO_ERROR_MSG`, perdiendo el matiz de un `geocoding_failed` específico.

Conclusión: ready for archive.

---

## Fase 6 — `/opsx:archive`: sincronización + movimiento

**Prompt:** `/opsx:archive`

### Preguntas del asistente antes de archivar

1. **Tasks pending** — Hay 3 tareas browser-only sin marcar (4.1–4.3). ¿Archivo igualmente?
   - Archivar igualmente
   - Cancelar y completarlas antes

2. **Spec sync** — ¿Sincronizar las delta specs a `openspec/specs/` antes de archivar?
   - Sincronizar ahora (recomendado)
   - Archivar sin sincronizar

**Respuestas del usuario:** `"Archivar igualmente"`, `"Sincronizar ahora (recomendado)"`.

### Ficheros creados (sync de delta specs)

`openspec/specs/` estaba vacío, por lo que ambas capabilities son `ADDED` netos. El sync consiste en promover los requisitos del delta a specs vivas autocontenidas (sin el header `## ADDED Requirements`, con título `# <Capability>` y sección `## Requirements`).

- **`openspec/specs/browser-geolocation/spec.md`** (73 líneas)
- **`openspec/specs/weather-by-coordinates/spec.md`** (69 líneas)

```markdown
# Weather by Coordinates

## Requirements

### Requirement: GET /weather accepts latitude and longitude

The `GET /weather` endpoint SHALL accept `lat` and `lon` query parameters as an
alternative to `city`. ...

#### Scenario: Valid coordinates return forecast

- **WHEN** the client sends `GET /weather?lat=40.4168&lon=-3.7038`
- **THEN** the server responds `200 OK` with ...
```

A partir de ahora, cualquier futuro cambio que toque estas capabilities usará estas specs como base para deltas `MODIFIED` / `REMOVED`.

### Ficheros movidos (archivo histórico)

El directorio del cambio se renombró por fecha y se movió bajo `openspec/changes/archive/`:

```
openspec/changes/auto-browser-geolocation/
  → openspec/changes/archive/2026-05-19-auto-browser-geolocation/
```

Contenido movido (sin modificar):
- `.openspec.yaml`
- `proposal.md`
- `design.md`
- `tasks.md`
- `specs/browser-geolocation/spec.md`
- `specs/weather-by-coordinates/spec.md`

---

## Fase 7 — Documentación de la sesión

**Prompts del usuario:**

```
me gustaria que generaras en docs un .md contando el paso a paso de lo que hemos
hecho con openspec en esta sesión. no tiene valor que haya tareas pendientes para
este caso. tb me gustaría que comentaras en ese doc los ficheros que se crean,
editan y mueven en cada paso (tienes el git como apoyo para verlo) y que contenido
tiene cada uno usando algún extracto
```

```
en el doc introduce de forma exacta mis prompts (exceptuando el de git)
tb introduce qué preguntas me has hecho
```

**Fichero creado:** este mismo documento, `docs/sesion-openspec-auto-geolocation.md`.

---

## Apéndice — Resumen de ficheros tocados en toda la sesión

### Creados

| Ruta | Origen | Líneas |
|---|---|---|
| `openspec/changes/auto-browser-geolocation/.openspec.yaml` | scaffold (`/opsx:new`) | 2 |
| `openspec/changes/auto-browser-geolocation/proposal.md` | `/opsx:continue` #1 | 30 |
| `openspec/changes/auto-browser-geolocation/design.md` | `/opsx:continue` #2 | 90 |
| `openspec/changes/auto-browser-geolocation/specs/browser-geolocation/spec.md` | `/opsx:continue` #3 | 71 |
| `openspec/changes/auto-browser-geolocation/specs/weather-by-coordinates/spec.md` | `/opsx:continue` #3 | 67 |
| `openspec/changes/auto-browser-geolocation/tasks.md` | `/opsx:continue` #4 | 34 |
| `apps/frontend/src/hooks/useBrowserGeolocation.ts` | `/opsx:apply` | 87 |
| `openspec/specs/browser-geolocation/spec.md` | `/opsx:archive` (sync) | 73 |
| `openspec/specs/weather-by-coordinates/spec.md` | `/opsx:archive` (sync) | 69 |

### Editados

| Ruta | Origen | Diff |
|---|---|---|
| `apps/backend/src/weather.mjs` | `/opsx:apply` | refactor + nuevo export |
| `apps/backend/src/server.mjs` | `/opsx:apply` | validación + nueva ruta interna |
| `apps/frontend/src/components/WeatherWidget.tsx` | `/opsx:apply` | +171 / –42 |
| `openspec/changes/auto-browser-geolocation/tasks.md` | `/opsx:apply` (progreso) | 20× `[ ]` → `[x]` |
| `openspec/changes/auto-browser-geolocation/design.md` | `/opsx:apply` (pivote provider) | Decisión 3 + Riesgos |
| `openspec/changes/auto-browser-geolocation/specs/weather-by-coordinates/spec.md` | `/opsx:apply` (pivote provider) | requisito de geocoding |

### Movidos

| De | A |
|---|---|
| `openspec/changes/auto-browser-geolocation/` (directorio completo) | `openspec/changes/archive/2026-05-19-auto-browser-geolocation/` |
