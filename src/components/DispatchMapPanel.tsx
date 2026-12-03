import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Crosshair,
  Layers,
  LocateFixed,
  LocateOff,
  Route,
  X,
} from "lucide-react";
import type {
  ComputedRouteSummary,
  DriverStatus,
  GpsTrackingStatus,
  LatLngPoint,
  Member,
  OnlineMember,
  PhotoMap,
  RoutePreviewTarget,
} from "../types/dispatch";
import {
  DEFAULT_ROOM_NAME,
  formatLocationAgeLabel,
  getInitials,
  hasValidDriverLocation,
} from "../utils/dispatchLogic";
import {
  computeFreeRoadRoute,
  resolveCzechAddressCoords,
} from "../services/firebaseSync";

interface DispatchMapPanelProps {
  onlineMembers: OnlineMember[];
  activeMember: Member | null;
  photoMap: PhotoMap;
  routePreview: RoutePreviewTarget | null;
  focusedDriverId: string | null;
  gpsStatus: GpsTrackingStatus;
  gpsEnabled: boolean;
  onToggleGps: () => void;
  onFocusDriver: (memberId: string | null) => void;
  onClearRoutePreview: () => void;
  onRouteComputed?: (target: RoutePreviewTarget, summary: ComputedRouteSummary) => void;
}

type FreeMapStyle = "hybrid" | "roadmap";

const DEFAULT_CENTER: [number, number] = [50.7376, 15.3048]; // Tanvald

const STATUS_STYLE: Record<
  DriverStatus,
  { label: string; ring: string; dotClass: string; hex: string }
> = {
  free: {
    label: "Volný",
    ring: "#34D399",
    dotClass: "bg-emerald-400",
    hex: "#047857",
  },
  busy: {
    label: "Na cestě",
    ring: "#FBBF24",
    dotClass: "bg-amber-400",
    hex: "#B45309",
  },
  break: {
    label: "Pauza",
    ring: "#F43F5E",
    dotClass: "bg-rose-500",
    hex: "#BE123C",
  },
};

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializeRouteEndpoint(value: string | LatLngPoint): string {
  if (typeof value === "string") return value.trim();
  if (Number.isFinite(value?.lat) && Number.isFinite(value?.lng)) {
    return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
  }
  return "";
}

function buildDriverMarkerIcon(
  driver: OnlineMember,
  photoUrl: string | undefined,
  isFocused: boolean
): L.DivIcon {
  const st = STATUS_STYLE[driver.status] || STATUS_STYLE.free;
  const initials = escapeHtml(getInitials(driver.name));
  const safeName = escapeHtml(driver.name);
  const safePhoto = photoUrl && photoUrl.startsWith("data:image/") ? photoUrl : "";
  const headingDeg =
    driver.location?.heading !== null &&
    driver.location?.heading !== undefined &&
    Number.isFinite(driver.location.heading)
      ? Math.round(driver.location.heading)
      : null;

  const avatarHtml = safePhoto
    ? `<img src="${escapeHtml(safePhoto)}" alt="${safeName}" style="width:100%;height:100%;border-radius:9999px;object-fit:cover;display:block;" />`
    : `<span style="font-size:12px;font-weight:800;color:#F8FAFC;line-height:1;">${initials}</span>`;

  const arrowHtml =
    headingDeg !== null
      ? `<span style="display:inline-block;margin-left:4px;color:#FBBF24;font-size:10px;transform:rotate(${headingDeg}deg);">▲</span>`
      : "";

  const shadow = isFocused
    ? "0 0 0 4px rgba(56,189,248,0.45), 0 8px 20px rgba(0,0,0,0.55)"
    : "0 6px 16px rgba(0,0,0,0.5)";

  return L.divIcon({
    className: "",
    iconSize: [96, 62],
    iconAnchor: [48, 26],
    popupAnchor: [0, -24],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="position:relative;width:40px;height:40px;border-radius:9999px;background:#11141A;border:3px solid ${st.ring};box-shadow:${shadow};display:flex;align-items:center;justify-content:center;">
          ${avatarHtml}
          <span style="position:absolute;bottom:-2px;right:-2px;width:12px;height:12px;border-radius:9999px;background:${st.ring};border:2px solid #11141A;"></span>
        </div>
        <div style="margin-top:4px;padding:2px 7px;border-radius:6px;background:rgba(9,11,14,0.92);border:1px solid rgba(255,255,255,0.18);color:#F8FAFC;font-size:11px;font-weight:700;line-height:1.2;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,0.45);">
          ${safeName}${arrowHtml}
        </div>
      </div>
    `,
  });
}

function buildRoutePinIcon(letter: "A" | "B", bg: string, border: string): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [30, 38],
    iconAnchor: [15, 36],
    popupAnchor: [0, -32],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:${bg};border:2px solid ${border};box-shadow:0 4px 12px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(45deg);font-size:12px;font-weight:800;color:#FFFFFF;font-family:sans-serif;">${letter}</span>
        </div>
      </div>
    `,
  });
}

