# Walkthrough: OpenSpec onboarding — añadir timeouts a las llamadas upstream del backend

*2026-05-18T23:55:30Z by Showboat 0.6.1*
<!-- showboat-id: ab1696b6-003d-4a8c-a822-39f6abac6244 -->

Este documento reconstruye, paso a paso, una sesión real de Claude Code en la que se invocó la skill `/opsx:onboard` para aprender el flujo de OpenSpec llevando a cabo un cambio real sobre el proyecto **reactmeteo**.

El cambio elegido fue pequeño y bien delimitado: **añadir un timeout duro de 5 segundos a las llamadas HTTP salientes que hace el backend** al servir `GET /weather?lat&lon`. Hasta entonces, si el reverse-geocoder de BigDataCloud o la API de previsión de Open-Meteo se quedaban colgados, la petición del cliente colgaba con ellos sin tope superior.

El ciclo recorrió las 8 fases canónicas de OpenSpec — **explore → new → proposal → specs → design → tasks → apply → archive** — y dejó tras de sí cinco commits, cuatro artefactos en `openspec/changes/` (luego archivados), un nuevo requisito en la spec principal y ~25 líneas de código en producción.

A continuación, vamos en orden cronológico mostrando los artefactos generados y los fragmentos de código tocados.

## Fase 1 · Punto de partida

El usuario abrió Claude Code en la raíz del repo, hizo `/clear` para limpiar el contexto y lanzó:

> `/opsx:onboard de algo que implique a alguna de las 2 specs openspec/specs`

La skill `openspec-onboard` (alias `opsx:onboard`) está diseñada para enseñar el flujo *haciendo* un ciclo real, no leyendo documentación. Lo primero que hace es comprobar que el CLI de OpenSpec está instalado y escanear las specs existentes.

```bash
openspec --version && ls openspec/specs/
```

```output
1.3.1
browser-geolocation
weather-by-coordinates
```

Con esa información (CLI 1.3.1, dos capabilities — `browser-geolocation` y `weather-by-coordinates`), la skill propuso **cinco tareas candidatas** todas pequeñas y ancladas a una de las dos specs:

1. **Backend timeouts para llamadas HTTP externas** (spec `weather-by-coordinates`).
2. Botón *"Reactivar ubicación automática"* (spec `browser-geolocation`).
3. Rechazar nombres de ciudad excesivamente largos (`weather-by-coordinates`).
4. Fallback de nombre vacío en reverse-geocode 200 (`weather-by-coordinates`).
5. *Otra cosa*.

El usuario eligió la **1**.

## Fase 2 · Explore — entender antes de comprometerse

Antes de crear nada, la skill abrió un *quick exploration* sobre `apps/backend/src/weather.mjs` y `server.mjs` para identificar exactamente dónde estaban las llamadas `fetch` sin timeout. Este es el código tal y como estaba **antes** del cambio, recuperado del commit `93c0c64^` (justo antes del primer commit del ciclo):

```bash
git show 93c0c64^:apps/backend/src/weather.mjs | sed -n '1,40p'
```

```output
import fetch from 'node-fetch';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_GEOCODE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

async function fetchForecast(latitude, longitude) {
  const res = await fetch(
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}&hourly=temperature_2m,weathercode&forecast_days=1`
  );
  const json = await res.json();
  return json.hourly;
}

