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
