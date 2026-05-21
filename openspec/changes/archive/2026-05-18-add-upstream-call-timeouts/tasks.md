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
