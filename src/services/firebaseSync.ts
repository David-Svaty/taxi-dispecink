import type {
  DeviceSession,
  LatLngPoint,
  PasswordMap,
  PhotoMap,
  PlaceSuggestion,
  PresenceMap,
} from "../types/dispatch";
import {
  LOCAL_PLACES_CATALOG,
  createDefaultPasswordMap,
  estimateDurationFromKm,
  findLocalCatalogMatch,
  haversineKm,
  normalizeDiacritics,
} from "../utils/dispatchLogic";

export const FIREBASE_DB_BASE_URL =
  "https://taxi-dispecink-default-rtdb.europe-west1.firebasedatabase.app";

export const DEVICE_INSTANCE_ID =
  "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);

export const STORAGE_KEYS = {
  state: "taxi_dispatch_pro_v7_state",
  session: "taxi_dispatch_pro_v7_device_session",
  photos: "taxi_dispatch_pro_v7_photos",
  passwords: "taxi_dispatch_pro_v7_passwords",
  presence: "taxi_dispatch_pro_v7_presence",
};

export const BROADCAST_CHANNEL_NAME = "taxi_dispatch_pro_v7_sync";

export function loadDeviceSession(): DeviceSession {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.session);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeviceSession>;
      if (parsed && typeof parsed === "object") {
        return {
          loggedInIds: Array.isArray(parsed.loggedInIds)
            ? parsed.loggedInIds.map(String)
            : [],
          activeMemberId: parsed.activeMemberId ? String(parsed.activeMemberId) : null,
        };
      }
    }
  } catch {
    // Fallback
  }
  return { loggedInIds: [], activeMemberId: null };
}

