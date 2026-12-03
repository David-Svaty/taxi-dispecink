import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { X } from "lucide-react";
import { PlacesLibraryBridge } from "./contexts/PlacesContext";
import type {
  AppState,
  CloudSyncMode,
  ComputedRouteSummary,
  DriverLocation,
  DriverStatus,
  GpsTrackingStatus,
  LatLngPoint,
  Member,
  OnlineMember,
  OrderStatus,
  PasswordMap,
  PhotoMap,
  PresenceEntry,
  PresenceMap,
  RoutePreviewTarget,
  TaxiOrder,
  ToastItem,
  ToastType,
} from "./types/dispatch";
import {
  ADMIN_NAME,
  DEFAULT_ROOM_NAME,
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_MAX_AGE_MS,
  buildOrderRoutePreview,
  buildSharedCloudState,
  computeSyncHash,
  countOrdersInState,
  createDefaultState,
  getInitialPasswordHash,
  hasValidDriverLocation,
  normalizeDiacritics,
  normalizeDriverStatus,
  normalizeOrderStatus,
  parseStateObject,
  reconcileSessionWithMembers,
  sanitizePresenceMap,
  verifyPasswordAgainstMap,
} from "./utils/dispatchLogic";
import {
  BROADCAST_CHANNEL_NAME,
  DEVICE_INSTANCE_ID,
  STORAGE_KEYS,
  copyTextToClipboard,
  fbDelete,
  fbGet,
  fbPut,
  loadDeviceSession,
  loadPasswordMapLocal,
  loadPhotoMapLocal,
  loadPresenceMapLocal,
  playDoubleChime,
  saveDeviceSession,
  savePasswordMapLocal,
  savePhotoMapLocal,
  savePresenceMapLocal,
} from "./services/firebaseSync";
import { LoginScreen } from "./components/LoginScreen";
import { TopBar } from "./components/TopBar";
import { DispatchMapPanel } from "./components/DispatchMapPanel";
import { FleetSidebar } from "./components/FleetSidebar";
import { OrderForm } from "./components/OrderForm";
import { OrdersBoard } from "./components/OrdersBoard";
import { AddMemberModal } from "./components/AddMemberModal";
import { AdminModal } from "./components/AdminModal";
import { SettingsModal } from "./components/SettingsModal";
import { ToastContainer } from "./components/ToastContainer";

const GPS_PREF_STORAGE_KEY = "taxi_dispatch_pro_v7_gps_enabled";

