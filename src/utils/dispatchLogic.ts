import type {
  AppState,
  Coordinates,
  DeviceSession,
  DriverLocation,
  DriverStatus,
  LatLngPoint,
  Member,
  OrderStatus,
  PasswordMap,
  PlaceSuggestion,
  PresenceEntry,
  PresenceMap,
  RoutePreviewTarget,
  SharedCloudState,
  TaxiOrder,
} from "../types/dispatch";

export const DEFAULT_ROOM_NAME = "Taxi Tanvald";
export const ADMIN_NAME = "David";
export const INITIAL_PASSWORD_PLAIN = "2012";
export const PRESENCE_MAX_AGE_MS = 15000;
export const PRESENCE_HEARTBEAT_MS = 4000;

export const LOCAL_PLACES_CATALOG: PlaceSuggestion[] = [
  { label: "Velké Hamry 613", sub: "Velké Hamry, okres Jablonec nad Nisou · č.p. 613", lat: 50.7135, lon: 15.3248, source: "Katalog" },
  { label: "Velké Hamry, náměstí T. G. Masaryka", sub: "Velké Hamry · centrum obce", lat: 50.7122, lon: 15.3264, source: "Katalog" },
  { label: "Velké Hamry, nádraží", sub: "Velké Hamry · železniční stanice", lat: 50.7148, lon: 15.3210, source: "Katalog" },
  { label: "Tanvald, náměstí", sub: "Tanvald, okres Jablonec nad Nisou", lat: 50.7376, lon: 15.3048, source: "Katalog" },
  { label: "Tanvald, nádraží", sub: "Tanvald · železniční stanice", lat: 50.7351, lon: 15.3012, source: "Katalog" },
  { label: "Jablonec nad Nisou, Mírové náměstí", sub: "Jablonec nad Nisou · centrum města", lat: 50.7243, lon: 15.1711, source: "Katalog" },
  { label: "Jablonec nad Nisou, autobusové nádraží", sub: "Jablonec nad Nisou · dopravní uzel", lat: 50.7220, lon: 15.1665, source: "Katalog" },
  { label: "Liberec, Fügnerova", sub: "Liberec · terminál MHD a autobusů", lat: 50.7663, lon: 15.0543, source: "Katalog" },
  { label: "Liberec, OC Nisa", sub: "Liberec · nákupní centrum", lat: 50.7524, lon: 15.0256, source: "Katalog" },
  { label: "Železný Brod, náměstí 3. května", sub: "Železný Brod, okres Jablonec nad Nisou", lat: 50.6435, lon: 15.2554, source: "Katalog" },
  { label: "Smržovka, náměstí T. G. Masaryka", sub: "Smržovka, okres Jablonec nad Nisou", lat: 50.7368, lon: 15.2452, source: "Katalog" },
  { label: "Harrachov, centrum", sub: "Harrachov · horské středisko", lat: 50.7736, lon: 15.4314, source: "Katalog" },
  { label: "Turnov, náměstí Českého ráje", sub: "Turnov, okres Semily", lat: 50.5872, lon: 15.1575, source: "Katalog" },
  { label: "Semily, Riegrovo náměstí", sub: "Semily · okresní město", lat: 50.6026, lon: 15.3358, source: "Katalog" },
  { label: "Praha, Hlavní nádraží", sub: "Praha 1 · Wilsonova", lat: 50.0831, lon: 14.4356, source: "Katalog" },
  { label: "Praha, Letiště Václava Havla", sub: "Praha 6 · Ruzyně", lat: 50.1008, lon: 14.2600, source: "Katalog" },
  { label: "Mladá Boleslav, Bondy centrum", sub: "Mladá Boleslav · tř. Václava Klementa", lat: 50.4113, lon: 14.9032, source: "Katalog" },
  { label: "Hradec Králové, Masarykovo náměstí", sub: "Hradec Králové · centrum města", lat: 50.2104, lon: 15.8327, source: "Katalog" },
  { label: "Pardubice, vlakové nádraží", sub: "Pardubice · nám. Jana Pernera", lat: 50.0315, lon: 15.7646, source: "Katalog" },
  { label: "Brno, hlavní nádraží", sub: "Brno-střed · Nádražní", lat: 49.1905, lon: 16.6129, source: "Katalog" },
];

export function normalizeDriverStatus(status: unknown): DriverStatus {
  const s = String(status || "").toLowerCase().trim();
  if (["free", "volny", "volný"].includes(s)) return "free";
  if (["busy", "na_ceste", "na cestě", "na ceste"].includes(s)) return "busy";
  if (["break", "pauza"].includes(s)) return "break";
  return "free";
}

