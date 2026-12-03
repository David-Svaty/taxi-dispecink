import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  Crosshair,
  LocateFixed,
  LocateOff,
  MapPin,
  Navigation,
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

const DEFAULT_CENTER: LatLngPoint = { lat: 50.7376, lng: 15.3048 }; // Tanvald

const STATUS_STYLE: Record<
  DriverStatus,
  { label: string; ring: string; dot: string; badgeText: string }
> = {
  free: {
    label: "Volný",
    ring: "#34D399",
    dot: "bg-emerald-400",
    badgeText: "text-emerald-700 bg-emerald-100",
  },
  busy: {
    label: "Na cestě",
    ring: "#FBBF24",
    dot: "bg-amber-400",
    badgeText: "text-amber-800 bg-amber-100",
  },
  break: {
    label: "Pauza",
    ring: "#F43F5E",
    dot: "bg-rose-500",
    badgeText: "text-rose-700 bg-rose-100",
  },
};

function extractLatLng(pt: unknown): LatLngPoint | null {
  if (!pt || typeof pt !== "object") return null;
  const anyPt = pt as {
    lat?: number | (() => number);
    lng?: number | (() => number);
  };
  const lat = typeof anyPt.lat === "function" ? anyPt.lat() : Number(anyPt.lat);
  const lng = typeof anyPt.lng === "function" ? anyPt.lng() : Number(anyPt.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function serializeRouteEndpoint(value: string | LatLngPoint): string {
  if (typeof value === "string") return value.trim();
  if (Number.isFinite(value?.lat) && Number.isFinite(value?.lng)) {
    return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
  }
  return "";
}

function isQuotaError(err: unknown): boolean {
  const msg = String(
    err instanceof Error ? `${err.name} ${err.message}` : JSON.stringify(err || "")
  ).toUpperCase();
  return (
    msg.includes("OVER_QUERY_LIMIT") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("QUOTA") ||
    msg.includes("429")
  );
}

interface DriverMarkerProps {
  member: OnlineMember;
  photoUrl?: string;
  isFocused: boolean;
  isInfoOpen: boolean;
  onOpenInfo: () => void;
  onCloseInfo: () => void;
}

const DriverMapMarker: React.FC<DriverMarkerProps> = ({
  member,
  photoUrl,
  isFocused,
  isInfoOpen,
  onOpenInfo,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const loc = member.location;
  if (!hasValidDriverLocation(loc)) return null;

  const st = STATUS_STYLE[member.status] || STATUS_STYLE.free;
  const headingDeg =
    loc.heading !== null && loc.heading !== undefined && Number.isFinite(loc.heading)
      ? Math.round(loc.heading)
      : null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: loc.lat, lng: loc.lng }}
        onClick={onOpenInfo}
        title={`${member.name} · ${st.label}`}
        zIndex={isFocused ? 50 : 25}
      >
        <div className="relative flex flex-col items-center -translate-y-1 cursor-pointer select-none">
          <div
            className="relative w-10 h-10 rounded-full bg-[#11141A] flex items-center justify-center shadow-lg transition-transform hover:scale-105"
            style={{
              border: `3px solid ${st.ring}`,
              boxShadow: isFocused
                ? `0 0 0 4px rgba(56, 189, 248, 0.35), 0 8px 20px rgba(0,0,0,0.5)`
                : `0 6px 16px rgba(0,0,0,0.45)`,
            }}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={member.name}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span className="text-xs font-extrabold text-slate-100">
                {getInitials(member.name)}
              </span>
            )}
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#11141A] ${st.dot}`}
            />
          </div>

          <div className="mt-1 px-2 py-0.5 rounded-md bg-[#090B0E]/95 border border-white/15 shadow-md flex items-center gap-1 whitespace-nowrap">
            <span className="text-[11px] font-bold text-slate-100 leading-none">
              {member.name}
            </span>
            {headingDeg !== null && (
              <Navigation
                className="w-2.5 h-2.5 text-amber-400 shrink-0"
                style={{ transform: `rotate(${headingDeg}deg)` }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>
      </AdvancedMarker>

      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onCloseInfo}>
          <div className="text-slate-900 space-y-1.5 py-0.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm font-bold text-slate-950">{member.name}</strong>
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${st.badgeText}`}>
                {st.label}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {member.isLocal ? "Toto zařízení" : "Vzdálené zařízení"} ·{" "}
              {member.roomName || DEFAULT_ROOM_NAME}
            </p>
            <p className="text-[11px] font-mono text-slate-700">
              {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
              {loc.accuracy !== undefined ? ` (±${loc.accuracy} m)` : ""}
            </p>
            <p className="text-[11px] text-slate-500">
              Poloha aktualizována: {formatLocationAgeLabel(loc.updatedAt)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface FleetViewportControllerProps {
  drivers: OnlineMember[];
  focusedDriverId: string | null;
  fitAllTrigger: number;
  hasActiveRoute: boolean;
}

const FleetViewportController: React.FC<FleetViewportControllerProps> = ({
  drivers,
  focusedDriverId,
  fitAllTrigger,
  hasActiveRoute,
}) => {
  const map = useMap();
  const hasAutoFittedRef = useRef(false);

  useEffect(() => {
    if (!map || !focusedDriverId) return;
    const target = drivers.find((d) => d.id === focusedDriverId);
    if (target && hasValidDriverLocation(target.location)) {
      map.panTo({ lat: target.location.lat, lng: target.location.lng });
      const currentZoom = map.getZoom() ?? 12;
      if (currentZoom < 14) {
        map.setZoom(14);
      }
    }
  }, [map, focusedDriverId, drivers]);

  useEffect(() => {
    if (!map || drivers.length === 0) return;
    if (fitAllTrigger === 0 && (hasAutoFittedRef.current || hasActiveRoute)) return;
    if (typeof google === "undefined" || !google.maps?.LatLngBounds) return;

    if (drivers.length === 1 && hasValidDriverLocation(drivers[0].location)) {
      map.panTo({ lat: drivers[0].location.lat, lng: drivers[0].location.lng });
      map.setZoom(13);
      hasAutoFittedRef.current = true;
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    let count = 0;
    drivers.forEach((d) => {
      if (hasValidDriverLocation(d.location)) {
        bounds.extend({ lat: d.location.lat, lng: d.location.lng });
        count += 1;
      }
    });
    if (count > 0) {
      map.fitBounds(bounds, 56);
      hasAutoFittedRef.current = true;
    }
  }, [map, drivers, fitAllTrigger, hasActiveRoute]);

  return null;
};

interface RouteUiState {
  loading: boolean;
  error: string | null;
  summary: ComputedRouteSummary | null;
}

interface RoutePreviewLayerProps {
  routePreview: RoutePreviewTarget;
  onUiStateChange: (next: RouteUiState) => void;
  onRouteComputed?: (target: RoutePreviewTarget, summary: ComputedRouteSummary) => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

const RoutePreviewLayer: React.FC<RoutePreviewLayerProps> = ({
  routePreview,
  onUiStateChange,
  onRouteComputed,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const placesLib = useMapsLibrary("places");

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const originRef = useRef(routePreview.origin);
  const destinationRef = useRef(routePreview.destination);
  const targetRef = useRef(routePreview);
  const onUiStateChangeRef = useRef(onUiStateChange);
  const onRouteComputedRef = useRef(onRouteComputed);

  const [endpoints, setEndpoints] = useState<{
    start: LatLngPoint | null;
    end: LatLngPoint | null;
  }>({ start: null, end: null });
  const [openEndpointInfo, setOpenEndpointInfo] = useState<"origin" | "destination" | null>(null);
  const [originMarkerRef, originMarker] = useAdvancedMarkerRef();
  const [destMarkerRef, destMarker] = useAdvancedMarkerRef();

  useEffect(() => {
    originRef.current = routePreview.origin;
    destinationRef.current = routePreview.destination;
    targetRef.current = routePreview;
    onUiStateChangeRef.current = onUiStateChange;
    onRouteComputedRef.current = onRouteComputed;
  });

  const originKey = serializeRouteEndpoint(routePreview.origin);
  const destinationKey = serializeRouteEndpoint(routePreview.destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      setEndpoints({ start: null, end: null });
      onUiStateChangeRef.current({ loading: false, error: null, summary: null });
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    const resolveEndpoint = async (
      endpoint: string | LatLngPoint
    ): Promise<string | LatLngPoint> => {
      if (typeof endpoint !== "string") return endpoint;
      const clean = endpoint.trim();
      if (!clean) return clean;

      if (placesLib?.Place?.searchByText) {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: clean,
            fields: ["location", "formattedAddress", "displayName"],
            region: "cz",
            language: "cs",
            locationBias: { center: DEFAULT_CENTER, radius: 50000 },
            maxResultCount: 1,
          });
          const loc = places?.[0]?.location;
          if (loc) {
            return { lat: loc.lat(), lng: loc.lng() };
          }
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
          }
        }
      }

      const lower = clean.toLowerCase();
      if (lower.includes("česk") || lower.includes("cesk") || lower.includes("czech")) {
        return clean;
      }
      return `${clean}, Česká republika`;
    };

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      setEndpoints({ start: null, end: null });
      setOpenEndpointInfo(null);

      activePromise = Promise.all([
        resolveEndpoint(originRef.current),
        resolveEndpoint(destinationRef.current),
      ]).then(([resolvedOrigin, resolvedDestination]) => {
        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: resolvedOrigin,
          destination: resolvedDestination,
          travelMode: "DRIVING",
          fields: ["path", "distanceMeters", "durationMillis", "viewport", "legs"],
          language: "cs",
          region: "CZ",
        };
        return routesLib.Route.computeRoutes(request);
      });

      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onUiStateChangeRef.current({ loading: true, error: null, summary: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          setEndpoints({ start: null, end: null });
          onUiStateChangeRef.current({
            loading: false,
            error: "Trasu mezi zadanými místy se nepodařilo vyhledat.",
            summary: null,
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: "#FBBF24",
            strokeWeight: 6,
            strokeOpacity: 0.96,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        const pathPoints = primaryRoute.path || [];
        const startPt =
          pathPoints.length > 0
            ? extractLatLng(pathPoints[0])
            : extractLatLng(originRef.current);
        const endPt =
          pathPoints.length > 1
            ? extractLatLng(pathPoints[pathPoints.length - 1])
            : extractLatLng(destinationRef.current);
        setEndpoints({ start: startPt, end: endPt });

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 52);
        }

        const distanceMeters = primaryRoute.distanceMeters ?? 0;
        const durationMillis = primaryRoute.durationMillis ?? 0;
        const summary: ComputedRouteSummary = {
          distanceMeters,
          durationMillis,
          distanceKm: Math.max(0.1, Math.round((distanceMeters / 1000) * 10) / 10),
          durationMin: Math.max(1, Math.round(durationMillis / 60000)),
          originCoords: startPt,
          destinationCoords: endPt,
        };

        onUiStateChangeRef.current({
          loading: false,
          error: null,
          summary,
        });
        onRouteComputedRef.current?.(targetRef.current, summary);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setEndpoints({ start: null, end: null });

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        }

        onUiStateChangeRef.current({
          loading: false,
          error: "Nepodařilo se načíst trasu. Zkontrolujte zadanou adresu.",
          summary: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, placesLib, map, originKey, destinationKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return (
    <>
      {endpoints.start && (
        <AdvancedMarker
          ref={originMarkerRef}
          position={endpoints.start}
          title={`Odkud: ${routePreview.originLabel}`}
          onClick={() => setOpenEndpointInfo("origin")}
          zIndex={40}
        >
          <Pin
            background="#10B981"
            borderColor="#047857"
            glyphColor="#FFFFFF"
            glyph="A"
            scale={1.05}
          />
        </AdvancedMarker>
      )}

      {openEndpointInfo === "origin" && originMarker && (
        <InfoWindow
          anchor={originMarker}
          maxWidth={240}
          onCloseClick={() => setOpenEndpointInfo(null)}
        >
          <div className="text-slate-900 space-y-0.5">
            <span className="text-[11px] font-bold text-emerald-700 uppercase">Odkud (A)</span>
            <p className="text-xs font-semibold text-slate-900">{routePreview.originLabel}</p>
          </div>
        </InfoWindow>
      )}

      {endpoints.end && (
        <AdvancedMarker
          ref={destMarkerRef}
          position={endpoints.end}
          title={`Kam: ${routePreview.destinationLabel}`}
          onClick={() => setOpenEndpointInfo("destination")}
          zIndex={40}
        >
          <Pin
            background="#0EA5E9"
            borderColor="#0369A1"
            glyphColor="#FFFFFF"
            glyph="B"
            scale={1.05}
          />
        </AdvancedMarker>
      )}

      {openEndpointInfo === "destination" && destMarker && (
        <InfoWindow
          anchor={destMarker}
          maxWidth={240}
          onCloseClick={() => setOpenEndpointInfo(null)}
        >
          <div className="text-slate-900 space-y-0.5">
            <span className="text-[11px] font-bold text-sky-700 uppercase">Kam (B)</span>
            <p className="text-xs font-semibold text-slate-900">
              {routePreview.destinationLabel}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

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
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
  const [mapTypeId, setMapTypeId] = useState<string>("hybrid");
  const [openDriverInfoId, setOpenDriverInfoId] = useState<string | null>(null);
  const [fitAllNonce, setFitAllNonce] = useState(0);
  const [routeUiState, setRouteUiState] = useState<RouteUiState>({
    loading: false,
    error: null,
    summary: null,
  });

  useEffect(() => {
    if (!routePreview) {
      setRouteUiState({ loading: false, error: null, summary: null });
    }
  }, [routePreview]);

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
                  setOpenDriverInfoId(driver.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasLoc
                    ? focused
                      ? "border-sky-400/60 bg-sky-400/15 text-sky-200 cursor-pointer"
                      : "border-white/10 bg-[#0D1015] text-slate-200 hover:bg-[#171B23] cursor-pointer"
                    : "border-white/[0.05] bg-[#0D1015]/60 text-slate-500 cursor-not-allowed"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${hasLoc ? st.dot : "bg-slate-600"}`} />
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

      {/* Map canvas with explicit CSS height */}
      <div className="h-[340px] sm:h-[400px] w-full rounded-xl overflow-hidden border border-white/[0.08] bg-[#0B0E14] relative">
        {mapsApiKey ? (
          <GoogleMap
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={12}
            mapId="DEMO_MAP_ID"
            mapTypeId={mapTypeId}
            onMapTypeIdChanged={(ev) => {
              const next = ev.map.getMapTypeId();
              if (next) setMapTypeId(next);
            }}
            internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            fullscreenControl={true}
            className="w-full h-full"
          >
            <FleetViewportController
              drivers={driversWithGps}
              focusedDriverId={focusedDriverId}
              fitAllTrigger={fitAllNonce}
              hasActiveRoute={Boolean(routePreview)}
            />

            {driversWithGps.map((driver) => (
              <DriverMapMarker
                key={driver.id}
                member={driver}
                photoUrl={photoMap[driver.id]}
                isFocused={focusedDriverId === driver.id}
                isInfoOpen={openDriverInfoId === driver.id}
                onOpenInfo={() => {
                  onFocusDriver(driver.id);
                  setOpenDriverInfoId(driver.id);
                }}
                onCloseInfo={() => setOpenDriverInfoId(null)}
              />
            ))}

            {routePreview && (
              <RoutePreviewLayer
                routePreview={routePreview}
                onUiStateChange={setRouteUiState}
                onRouteComputed={onRouteComputed}
              />
            )}
          </GoogleMap>
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MapPin className="w-8 h-8 text-amber-400" />
            <p className="text-sm font-bold text-slate-200">
              Klíč Google Maps API není nakonfigurován
            </p>
            <p className="text-xs text-slate-400 max-w-md">
              Přidejte proměnnou prostředí VITE_GOOGLE_MAPS_API_KEY pro zobrazení interaktivní mapy flotily a náhledu trasy.
            </p>
          </div>
        )}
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
