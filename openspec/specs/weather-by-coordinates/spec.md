# Weather by Coordinates

## Purpose

Expose the existing `GET /weather` endpoint as a coordinates-aware lookup: clients can request a forecast by `lat`/`lon` in addition to the legacy `city` parameter. The backend reverse-geocodes the coordinates to a human-readable place name and returns the same response shape used for city queries.
## Requirements
### Requirement: GET /weather accepts latitude and longitude

The `GET /weather` endpoint SHALL accept `lat` and `lon` query parameters as an alternative to `city`. When both `lat` and `lon` are present and valid, the endpoint MUST return the forecast for those coordinates with the same response shape used for city-based lookups: `{ location: { name, country }, hourly: { time, temperature_2m, weathercode } }`.

#### Scenario: Valid coordinates return forecast

- **WHEN** the client sends `GET /weather?lat=40.4168&lon=-3.7038`
- **THEN** the server responds `200 OK` with `{ location: { name: "Madrid", country: "España" }, hourly: { ... } }`

#### Scenario: Backwards compatibility for city queries

- **WHEN** the client sends `GET /weather?city=Madrid` (the legacy contract)
- **THEN** the server continues to respond `200 OK` with the exact same response shape it returned before this change

### Requirement: Input validation — mutually exclusive parameters

The endpoint SHALL reject requests that contain both `city` and `lat`/`lon`, or neither, with HTTP `400` and a structured error body.

#### Scenario: Both city and coordinates provided

- **WHEN** the client sends `GET /weather?city=Madrid&lat=40&lon=-3`
- **THEN** the server responds `400 Bad Request` with `{ error: "city_or_coords_required" }` and does NOT call any external API

#### Scenario: Neither city nor coordinates provided

- **WHEN** the client sends `GET /weather` with no query parameters
- **THEN** the server responds `400 Bad Request` with `{ error: "city_or_coords_required" }`

#### Scenario: Partial coordinates (only lat or only lon)

- **WHEN** the client sends `GET /weather?lat=40.4168` without `lon`
- **THEN** the server responds `400 Bad Request` with `{ error: "city_or_coords_required" }`

### Requirement: Coordinate range validation

The endpoint SHALL validate that `lat` is in the range `[-90, 90]` and `lon` is in the range `[-180, 180]`. Out-of-range or non-numeric values MUST be rejected with HTTP `400` before any external call is made.

#### Scenario: Latitude out of range

- **WHEN** the client sends `GET /weather?lat=120&lon=0`
- **THEN** the server responds `400 Bad Request` with `{ error: "invalid_coords" }`

#### Scenario: Non-numeric coordinate

- **WHEN** the client sends `GET /weather?lat=foo&lon=-3`
- **THEN** the server responds `400 Bad Request` with `{ error: "invalid_coords" }`

### Requirement: Reverse-geocoding resolves location name

When the endpoint receives valid coordinates, the backend SHALL call a reverse-geocoding service to obtain a human-readable `name` and `country` for the response's `location` field, then call Open-Meteo's forecast endpoint to populate `hourly`. When the reverse-geocoding service returns no named place — that is, both `city` and `locality` are missing or empty strings — the backend MUST set `location.name` to the literal string `"Ubicación desconocida"` so the response always carries a readable label for the client. The choice of reverse-geocoding provider is an implementation detail; the response shape is the contract.

#### Scenario: Reverse-geocoding returns a match

- **WHEN** valid coordinates are provided and the reverse-geocoding service returns a named place
- **THEN** the response includes `location.name` and `location.country` from the geocoding result and the forecast for those coordinates

#### Scenario: Reverse-geocoding returns no city or locality (regression #333)

- **GIVEN** valid coordinates whose reverse-geocoding response carries neither `city` nor `locality` (for example a point over open sea, or an unnamed area where the provider returns empty strings)
- **WHEN** the client sends `GET /weather?lat=<lat>&lon=<lon>`
- **THEN** the server responds `200 OK` with `location.name` equal to `"Ubicación desconocida"`
- **AND** `location.country` reflects `countryName` from the provider when present, or `""` when also missing
- **AND** the forecast for those coordinates is included in `hourly`

#### Scenario: Reverse-geocoding service fails

- **WHEN** the reverse-geocoding call fails (network error, 5xx response)
- **THEN** the server responds `502 Bad Gateway` with `{ error: "geocoding_failed" }` and does NOT return a partial forecast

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

