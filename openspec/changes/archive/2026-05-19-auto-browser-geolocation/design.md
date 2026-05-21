## Context

ReactMeteo es una SPA en React 19 + Vite con un backend Express que consume Open-Meteo. Hoy el único flujo de entrada al pronóstico es un input de texto con el nombre de la ciudad; el endpoint `/weather` sólo acepta `?city=`. La propuesta introduce geolocalización del navegador en el frontend y aceptación de coordenadas en el backend, manteniendo el flujo manual como fallback. El cambio toca dos servicios (frontend y backend) y añade una nueva petición a la API de geocoding inverso de Open-Meteo, lo que justifica un design.md aparte.

Stakeholders implícitos: usuarios que abren la app en móvil (caso principal de uso), usuarios en navegadores sin HTTPS o con permisos bloqueados (fallback), y el operador del backend (cuota gratuita de Open-Meteo).

## Goals / Non-Goals

**Goals:**
- Reducir a cero clics el flujo "ver tiempo en mi ubicación" cuando el navegador concede permiso.
- Mantener la búsqueda por ciudad como fallback de primera clase, sin regresiones visuales.
- Conservar el contrato actual de respuesta de `/weather` (`{ location, hourly }`) tanto si la entrada es ciudad como coordenadas.
- Centralizar la resolución de "coords → nombre" en el backend para que el frontend no conozca proveedores de geocoding.

**Non-Goals:**
- Persistir coordenadas, historial de ubicaciones o preferencias de geolocalización en servidor o cliente más allá de un flag de opt-out local.
- Tracking en tiempo real (`watchPosition`); una sola lectura puntual al cargar o al pulsar el botón es suficiente.
- Geolocalización por IP como segundo fallback (descartada por privacidad y por añadir una dependencia más; el input manual cubre el caso).
- Internacionalización del nombre de localidad — se usa el idioma por defecto que devuelva Open-Meteo geocoding.

## Decisions

### 1. Auto-prompt al montar + botón manual coexisten

Al montar `WeatherWidget` se invoca `navigator.geolocation.getCurrentPosition` una sola vez. El botón "Usar mi ubicación" permanece visible siempre y permite reintentar bajo demanda.

**Por qué:** el usuario pidió ambas opciones del menú ("1 si es viable, y 2"). El botón cubre los casos en que el auto-prompt no se dispara (denegación previa persistida por el navegador, navegación SPA sin recargar, cambio físico de ubicación).

**Alternativas consideradas:**
- Sólo auto-prompt: peor UX tras un "denegar" — el usuario queda atrapado en el flujo manual sin forma visible de pedirlo de nuevo.
- Sólo botón: añade un clic al caso feliz mayoritario.

### 2. Opt-out local con `localStorage`

Si el usuario rechaza explícitamente el permiso una vez, se persiste un flag `geo:auto-prompt-disabled=true` en `localStorage` y se suprime el auto-prompt en futuras visitas. El botón sigue funcionando.

**Por qué:** evita acoso al usuario que ya dijo "no", respetando una preferencia explícita. El navegador ya recuerda la decisión a nivel de permiso, pero al pulsar el botón sí debe poder pedirlo de nuevo — usamos el flag para distinguir auto vs manual.

**Alternativa:** confiar sólo en el estado de permiso del navegador (`navigator.permissions.query`). Más correcto en teoría, pero la API no está soportada uniformemente en Safari iOS para `geolocation`. El flag local es robusto y trivial.

### 3. Backend acepta `lat`+`lon` como par mutuamente excluyente con `city`

`GET /weather` admite **o** `?city=` **o** `?lat=&lon=`, nunca ambos. Si se reciben ambos o ninguno, devuelve `400`. Si llegan `lat`/`lon` válidos, el backend llama a un servicio de reverse-geocoding (BigDataCloud `api.bigdatacloud.net/data/reverse-geocode-client`, sin API key) para obtener nombre y país y reutiliza la misma llamada de pronóstico que el flujo por ciudad. **Nota**: durante la implementación se descubrió que Open-Meteo no expone endpoint de geocoding inverso (sólo forward via `/v1/search`), por lo que se introduce BigDataCloud como segundo proveedor. La superficie pública del endpoint no cambia.

**Por qué:** mantiene una única fuente de verdad sobre el formato de respuesta y deja al frontend ajeno al proveedor de geocoding. Un solo endpoint significa una sola superficie a versionar.