export async function getWeatherByCity(city) {
  const geoRes = await fetch(`${GEOCODE_URL}?name=${encodeURIComponent(city)}&count=1`);
  const geoJson = await geoRes.json();
  const location = geoJson.results?.[0];
  if (!location) throw new Error('city_not_found');

  const { latitude, longitude, name, country } = location;
  const hourly = await fetchForecast(latitude, longitude);
  return {
    location: { name, country, latitude, longitude },
    hourly,
  };
}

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
```

Tres puntos `fetch(...)` sin timeout:

- línea 8 — `fetchForecast` contra Open-Meteo.
- línea 16 — geocode directo en `getWeatherByCity` (queda fuera del scope porque la spec `weather-by-coordinates` no lo cubre).
- línea 32 — reverse-geocode dentro de `getWeatherByCoords` contra BigDataCloud.

La skill también enumeró las decisiones abiertas que tocaba consensuar **antes** de escribir nada: qué código HTTP devolver (502 vs 504), qué duración elegir (5 s vs otro), y si extender o no al endpoint de `city`. Estas tres preguntas se respondieron al revisar el draft de la propuesta.

## Fase 3 · `openspec new change` — el contenedor

Un *change* en OpenSpec es la carpeta que agrupa los cuatro artefactos del trabajo (proposal, design, specs, tasks). Se crea con un único comando que sólo escribe un `.openspec.yaml` perezoso; el resto de archivos llegan a medida que la sesión avanza.

```bash
cat openspec/changes/archive/2026-05-18-add-upstream-call-timeouts/.openspec.yaml
```

```output
schema: spec-driven
created: 2026-05-18
```

Eso es todo lo que vive en el momento de crear el change: un YAML de dos líneas. Justo este fichero es el que viaja en el primer commit del ciclo, **`93c0c64 feat(openspec): ✨ add upstream call timeouts configuration`**.

## Fase 4 · Proposal — el porqué

La propuesta captura motivación y alcance en pocas líneas. La skill mostró un borrador, planteó las tres decisiones abiertas, y al confirmarlas las usó para fijar el texto definitivo. El resultado vive en `openspec/changes/.../proposal.md`:

```bash
cat openspec/changes/archive/2026-05-18-add-upstream-call-timeouts/proposal.md
```

```output
## Why

The `GET /weather?lat&lon` endpoint makes two external HTTP calls (reverse-geocode on `bigdatacloud.net`, forecast on `api.open-meteo.com`) without a timeout. If either upstream hangs, our request hangs with it — there is no upper bound. A slow upstream can leak event-loop resources to zombie connections and, worse, leave clients waiting indefinitely without an actionable error.

## What Changes

- Every external HTTP call made on the `/weather?lat&lon` path gets a hard **5-second timeout** enforced via `AbortController`.
- When the timeout expires, the endpoint responds **`504 Gateway Timeout`** with `{ error: "upstream_timeout" }` instead of staying pending.
- A reusable `fetchWithTimeout` helper is added in `weather.mjs`.

## Capabilities

### Modified Capabilities
- `weather-by-coordinates`: adds an upstream-call timeout requirement, with scenarios for reverse-geocode timeout and forecast timeout.

## Impact

- `apps/backend/src/weather.mjs`: introduce `fetchWithTimeout`; apply to the reverse-geocode and forecast calls inside `getWeatherByCoords`.
- `apps/backend/src/server.mjs`: map the `upstream_timeout` error code to a `504` response, before the generic `500` catch.
- Spec `openspec/specs/weather-by-coordinates/spec.md`: a new requirement materialises on archive; in this change only the delta lives in `specs/`.
```

La estructura es deliberadamente ligera — sólo cuatro bloques (`Why`, `What Changes`, `Capabilities`, `Impact`). El propósito no es ser exhaustivo, es servir de *elevator pitch* del trabajo que cualquier persona pueda leer en 30 segundos.

## Fase 5 · Spec delta — el qué, en formato testeable

A diferencia de la propuesta, las specs hablan en términos **precisos y reproducibles** usando el patrón `WHEN/THEN/AND`. Como este change *modifica* una capability ya existente, lo que se guarda en `openspec/changes/.../specs/<capability>/spec.md` es un **delta** — un archivo que sólo describe lo que se añade, y que se fusionará con la spec principal al archivar.

Una sutileza importante que la propia skill se autocorrigió a mitad: como el requisito es **nuevo** (no modifica uno existente dentro de la capability), va bajo `## ADDED Requirements`, no `## MODIFIED Requirements`. El CLI distingue entre estos encabezados al validar y al fusionar.

```bash
cat openspec/changes/archive/2026-05-18-add-upstream-call-timeouts/specs/weather-by-coordinates/spec.md
```