export function saveDeviceSession(sessionObj: DeviceSession): void {
  try {
    sessionStorage.setItem(
      STORAGE_KEYS.session,
      JSON.stringify({
        loggedInIds: Array.isArray(sessionObj?.loggedInIds) ? sessionObj.loggedInIds : [],
        activeMemberId: sessionObj?.activeMemberId || null,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function fbGet<T = unknown>(path: string): Promise<T | null> {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  const url = `${FIREBASE_DB_BASE_URL}/${cleanPath}.json?t=${Date.now()}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T | null;
}

export async function fbPut<T = unknown>(path: string, data: T): Promise<T> {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  const url = `${FIREBASE_DB_BASE_URL}/${cleanPath}.json`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fbDelete(path: string): Promise<boolean> {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  const url = `${FIREBASE_DB_BASE_URL}/${cleanPath}.json`;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return true;
}

export function loadPasswordMapLocal(): PasswordMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.passwords);
    if (raw) {
      const parsed = JSON.parse(raw) as PasswordMap;
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  const def = createDefaultPasswordMap();
  savePasswordMapLocal(def);
  return def;
}

export function savePasswordMapLocal(map: PasswordMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.passwords, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function loadPhotoMapLocal(): PhotoMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.photos);
    if (raw) {
      const parsed = JSON.parse(raw) as PhotoMap;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Fallback
  }
  return {};
}

export function savePhotoMapLocal(map: PhotoMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.photos, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function loadPresenceMapLocal(): PresenceMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.presence);
    if (raw) {
      const parsed = JSON.parse(raw) as PresenceMap;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Fallback
  }
  return {};
}

export function savePresenceMapLocal(map: PresenceMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.presence, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

let audioCtxInstance: AudioContext | null = null;

export function playDoubleChime(enabled = true): void {
  if (!enabled) return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtxInstance) {
      audioCtxInstance = new AudioContextClass();
    }
    if (audioCtxInstance.state === "suspended") {
      audioCtxInstance.resume();
    }

    const now = audioCtxInstance.currentTime;
    const chimes = [
      { start: now, freq1: 1046.5, freq2: 1567.98, duration: 0.22 },
      { start: now + 0.2, freq1: 1174.66, freq2: 1760.0, duration: 0.34 },
    ];

    chimes.forEach((c) => {
      [c.freq1, c.freq2].forEach((freq, idx) => {
        if (!audioCtxInstance) return;
        const osc = audioCtxInstance.createOscillator();
        const gain = audioCtxInstance.createGain();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, c.start);

        gain.gain.setValueAtTime(0.0001, c.start);
        gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.16 : 0.07, c.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, c.start + c.duration);

        osc.connect(gain);
        gain.connect(audioCtxInstance.destination);

        osc.start(c.start);
        osc.stop(c.start + c.duration + 0.02);
      });
    });
  } catch {
    // Ignore browser autoplay restrictions before user interaction
  }
}


const CZECH_BIAS_LAT = 50.7376;
const CZECH_BIAS_LON = 15.3048;

function isInsideCzechia(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 48.5 &&
    lat <= 51.1 &&
    lon >= 12.0 &&
    lon <= 18.9
  );
}

async function queryPhotonCzech(cleanQuery: string, limit = 8): Promise<PlaceSuggestion[]> {
  const results: PlaceSuggestion[] = [];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    const url =
      `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}` +
      `&lat=${CZECH_BIAS_LAT}&lon=${CZECH_BIAS_LON}&limit=${limit}`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return results;

    const data = (await res.json()) as {
      features?: Array<{
        properties?: Record<string, string>;
        geometry?: { coordinates?: number[] };
      }>;
    };
    const features = Array.isArray(data?.features) ? data.features : [];
    features.forEach((f) => {
      const p = f.properties || {};
      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      const cc = String(p.countrycode || "").toUpperCase();
      if (cc && cc !== "CZ") return;
      if (!cc && !isInsideCzechia(lat, lon)) return;

      const namePart = p.name || "";
      const streetPart = p.street || "";
      const houseNum = p.housenumber ? ` ${p.housenumber}` : "";
      const cityPart = p.city || p.town || p.village || p.municipality || "";

      let mainTitle = "";
      if (streetPart) {
        mainTitle = `${streetPart}${houseNum}${cityPart ? `, ${cityPart}` : ""}`;
      } else if (namePart) {
        mainTitle = `${namePart}${houseNum}${
          cityPart && !normalizeDiacritics(namePart).includes(normalizeDiacritics(cityPart))
            ? `, ${cityPart}`
            : ""
        }`;
      } else if (cityPart) {
        mainTitle = `${cityPart}${houseNum}`;
      }

      if (!mainTitle) return;
      const subParts = [p.district, p.county, p.state, "Česká republika"].filter(Boolean);
      results.push({
        label: mainTitle.trim(),
        sub: subParts.join(" · "),
        lat,
        lon,
        source: "OSM",
      });
    });
  } catch {
    // Ignore abort/network errors
  }
  return results;
}

async function queryNominatimCzech(cleanQuery: string, limit = 6): Promise<PlaceSuggestion[]> {
  const results: PlaceSuggestion[] = [];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3800);
    const url =
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1` +
      `&countrycodes=cz&accept-language=cs&viewbox=14.8,50.9,15.8,50.45` +
      `&limit=${limit}&q=${encodeURIComponent(cleanQuery)}`;
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) return results;

    const list = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      address?: Record<string, string>;
    }>;
    if (!Array.isArray(list)) return results;

    list.forEach((item) => {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const addr = item.address || {};
      const road = addr.road || addr.pedestrian || addr.footway || "";
      const house = addr.house_number ? ` ${addr.house_number}` : "";
      const town = addr.city || addr.town || addr.village || addr.municipality || "";
      const label = road
        ? `${road}${house}${town ? `, ${town}` : ""}`
        : String(item.display_name || "")
            .split(",")
            .slice(0, 2)
            .join(",")
            .trim();
      if (!label) return;
      results.push({
        label,
        sub:
          String(item.display_name || "")
            .split(",")
            .slice(1, 4)
            .join(",")
            .trim() || "Česká republika",
        lat,
        lon,
        source: "OSM",
      });
    });
  } catch {
    // Safe fallback
  }
  return results;
}

export async function searchRemotePlaces(query: string): Promise<PlaceSuggestion[]> {
  const cleanQuery = String(query || "").trim();
  if (cleanQuery.length < 2) return [];

  const tokens = normalizeDiacritics(cleanQuery).split(/\s+/).filter(Boolean);
  const localMatches = LOCAL_PLACES_CATALOG.filter((item) => {
    const labelHay = normalizeDiacritics(item.label);
    return tokens.every((tok) => labelHay.includes(tok));
  });

  const photonResults = await queryPhotonCzech(cleanQuery, 8);
  const nominatimResults =
    photonResults.length < 3 ? await queryNominatimCzech(cleanQuery, 5) : [];

  const combined = [...localMatches, ...photonResults, ...nominatimResults];
  const seen = new Set<string>();
  return combined
    .filter((entry) => {
      const key = normalizeDiacritics(entry.label);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 7);
}

export async function resolveCzechAddressCoords(
  endpoint: string | LatLngPoint
): Promise<LatLngPoint | null> {
  if (typeof endpoint !== "string") {
    return Number.isFinite(endpoint?.lat) && Number.isFinite(endpoint?.lng) ? endpoint : null;
  }

  const clean = endpoint.trim();
  if (!clean) return null;

  const exactCatalog = findLocalCatalogMatch(clean);
  if (exactCatalog) {
    return { lat: exactCatalog.lat, lng: exactCatalog.lon };
  }

  const nominatim = await queryNominatimCzech(clean, 2);
  if (nominatim.length > 0) {
    return { lat: nominatim[0].lat, lng: nominatim[0].lon };
  }

  const photon = await queryPhotonCzech(clean, 3);
  if (photon.length > 0) {
    return { lat: photon[0].lat, lng: photon[0].lon };
  }

  return null;
}

export interface FreeRoadRouteResult {
  path: LatLngPoint[];
  distanceMeters: number;
  durationMillis: number;
  distanceKm: number;
  durationMin: number;
  isFallback: boolean;
}

export async function computeFreeRoadRoute(
  origin: LatLngPoint,
  destination: LatLngPoint
): Promise<FreeRoadRouteResult> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5500);
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
      `?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const primary = data?.routes?.[0];
      if (primary && Array.isArray(primary.geometry?.coordinates)) {
        const path: LatLngPoint[] = primary.geometry.coordinates
          .map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }))
          .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng));

        const distanceMeters = Math.max(100, Math.round(Number(primary.distance) || 0));
        const durationMillis = Math.max(60000, Math.round((Number(primary.duration) || 0) * 1000));
        return {
          path: path.length >= 2 ? path : [origin, destination],
          distanceMeters,
          durationMillis,
          distanceKm: Math.max(0.1, Math.round((distanceMeters / 1000) * 10) / 10),
          durationMin: Math.max(1, Math.round(durationMillis / 60000)),
          isFallback: false,
        };
      }
    }
  } catch {
    // Fallback below
  }

  const km = haversineKm(
    { lat: origin.lat, lon: origin.lng },
    { lat: destination.lat, lon: destination.lng }
  );
  const min = estimateDurationFromKm(km);
  return {
    path: [origin, destination],
    distanceMeters: Math.round(km * 1000),
    durationMillis: min * 60000,
    distanceKm: km,
    durationMin: min,
    isFallback: true,
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Nepodařilo se načíst obrázek."));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Neplatný formát obrázku."));
      img.onload = () => {
        const maxDim = 240;
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxDim) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else if (h >= w && h > maxDim) {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas není dostupný."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(ev.target?.result || "");
    };
    reader.readAsDataURL(file);
  });
}
