## Why

Hoy el usuario debe teclear su ciudad cada vez que abre la app para ver el pronóstico, lo que añade fricción innecesaria en un caso de uso ("¿qué tiempo hace donde estoy?") que el navegador ya puede resolver de forma nativa. Activar la geolocalización del navegador reduce el flujo a cero clics cuando el usuario concede permiso y conserva la búsqueda manual como fallback.

## What Changes

- Al cargar el widget se solicita una vez la geolocalización del navegador (`navigator.geolocation`). Si el usuario concede el permiso, se obtiene el pronóstico de su ubicación sin interacción.
- Se añade un botón "Usar mi ubicación" junto al input de ciudad para permitir reintentar la detección de forma manual (útil tras un rechazo, cambio de ubicación o sin auto-prompt).
- El endpoint `/weather` del backend acepta `?lat=&lon=` además de `?city=` y resuelve el nombre de la localidad internamente para mantener una única fuente de verdad sobre el pronóstico.
- Si el navegador no soporta geolocalización, el usuario rechaza el permiso o la petición falla, se muestra un aviso informativo no intrusivo y el input manual queda disponible como fallback.
- El estado `currentLocation` del widget se alimenta indistintamente de la búsqueda manual o de la detección automática; el resto del flujo (forecast, guardar email) no cambia.

## Capabilities

### New Capabilities

- `browser-geolocation`: detección automática de la ubicación del usuario en el frontend usando `navigator.geolocation`, con botón manual de reintento y degradación elegante cuando el permiso es denegado, no está disponible o falla.
- `weather-by-coordinates`: extensión del endpoint `/weather` para aceptar latitud y longitud como entrada alternativa a la ciudad, devolviendo la misma estructura de respuesta (location + hourly).

### Modified Capabilities

_Sin specs previas que modificar — el proyecto aún no tiene capabilities documentadas en `openspec/specs/`._

## Impact

- **Frontend** (`apps/frontend/src/components/WeatherWidget.tsx`): nuevo efecto al montar para solicitar geolocalización, nuevo botón "Usar mi ubicación", nuevo estado para distinguir origen (auto/manual) y errores específicos de geolocalización. Llamada HTTP cambia entre `?city=` y `?lat=&lon=` según el origen.
- **Backend** (`apps/backend/src/server.mjs`, `apps/backend/src/weather.mjs`): el handler `/weather` admite `lat`+`lon` además de `city` con validación mutuamente excluyente; nueva función `getWeatherByCoords(lat, lon)` que resuelve nombre de ciudad vía reverse-geocoding de Open-Meteo y reutiliza la consulta de pronóstico.
- **API externa**: una petición adicional al endpoint de geocoding inverso de Open-Meteo cuando se entra por coordenadas (sin coste, mismo proveedor).
- **Privacidad**: la app solicita un permiso del navegador que antes no pedía. No se persisten coordenadas en servidor; sólo se usan en la petición síncrona al pronóstico.
- **Sin cambios** en el endpoint `/preferences` ni en la persistencia de email/ciudad.