```output
## ADDED Requirements

### Requirement: Upstream call timeout

Every external HTTP call performed in service of `GET /weather?lat&lon` SHALL be subject to a 5000 ms timeout, enforced via `AbortController`. If any upstream call does not respond within that window, the endpoint MUST respond `504 Gateway Timeout` with `{ error: "upstream_timeout" }` and MUST NOT return a partial forecast.

#### Scenario: Reverse-geocoding times out

- **WHEN** valid coordinates are provided and the reverse-geocoding service does not respond within 5000 ms
- **THEN** the server aborts the in-flight request and responds `504 Gateway Timeout` with `{ error: "upstream_timeout" }`
- **AND** the forecast call is NOT made

#### Scenario: Forecast call times out

- **WHEN** valid coordinates are provided, reverse-geocoding succeeds, and the forecast service does not respond within 5000 ms
- **THEN** the server aborts the in-flight request and responds `504 Gateway Timeout` with `{ error: "upstream_timeout" }`

#### Scenario: Upstream responds within the timeout window

- **WHEN** both upstream calls complete in less than 5000 ms each
- **THEN** the response shape and status code are unchanged from the existing behaviour (`200 OK` with `{ location, hourly }`)
```

Cada `Scenario` se lee literalmente como un caso de prueba: tres situaciones — timeout en el reverse-geocode, timeout en el forecast, y el camino feliz — con su comportamiento esperado. La palabra clave **`SHALL`** del requisito y los **`MUST`** dentro del escenario son normativos: a la hora de revisar la implementación, basta con preguntarse "¿estoy cumpliendo cada `MUST`?".

## Fase 6 · Design — el cómo (decisiones y trade-offs)

El design captura las decisiones técnicas no obvias. Para un cambio pequeño puede ser breve, pero conviene escribir explícitamente las decisiones que un revisor te preguntaría: *¿por qué 5 segundos? ¿por qué 504 y no 502? ¿por qué no una librería?*

```bash
cat openspec/changes/archive/2026-05-18-add-upstream-call-timeouts/design.md
```

````output
## Context

`apps/backend/src/weather.mjs` makes two outbound calls per coords request: reverse-geocode (`bigdatacloud.net`) and forecast (`api.open-meteo.com`). Both use `node-fetch` with default behavior — no timeout, no abort plumbing. A hanging upstream pins one of our Express handlers indefinitely.

## Goals / Non-Goals

**Goals:**
- Bound every upstream call in the coords path at 5000 ms.
- Translate timeout into a deterministic `504` + `{ error: "upstream_timeout" }` response.
- Keep the change small and local to `weather.mjs` (helper) and `server.mjs` (error mapping).

**Non-Goals:**
- Touching the `?city=` path. The `weather-by-coordinates` spec does not cover it; out of scope here.
- Per-call retries, circuit breakers, or jitter. Pure timeout, single attempt.
- Configurable timeout via env var. 5000 ms is hardcoded for now; revisit if it becomes a knob.

## Decisions

### Decision 1: 5000 ms timeout

5 s is comfortably above realistic upstream latencies (Open-Meteo p99 < 1 s in informal observation) and well below the implicit client expectation (no one waits 30 s for a weather widget). It also matches a typical reverse-proxy default, so we fail before the proxy does.

### Decision 2: `504 Gateway Timeout` (not `502`)

The existing code returns `502` for `geocoding_failed` (upstream returned an error response). Timeouts are a different category — the upstream did not return *anything* in time. `504 Gateway Timeout` is the textbook code for "upstream took too long," and keeping it distinct from `502` lets clients distinguish the two failure modes if they ever need to.

### Decision 3: `AbortController` + `setTimeout`, not a library

Node 18+ and `node-fetch` v3 both honor `signal: controller.signal`. A 10-line helper covers it without adding a dep:

```js
function fetchWithTimeout(url, options = {}, ms = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}
```

`AbortError` is caught in `weather.mjs`, re-wrapped as `Error('upstream_timeout')` with `err.code = 'upstream_timeout'`, propagated to `server.mjs`. This mirrors the existing `geocoding_failed` pattern, so the mapping in `server.mjs` is one extra `if` branch.

### Decision 4: Order of checks in `server.mjs`

The new check goes **before** the existing `geocoding_failed` branch — both are upstream errors, but timeout is the more specific signal and should not fall through into a generic `502`.
````

Cuatro decisiones, cada una con su justificación. Especialmente interesante la **Decisión 4**: documentar el *orden* de los `if` en `server.mjs` parece detalle de implementación, pero es exactamente lo que evita un bug futuro — si alguien añade una rama nueva en medio sin saberlo, se rompería el contrato del spec ("timeout MUST return 504, no 502").

## Fase 7 · Tasks — desmenuzar el trabajo

El último artefacto antes de implementar es `tasks.md`: una checklist plana que se va marcando a medida que se va aplicando.

