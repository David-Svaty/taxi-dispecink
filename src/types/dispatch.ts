export type DriverStatus = "free" | "busy" | "break";

export type OrderStatus = "new" | "assigned" | "enroute" | "done" | "cancelled";

export type MemberRole = "admin" | "driver";

export interface Member {
  id: string;
  name: string;
  role: MemberRole;
  status: DriverStatus;
}

export interface DriverLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  heading?: number | null;
  speed?: number | null;
  updatedAt: number;
  source: "gps" | "manual";
}

export type GpsTrackingStatus = "active" | "requesting" | "paused" | "denied" | "unavailable";

export interface OnlineMember extends Member {
  isLocal: boolean;
  isRemote: boolean;
  roomId: string;
  roomName: string;
  lastSeen: number;
  location?: DriverLocation | null;
}

export interface Room {
  id: string;
  name: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface TaxiOrder {
  id: string;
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
  createdAtLabel: string;
}

export interface AppState {
  rooms: Room[];
  activeRoomId: string;
  members: Member[];
  loggedInIds: string[];
  activeMemberId: string | null;
  soundEnabled: boolean;
  ordersByRoom: Record<string, TaxiOrder[]>;
}

export interface SharedCloudState {
  rooms: Room[];
  activeRoomId: string;
  members: Member[];
  soundEnabled: boolean;
  ordersByRoom: Record<string, TaxiOrder[]>;
}

export interface DeviceSession {
  loggedInIds: string[];
  activeMemberId: string | null;
}

export interface PresenceEntry {
  memberId: string;
  deviceId: string;
  name: string;
  status: DriverStatus;
  roomId: string;
  roomName: string;
  lastSeen: number;
  location?: DriverLocation;
}

export interface RoutePreviewTarget {
  id: string;
  source: "draft" | "order";
  title: string;
  origin: string | LatLngPoint;
  destination: string | LatLngPoint;
  originLabel: string;
  destinationLabel: string;
  driverName?: string;
  orderId?: string;
}

export interface ComputedRouteSummary {
  distanceKm: number;
  durationMin: number;
  distanceMeters: number;
  durationMillis: number;
  originCoords?: LatLngPoint | null;
  destinationCoords?: LatLngPoint | null;
}

export type PasswordEntry =
  | string
  | {
      hash: string;
      customChanged?: boolean;
    };

export type PasswordMap = Record<string, PasswordEntry>;
export type PhotoMap = Record<string, string>;
export type PresenceMap = Record<string, PresenceEntry>;

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface PlaceSuggestion {
  label: string;
  sub: string;
  lat: number;
  lon: number;
  source: string;
}

export type CloudSyncMode = "online" | "syncing" | "offline";

export type ToastType = "success" | "warning" | "error" | "info";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}
