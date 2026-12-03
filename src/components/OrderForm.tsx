import React, { useEffect, useRef, useState } from "react";
import { Plus, MapPin, Clock, Route } from "lucide-react";
import type {
  Coordinates,
  LatLngPoint,
  OnlineMember,
  OrderStatus,
} from "../types/dispatch";
import {
  estimateDurationFromKm,
  findLocalCatalogMatch,
  haversineKm,
} from "../utils/dispatchLogic";
import { searchRemotePlaces } from "../services/firebaseSync";
import { useGooglePlacesLibrary } from "../contexts/PlacesContext";

interface OrderFormProps {
  onlineMembers: OnlineMember[];
  computedDraftSummary?: {
    key: string;
    distanceKm: number;
    durationMin: number;
    originCoords?: LatLngPoint | null;
    destinationCoords?: LatLngPoint | null;
  } | null;
  onPreviewDraftRoute?: (draft: {
    from: string;
    to: string;
    fromCoords: LatLngPoint | null;
    toCoords: LatLngPoint | null;
  }) => void;
  onCreateOrder: (payload: {
    customerName: string;
    customerPhone: string;
    from: string;
    to: string;
    fromCoords?: LatLngPoint | null;
    toCoords?: LatLngPoint | null;
    distanceKm: number;
    durationMin: number;
    assignedDriver: string;
    status: OrderStatus;
    note: string;
  }) => Promise<void>;
}

interface SuggestionEntry {
  id: string;
  label: string;
  sub: string;
  source: string;
  prediction?: google.maps.places.PlacePrediction;
  fallbackLat?: number;
  fallbackLon?: number;
}

const DEFAULT_BIAS_CENTER: LatLngPoint = { lat: 50.7376, lng: 15.3048 }; // Tanvald / Jizerské hory

function cleanCzechPlaceLabel(raw: string): string {
  return raw.replace(/,\s*(Česko|Czechia|Česká republika)$/i, "").trim();
}

