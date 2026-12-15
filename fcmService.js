import fs from "fs";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

let fcmEnabled = false;
let initAttempted = false;
let initStatusReason = "Not initialized";

function parseServiceAccountFromEnv() {
  const rawJson = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawJson) {
    return JSON.parse(rawJson);
  }

  const rawBase64 = String(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || "").trim();
  if (rawBase64) {
    const decoded = Buffer.from(rawBase64, "base64").toString("utf8");
    return JSON.parse(decoded);
  }

  const filePath = String(process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "").trim();
  if (filePath && fs.existsSync(filePath)) {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  }

  const projectId = String(process.env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = String(process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = String(process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey
    };
  }

  return null;
}

export function initFcm() {
  if (initAttempted) {
    return { enabled: fcmEnabled, reason: initStatusReason };
  }
  initAttempted = true;

  try {
    const serviceAccount = parseServiceAccountFromEnv();
    if (!serviceAccount || !serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      fcmEnabled = false;
      initStatusReason = "Firebase Admin credentials not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).";
      console.log(`[FCM] Disabled: ${initStatusReason}`);
      return { enabled: fcmEnabled, reason: initStatusReason };
    }

    if (getApps().length === 0) {
      initializeApp({
        credential: cert(serviceAccount)
      });
    }
    fcmEnabled = true;
    initStatusReason = `Initialized for Firebase project ${serviceAccount.project_id}`;
    console.log(`[FCM] ${initStatusReason}`);
  } catch (error) {
    fcmEnabled = false;
    initStatusReason = error?.message || "Invalid Firebase Admin credentials";
    console.warn(`[FCM] Initialization failed (${initStatusReason}). Continuing without native FCM push.`);
  }

  return { enabled: fcmEnabled, reason: initStatusReason };
}

export function isFcmEnabled() {
  return fcmEnabled;
}

export function getFcmStatus() {
  return {
    enabled: fcmEnabled,
    reason: initStatusReason
  };
}

export function normalizeFcmData(data = {}) {
  const normalized = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    normalized[String(key)] = String(value);
  }
  return normalized;
}

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token"
]);

export async function sendFcmToUsers({
  userIds = [],
  db,
  saveDb,
  data = {},
  priority = "high",
  ttlMs = 24 * 60 * 60 * 1000,
  collapseKey = undefined
}) {
  if (!fcmEnabled || !db || !Array.isArray(db.fcmTokens) || !userIds.length) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const targetUserSet = new Set(userIds.filter(Boolean));
  const targetEntries = db.fcmTokens.filter((entry) => entry && targetUserSet.has(entry.userId) && entry.token);
  if (!targetEntries.length) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const tokens = [...new Set(targetEntries.map((entry) => entry.token))];
  const normalizedData = normalizeFcmData(data);
  const androidConfig = {
    priority: priority === "normal" ? "normal" : "high",
    ttl: Math.max(0, Number(ttlMs) || 0)
  };
  if (collapseKey) {
    androidConfig.collapseKey = String(collapseKey).slice(0, 64);
  }

  const messaging = getMessaging();
  const invalidTokens = new Set();
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    try {
      const response = await messaging.sendEachForMulticast({
        tokens: chunk,
        data: normalizedData,
        android: androidConfig
      });
      sent += response.successCount || 0;
      failed += response.failureCount || 0;
      (response.responses || []).forEach((item, index) => {
        if (!item.success && INVALID_TOKEN_CODES.has(item.error?.code)) {
          invalidTokens.add(chunk[index]);
        }
      });
    } catch (error) {
      failed += chunk.length;
      console.warn("[FCM] Multicast send failed:", error?.message || error);
    }
  }

  if (invalidTokens.size > 0) {
    const before = db.fcmTokens.length;
    db.fcmTokens = db.fcmTokens.filter((entry) => !invalidTokens.has(entry.token));
    if (db.fcmTokens.length !== before && typeof saveDb === "function") {
      saveDb();
    }
  }

  return { sent, failed, removed: invalidTokens.size };
}
