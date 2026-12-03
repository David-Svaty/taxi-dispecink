import type {
  DeviceSession,
  PasswordMap,
  PhotoMap,
  PlaceSuggestion,
  PresenceMap,
} from "../types/dispatch";
import {
  LOCAL_PLACES_CATALOG,
  createDefaultPasswordMap,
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

export async function searchRemotePlaces(query: string): Promise<PlaceSuggestion[]> {
  const cleanQuery = String(query || "").trim();
  if (cleanQuery.length < 2) return [];

  const localMatches = LOCAL_PLACES_CATALOG.filter((item) => {
    const hay = normalizeDiacritics(`${item.label} ${item.sub}`);
    const tokens = normalizeDiacritics(cleanQuery).split(/\s+/).filter(Boolean);
    return tokens.every((tok) => hay.includes(tok));
  });

  const remoteResults: PlaceSuggestion[] = [];

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1600);
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}&limit=6`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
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
        const subParts = [p.district, p.county, p.state, p.country].filter(Boolean);
        remoteResults.push({
          label: mainTitle.trim(),
          sub: subParts.join(" · ") || "Adresa / lokalita",
          lat,
          lon,
          source: "Photon",
        });
      });
    }
  } catch {
    // Fallback to next source
  }

  if (remoteResults.length < 2) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1800);
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(cleanQuery)}`;
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
      clearTimeout(timer);
      if (res.ok) {
        const list = (await res.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
          address?: Record<string, string>;
        }>;
        if (Array.isArray(list)) {
          list.forEach((item) => {
            const lat = Number(item.lat);
            const lon = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            const addr = item.address || {};
            const road = addr.road || addr.pedestrian || "";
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
            remoteResults.push({
              label,
              sub:
                String(item.display_name || "")
                  .split(",")
                  .slice(1, 4)
                  .join(",")
                  .trim() || "OpenStreetMap",
              lat,
              lon,
              source: "OSM",
            });
          });
        }
      }
    } catch {
      // Safe fallback
    }
  }

  const combined = [...localMatches, ...remoteResults];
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
