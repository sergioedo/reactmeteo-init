import { useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  useBrowserGeolocation,
  GeolocationError,
  isAutoPromptDisabled,
  disableAutoPrompt,
} from "../hooks/useBrowserGeolocation";

type ForecastItem = {
  time: string;
  temperature: number;
  code: number;
};

type Source = "idle" | "auto-geo" | "manual-geo" | "city";

type WeatherResponse = {
  location: { name: string; country: string };
  hourly: {
    time: string[];
    temperature_2m: number[];
    weathercode: number[];
  };
};

const weatherCodeMap: Record<number, { icon: string; description: string }> = {
  0: { icon: "☀️", description: "Despejado" },
  1: { icon: "🌤️", description: "Mayormente despejado" },
  2: { icon: "⛅", description: "Parcialmente nublado" },
  3: { icon: "☁️", description: "Nublado" },
  45: { icon: "🌫️", description: "Niebla" },
  48: { icon: "🌫️", description: "Niebla escarcha" },
  51: { icon: "🌦️", description: "Llovizna ligera" },
  53: { icon: "🌦️", description: "Llovizna moderada" },
  55: { icon: "🌧️", description: "Llovizna intensa" },
  61: { icon: "🌧️", description: "Lluvia ligera" },
  63: { icon: "🌧️", description: "Lluvia moderada" },
  65: { icon: "🌧️", description: "Lluvia intensa" },
  71: { icon: "🌨️", description: "Nevada ligera" },
  73: { icon: "🌨️", description: "Nevada moderada" },
  75: { icon: "❄️", description: "Nevada intensa" },
  80: { icon: "🌦️", description: "Chubascos ligeros" },
  81: { icon: "🌦️", description: "Chubascos moderados" },
  82: { icon: "⛈️", description: "Chubascos violentos" },
  95: { icon: "⛈️", description: "Tormenta" },
};