```bash
cat openspec/changes/archive/2026-05-18-add-upstream-call-timeouts/tasks.md
```

```output
# Tasks

## 1. Backend helper

- [x] 1.1 Add `fetchWithTimeout(url, options, ms = 5000)` in `apps/backend/src/weather.mjs`, using `AbortController`.
- [x] 1.2 Wrap `AbortError` and re-throw as `Error('upstream_timeout')` with `err.code = 'upstream_timeout'`.

## 2. Apply timeout to coords path

- [x] 2.1 Replace the reverse-geocode `fetch(...)` in `getWeatherByCoords` with `fetchWithTimeout(...)`.
- [x] 2.2 Replace the `fetch(...)` inside `fetchForecast` with `fetchWithTimeout(...)`. (Only the coords path needs it for this spec; the city path also benefits but is out of scope.)
- [x] 2.3 In `getWeatherByCoords`, ensure the `upstream_timeout` error propagates without being re-wrapped as `geocoding_failed`.

## 3. Map error to HTTP response

- [x] 3.1 In `apps/backend/src/server.mjs`, add an `if (err?.code === 'upstream_timeout')` branch returning `504` with `{ error: 'upstream_timeout' }`, placed before the existing `geocoding_failed` check.

## 4. Verify

- [x] 4.1 Run `openspec validate add-upstream-call-timeouts` — must pass.
- [ ] 4.2 Manual smoke: start the backend (`npm run dev` in `apps/backend`), hit `GET /weather?lat=40.4168&lon=-3.7038`, confirm a normal `200` still works.
- [ ] 4.3 Manual timeout check: point one of the URL constants at an unroutable host (e.g. `http://10.255.255.1/`) temporarily, hit the endpoint, confirm a `504` with `{ error: 'upstream_timeout' }` arrives in ~5 s. Revert.
```

Cuatro grupos lógicos: helper, aplicación al path de coords, mapeo de error y verificación. Las dos tareas 4.2 y 4.3 quedaron sin marcar a propósito — son smoke tests manuales que requieren arrancar el backend y editar/revertir una URL; el agente avisó al usuario en lugar de ejecutarlas por sí mismo.

Llegado este punto del onboarding, los **cuatro artefactos viajaron juntos** en el segundo commit del ciclo, **`557f2ac feat(openspec): ✨ add timeout handling for external API calls documentation`**:

```bash
git show --stat --format='%h %s%n' 557f2ac
```

```output
557f2ac feat(openspec): ✨ add timeout handling for external API calls documentation


 .../changes/add-upstream-call-timeouts/design.md   | 44 ++++++++++++++++++++++
 .../changes/add-upstream-call-timeouts/proposal.md | 20 ++++++++++
 .../specs/weather-by-coordinates/spec.md           | 21 +++++++++++
 .../changes/add-upstream-call-timeouts/tasks.md    | 22 +++++++++++
 4 files changed, 107 insertions(+)
```

## Fase 8 · Apply — implementación guiada por las tareas

Con los artefactos en su sitio y validados (`openspec validate add-upstream-call-timeouts` → `Change ... is valid`), tocó tachar la checklist. La skill ejecutó los cambios de código y, en cada bloque, actualizó `tasks.md` marcando `[x]`.

Los dos ficheros tocados:

```bash
sed -n '1,23p' apps/backend/src/weather.mjs
```

```output
import fetch from 'node-fetch';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_GEOCODE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const UPSTREAM_TIMEOUT_MS = 5000;