export function normalizeOrderStatus(status: unknown): OrderStatus {
  const map: Record<string, OrderStatus> = {
    new: "new",
    nova: "new",
    nová: "new",
    waiting: "new",
    ceka: "new",
    čeká: "new",
    assigned: "assigned",
    prirazena: "assigned",
    přiřazená: "assigned",
    enroute: "enroute",
    na_ceste: "enroute",
    "na cestě": "enroute",
    done: "done",
    dokoncena: "done",
    dokončená: "done",
    dokonceno: "done",
    dokončeno: "done",
    completed: "done",
    cancelled: "cancelled",
    zrusena: "cancelled",
    zrušená: "cancelled",
    zruseno: "cancelled",
    zrušeno: "cancelled",
  };
  return map[String(status || "").toLowerCase()] || "new";
}

export function normalizeDiacritics(str: unknown): string {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getInitials(name: string): string {
  const parts = String(name || "?").trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return String(name || "?").slice(0, 2).toUpperCase();
}

export function sanitizeTelHref(phoneText: unknown): string {
  const cleaned = String(phoneText || "").replace(/[^+\d]/g, "");
  if (!cleaned || cleaned.replace(/\D/g, "").length < 3) return "";
  return `tel:${cleaned}`;
}

export function computeSyncHash(input: unknown): string {
  const str = String(input ?? "");
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;

  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;

    h2 = ((h2 << 7) | (h2 >>> 25)) >>> 0;
    h2 ^= (code + i * 31) >>> 0;
    h2 = Math.imul(h2, 0x27d4eb2d) >>> 0;

    h3 ^= ((code << 3) ^ (i * 131)) >>> 0;
    h3 = Math.imul(h3, 0x165667b1) >>> 0;

    h4 = ((h4 + code + (i << 2)) ^ (h4 >>> 11)) >>> 0;
    h4 = Math.imul(h4, 0xc2b2ae35) >>> 0;
  }

  for (let round = 0; round < 4; round++) {
    h1 = (Math.imul(h1 ^ (h1 >>> 16), 0x7feb352d) ^ h3) >>> 0;
    h2 = (Math.imul(h2 ^ (h2 >>> 15), 0x846ca68b) ^ h4) >>> 0;
    h3 = (Math.imul(h3 ^ (h3 >>> 13), 0xc2b2ae35) ^ h1) >>> 0;
    h4 = (Math.imul(h4 ^ (h4 >>> 14), 0x27d4eb2d) ^ h2) >>> 0;
  }

  return (
    "txh1$" +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0") +
    h4.toString(16).padStart(8, "0")
  );
}

export function getInitialPasswordHash(): string {
  return computeSyncHash(INITIAL_PASSWORD_PLAIN);
}

export function createDefaultPasswordMap(): PasswordMap {
  const defMap: PasswordMap = {};
  ["David", "Míra", "Vašek"].forEach((name) => {
    defMap[name.toLowerCase()] = getInitialPasswordHash();
  });
  return defMap;
}

export function verifyPasswordAgainstMap(
  passwordMap: PasswordMap,
  userName: string,
  plainPassword: string
): { valid: boolean; upgradedHash?: string } {
  const key = String(userName || "").trim().toLowerCase();
  if (!key) return { valid: false };

  const cleanInput = String(plainPassword ?? "").trim();
  if (!cleanInput) return { valid: false };

  const storedEntry = passwordMap[key] ?? getInitialPasswordHash();
  const candidateHash = computeSyncHash(cleanInput);

  if (typeof storedEntry === "string") {
    return { valid: storedEntry === candidateHash };
  }

  if (storedEntry && typeof storedEntry === "object") {
    if (storedEntry.hash === candidateHash) return { valid: true };
    if (cleanInput === INITIAL_PASSWORD_PLAIN && !storedEntry.customChanged) {
      return { valid: true, upgradedHash: candidateHash };
    }
  }

  return { valid: false };
}

export function haversineKm(a: Coordinates | null, b: Coordinates | null): number {
  if (!a || !b) return 0;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  const roadFactor = R * c * 1.28;
  return Math.max(1.0, Math.round(roadFactor * 10) / 10);
}

export function estimateDurationFromKm(km: number): number {
  const safeKm = Math.max(0, Number(km) || 0);
  if (safeKm <= 0) return 0;
  return Math.max(4, Math.round(safeKm * 1.65 + 3));
}

export function findLocalCatalogMatch(text: string): PlaceSuggestion | null {
  const norm = normalizeDiacritics(text);
  if (!norm) return null;
  return LOCAL_PLACES_CATALOG.find((item) => normalizeDiacritics(item.label) === norm) || null;
}

