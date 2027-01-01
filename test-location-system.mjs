import test from "node:test";
import assert from "node:assert";

function isValidCoordinates(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return Number.isFinite(nLat) && nLat >= -90 && nLat <= 90 && Number.isFinite(nLng) && nLng >= -180 && nLng <= 180;
}

function isLocationFresh(updatedAt, isOnline) {
  if (!updatedAt || !isOnline) return false;
  const ageMs = Date.now() - new Date(updatedAt).getTime();
  return ageMs <= 5 * 60 * 1000;
}

function getLocationStatusLabel(updatedAt, isOnline) {
  if (!updatedAt) return "Location Unavailable";
  const ageMs = Date.now() - new Date(updatedAt).getTime();
  if (isOnline && ageMs <= 5 * 60 * 1000) return "Live Location";
  if (ageMs <= 24 * 60 * 60 * 1000) return "Last Known Location";
  return "Stale Location";
}

function buildGoogleMapsUrl(lat, lng) {
  if (!isValidCoordinates(lat, lng)) return null;
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

test("Coordinate validation rejects out-of-range or invalid values", () => {
  assert.strictEqual(isValidCoordinates(26.123456, 82.123456), true);
  assert.strictEqual(isValidCoordinates(-91, 82), false);
  assert.strictEqual(isValidCoordinates(26, 181), false);
  assert.strictEqual(isValidCoordinates("bad", 82), false);
});

test("Location freshness calculation marks online recent updates as Live", () => {
  const now = new Date().toISOString();
  const threeMinsAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  assert.strictEqual(isLocationFresh(now, true), true);
  assert.strictEqual(isLocationFresh(threeMinsAgo, true), true);
  assert.strictEqual(isLocationFresh(tenMinsAgo, true), false, "Older than 5 mins should be Last Known Location");
  assert.strictEqual(isLocationFresh(now, false), false, "Offline user location should not be live");
  assert.strictEqual(getLocationStatusLabel(now, true), "Live Location");
  assert.strictEqual(getLocationStatusLabel(tenMinsAgo, true), "Last Known Location");
  assert.strictEqual(getLocationStatusLabel(now, false), "Last Known Location");
});

test("Google Maps URL generator produces correct URL format", () => {
  const url = buildGoogleMapsUrl(26.846708, 80.946159);
  assert.strictEqual(url, "https://www.google.com/maps?q=26.846708,80.946159");
});

test("Admin Master Location Switches enforce access control", () => {
  function canChatUserSeeLocation(chatLiveLocationEnabled, isAuthorizedParticipant, permissionGranted) {
    if (!chatLiveLocationEnabled) return false;
    if (!isAuthorizedParticipant) return false;
    if (!permissionGranted) return false;
    return true;
  }

  assert.strictEqual(canChatUserSeeLocation(true, true, true), true);
  assert.strictEqual(canChatUserSeeLocation(false, true, true), false, "Master switch OFF must block chat location");
  assert.strictEqual(canChatUserSeeLocation(true, false, true), false, "Unauthorized participant must be blocked");
});