export const DispatchMapPanel: React.FC<DispatchMapPanelProps> = ({
  onlineMembers,
  activeMember,
  photoMap,
  routePreview,
  focusedDriverId,
  gpsStatus,
  gpsEnabled,
  onToggleGps,
  onFocusDriver,
  onClearRoutePreview,
  onRouteComputed,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const driverLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const driverMarkersRef = useRef<Record<string, L.Marker>>({});
  const hasAutoFittedRef = useRef(false);

  const onFocusDriverRef = useRef(onFocusDriver);
  onFocusDriverRef.current = onFocusDriver;
  const onRouteComputedRef = useRef(onRouteComputed);
  onRouteComputedRef.current = onRouteComputed;
  const routePreviewRef = useRef(routePreview);
  routePreviewRef.current = routePreview;

  const [mapStyle, setMapStyle] = useState<FreeMapStyle>("hybrid");
  const [fitAllNonce, setFitAllNonce] = useState(0);
  const [routeUiState, setRouteUiState] = useState<{
    loading: boolean;
    error: string | null;
    summary: ComputedRouteSummary | null;
  }>({
    loading: false,
    error: null,
    summary: null,
  });

  const driversWithGps = useMemo(
    () => onlineMembers.filter((m) => hasValidDriverLocation(m.location)),
    [onlineMembers]
  );

  const gpsStatusLabel = useMemo(() => {
    if (!gpsEnabled || gpsStatus === "paused") return "Sdílení GPS pozastaveno";
    if (gpsStatus === "requesting") return "Zjišťuji GPS polohu…";
    if (gpsStatus === "denied") return "GPS zablokováno v prohlížeči";
    if (gpsStatus === "unavailable") return "GPS nedostupné";
    return "Moje GPS živě";
  }, [gpsEnabled, gpsStatus]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    });

    const baseGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const driverGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    baseLayerGroupRef.current = baseGroup;
    routeLayerGroupRef.current = routeGroup;
    driverLayerGroupRef.current = driverGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      baseLayerGroupRef.current = null;
      routeLayerGroupRef.current = null;
      driverLayerGroupRef.current = null;
      driverMarkersRef.current = {};
    };
  }, []);

  // Switch between default Satellite (with labels) and Classic OSM map
  useEffect(() => {
    const group = baseLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (mapStyle === "hybrid") {
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "Esri, Maxar",
        }
      ).addTo(group);

      L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          opacity: 0.72,
        }
      ).addTo(group);

      L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "Esri",
        }
      ).addTo(group);
    } else {
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      }).addTo(group);
    }
  }, [mapStyle]);

  // Render & update driver GPS markers
  useEffect(() => {
    const map = mapRef.current;
    const driverGroup = driverLayerGroupRef.current;
    if (!map || !driverGroup) return;

    driverGroup.clearLayers();
    driverMarkersRef.current = {};

    driversWithGps.forEach((driver) => {
      const loc = driver.location;
      if (!hasValidDriverLocation(loc)) return;

      const st = STATUS_STYLE[driver.status] || STATUS_STYLE.free;
      const marker = L.marker([loc.lat, loc.lng], {
        icon: buildDriverMarkerIcon(driver, photoMap[driver.id], focusedDriverId === driver.id),
        zIndexOffset: focusedDriverId === driver.id ? 600 : 250,
      });

      const popupHtml = `
        <div style="font-family:sans-serif;min-width:170px;color:#0F172A;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <strong style="font-size:13px;">${escapeHtml(driver.name)}</strong>
            <span style="font-size:11px;font-weight:700;color:${st.hex};">${escapeHtml(st.label)}</span>
          </div>
          <div style="font-size:11px;color:#475569;margin-bottom:4px;">
            ${driver.isLocal ? "Toto zařízení" : "Vzdálené zařízení"} · ${escapeHtml(
              driver.roomName || DEFAULT_ROOM_NAME
            )}
          </div>
          <div style="font-size:11px;font-family:monospace;color:#334155;">
            ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}${
              loc.accuracy !== undefined ? ` (±${loc.accuracy} m)` : ""
            }
          </div>
          <div style="font-size:11px;color:#64748B;margin-top:3px;">
            Aktualizováno: ${escapeHtml(formatLocationAgeLabel(loc.updatedAt))}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        onFocusDriverRef.current(driver.id);
      });
      marker.addTo(driverGroup);
      driverMarkersRef.current[driver.id] = marker;
    });
  }, [driversWithGps, photoMap, focusedDriverId]);

  // Pan to focused driver
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedDriverId) return;
    const target = driversWithGps.find((d) => d.id === focusedDriverId);
    if (target && hasValidDriverLocation(target.location)) {
      map.setView([target.location.lat, target.location.lng], Math.max(map.getZoom(), 14), {
        animate: true,
      });
      driverMarkersRef.current[focusedDriverId]?.openPopup();
    }
  }, [focusedDriverId, driversWithGps]);

  // Fit all online drivers initially or when user clicks "Celá flotila"
  useEffect(() => {
    const map = mapRef.current;
    if (!map || driversWithGps.length === 0) return;
    if (fitAllNonce === 0 && (hasAutoFittedRef.current || routePreview)) return;

    if (driversWithGps.length === 1 && hasValidDriverLocation(driversWithGps[0].location)) {
      map.setView([driversWithGps[0].location.lat, driversWithGps[0].location.lng], 13, {
        animate: true,
      });
      hasAutoFittedRef.current = true;
      return;
    }

    const bounds = L.latLngBounds(
      driversWithGps
        .filter((d) => hasValidDriverLocation(d.location))
        .map((d) => [d.location!.lat, d.location!.lng] as [number, number])
    );
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [52, 52], maxZoom: 15 });
      hasAutoFittedRef.current = true;
    }
  }, [driversWithGps, fitAllNonce, routePreview]);

  // Compute and draw live route preview (Odkud -> Kam) via free geocoder + OSRM
  const originKey = routePreview ? serializeRouteEndpoint(routePreview.origin) : "";
  const destinationKey = routePreview ? serializeRouteEndpoint(routePreview.destination) : "";

  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeLayerGroupRef.current;
    const currentPreview = routePreviewRef.current;

    if (!currentPreview || !originKey || !destinationKey) {
      routeGroup?.clearLayers();
      setRouteUiState({ loading: false, error: null, summary: null });
      return;
    }

    let cancelled = false;
    setRouteUiState({ loading: true, error: null, summary: null });

    (async () => {
      try {
        const [startPt, endPt] = await Promise.all([
          resolveCzechAddressCoords(currentPreview.origin),
          resolveCzechAddressCoords(currentPreview.destination),
        ]);

        if (cancelled) return;
        if (!startPt || !endPt) {
          routeGroup?.clearLayers();
          setRouteUiState({
            loading: false,
            error: "Zadanou adresu se v ČR nepodařilo najít. Zkuste doplnit město.",
            summary: null,
          });
          return;
        }

        const routeResult = await computeFreeRoadRoute(startPt, endPt);
        if (cancelled) return;

        if (routeGroup && map) {
          routeGroup.clearLayers();
          const latLngs = routeResult.path.map((p) => [p.lat, p.lng] as [number, number]);

          // Dark contrast halo beneath amber route line for crisp visibility on satellite imagery
          L.polyline(latLngs, {
            color: "#090B0E",
            weight: 8,
            opacity: 0.72,
          }).addTo(routeGroup);

          const routeLine = L.polyline(latLngs, {
            color: "#FBBF24",
            weight: 5,
            opacity: 0.98,
          }).addTo(routeGroup);

          const markerA = L.marker([startPt.lat, startPt.lng], {
            icon: buildRoutePinIcon("A", "#10B981", "#047857"),
            zIndexOffset: 450,
          }).bindPopup(
            `<div style="font-family:sans-serif;color:#0F172A;"><strong style="color:#047857;font-size:11px;">ODKUD (A)</strong><div style="font-size:12px;font-weight:600;margin-top:2px;">${escapeHtml(
              currentPreview.originLabel
            )}</div></div>`
          );

          const markerB = L.marker([endPt.lat, endPt.lng], {
            icon: buildRoutePinIcon("B", "#0EA5E9", "#0369A1"),
            zIndexOffset: 450,
          }).bindPopup(
            `<div style="font-family:sans-serif;color:#0F172A;"><strong style="color:#0369A1;font-size:11px;">KAM (B)</strong><div style="font-size:12px;font-weight:600;margin-top:2px;">${escapeHtml(
              currentPreview.destinationLabel
            )}</div></div>`
          );

          markerA.addTo(routeGroup);
          markerB.addTo(routeGroup);

          const bounds = routeLine.getBounds().extend([startPt.lat, startPt.lng]).extend([
            endPt.lat,
            endPt.lng,
          ]);
          if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15 });
          }
        }

        const summary: ComputedRouteSummary = {
          distanceMeters: routeResult.distanceMeters,
          durationMillis: routeResult.durationMillis,
          distanceKm: routeResult.distanceKm,
          durationMin: routeResult.durationMin,
          originCoords: startPt,
          destinationCoords: endPt,
        };

        setRouteUiState({
          loading: false,
          error: null,
          summary,
        });
        onRouteComputedRef.current?.(currentPreview, summary);
      } catch {
        if (cancelled) return;
        routeGroup?.clearLayers();
        setRouteUiState({
          loading: false,
          error: "Nepodařilo se načíst trasu. Zkontrolujte zadanou adresu.",
          summary: null,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [originKey, destinationKey]);

  return (
    <section
      aria-label="Živá mapa flotily a náhled jízdy"
      data-testid="dispatch-map-panel"
      className="rounded-2xl border border-white/[0.08] bg-[#11141A] p-4 sm:p-5 space-y-3.5"
    >
      {/* Header toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-100 tracking-tight">
              Živá mapa flotily a náhled trasy
            </h2>
            <span className="font-mono tabular-nums text-xs font-semibold text-sky-400">
              {driversWithGps.length}/{onlineMembers.length} GPS
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Reálná poloha přihlášených řidičů ({activeMember?.name || "zařízení"}) a náhled trasy Odkud → Kam
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-testid="gps-toggle-button"
            onClick={onToggleGps}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              gpsEnabled && gpsStatus === "active"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20"
                : gpsStatus === "denied"
                ? "border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                : "border-white/10 bg-[#0D1015] text-slate-300 hover:bg-[#171B23]"
            }`}
          >
            {gpsEnabled && gpsStatus !== "paused" ? (
              <LocateFixed className="w-3.5 h-3.5" />
            ) : (
              <LocateOff className="w-3.5 h-3.5" />
            )}
            <span>{gpsStatusLabel}</span>
          </button>

          {driversWithGps.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onFocusDriver(null);
                setFitAllNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1015] hover:bg-[#171B23] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-400" />
              <span>Celá flotila</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick driver focus strip */}
      {onlineMembers.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {onlineMembers.map((driver) => {
            const hasLoc = hasValidDriverLocation(driver.location);
            const focused = focusedDriverId === driver.id;
            const st = STATUS_STYLE[driver.status] || STATUS_STYLE.free;
            return (
              <button
                key={driver.id}
                type="button"
                disabled={!hasLoc}
                onClick={() => {
                  if (!hasLoc) return;
                  onFocusDriver(driver.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasLoc
                    ? focused
                      ? "border-sky-400/60 bg-sky-400/15 text-sky-200 cursor-pointer"
                      : "border-white/10 bg-[#0D1015] text-slate-200 hover:bg-[#171B23] cursor-pointer"
                    : "border-white/[0.05] bg-[#0D1015]/60 text-slate-500 cursor-not-allowed"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${hasLoc ? st.dotClass : "bg-slate-600"}`}
                />
                <span>{driver.name}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  {hasLoc && driver.location
                    ? `${driver.location.lat.toFixed(3)}, ${driver.location.lng.toFixed(3)}`
                    : "bez GPS"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Map canvas with Satellite / Classic toggle */}
      <div className="h-[340px] sm:h-[400px] w-full rounded-xl overflow-hidden border border-white/[0.08] bg-[#0B0E14] relative">
        <div
          ref={mapContainerRef}
          data-testid="leaflet-map-canvas"
          className="w-full h-full z-0"
        />

        {/* Map layer switcher (defaults to Satellite with labels) */}
        <div className="absolute top-3 right-3 z-[400] inline-flex items-center rounded-xl border border-white/15 bg-[#090B0E]/90 p-1 shadow-lg backdrop-blur-sm">
          <Layers className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-1 shrink-0" />
          <button
            type="button"
            data-testid="map-type-hybrid"
            onClick={() => setMapStyle("hybrid")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              mapStyle === "hybrid"
                ? "bg-amber-400 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Satelitní
          </button>
          <button
            type="button"
            data-testid="map-type-roadmap"
            onClick={() => setMapStyle("roadmap")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              mapStyle === "roadmap"
                ? "bg-amber-400 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Mapa
          </button>
        </div>
      </div>

      {/* Route Preview Summary Strip */}
      {routePreview ? (
        <div
          data-testid="route-preview-summary"
          className="rounded-xl border border-amber-400/30 bg-[#0D1015] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                <Route className="w-3.5 h-3.5" />
                Náhled jízdy
              </span>
              <span className="text-xs font-semibold text-slate-300 truncate">
                {routePreview.title}
              </span>
            </div>
            <p className="text-xs text-slate-200 truncate">
              <span className="text-emerald-400 font-semibold">{routePreview.originLabel}</span>
              <span className="text-slate-500 mx-1.5">→</span>
              <span className="text-sky-400 font-semibold">{routePreview.destinationLabel}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {routeUiState.loading ? (
              <span className="text-xs font-semibold text-slate-400">Počítám trasu…</span>
            ) : routeUiState.error ? (
              <span className="text-xs font-semibold text-rose-300">{routeUiState.error}</span>
            ) : routeUiState.summary ? (
              <div className="text-right font-mono tabular-nums text-sm font-bold">
                <span className="text-slate-100">
                  {routeUiState.summary.distanceKm.toFixed(1)} km
                </span>
                <span className="text-slate-500 mx-1.5">·</span>
                <span className="text-sky-400">~{routeUiState.summary.durationMin} min</span>
              </div>
            ) : null}

            <button
              type="button"
              onClick={onClearRoutePreview}
              aria-label="Zavřít náhled trasy"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Zavřít</span>
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Vyplňte Odkud a Kam v nové zakázce nebo klikněte na „Náhled trasy“ u vybrané zakázky.
        </p>
      )}
    </section>
  );
};
