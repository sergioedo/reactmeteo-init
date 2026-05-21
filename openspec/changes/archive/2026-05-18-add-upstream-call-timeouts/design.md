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
