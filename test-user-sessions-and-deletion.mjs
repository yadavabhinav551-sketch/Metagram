import test from "node:test";
import assert from "node:assert";

function parseDeviceInfo(userAgentString = "") {
  const ua = String(userAgentString || "").trim().toLowerCase();
  let deviceType = "Desktop";
  let deviceName = "Web Browser";

  if (ua.includes("metagramandroid")) {
    deviceType = "Android";
    deviceName = "Metagram Android App";
  } else if (ua.includes("android")) {
    deviceType = "Android";
    deviceName = "Android Phone";
  } else if (ua.includes("iphone") || ua.includes("ipad")) {
    deviceType = "iOS";
    deviceName = "Apple iPhone";
  } else if (ua.includes("windows")) {
    deviceType = "Windows PC";
    deviceName = "Windows Desktop";
  }

  return { deviceType, deviceName };
}

function recordUserLoginSession(user, req, authMethod = "Password") {
  if (!user || !user.id) return null;
  if (!Array.isArray(user.loginSessions)) {
    user.loginSessions = [];
  }

  const device = parseDeviceInfo(req?.headers?.["user-agent"]);
  const now = new Date().toISOString();

  const session = {
    id: "sess-" + Math.random(),
    authMethod,
    deviceName: device.deviceName,
    deviceType: device.deviceType,
    loginAt: now,
    logoutAt: null,
    status: "active"
  };

  user.loginSessions = [session, ...user.loginSessions].slice(0, 10);
  return session;
}

test("Session tracking records device type and caps history at 10 items", () => {
  const user = { id: "user-1", loginSessions: [] };

  for (let i = 1; i <= 15; i++) {
    recordUserLoginSession(user, { headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14) MetagramAndroid" } }, "Google OAuth");
  }

  assert.strictEqual(user.loginSessions.length, 10, "Login history must be capped at 10 sessions");
  assert.strictEqual(user.loginSessions[0].deviceType, "Android");
  assert.strictEqual(user.loginSessions[0].authMethod, "Google OAuth");
  assert.strictEqual(user.loginSessions[0].status, "active");
});

test("Admin self-deletion protection validation", () => {
  const adminChatUserId = "admin-123";

  function canDeleteUser(targetUserId) {
    if (targetUserId === adminChatUserId) {
      return { ok: false, error: "You cannot delete the primary admin account." };
    }
    return { ok: true };
  }

  assert.deepStrictEqual(canDeleteUser("admin-123"), { ok: false, error: "You cannot delete the primary admin account." });
  assert.deepStrictEqual(canDeleteUser("user-456"), { ok: true });
});
