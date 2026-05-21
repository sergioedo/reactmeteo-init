import express from 'express';
import cors from 'cors';
import { getWeatherByCity, getWeatherByCoords } from './weather.mjs';
import { savePreference } from './storage.mjs';
import { sendPreferenceConfirmation } from './mailer.mjs';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

function hasValue(v) {
  return v !== undefined && String(v).trim().length > 0;
}

app.get('/weather', async (req, res) => {
  try {
    const { city, lat, lon } = req.query;
    const hasCity = hasValue(city);
    const hasLat = hasValue(lat);
    const hasLon = hasValue(lon);

    const isCityQuery = hasCity && !hasLat && !hasLon;
    const isCoordsQuery = !hasCity && hasLat && hasLon;
    if (!isCityQuery && !isCoordsQuery) {
      return res.status(400).json({ error: 'city_or_coords_required' });
    }

    if (isCityQuery) {
      const data = await getWeatherByCity(city);
      return res.json(data);
    }

    const latNum = Number(lat);
    const lonNum = Number(lon);
    const validRange =
      Number.isFinite(latNum) &&
      Number.isFinite(lonNum) &&
      latNum >= -90 &&
      latNum <= 90 &&
      lonNum >= -180 &&
      lonNum <= 180;
    if (!validRange) {
      return res.status(400).json({ error: 'invalid_coords' });
    }

    try {
      const data = await getWeatherByCoords(latNum, lonNum);
      return res.json(data);
    } catch (err) {
      if (err?.code === 'upstream_timeout') {
        return res.status(504).json({ error: 'upstream_timeout' });
      }
      if (err?.code === 'geocoding_failed') {
        return res.status(502).json({ error: 'geocoding_failed' });
      }
      throw err;
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  }
});

app.post('/preferences', async (req, res) => {
  try {
    const { email, city } = req.body;
    if (!email || !city) return res.status(400).json({ error: 'email_and_city_required' });
    await savePreference({ email, city });
    sendPreferenceConfirmation({ email, city }).catch((mailErr) =>
      console.error('[mailer] send failed:', mailErr)
    );
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