async function fetchWithTimeout(url, options = {}, ms = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('upstream_timeout');
      timeoutErr.code = 'upstream_timeout';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
```

El helper acabó siendo ligeramente más robusto que el del design: en lugar de un `.finally(clearTimeout)` encadenado, usa `try/catch/finally` para distinguir `AbortError` del resto de errores y re-emitir un `Error('upstream_timeout')` con `err.code`. Ese `err.code` es la clave de toda la cadena — viaja desde el helper hasta el handler de Express.

El catch dentro de `getWeatherByCoords` tuvo que aprender a **no** re-envolver el timeout como `geocoding_failed`:

```bash
sed -n '47,65p' apps/backend/src/weather.mjs
```

```output
export async function getWeatherByCoords(latitude, longitude) {
  let geoJson;
  try {
    const geoRes = await fetchWithTimeout(
      `${REVERSE_GEOCODE_URL}?latitude=${latitude}&longitude=${longitude}&localityLanguage=es`
    );
    if (!geoRes.ok) {
      const err = new Error('geocoding_failed');
      err.code = 'geocoding_failed';
      throw err;
    }
    geoJson = await geoRes.json();
  } catch (err) {
    if (err?.code === 'upstream_timeout') throw err;
    if (err?.code === 'geocoding_failed') throw err;
    const wrapped = new Error('geocoding_failed');
    wrapped.code = 'geocoding_failed';
    throw wrapped;
  }
```

La línea `if (err?.code === 'upstream_timeout') throw err;` es exactamente la tarea **2.3**: propagar el timeout sin re-envolverlo. Si faltara, el `catch` lo etiquetaría como `geocoding_failed` y el cliente vería un `502` cuando debería ser un `504`.

Luego, en `server.mjs`, el mapeo del código a respuesta HTTP — siguiendo la **Decisión 4** del design (antes del `geocoding_failed`):

```bash
sed -n '48,60p' apps/backend/src/server.mjs
```

```output
    try {
      const data = await getWeatherByCoords(latNum, lonNum);
      return res.json(data);
    } catch (err) {
      if (err?.code === 'upstream_timeout') {
        return res.status(504).json({ error: 'upstream_timeout' });
      }
      if (err?.code === 'geocoding_failed') {
        return res.status(502).json({ error: 'geocoding_failed' });
      }
      throw err;
    }
  } catch (err) {
```

Tres líneas nuevas en `server.mjs` y, con eso, el ciclo de propagación queda cerrado:

> `fetchWithTimeout` → `AbortError` → `Error('upstream_timeout')` → `getWeatherByCoords` (re-throw) → `server.mjs` (504 Gateway Timeout)

Estos cambios se sellaron en el commit **`b61c13f feat(code): ✨ add timeout handling for upstream API calls`**:

```bash
git show --stat --format='%h %s' b61c13f
```

```output
b61c13f feat(code): ✨ add timeout handling for upstream API calls

 apps/backend/src/server.mjs  |  3 +++
 apps/backend/src/weather.mjs | 23 +++++++++++++++++++++--
 2 files changed, 24 insertions(+), 2 deletions(-)
```

Tras escribir el código, la skill marcó las cinco tareas de `tasks.md` como `[x]` (1.1, 1.2, 2.1, 2.2, 2.3, 3.1). Ese movimiento puramente de checkboxes viajó en su propio commit, **`97b8d1d feat(openspec): ✨ add timeout handling for upstream API calls`** — un commit pequeño deliberadamente, separar las casillas de los hechos.

## Fase 9 · Verify — comprobaciones automáticas

Antes de archivar, dos chequeos rápidos: el validate de OpenSpec y un parse de sintaxis con `node --check`.

```bash
node --check apps/backend/src/weather.mjs && node --check apps/backend/src/server.mjs && echo 'syntax OK'
```

```output
syntax OK
```

El change ya estaba archivado al ejecutar este walkthrough, así que `openspec validate` sobre el nombre del change ya no aplica. En la sesión original, sin embargo, fue lo último antes de archivar y devolvió `Change 'add-upstream-call-timeouts' is valid`. Las tareas 4.2 y 4.3 (smoke tests manuales arrancando el backend) se documentaron como pendientes para que las corriera el usuario.

## Fase 10 · Archive — fusionar el delta con la spec principal

`openspec archive add-upstream-call-timeouts --yes` mueve la carpeta a `openspec/changes/archive/<YYYY-MM-DD>-<name>/` y, lo más importante, **fusiona el delta en la spec principal** de la capability afectada. Aquí la sesión se topó con un problema pre-existente: la spec `weather-by-coordinates/spec.md` no tenía la sección `## Purpose` que el validador exige al reconstruir. La skill lo diagnosticó, añadió un `## Purpose` mínimo, y volvió a intentar archivar.

Esto es lo que terminó en disco:

```bash
sed -n '1,10p' openspec/specs/weather-by-coordinates/spec.md
```

```output
# Weather by Coordinates

## Purpose

Expose the existing `GET /weather` endpoint as a coordinates-aware lookup: clients can request a forecast by `lat`/`lon` in addition to the legacy `city` parameter. The backend reverse-geocodes the coordinates to a human-readable place name and returns the same response shape used for city queries.
## Requirements
### Requirement: GET /weather accepts latitude and longitude

The `GET /weather` endpoint SHALL accept `lat` and `lon` query parameters as an alternative to `city`. When both `lat` and `lon` are present and valid, the endpoint MUST return the forecast for those coordinates with the same response shape used for city-based lookups: `{ location: { name, country }, hourly: { time, temperature_2m, weathercode } }`.

```

Y este es el nuevo requisito tras la fusión — ahora vive directamente en la spec principal de la capability `weather-by-coordinates`:

```bash
grep -n 'Upstream call timeout' openspec/specs/weather-by-coordinates/spec.md && echo '---' && sed -n '73,92p' openspec/specs/weather-by-coordinates/spec.md
```

```output
73:### Requirement: Upstream call timeout
---
### Requirement: Upstream call timeout

Every external HTTP call performed in service of `GET /weather?lat&lon` SHALL be subject to a 5000 ms timeout, enforced via `AbortController`. If any upstream call does not respond within that window, the endpoint MUST respond `504 Gateway Timeout` with `{ error: "upstream_timeout" }` and MUST NOT return a partial forecast.

#### Scenario: Reverse-geocoding times out

- **WHEN** valid coordinates are provided and the reverse-geocoding service does not respond within 5000 ms
- **THEN** the server aborts the in-flight request and responds `504 Gateway Timeout` with `{ error: "upstream_timeout" }`
- **AND** the forecast call is NOT made

#### Scenario: Forecast call times out

- **WHEN** valid coordinates are provided, reverse-geocoding succeeds, and the forecast service does not respond within 5000 ms
- **THEN** the server aborts the in-flight request and responds `504 Gateway Timeout` with `{ error: "upstream_timeout" }`

#### Scenario: Upstream responds within the timeout window

- **WHEN** both upstream calls complete in less than 5000 ms each
- **THEN** the response shape and status code are unchanged from the existing behaviour (`200 OK` with `{ location, hourly }`)

```

Fíjate en lo que ha pasado: el delta que en el change vivía bajo `## ADDED Requirements` ha sido **promovido** al cuerpo principal de la spec, manteniendo el mismo formato `Requirement: ... / Scenario: WHEN/THEN`. El delta cumple su función y queda histórico en el archive.

Este último paso viajó en el commit final del ciclo, **`96e371b feat(openspec): ✨ add 5s timeout for external API calls documentation`**, que movió la carpeta del change a `archive/2026-05-18-add-upstream-call-timeouts/` y reescribió la spec principal.

## Resumen · cinco commits, un ciclo

```bash
git log --oneline 93c0c64^..96e371b
```

```output
96e371b feat(openspec): ✨ add 5s timeout for external API calls documentation
97b8d1d feat(openspec): ✨ add timeout handling for upstream API calls
b61c13f feat(code): ✨ add timeout handling for upstream API calls
557f2ac feat(openspec): ✨ add timeout handling for external API calls documentation
93c0c64 feat(openspec): ✨ add upstream call timeouts configuration
```

## Mapeo onboard ↔ comandos `/opsx:*`

El comando `/opsx:onboard` no es un comando aislado: internamente recorre **11 fases**, y cada fase se mapea a un comando `/opsx:*` específico (o a una porción de uno). Esta es la equivalencia, comparada con lo que realmente ocurrió en la sesión:

| Fase de `/opsx:onboard`     | Comando `/opsx:*` equivalente     | Qué pasó en la sesión                                                          |
|-----------------------------|-----------------------------------|---------------------------------------------------------------------------------|
| 1. Welcome                  | **`/opsx:onboard`** *(lanzamiento)* | "Welcome to OpenSpec! I'll walk you through…"                                 |
| 2. Task Selection           | — *(análisis del codebase)*       | 5 sugerencias tras escanear specs + `git log`. El usuario eligió la 1          |
| 3. Explore Demo             | **`/opsx:explore`**               | El *Quick Exploration* con el diagrama ASCII de las 3 llamadas `fetch`         |
| 4. Create the Change        | **`/opsx:new`**                   | `openspec new change add-upstream-call-timeouts` → commit `93c0c64`            |
| 5. Proposal                 | **`/opsx:continue`** (iter. 1)    | Borrador `## Why / ## What Changes` → `proposal.md`                            |
| 6. Specs                    | **`/opsx:continue`** (iter. 2)    | Delta `## ADDED Requirements → Upstream call timeout` con 3 escenarios         |
| 7. Design                   | **`/opsx:continue`** (iter. 3)    | 4 decisiones: 5 s, 504, `AbortController` casero, orden del `if`               |
| 8. Tasks                    | **`/opsx:continue`** (iter. 4)    | `tasks.md` con 4 grupos. Commit `557f2ac` cierra fases 5–8                     |
| 9. Apply (implementación)   | **`/opsx:apply`**                 | Edits a `weather.mjs` + `server.mjs`, checkboxes. Commits `b61c13f` + `97b8d1d` |
| 10. Archive                 | **`/opsx:archive`**               | `openspec archive --yes` → fusión del delta + mover a `archive/…`. Commit `96e371b` |
| 11. Recap & Next Steps      | — *(narración final)*             | Tabla de "Command Reference" y mensaje de cierre                               |

**Atajos que también encajan, pero que esta sesión no usó:**

- **`/opsx:propose`** ≡ fases **4 + 5 + 6 + 7 + 8** en una sola pasada — crea el change y todos los artefactos juntos. El onboard hace lo opuesto: ir paso a paso para mostrar cada artefacto por separado.
- **`/opsx:verify`** comprobaría la implementación contra los artefactos antes de archivar. En la sesión su rol lo cubrieron `openspec validate add-upstream-call-timeouts` y `node --check`, ejecutados manualmente como tarea 4.1.
- **`/opsx:sync`** fusiona el delta a la spec principal *sin* archivar. Como `/opsx:archive` incluye ese paso implícitamente, no hizo falta llamarlo aquí.

**Lectura interesante:** `/opsx:onboard` es esencialmente `explore → new → continue×4 → apply → archive` con narración intercalada. Los 5 commits del ciclo se alinean con esa secuencia — uno por cada "salto" de comando, excepto las 4 iteraciones de `continue` que la sesión condensó en un único commit `557f2ac`.

Reordenados cronológicamente, cada commit corresponde a una fase concreta del flujo:

| Commit    | Fase                          | Qué contiene                                                  |
|-----------|-------------------------------|---------------------------------------------------------------|
| `93c0c64` | New change                    | Sólo `.openspec.yaml` (`schema: spec-driven`, `created: ...`) |
| `557f2ac` | Proposal + spec + design + tasks | Los cuatro artefactos en `openspec/changes/<name>/`        |
| `b61c13f` | Apply (código)                | `weather.mjs` + `server.mjs` con `fetchWithTimeout` y mapeo   |
| `97b8d1d` | Apply (checkboxes)            | `tasks.md` con todas las tareas marcadas `[x]`                |
| `96e371b` | Archive                       | Change movido a `archive/...`, spec principal actualizada     |

## Lecciones del onboarding

1. **El ciclo es lineal y enseñable**: explore → new → proposal → spec → design → tasks → apply → archive. La skill recorre cada paso de forma explícita, dando al usuario la oportunidad de ajustar antes de avanzar.
2. **Los artefactos son markdown plano**. No hay magia: `proposal.md`, `tasks.md`, etc. son ficheros que cualquiera puede leer y editar a mano. El CLI sólo valida estructura y fusiona el delta al archivar.
3. **El delta separa "qué quiero añadir" de "qué existe"**. En la fase de change vive sólo lo nuevo, bajo `## ADDED Requirements`. La spec principal se mantiene limpia hasta el archive.
4. **El requisito y los escenarios son testeables**. `SHALL`/`MUST` + `WHEN/THEN` se traduce directamente a casos de prueba — el spec es el contrato y la suite mental.
5. **Las decisiones del design pagan su precio en el `apply`**. La Decisión 4 ("el `if` de timeout va **antes** que el de `geocoding_failed`") parece trivial al escribirla, pero es exactamente lo que evita un bug sutil que ningún test unitario habría capturado sin documentar el orden.
6. **Pre-existencias afloran al archivar**. La falta de `## Purpose` en la spec base no la causó este change, pero bloqueó el archive y forzó arreglarla. Buen ejemplo de cómo un proceso espec-first revela deuda silenciosa.

---

*Este documento está construido con [showboat](https://github.com/anthropics/showboat). Para reproducirlo: `uvx showboat verify docs/walkthrough.md`.*