**Alternativas consideradas:**
- Endpoint separado `/weather/by-coords`: duplica plumbing por una variación pequeña.
- Reverse-geocoding en el frontend: filtra el proveedor al cliente y obliga a dos peticiones secuenciales desde el navegador (más latencia percibida en redes móviles).

### 4. Frontend distingue origen (`auto` / `manual` / `geo`) en el estado

Se añade un estado `source: 'idle' | 'auto-geo' | 'manual-geo' | 'city'` para que los mensajes de error y los spinners reflejen qué falló (geolocalización vs lookup de ciudad) sin acoplar lógica de presentación a `try/catch`.

**Por qué:** los modos de fallo son distintos ("no pudimos detectar tu ubicación" ≠ "ciudad no encontrada") y los componentes existentes ya tienen un solo `error: string | null`. Separar el origen evita banderas implícitas.

### 5. Opciones de `getCurrentPosition`: timeout 8s, `enableHighAccuracy: false`

Se llama con `{ timeout: 8000, maximumAge: 60000, enableHighAccuracy: false }`.

**Por qué:** para un pronóstico horario la precisión a kilómetros es suficiente, y `enableHighAccuracy: true` enciende GPS en móvil con coste de batería y latencia significativos. `maximumAge: 60000` permite reusar una lectura reciente. `timeout: 8000` evita esperas indefinidas que bloquean el "voy a teclear ya la ciudad".

### 6. Race condition: usuario teclea mientras espera la geo

Si el usuario escribe en el input o pulsa "Buscar" antes de que resuelva el auto-prompt, se cancela el resultado pendiente de geolocalización (un flag `geoRequestId` que se invalida al iniciar una búsqueda manual). El último intent del usuario gana.

**Por qué:** evita parpadeos donde el forecast manual aparece y luego es sobrescrito por el auto-geo que llegó tarde.

## Risks / Trade-offs

- [HTTPS requerido en producción para `navigator.geolocation`] → Documentar en README y verificar que el despliegue sirva por HTTPS. En `localhost` funciona sin TLS, por lo que dev no se ve afectado.
- [Open-Meteo reverse-geocoding puede no devolver nombre para coords en mar/zonas remotas] → El backend devuelve `location: { name: 'Tu ubicación', country: '' }` como placeholder y sigue devolviendo el pronóstico. No bloquea el caso de uso.
- [Auto-prompt al cargar puede sentirse invasivo en visitas casuales] → Mitigado por el opt-out persistido (Decisión 2). Tras una denegación no se vuelve a preguntar.
- [Dos proveedores externos en el flujo por coords (BigDataCloud reverse + Open-Meteo forecast)] → Aumenta la superficie de fallo. Mitigado: si BigDataCloud falla devolvemos 502 explícito; el flujo por ciudad no usa BigDataCloud, por lo que el modo principal sigue funcionando si el provider de reverse se cae.
- [Permisos bloqueados a nivel de SO/navegador no son distinguibles de "denied"] → Mostramos el mismo mensaje genérico ("No pudimos detectar tu ubicación") y dejamos el input manual visible. No vale la pena un mensaje específico que requiere `navigator.permissions` y aun así no cubre Safari iOS.
- [Backend stateful en pruebas: nuevo path con dependencia externa adicional] → Tests del endpoint mocean `fetch` para evitar llamadas reales a Open-Meteo, igual que el flujo por ciudad actual.

## Migration Plan

No hay datos a migrar ni cambios destructivos. El despliegue es:

1. Merge backend (`/weather` admite lat/lon). Es retro-compatible: peticiones `?city=` siguen funcionando.
2. Merge frontend (auto-prompt + botón). Si el backend aún no estuviese desplegado, las peticiones por coords darían 400 y el frontend caería al fallback informativo — degradación segura.

**Rollback:** revertir el commit del frontend deja al backend ofreciendo coords sin nadie que las consuma (inocuo). Revertir el backend con un frontend nuevo desplegado provoca que el botón "Usar mi ubicación" siempre muestre el aviso de error, pero el input manual sigue funcionando. En ambos casos la app sigue operativa.

## Open Questions

- ¿Queremos exponer también `?lat=&lon=` en una nueva versión del endpoint o aceptarlo en la misma ruta? → Decisión tomada: misma ruta (Decisión 3). Sin versionado por ahora.
- ¿Vale la pena un test E2E que simule denegación de permiso? → Pendiente de definir en `tasks.md` si el proyecto adopta Playwright; por ahora cubrir con pruebas unitarias del hook/handler.
