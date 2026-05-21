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

async function fetchForecast(latitude, longitude) {
  const res = await fetchWithTimeout(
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

  const name = geoJson?.city || geoJson?.locality || 'Ubicación desconocida';
  const country = geoJson?.countryName ?? '';

  const hourly = await fetchForecast(latitude, longitude);
  return {
    location: { name, country, latitude, longitude },
    hourly,
  };
}
