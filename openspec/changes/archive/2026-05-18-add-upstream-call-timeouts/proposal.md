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