function isPlacesQuotaError(err: unknown): boolean {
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

interface AutocompleteFieldProps {
  id: string;
  label: string;
  placeholder: string;
  accentColor: "emerald" | "sky";
  value: string;
  onChangeValue: (val: string) => void;
  onSelectCoords: (coords: Coordinates | null) => void;
}

const AutocompleteField: React.FC<AutocompleteFieldProps> = ({
  id,
  label,
  placeholder,
  accentColor,
  value,
  onChangeValue,
  onSelectCoords,
}) => {
  const placesLib = useGooglePlacesLibrary();
  const [suggestions, setSuggestions] = useState<SuggestionEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [statusText, setStatusText] = useState("Našeptávač připraven");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const isFocusedRef = useRef(false);
  const dismissedRef = useRef(false);
  const latestQueryRef = useRef(value);
  latestQueryRef.current = value;

  useEffect(() => {
    if (!value.trim()) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setSuggestions([]);
      setOpen(false);
      setStatusText("Našeptávač připraven");
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  const fetchSuggestions = async (query: string): Promise<SuggestionEntry[]> => {
    if (placesLib?.AutocompleteSuggestion && placesLib?.AutocompleteSessionToken) {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: google.maps.places.AutocompleteRequest = {
          input: query,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ["cz"],
          language: "cs",
          region: "cz",
          locationBias: {
            center: DEFAULT_BIAS_CENTER,
            radius: 50000,
          },
        };

        const response =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

        const mapped: SuggestionEntry[] = [];
        for (let i = 0; i < (response.suggestions || []).length; i += 1) {
          const pred = response.suggestions[i]?.placePrediction;
          if (!pred) continue;
          const rawFull = pred.text?.text || pred.mainText?.text || "";
          const cleanLabel = cleanCzechPlaceLabel(rawFull) || pred.mainText?.text || rawFull;
          const rawSub = pred.secondaryText?.text || "";
          const cleanSub = cleanCzechPlaceLabel(rawSub) || "Česká republika";
          if (!cleanLabel) continue;
          mapped.push({
            id: pred.placeId || `gp_${i}_${cleanLabel}`,
            label: cleanLabel,
            sub: cleanSub,
            source: "Google",
            prediction: pred,
          });
        }
        if (mapped.length > 0) {
          return mapped;
        }
      } catch (err) {
        if (isPlacesQuotaError(err)) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        }
      }
    }

    const fallbackResults = await searchRemotePlaces(query);
    return fallbackResults.map((item, idx) => ({
      id: `fb_${idx}_${item.label}`,
      label: item.label,
      sub: item.sub,
      source: item.source,
      fallbackLat: item.lat,
      fallbackLon: item.lon,
    }));
  };

  const chooseItem = async (item: SuggestionEntry) => {
    dismissedRef.current = true;
    setOpen(false);
    setActiveIndex(-1);
    onChangeValue(item.label);

    if (item.prediction) {
      setStatusText("Načítám souřadnice…");
      try {
        const place = item.prediction.toPlace();
        await place.fetchFields({
          fields: ["location", "formattedAddress", "displayName"],
        });
        sessionTokenRef.current = null;
        if (place.location) {
          onSelectCoords({
            lat: place.location.lat(),
            lon: place.location.lng(),
          });
          setStatusText("Vybráno (Google)");
          return;
        }
      } catch (err) {
        sessionTokenRef.current = null;
        if (isPlacesQuotaError(err)) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        }
      }
      onSelectCoords(null);
      setStatusText("Vybráno");
      return;
    }

    if (item.fallbackLat !== undefined && item.fallbackLon !== undefined) {
      onSelectCoords({ lat: item.fallbackLat, lon: item.fallbackLon });
      setStatusText(`Vybráno (${item.source})`);
    }
  };

  const handleInput = (nextVal: string) => {
    dismissedRef.current = false;
    onChangeValue(nextVal);
    onSelectCoords(null);
    if (timerRef.current) clearTimeout(timerRef.current);

    const q = nextVal.trim();
    latestQueryRef.current = nextVal;
    if (q.length < 2) {
      setStatusText("Našeptávač připraven");
      setSuggestions([]);
      setOpen(false);
      return;
    }

    setStatusText("Hledám adresy…");
    timerRef.current = setTimeout(async () => {
      const results = await fetchSuggestions(q);
      if (latestQueryRef.current.trim() !== q) {
        return;
      }
      if (!isFocusedRef.current || dismissedRef.current) {
        setStatusText((prev) => (prev === "Hledám adresy…" ? "Vlastní zápis" : prev));
        return;
      }
      setSuggestions(results);
      setActiveIndex(-1);
      setOpen(results.length > 0);
      setStatusText(results.length > 0 ? `Nalezeno: ${results.length}` : "Vlastní zápis");
    }, 200);
  };

  const handleFocus = async () => {
    isFocusedRef.current = true;
    dismissedRef.current = false;
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    const q = value.trim();
    if (q.length >= 2) {
      const results = await fetchSuggestions(q);
      if (isFocusedRef.current && !dismissedRef.current && latestQueryRef.current.trim() === q) {
        setSuggestions(results);
        setOpen(results.length > 0);
        setStatusText((prev) =>
          prev.startsWith("Vybráno")
            ? prev
            : results.length > 0
            ? `Nalezeno: ${results.length}`
            : "Vlastní zápis"
        );
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      dismissedRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      setOpen(false);
      setStatusText((prev) =>
        prev === "Hledám adresy…"
          ? latestQueryRef.current.trim()
            ? "Vlastní zápis"
            : "Našeptávač připraven"
          : prev
      );
      return;
    }
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      void chooseItem(suggestions[activeIndex]);
    }
  };

  const focusRing =
    accentColor === "emerald" ? "focus:border-emerald-400" : "focus:border-sky-400";
  const labelColor = accentColor === "emerald" ? "text-emerald-400" : "text-sky-400";

  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-2 mb-1">
        <label htmlFor={id} className={`text-xs font-semibold ${labelColor}`}>
          {label}
        </label>
        <span className="text-[11px] text-slate-500">{statusText}</span>
      </div>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={handleFocus}
        onBlur={() => {
          isFocusedRef.current = false;
          blurTimerRef.current = setTimeout(() => {
            setOpen(false);
            setStatusText((prev) =>
              prev === "Hledám adresy…"
                ? latestQueryRef.current.trim()
                  ? "Vlastní zápis"
                  : "Našeptávač připraven"
                : prev
            );
          }, 150);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        className={`w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-medium text-slate-100 placeholder-slate-500 ${focusRing} focus:outline-none transition-colors`}
      />

      {open && suggestions.length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#11141A] shadow-2xl divide-y divide-white/[0.06]"
        >
          {suggestions.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                void chooseItem(item);
              }}
              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                idx === activeIndex ? "bg-[#1C212C]" : "hover:bg-[#171B23]"
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-100 truncate">{item.label}</p>
                <p className="text-[11px] text-slate-400 truncate">{item.sub}</p>
              </div>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                {item.source}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const OrderForm: React.FC<OrderFormProps> = ({
  onlineMembers,
  computedDraftSummary,
  onPreviewDraftRoute,
  onCreateOrder,
}) => {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fromPlace, setFromPlace] = useState("");
  const [toPlace, setToPlace] = useState("");
  const [fromCoords, setFromCoords] = useState<Coordinates | null>(null);
  const [toCoords, setToCoords] = useState<Coordinates | null>(null);
  const [distanceKm, setDistanceKm] = useState("");
  const [durationMin, setDurationMin] = useState("");
  const [calcSource, setCalcSource] = useState("Vyplňte Odkud a Kam");
  const [assignedDriver, setAssignedDriver] = useState("");
  const [status, setStatus] = useState<OrderStatus>("new");
  const [note, setNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const draftPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPreviewSignatureRef = useRef("");

  const explicitFromPoint: LatLngPoint | null = (() => {
    const c = fromCoords || findLocalCatalogMatch(fromPlace);
    return c ? { lat: c.lat, lng: c.lon } : null;
  })();

  const explicitToPoint: LatLngPoint | null = (() => {
    const c = toCoords || findLocalCatalogMatch(toPlace);
    return c ? { lat: c.lat, lng: c.lon } : null;
  })();

  const currentRouteKey = `${fromPlace.trim()}->${toPlace.trim()}`;
  const matchingComputedSummary =
    computedDraftSummary && computedDraftSummary.key === currentRouteKey
      ? computedDraftSummary
      : null;

  const resolvedFromPoint: LatLngPoint | null =
    explicitFromPoint || matchingComputedSummary?.originCoords || null;
  const resolvedToPoint: LatLngPoint | null =
    explicitToPoint || matchingComputedSummary?.destinationCoords || null;

  useEffect(() => {
    if (matchingComputedSummary) {
      setDistanceKm(matchingComputedSummary.distanceKm.toFixed(1));
      setDurationMin(String(matchingComputedSummary.durationMin));
      setCalcSource("Google Maps trasa");
    }
  }, [matchingComputedSummary]);

  useEffect(() => {
    if (matchingComputedSummary) return;

    const c1 = fromCoords || findLocalCatalogMatch(fromPlace);
    const c2 = toCoords || findLocalCatalogMatch(toPlace);

    if (c1 && c2) {
      const km = haversineKm(c1, c2);
      const min = estimateDurationFromKm(km);
      setDistanceKm(km.toFixed(1));
      setDurationMin(String(min));
      setCalcSource("Automatický odhad vzdálenosti a času");
      return;
    }

    if (!fromPlace.trim() && !toPlace.trim()) {
      setCalcSource("Vyplňte Odkud a Kam");
    } else {
      setCalcSource("Zadejte km nebo zobrazte náhled trasy");
    }
  }, [fromPlace, toPlace, fromCoords, toCoords, matchingComputedSummary]);

  // Debounced live route preview trigger when both Odkud & Kam are populated
  useEffect(() => {
    if (draftPreviewTimerRef.current) clearTimeout(draftPreviewTimerRef.current);
    const cleanFrom = fromPlace.trim();
    const cleanTo = toPlace.trim();
    if (!onPreviewDraftRoute || cleanFrom.length < 3 || cleanTo.length < 3) return;

    const sig = `${cleanFrom}->${cleanTo}:${explicitFromPoint?.lat ?? ""},${explicitToPoint?.lat ?? ""}`;
    if (sig === lastPreviewSignatureRef.current) return;

    const delayMs = explicitFromPoint && explicitToPoint ? 150 : 750;
    draftPreviewTimerRef.current = setTimeout(() => {
      lastPreviewSignatureRef.current = sig;
      onPreviewDraftRoute({
        from: cleanFrom,
        to: cleanTo,
        fromCoords: explicitFromPoint,
        toCoords: explicitToPoint,
      });
    }, delayMs);

    return () => {
      if (draftPreviewTimerRef.current) clearTimeout(draftPreviewTimerRef.current);
    };
  }, [fromPlace, toPlace, explicitFromPoint, explicitToPoint, onPreviewDraftRoute]);

  const handleManualPreviewClick = () => {
    const cleanFrom = fromPlace.trim();
    const cleanTo = toPlace.trim();
    if (!cleanFrom || !cleanTo) {
      setErrorMsg("Pro náhled trasy vyplňte pole Odkud i Kam.");
      return;
    }
    setErrorMsg(null);
    lastPreviewSignatureRef.current = `${cleanFrom}->${cleanTo}:${explicitFromPoint?.lat ?? ""},${explicitToPoint?.lat ?? ""}`;
    onPreviewDraftRoute?.({
      from: cleanFrom,
      to: cleanTo,
      fromCoords: explicitFromPoint,
      toCoords: explicitToPoint,
    });
  };

  const handleManualKmChange = (val: string) => {
    setDistanceKm(val);
    const num = Math.max(0, Number(val) || 0);
    if (num > 0) {
      setDurationMin(String(estimateDurationFromKm(num)));
      setCalcSource("Odhad času dle zadaných km");
    } else {
      setDurationMin("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCustomer = customerName.trim();
    const cleanFrom = fromPlace.trim();
    const cleanTo = toPlace.trim();

    if (!cleanCustomer) {
      setErrorMsg("Vyplňte prosím jméno zákazníka.");
      return;
    }
    if (!cleanFrom || !cleanTo) {
      setErrorMsg("Vyplňte obě pole: Odkud i Kam.");
      return;
    }

    setErrorMsg(null);
    await onCreateOrder({
      customerName: cleanCustomer,
      customerPhone: customerPhone.trim(),
      from: cleanFrom,
      to: cleanTo,
      fromCoords: resolvedFromPoint,
      toCoords: resolvedToPoint,
      distanceKm: Math.max(0, Number(distanceKm) || 0),
      durationMin: Math.max(0, Number(durationMin) || 0),
      assignedDriver,
      status,
      note: note.trim(),
    });

    setCustomerName("");
    setCustomerPhone("");
    setFromPlace("");
    setToPlace("");
    setFromCoords(null);
    setToCoords(null);
    setDistanceKm("");
    setDurationMin("");
    setCalcSource("Vyplňte Odkud a Kam");
    setStatus("new");
    setNote("");
    lastPreviewSignatureRef.current = "";
  };

  return (
    <section
      aria-label="Nová zakázka"
      className="rounded-2xl border border-white/[0.08] bg-[#11141A] p-4 sm:p-5 space-y-4"
    >
      <div>
        <h2 className="text-base font-bold text-slate-100 tracking-tight">Nová zakázka</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Zadání jízdy, našeptávač adres a automatický výpočet trasy
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" autoComplete="off" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7">
            <label
              htmlFor="customerNameInput"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Zákazník *
            </label>
            <input
              id="customerNameInput"
              type="text"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="např. Jana Nováková"
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none transition-colors"
            />
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="customerPhoneInput"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Telefon / čas
            </label>
            <input
              id="customerPhoneInput"
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="777 123 456 / ihned"
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Route fields */}
        <div className="space-y-3 pt-1">
          <AutocompleteField
            id="fromPlaceInput"
            label="Odkud *"
            placeholder="např. Tanvald, náměstí nebo Velké Hamry 613…"
            accentColor="emerald"
            value={fromPlace}
            onChangeValue={(v) => {
              setFromPlace(v);
              setErrorMsg(null);
            }}
            onSelectCoords={setFromCoords}
          />

          <AutocompleteField
            id="toPlaceInput"
            label="Kam *"
            placeholder="např. Liberec, Fügnerova, Harrachov…"
            accentColor="sky"
            value={toPlace}
            onChangeValue={(v) => {
              setToPlace(v);
              setErrorMsg(null);
            }}
            onSelectCoords={setToCoords}
          />
        </div>

        {/* Route estimate readout */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0D1015] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
              <Route className="w-3.5 h-3.5" />
              Odhad trasy
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 truncate max-w-[160px]">{calcSource}</span>
              {onPreviewDraftRoute && (
                <button
                  type="button"
                  data-testid="preview-draft-route-btn"
                  onClick={handleManualPreviewClick}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Náhled na mapě</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="orderDistanceKm"
                className="flex items-center gap-1 text-[11px] font-medium text-slate-400 mb-1"
              >
                <MapPin className="w-3 h-3" />
                Vzdálenost (km)
              </label>
              <input
                id="orderDistanceKm"
                type="number"
                step="0.1"
                min="0"
                value={distanceKm}
                onChange={(e) => handleManualKmChange(e.target.value)}
                placeholder="0.0"
                className="w-full rounded-lg border border-white/10 bg-[#11141A] px-3 py-2 font-mono tabular-nums text-sm font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="orderDurationMin"
                className="flex items-center gap-1 text-[11px] font-medium text-slate-400 mb-1"
              >
                <Clock className="w-3 h-3" />
                Odhad času (min)
              </label>
              <input
                id="orderDurationMin"
                type="number"
                step="1"
                min="0"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-white/10 bg-[#11141A] px-3 py-2 font-mono tabular-nums text-sm font-bold text-sky-400 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="orderAssignedSelect"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Řidič (z přihlášených)
            </label>
            <select
              id="orderAssignedSelect"
              value={assignedDriver}
              onChange={(e) => setAssignedDriver(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2.5 text-sm font-semibold text-slate-100 focus:border-amber-400 focus:outline-none cursor-pointer"
            >
              <option value="">— Nepřiřazeno —</option>
              {onlineMembers.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="orderStatusSelect"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Stav zakázky
            </label>
            <select
              id="orderStatusSelect"
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus)}
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2.5 text-sm font-semibold text-slate-100 focus:border-amber-400 focus:outline-none cursor-pointer"
            >
              <option value="new">Nová</option>
              <option value="assigned">Přiřazená</option>
              <option value="enroute">Na cestě</option>
              <option value="done">Dokončená</option>
              <option value="cancelled">Zrušená</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="orderNoteInput" className="block text-xs font-semibold text-slate-300 mb-1">
            Poznámka k jízdě
          </label>
          <input
            id="orderNoteInput"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="např. zavazadla, spěchá, dětská sedačka…"
            className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-3 text-sm font-bold text-slate-950 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Přidat zakázku</span>
        </button>
      </form>
    </section>
  );
};