export function createDefaultState(): AppState {
  const defaultRoomId = "room_main";
  return {
    rooms: [{ id: defaultRoomId, name: DEFAULT_ROOM_NAME }],
    activeRoomId: defaultRoomId,
    members: [
      { id: "m_david", name: "David", role: "admin", status: "free" },
      { id: "m_mira", name: "Míra", role: "driver", status: "free" },
      { id: "m_vasek", name: "Vašek", role: "driver", status: "free" },
    ],
    loggedInIds: [],
    activeMemberId: null,
    soundEnabled: true,
    ordersByRoom: {
      [defaultRoomId]: [],
    },
  };
}

export function reconcileSessionWithMembers(
  sessionObj: Partial<DeviceSession> | null | undefined,
  members: Member[]
): DeviceSession {
  const memberIdSet = new Set(members.map((m) => m.id));
  const loggedInIds = Array.isArray(sessionObj?.loggedInIds)
    ? sessionObj.loggedInIds.filter((id) => memberIdSet.has(id))
    : [];
  let activeMemberId =
    sessionObj?.activeMemberId && memberIdSet.has(sessionObj.activeMemberId)
      ? sessionObj.activeMemberId
      : null;

  if (loggedInIds.length === 0) {
    activeMemberId = null;
  } else if (!activeMemberId || !loggedInIds.includes(activeMemberId)) {
    activeMemberId = loggedInIds[0];
  }
  return { loggedInIds, activeMemberId };
}

export function parseStateObject(
  parsed: unknown,
  existingSession: Partial<DeviceSession> | null = null
): AppState {
  const fallback = createDefaultState();
  if (!parsed || typeof parsed !== "object") {
    const cleanSess = reconcileSessionWithMembers(existingSession, fallback.members);
    return { ...fallback, ...cleanSess };
  }

  const raw = parsed as Record<string, unknown>;

  const rawRooms = Array.isArray(raw.rooms) ? raw.rooms : [];
  const rooms =
    rawRooms.length > 0
      ? rawRooms.map((r, idx) => {
          const item = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
          return {
            id: String(item.id || "room_" + (idx + 1)),
            name: String(item.name || (idx === 0 ? DEFAULT_ROOM_NAME : "Místnost " + (idx + 1))),
          };
        })
      : fallback.rooms;

  const activeRoomId = rooms.some((r) => r.id === raw.activeRoomId)
    ? String(raw.activeRoomId)
    : rooms[0].id;

  const rawMembers = Array.isArray(raw.members) ? raw.members : [];
  const members: Member[] =
    rawMembers.length > 0
      ? rawMembers.map((m, idx) => {
          const item = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          const cleanName = String(item.name || "Řidič " + (idx + 1)).trim();
          const isMainAdmin = cleanName.toLowerCase() === ADMIN_NAME.toLowerCase();
          return {
            id: String(item.id || "m_" + (idx + 1)),
            name: isMainAdmin ? ADMIN_NAME : cleanName,
            role: isMainAdmin ? "admin" : "driver",
            status: normalizeDriverStatus(item.status),
          };
        })
      : fallback.members;

  if (!members.some((m) => m.name === ADMIN_NAME)) {
    members.unshift({ id: "m_david", name: ADMIN_NAME, role: "admin", status: "free" });
  }

  const cleanSession = reconcileSessionWithMembers(existingSession, members);

  const ordersByRoom: Record<string, TaxiOrder[]> = {};
  const rawOrdersMap =
    raw.ordersByRoom && typeof raw.ordersByRoom === "object"
      ? (raw.ordersByRoom as Record<string, unknown>)
      : {};

  rooms.forEach((room) => {
    const rawRoomOrders = rawOrdersMap[room.id];
    const roomOrdersList = Array.isArray(rawRoomOrders)
      ? rawRoomOrders
      : rawRoomOrders && typeof rawRoomOrders === "object"
      ? Object.values(rawRoomOrders as Record<string, unknown>)
      : [];

    ordersByRoom[room.id] = roomOrdersList.map((o, idx) => {
      const orderObj = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
      const fromCoords = sanitizeLatLngLiteral(orderObj.fromCoords);
      const toCoords = sanitizeLatLngLiteral(orderObj.toCoords);
      return {
        id: String(orderObj.id || `ord_${room.id}_${idx}`),
        customerName: String(orderObj.customerName || orderObj.customer || "Zákazník"),
        customerPhone: String(orderObj.customerPhone || orderObj.phone || ""),
        from: String(orderObj.from || ""),
        to: String(orderObj.to || ""),
        ...(fromCoords ? { fromCoords } : {}),
        ...(toCoords ? { toCoords } : {}),
        distanceKm: Number(orderObj.distanceKm) || 0,
        durationMin: Number(orderObj.durationMin) || 0,
        assignedDriver: String(orderObj.assignedDriver || ""),
        status: normalizeOrderStatus(orderObj.status),
        note: String(orderObj.note || ""),
        createdAtLabel: String(orderObj.createdAtLabel || ""),
      };
    });
  });

  return {
    rooms,
    activeRoomId,
    members,
    loggedInIds: cleanSession.loggedInIds,
    activeMemberId: cleanSession.activeMemberId,
    soundEnabled: raw.soundEnabled !== false,
    ordersByRoom,
  };
}

