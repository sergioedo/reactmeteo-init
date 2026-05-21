import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { getWeatherByCoords } from './weather.mjs';

const FORECAST_HOST = 'api.open-meteo.com';
const REVERSE_HOST = 'api.bigdatacloud.net';

const minimalHourly = {
  time: ['2026-01-01T00:00'],
  temperature_2m: [10],
  weathercode: [0],
};

let originalFetch;

function installFetch(handler) {
  originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => handler(String(url), options);
}

beforeEach(() => {
  originalFetch = undefined;
});

afterEach(() => {
  if (originalFetch !== undefined) {
    globalThis.fetch = originalFetch;
  }
});

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

test('Reverse-geocoding returns no city or locality (regression #333)', async () => {
  installFetch(async (url) => {
    if (url.includes(REVERSE_HOST)) {
      return jsonResponse({ city: '', locality: '', countryName: '' });
    }
    if (url.includes(FORECAST_HOST)) {
      return jsonResponse({ hourly: minimalHourly });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

  const result = await getWeatherByCoords(0, 0);

  assert.equal(result.location.name, 'Ubicación desconocida');
  assert.equal(result.location.country, '');
  assert.deepEqual(result.hourly, minimalHourly);
});

test('Reverse-geocoding returns a match', async () => {
  installFetch(async (url) => {
    if (url.includes(REVERSE_HOST)) {
      return jsonResponse({ city: 'Madrid', locality: 'Madrid', countryName: 'España' });
    }
    if (url.includes(FORECAST_HOST)) {
      return jsonResponse({ hourly: minimalHourly });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

  const result = await getWeatherByCoords(40.4168, -3.7038);

  assert.equal(result.location.name, 'Madrid');
  assert.equal(result.location.country, 'España');
});

test('Reverse-geocoding service fails', async () => {
  installFetch(async (url) => {
    if (url.includes(REVERSE_HOST)) {
      return jsonResponse({}, { ok: false, status: 500 });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

  await assert.rejects(
    () => getWeatherByCoords(40.4168, -3.7038),
    (err) => err.code === 'geocoding_failed',
  );
});
