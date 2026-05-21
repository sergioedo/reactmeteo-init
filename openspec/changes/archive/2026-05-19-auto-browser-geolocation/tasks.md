## 1. Backend — coordinates support

- [x] 1.1 Add input validation helper in `apps/backend/src/server.mjs` that enforces `city` XOR (`lat` AND `lon`); return `400 { error: "city_or_coords_required" }` otherwise
- [x] 1.2 Add coordinate range validation (`lat` ∈ [-90, 90], `lon` ∈ [-180, 180], numeric); return `400 { error: "invalid_coords" }` on failure
- [x] 1.3 Implement `getWeatherByCoords(lat, lon)` in `apps/backend/src/weather.mjs` that calls a reverse-geocoding service (BigDataCloud: `api.bigdatacloud.net/data/reverse-geocode-client`, Open-Meteo does not expose a reverse endpoint) and the forecast endpoint
- [x] 1.4 Handle empty reverse-geocoding result by returning `location: { name: "Tu ubicación", country: "" }` and the forecast
- [x] 1.5 Handle reverse-geocoding network/5xx errors by returning `502 { error: "geocoding_failed" }`
- [x] 1.6 Wire the new branch into the `/weather` handler so `?lat=&lon=` calls `getWeatherByCoords` and `?city=` keeps calling `getWeatherByCity`
- [x] 1.7 Verify backwards-compatibility: `GET /weather?city=Madrid` returns the same response shape as before

## 2. Frontend — geolocation hook

- [x] 2.1 Create `apps/frontend/src/hooks/useBrowserGeolocation.ts` exposing `{ request(): Promise<{lat, lon}>, supported: boolean, pending: boolean }` wrapping `navigator.geolocation.getCurrentPosition` with options `{ timeout: 8000, maximumAge: 60000, enableHighAccuracy: false }`
- [x] 2.2 Normalize errors into a tagged union: `'denied' | 'unavailable' | 'timeout' | 'unsupported'`
- [x] 2.3 Add `localStorage` helpers (`isAutoPromptDisabled()`, `disableAutoPrompt()`) that read/write the `geo:auto-prompt-disabled` flag — set only on explicit `denied`

## 3. Frontend — WeatherWidget integration

- [x] 3.1 Add `source: 'idle' | 'auto-geo' | 'manual-geo' | 'city'` state to `WeatherWidget.tsx`
- [x] 3.2 In a `useEffect` on mount, if `supported && !isAutoPromptDisabled()`, call `request()` and on success fire `getWeatherByCoords(lat, lon)`; ignore the response if `source` has since changed (cancellation)
- [x] 3.3 Add a `getWeatherByCoords(lat, lon)` function in the widget that hits `${API_BASE}/weather?lat=…&lon=…` and updates `currentLocation` + `forecast` exactly like `getWeather`
- [x] 3.4 Add a "Usar mi ubicación" button next to the search input that triggers `request()` with `source='manual-geo'` regardless of the opt-out flag
- [x] 3.5 Disable the button and show a loading indicator while `pending` is true
- [x] 3.6 Map geolocation errors to a single user-facing message ("No pudimos detectar tu ubicación. Búscala manualmente.") via a dedicated error slot, distinct from the existing `error` for city lookups
- [x] 3.7 On `denied` error, persist `disableAutoPrompt()`; on `unavailable`/`timeout`/`unsupported`, do NOT persist
- [x] 3.8 Cancel any pending auto-geo request when the user submits a manual city search (track via a request id / abort flag so a late-arriving auto-geo response does not overwrite manual results)

## 4. Manual verification

- [ ] 4.1 Run `npm run dev` in both `apps/backend` and `apps/frontend`; verify the auto-prompt fires on first load in Chrome with permission granted and the forecast appears without typing — **PENDING USER (browser-only)**
- [ ] 4.2 Deny the permission, reload, and verify the auto-prompt does NOT fire again; manual button still works and shows the informative message after re-denial — **PENDING USER (browser-only)**
- [ ] 4.3 In DevTools, override geolocation to "Location unavailable" and verify the timeout/unavailable path renders the informative message and keeps the manual input usable — **PENDING USER (browser-only)**
- [x] 4.4 Verify by curl that `GET /weather?lat=40.4168&lon=-3.7038` returns `200` with Madrid; `?city=Madrid` still works; `?city=Madrid&lat=40&lon=-3` returns `400 city_or_coords_required`; `?lat=120&lon=0` returns `400 invalid_coords`
- [x] 4.5 Run `npm run lint` and `npm run build` in `apps/frontend` to confirm no TypeScript or lint regressions
