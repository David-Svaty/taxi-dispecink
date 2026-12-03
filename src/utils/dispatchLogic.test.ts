import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOrderRoutePreview,
  computeSyncHash,
  createDefaultPasswordMap,
  createDefaultState,
  estimateDurationFromKm,
  findLocalCatalogMatch,
  formatLocationAgeLabel,
  hasValidDriverLocation,
  haversineKm,
  normalizeDiacritics,
  normalizeDriverStatus,
  normalizeOrderStatus,
  parseStateObject,
  reconcileSessionWithMembers,
  sanitizeDriverLocation,
  sanitizePresenceMap,
  sanitizeTelHref,
  verifyPasswordAgainstMap,
} from "./dispatchLogic";

test("computeSyncHash produces stable txh1$ hash and verifies default password 2012", () => {
  const hash = computeSyncHash("2012");
  assert.ok(hash.startsWith("txh1$"));
  assert.equal(hash.length, 37);

  const map = createDefaultPasswordMap();
  assert.equal(verifyPasswordAgainstMap(map, "David", "2012").valid, true);
  assert.equal(verifyPasswordAgainstMap(map, "david", "wrong").valid, false);
  assert.equal(verifyPasswordAgainstMap(map, "Míra", "2012").valid, true);
});

test("status normalizers handle Czech and English variants", () => {
  assert.equal(normalizeDriverStatus("Volný"), "free");
  assert.equal(normalizeDriverStatus("na cestě"), "busy");
  assert.equal(normalizeDriverStatus("pauza"), "break");
  assert.equal(normalizeDriverStatus("unknown"), "free");

  assert.equal(normalizeOrderStatus("Nová"), "new");
  assert.equal(normalizeOrderStatus("Přiřazená"), "assigned");
  assert.equal(normalizeOrderStatus("Na cestě"), "enroute");
  assert.equal(normalizeOrderStatus("Dokončená"), "done");
  assert.equal(normalizeOrderStatus("Zrušená"), "cancelled");
});

test("route distance and duration estimates behave predictably", () => {
  const tanvald = findLocalCatalogMatch("Tanvald, náměstí");
  const liberec = findLocalCatalogMatch("Liberec, Fügnerova");
  assert.ok(tanvald);
  assert.ok(liberec);

  const km = haversineKm(tanvald, liberec);
  assert.ok(km > 15 && km < 35);
  const mins = estimateDurationFromKm(km);
  assert.ok(mins >= 25 && mins <= 65);
  assert.equal(estimateDurationFromKm(0), 0);

  // Regression: typing partial/district names must never match another town's catalog entry
  assert.equal(findLocalCatalogMatch("Jablonec nad Nisou"), null);
  assert.equal(findLocalCatalogMatch("Semily"), null);
  assert.equal(findLocalCatalogMatch("Velké Hamry"), null);
});

test("sanitizeTelHref validates phone numbers cleanly", () => {
  assert.equal(sanitizeTelHref("777 123 456"), "tel:777123456");
  assert.equal(sanitizeTelHref("+420 777 123 456"), "tel:+420777123456");
  assert.equal(sanitizeTelHref("ihned"), "");
});

test("parseStateObject preserves rooms, ensures David admin, reconciles session, and preserves order coords", () => {
  const def = createDefaultState();
  assert.equal(def.rooms[0].name, "Taxi Tanvald");

  const parsed = parseStateObject(
    {
      rooms: [{ id: "r1", name: "Noční směna" }],
      activeRoomId: "r1",
      members: [{ id: "m_petr", name: "Petr", role: "driver", status: "busy" }],
      ordersByRoom: {
        r1: [
          {
            id: "o1",
            customerName: "Karel",
            from: "Tanvald",
            to: "Jablonec",
            fromCoords: { lat: 50.7376, lng: 15.3048 },
            toCoords: { lat: 50.7243, lng: 15.1711 },
            status: "enroute",
          },
        ],
      },
    },
    { loggedInIds: ["m_petr"], activeMemberId: "m_petr" }
  );

  assert.equal(parsed.rooms[0].name, "Noční směna");
  assert.equal(parsed.members[0].name, "David");
  assert.equal(parsed.members[0].role, "admin");
  assert.equal(parsed.loggedInIds[0], "m_petr");
  assert.equal(parsed.ordersByRoom.r1[0].customerName, "Karel");
  assert.deepEqual(parsed.ordersByRoom.r1[0].fromCoords, { lat: 50.7376, lng: 15.3048 });
  assert.deepEqual(parsed.ordersByRoom.r1[0].toCoords, { lat: 50.7243, lng: 15.1711 });
});