const getWeatherInfo = (code: number) => {
  const roundedCode = Math.floor(code / 10) * 10;
  return (
    weatherCodeMap[code] ||
    weatherCodeMap[roundedCode] || { icon: "❓", description: "Desconocido" }
  );
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4000";
const GEO_ERROR_MSG =
  "No pudimos detectar tu ubicación. Búscala manualmente.";

export default function WeatherWidget() {
  const [city, setCity] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [emailSaved, setEmailSaved] = useState<boolean>(false);
  const [currentLocation, setCurrentLocation] = useState<string>("");
  const [forecast, setForecast] = useState<ForecastItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [searched, setSearched] = useState<boolean>(false);
  const [, setSource] = useState<Source>("idle");
  const requestIdRef = useRef(0);

  const geo = useBrowserGeolocation();

  const applyForecast = (data: WeatherResponse) => {
    const { location, hourly } = data;
    setCurrentLocation(
      location.country
        ? `${location.name}, ${location.country}`
        : location.name,
    );
    const now = new Date();
    const upcoming: ForecastItem[] = hourly.time
      .map((time, i) => ({
        time,
        temperature: hourly.temperature_2m[i],
        code: hourly.weathercode[i],
      }))
      .filter((item) => new Date(item.time) > now)
      .slice(0, 6);
    setForecast(upcoming);
  };

  const getWeatherByCoords = async (
    lat: number,
    lon: number,
    src: "auto-geo" | "manual-geo",
    requestId: number,
  ) => {
    setLoading(true);
    setForecast(null);
    setEmailSaved(false);
    setSearched(true);
    setSource(src);
    try {
      const res = await axios.get<WeatherResponse>(`${API_BASE}/weather`, {
        params: { lat, lon },
      });
      if (requestId !== requestIdRef.current) return;
      applyForecast(res.data);
    } catch {
      if (requestId !== requestIdRef.current) return;
      setGeoError(GEO_ERROR_MSG);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  const requestGeolocation = async (src: "auto-geo" | "manual-geo") => {
    const myId = ++requestIdRef.current;
    setSource(src);
    setError(null);
    setGeoError(null);
    let coords;
    try {
      coords = await geo.request();
    } catch (err) {
      if (myId !== requestIdRef.current) return;
      if (err instanceof GeolocationError && err.kind === "denied") {
        disableAutoPrompt();
      }
      setGeoError(GEO_ERROR_MSG);
      return;
    }
    if (myId !== requestIdRef.current) return;
    await getWeatherByCoords(coords.lat, coords.lon, src, myId);
  };

  useEffect(() => {
    if (!geo.supported) return;
    if (isAutoPromptDisabled()) return;
    void requestGeolocation("auto-geo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getWeather = async () => {
    if (!city.trim()) {
      setError("Por favor, introduce una ciudad");
      return;
    }
    const myId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setGeoError(null);
    setForecast(null);
    setEmailSaved(false);
    setSearched(true);
    setSource("city");
    try {
      const res = await axios.get<WeatherResponse>(`${API_BASE}/weather`, {
        params: { city },
      });
      if (myId !== requestIdRef.current) return;
      applyForecast(res.data);
    } catch (err: unknown) {
      if (myId !== requestIdRef.current) return;
      if (err instanceof Error) setError(err.message);
      else setError("Ha ocurrido un error desconocido");
    } finally {
      if (myId === requestIdRef.current) setLoading(false);
    }
  };

  const saveEmail = async () => {
    const cityToSave = city.trim() || currentLocation;
    if (!email || !cityToSave) return;
    try {
      await axios.post(`${API_BASE}/preferences`, {
        email,
        city: cityToSave,
      });
      setEmailSaved(true);
    } catch {
      // silencioso
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      getWeather();
    }
  };

  const geoButtonDisabled = geo.pending || loading;

  return (
    <div className="bg-white rounded-3xl shadow-lg overflow-hidden transition-all duration-300 w-full transform hover:shadow-xl">
      <div className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white p-4">
        <h2 className="text-xl font-bold flex items-center justify-center">
          <span className="mr-2">☀️</span>
          ReactMeteo
        </h2>
        {currentLocation && (
          <p className="text-center text-sm mt-1 opacity-90">
            {currentLocation}
          </p>
        )}
      </div>

      <div className="p-4">
        <div className="relative">
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Introduce tu ciudad..."
            className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 pl-10"
          />
          <span className="absolute left-3 top-3 text-gray-400">🔍</span>
          <button
            onClick={getWeather}
            disabled={loading}
            className={`absolute right-2 top-2 p-1.5 bg-blue-500 text-white rounded-lg transition-all duration-200 ${
              loading ? "opacity-70" : "hover:bg-blue-600"
            }`}
          >
            Buscar
          </button>
        </div>

        {geo.supported && (
          <button
            onClick={() => void requestGeolocation("manual-geo")}
            disabled={geoButtonDisabled}
            className={`mt-3 w-full flex items-center justify-center gap-2 text-sm py-2 px-3 rounded-xl border border-blue-200 text-blue-700 bg-blue-50 transition-all duration-200 ${
              geoButtonDisabled
                ? "opacity-60 cursor-not-allowed"
                : "hover:bg-blue-100"
            }`}
          >
            <span>📍</span>
            <span>
              {geo.pending ? "Detectando..." : "Usar mi ubicación"}
            </span>
          </button>
        )}

        {loading && (
          <div className="flex justify-center items-center mt-4">
            <div className="animate-spin h-6 w-6 border-4 border-blue-500 rounded-full border-t-transparent"></div>
            <span className="ml-2 text-gray-600">Cargando...</span>
          </div>
        )}

        {geoError && (
          <div className="bg-amber-50 text-amber-800 border border-amber-200 p-3 rounded-lg mt-4">
            <p className="text-center text-sm">{geoError}</p>
          </div>
        )}

        {error && (
          <div className="bg-red-100 text-red-700 p-3 rounded-lg mt-4 animate-pulse">
            <p className="text-center">{error}</p>
          </div>
        )}
      </div>

      {forecast && (
        <>
          <div className="bg-gradient-to-b from-blue-50 to-white p-4">
            <h3 className="text-gray-700 font-semibold mb-3">
              Pronóstico para las próximas horas:
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {forecast.map((item, i) => {
                const weatherInfo = getWeatherInfo(item.code);
                return (
                  <div
                    key={i}
                    className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 transform transition-all duration-300 hover:scale-105 animate-fadeIn"
                    style={{ animationDelay: `${i * 100}ms` }}
                  >
                    <div className="text-center">
                      <p className="text-gray-500 text-sm">
                        {new Date(item.time).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                      <div className="text-4xl my-2 animate-pulse">
                        {weatherInfo.icon}
                      </div>
                      <p className="font-bold text-gray-800">
                        {Math.round(item.temperature)}°C
                      </p>
                      <p className="text-xs text-gray-600 mt-1">
                        {weatherInfo.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Email field */}
          <div className="p-4 border-t border-gray-100">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              ¿Quieres recibir actualizaciones por correo?
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="flex-1 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              />
              <button
                onClick={saveEmail}
                disabled={!email || emailSaved}
                className={`px-4 py-2 rounded-xl text-white transition-all duration-200 ${
                  emailSaved
                    ? "bg-green-500 cursor-default"
                    : "bg-blue-500 hover:bg-blue-600"
                }`}
              >
                {emailSaved ? "Guardado" : "Guardar"}
              </button>
            </div>
            {emailSaved && (
              <p className="text-xs text-green-600 mt-2">
                Preferencia guardada correctamente.
              </p>
            )}
          </div>
        </>
      )}

      {!loading && !error && !geoError && !forecast && !searched && (
        <div className="p-8 text-center text-gray-500">
          <div className="text-5xl mb-4 animate-bounce">🌤️</div>
          <p>¡Introduce tu ciudad para ver el pronóstico del tiempo!</p>
        </div>
      )}

      <div className="bg-gray-50 p-3 text-center text-xs text-gray-500">
        Datos proporcionados por Open-Meteo API
      </div>
    </div>
  );
}