export function sanitizeLatLngLiteral(raw: unknown): LatLngPoint | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lng = Number(obj.lng ?? obj.lon);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function sanitizeDriverLocation(raw: unknown): DriverLocation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const point = sanitizeLatLngLiteral(obj);
  if (!point) return undefined;

  const accuracyRaw = Number(obj.accuracy);
  const headingRaw = obj.heading === null || obj.heading === undefined ? null : Number(obj.heading);
  const speedRaw = obj.speed === null || obj.speed === undefined ? null : Number(obj.speed);
  const updatedAtRaw = Number(obj.updatedAt);

  return {
    lat: point.lat,
    lng: point.lng,
    ...(Number.isFinite(accuracyRaw) && accuracyRaw >= 0 ? { accuracy: Math.round(accuracyRaw) } : {}),
    heading: headingRaw !== null && Number.isFinite(headingRaw) ? headingRaw : null,
    speed: speedRaw !== null && Number.isFinite(speedRaw) ? speedRaw : null,
    updatedAt: Number.isFinite(updatedAtRaw) && updatedAtRaw > 0 ? updatedAtRaw : Date.now(),
    source: obj.source === "manual" ? "manual" : "gps",
  };
}

export function hasValidDriverLocation(
  location: DriverLocation | null | undefined
): location is DriverLocation {
  if (!location) return false;
  return (
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng) &&
    location.lat >= -90 &&
    location.lat <= 90 &&
    location.lng >= -180 &&
    location.lng <= 180
  );
}

export function formatLocationAgeLabel(updatedAt: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - updatedAt) / 1000));
  if (diffSec < 10) return "právě teď";
  if (diffSec < 60) return `před ${diffSec} s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `před ${diffMin} min`;
  return `před ${Math.floor(diffMin / 60)} h`;
}

export function buildOrderRoutePreview(order: TaxiOrder): RoutePreviewTarget {
  const originCoord = order.fromCoords || null;
  const destinationCoord = order.toCoords || null;
  return {
    id: `order:${order.id}`,
    source: "order",
    title: `${order.customerName}${order.assignedDriver ? ` · ${order.assignedDriver}` : ""}`,
    origin: originCoord || order.from,
    destination: destinationCoord || order.to,
    originLabel: order.from,
    destinationLabel: order.to,
    driverName: order.assignedDriver || undefined,
    orderId: order.id,
  };
}

export function buildSharedCloudState(stateObj: AppState): SharedCloudState {
  return {
    rooms: stateObj.rooms,
    activeRoomId: stateObj.activeRoomId,
    members: stateObj.members,
    soundEnabled: stateObj.soundEnabled,
    ordersByRoom: stateObj.ordersByRoom,
  };
}

export function sanitizePresenceMap(rawMap: unknown, now = Date.now()): PresenceMap {
  if (!rawMap || typeof rawMap !== "object") return {};
  const cleaned: PresenceMap = {};
  const source = rawMap as Record<string, unknown>;

  Object.keys(source).forEach((memberId) => {
    const entry = source[memberId];
    if (!entry || typeof entry !== "object") return;
    const raw = entry as Record<string, unknown>;
    const cleanId = String(raw.memberId || memberId || "").trim();
    const lastSeen = Number(raw.lastSeen || 0);
    if (!cleanId || !lastSeen || now - lastSeen > PRESENCE_MAX_AGE_MS) return;

    const cleanLocation = sanitizeDriverLocation(raw.location);
    const cleanEntry: PresenceEntry = {
      memberId: cleanId,
      deviceId: String(raw.deviceId || ""),
      name: String(raw.name || ""),
      status: normalizeDriverStatus(raw.status),
      roomId: String(raw.roomId || ""),
      roomName: String(raw.roomName || DEFAULT_ROOM_NAME),
      lastSeen,
      ...(cleanLocation ? { location: cleanLocation } : {}),
    };
    cleaned[cleanId] = cleanEntry;
  });

  return cleaned;
}

export function countOrdersInState(stateObj: Partial<AppState> | null | undefined): number {
  if (!stateObj || !stateObj.ordersByRoom) return 0;
  return Object.values(stateObj.ordersByRoom).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
}
