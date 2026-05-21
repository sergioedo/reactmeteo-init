import { useCallback, useState } from "react";

export type GeolocationErrorKind =
  | "denied"
  | "unavailable"
  | "timeout"
  | "unsupported";

export class GeolocationError extends Error {
  kind: GeolocationErrorKind;
  constructor(kind: GeolocationErrorKind) {
    super(kind);
    this.name = "GeolocationError";
    this.kind = kind;
  }
}

export interface Coords {
  lat: number;
  lon: number;
}

const STORAGE_KEY = "geo:auto-prompt-disabled";

const POSITION_OPTIONS: PositionOptions = {
  timeout: 8000,
  maximumAge: 60000,
  enableHighAccuracy: false,
};

export function isAutoPromptDisabled(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function disableAutoPrompt(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, "true");
  } catch {
    /* ignore quota / disabled storage */
  }
}

export interface UseBrowserGeolocationResult {
  request: () => Promise<Coords>;
  supported: boolean;
  pending: boolean;
}

export function useBrowserGeolocation(): UseBrowserGeolocationResult {
  const supported =
    typeof navigator !== "undefined" && "geolocation" in navigator;
  const [pending, setPending] = useState(false);

  const request = useCallback((): Promise<Coords> => {
    if (!supported) {
      return Promise.reject(new GeolocationError("unsupported"));
    }
    setPending(true);
    return new Promise<Coords>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPending(false);
          resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        (err) => {
          setPending(false);
          const kind: GeolocationErrorKind =
            err.code === err.PERMISSION_DENIED
              ? "denied"
              : err.code === err.TIMEOUT
                ? "timeout"
                : "unavailable";
          reject(new GeolocationError(kind));
        },
        POSITION_OPTIONS,
      );
    });
  }, [supported]);

  return { request, supported, pending };
}
