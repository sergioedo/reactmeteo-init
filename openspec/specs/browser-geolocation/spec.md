# Browser Geolocation

## Requirements

### Requirement: Auto-detect user location on first load

The WeatherWidget SHALL request the user's geolocation via `navigator.geolocation.getCurrentPosition` exactly once when the component mounts, unless a previous denial has been persisted locally. The request MUST use `{ timeout: 8000, maximumAge: 60000, enableHighAccuracy: false }`.

#### Scenario: Permission granted on first load

- **WHEN** the user opens the app for the first time and grants the browser permission prompt
- **THEN** the widget fetches the forecast for the resolved coordinates without any user interaction and displays the location name returned by the backend in the header

#### Scenario: Geolocation API not supported

- **WHEN** the user opens the app in a browser where `navigator.geolocation` is undefined
- **THEN** the widget does not throw, does not show an error, and renders the empty initial state with the manual city input ready for use

#### Scenario: Permission previously denied (persisted)

- **WHEN** the user opens the app and `localStorage` contains `geo:auto-prompt-disabled=true`
- **THEN** the widget does not invoke `getCurrentPosition` on mount and renders the empty initial state with the manual button still available

### Requirement: Manual "Usar mi ubicación" button

The widget SHALL display a button labelled "Usar mi ubicación" next to the city input that, when clicked, triggers `getCurrentPosition` regardless of the persisted opt-out flag. The button MUST remain enabled while no geolocation request is in flight.

#### Scenario: Manual trigger after previous denial

- **WHEN** the user previously denied permission and now clicks "Usar mi ubicación"
- **THEN** the browser shows the native permission prompt again (or returns the cached decision if the browser refuses to re-prompt), and on success the forecast loads from the resolved coordinates

#### Scenario: Button disabled during in-flight request

- **WHEN** a geolocation request is in progress (either auto or manual)
- **THEN** the button is visually disabled and a loading indicator is shown until the request resolves or times out

### Requirement: Graceful degradation on geolocation failure

When the geolocation request fails (permission denied, timeout, position unavailable, or unknown error), the widget SHALL display a non-blocking informative message and keep the manual city input fully functional.

#### Scenario: User denies the permission prompt

- **WHEN** the user clicks "Deny" in the browser permission prompt
- **THEN** the widget shows the message "No pudimos detectar tu ubicación. Búscala manualmente." and persists `geo:auto-prompt-disabled=true` in `localStorage`

#### Scenario: Geolocation times out

- **WHEN** the geolocation request does not resolve within 8 seconds
- **THEN** the widget shows the message "No pudimos detectar tu ubicación. Búscala manualmente.", does NOT persist the opt-out flag, and the manual input remains usable

#### Scenario: Position unavailable

- **WHEN** the browser returns `POSITION_UNAVAILABLE` (e.g., no GPS, no network signal)
- **THEN** the widget shows the same informative message and does NOT persist the opt-out flag

### Requirement: Manual search cancels pending auto-geo

If the user starts a manual search (types in the input and submits, or focuses the input and presses Enter) while a geolocation request is still pending, the widget SHALL discard the geolocation result when it arrives and honour the manual search instead.

#### Scenario: User types city while auto-geo is pending

- **WHEN** the auto-geo request is in flight and the user submits a manual city search
- **THEN** the manual search completes normally, the forecast shown matches the manual query, and the auto-geo result (if it later arrives) does NOT overwrite the displayed forecast

### Requirement: Origin tracking for error messages

The widget SHALL track the origin of the current request (`auto-geo`, `manual-geo`, `city`) so that error messages can distinguish geolocation failures from city-lookup failures.

#### Scenario: Distinct error for geolocation vs city not found

- **WHEN** geolocation fails THEN the error reads "No pudimos detectar tu ubicación. Búscala manualmente."
- **WHEN** a manual city search returns no match THEN the error reads the city-specific message returned by the backend (unchanged from existing behaviour)