function loadInitialGpsPref(): boolean {
  try {
    const raw = localStorage.getItem(GPS_PREF_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function loadInitialAppState(): AppState {
  const fallback = createDefaultState();
  const deviceSession = loadDeviceSession();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.state);
    if (!raw) {
      const cleanSess = reconcileSessionWithMembers(deviceSession, fallback.members);
      return { ...fallback, ...cleanSess };
    }
    return parseStateObject(JSON.parse(raw), deviceSession);
  } catch {
    const cleanSess = reconcileSessionWithMembers(deviceSession, fallback.members);
    return { ...fallback, ...cleanSess };
  }
}

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => {
    const initial = loadInitialAppState();
    saveDeviceSession({
      loggedInIds: initial.loggedInIds,
      activeMemberId: initial.activeMemberId,
    });
    return initial;
  });
  const [passwordMap, setPasswordMap] = useState<PasswordMap>(() => loadPasswordMapLocal());
  const [photoMap, setPhotoMap] = useState<PhotoMap>(() => loadPhotoMapLocal());
  const [presenceMap, setPresenceMap] = useState<PresenceMap>(() =>
    sanitizePresenceMap(loadPresenceMapLocal())
  );
  const [cloudMode, setCloudMode] = useState<CloudSyncMode>("online");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [gpsEnabled, setGpsEnabled] = useState<boolean>(() => loadInitialGpsPref());
  const [gpsStatus, setGpsStatus] = useState<GpsTrackingStatus>(() =>
    typeof navigator !== "undefined" && "geolocation" in navigator ? "requesting" : "unavailable"
  );
  const [localLocation, setLocalLocation] = useState<DriverLocation | null>(null);
  const [focusedDriverId, setFocusedDriverId] = useState<string | null>(null);
  const [routePreview, setRoutePreview] = useState<RoutePreviewTarget | null>(null);
  const [computedDraftSummary, setComputedDraftSummary] = useState<{
    key: string;
    distanceKm: number;
    durationMin: number;
    originCoords?: LatLngPoint | null;
    destinationCoords?: LatLngPoint | null;
  } | null>(null);

  const [addMemberModalOpen, setAddMemberModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [mobileFleetOpen, setMobileFleetOpen] = useState(false);

  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const passwordMapRef = useRef(passwordMap);
  passwordMapRef.current = passwordMap;
  const photoMapRef = useRef(photoMap);
  photoMapRef.current = photoMap;
  const presenceMapRef = useRef(presenceMap);
  presenceMapRef.current = presenceMap;
  const gpsEnabledRef = useRef(gpsEnabled);
  gpsEnabledRef.current = gpsEnabled;
  const localLocationRef = useRef<DriverLocation | null>(localLocation);
  localLocationRef.current = localLocation;
  const lastGeoPublishRef = useRef(0);

  const lastRemoteStateSigRef = useRef("");
  const lastRemotePasswordsSigRef = useRef("");
  const lastRemotePhotosSigRef = useRef("");
  const lastRemotePresenceSigRef = useRef("");
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const initialDriverParam = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search || "");
      return params.get("driver") || params.get("ridic") || "";
    } catch {
      return "";
    }
  }, []);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const emitSync = useCallback((type: string, payload: Record<string, unknown> = {}) => {
    if (!broadcastRef.current) return;
    try {
      broadcastRef.current.postMessage({ type, payload, ts: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  const persistStateLocal = useCallback((nextState: AppState) => {
    saveDeviceSession({
      loggedInIds: nextState.loggedInIds,
      activeMemberId: nextState.activeMemberId,
    });
    try {
      localStorage.setItem(
        STORAGE_KEYS.state,
        JSON.stringify(buildSharedCloudState(nextState))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const saveState = useCallback(
    async (nextState: AppState, meta: Record<string, unknown> = {}, syncToCloud = true) => {
      appStateRef.current = nextState;
      setAppState(nextState);
      persistStateLocal(nextState);

      const sharedPayload = buildSharedCloudState(nextState);
      lastRemoteStateSigRef.current = JSON.stringify(sharedPayload);
      emitSync("state_updated", meta);

      if (syncToCloud) {
        try {
          setCloudMode("syncing");
          await fbPut("/state", sharedPayload);
          setCloudMode("online");
        } catch {
          setCloudMode("offline");
        }
      }
    },
    [emitSync, persistStateLocal]
  );

  const savePasswordMap = useCallback(
    async (nextMap: PasswordMap, syncToCloud = true) => {
      passwordMapRef.current = nextMap;
      setPasswordMap(nextMap);
      savePasswordMapLocal(nextMap);
      lastRemotePasswordsSigRef.current = JSON.stringify(nextMap);
      emitSync("passwords_updated");

      if (syncToCloud) {
        try {
          setCloudMode("syncing");
          await fbPut("/passwords", nextMap);
          setCloudMode("online");
        } catch {
          setCloudMode("offline");
        }
      }
    },
    [emitSync]
  );

  const savePhotoMap = useCallback(
    async (nextMap: PhotoMap, syncToCloud = true) => {
      photoMapRef.current = nextMap;
      setPhotoMap(nextMap);
      savePhotoMapLocal(nextMap);
      lastRemotePhotosSigRef.current = JSON.stringify(nextMap);
      emitSync("photos_updated");

      if (syncToCloud) {
        try {
          setCloudMode("syncing");
          await fbPut("/photos", nextMap);
          setCloudMode("online");
        } catch {
          setCloudMode("offline");
        }
      }
    },
    [emitSync]
  );

  const publishLocalPresenceToCloud = useCallback(
    async (targetState: AppState = appStateRef.current, memberIds: string[] | null = null) => {
      const ids = Array.isArray(memberIds) ? memberIds : targetState.loggedInIds;
      const now = Date.now();
      const activeRoom =
        targetState.rooms.find((r) => r.id === targetState.activeRoomId) || targetState.rooms[0];
      const roomName = activeRoom ? activeRoom.name : DEFAULT_ROOM_NAME;

      const nextPresence = sanitizePresenceMap(presenceMapRef.current, now);
      const localSet = new Set(targetState.loggedInIds);

      Object.keys(nextPresence).forEach((mId) => {
        const entry = nextPresence[mId];
        if (entry && entry.deviceId === DEVICE_INSTANCE_ID && !localSet.has(mId)) {
          delete nextPresence[mId];
        }
      });

      const updatedEntries: PresenceEntry[] = [];
      const activeLocation =
        gpsEnabledRef.current && hasValidDriverLocation(localLocationRef.current)
          ? localLocationRef.current
          : undefined;

      ids.forEach((mId) => {
        const m = targetState.members.find((x) => x.id === mId);
        if (!m) return;
        const entry: PresenceEntry = {
          memberId: m.id,
          deviceId: DEVICE_INSTANCE_ID,
          name: m.name,
          status: normalizeDriverStatus(m.status),
          roomId: targetState.activeRoomId,
          roomName,
          lastSeen: now,
          ...(activeLocation ? { location: activeLocation } : {}),
        };
        nextPresence[m.id] = entry;
        updatedEntries.push(entry);
      });

      presenceMapRef.current = nextPresence;
      setPresenceMap(nextPresence);
      savePresenceMapLocal(nextPresence);
      lastRemotePresenceSigRef.current = JSON.stringify(nextPresence);
      emitSync("presence_updated");

      if (updatedEntries.length === 0) return;

      try {
        await Promise.all(
          updatedEntries.map((entry) =>
            fbPut(`/presence/${encodeURIComponent(entry.memberId)}`, entry).catch(() => null)
          )
        );
      } catch {
        // Offline safe
      }
    },
    [emitSync]
  );

  const removeMembersPresenceFromCloud = useCallback(
    async (memberIds: string[]) => {
      if (!Array.isArray(memberIds) || memberIds.length === 0) return;
      const nextPresence = { ...presenceMapRef.current };
      memberIds.forEach((id) => {
        delete nextPresence[id];
      });
      presenceMapRef.current = nextPresence;
      setPresenceMap(nextPresence);
      savePresenceMapLocal(nextPresence);
      lastRemotePresenceSigRef.current = JSON.stringify(nextPresence);
      emitSync("presence_updated");

      await Promise.all(
        memberIds.map((id) =>
          fbDelete(`/presence/${encodeURIComponent(id)}`).catch(() => null)
        )
      );
    },
    [emitSync]
  );

  const refreshPasswordsFromCloud = useCallback(async (): Promise<PasswordMap> => {
    try {
      const remoteMap = await fbGet<Record<string, string>>("/passwords");
      setCloudMode("online");
      if (remoteMap && typeof remoteMap === "object") {
        const cleaned: PasswordMap = {};
        Object.keys(remoteMap).forEach((k) => {
          const val = remoteMap[k];
          if (typeof val === "string" && val.trim()) {
            cleaned[String(k).toLowerCase()] = val.trim();
          }
        });
        if (Object.keys(cleaned).length > 0) {
          passwordMapRef.current = cleaned;
          setPasswordMap(cleaned);
          savePasswordMapLocal(cleaned);
          lastRemotePasswordsSigRef.current = JSON.stringify(cleaned);
          return cleaned;
        }
      } else {
        await fbPut("/passwords", passwordMapRef.current);
        lastRemotePasswordsSigRef.current = JSON.stringify(passwordMapRef.current);
      }
    } catch {
      setCloudMode("offline");
    }
    return passwordMapRef.current;
  }, []);

  const syncFromCloud = useCallback(
    async (initialBootstrap = false) => {
      try {
        const [remoteState, remotePasswords, remotePhotos, remotePresence] = await Promise.all([
          fbGet("/state").catch(() => null),
          fbGet<Record<string, unknown>>("/passwords").catch(() => null),
          fbGet<PhotoMap>("/photos").catch(() => null),
          fbGet("/presence").catch(() => null),
        ]);

        setCloudMode("online");

        if (remotePasswords && typeof remotePasswords === "object") {
          const cleanedPwd: PasswordMap = {};
          Object.keys(remotePasswords).forEach((k) => {
            const val = remotePasswords[k];
            if (typeof val === "string" && val.trim()) {
              cleanedPwd[String(k).toLowerCase()] = val.trim();
            }
          });
          const pwdSig = JSON.stringify(cleanedPwd);
          if (Object.keys(cleanedPwd).length > 0 && pwdSig !== lastRemotePasswordsSigRef.current) {
            passwordMapRef.current = cleanedPwd;
            setPasswordMap(cleanedPwd);
            savePasswordMapLocal(cleanedPwd);
            lastRemotePasswordsSigRef.current = pwdSig;
          }
        } else if (initialBootstrap) {
          await savePasswordMap(passwordMapRef.current, true);
        }

        if (remotePhotos && typeof remotePhotos === "object") {
          const photoSig = JSON.stringify(remotePhotos);
          if (photoSig !== lastRemotePhotosSigRef.current) {
            photoMapRef.current = remotePhotos;
            setPhotoMap(remotePhotos);
            savePhotoMapLocal(remotePhotos);
            lastRemotePhotosSigRef.current = photoSig;
          }
        } else if (initialBootstrap && Object.keys(photoMapRef.current).length > 0) {
          await savePhotoMap(photoMapRef.current, true);
        }

        const cleanedPresence = sanitizePresenceMap(remotePresence);
        const currentState = appStateRef.current;
        const localSet = new Set(currentState.loggedInIds);
        Object.keys(presenceMapRef.current).forEach((mId) => {
          const existing = presenceMapRef.current[mId];
          if (existing && existing.deviceId === DEVICE_INSTANCE_ID && localSet.has(mId)) {
            cleanedPresence[mId] = existing;
          }
        });
        const presSig = JSON.stringify(cleanedPresence);
        if (presSig !== lastRemotePresenceSigRef.current) {
          presenceMapRef.current = cleanedPresence;
          setPresenceMap(cleanedPresence);
          savePresenceMapLocal(cleanedPresence);
          lastRemotePresenceSigRef.current = presSig;
        }

        if (remoteState && typeof remoteState === "object") {
          const parsedRemote = parseStateObject(remoteState, {
            loggedInIds: currentState.loggedInIds,
            activeMemberId: currentState.activeMemberId,
          });
          const remoteSig = JSON.stringify(buildSharedCloudState(parsedRemote));

          if (remoteSig !== lastRemoteStateSigRef.current) {
            const prevCount = countOrdersInState(currentState);
            const nextCount = countOrdersInState(parsedRemote);

            appStateRef.current = parsedRemote;
            setAppState(parsedRemote);
            persistStateLocal(parsedRemote);
            lastRemoteStateSigRef.current = remoteSig;

            if (!initialBootstrap && nextCount > prevCount && parsedRemote.loggedInIds.length > 0) {
              playDoubleChime(parsedRemote.soundEnabled);
              showToast("Dorazila nová zakázka ze živé synchronizace!", "warning");
            }
          }
        } else if (initialBootstrap) {
          await saveState(currentState, {}, true);
        }
      } catch {
        setCloudMode("offline");
      }
    },
    [persistStateLocal, savePasswordMap, savePhotoMap, saveState, showToast]
  );

  // Listen for Case A Google Maps quota exhaustion globally
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", onQuota);
    return () => window.removeEventListener("gmp-quota-exceeded", onQuota);
  }, []);

  // Live driver GPS location watch (explicit, revocable consent)
  const hasLoggedLocalDriver = appState.loggedInIds.length > 0;
  useEffect(() => {
    if (!hasLoggedLocalDriver) {
      localLocationRef.current = null;
      setLocalLocation(null);
      return;
    }

    if (!gpsEnabled) {
      localLocationRef.current = null;
      setLocalLocation(null);
      setGpsStatus("paused");
      publishLocalPresenceToCloud(appStateRef.current);
      return;
    }

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unavailable");
      return;
    }

    if (!hasValidDriverLocation(localLocationRef.current)) {
      setGpsStatus("requesting");
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLoc: DriverLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : undefined,
          heading:
            pos.coords.heading !== null && Number.isFinite(pos.coords.heading)
              ? pos.coords.heading
              : null,
          speed:
            pos.coords.speed !== null && Number.isFinite(pos.coords.speed)
              ? pos.coords.speed
              : null,
          updatedAt: Date.now(),
          source: "gps",
        };
        localLocationRef.current = nextLoc;
        setLocalLocation(nextLoc);
        setGpsStatus("active");

        const now = Date.now();
        if (now - lastGeoPublishRef.current >= 2000) {
          lastGeoPublishRef.current = now;
          publishLocalPresenceToCloud(appStateRef.current);
        }
      },
      (err) => {
        if (err.code === 1) {
          localLocationRef.current = null;
          setLocalLocation(null);
          setGpsStatus("denied");
        } else if (!hasValidDriverLocation(localLocationRef.current)) {
          setGpsStatus("unavailable");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 8000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [hasLoggedLocalDriver, gpsEnabled, publishLocalPresenceToCloud]);

  // Sync intervals, BroadcastChannel, storage listener, and visibility listener
  useEffect(() => {
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(BROADCAST_CHANNEL_NAME)
        : null;
    broadcastRef.current = channel;

    if (channel) {
      channel.onmessage = (ev) => {
        const msg = (ev.data || {}) as { type?: string; payload?: { newOrderAdded?: boolean } };
        if (msg.type === "state_updated") {
          const loaded = loadInitialAppState();
          appStateRef.current = loaded;
          setAppState(loaded);
          if (msg.payload?.newOrderAdded && loaded.loggedInIds.length > 0) {
            playDoubleChime(loaded.soundEnabled);
            showToast("Dorazila nová zakázka ze živé synchronizace!", "warning");
          }
        } else if (msg.type === "photos_updated") {
          const loaded = loadPhotoMapLocal();
          photoMapRef.current = loaded;
          setPhotoMap(loaded);
        } else if (msg.type === "passwords_updated") {
          const loaded = loadPasswordMapLocal();
          passwordMapRef.current = loaded;
          setPasswordMap(loaded);
        } else if (msg.type === "presence_updated") {
          const loaded = sanitizePresenceMap(loadPresenceMapLocal());
          presenceMapRef.current = loaded;
          setPresenceMap(loaded);
        }
      };
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEYS.state) {
        const loaded = loadInitialAppState();
        appStateRef.current = loaded;
        setAppState(loaded);
      } else if (ev.key === STORAGE_KEYS.photos) {
        const loaded = loadPhotoMapLocal();
        photoMapRef.current = loaded;
        setPhotoMap(loaded);
      } else if (ev.key === STORAGE_KEYS.passwords) {
        const loaded = loadPasswordMapLocal();
        passwordMapRef.current = loaded;
        setPasswordMap(loaded);
      } else if (ev.key === STORAGE_KEYS.presence) {
        const loaded = sanitizePresenceMap(loadPresenceMapLocal());
        presenceMapRef.current = loaded;
        setPresenceMap(loaded);
      }
    };
    window.addEventListener("storage", onStorage);

    const onVisibility = () => {
      if (!document.hidden) {
        if (appStateRef.current.loggedInIds.length > 0) {
          publishLocalPresenceToCloud(appStateRef.current);
        }
        syncFromCloud(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    if (appStateRef.current.loggedInIds.length > 0) {
      publishLocalPresenceToCloud(appStateRef.current);
    }
    syncFromCloud(true);

    const heartbeatId = setInterval(() => {
      if (appStateRef.current.loggedInIds.length > 0 && !document.hidden) {
        publishLocalPresenceToCloud(appStateRef.current);
      }
    }, PRESENCE_HEARTBEAT_MS);

    const pollId = setInterval(() => {
      syncFromCloud(false);
    }, 2000);

    return () => {
      clearInterval(heartbeatId);
      clearInterval(pollId);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel) {
        channel.close();
        broadcastRef.current = null;
      }
    };
  }, [publishLocalPresenceToCloud, showToast, syncFromCloud]);

  // Derived selectors
  const loggedMembers = useMemo(() => {
    const set = new Set(appState.loggedInIds);
    return appState.members.filter((m) => set.has(m.id));
  }, [appState.loggedInIds, appState.members]);

  const activeMember = useMemo(() => {
    if (loggedMembers.length === 0) return null;
    return loggedMembers.find((m) => m.id === appState.activeMemberId) || loggedMembers[0];
  }, [loggedMembers, appState.activeMemberId]);

  const isAdmin = useMemo(() => {
    return Boolean(
      (activeMember && activeMember.name === ADMIN_NAME) ||
        loggedMembers.some((m) => m.name === ADMIN_NAME)
    );
  }, [activeMember, loggedMembers]);

  const activeRoom = useMemo(() => {
    return appState.rooms.find((r) => r.id === appState.activeRoomId) || appState.rooms[0] || null;
  }, [appState.rooms, appState.activeRoomId]);

  const activeOrders = useMemo(() => {
    return appState.ordersByRoom[appState.activeRoomId] || [];
  }, [appState.ordersByRoom, appState.activeRoomId]);

  const onlineMembers: OnlineMember[] = useMemo(() => {
    const now = Date.now();
    const activeRoomName = activeRoom ? activeRoom.name : DEFAULT_ROOM_NAME;
    const localSet = new Set(appState.loggedInIds);
    const map = new Map<string, OnlineMember>();
    const activeLocalLoc =
      gpsEnabled && hasValidDriverLocation(localLocation) ? localLocation : null;

    appState.members.forEach((m) => {
      if (localSet.has(m.id)) {
        map.set(m.id, {
          ...m,
          status: normalizeDriverStatus(m.status),
          isLocal: true,
          isRemote: false,
          roomId: appState.activeRoomId,
          roomName: activeRoomName,
          lastSeen: now,
          location: activeLocalLoc,
        });
      }
    });

    const cleanedPresence = sanitizePresenceMap(presenceMap, now);
    Object.values(cleanedPresence).forEach((p) => {
      if (now - p.lastSeen > PRESENCE_MAX_AGE_MS) return;
      const member = appState.members.find((m) => m.id === p.memberId);
      if (!member) return;

      const existing = map.get(member.id);
      if (existing) {
        existing.isRemote =
          p.deviceId && p.deviceId !== DEVICE_INSTANCE_ID ? true : existing.isRemote;
        if (!existing.isLocal) {
          existing.roomId = p.roomId || existing.roomId;
          existing.roomName = p.roomName || existing.roomName;
          existing.status = normalizeDriverStatus(p.status || member.status);
        }
        if (!existing.location && hasValidDriverLocation(p.location)) {
          existing.location = p.location;
        }
        existing.lastSeen = Math.max(existing.lastSeen, p.lastSeen);
      } else {
        map.set(member.id, {
          ...member,
          status: normalizeDriverStatus(p.status || member.status),
          isLocal: false,
          isRemote: true,
          roomId: p.roomId || "",
          roomName: p.roomName || DEFAULT_ROOM_NAME,
          lastSeen: p.lastSeen,
          location: hasValidDriverLocation(p.location) ? p.location : null,
        });
      }
    });

    return Array.from(map.values());
  }, [
    appState.members,
    appState.loggedInIds,
    appState.activeRoomId,
    activeRoom,
    presenceMap,
    gpsEnabled,
    localLocation,
  ]);

  // Action handlers
  const handleLogin = useCallback(
    async (driverName: string, password: string): Promise<string | null> => {
      const freshPasswords = await refreshPasswordsFromCloud();
      const norm = normalizeDiacritics(driverName);
      const member = appStateRef.current.members.find(
        (m) => normalizeDiacritics(m.name) === norm
      );
      if (!member) {
        return "Zadané jméno nebylo nalezeno.";
      }

      const check = verifyPasswordAgainstMap(freshPasswords, member.name, password);
      if (!check.valid) {
        return `Nesprávné heslo pro uživatele ${member.name}.`;
      }

      if (check.upgradedHash) {
        await savePasswordMap(
          { ...freshPasswords, [member.name.toLowerCase()]: check.upgradedHash },
          true
        );
      }

      const prev = appStateRef.current;
      const nextLoggedIds = prev.loggedInIds.includes(member.id)
        ? prev.loggedInIds
        : [...prev.loggedInIds, member.id];

      const nextState: AppState = {
        ...prev,
        loggedInIds: nextLoggedIds,
        activeMemberId: member.id,
      };

      await saveState(nextState, {}, false);
      await publishLocalPresenceToCloud(nextState);
      await syncFromCloud(false);
      window.scrollTo({ top: 0, behavior: "auto" });
      showToast(`Přihlášen jako ${member.name}`, "success");
      return null;
    },
    [publishLocalPresenceToCloud, refreshPasswordsFromCloud, savePasswordMap, saveState, showToast, syncFromCloud]
  );

  const handleCopyInvite = useCallback(
    async (driverName: string): Promise<boolean> => {
      const cleanName = String(driverName || "").trim();
      if (!cleanName) {
        showToast("Vyberte nebo zadejte jméno řidiče pro pozvánku.", "warning");
        return false;
      }
      const matched = appStateRef.current.members.find(
        (m) => normalizeDiacritics(m.name) === normalizeDiacritics(cleanName)
      );
      const finalDriverName = matched ? matched.name : cleanName;
      const roomName = activeRoom ? activeRoom.name : DEFAULT_ROOM_NAME;

      let inviteUrl = window.location.href;
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("driver", finalDriverName);
        inviteUrl = u.toString();
      } catch {
        inviteUrl = window.location.href;
      }

      const inviteText =
        `Pozvánka do TAXI DISPEČINK PRO (${roomName})\n` +
        `Přihlášení přes řidiče: ${finalDriverName}\n` +
        `Odkaz: ${inviteUrl}`;

      const copied = await copyTextToClipboard(inviteText);
      if (copied) {
        showToast(`Zkopírována pozvánka přes řidiče: ${finalDriverName}`, "success");
      } else {
        showToast("Nepodařilo se zkopírovat pozvánku do schránky.", "error");
      }
      return copied;
    },
    [activeRoom, showToast]
  );

  const handleSetDriverStatus = useCallback(
    async (memberId: string, nextStatus: DriverStatus) => {
      const prev = appStateRef.current;
      const normalized = normalizeDriverStatus(nextStatus);
      const nextMembers = prev.members.map((m) =>
        m.id === memberId ? { ...m, status: normalized } : m
      );
      const nextState: AppState = { ...prev, members: nextMembers };

      if (presenceMapRef.current[memberId]) {
        const updatedPresence = {
          ...presenceMapRef.current,
          [memberId]: {
            ...presenceMapRef.current[memberId],
            status: normalized,
            lastSeen: Date.now(),
          },
        };
        presenceMapRef.current = updatedPresence;
        setPresenceMap(updatedPresence);
      }

      await saveState(nextState, {}, true);
      if (nextState.loggedInIds.includes(memberId)) {
        await publishLocalPresenceToCloud(nextState, [memberId]);
      }
    },
    [publishLocalPresenceToCloud, saveState]
  );

  const handleSwitchMember = useCallback(
    async (memberId: string) => {
      const prev = appStateRef.current;
      const nextState: AppState = { ...prev, activeMemberId: memberId };
      await saveState(nextState, {}, false);
      const m = nextState.members.find((x) => x.id === memberId);
      if (m) showToast(`Přepnuto na profil: ${m.name}`, "info");
    },
    [saveState, showToast]
  );

  const handleLogoutMember = useCallback(
    async (memberId: string) => {
      const prev = appStateRef.current;
      const target = prev.members.find((x) => x.id === memberId);
      const nextLogged = prev.loggedInIds.filter((id) => id !== memberId);
      const nextActive =
        prev.activeMemberId === memberId ? nextLogged[0] || null : prev.activeMemberId;

      const nextState: AppState = {
        ...prev,
        loggedInIds: nextLogged,
        activeMemberId: nextActive,
      };
      await saveState(nextState, {}, false);
      await removeMembersPresenceFromCloud([memberId]);
      if (target) showToast(`${target.name} byl odhlášen.`, "info");
    },
    [removeMembersPresenceFromCloud, saveState, showToast]
  );

  const handleLogoutAll = useCallback(async () => {
    const prev = appStateRef.current;
    const idsToRemove = [...prev.loggedInIds];
    const nextState: AppState = {
      ...prev,
      loggedInIds: [],
      activeMemberId: null,
    };
    await saveState(nextState, {}, false);
    await removeMembersPresenceFromCloud(idsToRemove);
    window.scrollTo({ top: 0, behavior: "auto" });
    showToast("Směna byla odhlášena.", "info");
  }, [removeMembersPresenceFromCloud, saveState, showToast]);

  const handleChangeRoom = useCallback(
    async (roomId: string) => {
      const prev = appStateRef.current;
      const nextState: AppState = { ...prev, activeRoomId: roomId };
      await saveState(nextState, {}, true);
      await publishLocalPresenceToCloud(nextState);
      const room = nextState.rooms.find((r) => r.id === roomId);
      if (room) showToast(`Místnost: ${room.name}`, "info");
    },
    [publishLocalPresenceToCloud, saveState, showToast]
  );

  const handleToggleSound = useCallback(
    async (explicitValue?: boolean) => {
      const prev = appStateRef.current;
      const nextEnabled =
        typeof explicitValue === "boolean" ? explicitValue : !prev.soundEnabled;
      const nextState: AppState = { ...prev, soundEnabled: nextEnabled };
      await saveState(nextState, {}, true);
      if (nextEnabled) {
        playDoubleChime(true);
      }
      showToast(
        nextEnabled ? "Zvukové upozornění zapnuto." : "Zvukové upozornění ztlumeno.",
        "info"
      );
    },
    [saveState, showToast]
  );

  const handleToggleGps = useCallback(() => {
    const next = !gpsEnabledRef.current;
    gpsEnabledRef.current = next;
    setGpsEnabled(next);
    try {
      localStorage.setItem(GPS_PREF_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    showToast(
      next
        ? "Sdílení reálné GPS polohy řidiče zapnuto."
        : "Sdílení GPS polohy bylo pozastaveno.",
      "info"
    );
  }, [showToast]);

  const handleFocusDriverOnMap = useCallback((memberId: string | null) => {
    setFocusedDriverId(memberId);
    if (memberId) {
      const mapEl = document.querySelector('[data-testid="dispatch-map-panel"]');
      mapEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, []);

  const handlePreviewDraftRoute = useCallback(
    (draft: {
      from: string;
      to: string;
      fromCoords: LatLngPoint | null;
      toCoords: LatLngPoint | null;
    }) => {
      setRoutePreview({
        id: `draft:${draft.from}->${draft.to}`,
        source: "draft",
        title: "Plánovaná zakázka",
        origin: draft.fromCoords || draft.from,
        destination: draft.toCoords || draft.to,
        originLabel: draft.from,
        destinationLabel: draft.to,
      });
    },
    []
  );

  const handlePreviewOrderRoute = useCallback((order: TaxiOrder) => {
    setRoutePreview(buildOrderRoutePreview(order));
    const mapEl = document.querySelector('[data-testid="dispatch-map-panel"]');
    mapEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  const handleRouteComputed = useCallback(
    (target: RoutePreviewTarget, summary: ComputedRouteSummary) => {
      if (target.source === "draft") {
        setComputedDraftSummary({
          key: `${target.originLabel}->${target.destinationLabel}`,
          distanceKm: summary.distanceKm,
          durationMin: summary.durationMin,
          originCoords: summary.originCoords ?? null,
          destinationCoords: summary.destinationCoords ?? null,
        });
      }
    },
    []
  );

  const handleCreateOrder = useCallback(
    async (payload: {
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
    }) => {
      const prev = appStateRef.current;
      const roomId = prev.activeRoomId;
      const prevOrders = prev.ordersByRoom[roomId] || [];
      const nowTime = new Date().toLocaleTimeString("cs-CZ", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const newOrder: TaxiOrder = {
        id: "ord_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        from: payload.from,
        to: payload.to,
        ...(payload.fromCoords ? { fromCoords: payload.fromCoords } : {}),
        ...(payload.toCoords ? { toCoords: payload.toCoords } : {}),
        distanceKm: payload.distanceKm,
        durationMin: payload.durationMin,
        assignedDriver: payload.assignedDriver,
        status:
          payload.assignedDriver && payload.status === "new"
            ? "assigned"
            : normalizeOrderStatus(payload.status),
        note: payload.note,
        createdAtLabel: nowTime,
      };

      const nextState: AppState = {
        ...prev,
        ordersByRoom: {
          ...prev.ordersByRoom,
          [roomId]: [newOrder, ...prevOrders],
        },
      };

      await saveState(nextState, { newOrderAdded: true }, true);
      setRoutePreview(buildOrderRoutePreview(newOrder));
      playDoubleChime(nextState.soundEnabled);
      showToast(
        `Nová zakázka: ${payload.customerName} (${payload.from} → ${payload.to})`,
        "success"
      );
    },
    [saveState, showToast]
  );

  const handleUpdateOrderDriver = useCallback(
    async (orderId: string, driverName: string) => {
      const prev = appStateRef.current;
      const roomId = prev.activeRoomId;
      const list = prev.ordersByRoom[roomId] || [];
      const nextList = list.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          assignedDriver: driverName,
          status: driverName && o.status === "new" ? "assigned" : o.status,
        };
      });
      await saveState(
        { ...prev, ordersByRoom: { ...prev.ordersByRoom, [roomId]: nextList } },
        {},
        true
      );
    },
    [saveState]
  );

  const handleUpdateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const prev = appStateRef.current;
      const roomId = prev.activeRoomId;
      const list = prev.ordersByRoom[roomId] || [];
      const nextList = list.map((o) =>
        o.id === orderId ? { ...o, status: normalizeOrderStatus(status) } : o
      );
      await saveState(
        { ...prev, ordersByRoom: { ...prev.ordersByRoom, [roomId]: nextList } },
        {},
        true
      );
    },
    [saveState]
  );

  const handleDeleteOrder = useCallback(
    async (orderId: string) => {
      const prev = appStateRef.current;
      const roomId = prev.activeRoomId;
      const list = prev.ordersByRoom[roomId] || [];
      await saveState(
        {
          ...prev,
          ordersByRoom: {
            ...prev.ordersByRoom,
            [roomId]: list.filter((o) => o.id !== orderId),
          },
        },
        {},
        true
      );
      showToast("Zakázka byla odstraněna.", "info");
    },
    [saveState, showToast]
  );

  // Admin handlers
  const handleAdminAddMember = useCallback(
    async (name: string, customPwd: string, autoLogin: boolean): Promise<string | null> => {
      if (!name) return "Zadejte jméno nového řidiče.";
      const prev = appStateRef.current;
      if (prev.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
        return `Člen se jménem „${name}“ již existuje.`;
      }
      if (customPwd && customPwd.length < 4) {
        return "Vlastní heslo musí mít alespoň 4 znaky (nebo nechte prázdné pro výchozí heslo).";
      }

      const newId = "driver_" + Date.now();
      const newMember: Member = {
        id: newId,
        name,
        role: "driver",
        status: "free",
      };

      const nextPwdMap: PasswordMap = {
        ...passwordMapRef.current,
        [name.toLowerCase()]: customPwd
          ? computeSyncHash(customPwd)
          : getInitialPasswordHash(),
      };
      await savePasswordMap(nextPwdMap, true);

      const nextState: AppState = {
        ...prev,
        members: [...prev.members, newMember],
        loggedInIds: autoLogin ? [...prev.loggedInIds, newId] : prev.loggedInIds,
        activeMemberId: autoLogin ? newId : prev.activeMemberId,
      };
      await saveState(nextState, {}, true);
      if (autoLogin) {
        await publishLocalPresenceToCloud(nextState);
      }
      showToast(`Řidič ${name} byl přidán do týmu.`, "success");
      return null;
    },
    [publishLocalPresenceToCloud, savePasswordMap, saveState, showToast]
  );

  const handleAdminResetPassword = useCallback(
    async (name: string) => {
      const nextPwdMap: PasswordMap = {
        ...passwordMapRef.current,
        [name.toLowerCase()]: getInitialPasswordHash(),
      };
      await savePasswordMap(nextPwdMap, true);
      showToast(`Heslo pro ${name} bylo obnoveno na výchozí hodnotu.`, "success");
    },
    [savePasswordMap, showToast]
  );

  const handleAdminRemoveMember = useCallback(
    async (memberId: string) => {
      const prev = appStateRef.current;
      const target = prev.members.find((x) => x.id === memberId);
      if (!target || target.name === ADMIN_NAME) return;

      const nextLogged = prev.loggedInIds.filter((id) => id !== memberId);
      const nextActive =
        prev.activeMemberId === memberId ? nextLogged[0] || null : prev.activeMemberId;

      const nextState: AppState = {
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
        loggedInIds: nextLogged,
        activeMemberId: nextActive,
      };
      await saveState(nextState, {}, true);
      await removeMembersPresenceFromCloud([memberId]);
      showToast(`Řidič ${target.name} byl odebrán.`, "info");
    },
    [removeMembersPresenceFromCloud, saveState, showToast]
  );

  const handleAdminCreateRoom = useCallback(
    async (roomName: string) => {
      const prev = appStateRef.current;
      const newId = "room_" + Date.now();
      const nextState: AppState = {
        ...prev,
        rooms: [...prev.rooms, { id: newId, name: roomName }],
        ordersByRoom: { ...prev.ordersByRoom, [newId]: [] },
        activeRoomId: newId,
      };
      await saveState(nextState, {}, true);
      await publishLocalPresenceToCloud(nextState);
      showToast(`Vytvořena nová místnost „${roomName}“.`, "success");
    },
    [publishLocalPresenceToCloud, saveState, showToast]
  );

  const handleAdminRenameRoom = useCallback(
    async (roomId: string, newName: string) => {
      if (!newName) {
        showToast("Název místnosti nesmí být prázdný.", "error");
        return;
      }
      const prev = appStateRef.current;
      const nextState: AppState = {
        ...prev,
        rooms: prev.rooms.map((r) => (r.id === roomId ? { ...r, name: newName } : r)),
      };
      await saveState(nextState, {}, true);
      await publishLocalPresenceToCloud(nextState);
      showToast(`Místnost přejmenována na „${newName}“.`, "success");
    },
    [publishLocalPresenceToCloud, saveState, showToast]
  );

  const handleAdminDeleteRoom = useCallback(
    async (roomId: string) => {
      const prev = appStateRef.current;
      if (prev.rooms.length <= 1 || prev.rooms[0].id === roomId) {
        showToast("Hlavní místnost nelze smazat.", "warning");
        return;
      }
      const nextRooms = prev.rooms.filter((r) => r.id !== roomId);
      const nextOrders = { ...prev.ordersByRoom };
      delete nextOrders[roomId];

      const nextState: AppState = {
        ...prev,
        rooms: nextRooms,
        ordersByRoom: nextOrders,
        activeRoomId: prev.activeRoomId === roomId ? nextRooms[0].id : prev.activeRoomId,
      };
      await saveState(nextState, {}, true);
      await publishLocalPresenceToCloud(nextState);
      showToast("Místnost byla smazána.", "info");
    },
    [publishLocalPresenceToCloud, saveState, showToast]
  );

  // Settings handlers
  const handleSavePhoto = useCallback(
    async (memberId: string, dataUrl: string) => {
      const nextMap = { ...photoMapRef.current };
      if (dataUrl) {
        nextMap[memberId] = dataUrl;
      } else {
        delete nextMap[memberId];
      }
      await savePhotoMap(nextMap, true);
      const m = appStateRef.current.members.find((x) => x.id === memberId);
      showToast(`Profilová fotka pro ${m ? m.name : "uživatele"} byla uložena.`, "success");
    },
    [savePhotoMap, showToast]
  );

  const handleChangePassword = useCallback(
    async (
      userName: string,
      currentPwd: string,
      newPwd: string,
      confirmPwd: string
    ): Promise<{ ok: boolean; message: string }> => {
      const freshPasswords = await refreshPasswordsFromCloud();
      const check = verifyPasswordAgainstMap(freshPasswords, userName, currentPwd);
      if (!check.valid) {
        return { ok: false, message: "Aktuální heslo není správné." };
      }
      if (newPwd.trim().length < 4) {
        return { ok: false, message: "Nové heslo musí mít alespoň 4 znaky." };
      }
      if (newPwd.trim() !== confirmPwd.trim()) {
        return { ok: false, message: "Nové heslo a jeho potvrzení se neshodují." };
      }

      const nextPwdMap: PasswordMap = {
        ...freshPasswords,
        [userName.toLowerCase()]: computeSyncHash(newPwd.trim()),
      };
      await savePasswordMap(nextPwdMap, true);
      showToast(`Heslo pro ${userName} uloženo a synchronizováno.`, "success");
      return {
        ok: true,
        message: `Heslo pro ${userName} bylo úspěšně změněno na všech zařízeních.`,
      };
    },
    [refreshPasswordsFromCloud, savePasswordMap, showToast]
  );

  const handleExportJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      state: buildSharedCloudState(appStateRef.current),
      photos: photoMapRef.current,
      passwords: passwordMapRef.current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taxi-dispecink-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Záloha JSON byla stažena.", "success");
  }, [showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const raw = JSON.parse(text) as {
          state?: unknown;
          photos?: PhotoMap;
          passwords?: PasswordMap;
        };
        const nextState = parseStateObject(raw?.state || raw, {
          loggedInIds: appStateRef.current.loggedInIds,
          activeMemberId: appStateRef.current.activeMemberId,
        });
        await saveState(nextState, {}, true);
        if (raw?.photos && typeof raw.photos === "object") {
          await savePhotoMap(raw.photos, true);
        }
        if (raw?.passwords && typeof raw.passwords === "object") {
          await savePasswordMap(raw.passwords, true);
        }
        showToast("Záloha JSON byla úspěšně načtena.", "success");
      } catch {
        showToast("Soubor JSON není platnou zálohou.", "error");
      }
    },
    [savePasswordMap, savePhotoMap, saveState, showToast]
  );

  // Metric summaries
  const activeOrdersCount = useMemo(
    () => activeOrders.filter((o) => ["new", "assigned", "enroute"].includes(o.status)).length,
    [activeOrders]
  );
  const freeDriversCount = useMemo(
    () => onlineMembers.filter((m) => m.status === "free").length,
    [onlineMembers]
  );

  // Render LoginScreen when no local driver is signed in
  if (loggedMembers.length === 0) {
    return (
      <>
        <LoginScreen
          members={appState.members}
          onlineMembers={onlineMembers}
          photoMap={photoMap}
          cloudMode={cloudMode}
          activeRoomName={activeRoom?.name || DEFAULT_ROOM_NAME}
          initialDriverName={initialDriverParam}
          onLogin={handleLogin}
          onCopyInvite={handleCopyInvite}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

  const workspaceContent = (
    <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* Clean single-elevation operational telemetry strip */}
        <section
          aria-label="Přehled provozu"
          className="rounded-2xl border border-white/[0.08] bg-[#11141A] px-5 py-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 items-center">
            <div className="sm:border-r sm:border-white/[0.07] sm:pr-4">
              <p className="text-xs font-medium text-slate-400">Zakázky v místnosti</p>
              <p
                data-testid="metric-orders-count"
                className="font-mono tabular-nums text-2xl font-bold text-slate-100 mt-0.5"
              >
                {activeOrders.length}
              </p>
            </div>

            <div className="sm:border-r sm:border-white/[0.07] sm:pr-4">
              <p className="text-xs font-medium text-slate-400">Aktivní jízdy</p>
              <p
                data-testid="metric-active-orders-count"
                className="font-mono tabular-nums text-2xl font-bold text-amber-400 mt-0.5"
              >
                {activeOrdersCount}
              </p>
            </div>

            <div className="sm:border-r sm:border-white/[0.07] sm:pr-4">
              <p className="text-xs font-medium text-slate-400">Přihlášení řidiči</p>
              <p
                data-testid="metric-online-drivers-count"
                className="font-mono tabular-nums text-2xl font-bold text-sky-400 mt-0.5"
              >
                {onlineMembers.length}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400">Volní k dispozici</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-emerald-400 mt-0.5">
                {freeDriversCount}
              </p>
            </div>
          </div>

          {/* Mobile room switcher */}
          <div className="sm:hidden mt-3 pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
            <label htmlFor="mobileRoomSelect" className="text-xs font-semibold text-slate-400">
              Místnost:
            </label>
            <select
              id="mobileRoomSelect"
              value={appState.activeRoomId}
              onChange={(e) => handleChangeRoom(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0D1015] px-2.5 py-1.5 text-xs font-semibold text-slate-100"
            >
              {appState.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Live Google Map: Fleet driver positions & origin->destination ride preview */}
        <DispatchMapPanel
          onlineMembers={onlineMembers}
          activeMember={activeMember}
          photoMap={photoMap}
          routePreview={routePreview}
          focusedDriverId={focusedDriverId}
          gpsStatus={gpsStatus}
          gpsEnabled={gpsEnabled}
          onToggleGps={handleToggleGps}
          onFocusDriver={handleFocusDriverOnMap}
          onClearRoutePreview={() => setRoutePreview(null)}
          onRouteComputed={handleRouteComputed}
        />

        {/* Main 3-column command workspace on xl (Fleet + OrderForm + OrdersBoard) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="hidden xl:block xl:col-span-3">
            <FleetSidebar
              onlineMembers={onlineMembers}
              activeMember={activeMember}
              photoMap={photoMap}
              focusedDriverId={focusedDriverId}
              gpsEnabled={gpsEnabled}
              gpsStatus={gpsStatus}
              onSetStatus={handleSetDriverStatus}
              onSwitchMember={handleSwitchMember}
              onLogoutMember={handleLogoutMember}
              onInviteMember={handleCopyInvite}
              onOpenAddMember={() => setAddMemberModalOpen(true)}
              onFocusDriver={handleFocusDriverOnMap}
              onToggleGps={handleToggleGps}
            />
          </div>

          <div className="lg:col-span-5 xl:col-span-4 space-y-5">
            <OrderForm
              onlineMembers={onlineMembers}
              computedDraftSummary={computedDraftSummary}
              onPreviewDraftRoute={handlePreviewDraftRoute}
              onCreateOrder={handleCreateOrder}
            />
          </div>

          <div className="lg:col-span-7 xl:col-span-5 space-y-5">
            <OrdersBoard
              orders={activeOrders}
              onlineMembers={onlineMembers}
              activePreviewOrderId={routePreview?.orderId || null}
              onPreviewOrderRoute={handlePreviewOrderRoute}
              onUpdateOrderDriver={handleUpdateOrderDriver}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onDeleteOrder={handleDeleteOrder}
            />

            {/* Below xl, render FleetSidebar inline below OrdersBoard */}
            <div className="xl:hidden">
              <FleetSidebar
                onlineMembers={onlineMembers}
                activeMember={activeMember}
                photoMap={photoMap}
                focusedDriverId={focusedDriverId}
                gpsEnabled={gpsEnabled}
                gpsStatus={gpsStatus}
                onSetStatus={handleSetDriverStatus}
                onSwitchMember={handleSwitchMember}
                onLogoutMember={handleLogoutMember}
                onInviteMember={handleCopyInvite}
                onOpenAddMember={() => setAddMemberModalOpen(true)}
                onFocusDriver={handleFocusDriverOnMap}
                onToggleGps={handleToggleGps}
              />
            </div>
          </div>
        </div>
      </main>
  );

  return (
    <div className="min-h-screen bg-[#090B0E] text-slate-100 flex flex-col">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{" "}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{" "}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopBar
        rooms={appState.rooms}
        activeRoomId={appState.activeRoomId}
        activeMember={activeMember}
        photoMap={photoMap}
        isAdmin={isAdmin}
        soundEnabled={appState.soundEnabled}
        cloudMode={cloudMode}
        onlineCount={onlineMembers.length}
        onChangeRoom={handleChangeRoom}
        onToggleSound={() => handleToggleSound()}
        onOpenAddMember={() => setAddMemberModalOpen(true)}
        onOpenAdmin={() => {
          if (!isAdmin) {
            showToast("Správu týmu a místností má pouze hlavní správce.", "warning");
            return;
          }
          setAdminModalOpen(true);
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onLogoutAll={handleLogoutAll}
        onToggleMobileFleet={() => setMobileFleetOpen(true)}
      />

      {mapsApiKey ? (
        <APIProvider
          apiKey={mapsApiKey}
          language="cs"
          region="CZ"
          libraries={["marker", "routes", "places"]}
        >
          <PlacesLibraryBridge>{workspaceContent}</PlacesLibraryBridge>
        </APIProvider>
      ) : (
        workspaceContent
      )}

      {/* Mobile slide-over fleet drawer */}
      {mobileFleetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Přihlášení řidiči"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm xl:hidden flex justify-start"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileFleetOpen(false);
          }}
        >
          <div className="w-full max-w-sm bg-[#090B0E] h-full overflow-y-auto p-4 border-r border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-100">Flotila a řidiči</span>
              <button
                type="button"
                onClick={() => setMobileFleetOpen(false)}
                aria-label="Zavřít panel řidičů"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <FleetSidebar
              onlineMembers={onlineMembers}
              activeMember={activeMember}
              photoMap={photoMap}
              focusedDriverId={focusedDriverId}
              gpsEnabled={gpsEnabled}
              gpsStatus={gpsStatus}
              onSetStatus={handleSetDriverStatus}
              onSwitchMember={handleSwitchMember}
              onLogoutMember={handleLogoutMember}
              onInviteMember={handleCopyInvite}
              onOpenAddMember={() => {
                setMobileFleetOpen(false);
                setAddMemberModalOpen(true);
              }}
              onFocusDriver={(id) => {
                setMobileFleetOpen(false);
                handleFocusDriverOnMap(id);
              }}
              onToggleGps={handleToggleGps}
            />
          </div>
        </div>
      )}

      <AddMemberModal
        open={addMemberModalOpen}
        members={appState.members}
        onlineMembers={onlineMembers}
        photoMap={photoMap}
        onClose={() => setAddMemberModalOpen(false)}
        onLogin={handleLogin}
        onCopyInvite={handleCopyInvite}
      />

      <AdminModal
        open={adminModalOpen}
        members={appState.members}
        rooms={appState.rooms}
        photoMap={photoMap}
        onClose={() => setAdminModalOpen(false)}
        onAddMember={handleAdminAddMember}
        onResetPassword={handleAdminResetPassword}
        onRemoveMember={handleAdminRemoveMember}
        onCreateRoom={handleAdminCreateRoom}
        onRenameRoom={handleAdminRenameRoom}
        onActivateRoom={handleChangeRoom}
        onDeleteRoom={handleAdminDeleteRoom}
      />

      <SettingsModal
        open={settingsModalOpen}
        loggedMembers={loggedMembers}
        activeMember={activeMember}
        photoMap={photoMap}
        soundEnabled={appState.soundEnabled}
        onClose={() => setSettingsModalOpen(false)}
        onSavePhoto={handleSavePhoto}
        onChangePassword={handleChangePassword}
        onToggleSound={(enabled) => handleToggleSound(enabled)}
        onTestChime={() => {
          playDoubleChime(true);
          showToast("Přehráno dvojité cinknutí.", "info");
        }}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