test("sanitizePresenceMap filters expired entries and preserves valid driver GPS locations", () => {
  const now = 100000;
  const cleaned = sanitizePresenceMap(
    {
      m_david: {
        memberId: "m_david",
        name: "David",
        status: "free",
        lastSeen: now - 3000,
        location: { lat: 50.7376, lng: 15.3048, accuracy: 18.4, heading: 90, updatedAt: now - 2000, source: "gps" },
      },
      m_badloc: {
        memberId: "m_badloc",
        name: "Vašek",
        status: "free",
        lastSeen: now - 1000,
        location: { lat: 999, lng: 15.3, updatedAt: now - 1000, source: "gps" },
      },
      m_old: { memberId: "m_old", name: "Míra", status: "busy", lastSeen: now - 20000 },
    },
    now
  );

  assert.ok(cleaned.m_david);
  assert.equal(cleaned.m_david.location?.lat, 50.7376);
  assert.equal(cleaned.m_david.location?.accuracy, 18);
  assert.equal(hasValidDriverLocation(cleaned.m_david.location), true);

  assert.ok(cleaned.m_badloc);
  assert.equal(cleaned.m_badloc.location, undefined);
  assert.equal(hasValidDriverLocation(cleaned.m_badloc.location), false);

  assert.equal(cleaned.m_old, undefined);
});

test("sanitizeDriverLocation rejects invalid coords and formatLocationAgeLabel formats Czech labels", () => {
  assert.equal(sanitizeDriverLocation({ lat: NaN, lng: 15 }), undefined);
  assert.equal(formatLocationAgeLabel(95000, 100000), "právě teď");
  assert.equal(formatLocationAgeLabel(75000, 100000), "před 25 s");
  assert.equal(formatLocationAgeLabel(10000, 190000), "před 3 min");
});

test("buildOrderRoutePreview prefers stored coords and falls back to address strings", () => {
  const previewWithCoords = buildOrderRoutePreview({
    id: "ord1",
    customerName: "Jana",
    customerPhone: "777",
    from: "Tanvald, náměstí",
    to: "Liberec, Fügnerova",
    fromCoords: { lat: 50.7376, lng: 15.3048 },
    toCoords: null,
    distanceKm: 23,
    durationMin: 30,
    assignedDriver: "Míra",
    status: "assigned",
    note: "",
    createdAtLabel: "12:00",
  });

  assert.deepEqual(previewWithCoords.origin, { lat: 50.7376, lng: 15.3048 });
  assert.equal(previewWithCoords.destination, "Liberec, Fügnerova");
  assert.equal(previewWithCoords.driverName, "Míra");
});

test("normalizeDiacritics strips accents and trims whitespace", () => {
  assert.equal(normalizeDiacritics("  Železný Brod  "), "zelezny brod");
});

test("reconcileSessionWithMembers cleans invalid member ids", () => {
  const res = reconcileSessionWithMembers(
    { loggedInIds: ["m_david", "missing"], activeMemberId: "missing" },
    [{ id: "m_david", name: "David", role: "admin", status: "free" }]
  );
  assert.deepEqual(res.loggedInIds, ["m_david"]);
  assert.equal(res.activeMemberId, "m_david");
});
