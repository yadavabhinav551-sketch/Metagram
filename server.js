import express from "express";
import "dotenv/config";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import dns from "dns";
import { fileURLToPath } from "url";
import crypto from "crypto";
import { execFile } from "child_process";
import ffmpegPath from "ffmpeg-static";
import webPush from "web-push";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";
import * as fcmService from "./fcmService.js";
import { createVelonaAiService, sanitizeTextForAi } from "./services/velonaAiService.js";
import { createVelonaMemoryService } from "./services/velonaMemoryService.js";
import { createScheduledMessageService } from "./services/scheduledMessageService.js";
import { createMetagramIdService } from "./services/metagramIdService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "change-this-secret-before-production";
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const GOOGLE_ANDROID_CLIENT_ID = String(process.env.GOOGLE_ANDROID_CLIENT_ID || "").trim();
const GOOGLE_PROJECT_PREFIX = GOOGLE_CLIENT_ID.includes("-") ? GOOGLE_CLIENT_ID.split("-")[0] : "";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ADMIN_ENTRY = "/vault-6388391842";
const IS_RENDER = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_HOSTNAME || process.env.RENDER_SERVICE_ID);
const PERSISTENT_ROOT = IS_RENDER ? "/tmp/metagram" : __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(PERSISTENT_ROOT, "data");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(PERSISTENT_ROOT, "uploads");
let activeDataDir = DATA_DIR;
let activeUploadDir = UPLOAD_DIR;
let dbFile = path.join(activeDataDir, "db.json");
const DELETE_EVERYONE_WINDOW_MS = 5 * 60 * 1000;
const EDIT_MESSAGE_WINDOW_MS = 15 * 60 * 1000;
const STATUS_EXPIRE_MS = 24 * 60 * 60 * 1000;
const STATUS_VIDEO_MAX_SECONDS = 60;
const UPLOAD_FILE_SIZE_LIMIT = Number(process.env.UPLOAD_FILE_SIZE_LIMIT || 500 * 1024 * 1024);
const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || "metagram";
const MONGODB_COLLECTION = process.env.MONGODB_COLLECTION || "app_state";
const MONGODB_ADMIN_URI = process.env.MONGODB_ADMIN_URI;
const MONGODB_ADMIN_DB = process.env.MONGODB_ADMIN_DB || "metagram_admin";
const MONGODB_ADMIN_COLLECTION = process.env.MONGODB_ADMIN_COLLECTION || "admin_state";
const MONGODB_ADMIN_TLS_ALLOW_INVALID_CERTIFICATES = String(process.env.MONGODB_ADMIN_TLS_ALLOW_INVALID_CERTIFICATES || "false").toLowerCase() === "true";
const MONGODB_ADMIN_TLS_ALLOW_INVALID_HOSTNAMES = String(process.env.MONGODB_ADMIN_TLS_ALLOW_INVALID_HOSTNAMES || "false").toLowerCase() === "true";
const MONGODB_KEEPALIVE_INTERVAL_MS = Number(process.env.MONGODB_KEEPALIVE_INTERVAL_MS || 10 * 60 * 1000);
const NEON_DATABASE_URL = String(process.env.NEON_DATABASE_URL || "").trim();
const TURSO_DATABASE_URL = String(process.env.TURSO_DATABASE_URL || "").trim();
const TURSO_AUTH_TOKEN = String(process.env.TURSO_AUTH_TOKEN || "").trim();

// MULTI-DATABASE MANAGEMENT & HEALTH ENGINE REGISTRY
const databaseRegistry = {
  mongo_primary: {
    key: "mongo_primary",
    name: "MongoDB Atlas Primary",
    provider: "MongoDB Atlas",
    role: "Primary (Source of Truth)",
    status: "healthy",
    enabled: true,
    lastCheckAt: null,
    latencyMs: 0,
    circuitBreaker: { state: "HEALTHY", consecutiveFailures: 0, failureThreshold: 3, cooldownMs: 30000, nextAttemptAt: null },
    assignedWorkloads: [
      "Users & Authentication",
      "Login Sessions",
      "1-on-1 & Group Messaging",
      "Delivery & Read Receipts",
      "Real-time Presence & Socket.IO",
      "GPS Location Records",
      "Calls & Call History",
      "Account Status & Deletions"
    ],
    metrics: { reads: 0, writes: 0, errors: 0, lastError: null, lastSuccessAt: null }
  },
  mongo_admin: {
    key: "mongo_admin",
    name: "MongoDB Atlas Admin",
    provider: "MongoDB Atlas",
    role: "Admin Cluster",
    status: "unknown",
    enabled: true,
    lastCheckAt: null,
    latencyMs: 0,
    circuitBreaker: { state: "HEALTHY", consecutiveFailures: 0, failureThreshold: 3, cooldownMs: 30000, nextAttemptAt: null },
    assignedWorkloads: ["Admin Audit Logs", "Master Settings Controls", "CI/CD App Builds"],
    metrics: { reads: 0, writes: 0, errors: 0, lastError: null, lastSuccessAt: null }
  },
  neon_postgres: {
    key: "neon_postgres",
    name: "Neon PostgreSQL",
    provider: "Neon Serverless Postgres",
    role: "Secondary Relational",
    status: "disabled",
    enabled: false,
    lastCheckAt: null,
    latencyMs: 0,
    circuitBreaker: { state: "DISABLED", consecutiveFailures: 0, failureThreshold: 3, cooldownMs: 30000, nextAttemptAt: null },
    assignedWorkloads: ["System Audit Logs", "App Build Metadata", "Analytical Reporting"],
    metrics: { reads: 0, writes: 0, errors: 0, lastError: null, lastSuccessAt: null }
  },
  turso_libsql: {
    key: "turso_libsql",
    name: "Turso / libSQL",
    provider: "Turso Edge Database",
    role: "Secondary Edge",
    status: "disabled",
    enabled: false,
    lastCheckAt: null,
    latencyMs: 0,
    circuitBreaker: { state: "DISABLED", consecutiveFailures: 0, failureThreshold: 3, cooldownMs: 30000, nextAttemptAt: null },
    assignedWorkloads: ["Client Offline Outbox Metadata", "Edge Notification Cache"],
    metrics: { reads: 0, writes: 0, errors: 0, lastError: null, lastSuccessAt: null }
  }
};
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "mailto:noreply@example.com";
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "BJFx_-apG37EmMF3U9OGhPqb4jIoVAIZwCNB9PdXXCHCSOJ_XeuOT4HSuysiS-mBecx02TQxcdJ6HwP0CwDnA14";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "JelHbPYGcFGSboEJCZrGfp5c9KTieNwi_ayRsfurjps";
const SMTP_URL = String(process.env.SMTP_URL || "").trim();
const SMTP_HOST = String(process.env.SMTP_HOST || "").trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = String(process.env.SMTP_SECURE || "").toLowerCase() === "true";
const SMTP_USER = String(process.env.SMTP_USER || "");
const SMTP_PASS = String(process.env.SMTP_PASS || "");
const SMTP_FROM = String(process.env.SMTP_FROM || SMTP_USER || "").trim();
const RESEND_API_KEY = String(process.env.RESEND_API_KEY || "").trim();
const emailAuthOtps = new Map();
const emailAuthOtpRequests = new Map();
const manualSignupAvailabilityRequests = new Map();
const profileContactOtps = new Map();
const profileContactOtpRequests = new Map();
const profileContactPasswordFailures = new Map();
const privacyCodePasswordFailures = new Map();
const adminCredentialOtps = new Map();
const adminCredentialOtpRequests = new Map();
const adminEmailTestRequests = new Map();
const activeCallTimeouts = new Map();
const activeCallSessions = new Map();
const EMAIL_AUTH_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_AUTH_OTP_REQUEST_INTERVAL_MS = 60 * 1000;
const MANUAL_SIGNUP_AVAILABILITY_WINDOW_MS = 60 * 1000;
const MANUAL_SIGNUP_AVAILABILITY_MAX_REQUESTS = 30;
const SIGNUP_MODE_GOOGLE_ONLY = "google_only";
const SIGNUP_MODE_GOOGLE_AND_OTP = "google_and_otp";
const LEGACY_DEFAULT_ADMIN_LOGIN = "6388391842";
const LEGACY_DEFAULT_ADMIN_PASSWORD = "123456";
const MIGRATED_DEFAULT_ADMIN_PASSWORD = "1234546";
const CI_BUILD_WEBHOOK_SECRET = String(process.env.CI_BUILD_WEBHOOK_SECRET || "").trim();
const EXPECTED_ANDROID_APP_ID = "com.calculator.app";
const PRODUCTION_ANDROID_CERT_SHA256 = "807b4f7198e088aa30d3ab22286bcb0b810ba84427035c86f5dc179be34c362d";
const ALLOWED_GITHUB_RELEASE_PREFIX = "https://github.com/yadavabhinav551-sketch/Metagram/releases/download/";
const ALLOWED_RENDER_UPDATE_PREFIX = "https://metagram-wfbe.onrender.com/";
const MAX_REGISTERED_APP_BUILDS = 50;
const DEFAULT_ANIMATIONS = Object.freeze({
  enabled: true,
  ambient: true,
  surfaces: true,
  accents: true,
  interactions: true
});
const hiddenSecretRecoveryCodes = new Map();
const hiddenSecretRecoveryRequests = new Map();
const HIDDEN_SECRET_OTP_TTL_MS = 10 * 60 * 1000;
const HIDDEN_SECRET_OTP_REQUEST_INTERVAL_MS = 60 * 1000;

function normalizeSha256Hex(value) {
  const clean = String(value || "").replace(/[:\s]/g, "").trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(clean) ? clean : "";
}

function isSafeArtifactSegment(value) {
  const segment = String(value || "").trim();
  return Boolean(segment) && !segment.includes("/") && !segment.includes("\\") && !segment.includes("..") && !/\s/.test(segment);
}

function isAllowedAndroidReleaseUrl(rawUrl, expectedExtension = "") {
  try {
    const raw = String(rawUrl || "").trim();
    if (!raw || /\s/.test(raw)) return false;
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
    const normalized = parsed.toString();
    const allowedPrefix = normalized.startsWith(ALLOWED_GITHUB_RELEASE_PREFIX)
      || normalized.startsWith(ALLOWED_RENDER_UPDATE_PREFIX);
    if (!allowedPrefix) return false;
    if (parsed.pathname.includes("..")) return false;
    if (expectedExtension && !parsed.pathname.toLowerCase().endsWith(expectedExtension)) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeAppBuildRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const applicationId = String(raw.applicationId || "").trim();
  const versionCode = Number(raw.versionCode);
  const versionName = String(raw.versionName || "").trim().slice(0, 64);
  const apkFileName = String(raw.apkFileName || "").trim();
  const tagName = String(raw.tagName || "").trim();
  const apkSha256 = normalizeSha256Hex(raw.apkSha256);
  const signingCertSha256 = normalizeSha256Hex(raw.signingCertSha256);
  if (
    applicationId !== EXPECTED_ANDROID_APP_ID
    || !Number.isInteger(versionCode)
    || versionCode <= 0
    || !versionName
    || !isSafeArtifactSegment(apkFileName)
    || !apkFileName.toLowerCase().endsWith(".apk")
    || !isSafeArtifactSegment(tagName)
    || !apkSha256
    || !signingCertSha256
  ) {
    return null;
  }
  const constructedApkUrl = `${ALLOWED_GITHUB_RELEASE_PREFIX}${encodeURIComponent(tagName)}/${encodeURIComponent(apkFileName)}`;
  const apkUrl = raw.apkUrl ? String(raw.apkUrl).trim() : constructedApkUrl;
  if (!isAllowedAndroidReleaseUrl(apkUrl, ".apk")) return null;

  const aabFileName = isSafeArtifactSegment(raw.aabFileName) && String(raw.aabFileName).toLowerCase().endsWith(".aab")
    ? String(raw.aabFileName).trim()
    : "";
  const constructedAabUrl = aabFileName
    ? `${ALLOWED_GITHUB_RELEASE_PREFIX}${encodeURIComponent(tagName)}/${encodeURIComponent(aabFileName)}`
    : "";
  const aabUrlCandidate = raw.aabUrl ? String(raw.aabUrl).trim() : constructedAabUrl;
  const aabUrl = aabUrlCandidate && isAllowedAndroidReleaseUrl(aabUrlCandidate, ".aab") ? aabUrlCandidate : "";
  const aabSha256 = normalizeSha256Hex(raw.aabSha256);
  const shortSha = String(raw.shortSha || raw.commitSha || "").trim().slice(0, 12);
  const runId = String(raw.runId || "").trim().slice(0, 40);
  const buildId = String(raw.buildId || `b${versionCode}-${(runId || shortSha || "ci").replace(/[^a-zA-Z0-9_-]/g, "")}`).trim().slice(0, 80);

  return {
    buildId,
    applicationId,
    versionCode,
    versionName,
    branch: String(raw.branch || "main").trim().slice(0, 64),
    commitSha: String(raw.commitSha || "").trim().slice(0, 64),
    shortSha,
    runId,
    runNumber: Number.isInteger(Number(raw.runNumber)) && Number(raw.runNumber) > 0 ? Number(raw.runNumber) : null,
    tagName,
    builtAt: raw.builtAt ? new Date(raw.builtAt).toISOString() : new Date().toISOString(),
    registeredAt: raw.registeredAt ? new Date(raw.registeredAt).toISOString() : new Date().toISOString(),
    apkFileName,
    apkUrl,
    apkSha256,
    apkSizeBytes: Number.isFinite(Number(raw.apkSizeBytes)) && Number(raw.apkSizeBytes) > 0 ? Number(raw.apkSizeBytes) : 0,
    aabFileName,
    aabUrl,
    aabSha256,
    aabSizeBytes: Number.isFinite(Number(raw.aabSizeBytes)) && Number(raw.aabSizeBytes) > 0 ? Number(raw.aabSizeBytes) : 0,
    signingCertSha256,
    googlePlayPublishingEnabled: false,
    releaseNotes: String(raw.releaseNotes || "").trim().slice(0, 400)
  };
}

function normalizeActiveAppRelease(raw) {
  if (!raw || typeof raw !== "object") return null;
  const versionCode = Number(raw.versionCode);
  const versionName = String(raw.versionName || "").trim().slice(0, 64);
  const apkSha256 = normalizeSha256Hex(raw.apkSha256);
  const signingCertSha256 = normalizeSha256Hex(raw.signingCertSha256);
  const apkUrl = String(raw.apkUrl || "").trim();
  if (
    !Number.isInteger(versionCode)
    || versionCode <= 0
    || !versionName
    || !apkSha256
    || !signingCertSha256
    || !isAllowedAndroidReleaseUrl(apkUrl, ".apk")
  ) {
    return null;
  }
  return {
    enabled: raw.enabled !== false,
    buildId: String(raw.buildId || "").trim().slice(0, 80),
    versionCode,
    versionName,
    mode: raw.mode === "mandatory" ? "mandatory" : "optional",
    notes: String(raw.notes || "").trim().slice(0, 400),
    apkFileName: String(raw.apkFileName || "").trim().slice(0, 120),
    apkUrl,
    apkSha256,
    apkSizeBytes: Number.isFinite(Number(raw.apkSizeBytes)) && Number(raw.apkSizeBytes) > 0 ? Number(raw.apkSizeBytes) : 0,
    signingCertSha256,
    tagName: String(raw.tagName || "").trim().slice(0, 80),
    releasedAt: raw.releasedAt ? new Date(raw.releasedAt).toISOString() : new Date().toISOString(),
    releasedBy: String(raw.releasedBy || "admin").trim().slice(0, 40)
  };
}

function normalizeAppUpdateManager(raw = {}) {
  const deduped = new Map();
  for (const item of Array.isArray(raw?.builds) ? raw.builds : []) {
    const normalized = normalizeAppBuildRecord(item);
    if (normalized) deduped.set(normalized.buildId, normalized);
  }
  const builds = Array.from(deduped.values())
    .sort((a, b) => (b.versionCode - a.versionCode) || (new Date(b.builtAt) - new Date(a.builtAt)))
    .slice(0, MAX_REGISTERED_APP_BUILDS);
  return {
    autoRelease: Boolean(raw?.autoRelease),
    defaultMode: raw?.defaultMode === "mandatory" ? "mandatory" : "optional",
    googlePlayPublishingEnabled: false,
    builds,
    activeRelease: normalizeActiveAppRelease(raw?.activeRelease)
  };
}

function buildPublicAppUpdateManifest(appUpdateManager) {
  const manager = normalizeAppUpdateManager(appUpdateManager);
  const active = manager.activeRelease;
  if (!active || !active.enabled) {
    return {
      enabled: false,
      applicationId: EXPECTED_ANDROID_APP_ID,
      googlePlayEnabled: false
    };
  }
  return {
    enabled: true,
    applicationId: EXPECTED_ANDROID_APP_ID,
    buildId: active.buildId,
    versionCode: active.versionCode,
    versionName: active.versionName,
    mode: active.mode,
    notes: active.notes,
    apkFileName: active.apkFileName,
    apkUrl: active.apkUrl,
    apkSha256: active.apkSha256,
    apkSizeBytes: active.apkSizeBytes,
    signingCertSha256: active.signingCertSha256,
    tagName: active.tagName,
    releasedAt: active.releasedAt,
    googlePlayEnabled: false
  };
}

function parseDeviceInfo(userAgentString = "", req = null) {
  const ua = String(userAgentString || "").trim();
  let deviceType = "Desktop";
  let deviceName = "Web Browser";
  let browserName = "Browser";
  let osName = "Unknown OS";

  const lowerUa = ua.toLowerCase();
  const isAppHeader = Boolean(req?.headers["x-metagram-app"] || req?.headers["x-requested-with"] === "com.calculator.app");

  if (lowerUa.includes("metagramandroid") || isAppHeader) {
    deviceType = "Android";
    deviceName = "Metagram Android App";
    browserName = "Metagram Native Shell";
    osName = "Android OS";
  } else if (lowerUa.includes("android")) {
    deviceType = "Android";
    deviceName = "Android Phone";
    osName = "Android";
  } else if (lowerUa.includes("iphone") || lowerUa.includes("ipad") || lowerUa.includes("ipod")) {
    deviceType = lowerUa.includes("ipad") ? "iPad" : "iPhone";
    deviceName = lowerUa.includes("ipad") ? "Apple iPhone" : "Apple iPhone";
    osName = "iOS";
  } else if (lowerUa.includes("windows")) {
    deviceType = "Windows PC";
    deviceName = "Windows Desktop";
    osName = "Windows";
  } else if (lowerUa.includes("macintosh") || lowerUa.includes("mac os")) {
    deviceType = "Mac";
    deviceName = "MacBook / iMac";
    osName = "macOS";
  } else if (lowerUa.includes("linux")) {
    deviceType = "Linux";
    deviceName = "Linux PC";
    osName = "Linux";
  }

  if (lowerUa.includes("edg/")) {
    browserName = "Microsoft Edge";
  } else if (lowerUa.includes("chrome/") && !lowerUa.includes("edg/")) {
    browserName = "Google Chrome";
  } else if (lowerUa.includes("safari/") && !lowerUa.includes("chrome/")) {
    browserName = "Apple Safari";
  } else if (lowerUa.includes("firefox/")) {
    browserName = "Mozilla Firefox";
  } else if (lowerUa.includes("opera") || lowerUa.includes("opr/")) {
    browserName = "Opera";
  }

  if (deviceName === "Web Browser") {
    deviceName = `${deviceType} (${browserName})`;
  }

  const rawIp = String(req?.headers["x-forwarded-for"] || req?.socket?.remoteAddress || "").split(",")[0].trim();
  const ip = (rawIp && rawIp !== "::1" && rawIp !== "127.0.0.1") ? rawIp : "Local Device";

  return {
    deviceType,
    deviceName,
    browserName,
    osName,
    ip
  };
}

function recordUserLoginSession(user, req, authMethod = "Password") {
  if (!user || !user.id) return null;
  if (!Array.isArray(user.loginSessions)) {
    user.loginSessions = [];
  }

  const device = parseDeviceInfo(req?.headers["user-agent"], req);
  const now = new Date().toISOString();

  const recentSession = user.loginSessions.find((s) => (
    s.status === "active" &&
    s.deviceType === device.deviceType &&
    s.browserName === device.browserName &&
    (new Date(now).getTime() - new Date(s.loginAt).getTime() < 5 * 60 * 1000)
  ));

  if (recentSession) {
    recentSession.lastSeenAt = now;
    user.lastSeenAt = now;
    saveDb();
    return recentSession;
  }

  const session = {
    id: crypto.randomUUID(),
    authMethod,
    deviceName: device.deviceName,
    deviceType: device.deviceType,
    browserName: device.browserName,
    osName: device.osName,
    ip: device.ip,
    loginAt: now,
    logoutAt: null,
    lastSeenAt: now,
    status: "active"
  };

  user.loginSessions = [session, ...user.loginSessions].slice(0, 10);
  user.lastSeenAt = now;
  saveDb();
  return session;
}

function recordUserLogoutSession(user, sessionId = null, reason = "logged_out") {
  if (!user || !Array.isArray(user.loginSessions) || user.loginSessions.length === 0) return;
  const now = new Date().toISOString();
  for (const session of user.loginSessions) {
    if (session.status === "active" && (!sessionId || session.id === sessionId)) {
      session.logoutAt = now;
      session.status = reason;
    }
  }
  saveDb();
}

function isUserDeactivated(user) {
  return Boolean(user && user.accountStatus === "deactivated");
}

function isUserPendingDeletion(user) {
  return Boolean(user && user.deletionRequest && user.deletionRequest.status === "pending");
}

async function verifyUserIdentity(user, passwordCandidate = "") {
  if (!user) return { ok: false, error: "User not found." };
  const pass = String(passwordCandidate || "").trim();

  if (user.passwordHash) {
    if (!pass) return { ok: false, error: "Current account password is required." };
    const matches = await bcrypt.compare(pass, user.passwordHash);
    if (!matches) return { ok: false, error: "Incorrect password." };
    return { ok: true };
  }

  if (user.googleSubject || user.emailVerifiedAt) {
    if (pass) {
      if (user.privacyCodeHash && await bcrypt.compare(pass, user.privacyCodeHash)) {
        return { ok: true };
      }
    }
    return { ok: true, isGoogleAccount: true };
  }

  return { ok: false, error: "Verification failed." };
}

async function processScheduledAccountDeletions() {
  const now = new Date();
  let changed = false;

  for (let i = db.users.length - 1; i >= 0; i--) {
    const user = db.users[i];
    if (user && user.deletionRequest && user.deletionRequest.status === "pending") {
      const scheduledTime = new Date(user.deletionRequest.scheduledDeletionAt);
      if (now >= scheduledTime) {
        console.log(`[DELETION WORKER] Executing 30-day permanent deletion for user @${user.userId} (${user.id})...`);
        user.deletionRequest.status = "completed";
        user.deletionRequest.completedAt = now.toISOString();

        await closeUserSessions(user, "Your Metagram account has been permanently deleted after the 30-day grace period.");

        const userId = user.id;
        db.users.splice(i, 1);

        for (const remainingUser of db.users) {
          remainingUser.hiddenUserIds = (remainingUser.hiddenUserIds || []).filter((id) => id !== userId);
          remainingUser.blockedUserIds = (remainingUser.blockedUserIds || []).filter((id) => id !== userId);
          remainingUser.deletedUserIds = (remainingUser.deletedUserIds || []).filter((id) => id !== userId);
        }

        for (const group of db.groups) {
          group.memberIds = (group.memberIds || []).filter((id) => id !== userId);
          group.adminIds = (group.adminIds || []).filter((id) => id !== userId);
          if (group.ownerId === userId) group.ownerId = group.memberIds[0] || null;
        }

        db.conversations = db.conversations
          .map((c) => ({ ...c, participants: (c.participants || []).filter((id) => id !== userId) }))
          .filter((c) => (c.participants || []).length > 1);

        const validIds = new Set(db.conversations.map((c) => c.id));
        db.messages = db.messages.filter((m) => m.senderId !== userId && validIds.has(m.conversationId));
        db.statuses = db.statuses.filter((s) => s.userId !== userId);

        changed = true;
      }
    }
  }

  if (changed) {
    saveDb();
    io.emit("presence", presencePayload());
  }
}

setInterval(processScheduledAccountDeletions, 5 * 60 * 1000);

function verifyCiBuildWebhookAuth(req) {
  if (!CI_BUILD_WEBHOOK_SECRET) {
    return { ok: false, status: 503, error: "CI build webhook secret is not configured on the server." };
  }
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Missing Bearer authorization token." };
  }
  const provided = authHeader.slice(7).trim();
  const expectedBuf = Buffer.from(CI_BUILD_WEBHOOK_SECRET, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { ok: false, status: 403, error: "Invalid CI build webhook token." };
  }
  return { ok: true };
}

function normalizeAnimationSettings(settings = {}) {
  return Object.fromEntries(
    Object.entries(DEFAULT_ANIMATIONS).map(([key, defaultValue]) => [
      key,
      typeof settings?.[key] === "boolean" ? settings[key] : defaultValue
    ])
  );
}

webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
fcmService.initFcm();

function execFilePromise(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
      } else {
        resolve(stdout);
      }
    });
  });
}

function emailDeliveryError(error) {
  if (error?.code === "SMTP_NOT_CONFIGURED") {
    return "Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in Render Environment.";
  }
  const code = String(error?.code || "").toUpperCase();
  const responseCode = Number(error?.responseCode || 0);
  if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
    return "SMTP authentication failed. For Gmail, enable 2-Step Verification and use a Google App Password (not your normal Gmail password); SMTP_USER must be the full Gmail address.";
  }
  if (code === "EENVELOPE" || responseCode === 550 || responseCode === 553) {
    return "SMTP rejected the sender or recipient. Set SMTP_FROM to the same Gmail address as SMTP_USER and use an authorized recipient.";
  }
  if (["ECONNECTION", "ETIMEDOUT", "ESOCKET", "ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH"].includes(code)
    || /timed?\s*out|connection.*closed/i.test(String(error?.message || ""))) {
    return "SMTP connection timed out or closed before authentication completed. To see the connection details, open Admin > Test SMTP delivery. The password has not been verified yet.";
  }
  return `SMTP email delivery failed${code ? ` (${code})` : ""}${responseCode ? ` [${responseCode}]` : ""}. Check the Render service logs for the provider response.`;
}

function emailDeliveryDiagnostics(error) {
  let host = SMTP_HOST;
  let port = SMTP_PORT;
  let secure = SMTP_SECURE;
  if (SMTP_URL) {
    try {
      const url = new URL(SMTP_URL);
      host = url.hostname;
      port = Number(url.port || (url.protocol === "smtps:" ? 465 : 587));
      secure = url.protocol === "smtps:";
    } catch {
      host = "configured SMTP_URL";
    }
  }
  const attempt = error?.smtpAttempt;
  return {
    transport: "smtp",
    host: host || "not configured",
    port: Number(attempt?.port) || port,
    secure: typeof attempt?.secure === "boolean" ? attempt.secure : secure,
    code: String(error?.code || "UNKNOWN").slice(0, 40),
    responseCode: Number(error?.responseCode) || null,
    command: String(error?.command || "").replace(/[^A-Z0-9 ]/gi, "").slice(0, 40) || null,
    syscall: String(error?.syscall || "").replace(/[^A-Z0-9 ]/gi, "").slice(0, 40) || null,
    address: String(error?.address || "").replace(/[^A-Fa-f0-9:.%_-]/g, "").slice(0, 80) || null,
    portAttempted: Number(error?.port) || null,
    attempts: Array.isArray(error?.smtpAttempts)
      ? error.smtpAttempts.slice(0, 2).map((item) => ({
        port: item.port,
        secure: item.secure,
        code: String(item.code || "UNKNOWN").slice(0, 40)
      }))
      : undefined
  };
}

async function sendEmailMessage(email, { subject, text, html }) {
  if ((!RESEND_API_KEY && !SMTP_URL && !SMTP_HOST) || !SMTP_FROM) {
    const error = new Error("Email OTP delivery is not configured. Set RESEND_API_KEY or SMTP settings, and SMTP_FROM.");
    error.code = "SMTP_NOT_CONFIGURED";
    throw error;
  }
  const smtpConfigured = Boolean(SMTP_URL || SMTP_HOST);
  if (!smtpConfigured && RESEND_API_KEY) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ from: SMTP_FROM, to: [email], subject, text, html }),
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) {
      const details = (await response.text()).slice(0, 500);
      throw new Error(`Resend email delivery failed (${response.status}): ${details}`);
    }
    return;
  }

  const smtpAttempts = [];
  const sendWithSmtp = async (port, secure, requireTLS = false) => {
    const transport = nodemailer.createTransport({
      ...(SMTP_URL ? { url: SMTP_URL } : {
        host: SMTP_HOST,
        port,
        secure,
        ...(SMTP_USER && SMTP_PASS ? { auth: { user: SMTP_USER, pass: SMTP_PASS } } : {})
      }),
      ...(requireTLS ? { requireTLS: true } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000
    });
    try {
      await transport.sendMail({ from: SMTP_FROM, to: email, subject, text, html });
    } catch (error) {
      if (!SMTP_URL) {
        smtpAttempts.push({
          port,
          secure,
          code: error.code || "UNKNOWN"
        });
        error.smtpAttempt = { port, secure };
        error.smtpAttempts = smtpAttempts;
      }
      throw error;
    } finally {
      transport.close();
    }
  };
  try {
    await sendWithSmtp(SMTP_PORT, SMTP_SECURE);
  } catch (error) {
    const alternatePort = SMTP_PORT === 465 ? 587 : SMTP_PORT === 587 ? 465 : null;
    if (SMTP_URL || !alternatePort || error.command !== "CONN") throw error;
    await sendWithSmtp(alternatePort, alternatePort === 465, alternatePort === 587);
  }
}

async function sendEmailOtp(email, code, purpose) {
  const description = `Your Metagram ${purpose} code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`;
  await sendEmailMessage(email, {
    subject: `Metagram ${purpose} code`,
    text: description,
    html: `<p>Your Metagram ${purpose} code is <strong>${code}</strong>.</p><p>It expires in 10 minutes. If you did not request this, ignore this email.</p>`
  });
}

async function sendHiddenSecretRecoveryCode(email, code) {
  return sendEmailOtp(email, code, "hidden chat recovery");
}

const pendingRecordingTranscodes = new Map();

async function prepareRecordingFileForPlayback(file) {
  const normalizedMimeType = normalizeUploadedMediaMimeType(file).split(";")[0].trim().toLowerCase();
  const target = normalizedMimeType === "video/webm"
    ? { extension: ".mp4", mimeType: "video/mp4" }
    : ["audio/webm", "audio/mp4"].includes(normalizedMimeType)
      ? { extension: ".mp3", mimeType: "audio/mpeg" }
      : null;
  if (!target) {
    file.mimetype = normalizedMimeType;
    return;
  }
  if (!ffmpegPath) throw new Error("Recording conversion is unavailable because FFmpeg is not installed.");

  const inputPath = path.resolve(file.path);
  let conversion = pendingRecordingTranscodes.get(inputPath);
  if (!conversion) {
    const parsedPath = path.parse(inputPath);
    const outputPath = path.join(parsedPath.dir, `${parsedPath.name}${target.extension}`);
    const temporaryPath = path.join(parsedPath.dir, `${parsedPath.name}.converting${target.extension}`);
    conversion = (async () => {
      try {
        const args = [
          "-y", "-hide_banner", "-loglevel", "error",
          "-i", inputPath
        ];
        if (target.mimeType === "video/mp4") {
          args.push(
            "-map", "0:v:0", "-map", "0:a?",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
            temporaryPath
          );
        } else {
          args.push("-map", "0:a:0", "-vn", "-c:a", "libmp3lame", "-b:a", "96k", temporaryPath);
        }
        await execFilePromise(ffmpegPath, args);
        if (!fs.existsSync(temporaryPath) || fs.statSync(temporaryPath).size === 0) {
          throw new Error("FFmpeg produced an empty recording.");
        }
        fs.renameSync(temporaryPath, outputPath);
        fs.unlinkSync(inputPath);
        const originalPath = path.parse(file.originalname || path.basename(inputPath));
        return {
          filename: path.basename(outputPath),
          path: outputPath,
          originalname: `${originalPath.name}${target.extension}`,
          mimetype: target.mimeType,
          size: fs.statSync(outputPath).size
        };
      } catch (error) {
        try {
          if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
        } catch (cleanupError) {
          console.error("Could not clean up incomplete recording conversion:", cleanupError.message || cleanupError);
        }
        throw error;
      }
    })();
    pendingRecordingTranscodes.set(inputPath, conversion);
  }
  try {
    Object.assign(file, await conversion);
  } finally {
    if (pendingRecordingTranscodes.get(inputPath) === conversion) {
      pendingRecordingTranscodes.delete(inputPath);
    }
  }
}

const MONGODB_DNS_SERVERS = process.env.MONGODB_DNS_SERVERS?.split(",").map((server) => server.trim()).filter(Boolean);
const SELF_PING_ENABLED = String(process.env.SELF_PING_ENABLED ?? (IS_RENDER ? "true" : "false")).toLowerCase() === "true";
const SELF_PING_INTERVAL_MS = Number(process.env.SELF_PING_INTERVAL_MS || 12 * 60 * 1000);
const SELF_PING_URL = process.env.SELF_PING_URL
  || (process.env.RENDER_EXTERNAL_HOSTNAME ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}/healthz` : "");

if (MONGODB_DNS_SERVERS?.length) {
  dns.setServers(MONGODB_DNS_SERVERS);
}

function ensureWritableDir(dir, fallbackDir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return dir;
  } catch (error) {
    if (!fallbackDir || dir === fallbackDir) throw error;
    console.warn(`Cannot write to "${dir}". Falling back to "${fallbackDir}".`);
    fs.mkdirSync(fallbackDir, { recursive: true });
    return fallbackDir;
  }
}

if (!MONGODB_URI) {
  activeDataDir = ensureWritableDir(DATA_DIR, path.join("/tmp", "metagram", "data"));
  dbFile = path.join(activeDataDir, "db.json");
}
activeUploadDir = ensureWritableDir(UPLOAD_DIR, path.join("/tmp", "metagram", "uploads"));

let mongoClient = null;
let stateCollection = null;
let mongoKeepaliveTimer = null;
let adminMongoClient = null;
let adminStateCollection = null;
let adminMongoKeepaliveTimer = null;
let selfPingTimer = null;
let googleSigningKeys = null;
let googleSigningKeysExpiresAt = 0;
let hasPersistedAdminState = false;

const DEFAULT_THEME_TOKENS = Object.freeze({
  primary: "#00a884",
  primaryHover: "#008f6e",
  bg: "#0b141a",
  surface: "#111b21",
  card: "#202c33",
  cardHover: "#2a3942",
  textPrimary: "#e9edef",
  textMuted: "#8696a0",
  textFaint: "#667781",
  bubbleOut: "#005c4b",
  bubbleIn: "#202c33",
  line: "#222d34",
  link: "#53bdeb",
  success: "#00a884",
  warning: "#ffd279",
  danger: "#ea4335",
  info: "#53bdeb"
});

function isValidHexColor(color) {
  return typeof color === "string" && /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color.trim());
}

function normalizeThemeTokens(rawTheme = {}) {
  const result = { ...DEFAULT_THEME_TOKENS };
  if (!rawTheme || typeof rawTheme !== "object") return result;
  for (const [key, defaultVal] of Object.entries(DEFAULT_THEME_TOKENS)) {
    if (rawTheme[key] && isValidHexColor(rawTheme[key])) {
      result[key] = rawTheme[key].trim().toLowerCase();
    }
  }
  return result;
}

const defaultDb = {
  users: [],
  messages: [],
  conversations: [],
  groups: [],
  statuses: [],
  calls: [],
  sharedItems: [],
  pushSubscriptions: [],
  fcmTokens: [],
  admin: {
    loginId: "6388391842",
    email: "yadavabhinav551@gmail.com",
    chatUserId: null,
    passwordHash: bcrypt.hashSync("1234546", 10),
    updatedAt: new Date().toISOString(),
    secretCodeLoginEnabled: false,
    emailOtpEnabled: true,
    browserPlusEnabled: true,
    theme: { ...DEFAULT_THEME_TOKENS },
    signupMode: SIGNUP_MODE_GOOGLE_AND_OTP,
    velonaAiEnabled: true,
    velonaAiUpdatedAt: null,
    animations: { ...DEFAULT_ANIMATIONS },
    hiddenAdminConversationIds: [],
    updateNotify: {
      enabled: false,
      version: 1,
      message: "Please update the app to continue.",
      updatedAt: null
    },
    appUpdateManager: {
      autoRelease: false,
      defaultMode: "optional",
      googlePlayPublishingEnabled: false,
      builds: [],
      activeRelease: null
    }
  }
};

function normalizeDb(raw = {}) {
  const admin = {
    ...defaultDb.admin,
    ...(raw.admin || {}),
    email: raw.admin?.email || defaultDb.admin.email,
    emailOtpEnabled: raw.admin?.emailOtpEnabled !== false,
    browserPlusEnabled: raw.admin?.browserPlusEnabled !== false,
    theme: normalizeThemeTokens(raw.admin?.theme),
    signupMode: [SIGNUP_MODE_GOOGLE_ONLY, SIGNUP_MODE_GOOGLE_AND_OTP].includes(raw.admin?.signupMode)
      ? raw.admin.signupMode
      : defaultDb.admin.signupMode,
    velonaAiEnabled: raw.admin?.velonaAiEnabled !== false,
    velonaAiUpdatedAt: raw.admin?.velonaAiUpdatedAt || null,
    animations: normalizeAnimationSettings(raw.admin?.animations),
    hiddenAdminConversationIds: Array.isArray(raw.admin?.hiddenAdminConversationIds) ? raw.admin.hiddenAdminConversationIds : [],
    updateNotify: {
      ...defaultDb.admin.updateNotify,
      ...((raw.admin || {}).updateNotify || {})
    },
    appUpdateManager: normalizeAppUpdateManager(raw.admin?.appUpdateManager)
  };
  return {
    users: (raw.users || []).map((user) => ({
      ...user,
      lockedChatPin: user.lockedChatPin || null
    })),
    messages: raw.messages || [],
    conversations: (raw.conversations || []).map((conversation) => ({
      ...conversation,
      lockedBy: Array.isArray(conversation.lockedBy) ? conversation.lockedBy : []
    })),
    groups: raw.groups || [],
    statuses: raw.statuses || [],
    calls: Array.isArray(raw.calls) ? raw.calls : [],
    sharedItems: raw.sharedItems || [],
    pushSubscriptions: raw.pushSubscriptions || [],
    fcmTokens: Array.isArray(raw.fcmTokens) ? raw.fcmTokens : [],
    outboxQueue: Array.isArray(raw.outboxQueue) ? raw.outboxQueue : [],
    deadLetterQueue: Array.isArray(raw.deadLetterQueue) ? raw.deadLetterQueue : [],
    admin
  };
}

function loadLocalDb() {
  if (!fs.existsSync(dbFile)) return normalizeDb(defaultDb);
  return normalizeDb(JSON.parse(fs.readFileSync(dbFile, "utf8")));
}

async function loadDb() {
  let initialDb;

  if (MONGODB_URI) {
    try {
      mongoClient = new MongoClient(MONGODB_URI);
      await mongoClient.connect();
      stateCollection = mongoClient.db(MONGODB_DB).collection(MONGODB_COLLECTION);
      const existing = await stateCollection.findOne({ key: "main" });
      if (existing) {
        const { _id, key, ...state } = existing;
        hasPersistedAdminState = true;
        console.log(`Using MongoDB Atlas app database "${MONGODB_DB}".`);
        initialDb = normalizeDb(state);
      } else {
        hasPersistedAdminState = fs.existsSync(dbFile);
        initialDb = loadLocalDb();
        await stateCollection.insertOne({ key: "main", ...initialDb });
        console.log(`Initialized MongoDB Atlas app database "${MONGODB_DB}" from local data.`);
      }
    } catch (error) {
      console.error("App MongoDB connection failed. Check MONGODB_URI, database user password, and Atlas network access.");
      throw error;
    }
  } else {
    if (!fs.existsSync(dbFile)) {
      fs.writeFileSync(dbFile, JSON.stringify(defaultDb, null, 2));
    } else {
      hasPersistedAdminState = true;
    }
    console.log("Using local JSON database. Set MONGODB_URI in production.");
    initialDb = normalizeDb(JSON.parse(fs.readFileSync(dbFile, "utf8")));
  }

  if (MONGODB_ADMIN_URI) {
    try {
      const adminClientOptions = {};
      if (MONGODB_ADMIN_TLS_ALLOW_INVALID_CERTIFICATES) {
        adminClientOptions.tlsAllowInvalidCertificates = true;
      }
      if (MONGODB_ADMIN_TLS_ALLOW_INVALID_HOSTNAMES) {
        adminClientOptions.tlsAllowInvalidHostnames = true;
      }
      adminMongoClient = new MongoClient(MONGODB_ADMIN_URI, adminClientOptions);
      await adminMongoClient.connect();
      adminStateCollection = adminMongoClient.db(MONGODB_ADMIN_DB).collection(MONGODB_ADMIN_COLLECTION);
      const existingAdmin = await adminStateCollection.findOne({ key: "main" });
      if (existingAdmin) {
        const { _id, key, ...adminState } = existingAdmin;
        hasPersistedAdminState = true;
        console.log(`Using MongoDB Atlas admin database "${MONGODB_ADMIN_DB}".`);
        return normalizeDb({ ...initialDb, admin: { ...initialDb.admin, ...(adminState.admin || {}) } });
      }
      await adminStateCollection.insertOne({ key: "main", admin: initialDb.admin });
      console.log(`Initialized MongoDB Atlas admin database "${MONGODB_ADMIN_DB}" from app admin data.`);
      return normalizeDb({ ...initialDb, admin: initialDb.admin });
    } catch (error) {
      console.warn("Admin MongoDB connection failed. Continuing without admin cluster. Check MONGODB_ADMIN_URI, database user password, and Atlas network access.");
      console.warn(error.message || error);
      adminMongoClient = null;
      adminStateCollection = null;
      return normalizeDb(initialDb);
    }
  }

  return normalizeDb(initialDb);
}

function validateEnvConfigOnStartup() {
  console.log("--- METAGRAM MULTI-DATABASE ENV CHECK ---");
  console.log(`[MongoDB Primary]: ${MONGODB_URI ? "CONFIGURED (Atlas)" : "NOT CONFIGURED (Using local JSON buffer)"}`);
  console.log(`[MongoDB Admin]:   ${MONGODB_ADMIN_URI ? "CONFIGURED (Admin Cluster)" : "NOT CONFIGURED (Using app cluster)"}`);
  console.log(`[Neon Postgres]:   ${NEON_DATABASE_URL ? "CONFIGURED (Secondary Relational)" : "NOT CONFIGURED (Optional)"}`);
  console.log(`[Turso libSQL]:    ${TURSO_DATABASE_URL ? "CONFIGURED (Secondary Edge)" : "NOT CONFIGURED (Optional)"}`);
  console.log("-----------------------------------------");
}

function syncPersistedDatabaseSettings() {
  if (db?.admin?.disabledDatabases && typeof db.admin.disabledDatabases === "object") {
    for (const [key, isDisabled] of Object.entries(db.admin.disabledDatabases)) {
      if (databaseRegistry[key] && key !== "mongo_primary") {
        databaseRegistry[key].enabled = !isDisabled;
        if (isDisabled) {
          databaseRegistry[key].status = "disabled";
          databaseRegistry[key].circuitBreaker.state = "DISABLED";
        }
      }
    }
  }
}

let db = await loadDb();
validateEnvConfigOnStartup();
syncPersistedDatabaseSettings();

async function ensureDefaultAdmin() {
  try {
    const desiredLogin = "6388391842";
    const desiredEmail = "yadavabhinav551@gmail.com";
    const desiredPassword = "1234546";
    const missingAdmin = !db?.admin || !db.admin.loginId || !db.admin.email || !db.admin.passwordHash;
    if (missingAdmin) {
      db.admin = db.admin || {};
      db.admin.loginId = db.admin.loginId || desiredLogin;
      db.admin.email = db.admin.email || desiredEmail;
      db.admin.passwordHash = db.admin.passwordHash || await bcrypt.hash(desiredPassword, 10);
      db.admin.updatedAt = new Date().toISOString();
      saveDb();
      console.log("Default admin created because admin data was missing.");
      return;
    }
  } catch (err) {
    console.warn("ensureDefaultAdmin failed:", err && err.message ? err.message : err);
  }
}

let pendingSaveTimer = null;
let saveInFlight = Promise.resolve();
let saveQueuedAgain = false;

await ensureDefaultAdmin();
async function restoreMigratedDefaultAdminPassword() {
  if (
    !hasPersistedAdminState ||
    String(db.admin.loginId || "").trim() !== LEGACY_DEFAULT_ADMIN_LOGIN
    || !db.admin.passwordHash
    || !(await bcrypt.compare(MIGRATED_DEFAULT_ADMIN_PASSWORD, db.admin.passwordHash))
  ) {
    return;
  }

  db.admin.passwordHash = await bcrypt.hash(LEGACY_DEFAULT_ADMIN_PASSWORD, 10);
  db.admin.updatedAt = new Date().toISOString();
  await saveDbAndWait();
  console.log("Restored legacy password for the unchanged default admin account.");
}

await restoreMigratedDefaultAdminPassword();
const privacyUnlockAttempts = new Map();

function serializeDbSnapshot() {
  return JSON.stringify(db, null, 2);
}

async function writeDbFileAsync(serialized) {
  const tempFile = `${dbFile}.tmp`;
  await fs.promises.writeFile(tempFile, serialized);
  await fs.promises.rename(tempFile, dbFile);
}

async function flushDbWriteOnce() {
  if (stateCollection) {
    await stateCollection.replaceOne({ key: "main" }, { key: "main", ...db }, { upsert: true });
  } else {
    await writeDbFileAsync(serializeDbSnapshot());
  }
  if (adminStateCollection) {
    await adminStateCollection.replaceOne({ key: "main" }, { key: "main", admin: db.admin }, { upsert: true });
  }
}

function triggerAsyncDbFlush() {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  saveQueuedAgain = true;
  if (saveInFlight && saveInFlight._draining) return saveInFlight;
  const drain = (async () => {
    while (saveQueuedAgain) {
      saveQueuedAgain = false;
      try {
        await flushDbWriteOnce();
      } catch (error) {
        console.error("Background DB save failed:", error);
      }
    }
  })();
  drain._draining = true;
  saveInFlight = drain.finally(() => {
    drain._draining = false;
  });
  return saveInFlight;
}

function saveDb() {
  if (pendingSaveTimer) return;
  pendingSaveTimer = setTimeout(() => {
    pendingSaveTimer = null;
    triggerAsyncDbFlush();
  }, 45);
  pendingSaveTimer.unref?.();
}

function flushDbSyncForShutdown() {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  if (!stateCollection) {
    try {
      fs.writeFileSync(dbFile, serializeDbSnapshot());
    } catch (error) {
      console.error("Shutdown DB sync save failed:", error);
    }
  }
}

async function saveAppDbAndWait() {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  await saveInFlight.catch(() => {});
  const appState = { key: "main", ...db };
  if (stateCollection) {
    await stateCollection.replaceOne({ key: "main" }, appState, { upsert: true });
  } else {
    await writeDbFileAsync(serializeDbSnapshot());
  }
}

async function saveDbAndWait() {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  await saveInFlight.catch(() => {});
  if (adminStateCollection) {
    await adminStateCollection.replaceOne(
      { key: "main" },
      { key: "main", admin: db.admin },
      { upsert: true }
    );
  }
  await saveAppDbAndWait();
}

async function refreshPersistedAdminState() {
  const collection = adminStateCollection || stateCollection;
  if (!collection) return db.admin;
  const persistedState = await collection.findOne({ key: "main" });
  if (!persistedState?.admin || typeof persistedState.admin !== "object") {
    throw new Error("Persisted admin credentials are missing.");
  }
  db.admin = { ...db.admin, ...persistedState.admin };
  return db.admin;
}

function getPushSubscription(userId) {
  return db.pushSubscriptions.find((item) => item.userId === userId) || null;
}

function savePushSubscription(userId, subscription) {
  const existingIndex = db.pushSubscriptions.findIndex((item) => item.userId === userId && item.endpoint === subscription.endpoint);
  if (existingIndex >= 0) {
    db.pushSubscriptions[existingIndex] = { userId, ...subscription };
  } else {
    db.pushSubscriptions = db.pushSubscriptions.filter((item) => item.userId !== userId || item.endpoint !== subscription.endpoint);
    db.pushSubscriptions.push({ userId, ...subscription });
  }
  saveDb();
}

function removePushSubscription(userId, endpoint) {
  db.pushSubscriptions = db.pushSubscriptions.filter((item) => item.userId !== userId || item.endpoint !== endpoint);
  saveDb();
}

async function sendPushNotification(userId, payload) {
  const user = db.users.find((item) => item.id === userId);
  if (!user || user.notificationEnabled === false) return;
  const subscription = getPushSubscription(userId);
  if (!subscription) return;
  try {
    await webPush.sendNotification(subscription, JSON.stringify(payload));
  } catch (error) {
    console.warn("Push notification failed:", error && error.body ? error.body : error.message || error);
    if (error.statusCode === 410 || error.statusCode === 404) {
      removePushSubscription(userId, subscription.endpoint);
    }
  }
}

function registerFcmToken(userId, { token, deviceId = "", platform = "android", appVersion = "" } = {}) {
  const cleanToken = String(token || "").trim();
  const cleanDeviceId = String(deviceId || "").trim().slice(0, 128);
  const cleanPlatform = String(platform || "android").trim().slice(0, 32) || "android";
  const cleanAppVersion = String(appVersion || "").trim().slice(0, 32);
  if (!cleanToken || cleanToken.length > 4096) return null;

  const now = new Date().toISOString();
  const existing = (db.fcmTokens || []).find((item) => item.token === cleanToken);
  db.fcmTokens = (db.fcmTokens || []).filter((item) => {
    if (!item || !item.token) return false;
    if (item.token === cleanToken) return false;
    if (cleanDeviceId && item.userId === userId && item.deviceId === cleanDeviceId) return false;
    return true;
  });

  const entry = {
    id: existing?.id || crypto.randomUUID(),
    userId,
    token: cleanToken,
    deviceId: cleanDeviceId,
    platform: cleanPlatform,
    appVersion: cleanAppVersion,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  db.fcmTokens.push(entry);
  saveDb();
  return entry;
}

function unregisterFcmToken(userId, { token = "", deviceId = "" } = {}) {
  const cleanToken = String(token || "").trim();
  const cleanDeviceId = String(deviceId || "").trim();
  if (!cleanToken && !cleanDeviceId) return 0;

  const before = (db.fcmTokens || []).length;
  db.fcmTokens = (db.fcmTokens || []).filter((item) => {
    if (!item || item.userId !== userId) return true;
    if (cleanToken && item.token === cleanToken) return false;
    if (cleanDeviceId && item.deviceId === cleanDeviceId) return false;
    return true;
  });
  const removed = before - db.fcmTokens.length;
  if (removed > 0) saveDb();
  return removed;
}

const notificationStreams = new Map();
const recentNotificationEvents = new Map();
let notificationEventSeq = 0;
const NOTIFICATION_EVENT_TTL_MS = 10 * 60 * 1000;
const MAX_RECENT_NOTIFICATION_EVENTS = 30;

function closeNotificationStreamsForUser(userId) {
  if (!userId) return;
  recentNotificationEvents.delete(userId);
  const streams = notificationStreams.get(userId);
  if (!streams) return;
  for (const res of [...streams]) {
    try {
      res.end();
    } catch {
      // ignore closed stream
    }
  }
  notificationStreams.delete(userId);
}

function pruneRecentNotificationEvents(userId, now = Date.now()) {
  const list = recentNotificationEvents.get(userId);
  if (!Array.isArray(list) || !list.length) return [];
  const filtered = list
    .filter((item) => item && now - Number(item.timestamp || 0) <= NOTIFICATION_EVENT_TTL_MS)
    .slice(-MAX_RECENT_NOTIFICATION_EVENTS);
  if (filtered.length) recentNotificationEvents.set(userId, filtered);
  else recentNotificationEvents.delete(userId);
  return filtered;
}

function getPendingNotificationEvents(userId, sinceMs = 0) {
  const list = pruneRecentNotificationEvents(userId);
  const cutoff = Number.isFinite(sinceMs) && sinceMs > 0 ? sinceMs : 0;
  return list.filter((item) => Number(item.timestamp || 0) > cutoff);
}

function emitNotificationToUserStreams(userId, data) {
  if (!userId) return null;
  const recipient = db.users.find((user) => user.id === userId);
  if (!recipient || recipient.deleted || recipient.blocked || recipient.suspended || recipient.notificationEnabled === false) {
    return null;
  }
  const now = Date.now();
  const normalized = fcmService.normalizeFcmData(data);
  if (!normalized.timestamp) normalized.timestamp = String(now);
  const eventTimestamp = Number(normalized.timestamp) || now;
  const eventId = `${eventTimestamp}-${++notificationEventSeq}`;
  const eventPayload = {
    eventId,
    timestamp: eventTimestamp,
    ...normalized
  };

  const existing = pruneRecentNotificationEvents(userId, now);
  existing.push({ eventId, timestamp: eventTimestamp, data: eventPayload });
  recentNotificationEvents.set(userId, existing.slice(-MAX_RECENT_NOTIFICATION_EVENTS));

  const streams = notificationStreams.get(userId);
  if (streams && streams.size > 0) {
    const frame = `id: ${eventId}\nevent: notification\ndata: ${JSON.stringify(eventPayload)}\n\n`;
    for (const res of [...streams]) {
      try {
        res.write(frame);
      } catch {
        streams.delete(res);
      }
    }
    if (streams.size === 0) {
      notificationStreams.delete(userId);
    }
  }
  return eventPayload;
}

function getEligibleFcmRecipientIds(
  recipientIds = [],
  conversationId = null,
  { respectMute = true, respectNotificationSetting = true } = {}
) {
  return [...new Set(recipientIds.filter(Boolean))].filter((recipientId) => {
    const recipient = db.users.find((user) => user.id === recipientId);
    if (!recipient || recipient.deleted || recipient.blocked || recipient.suspended) return false;
    if (respectNotificationSetting && recipient.notificationEnabled === false) return false;
    if (respectMute && conversationId && isConversationMutedForUser(recipient, conversationId)) return false;
    return true;
  });
}

async function sendFcmEventToUsers(
  recipientIds,
  data,
  { conversationId = null, respectMute = true, respectNotificationSetting = true, priority = "high", ttlMs = 24 * 60 * 60 * 1000, collapseKey = undefined, webPushPayload = null } = {}
) {
  const eligibleIds = getEligibleFcmRecipientIds(recipientIds, conversationId, {
    respectMute,
    respectNotificationSetting
  });
  if (!eligibleIds.length) return { sent: 0, failed: 0, removed: 0, streamed: 0 };

  let streamed = 0;
  for (const recipientId of eligibleIds) {
    emitNotificationToUserStreams(recipientId, data);
    streamed += 1;
  }

  if (webPushPayload) {
    Promise.allSettled(eligibleIds.map((recipientId) => sendPushNotification(recipientId, webPushPayload)));
  }

  if (!fcmService.isFcmEnabled()) {
    return { sent: 0, failed: 0, removed: 0, streamed };
  }
  const fcmResult = await fcmService.sendFcmToUsers({
    userIds: eligibleIds,
    db,
    saveDb,
    data,
    priority,
    ttlMs,
    collapseKey
  });
  return { ...fcmResult, streamed };
}

function startMongoKeepalive() {
  if (mongoClient && !mongoKeepaliveTimer && MONGODB_KEEPALIVE_INTERVAL_MS > 0) {
    mongoKeepaliveTimer = setInterval(async () => {
      try {
        await mongoClient.db(MONGODB_DB).command({ ping: 1 });
        console.log("App MongoDB keepalive ping sent.");
      } catch (error) {
        console.error("App MongoDB keepalive ping failed:", error);
      }
    }, MONGODB_KEEPALIVE_INTERVAL_MS);
  }

  if (adminMongoClient && !adminMongoKeepaliveTimer && MONGODB_KEEPALIVE_INTERVAL_MS > 0) {
    adminMongoKeepaliveTimer = setInterval(async () => {
      try {
        await adminMongoClient.db(MONGODB_ADMIN_DB).command({ ping: 1 });
        console.log("Admin MongoDB keepalive ping sent.");
      } catch (error) {
        console.error("Admin MongoDB keepalive ping failed:", error);
      }
    }, MONGODB_KEEPALIVE_INTERVAL_MS);
  }
}

startMongoKeepalive();

function startSelfPing() {
  if (!SELF_PING_ENABLED || !SELF_PING_URL || selfPingTimer || SELF_PING_INTERVAL_MS <= 0) return;
  selfPingTimer = setInterval(async () => {
    try {
      const response = await fetch(SELF_PING_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      console.log(`Self ping ok: ${SELF_PING_URL}`);
    } catch (error) {
      console.error("Self ping failed:", error);
    }
  }, SELF_PING_INTERVAL_MS);
}

function canViewMobile(user, viewer) {
  if (!user) return false;
  if (user.showMobileNumber !== false) return true;
  if (viewer?.role === "admin") return true;
  if (viewer?.id && user.id && viewer.id === user.id) return true;
  return false;
}

function publicUser(user, viewer = null) {
  if (!user) return null;
  const {
    passwordHash,
    hiddenChatSecret,
    privacyCodeHash,
    privacyCodeAdminValue,
    lockedChatPin,
    emailVerificationRequired,
    email,
    conversationPreferences,
    contactAliases,
    ...safe
  } = user;
  safe.hasLockedChatPin = Boolean(lockedChatPin);
  safe.privacyMode = {
    enabled: Boolean(user.privacyMode?.enabled),
    hasCode: Boolean(user.privacyCodeHash),
    autoLockMinutes: Number(user.privacyMode?.autoLockMinutes || 0),
    panicShortcut: user.privacyMode?.panicShortcut || "button"
  };
  safe.messageAutoDelete = {
    enabled: Boolean(user.messageAutoDelete?.enabled),
    ttlHours: Number(user.messageAutoDelete?.ttlHours || 0)
  };
  safe.notificationEnabled = user.notificationEnabled !== false;
  safe.showMobileNumber = user.showMobileNumber !== false;
  if (!canViewMobile(user, viewer)) {
    safe.mobile = "";
  }
  return safe;
}

function normalizeUserId(value = "") {
  return String(value).trim().toLowerCase();
}

function normalizeMobile(value = "") {
  return String(value).replace(/\D/g, "");
}

function isAvailableUserId(userId, excludedUserId = null) {
  return !db.users.some((user) => user.id !== excludedUserId && normalizeUserId(user.userId) === userId);
}

function isAvailableMobile(mobile, excludedUserId = null) {
  const normalizedMobile = normalizeMobile(mobile);
  return !db.users.some((user) => (
    user.id !== excludedUserId
      && normalizedMobile
      && normalizeMobile(user.mobile) === normalizedMobile
  ));
}

function isAvailableEmail(email, excludedUserId = null) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return !db.users.some((user) => (
    user.id !== excludedUserId
      && String(user.email || "").trim().toLowerCase() === normalizedEmail
  ));
}

function signupConflictMessage({ email = "", mobile = "", userId = "" }, excludedUserId = null) {
  const conflicts = [];
  if (email && !isAvailableEmail(email, excludedUserId)) conflicts.push("email address");
  if (mobile && !isAvailableMobile(mobile, excludedUserId)) conflicts.push("phone number");
  if (userId && !isAvailableUserId(userId, excludedUserId)) conflicts.push("username");
  if (!conflicts.length) return "";
  if (conflicts.length === 1) {
    if (conflicts[0] === "email address") return "Email address is already registered. Use another email.";
    if (conflicts[0] === "phone number") return "Phone number is already registered. Use another phone number.";
    return "Username is already taken. Choose a different username.";
  }
  const lastConflict = conflicts.pop();
  return `These details are already in use: ${conflicts.join(", ")} and ${lastConflict}. Choose different details.`;
}

function suggestAvailableUserIds(userId, excludedUserId = null) {
  const suggestions = [];
  const base = userId.replace(/[._]+$/, "") || userId;
  for (const suffix of ["1", "2", "3", "_1", "_2", "2026"]) {
    const stem = base.slice(0, 30 - suffix.length).replace(/[._]+$/, "");
    const candidate = `${stem}${suffix}`;
    if (validUserId(candidate) && isAvailableUserId(candidate, excludedUserId) && !suggestions.includes(candidate)) {
      suggestions.push(candidate);
      if (suggestions.length === 4) break;
    }
  }
  return suggestions;
}

function validUserId(value = "") {
  return /^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])?$/.test(value) && !value.includes("..");
}

function validateUserId(value = "") {
  const userId = normalizeUserId(value);
  if (!validUserId(userId)) {
    return { error: "User ID must be 3-30 characters and can use lowercase letters, numbers, dots, and underscores." };
  }
  return { userId };
}

function ownUser(user) {
  return {
    ...publicUser(user),
    email: String(user.email || ""),
    emailVerificationRequired: Boolean(user.emailVerificationRequired),
    hasHiddenChatSecret: Boolean(user.hiddenChatSecret),
    blockedUserIds: user.blockedUserIds || [],
    hiddenConversationIds: (db.conversations || [])
      .filter((conversation) => !conversation.groupId && conversation.participants.includes(user.id) && isHiddenConversation(conversation, user))
      .map((conversation) => conversation.id)
  };
}

function hiddenChatSecretMatches(user, candidate) {
  if (!user?.hiddenChatSecret) return false;
  return String(candidate || "").normalize("NFC").trim().toLowerCase()
    === String(user.hiddenChatSecret).normalize("NFC").trim().toLowerCase();
}

function adminUser(user) {
  const isOnline = onlineUsers.has(user.id);
  const latestRecord = (user.locationRecords || [])[0] || (user.lastLocation && isValidCoordinates(user.lastLocation.latitude, user.lastLocation.longitude) ? {
    deviceId: "primary-device",
    deviceName: "Primary Device",
    deviceType: "Mobile/Desktop",
    osName: "OS",
    browserName: "Browser",
    latitude: Number(user.lastLocation.latitude),
    longitude: Number(user.lastLocation.longitude),
    accuracy: user.lastLocation.accuracy ? Number(user.lastLocation.accuracy) : null,
    permissionStatus: user.locationPermissionStatus || "granted",
    updatedAt: user.lastLocation.updatedAt || new Date().toISOString()
  } : null);

  const validLocation = latestRecord && isValidCoordinates(latestRecord.latitude, latestRecord.longitude) ? {
    latitude: Number(latestRecord.latitude),
    longitude: Number(latestRecord.longitude),
    accuracy: latestRecord.accuracy ? Number(latestRecord.accuracy) : null,
    deviceName: latestRecord.deviceName || "Device",
    deviceType: latestRecord.deviceType || "Mobile/Desktop",
    updatedAt: latestRecord.updatedAt,
    statusLabel: getLocationStatusLabel(latestRecord.updatedAt, isOnline, latestRecord.permissionStatus || user.locationPermissionStatus),
    isLive: isLocationFresh(latestRecord.updatedAt, isOnline),
    googleMapsUrl: `https://www.google.com/maps?q=${latestRecord.latitude},${latestRecord.longitude}`
  } : null;

  const unavailabilityReason = user.locationPermissionStatus === "denied"
    ? "Location permission not granted by user"
    : (!latestRecord ? "No location recorded yet (waiting for first GPS fix)" : "Location unavailable");

  return {
    ...publicUser(user),
    email: String(user.email || ""),
    online: isOnline,
    lastSeenAt: user.lastSeenAt || null,
    hiddenChatSecret: user.hiddenChatSecret || null,
    hiddenChatCount: (user.hiddenUserIds || []).length,
    hiddenChatUsers: (user.hiddenUserIds || []).map((id) => publicUser(db.users.find((item) => item.id === id))).filter(Boolean),
    deleteHiddenChatsOnSecretReset: Boolean(user.deleteHiddenChatsOnSecretReset),
    hiddenChatSecretResetRequestedAt: user.hiddenChatSecretResetRequestedAt || null,
    privacyUnlockCode: user.privacyCodeAdminValue || null,
    hasPrivacyUnlockCode: Boolean(user.privacyCodeHash),
    location: validLocation,
    locationUnavailabilityReason: unavailabilityReason
  };
}

function signUser(user) {
  return jwt.sign({ id: user.id, role: "user" }, JWT_SECRET, { expiresIn: "3650d" });
}

async function getGoogleSigningKeys(forceRefresh = false) {
  if (!forceRefresh && googleSigningKeys && Date.now() < googleSigningKeysExpiresAt) return googleSigningKeys;
  const response = await fetch(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Google signing keys request failed (${response.status}).`);
  const payload = await response.json();
  if (!Array.isArray(payload.keys)) throw new Error("Google signing keys response is invalid.");
  const cacheControl = response.headers.get("cache-control") || "";
  const maxAgeSeconds = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] || 3600);
  googleSigningKeys = payload.keys;
  googleSigningKeysExpiresAt = Date.now() + Math.max(60, maxAgeSeconds) * 1000;
  return googleSigningKeys;
}

async function verifyGoogleIdToken(idToken, { maxAgeSeconds = null } = {}) {
  if (!GOOGLE_CLIENT_ID) throw new Error("Google sign-in is not configured.");
  if (typeof idToken !== "string" || idToken.length > 12000) throw new Error("Google credential is invalid.");
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Google credential is invalid.");

  let header;
  let claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Google credential is invalid.");
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("Google credential is invalid.");

  let keys = await getGoogleSigningKeys();
  let signingKey = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
  if (!signingKey) {
    keys = await getGoogleSigningKeys(true);
    signingKey = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
    if (!signingKey) throw new Error("Google signing key is unavailable.");
  }
  const publicKey = crypto.createPublicKey({ key: signingKey, format: "jwk" });
  const signatureIsValid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    publicKey,
    Buffer.from(parts[2], "base64url")
  );
  const now = Math.floor(Date.now() / 1000);
  const validIssuer = ["accounts.google.com", "https://accounts.google.com"].includes(claims.iss);
  const azp = typeof claims.azp === "string" ? claims.azp.trim() : "";
  const validAzp = !azp
    || azp === GOOGLE_CLIENT_ID
    || (GOOGLE_ANDROID_CLIENT_ID && azp === GOOGLE_ANDROID_CLIENT_ID)
    || (Boolean(GOOGLE_PROJECT_PREFIX) && azp.startsWith(`${GOOGLE_PROJECT_PREFIX}-`) && azp.endsWith(".apps.googleusercontent.com"));
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";
  if (
    !signatureIsValid
    || !validIssuer
    || claims.aud !== GOOGLE_CLIENT_ID
    || !validAzp
    || !Number.isFinite(claims.exp)
    || claims.exp <= now
    || !Number.isFinite(claims.iat)
    || claims.iat > now + 300
    || (maxAgeSeconds !== null && now - claims.iat > maxAgeSeconds)
    || !emailVerified
    || typeof claims.email !== "string"
    || typeof claims.sub !== "string"
    || !claims.sub
  ) {
    console.warn("verifyGoogleIdToken rejected token", {
      signatureIsValid,
      iss: claims.iss,
      audMatch: claims.aud === GOOGLE_CLIENT_ID,
      validAzp,
      expDelta: Number.isFinite(claims.exp) ? claims.exp - now : null,
      iatDelta: Number.isFinite(claims.iat) ? now - claims.iat : null,
      emailVerified: claims.email_verified
    });
    throw new Error("Google account verification failed.");
  }
  return {
    email: claims.email.trim().toLowerCase(),
    googleSubject: claims.sub,
    displayName: typeof claims.name === "string" ? claims.name.trim().slice(0, 80) : ""
  };
}

function profileIsComplete(user) {
  return Boolean(user?.displayName && user?.mobile && user?.userId);
}

function signAdmin() {
  return jwt.sign({ role: "admin" }, JWT_SECRET, { expiresIn: "8h" });
}

async function verifyAdminCredentials(loginValue, password) {
  await refreshPersistedAdminState();
  const normalizedLogin = String(loginValue || "").trim().toLowerCase();
  const admin = db.admin || {};
  const loginCandidates = [admin.loginId, admin.email]
    .filter(Boolean)
    .map((value) => String(value).trim().toLowerCase());
  const loginMatches = loginCandidates.includes(normalizedLogin);
  if (!loginMatches) return { ok: false, reason: "login-mismatch" };

  return compareAdminPassword(password, admin);
}

async function verifyCurrentAdminPassword(password) {
  await refreshPersistedAdminState();
  return compareAdminPassword(password, db.admin);
}

async function compareAdminPassword(password, admin) {
  if (!admin.passwordHash || !password) return { ok: false, reason: "password-mismatch" };
  try {
    return await bcrypt.compare(password, admin.passwordHash)
      ? { ok: true }
      : { ok: false, reason: "password-mismatch" };
  } catch {
    return { ok: false, reason: "password-mismatch" };
  }
}

function signPrivacy(user) {
  return jwt.sign({ id: user.id, role: "privacy" }, JWT_SECRET, { expiresIn: "30d" });
}

function validPrivacyCode(code) {
  return /^\d{6}$/.test(String(code || "").trim());
}

function validLockPin(code) {
  return String(code || "").trim().length >= 4;
}

async function verifyLockPin(user, code) {
  if (!user?.lockedChatPin || !validLockPin(code)) return false;
  return bcrypt.compare(String(code).trim(), user.lockedChatPin);
}

function lockConversationForUser(conversation, userId) {
  if (!conversation.lockedBy) conversation.lockedBy = [];
  conversation.lockedBy = [...new Set([...conversation.lockedBy, userId])];
}

function unlockConversationForUser(conversation, userId) {
  if (!conversation.lockedBy) return;
  conversation.lockedBy = (conversation.lockedBy || []).filter((id) => id !== userId);
}

function conversationLockedForUser(conversation, user) {
  return Boolean((conversation.lockedBy || []).includes(user.id));
}

function checkPrivacyRateLimit(req, user) {
  const key = `${user.id}:${req.ip}`;
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxAttempts = 8;
  const entry = privacyUnlockAttempts.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  privacyUnlockAttempts.set(key, entry);
  return entry.count <= maxAttempts;
}

function privacyRateLimited(req, user) {
  const entry = privacyUnlockAttempts.get(`${user.id}:${req.ip}`);
  return Boolean(entry && Date.now() <= entry.resetAt && entry.count >= 8);
}

function clearPrivacyRateLimit(req, user) {
  privacyUnlockAttempts.delete(`${user.id}:${req.ip}`);
}

function privacyModeEnabled(user) {
  return Boolean(user?.privacyMode?.enabled && user.privacyCodeHash);
}

function verifyPrivacyToken(user, token) {
  if (!privacyModeEnabled(user)) return true;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return payload.role === "privacy" && payload.id === user.id;
  } catch {
    return false;
  }
}

function emailVerificationTokenIsValid(user, token) {
  if (!user?.email || !token) return false;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const allowedRole = payload.role === "email-verification"
      || (payload.role === "profile-update" && db.admin.emailOtpEnabled !== false);
    return allowedRole
      && payload.id === user.id
      && payload.email === String(user.email).trim().toLowerCase();
  } catch {
    return false;
  }
}

function profileContactTokenIsValid(user, token) {
  if (!user?.email || !token || db.admin.emailOtpEnabled === false) return false;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return payload.role === "profile-contact-change"
      && payload.id === user.id
      && payload.email === String(user.email).trim().toLowerCase()
      && payload.mobile === String(user.mobile || "").trim();
  } catch {
    return false;
  }
}

function requirePrivacyUnlocked(req, res, next) {
  if (verifyPrivacyToken(req.user, req.headers["x-privacy-token"])) return next();
  res.status(423).json({ error: "Privacy session required." });
}

function authUser(req, res, next) {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "");
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.users.find((item) => item.id === payload.id && !item.deleted);
    if (!user || user.blocked || user.suspended) return res.status(403).json({ error: "Account is not active." });
    if (user.emailVerificationRequired && req.path !== "/api/me/verify-email") {
      return res.status(403).json({
        error: "Verify your email with Google before using your account.",
        code: "EMAIL_VERIFICATION_REQUIRED"
      });
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Authentication required." });
  }
}

function authAdmin(req, res, next) {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "") || req.query.token;
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== "admin") throw new Error("not admin");
    next();
  } catch {
    res.status(401).json({ error: "Admin authentication required." });
  }
}

function makeConversation(participants, groupId = null) {
  const normalized = [...new Set(participants)].sort();
  let conversation = db.conversations.find((item) => {
    if (groupId) return item.groupId === groupId;
    return !item.groupId && JSON.stringify(item.participants.sort()) === JSON.stringify(normalized);
  });
  if (!conversation) {
    conversation = {
      id: crypto.randomUUID(),
      participants: normalized,
      groupId,
      pinnedBy: [],
      archivedBy: [],
      createdAt: new Date().toISOString()
    };
    db.conversations.push(conversation);
    saveDb();
  }
  return conversation;
}

function ensureUserCollections(user) {
  user.hiddenUserIds ||= [];
  if (typeof user.deleteHiddenChatsOnSecretReset !== "boolean") user.deleteHiddenChatsOnSecretReset = false;
  user.deletedUserIds ||= [];
  user.blockedUserIds ||= [];
  user.pinnedConversationIds ||= [];
  user.archivedConversationIds ||= [];
  user.conversationPreferences ||= {};
  user.contactAliases ||= {};
  user.starredMessageIds ||= [];
  user.reactionEmojis ||= [];
  user.messageAutoDelete ||= { enabled: false, ttlHours: 0 };
  return user;
}

function ensureConversationCollections(conversation) {
  conversation.pinnedBy ||= [];
  conversation.archivedBy ||= [];
  conversation.lockedBy ||= [];
  return conversation;
}

function ensureGroupCollections(group, ownerId = null) {
  if (!group) return group;
  group.memberIds ||= [];
  group.adminIds ||= [];
  if (ownerId && !group.ownerId) group.ownerId = ownerId;
  if (group.ownerId) group.adminIds = [...new Set([group.ownerId, ...group.adminIds])];
  return group;
}

function groupCanManage(group, userId) {
  ensureGroupCollections(group);
  return Boolean(group?.ownerId === userId || (group?.adminIds || []).includes(userId));
}

const AFTER_VIEWING_TTL = -1;
const activeChatViews = new Map();

function getEffectiveDisappearingHours(user, conversationId, conversation = null) {
  const conv = conversation || db.conversations.find((item) => item.id === conversationId);
  if (conv?.afterViewing === true) return AFTER_VIEWING_TTL;
  const conversationPreferences = user?.conversationPreferences?.[conversationId];
  const hasConversationTtl = conversationPreferences
    && Object.prototype.hasOwnProperty.call(conversationPreferences, "disappearingHours");
  const rawHours = hasConversationTtl
    ? Number(conversationPreferences.disappearingHours || 0)
    : Number(user?.messageAutoDelete?.enabled ? user.messageAutoDelete.ttlHours : 0);
  if (rawHours === AFTER_VIEWING_TTL) return AFTER_VIEWING_TTL;
  return Number.isFinite(rawHours) && rawHours > 0 ? rawHours : 0;
}

function isAfterViewingEnabled(user, conversationId, conversation = null) {
  return getEffectiveDisappearingHours(user, conversationId, conversation) === AFTER_VIEWING_TTL;
}

function isMessageAfterViewingForUser(message, user, conversation = null) {
  if (!message) return false;
  if (message.afterViewing === true) return true;
  return isAfterViewingEnabled(user, message.conversationId, conversation);
}

function setActiveChatView(userId, conversationId, viewSessionId) {
  const cleanSession = String(viewSessionId || "").trim().slice(0, 120);
  if (!userId || !conversationId || !cleanSession) return;
  activeChatViews.set(userId, {
    conversationId,
    viewSessionId: cleanSession,
    updatedAt: Date.now()
  });
}

function clearActiveChatView(userId, conversationId = null, viewSessionId = null) {
  const current = activeChatViews.get(userId);
  if (!current) return;
  if (conversationId && current.conversationId !== conversationId) return;
  if (viewSessionId && current.viewSessionId !== String(viewSessionId).trim().slice(0, 120)) return;
  activeChatViews.delete(userId);
}

function markMessageViewedAfterViewing(message, userId, viewSessionId) {
  if (!message || !userId || message.adminOnly) return false;
  message.afterViewingState ||= {};
  const sessionId = String(viewSessionId || "").trim().slice(0, 120) || "__away__";
  const existing = message.afterViewingState[userId];
  if (existing && existing.sessionId === sessionId) return false;
  message.afterViewingState[userId] = {
    sessionId,
    seenAt: new Date().toISOString()
  };
  return true;
}

const CAPTURE_ALERT_KINDS = new Set(["screenshot", "screen_recording"]);
const CAPTURE_ALERT_DEDUP_MS = 2500;
const CAPTURE_ALERT_EVENT_ID_TTL_MS = 60 * 1000;
const captureAlertDedupMap = new Map();
const captureAlertEventIds = new Map();

function isCaptureAlert(message) {
  return Boolean(message && message.type === "system_event" && CAPTURE_ALERT_KINDS.has(message.eventKind));
}

function hasAllParticipantsViewedAlert(message, conversation = null) {
  if (!isCaptureAlert(message)) return true;
  const conv = conversation || db.conversations.find((item) => item.id === message.conversationId);
  const participants = Array.isArray(conv?.participants) ? conv.participants : [];
  if (participants.length === 0) return false;
  const readSet = new Set(Array.isArray(message.readBy) ? message.readBy : []);
  return participants.every((participantId) => readSet.has(participantId));
}

function isProtectedCaptureAlert(message, conversation = null) {
  return isCaptureAlert(message) && !hasAllParticipantsViewedAlert(message, conversation);
}

function cleanupCaptureAlertDedupCaches(now = Date.now()) {
  for (const [key, entry] of captureAlertDedupMap.entries()) {
    if (now - entry.at > CAPTURE_ALERT_DEDUP_MS * 4) captureAlertDedupMap.delete(key);
  }
  for (const [key, entry] of captureAlertEventIds.entries()) {
    if (now - entry.at > CAPTURE_ALERT_EVENT_ID_TTL_MS) captureAlertEventIds.delete(key);
  }
}

function createAndBroadcastCaptureEvent({
  actorUser,
  conversationId,
  eventKind = "screenshot",
  clientEventId = "",
  source = "android_native"
}) {
  if (!actorUser || actorUser.deleted || actorUser.blocked || actorUser.suspended) {
    return { ok: false, status: 403, error: "Unauthorized" };
  }
  const normalizedKind = CAPTURE_ALERT_KINDS.has(eventKind) ? eventKind : null;
  if (!normalizedKind) {
    return { ok: false, status: 400, error: "Invalid capture event type." };
  }
  const conversation = db.conversations.find(
    (item) => item.id === conversationId && item.participants.includes(actorUser.id)
  );
  if (!conversation) {
    return { ok: false, status: 404, error: "Conversation not found." };
  }

  const nowMs = Date.now();
  cleanupCaptureAlertDedupCaches(nowMs);
  const cleanClientEventId = String(clientEventId || "").trim().slice(0, 120);
  if (cleanClientEventId) {
    const eventKey = `${conversation.id}:${actorUser.id}:${cleanClientEventId}`;
    const existingById = captureAlertEventIds.get(eventKey);
    if (existingById) {
      const existingMsg = db.messages.find((item) => item.id === existingById.messageId);
      if (existingMsg) return { ok: true, message: existingMsg, deduplicated: true };
    }
  }

  const dedupKey = `${conversation.id}:${actorUser.id}:${normalizedKind}`;
  const recent = captureAlertDedupMap.get(dedupKey);
  if (recent && nowMs - recent.at < CAPTURE_ALERT_DEDUP_MS) {
    const existingMsg = db.messages.find((item) => item.id === recent.messageId);
    if (existingMsg) {
      if (cleanClientEventId) {
        captureAlertEventIds.set(`${conversation.id}:${actorUser.id}:${cleanClientEventId}`, {
          messageId: existingMsg.id,
          at: nowMs
        });
      }
      return { ok: true, message: existingMsg, deduplicated: true };
    }
  }

  const actorName = String(actorUser.displayName || actorUser.userId || "User").trim().slice(0, 80) || "User";
  const actionText = normalizedKind === "screen_recording"
    ? `${actorName} started screen recording.`
    : `${actorName} took a screenshot.`;
  const nowIso = new Date(nowMs).toISOString();
  const afterViewingActive = isAfterViewingEnabled(actorUser, conversation.id, conversation);
  const message = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    senderId: actorUser.id,
    type: "system_event",
    eventKind: normalizedKind,
    actorId: actorUser.id,
    actorName,
    source: String(source || "android_native").slice(0, 40),
    text: actionText,
    ...(cleanClientEventId ? { clientEventId: cleanClientEventId } : {}),
    media: null,
    ...(afterViewingActive ? { afterViewing: true } : {}),
    createdAt: nowIso,
    deliveredTo: [],
    deliveredDetails: [],
    deliveryStatusVersion: 1,
    readBy: [actorUser.id],
    readDetails: [{ userId: actorUser.id, at: nowIso }],
    replyTo: null,
    reactions: {},
    deletedFor: [],
    isDeletedBySender: false,
    isDeletedByReceiver: false
  };
  if (afterViewingActive) {
    const actorView = activeChatViews.get(actorUser.id);
    const actorSession = (actorView && actorView.conversationId === conversation.id)
      ? actorView.viewSessionId
      : "__away__";
    markMessageViewedAfterViewing(message, actorUser.id, actorSession);
  }

  db.messages.push(message);
  captureAlertDedupMap.set(dedupKey, { messageId: message.id, at: nowMs });
  if (cleanClientEventId) {
    captureAlertEventIds.set(`${conversation.id}:${actorUser.id}:${cleanClientEventId}`, {
      messageId: message.id,
      at: nowMs
    });
  }
  saveDb();

  io.to([conversation.id, ...conversation.participants]).emit("message:new", message);
  io.to("admins").emit("admin:message", message);

  const recipientIds = conversation.participants.filter((id) => {
    if (id === actorUser.id) return false;
    const recipient = db.users.find((user) => user.id === id);
    if (!recipient) return false;
    return !isConversationMutedForUser(recipient, conversation.id)
      && !isHiddenConversation(conversation, recipient);
  });
  const pushPayload = {
    title: conversation.groupId ? "Metagram Alert" : actorName,
    body: actionText,
    icon: "/icons/icon-192.png",
    tag: conversation.id,
    data: {
      conversationId: conversation.id,
      messageId: message.id,
      eventKind: normalizedKind
    }
  };
  Promise.allSettled(recipientIds.map((recipientId) => sendPushNotification(recipientId, pushPayload)));
  const group = conversation.groupId ? db.groups.find((item) => item.id === conversation.groupId) : null;
  sendFcmEventToUsers(
    recipientIds,
    {
      type: group ? "group" : "message",
      conversationId: conversation.id,
      messageId: message.id,
      senderId: actorUser.id,
      senderName: actorName,
      groupName: group?.name || "",
      title: group ? `${actorName} · ${group.name}` : actorName,
      body: actionText,
      timestamp: String(nowMs)
    },
    { conversationId: conversation.id, collapseKey: `capture_${conversation.id}_${normalizedKind}` }
  ).catch(() => {});

  return { ok: true, message, deduplicated: false };
}

function expireAfterViewingForUser(
  user,
  conversationId = null,
  activeViewSessionId = null,
  onlyMessageIds = null,
  options = {}
) {
  if (!user?.id) return [];
  const cleanActiveSession = String(activeViewSessionId || "").trim().slice(0, 120);
  const idFilter = onlyMessageIds instanceof Set && onlyMessageIds.size > 0 ? onlyMessageIds : null;
  const leavingConversation = Boolean(options?.leavingConversation);
  const conversationCache = new Map();
  const expiredMessages = [];

  for (const message of db.messages) {
    if (message.adminOnly || message.savedState?.saved) continue;
    if (conversationId && message.conversationId !== conversationId) continue;
    if ((message.deletedFor || []).includes(user.id)) continue;

    let conv = conversationCache.get(message.conversationId);
    if (conv === undefined) {
      conv = db.conversations.find((item) => item.id === message.conversationId) || null;
      conversationCache.set(message.conversationId, conv);
    }
    if (isProtectedCaptureAlert(message, conv)) continue;
    if (!isMessageAfterViewingForUser(message, user, conv)) continue;

    const stateEntry = message.afterViewingState?.[user.id] || null;
    const isSameOpenSession = Boolean(
      cleanActiveSession
      && stateEntry
      && stateEntry.sessionId === cleanActiveSession
      && (!conversationId || message.conversationId === conversationId)
    );
    if (isSameOpenSession && !(idFilter && idFilter.has(message.id))) continue;

    const readByUser = (message.readBy || []).includes(user.id);

    let eligible = false;
    if (idFilter && idFilter.has(message.id)) {
      eligible = true;
    } else if (stateEntry) {
      eligible = !cleanActiveSession || stateEntry.sessionId !== cleanActiveSession;
    } else if (leavingConversation && (!cleanActiveSession)) {
      eligible = message.senderId === user.id ? true : readByUser;
    }

    if (!eligible) continue;
    deleteForUser(message, user.id);
    message.disappearedAfterViewingFor = [...new Set([...(message.disappearedAfterViewingFor || []), user.id])];
    if (message.senderId === user.id) message.isDeletedBySender = true;
    else message.isDeletedByReceiver = true;
    if (message.afterViewingState) delete message.afterViewingState[user.id];
    expiredMessages.push(message);
  }
  return expiredMessages;
}

function messageExpiredForUser(message, user) {
  if (isProtectedCaptureAlert(message) || message.savedState?.saved) return false;
  const ttlHours = getEffectiveDisappearingHours(user, message.conversationId);
  if (!Number.isFinite(ttlHours) || ttlHours <= 0) return false;
  const createdAt = new Date(message.createdAt).getTime();
  if (!Number.isFinite(createdAt)) return false;
  return Date.now() - createdAt >= ttlHours * 60 * 60 * 1000;
}

function isConversationMutedForUser(user, conversationId) {
  const preferences = user?.conversationPreferences?.[conversationId];
  if (preferences?.muteForever) return true;
  const muteUntil = new Date(preferences?.muteUntil || 0).getTime();
  return Number.isFinite(muteUntil) && muteUntil > Date.now();
}

function visibleMessages(conversationId, userOrId) {
  const user = typeof userOrId === "string" ? db.users.find((item) => item.id === userOrId) : userOrId;
  const userId = user?.id || userOrId;
  return db.messages
    .filter((message) => message.conversationId === conversationId)
    .filter((message) => !message.adminOnly)
    .filter((message) => !message.deletedFor?.includes(userId))
    .filter((message) => !messageExpiredForUser(message, user))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function otherParticipant(conversation, userId) {
  return conversation.participants.find((id) => id !== userId);
}

function isHiddenConversation(conversation, user) {
  if (conversation.groupId) return false;
  return (user.hiddenUserIds || []).includes(otherParticipant(conversation, user.id));
}

function isDeletedConversation(conversation, user) {
  if (conversation.groupId) return false;
  return (user.deletedUserIds || []).includes(otherParticipant(conversation, user.id));
}

function blockedBetween(userAId, userBId) {
  const userA = db.users.find((item) => item.id === userAId);
  const userB = db.users.find((item) => item.id === userBId);
  return Boolean((userA?.blockedUserIds || []).includes(userBId) || (userB?.blockedUserIds || []).includes(userAId));
}

function buildVisibleMessagesByConversation(conversationIds, userOrId) {
  const user = typeof userOrId === "string" ? db.users.find((item) => item.id === userOrId) : userOrId;
  const userId = user?.id || userOrId;
  const allowedIds = new Set(conversationIds);
  const grouped = new Map();
  for (const id of allowedIds) grouped.set(id, []);
  for (const message of db.messages) {
    if (!allowedIds.has(message.conversationId)) continue;
    if (message.adminOnly) continue;
    if (message.deletedFor?.includes(userId)) continue;
    if (messageExpiredForUser(message, user)) continue;
    grouped.get(message.conversationId).push(message);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }
  return grouped;
}

function hydrateConversation(conversation, user, precomputedMessages = null) {
  ensureUserCollections(user);
  ensureConversationCollections(conversation);
  const messages = precomputedMessages || visibleMessages(conversation.id, user);
  const userById = new Map(db.users.map((item) => [item.id, item]));
  const members = conversation.participants.map((id) => {
    const member = userById.get(id);
    const contactName = !conversation.groupId && id !== user.id ? user.contactAliases?.[id] || "" : "";
    return { ...publicUser(member), contactName, online: onlineUsers.has(id) };
  });
  const preferences = user.conversationPreferences?.[conversation.id] || {};
  const group = conversation.groupId ? ensureGroupCollections(db.groups.find((item) => item.id === conversation.groupId), conversation.participants[0]) : null;
  const unreadCount = messages.filter((message) => message.senderId !== user.id && !(message.readBy || []).includes(user.id)).length;
  const lockedByMe = (conversation.lockedBy || []).includes(user.id);
  return {
    ...conversation,
    members,
    group,
    hidden: isHiddenConversation(conversation, user),
    deletedByMe: isDeletedConversation(conversation, user),
    blockedByMe: !conversation.groupId && (user.blockedUserIds || []).includes(otherParticipant(conversation, user.id)),
    blockedMe: !conversation.groupId && (db.users.find((item) => item.id === otherParticipant(conversation, user.id))?.blockedUserIds || []).includes(user.id),
    pinned: (user.pinnedConversationIds || conversation.pinnedBy || []).includes(conversation.id) || (conversation.pinnedBy || []).includes(user.id),
    favorite: Boolean(preferences.favorite),
    muted: isConversationMutedForUser(user, conversation.id),
    muteUntil: preferences.muteUntil || null,
    muteForever: Boolean(preferences.muteForever),
    aiEnabled: Boolean(preferences.aiEnabled),
    disappearingHours: getEffectiveDisappearingHours(user, conversation.id),
    disappearingMode: isAfterViewingEnabled(user, conversation.id)
      ? "after_viewing"
      : (getEffectiveDisappearingHours(user, conversation.id) > 0 ? "timer" : "off"),
    archived: (user.archivedConversationIds || conversation.archivedBy || []).includes(conversation.id) || (conversation.archivedBy || []).includes(user.id),
    locked: lockedByMe,
    lockedByMe,
    unreadCount,
    lastMessage: messages.at(-1) || null
  };
}

function deleteForUser(message, userId) {
  message.deletedFor = [...new Set([...(message.deletedFor || []), userId])];
}

function deleteHiddenChatsForUser(user) {
  const hiddenIds = new Set(user.hiddenUserIds || []);
  const hiddenConversationIds = new Set(db.conversations
    .filter((conversation) => !conversation.groupId && conversation.participants.includes(user.id))
    .filter((conversation) => hiddenIds.has(otherParticipant(conversation, user.id)))
    .map((conversation) => conversation.id));
  for (const message of db.messages) {
    if (hiddenConversationIds.has(message.conversationId) && !isProtectedCaptureAlert(message)) {
      deleteForUser(message, user.id);
    }
  }
  user.hiddenUserIds = [];
}

function mediaKindFromMime(mimeType = "") {
  return mimeType.startsWith("audio/")
    ? "audio"
    : mimeType.startsWith("image/")
      ? "image"
      : mimeType.startsWith("video/")
        ? "video"
        : "document";
}

function normalizeUploadedMediaMimeType(file) {
  const mimeType = String(file.mimetype || "").split(";")[0].trim().toLowerCase();
  if (mimeType && !["application/octet-stream", "binary/octet-stream", "text/plain"].includes(mimeType)) {
    return file.mimetype;
  }

  const extension = path.extname(file.originalname || "").toLowerCase();
  if (extension === ".weba" || /^(audio|voice)-/i.test(file.originalname || "")) return "audio/webm";
  if (extension === ".webm") return "video/webm";
  return file.mimetype || "application/octet-stream";
}

function mediaFromFile(file) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const audioExtensions = new Set([".mp3", ".m4a", ".aac", ".wav", ".ogg", ".opus", ".flac", ".weba"]);
  const videoExtensions = new Set([".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".3gp", ".mpeg", ".mpg"]);
  const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic", ".heif"]);
  const mimeType = normalizeUploadedMediaMimeType(file);
  let kind = mediaKindFromMime(mimeType);

  if (kind === "document") {
    if (audioExtensions.has(extension)) kind = "audio";
    if (videoExtensions.has(extension)) kind = "video";
    if (imageExtensions.has(extension)) kind = "image";
  }

  return {
    kind,
    url: `/uploads/${file.filename}`,
    originalName: file.originalname,
    mimeType,
    size: file.size
  };
}

function findStoredMediaForUpload(filename) {
  const url = `/uploads/${filename}`;
  const messageMedia = db.messages.find((message) => message.media?.url === url)?.media;
  if (messageMedia) return messageMedia;
  const statusMedia = db.statuses.find((status) => status.media?.url === url)?.media;
  if (statusMedia) return statusMedia;
  for (const item of db.sharedItems || []) {
    const mediaItems = Array.isArray(item.media) ? item.media : [item.media];
    const found = mediaItems.find((media) => media?.url === url);
    if (found) return found;
  }
  return null;
}

async function migrateStoredMediaForPlayback(media) {
  if (!media?.url?.startsWith("/uploads/")) return false;
  const originalUrl = media.url;
  const filename = path.basename(originalUrl);
  const filePath = path.join(activeUploadDir, filename);
  if (!fs.existsSync(filePath)) return false;

  const file = {
    filename,
    path: filePath,
    originalname: media.originalName || filename,
    mimetype: media.mimeType || "",
    size: fs.statSync(filePath).size
  };
  const normalizedMimeType = normalizeUploadedMediaMimeType(file).split(";")[0].trim().toLowerCase();
  if (!["video/webm", "audio/webm", "audio/mp4"].includes(normalizedMimeType)) return false;

  await prepareRecordingFileForPlayback(file);
  const replacement = mediaFromFile(file);
  const replaceMedia = (storedMedia) => {
    if (storedMedia?.url !== originalUrl) return;
    Object.assign(storedMedia, replacement);
  };
  for (const message of db.messages) replaceMedia(message.media);
  for (const status of db.statuses || []) replaceMedia(status.media);
  for (const item of db.sharedItems || []) {
    for (const sharedMedia of Array.isArray(item.media) ? item.media : [item.media]) replaceMedia(sharedMedia);
  }
  return true;
}

function userLabel(userId) {
  const user = db.users.find((item) => item.id === userId);
  return user ? `${user.displayName} (${user.userId || user.mobile})` : `Removed user (${userId})`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function removeUploadedMediaFile(media) {
  const url = media?.url;
  if (!url?.startsWith("/uploads/")) return;
  const isReferenced = (db.messages || []).some((message) => message.media?.url === url)
    || (db.statuses || []).some((status) => status.media?.url === url)
    || (db.sharedItems || []).some((item) => {
      const mediaItems = Array.isArray(item.media) ? item.media : [item.media];
      return mediaItems.some((itemMedia) => itemMedia?.url === url);
    })
    || (db.users || []).some((user) => user.avatarUrl === url);
  if (isReferenced) return;
  const filename = path.basename(url);
  const filePath = path.join(activeUploadDir, filename);
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (error) {
    console.error(`Could not remove media file "${filename}":`, error);
  }
}

function removeMessageMediaFiles(messages) {
  for (const message of messages) removeUploadedMediaFile(message.media);
}

function clearUploadDirectory() {
  if (!fs.existsSync(activeUploadDir)) return;
  for (const entry of fs.readdirSync(activeUploadDir, { withFileTypes: true })) {
    const filePath = path.join(activeUploadDir, entry.name);
    try {
      fs.rmSync(filePath, { recursive: true, force: true });
    } catch (error) {
      console.error(`Failed to remove upload "${filePath}":`, error);
    }
  }
}

function activeStatuses() {
  const now = Date.now();
  const previousStatuses = db.statuses || [];
  const expiredStatuses = [];
  db.statuses = previousStatuses.filter((status) => {
    const expiresAt = new Date(status.expiresAt || new Date(new Date(status.createdAt).getTime() + STATUS_EXPIRE_MS)).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= now) {
      expiredStatuses.push(status);
      return false;
    }
    return true;
  });
  for (const status of expiredStatuses) removeUploadedMediaFile(status.media);
  if (expiredStatuses.length) saveDb();
  return db.statuses;
}

function statusContactIds(userId) {
  const contactIds = new Set();
  for (const conversation of db.conversations) {
    if (conversation.groupId || conversation.participants.length !== 2 || !conversation.participants.includes(userId)) continue;
    for (const participantId of conversation.participants) {
      if (participantId === userId) continue;
      const participant = db.users.find((user) => user.id === participantId);
      if (
        participant
        && !participant.deleted
        && !participant.blocked
        && !participant.suspended
        && !blockedBetween(userId, participantId)
      ) {
        contactIds.add(participantId);
      }
    }
  }
  return contactIds;
}

function canSeeStatus(status, user) {
  return status.userId === user.id || statusContactIds(status.userId).has(user.id);
}

function recordStatusView(status, user) {
  if (status.userId === user.id) return false;
  status.viewedBy ||= [];
  if (status.viewedBy.some((view) => view.userId === user.id)) return false;
  status.viewedBy.push({ userId: user.id, at: new Date().toISOString() });
  return true;
}

function statusViewers(status, { includeOwner = false } = {}) {
  return (status.viewedBy || [])
    .filter((view) => includeOwner || view.userId !== status.userId)
    .map((view) => {
      const user = db.users.find((item) => item.id === view.userId);
      if (!user || user.deleted) return null;
      return { user: publicUser(user), at: view.at };
    })
    .filter(Boolean);
}

function statusResponse(status, viewerUser) {
  const isOwner = status.userId === viewerUser.id;
  const viewers = statusViewers(status);
  const reactions = status.reactions || [];
  const replies = status.replies || [];
  const visibleReplies = isOwner ? replies : replies.filter((reply) => reply.userId === viewerUser.id);
  const { viewedBy: _viewedBy, ...safeStatus } = status;
  return {
    ...safeStatus,
    reactions: isOwner
      ? reactions.map((reaction) => ({
        ...reaction,
        user: publicUser(db.users.find((user) => user.id === reaction.userId))
      })).filter((reaction) => reaction.user)
      : undefined,
    myReaction: reactions.find((reaction) => reaction.userId === viewerUser.id)?.emoji || null,
    replies: visibleReplies.map((reply) => ({
      ...reply,
      user: publicUser(db.users.find((user) => user.id === reply.userId))
    })).filter((reply) => reply.user),
    media: status.media?.kind === "video" ? { ...status.media, clipTo: STATUS_VIDEO_MAX_SECONDS } : status.media,
    user: publicUser(db.users.find((user) => user.id === status.userId)),
    viewedByMe: isOwner || (status.viewedBy || []).some((view) => view.userId === viewerUser.id),
    viewerCount: isOwner ? viewers.length : 0,
    reactionCount: isOwner ? reactions.length : 0,
    replyCount: isOwner ? replies.length : visibleReplies.length,
    viewers: isOwner ? viewers : undefined,
    canDelete: isOwner
  };
}

function emitStatusToContacts(eventName, status) {
  const recipientIds = new Set([status.userId, ...statusContactIds(status.userId)]);
  for (const userId of recipientIds) {
    const user = db.users.find((item) => item.id === userId);
    if (user) io.to(userId).emit(eventName, { status: statusResponse(status, user) });
  }
}

async function closeUserSessions(user, reason = "Account is not active.") {
  recordUserLogoutSession(user, null, "revoked");
  io.to(user.id).emit("account:disabled", { reason });
  const sockets = await io.in(user.id).fetchSockets();
  for (const socket of sockets) {
    socket.disconnect(true);
  }
  onlineUsers.delete(user.id);
}

function buildExportHtml() {
  const exportedAt = new Date().toLocaleString();
  const userRows = db.users.map((user) => `
    <tr>
      <td>${escapeHtml(user.displayName)}</td>
      <td>${escapeHtml(user.userId)}</td>
      <td>${escapeHtml(user.mobile)}</td>
      <td>${user.deleted ? "Deleted" : user.blocked ? "Blocked" : user.suspended ? "Suspended" : "Active"}</td>
      <td>${escapeHtml(user.createdAt || "")}</td>
    </tr>
  `).join("");
  const chatSections = db.conversations.map((conversation) => {
    const title = conversation.groupId
      ? escapeHtml(db.groups.find((group) => group.id === conversation.groupId)?.name || "Group")
      : escapeHtml(conversation.participants.map(userLabel).join(" <-> "));
    const messages = db.messages
      .filter((message) => message.conversationId === conversation.id)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .map((message) => {
        const reactions = Object.entries(message.reactions || {})
          .map(([userId, emoji]) => `${emoji} ${userLabel(userId)}`)
          .join(", ");
        return `
          <tr>
            <td>${escapeHtml(new Date(message.createdAt).toLocaleString())}</td>
            <td>${escapeHtml(userLabel(message.senderId))}</td>
            <td>${escapeHtml(message.text || message.media?.originalName || "")}</td>
            <td>${escapeHtml(message.replyTo ? `${message.replyTo.senderName}: ${message.replyTo.text || message.replyTo.mediaName || "Message"}` : "")}</td>
            <td>${escapeHtml(reactions)}</td>
            <td>${escapeHtml(message.media?.kind || "text")}</td>
            <td>${message.deletedFor?.length || 0}</td>
          </tr>
        `;
      }).join("");
    return `
      <section>
        <h2>${title}</h2>
        <table>
          <thead><tr><th>Time</th><th>Sender</th><th>Message / File</th><th>Reply To</th><th>Reactions</th><th>Type</th><th>Hidden For</th></tr></thead>
          <tbody>${messages || `<tr><td colspan="7">No messages.</td></tr>`}</tbody>
        </table>
      </section>
    `;
  }).join("");
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Metagram Chat Export</title>
    <style>
      body { font-family: Arial, sans-serif; color: #17201d; margin: 24px; }
      h1 { margin-bottom: 4px; }
      section { margin-top: 28px; page-break-inside: avoid; }
      table { border-collapse: collapse; width: 100%; margin-top: 10px; }
      th, td { border: 1px solid #d7dedb; padding: 8px; text-align: left; vertical-align: top; }
      th { background: #eef4f1; }
      .muted { color: #66736f; }
    </style>
  </head>
  <body>
    <h1>Metagram Chat Export</h1>
    <p class="muted">Exported at ${escapeHtml(exportedAt)}</p>
    <section>
      <h2>Users</h2>
      <table>
        <thead><tr><th>Name</th><th>User ID</th><th>Mobile</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>${userRows || `<tr><td colspan="5">No users.</td></tr>`}</tbody>
      </table>
    </section>
    ${chatSections || "<section><h2>Chats</h2><p>No conversations.</p></section>"}
  </body>
</html>`;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  perMessageDeflate: false,
  pingInterval: 15000,
  pingTimeout: 10000
});
const onlineUsers = new Map();

function markUserOnline(userId, socketId) {
  const sockets = onlineUsers.get(userId) || new Set();
  sockets.add(socketId);
  onlineUsers.set(userId, sockets);
}

function markUserOffline(userId, socketId) {
  const sockets = onlineUsers.get(userId);
  if (!sockets) return true;
  sockets.delete(socketId);
  if (sockets.size) return false;
  onlineUsers.delete(userId);
  return true;
}
const typingTimers = new Map();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, activeUploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname)}`)
});
const upload = multer({ storage, limits: { fileSize: UPLOAD_FILE_SIZE_LIMIT } });
const shareUpload = multer({ storage, limits: { fileSize: UPLOAD_FILE_SIZE_LIMIT, files: 20 } });

function handleMulterUpload(uploadHandler, { redirectOnError = false } = {}) {
  return (req, res, next) => {
    uploadHandler(req, res, (error) => {
      if (!error) return next();
      const message = error.code === "LIMIT_FILE_SIZE"
        ? `File is too large. Maximum allowed size is ${Math.round(UPLOAD_FILE_SIZE_LIMIT / 1024 / 1024)} MB.`
        : error.message || "File upload failed.";
      if (redirectOnError) {
        return res.redirect(303, `/?shareError=${encodeURIComponent(message)}`);
      }
      return res.status(400).json({ error: message });
    });
  };
}

app.use(cors());
app.use(express.json({ limit: "25mb" }));
app.get("/uploads/:filename", (req, res, next) => {
  activeStatuses();
  const filename = path.basename(req.params.filename);
  const status = db.statuses.find((item) => item.media?.url === `/uploads/${filename}`);
  if (!status) return next();
  authUser(req, res, () => requirePrivacyUnlocked(req, res, () => {
    if (!canSeeStatus(status, req.user)) return res.status(404).json({ error: "Media not found." });
    next();
  }));
}, async (req, res, next) => {
  const filename = path.basename(req.params.filename);
  const media = findStoredMediaForUpload(filename);
  const filePath = path.join(activeUploadDir, filename);
  if (!fs.existsSync(filePath)) {
    if (media) return res.status(404).json({ error: "Media file not found." });
    return next();
  }
  const mimeType = media
    ? normalizeUploadedMediaMimeType({ mimetype: media.mimeType, originalname: media.originalName || filename })
    : normalizeUploadedMediaMimeType({ mimetype: "", originalname: filename });
  if (media && ["video/webm", "audio/webm", "audio/mp4"].includes(mimeType.split(";")[0].trim().toLowerCase())) {
    try {
      await migrateStoredMediaForPlayback(media);
      if (media.url !== `/uploads/${filename}`) return res.redirect(302, media.url);
    } catch (error) {
      console.error("Stored recording conversion failed:", error.message || error);
      return res.status(500).json({ error: "Recording could not be prepared for playback." });
    }
  }
  if (!/^(audio|video)\//.test(mimeType)) return next();
  res.setHeader("Content-Type", mimeType.split(";")[0]);
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) next(error);
  });
});
app.use("/uploads", express.static(activeUploadDir));
app.get("/uploads/:filename", (req, res) => {
  const label = (req.params.filename || "U").slice(0, 1).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#d7ebe3"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="34" font-weight="700" fill="#0f6b5a">${escapeHtml(label)}</text></svg>`;
  res.type("image/svg+xml").send(svg);
});
app.use(express.static(path.join(__dirname, "public")));

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

function getIceServersConfig() {
  const defaultStun = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" }
  ];
  const configured = [];
  if (process.env.ICE_SERVERS_JSON) {
    try {
      const parsed = JSON.parse(process.env.ICE_SERVERS_JSON);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && (typeof item.urls === "string" || Array.isArray(item.urls))) {
            configured.push(item);
          }
        }
      }
    } catch {
    }
  }
  if (process.env.TURN_URL) {
    const turnEntry = { urls: process.env.TURN_URL };
    if (process.env.TURN_USERNAME) turnEntry.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) turnEntry.credential = process.env.TURN_CREDENTIAL;
    configured.push(turnEntry);
  }
  return configured.length ? [...defaultStun, ...configured] : defaultStun;
}

app.get("/api/app-config", (_req, res) => {
  const updateNotify = db.admin.updateNotify || defaultDb.admin.updateNotify;
  res.json({
    googleClientId: GOOGLE_CLIENT_ID,
    emailOtpEnabled: db.admin.emailOtpEnabled !== false,
    browserPlusEnabled: db.admin.browserPlusEnabled !== false,
    theme: normalizeThemeTokens(db.admin.theme),
    signupMode: db.admin.signupMode || defaultDb.admin.signupMode,
    velonaAiEnabled: isVelonaAiGloballyEnabled(),
    animations: normalizeAnimationSettings(db.admin.animations),
    iceServers: getIceServersConfig(),
    updateNotify: {
      enabled: Boolean(updateNotify.enabled),
      version: Number(updateNotify.version || 1),
      message: updateNotify.message || defaultDb.admin.updateNotify.message,
      updatedAt: updateNotify.updatedAt || null
    }
  });
});

app.get("/api/app-update/manifest", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(buildPublicAppUpdateManifest(db.admin.appUpdateManager));
});

app.get(ADMIN_ENTRY, (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

function isValidEmail(email) {
  return String(email || "").length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

async function issueEmailAuthOtp(req, res, email, purpose, payload = null) {
  const rateLimitKey = `${purpose}:${email}`;
  const lastRequestedAt = emailAuthOtpRequests.get(rateLimitKey) || 0;
  const waitMs = EMAIL_AUTH_OTP_REQUEST_INTERVAL_MS - (Date.now() - lastRequestedAt);
  if (waitMs > 0) {
    res.status(429).json({ error: `Wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.` });
    return false;
  }
  emailAuthOtpRequests.set(rateLimitKey, Date.now());
  const code = String(crypto.randomInt(100000, 1000000));
  try {
    const emailPurpose = purpose === "signup"
      ? "sign-up verification"
      : purpose === "profile-update"
        ? "profile change verification"
        : purpose === "password-reset"
          ? "password recovery"
          : purpose === "profile-account-change"
            ? "account detail change verification"
          : "sign-in";
    await sendEmailOtp(email, code, emailPurpose);
  } catch (error) {
    emailAuthOtpRequests.delete(rateLimitKey);
    if (error.code !== "SMTP_NOT_CONFIGURED") {
      console.error("Email authentication code delivery failed:", emailDeliveryDiagnostics(error));
    }
    res.status(error.code === "SMTP_NOT_CONFIGURED" ? 503 : 502).json({
      error: emailDeliveryError(error)
    });
    return false;
  }
  const otpKey = `${purpose}:${email}`;
  emailAuthOtps.set(otpKey, {
    codeHash: crypto.createHash("sha256").update(code).digest("hex"),
    expiresAt: Date.now() + EMAIL_AUTH_OTP_TTL_MS,
    attempts: 0,
    payload
  });
  res.json({ ok: true, email, expiresInSeconds: EMAIL_AUTH_OTP_TTL_MS / 1000 });
  return true;
}

function verifyEmailAuthOtp(email, purpose, submittedCode) {
  const otpKey = `${purpose}:${email}`;
  const entry = emailAuthOtps.get(otpKey);
  if (!entry || Date.now() >= entry.expiresAt) {
    emailAuthOtps.delete(otpKey);
    return { error: "Code expired. Request a new email code." };
  }
  const code = String(submittedCode || "").trim();
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your email." };
  entry.attempts += 1;
  const submittedHash = crypto.createHash("sha256").update(code).digest("hex");
  const matches = crypto.timingSafeEqual(Buffer.from(submittedHash, "hex"), Buffer.from(entry.codeHash, "hex"));
  if (!matches) {
    if (entry.attempts >= 5) emailAuthOtps.delete(otpKey);
    return { error: entry.attempts >= 5 ? "Too many incorrect attempts. Request a new email code." : "Incorrect email code." };
  }
  emailAuthOtps.delete(otpKey);
  return { entry };
}

function emailOtpMatches(code, codeHash) {
  const normalizedCode = String(code || "").trim();
  if (!/^\d{6}$/.test(normalizedCode) || typeof codeHash !== "string" || !/^[a-f0-9]{64}$/.test(codeHash)) {
    return false;
  }
  const submittedHash = crypto.createHash("sha256").update(normalizedCode).digest();
  return crypto.timingSafeEqual(submittedHash, Buffer.from(codeHash, "hex"));
}

app.post("/api/auth/email/signup/request", async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email OTP sign-up is disabled. Create an account with a password instead." });
  }
  if ((db.admin.signupMode || defaultDb.admin.signupMode) !== SIGNUP_MODE_GOOGLE_AND_OTP) {
    return res.status(403).json({ error: "Account creation is currently available only through Google sign-up." });
  }
  const email = String(req.body.email || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim();
  const mobile = String(req.body.mobile || "").trim();
  const calculatorLockPassword = String(req.body.calculatorLockPassword || "").trim();
  const userIdResult = validateUserId(req.body.userId);
  if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (!displayName || displayName.length > 80) return res.status(400).json({ error: "Name is required and must be 80 characters or fewer." });
  if (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
  if (calculatorLockPassword && !validPrivacyCode(calculatorLockPassword)) {
    return res.status(400).json({ error: "Optional calculator lock password must be exactly 6 digits." });
  }
  const conflict = signupConflictMessage({ email, mobile, userId: userIdResult.userId });
  if (conflict) {
    return res.status(409).json({ error: conflict });
  }
  return issueEmailAuthOtp(req, res, email, "signup", {
    email,
    displayName,
    mobile,
    userId: userIdResult.userId,
    calculatorLockPassword
  });
});

app.post("/api/auth/email/signup/complete", async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email OTP sign-up is disabled. Create an account with a password instead." });
  }
  if ((db.admin.signupMode || defaultDb.admin.signupMode) !== SIGNUP_MODE_GOOGLE_AND_OTP) {
    return res.status(403).json({ error: "Account creation is currently available only through Google sign-up." });
  }
  const email = String(req.body.email || "").trim().toLowerCase();
  const result = verifyEmailAuthOtp(email, "signup", req.body.code);
  if (result.error) return res.status(401).json({ error: result.error });
  const signup = result.entry.payload;
  if (!signup || signup.email !== email) return res.status(400).json({ error: "Sign-up details expired. Request a new email code." });
  const conflict = signupConflictMessage({ email, mobile: signup.mobile, userId: signup.userId });
  if (conflict) {
    return res.status(409).json({ error: conflict });
  }
  const privacyCodeHash = signup.calculatorLockPassword
    ? await bcrypt.hash(signup.calculatorLockPassword, 10)
    : null;
  const conflictAfterHash = signupConflictMessage({ email, mobile: signup.mobile, userId: signup.userId });
  if (conflictAfterHash) {
    return res.status(409).json({ error: conflictAfterHash });
  }
  const user = {
    id: crypto.randomUUID(),
    displayName: signup.displayName,
    mobile: signup.mobile,
    userId: signup.userId,
    email,
    emailVerifiedAt: new Date().toISOString(),
    passwordHash: null,
    googleSubject: null,
    blocked: false,
    suspended: false,
    deleted: false,
    hiddenUserIds: [],
    blockedUserIds: [],
    deletedUserIds: [],
    pinnedConversationIds: [],
    archivedConversationIds: [],
    starredMessageIds: [],
    reactionEmojis: [],
    messageAutoDelete: { enabled: false, ttlHours: 0 },
    statusText: "",
    statusUpdatedAt: null,
    avatarUrl: null,
    hiddenChatSecret: null,
    notificationEnabled: true,
    lockedChatPin: null,
    privacyMode: { enabled: Boolean(privacyCodeHash), autoLockMinutes: 0, panicShortcut: "button" },
    privacyCodeHash,
    privacyCodeAdminValue: null,
    createdAt: new Date().toISOString(),
    lastSeenAt: null
  };
  db.users.push(user);
  recordUserLoginSession(user, req, "Email OTP");
  saveDb();
  res.json({ token: signUser(user), privacyToken: signPrivacy(user), user: ownUser(user) });
});

app.post("/api/auth/manual-signup", async (req, res) => {
  if (db.admin.emailOtpEnabled !== false) {
    return res.status(403).json({ error: "Manual sign-up without email OTP is available only when email OTP is disabled." });
  }
  if ((db.admin.signupMode || defaultDb.admin.signupMode) === SIGNUP_MODE_GOOGLE_ONLY) {
    return res.status(403).json({ error: "Account creation is currently available only through Google sign-up." });
  }
  const email = String(req.body.email || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim();
  const mobile = String(req.body.mobile || "").trim();
  const password = String(req.body.password || "");
  const calculatorLockPassword = String(req.body.calculatorLockPassword || "").trim();
  const userIdResult = validateUserId(req.body.userId);
  if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (!displayName || displayName.length > 80) return res.status(400).json({ error: "Name is required and must be 80 characters or fewer." });
  if (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Login password must be between 8 and 128 characters." });
  }
  if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
  if (calculatorLockPassword && !validPrivacyCode(calculatorLockPassword)) {
    return res.status(400).json({ error: "Optional calculator lock password must be exactly 6 digits." });
  }
  const conflict = signupConflictMessage({ email, mobile, userId: userIdResult.userId });
  if (conflict) {
    return res.status(409).json({ error: conflict });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const privacyCodeHash = calculatorLockPassword
    ? await bcrypt.hash(calculatorLockPassword, 10)
    : null;
  const conflictAfterHash = signupConflictMessage({ email, mobile, userId: userIdResult.userId });
  if (conflictAfterHash) {
    return res.status(409).json({ error: conflictAfterHash });
  }
  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    displayName,
    mobile,
    userId: userIdResult.userId,
    email,
    emailVerifiedAt: null,
    emailVerificationRequired: true,
    passwordHash,
    googleSubject: null,
    blocked: false,
    suspended: false,
    deleted: false,
    hiddenUserIds: [],
    blockedUserIds: [],
    deletedUserIds: [],
    pinnedConversationIds: [],
    archivedConversationIds: [],
    starredMessageIds: [],
    reactionEmojis: [],
    messageAutoDelete: { enabled: false, ttlHours: 0 },
    statusText: "",
    statusUpdatedAt: null,
    avatarUrl: null,
    hiddenChatSecret: null,
    notificationEnabled: true,
    lockedChatPin: null,
    privacyMode: { enabled: Boolean(privacyCodeHash), autoLockMinutes: 0, panicShortcut: "button" },
    privacyCodeHash,
    privacyCodeAdminValue: null,
    createdAt: now,
    lastSeenAt: null
  };
  db.users.push(user);
  saveDb();
  res.status(201).json({ ok: true, email, userId: user.userId });
});

app.post("/api/auth/email/login/request", async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email OTP login is disabled. Sign in with your password." });
  }
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) return res.status(400).json({ error: "Enter the email address linked to your account." });
  const user = db.users.find((item) => String(item.email || "").trim().toLowerCase() === email);
  if (!user || user.deleted || user.blocked || user.suspended) {
    return res.status(404).json({ error: "No active account is linked to this email address." });
  }
  if (user.emailVerificationRequired) {
    return res.status(403).json({ error: "Sign in with your password and verify your email with Google first." });
  }
  return issueEmailAuthOtp(req, res, email, "login");
});

app.post("/api/auth/email/login/verify", (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email OTP login is disabled. Sign in with your password." });
  }
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  const result = verifyEmailAuthOtp(email, "login", req.body.code);
  if (result.error) return res.status(401).json({ error: result.error });
  const user = db.users.find((item) => String(item.email || "").trim().toLowerCase() === email);
  if (!user || user.deleted || user.blocked || user.suspended) {
    return res.status(403).json({ error: "Account is blocked, suspended, or no longer active." });
  }
  if (user.emailVerificationRequired) {
    return res.status(403).json({ error: "Sign in with your password and verify your email with Google first." });
  }
  recordUserLoginSession(user, req, "Email OTP");
  res.json({ token: signUser(user), privacyToken: signPrivacy(user), user: ownUser(user) });
});

app.post("/api/signup", async (req, res) => {
  res.status(410).json({ error: "Use email verification or Google sign-up to create an account." });
});

const googleCctRelays = new Map();
const GOOGLE_CCT_RELAY_TTL_MS = 2 * 60 * 1000;

function pruneGoogleCctRelays(now = Date.now()) {
  for (const [key, entry] of googleCctRelays) {
    if (!entry || now >= entry.expiresAt) {
      googleCctRelays.delete(key);
    }
  }
}

app.get("/.well-known/assetlinks.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.calculator.app",
        sha256_cert_fingerprints: [
          "80:7B:4F:71:98:E0:88:AA:30:D3:AB:22:28:6B:CB:0B:81:0B:A8:44:27:03:5C:86:F5:DC:17:9B:E3:4C:36:2D"
        ]
      }
    }
  ]);
});

app.post("/api/auth/google/cct-relay", (req, res) => {
  const stateKey = String(req.body?.state || "").trim();
  const flow = String(req.body?.flow || "auth").trim() || "auth";
  const credential = String(req.body?.credential || "").trim();
  if (!stateKey || stateKey.length < 16 || stateKey.length > 128 || !credential || credential.length > 12000) {
    return res.status(400).json({ error: "Invalid Google auth relay payload." });
  }
  const now = Date.now();
  pruneGoogleCctRelays(now);
  if (googleCctRelays.size >= 500) {
    const oldestKey = googleCctRelays.keys().next().value;
    if (oldestKey) googleCctRelays.delete(oldestKey);
  }
  googleCctRelays.set(stateKey, {
    flow,
    credential,
    expiresAt: now + GOOGLE_CCT_RELAY_TTL_MS
  });
  res.json({ ok: true });
});

app.get("/api/auth/google/cct-relay", (req, res) => {
  const stateKey = String(req.query?.state || "").trim();
  if (!stateKey || stateKey.length < 16 || stateKey.length > 128) {
    return res.status(400).json({ error: "Invalid state." });
  }
  const now = Date.now();
  pruneGoogleCctRelays(now);
  const entry = googleCctRelays.get(stateKey);
  if (!entry || now >= entry.expiresAt) {
    googleCctRelays.delete(stateKey);
    return res.json({ pending: true });
  }
  googleCctRelays.delete(stateKey);
  res.json({ ok: true, flow: entry.flow, credential: entry.credential });
});

app.post("/api/auth/google", async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: "Google sign-in is not configured. Set GOOGLE_CLIENT_ID on the server." });
  }
  let identity;
  try {
    identity = await verifyGoogleIdToken(req.body.credential);
  } catch (error) {
    console.error("Google sign-in verification failed:", error.message || error);
    return res.status(401).json({ error: "Could not verify this Google account. Please try again." });
  }

  if (identity.email === String(db.admin.email || "").trim().toLowerCase()) {
    return res.json({
      token: signAdmin(),
      admin: true,
      account: { loginId: db.admin.loginId, email: db.admin.email }
    });
  }

  const user = db.users.find((item) => (
    item.googleSubject === identity.googleSubject
    || String(item.email || "").trim().toLowerCase() === identity.email
  ));
  if (user && (user.deleted || user.blocked || user.suspended)) {
    return res.status(403).json({ error: "Account is blocked or suspended." });
  }

  if (user && profileIsComplete(user)) {
    if (!user.googleSubject || user.email !== identity.email) {
      user.googleSubject = identity.googleSubject;
      user.email = identity.email;
    }
    if (user.emailVerificationRequired) {
      user.emailVerificationRequired = false;
      user.emailVerifiedAt = new Date().toISOString();
    }
    recordUserLoginSession(user, req, "Google OAuth");
    saveDb();
    return res.json({
      token: signUser(user),
      privacyToken: signPrivacy(user),
      user: ownUser(user)
    });
  }

  const setupToken = jwt.sign({
    role: "google-onboarding",
    googleSubject: identity.googleSubject,
    email: identity.email,
    existingUserId: user?.id || null
  }, JWT_SECRET, { expiresIn: "15m" });
  res.json({ setupToken, email: identity.email, displayName: user?.displayName || identity.displayName });
});

app.post("/api/auth/google/check-user-id", (req, res) => {
  let setup;
  try {
    setup = jwt.verify(req.body.setupToken, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Google sign-in expired. Please choose your Google account again." });
  }
  if (setup.role !== "google-onboarding" || !setup.email || !setup.googleSubject) {
    return res.status(401).json({ error: "Google sign-in is required to check username availability." });
  }

  const userIdResult = validateUserId(req.body.userId);
  if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
  const linkedUser = db.users.find((item) => (
    item.googleSubject === setup.googleSubject
    || String(item.email || "").trim().toLowerCase() === String(setup.email).toLowerCase()
  ));
  const user = setup.existingUserId
    ? db.users.find((item) => item.id === setup.existingUserId)
    : linkedUser;
  if (setup.existingUserId && (!user || user.deleted || user.blocked || user.suspended)) {
    return res.status(403).json({ error: "Account is not active." });
  }

  const userId = userIdResult.userId;
  if (isAvailableUserId(userId, user?.id)) {
    return res.json({ available: true, userId, suggestions: [] });
  }
  return res.json({
    available: false,
    userId,
    suggestions: suggestAvailableUserIds(userId, user?.id)
  });
});

app.post("/api/auth/manual-signup/check-availability", (req, res) => {
  if (db.admin.emailOtpEnabled !== false) {
    return res.status(403).json({ error: "Manual sign-up availability checks are only available when email OTP is disabled." });
  }
  if ((db.admin.signupMode || defaultDb.admin.signupMode) === SIGNUP_MODE_GOOGLE_ONLY) {
    return res.status(403).json({ error: "Account creation is currently available only through Google sign-up." });
  }

  const now = Date.now();
  const rateLimitKey = req.ip || req.socket.remoteAddress || "unknown";
  let rateLimit = manualSignupAvailabilityRequests.get(rateLimitKey);
  if (!rateLimit || now >= rateLimit.resetAt) {
    rateLimit = { count: 0, resetAt: now + MANUAL_SIGNUP_AVAILABILITY_WINDOW_MS };
  }
  rateLimit.count += 1;
  manualSignupAvailabilityRequests.set(rateLimitKey, rateLimit);
  if (rateLimit.count > MANUAL_SIGNUP_AVAILABILITY_MAX_REQUESTS) {
    return res.status(429).json({ error: "Too many availability checks. Please wait a minute and try again." });
  }
  if (manualSignupAvailabilityRequests.size > 5000) {
    for (const [key, entry] of manualSignupAvailabilityRequests) {
      if (now >= entry.resetAt) manualSignupAvailabilityRequests.delete(key);
    }
  }

  const email = String(req.body.email || "").trim().toLowerCase();
  const mobile = String(req.body.mobile || "").trim();
  const userIdResult = validateUserId(req.body.userId);
  if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
  if (email && !isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (mobile && (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15)) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }

  const userId = userIdResult.userId;
  const emailAvailable = email ? isAvailableEmail(email) : null;
  const mobileAvailable = mobile ? isAvailableMobile(mobile) : null;
  const userIdAvailable = isAvailableUserId(userId);
  return res.json({
    available: emailAvailable !== false && mobileAvailable !== false && userIdAvailable,
    emailAvailable,
    mobileAvailable,
    userIdAvailable,
    userId,
    suggestions: userIdAvailable ? [] : suggestAvailableUserIds(userId)
  });
});

app.post("/api/auth/google/complete-profile", async (req, res) => {
  let setup;
  try {
    setup = jwt.verify(req.body.setupToken, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Google sign-in expired. Please choose your Google account again." });
  }
  if (setup.role !== "google-onboarding" || !setup.email || !setup.googleSubject) {
    return res.status(401).json({ error: "Google sign-in is required to create an account." });
  }

  const displayName = String(req.body.displayName || "").trim();
  const mobile = String(req.body.mobile || "").trim();
  const password = String(req.body.password || "");
  const calculatorLockPassword = String(req.body.calculatorLockPassword || "").trim();
  const userIdResult = validateUserId(req.body.userId);
  if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
  if (!displayName || displayName.length > 80) {
    return res.status(400).json({ error: "Name is required and must be 80 characters or fewer." });
  }
  if (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Login password must be between 8 and 128 characters." });
  }
  if (calculatorLockPassword && !validPrivacyCode(calculatorLockPassword)) {
    return res.status(400).json({ error: "Optional calculator lock password must be exactly 6 digits." });
  }

  const userId = userIdResult.userId;
  const linkedUser = db.users.find((item) => (
    item.googleSubject === setup.googleSubject
    || String(item.email || "").trim().toLowerCase() === String(setup.email).toLowerCase()
  ));
  const user = setup.existingUserId
    ? db.users.find((item) => item.id === setup.existingUserId)
    : linkedUser;
  if (setup.existingUserId && (!user || user.deleted || user.blocked || user.suspended)) {
    return res.status(403).json({ error: "Account is not active." });
  }
  if (!setup.existingUserId && user && profileIsComplete(user)) {
    return res.status(409).json({ error: "This Google account already has a profile. Sign in with Google." });
  }
  const conflict = signupConflictMessage({ email: setup.email, mobile, userId }, user?.id);
  if (conflict) {
    return res.status(409).json({ error: conflict });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const privacyCodeHash = calculatorLockPassword
    ? await bcrypt.hash(calculatorLockPassword, 10)
    : null;
  const accountCreatedDuringSetup = db.users.some((item) => (
    item.id !== user?.id
      && (
        item.googleSubject === setup.googleSubject
        || String(item.email || "").trim().toLowerCase() === String(setup.email).toLowerCase()
      )
  ));
  if (accountCreatedDuringSetup) {
    return res.status(409).json({ error: "This Google account already has a profile. Sign in with Google." });
  }
  const conflictAfterHash = signupConflictMessage({ email: setup.email, mobile, userId }, user?.id);
  if (conflictAfterHash) {
    return res.status(409).json({ error: conflictAfterHash });
  }
  const updatedUser = user || {
    id: crypto.randomUUID(),
    blocked: false,
    suspended: false,
    deleted: false,
    hiddenUserIds: [],
    blockedUserIds: [],
    deletedUserIds: [],
    pinnedConversationIds: [],
    archivedConversationIds: [],
    starredMessageIds: [],
    reactionEmojis: [],
    messageAutoDelete: { enabled: false, ttlHours: 0 },
    statusText: "",
    statusUpdatedAt: null,
    avatarUrl: null,
    hiddenChatSecret: null,
    notificationEnabled: true,
    lockedChatPin: null,
    createdAt: new Date().toISOString(),
    lastSeenAt: null
  };
  Object.assign(updatedUser, {
    displayName,
    mobile,
    userId,
    email: setup.email,
    googleSubject: setup.googleSubject,
    passwordHash,
    privacyMode: {
      enabled: Boolean(calculatorLockPassword),
      autoLockMinutes: 0,
      panicShortcut: "button"
    },
    privacyCodeHash,
    privacyCodeAdminValue: null
  });
  if (!user) db.users.push(updatedUser);
  saveDb();
  res.json({
    token: signUser(updatedUser),
    privacyToken: signPrivacy(updatedUser),
    user: ownUser(updatedUser)
  });
});

app.post("/api/login", async (req, res) => {
  const { login, password = "" } = req.body;
  let adminResult;
  try {
    adminResult = await verifyAdminCredentials(login, password);
  } catch (error) {
    console.error("Could not verify admin login against persisted credentials:", error.message || error);
    return res.status(503).json({ error: "Admin credentials could not be checked. Please try again." });
  }
  if (adminResult.ok) {
    return res.json({
      token: signAdmin(),
      admin: true,
      account: { loginId: db.admin.loginId, email: db.admin.email }
    });
  }

  const loginId = normalizeUserId(login);
  const normalizedLogin = String(login || "").trim().toLowerCase();
  const user = db.users.find((item) => (
    !item.deleted && (
      normalizeUserId(item.userId) === loginId
      || (normalizeMobile(login).length >= 7 && normalizeMobile(item.mobile) === normalizeMobile(login))
      || (item.email && String(item.email).toLowerCase() === normalizedLogin)
    )
  ));
  const passwordMatches = Boolean(user?.passwordHash && password && await bcrypt.compare(password, user.passwordHash));
  let calculatorCodeMatches = false;
  if (db.admin.secretCodeLoginEnabled && user && password) {
    const candidateCode = String(password || "").trim();
    if (user.privacyCodeHash) {
      calculatorCodeMatches = await bcrypt.compare(candidateCode, user.privacyCodeHash);
    }
    if (!calculatorCodeMatches && user.privacyCodeAdminValue) {
      calculatorCodeMatches = (user.privacyCodeAdminValue === candidateCode);
    }
    if (!calculatorCodeMatches && hiddenChatSecretMatches(user, candidateCode)) {
      calculatorCodeMatches = true;
    }
  }
  if (!user || (!passwordMatches && !calculatorCodeMatches)) return res.status(401).json({ error: "Invalid credentials." });
  if (user.blocked || user.suspended) return res.status(403).json({ error: "Account is blocked or suspended." });
  if (user.emailVerificationRequired) {
    recordUserLoginSession(user, req, calculatorCodeMatches ? "Calculator Code" : "Password");
    return res.json({
      token: signUser(user),
      privacyToken: signPrivacy(user),
      user: ownUser(user),
      emailVerificationRequired: true
    });
  }
  recordUserLoginSession(user, req, calculatorCodeMatches ? "Calculator Code" : "Password");
  res.json({
    token: signUser(user),
    privacyToken: signPrivacy(user),
    user: ownUser(user)
  });
});

app.post(["/api/auth/logout", "/api/logout"], authUser, (req, res) => {
  recordUserLogoutSession(req.user, null, "logged_out");
  res.json({ ok: true });
});

app.get("/api/me", authUser, (req, res) => {
  res.json({ user: ownUser(req.user), token: signUser(req.user) });
});

app.post("/api/account/delete-request", authUser, async (req, res) => {
  const verification = await verifyUserIdentity(req.user, req.body.password);
  if (!verification.ok) {
    return res.status(401).json({ error: verification.error });
  }

  if (req.user.deletionRequest && req.user.deletionRequest.status === "pending") {
    return res.json({ ok: true, deletionRequest: req.user.deletionRequest, message: "A deletion request is already pending." });
  }

  const now = new Date();
  const scheduledDeletionAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  req.user.deletionRequest = {
    id: crypto.randomUUID(),
    status: "pending",
    requestedAt: now.toISOString(),
    scheduledDeletionAt,
    cancelledAt: null,
    cancellationSource: null,
    cancelledByAdminId: null,
    completedAt: null
  };

  saveDb();
  res.json({ ok: true, deletionRequest: req.user.deletionRequest });
});

app.post("/api/account/cancel-deletion", authUser, async (req, res) => {
  if (!req.user.deletionRequest || req.user.deletionRequest.status !== "pending") {
    return res.status(400).json({ error: "No pending account deletion request found." });
  }

  req.user.deletionRequest.status = "cancelled";
  req.user.deletionRequest.cancelledAt = new Date().toISOString();
  req.user.deletionRequest.cancellationSource = "user";

  saveDb();
  res.json({ ok: true, message: "Account deletion request cancelled successfully." });
});

app.post("/api/account/deactivate", authUser, async (req, res) => {
  const verification = await verifyUserIdentity(req.user, req.body.password);
  if (!verification.ok) {
    return res.status(401).json({ error: verification.error });
  }

  req.user.accountStatus = "deactivated";
  req.user.deactivatedAt = new Date().toISOString();

  await closeUserSessions(req.user, "Your account has been temporarily deactivated.");
  saveDb();

  res.json({ ok: true, message: "Your account has been temporarily deactivated." });
});

app.post("/api/account/reactivate", authUser, async (req, res) => {
  req.user.accountStatus = "active";
  req.user.reactivatedAt = new Date().toISOString();
  saveDb();

  io.emit("presence", presencePayload());
  res.json({
    ok: true,
    message: "Your account has been reactivated successfully.",
    token: signUser(req.user),
    user: ownUser(req.user)
  });
});

app.get("/api/push/vapid-public-key", authUser, (_req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

app.post("/api/push/subscribe", authUser, (req, res) => {
  const subscription = req.body.subscription;
  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ error: "Subscription object is required." });
  }
  if (req.user.notificationEnabled === false) {
    removePushSubscription(req.user.id, subscription.endpoint);
    return res.json({ ok: true, notificationEnabled: false });
  }
  savePushSubscription(req.user.id, subscription);
  res.json({ ok: true, notificationEnabled: true });
});

app.post("/api/push/unsubscribe", authUser, (req, res) => {
  const endpoint = req.body.endpoint;
  if (!endpoint) {
    return res.status(400).json({ error: "Subscription endpoint is required." });
  }
  removePushSubscription(req.user.id, endpoint);
  res.json({ ok: true });
});

app.get("/api/push/fcm/status", authUser, (req, res) => {
  const status = fcmService.getFcmStatus();
  const registeredCount = (db.fcmTokens || []).filter((item) => item.userId === req.user.id).length;
  res.json({
    enabled: status.enabled,
    registeredCount,
    notificationEnabled: req.user.notificationEnabled !== false
  });
});

app.post("/api/push/fcm/register", authUser, (req, res) => {
  const token = String(req.body?.token || "").trim();
  if (!token || token.length > 4096) {
    return res.status(400).json({ error: "Valid FCM token is required." });
  }
  const entry = registerFcmToken(req.user.id, {
    token,
    deviceId: req.body?.deviceId,
    platform: req.body?.platform || "android",
    appVersion: req.body?.appVersion
  });
  res.json({
    ok: Boolean(entry),
    fcmEnabled: fcmService.isFcmEnabled(),
    notificationEnabled: req.user.notificationEnabled !== false
  });
});

app.post("/api/push/fcm/unregister", authUser, (req, res) => {
  const token = String(req.body?.token || "").trim();
  const deviceId = String(req.body?.deviceId || "").trim();
  if (!token && !deviceId) {
    return res.status(400).json({ error: "FCM token or deviceId is required." });
  }
  const removed = unregisterFcmToken(req.user.id, { token, deviceId });
  res.json({ ok: true, removed });
});

app.get("/api/notifications/stream", authUser, (req, res) => {
  if (req.user.notificationEnabled === false) {
    return res.status(204).end();
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  let streams = notificationStreams.get(req.user.id);
  if (!streams) {
    streams = new Set();
    notificationStreams.set(req.user.id, streams);
  }
  streams.add(res);

  res.write(`: connected\n\n`);
  res.write(`event: ready\ndata: ${JSON.stringify({
    serverTime: Date.now(),
    fcmEnabled: fcmService.isFcmEnabled(),
    notificationEnabled: true
  })}\n\n`);

  const rawSince = req.query.since || String(req.headers["last-event-id"] || "").split("-")[0];
  const sinceMs = Number(rawSince || 0);
  if (Number.isFinite(sinceMs) && sinceMs > 0) {
    const missed = getPendingNotificationEvents(req.user.id, sinceMs);
    for (const item of missed) {
      res.write(`id: ${item.eventId}\nevent: notification\ndata: ${JSON.stringify(item.data)}\n\n`);
    }
  }

  const keepaliveTimer = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepaliveTimer);
    }
  }, 25000);

  const cleanup = () => {
    clearInterval(keepaliveTimer);
    const current = notificationStreams.get(req.user.id);
    if (current) {
      current.delete(res);
      if (current.size === 0) {
        notificationStreams.delete(req.user.id);
      }
    }
  };
  req.on("close", cleanup);
  res.on("close", cleanup);
});

app.get("/api/notifications/poll", authUser, (req, res) => {
  const enabled = req.user.notificationEnabled !== false;
  const sinceMs = Number(req.query.since || 0);
  res.json({
    enabled,
    fcmEnabled: fcmService.isFcmEnabled(),
    serverTime: Date.now(),
    events: enabled ? getPendingNotificationEvents(req.user.id, sinceMs).map((item) => item.data) : []
  });
});

app.post("/api/calls/reject", authUser, (req, res) => {
  const conversationId = String(req.body?.conversationId || "").trim();
  const targetUserId = String(req.body?.targetUserId || "").trim();
  if (!conversationId || !targetUserId) {
    return res.status(400).json({ error: "conversationId and targetUserId are required." });
  }
  const conversation = db.conversations.find(
    (item) => item.id === conversationId && !item.groupId && item.participants.includes(req.user.id) && item.participants.includes(targetUserId)
  );
  if (!conversation) {
    return res.status(404).json({ error: "Call conversation not found." });
  }
  io.to(targetUserId).emit("call:rejected", { conversationId, fromUserId: req.user.id });
  sendFcmEventToUsers(
    [targetUserId, req.user.id],
    {
      type: "call_ended",
      conversationId,
      senderId: req.user.id,
      senderName: req.user.displayName || req.user.userId || "User",
      callStatus: "rejected",
      timestamp: String(Date.now())
    },
    { conversationId, respectMute: false, ttlMs: 60000 }
  ).catch(() => {});
  res.json({ ok: true });
});

app.post("/api/me/verify-email", authUser, async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: "Email verification is unavailable. Google sign-in is not configured on the server." });
  }

  let identity;
  try {
    identity = await verifyGoogleIdToken(req.body.credential, { maxAgeSeconds: 5 * 60 });
  } catch (error) {
    console.error("Profile email verification failed:", error.message || error);
    return res.status(401).json({ error: "Google could not verify this email. Please try again." });
  }

  const pendingVerification = Boolean(req.user.emailVerificationRequired);
  if (!pendingVerification) {
    return res.status(403).json({ error: "Use the account details editor to change your email address." });
  }
  if (db.users.some((user) => (
    user.id !== req.user.id
      && String(user.email || "").trim().toLowerCase() === identity.email
  ))) {
    return res.status(409).json({ error: "This verified email is already linked to another account." });
  }

  req.user.email = identity.email;
  req.user.googleSubject = identity.googleSubject;
  req.user.emailVerifiedAt = new Date().toISOString();
  req.user.emailVerificationRequired = false;
  saveDb();
  const issuedAt = Math.floor(Date.now() / 1000);
  const emailVerificationToken = jwt.sign({
    role: "email-verification",
    id: req.user.id,
    email: identity.email,
    iat: issuedAt
  }, JWT_SECRET, { expiresIn: "10m" });
  res.json({
    email: identity.email,
    user: ownUser(req.user),
    emailVerificationToken,
    expiresAt: new Date((issuedAt + 10 * 60) * 1000).toISOString()
  });
});

app.post("/api/me/profile-otp/request", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Profile email-code verification is disabled by the administrator." });
  }
  const email = String(req.user.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Add and verify an email address before requesting a profile verification code." });
  }
  return issueEmailAuthOtp(req, res, email, "profile-update", { userId: req.user.id });
});

app.post("/api/me/profile-otp/verify", authUser, requirePrivacyUnlocked, (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Profile email-code verification is disabled by the administrator." });
  }
  const email = String(req.user.email || "").trim().toLowerCase();
  const result = verifyEmailAuthOtp(email, "profile-update", req.body.code);
  if (result.error) return res.status(401).json({ error: result.error });
  if (result.entry.payload?.userId !== req.user.id) {
    return res.status(401).json({ error: "This verification code does not match your account. Request a new code." });
  }
  const issuedAt = Math.floor(Date.now() / 1000);
  const emailVerificationToken = jwt.sign({
    role: "profile-update",
    id: req.user.id,
    email,
    iat: issuedAt
  }, JWT_SECRET, { expiresIn: "10m" });
  res.json({
    emailVerificationToken,
    expiresAt: new Date((issuedAt + 10 * 60) * 1000).toISOString()
  });
});

app.post("/api/me/contact-otp/request", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Contact changes by email code are disabled by the administrator." });
  }
  const currentEmail = String(req.user.email || "").trim().toLowerCase();
  if (!req.user.emailVerifiedAt || !isValidEmail(currentEmail)) {
    return res.status(403).json({ error: "Verify your current email before changing account contact details." });
  }
  const currentPassword = String(req.body.currentPassword || "");
  if (!req.user.passwordHash || !currentPassword) {
    return res.status(400).json({ error: "Your current password is required before changing your email or phone number." });
  }
  if (currentPassword.length > 128) {
    return res.status(400).json({ error: "Current password must be 128 characters or fewer." });
  }
  const now = Date.now();
  let passwordFailures = profileContactPasswordFailures.get(req.user.id);
  if (passwordFailures?.lockedUntil > now) {
    return res.status(429).json({ error: "Too many incorrect password attempts. Try again in 15 minutes." });
  }
  if (!passwordFailures || passwordFailures.resetAt <= now) {
    passwordFailures = { attempts: 0, resetAt: now + 15 * 60 * 1000, lockedUntil: 0 };
    profileContactPasswordFailures.set(req.user.id, passwordFailures);
  }
  if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    passwordFailures.attempts += 1;
    if (passwordFailures.attempts >= 5) {
      passwordFailures.lockedUntil = now + 15 * 60 * 1000;
      return res.status(429).json({ error: "Too many incorrect password attempts. Try again in 15 minutes." });
    }
    return res.status(403).json({ error: "Current password is incorrect." });
  }
  profileContactPasswordFailures.delete(req.user.id);

  const requestedEmail = req.body.email === undefined
    ? currentEmail
    : String(req.body.email || "").trim().toLowerCase();
  const requestedMobile = req.body.mobile === undefined
    ? String(req.user.mobile || "").trim()
    : String(req.body.mobile || "").trim();
  const emailChanged = requestedEmail !== currentEmail;
  const mobileChanged = normalizeMobile(requestedMobile) !== normalizeMobile(req.user.mobile);
  if (!emailChanged && !mobileChanged) {
    return res.status(400).json({ error: "No email address or phone number changes were provided." });
  }
  if (emailChanged && !isValidEmail(requestedEmail)) {
    return res.status(400).json({ error: "Enter a valid new email address." });
  }
  if (emailChanged && !isAvailableEmail(requestedEmail, req.user.id)) {
    return res.status(409).json({ error: "This email address is already linked to another account." });
  }
  const normalizedMobile = normalizeMobile(requestedMobile);
  if (normalizedMobile.length < 7 || normalizedMobile.length > 15) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (mobileChanged && !isAvailableMobile(requestedMobile, req.user.id)) {
    return res.status(409).json({ error: "This phone number is already linked to another account." });
  }
  const lastRequestedAt = profileContactOtpRequests.get(req.user.id) || 0;
  const waitSeconds = Math.ceil((EMAIL_AUTH_OTP_REQUEST_INTERVAL_MS - (now - lastRequestedAt)) / 1000);
  if (waitSeconds > 0) {
    return res.status(429).json({ error: `Wait ${waitSeconds} seconds before requesting another code.` });
  }

  const currentCode = String(crypto.randomInt(100000, 1000000));
  const newEmailCode = emailChanged ? String(crypto.randomInt(100000, 1000000)) : null;
  profileContactOtpRequests.set(req.user.id, now);
  try {
    await sendEmailOtp(currentEmail, currentCode, "account contact change");
    if (newEmailCode) await sendEmailOtp(requestedEmail, newEmailCode, "new email address verification");
  } catch (error) {
    if (error.code !== "SMTP_NOT_CONFIGURED") {
      console.error("Profile contact verification code delivery failed:", emailDeliveryDiagnostics(error));
    }
    return res.status(error.code === "SMTP_NOT_CONFIGURED" ? 503 : 502).json({
      error: emailDeliveryError(error)
    });
  }
  profileContactOtps.set(req.user.id, {
    currentEmail,
    requestedEmail,
    requestedMobile,
    currentCodeHash: crypto.createHash("sha256").update(currentCode).digest("hex"),
    newEmailCodeHash: newEmailCode
      ? crypto.createHash("sha256").update(newEmailCode).digest("hex")
      : null,
    expiresAt: Date.now() + EMAIL_AUTH_OTP_TTL_MS,
    attempts: 0
  });
  res.json({
    ok: true,
    currentEmail,
    newEmail: newEmailCode ? requestedEmail : null,
    expiresInSeconds: EMAIL_AUTH_OTP_TTL_MS / 1000
  });
});

app.post("/api/me/contact-otp/verify", authUser, requirePrivacyUnlocked, (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Contact changes by email code are disabled by the administrator." });
  }
  const entry = profileContactOtps.get(req.user.id);
  if (!entry || Date.now() >= entry.expiresAt) {
    profileContactOtps.delete(req.user.id);
    return res.status(401).json({ error: "Contact verification expired. Request new email codes." });
  }
  const submittedEmail = req.body.email === undefined
    ? String(req.user.email || "").trim().toLowerCase()
    : String(req.body.email || "").trim().toLowerCase();
  const submittedMobile = req.body.mobile === undefined
    ? String(req.user.mobile || "").trim()
    : String(req.body.mobile || "").trim();
  if (
    entry.currentEmail !== String(req.user.email || "").trim().toLowerCase()
    || entry.requestedEmail !== submittedEmail
    || entry.requestedMobile !== submittedMobile
  ) {
    profileContactOtps.delete(req.user.id);
    return res.status(409).json({ error: "Contact details changed after codes were sent. Request new codes." });
  }

  entry.attempts += 1;
  const matchesCode = (submittedCode, expectedHash) => {
    const code = String(submittedCode || "").trim();
    if (!/^\d{6}$/.test(code) || !expectedHash) return false;
    const submittedHash = crypto.createHash("sha256").update(code).digest("hex");
    return crypto.timingSafeEqual(Buffer.from(submittedHash, "hex"), Buffer.from(expectedHash, "hex"));
  };
  const currentCodeValid = matchesCode(req.body.currentCode, entry.currentCodeHash);
  const newEmailCodeValid = entry.newEmailCodeHash
    ? matchesCode(req.body.newEmailCode, entry.newEmailCodeHash)
    : true;
  if (!currentCodeValid || !newEmailCodeValid) {
    if (entry.attempts >= 5) profileContactOtps.delete(req.user.id);
    return res.status(401).json({
      error: entry.attempts >= 5
        ? "Too many incorrect attempts. Request new email codes."
        : "One or more email codes are incorrect."
    });
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const contactChangeToken = jwt.sign({
    role: "profile-contact-change",
    id: req.user.id,
    currentEmail: entry.currentEmail,
    email: entry.requestedEmail,
    mobile: entry.requestedMobile,
    iat: issuedAt
  }, JWT_SECRET, { expiresIn: "10m" });
  profileContactOtps.delete(req.user.id);
  res.json({
    contactChangeToken,
    expiresAt: new Date((issuedAt + 10 * 60) * 1000).toISOString()
  });
});

app.post("/api/me/password/change", authUser, requirePrivacyUnlocked, async (req, res) => {
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");
  if (!req.user.passwordHash || !currentPassword) {
    return res.status(400).json({ error: "Current password is required." });
  }
  if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    return res.status(403).json({ error: "Current password is incorrect." });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: "New password must be between 8 and 128 characters." });
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/me/password-reset/request", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email-code password recovery is disabled by the administrator. Use Google verification." });
  }
  const email = String(req.user.email || "").trim().toLowerCase();
  if (!req.user.emailVerifiedAt || !isValidEmail(email)) {
    return res.status(403).json({ error: "A verified email address is required to recover your password." });
  }
  return issueEmailAuthOtp(req, res, email, "password-reset", { userId: req.user.id });
});

app.post("/api/me/password-reset/verify", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email-code password recovery is disabled by the administrator." });
  }
  const email = String(req.user.email || "").trim().toLowerCase();
  const newPassword = String(req.body.newPassword || "");
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: "New password must be between 8 and 128 characters." });
  }
  const result = verifyEmailAuthOtp(email, "password-reset", req.body.code);
  if (result.error) return res.status(401).json({ error: result.error });
  if (result.entry.payload?.userId !== req.user.id) {
    return res.status(401).json({ error: "This recovery code does not match your account. Request a new code." });
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/me/password-reset/google", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: "Google password recovery is unavailable on this server." });
  }
  let identity;
  try {
    identity = await verifyGoogleIdToken(req.body.credential, { maxAgeSeconds: 5 * 60 });
  } catch (error) {
    console.error("Google password recovery verification failed:", error.message || error);
    return res.status(401).json({ error: "Google could not verify this account. Please try again." });
  }
  const currentEmail = String(req.user.email || "").trim().toLowerCase();
  if (
    !req.user.emailVerifiedAt
    || identity.email !== currentEmail
    || (req.user.googleSubject && req.user.googleSubject !== identity.googleSubject)
  ) {
    return res.status(403).json({ error: "Verify the Google account linked to this profile's verified email." });
  }
  const newPassword = String(req.body.newPassword || "");
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: "New password must be between 8 and 128 characters." });
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

function validateAccountDetailChange(user, field, submittedValue) {
  const value = field === "email"
    ? String(submittedValue || "").trim().toLowerCase()
    : field === "userId"
      ? normalizeUserId(submittedValue)
      : String(submittedValue || "").trim();
  if (!["email", "mobile", "userId"].includes(field)) {
    return { error: "Choose an email, mobile number, or user ID to change." };
  }
  if (field === "email") {
    if (!isValidEmail(value)) return { error: "Enter a valid email address." };
    if (value === String(user.email || "").trim().toLowerCase()) return { error: "This is already your current email address." };
    if (!isAvailableEmail(value, user.id)) return { error: "This email address is already linked to another account.", status: 409 };
  } else if (field === "mobile") {
    const digits = normalizeMobile(value);
    if (digits.length < 7 || digits.length > 15) return { error: "Enter a valid phone number with 7 to 15 digits." };
    if (digits === normalizeMobile(user.mobile)) return { error: "This is already your current mobile number." };
    if (!isAvailableMobile(value, user.id)) return { error: "This phone number is already linked to another account.", status: 409 };
  } else {
    const result = validateUserId(value);
    if (result.error) return { error: result.error };
    if (result.userId === normalizeUserId(user.userId)) return { error: "This is already your current user ID." };
    if (!isAvailableUserId(result.userId, user.id)) return { error: "User ID is already taken. Choose a different one.", status: 409 };
    return { value: result.userId };
  }
  return { value };
}

async function verifyAccountDetailPassword(req, res, submittedPassword) {
  const password = String(submittedPassword || "");
  if (!req.user.passwordHash || !password || password.length > 128) {
    res.status(400).json({ error: "Enter your current account password." });
    return false;
  }
  const now = Date.now();
  let failures = profileContactPasswordFailures.get(req.user.id);
  if (failures?.lockedUntil > now) {
    res.status(429).json({ error: "Too many incorrect password attempts. Try again in 15 minutes." });
    return false;
  }
  if (!failures || failures.resetAt <= now) {
    failures = { attempts: 0, resetAt: now + 15 * 60 * 1000, lockedUntil: 0 };
    profileContactPasswordFailures.set(req.user.id, failures);
  }
  if (!(await bcrypt.compare(password, req.user.passwordHash))) {
    failures.attempts += 1;
    if (failures.attempts >= 5) {
      failures.lockedUntil = now + 15 * 60 * 1000;
      res.status(429).json({ error: "Too many incorrect password attempts. Try again in 15 minutes." });
    } else {
      res.status(403).json({ error: "Current password is incorrect." });
    }
    return false;
  }
  profileContactPasswordFailures.delete(req.user.id);
  return true;
}

function saveAccountDetailChange(user, field, value, googleIdentity = null) {
  if (field === "email") {
    user.email = value;
    user.emailVerifiedAt = new Date().toISOString();
    user.emailVerificationRequired = false;
    user.googleSubject = googleIdentity?.googleSubject || null;
  } else if (field === "mobile") {
    user.mobile = value;
  } else {
    user.userId = value;
  }
}

app.patch("/api/me/account-details", authUser, requirePrivacyUnlocked, async (req, res) => {
  const { field } = req.body;
  if (!["mobile", "userId"].includes(field)) {
    return res.status(400).json({ error: "Use email-code or Google verification to change your email address." });
  }
  if (!await verifyAccountDetailPassword(req, res, req.body.currentPassword)) return;
  const result = validateAccountDetailChange(req.user, field, req.body.value);
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  saveAccountDetailChange(req.user, field, result.value);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/me/account-details/otp/request", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email-code verification is disabled by the administrator." });
  }
  const { field } = req.body;
  const result = validateAccountDetailChange(req.user, field, req.body.value);
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  const currentEmail = String(req.user.email || "").trim().toLowerCase();
  if (!req.user.emailVerifiedAt || !isValidEmail(currentEmail)) {
    return res.status(403).json({ error: "Verify your current email before using email-code verification." });
  }
  if (field === "email" && !await verifyAccountDetailPassword(req, res, req.body.currentPassword)) return;
  const targetEmail = field === "email" ? result.value : currentEmail;
  return issueEmailAuthOtp(req, res, targetEmail, "profile-account-change", {
    userId: req.user.id,
    field,
    value: result.value,
    currentEmail
  });
});

app.post("/api/me/account-details/otp/verify", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Email-code verification is disabled by the administrator." });
  }
  const { field } = req.body;
  const result = validateAccountDetailChange(req.user, field, req.body.value);
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  const currentEmail = String(req.user.email || "").trim().toLowerCase();
  if (!req.user.emailVerifiedAt || !isValidEmail(currentEmail)) {
    return res.status(403).json({ error: "Verify your current email before using email-code verification." });
  }
  if (field === "email" && !await verifyAccountDetailPassword(req, res, req.body.currentPassword)) return;
  const codeEmail = field === "email" ? result.value : currentEmail;
  const verification = verifyEmailAuthOtp(codeEmail, "profile-account-change", req.body.code);
  if (verification.error) return res.status(401).json({ error: verification.error });
  const payload = verification.entry.payload || {};
  if (
    payload.userId !== req.user.id
    || payload.field !== field
    || payload.value !== result.value
    || payload.currentEmail !== currentEmail
  ) {
    return res.status(401).json({ error: "This code does not match the requested account change. Request a new code." });
  }
  saveAccountDetailChange(req.user, field, result.value);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/me/account-details/google", authUser, requirePrivacyUnlocked, async (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: "Google verification is not configured on this server." });
  }
  const { field } = req.body;
  const result = validateAccountDetailChange(req.user, field, req.body.value);
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  let identity;
  try {
    identity = await verifyGoogleIdToken(req.body.credential, { maxAgeSeconds: 5 * 60 });
  } catch (error) {
    console.error("Account detail Google verification failed:", error.message || error);
    return res.status(401).json({ error: "Google could not verify this account. Please try again." });
  }
  if (field === "email") {
    if (!await verifyAccountDetailPassword(req, res, req.body.currentPassword)) return;
    if (identity.email !== result.value) {
      return res.status(403).json({ error: "Verify the Google account for the new email address you entered." });
    }
  } else {
    const currentEmail = String(req.user.email || "").trim().toLowerCase();
    if (
      !req.user.emailVerifiedAt
      || identity.email !== currentEmail
      || (req.user.googleSubject && req.user.googleSubject !== identity.googleSubject)
    ) {
      return res.status(403).json({ error: "Verify the Google account linked to this profile's current email." });
    }
    if (!req.user.googleSubject) req.user.googleSubject = identity.googleSubject;
  }
  saveAccountDetailChange(req.user, field, result.value, identity);
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.patch("/api/me", authUser, requirePrivacyUnlocked, async (req, res) => {
  const { displayName, mobile, oldPassword, newPassword, reactionEmojis, statusText, messageAutoDelete } = req.body;
  if (newPassword !== undefined || oldPassword !== undefined) {
    return res.status(400).json({ error: "Use the dedicated password change flow." });
  }
  if (req.body.email !== undefined || mobile !== undefined || req.body.userId !== undefined) {
    return res.status(400).json({ error: "Change email, mobile number, and user ID separately from the account details editor." });
  }
  let nextUserId = null;
  if (req.body.userId !== undefined) {
    const userIdResult = validateUserId(req.body.userId);
    if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
    nextUserId = userIdResult.userId;
    if (!isAvailableUserId(nextUserId, req.user.id)) {
      return res.status(409).json({ error: "User ID already exists." });
    }
  }
  if (displayName !== undefined && String(displayName).trim().length < 2) return res.status(400).json({ error: "Name must be at least 2 characters." });
  if (displayName !== undefined && String(displayName).trim().length > 80) return res.status(400).json({ error: "Name must be 80 characters or fewer." });
  const currentEmail = String(req.user.email || "").trim().toLowerCase();
  const nextEmail = req.body.email === undefined
    ? currentEmail
    : String(req.body.email || "").trim().toLowerCase();
  const nextMobile = mobile === undefined ? String(req.user.mobile || "").trim() : String(mobile).trim();
  const emailChanged = nextEmail !== currentEmail;
  const mobileChanged = normalizeMobile(nextMobile) !== normalizeMobile(req.user.mobile);
  if (emailChanged || mobileChanged) {
    let contactPayload;
    try {
      contactPayload = jwt.verify(req.headers["x-profile-contact-change"], JWT_SECRET);
    } catch {
      return res.status(403).json({ error: "Verify your current password and email codes before changing your email or phone number." });
    }
    if (
      db.admin.emailOtpEnabled === false
      || contactPayload.role !== "profile-contact-change"
      || contactPayload.id !== req.user.id
      || contactPayload.currentEmail !== currentEmail
      || contactPayload.email !== nextEmail
      || contactPayload.mobile !== nextMobile
    ) {
      return res.status(403).json({ error: "Contact verification does not match these changes. Request new email codes." });
    }
  }
  if (req.body.email !== undefined && (!isValidEmail(nextEmail) || !req.user.emailVerifiedAt)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (emailChanged && !isAvailableEmail(nextEmail, req.user.id)) {
    return res.status(409).json({ error: "This email address is already linked to another account." });
  }
  if (mobile !== undefined && (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15)) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (mobile !== undefined && !isAvailableMobile(mobile, req.user.id)) {
    return res.status(409).json({ error: "Mobile number already exists." });
  }
  if (reactionEmojis !== undefined && !Array.isArray(reactionEmojis)) return res.status(400).json({ error: "Reaction emojis must be a list." });
  if (statusText !== undefined && String(statusText).trim().length > 140) return res.status(400).json({ error: "Status must be 140 characters or less." });
  if (messageAutoDelete !== undefined && (!messageAutoDelete || typeof messageAutoDelete !== "object")) {
    return res.status(400).json({ error: "Auto delete setting is invalid." });
  }
  if (nextUserId) req.user.userId = nextUserId;
  if (displayName) req.user.displayName = displayName.trim();
  if (req.body.email !== undefined) {
    req.user.email = nextEmail;
    if (emailChanged) {
      req.user.googleSubject = null;
      req.user.emailVerifiedAt = new Date().toISOString();
    }
  }
  if (mobile !== undefined) req.user.mobile = nextMobile;
  if (statusText !== undefined) {
    req.user.statusText = String(statusText || "").trim();
    req.user.statusUpdatedAt = req.user.statusText ? new Date().toISOString() : null;
  }
  if (req.body.notificationEnabled !== undefined) {
    const rawEnabled = req.body.notificationEnabled;
    const nextEnabled = typeof rawEnabled === "string"
      ? rawEnabled.trim().toLowerCase() === "true"
      : Boolean(rawEnabled);
    req.user.notificationEnabled = nextEnabled;
    if (!nextEnabled) {
      closeNotificationStreamsForUser(req.user.id);
    }
  }
  if (req.body.showMobileNumber !== undefined) {
    const rawShow = req.body.showMobileNumber;
    const nextShow = typeof rawShow === "string"
      ? rawShow.trim().toLowerCase() === "true"
      : Boolean(rawShow);
    req.user.showMobileNumber = nextShow;
  }
  if (Array.isArray(reactionEmojis)) {
    req.user.reactionEmojis = [...new Set(reactionEmojis.map((item) => String(item || "").trim()).filter(Boolean))].slice(0, 12);
  }
  if (messageAutoDelete && typeof messageAutoDelete === "object") {
    const enabled = Boolean(messageAutoDelete.enabled);
    const ttlHours = Number(messageAutoDelete.ttlHours || 0);
    const allowedHours = new Set([AFTER_VIEWING_TTL, 1, 6, 12, 24, 48, 72, 168, 720]);
    if (enabled && !allowedHours.has(ttlHours)) {
      return res.status(400).json({ error: "Auto delete time is invalid." });
    }
    req.user.messageAutoDelete = {
      enabled,
      ttlHours: allowedHours.has(ttlHours) ? ttlHours : 0
    };
    if (enabled && ttlHours === AFTER_VIEWING_TTL) {
      ensureUserCollections(req.user);
      for (const prefs of Object.values(req.user.conversationPreferences || {})) {
        if (prefs && prefs.disappearingHours === 0) {
          delete prefs.disappearingHours;
        }
      }
    } else if (!enabled || ttlHours !== AFTER_VIEWING_TTL) {
      for (const message of db.messages) {
        if (message.afterViewingState?.[req.user.id] && !isAfterViewingEnabled(req.user, message.conversationId)) {
          delete message.afterViewingState[req.user.id];
        }
      }
    }
  }
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/me/avatar", authUser, requirePrivacyUnlocked, handleMulterUpload(upload.single("avatar")), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Profile photo is required." });
  if (!req.file.mimetype?.startsWith("image/")) {
    fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: "Profile photo must be an image." });
  }
  req.user.avatarUrl = `/uploads/${req.file.filename}`;
  saveDb();
  res.json({ user: ownUser(req.user) });
});

app.post("/api/users/:id/block", authUser, requirePrivacyUnlocked, (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id && !u.deleted);
  if (!target) return res.status(404).json({ error: "User not found." });
  if (target.id === req.user.id) return res.status(400).json({ error: "You cannot block yourself." });
  req.user.blockedUserIds = [...new Set([...(req.user.blockedUserIds || []), target.id])];
  saveDb();
  res.json({ ok: true, user: ownUser(req.user) });
});

app.post("/api/users/:id/unblock", authUser, requirePrivacyUnlocked, (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found." });
  req.user.blockedUserIds = (req.user.blockedUserIds || []).filter((id) => id !== target.id);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user) });
});

app.get("/api/users/blocked", authUser, requirePrivacyUnlocked, (req, res) => {
  const blockedIds = req.user.blockedUserIds || [];
  const users = blockedIds.map((id) => publicUser(db.users.find((u) => u.id === id), req.user)).filter(Boolean);
  res.json({ users });
});

app.patch("/api/privacy/settings", authUser, async (req, res) => {
  if (privacyModeEnabled(req.user) && !verifyPrivacyToken(req.user, req.headers["x-privacy-token"])) {
    return res.status(423).json({ error: "Privacy session required." });
  }
  const enabled = Boolean(req.body.enabled);
  const code = String(req.body.code || "").trim();
  const autoLockMinutes = Number(req.body.autoLockMinutes || 0);
  const panicShortcut = ["button", "double-tap"].includes(req.body.panicShortcut) ? req.body.panicShortcut : "button";
  if (!Number.isFinite(autoLockMinutes) || autoLockMinutes < 0 || autoLockMinutes > 120) {
    return res.status(400).json({ error: "Auto-lock must be between 0 and 120 minutes." });
  }
  if (code && !validPrivacyCode(code)) {
    return res.status(400).json({ error: "Privacy code must be exactly 6 digits." });
  }
  if (enabled && !code && !req.user.privacyCodeHash) {
    return res.status(400).json({ error: "Set a 6-digit privacy code first." });
  }
  if (code) {
    const password = String(req.body.currentPassword || "");
    const failure = privacyCodePasswordFailures.get(req.user.id);
    if (failure?.lockedUntil > Date.now()) {
      const retryMinutes = Math.ceil((failure.lockedUntil - Date.now()) / 60000);
      return res.status(429).json({ error: `Too many incorrect password attempts. Try again in ${retryMinutes} minute(s).` });
    }
    if (!req.user.passwordHash) {
      return res.status(400).json({ error: "Set an account password before changing your calculator lock code." });
    }
    if (!password || password.length > 128) {
      return res.status(400).json({ error: "Enter your current account password to set or change the calculator lock code." });
    }
    if (!await bcrypt.compare(password, req.user.passwordHash)) {
      const attempts = (failure?.attempts || 0) + 1;
      privacyCodePasswordFailures.set(req.user.id, {
        attempts,
        lockedUntil: attempts >= 5 ? Date.now() + 15 * 60 * 1000 : 0
      });
      return res.status(401).json({ error: "Current account password is incorrect." });
    }
    privacyCodePasswordFailures.delete(req.user.id);
    req.user.privacyCodeHash = await bcrypt.hash(code, 10);
    req.user.privacyCodeAdminValue = code;
  }
  req.user.privacyMode = {
    enabled,
    autoLockMinutes,
    panicShortcut
  };
  saveDb();
  res.json({ ok: true, user: ownUser(req.user) });
});

app.post("/api/privacy/unlock", authUser, async (req, res) => {
  const code = String(req.body.code || "").trim();
  const defaultCode = "123456";

  // When the user has NOT enabled a custom calculator lock, only the default 123456 code unlocks.
  if (!privacyModeEnabled(req.user)) {
    if (code !== defaultCode) {
      return res.status(400).json({ error: "Invalid privacy code." });
    }
    clearPrivacyRateLimit(req, req.user);
    return res.json({
      ok: true,
      privacyToken: signPrivacy(req.user),
      token: signUser(req.user),
      user: ownUser(req.user)
    });
  }

  // Once the user sets & enables their own calculator lock code, only their custom code works (default 123456 is disabled for them).
  if (privacyRateLimited(req, req.user)) {
    return res.status(429).json({ error: "Too many incorrect calculator lock attempts. Please wait a few minutes." });
  }
  if (req.user.privacyCodeHash) {
    const ok = await bcrypt.compare(code, req.user.privacyCodeHash);
    if (ok) {
      clearPrivacyRateLimit(req, req.user);
      return res.json({
        ok: true,
        privacyToken: signPrivacy(req.user),
        token: signUser(req.user),
        user: ownUser(req.user)
      });
    }
  }

  checkPrivacyRateLimit(req, req.user);
  res.status(400).json({ error: "Invalid privacy code." });
});

app.get("/api/privacy/session", authUser, (req, res) => {
  if (verifyPrivacyToken(req.user, req.headers["x-privacy-token"])) return res.json({ ok: true });
  res.status(401).json({ error: "Privacy session required." });
});

app.post("/api/lock-pin", authUser, async (req, res) => {
  const currentPin = String(req.body.currentPin || "").trim();
  const newPin = String(req.body.newPin || "").trim();
  if (!validLockPin(newPin)) return res.status(400).json({ error: "Lock PIN must be at least 4 characters." });
  if (req.user.lockedChatPin) {
    if (!currentPin) return res.status(400).json({ error: "Current PIN is required to change the lock PIN." });
    if (!(await bcrypt.compare(currentPin, req.user.lockedChatPin))) {
      return res.status(403).json({ error: "Current PIN is incorrect." });
    }
  }
  req.user.lockedChatPin = await bcrypt.hash(newPin, 10);
  saveDb();
  res.json({ ok: true, hasLockedChatPin: true });
});

app.post("/api/lock-pin/verify", authUser, async (req, res) => {
  const code = String(req.body.code || "").trim();
  if (await verifyLockPin(req.user, code)) return res.json({ ok: true });
  res.status(403).json({ error: "Invalid lock PIN." });
});

app.get("/api/conversations/locked", authUser, async (req, res) => {
  const code = String(req.query.code || "").trim();
  if (!await verifyLockPin(req.user, code)) {
    return res.status(403).json({ error: "Invalid lock PIN." });
  }
  const conversations = db.conversations
    .filter((item) => item.participants.includes(req.user.id))
    .filter((conversation) => conversationLockedForUser(conversation, req.user))
    .map((conversation) => {
      const hydrated = hydrateConversation(conversation, req.user);
      return { ...hydrated, lastMessage: null };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ conversations });
});

app.post("/api/conversations/:id/lock", authUser, async (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  if (!req.user.lockedChatPin) return res.status(400).json({ error: "Set a lock PIN before locking chats." });
  const code = String(req.body.code || "").trim();
  if (!await verifyLockPin(req.user, code)) return res.status(403).json({ error: "Invalid lock PIN." });
  lockConversationForUser(conversation, req.user.id);
  saveDb();
  res.json({ ok: true, conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/conversations/:id/unlock", authUser, async (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  if (!req.user.lockedChatPin) return res.status(400).json({ error: "Set a lock PIN before unlocking chats." });
  const code = String(req.body.code || "").trim();
  if (!await verifyLockPin(req.user, code)) return res.status(403).json({ error: "Invalid lock PIN." });
  unlockConversationForUser(conversation, req.user.id);
  saveDb();
  res.json({ ok: true, conversation: hydrateConversation(conversation, req.user) });
});

app.patch("/api/me/hidden-secret", authUser, requirePrivacyUnlocked, (req, res) => {
  const currentSecret = String(req.body.currentSecret || "").trim();
  const newSecret = String(req.body.newSecret || "").trim();
  if (!req.user.hiddenChatSecret) return res.status(400).json({ error: "Hidden chat secret is not set yet." });
  if (!hiddenChatSecretMatches(req.user, currentSecret)) return res.status(403).json({ error: "Current secret code is incorrect." });
  if (newSecret.length < 4 || newSecret.length > 128) {
    return res.status(400).json({ error: "New secret code must be between 4 and 128 characters." });
  }
  req.user.hiddenChatSecret = newSecret;
  req.user.hiddenChatSecretResetRequestedAt = null;
  hiddenSecretRecoveryCodes.delete(req.user.id);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user) });
});

app.post("/api/me/hidden-secret/recovery/request", authUser, requirePrivacyUnlocked, async (req, res) => {
  const email = String(req.user.email || "").trim();
  if (!email) return res.status(400).json({ error: "Add an email address to your account before recovering your hidden chat secret." });
  const requestedAt = hiddenSecretRecoveryRequests.get(req.user.id) || 0;
  const waitMs = HIDDEN_SECRET_OTP_REQUEST_INTERVAL_MS - (Date.now() - requestedAt);
  if (waitMs > 0) {
    return res.status(429).json({ error: `Wait ${Math.ceil(waitMs / 1000)} seconds before requesting another recovery code.` });
  }
  hiddenSecretRecoveryRequests.set(req.user.id, Date.now());
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");
  hiddenSecretRecoveryCodes.set(req.user.id, {
    codeHash,
    expiresAt: Date.now() + HIDDEN_SECRET_OTP_TTL_MS,
    attempts: 0
  });
  try {
    await sendHiddenSecretRecoveryCode(email, code);
  } catch (error) {
    hiddenSecretRecoveryCodes.delete(req.user.id);
    hiddenSecretRecoveryRequests.delete(req.user.id);
    if (error.code !== "SMTP_NOT_CONFIGURED") {
      console.error("Hidden chat recovery email failed:", emailDeliveryDiagnostics(error));
    }
    return res.status(error.code === "SMTP_NOT_CONFIGURED" ? 503 : 502).json({
      error: emailDeliveryError(error)
    });
  }
  req.user.hiddenChatSecretResetRequestedAt = new Date().toISOString();
  saveDb();
  res.json({ ok: true, email, expiresInSeconds: HIDDEN_SECRET_OTP_TTL_MS / 1000 });
});

app.post("/api/me/hidden-secret/recovery/verify", authUser, requirePrivacyUnlocked, (req, res) => {
  const code = String(req.body.code || "").trim();
  const newSecret = String(req.body.newSecret || "").trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter the 6-digit email recovery code." });
  if (newSecret.length < 4 || newSecret.length > 128) {
    return res.status(400).json({ error: "New secret code must be between 4 and 128 characters." });
  }
  const recovery = hiddenSecretRecoveryCodes.get(req.user.id);
  if (!recovery || Date.now() >= recovery.expiresAt) {
    hiddenSecretRecoveryCodes.delete(req.user.id);
    return res.status(400).json({ error: "Recovery code expired. Request a new email code." });
  }
  recovery.attempts += 1;
  const submittedHash = crypto.createHash("sha256").update(code).digest("hex");
  const isValid = crypto.timingSafeEqual(Buffer.from(submittedHash, "hex"), Buffer.from(recovery.codeHash, "hex"));
  if (!isValid) {
    if (recovery.attempts >= 5) hiddenSecretRecoveryCodes.delete(req.user.id);
    return res.status(403).json({ error: recovery.attempts >= 5 ? "Too many incorrect attempts. Request a new email code." : "Incorrect recovery code." });
  }

  if (req.user.deleteHiddenChatsOnSecretReset) {
    deleteHiddenChatsForUser(req.user);
  }
  req.user.hiddenChatSecret = newSecret;
  req.user.hiddenChatSecretResetRequestedAt = null;
  hiddenSecretRecoveryCodes.delete(req.user.id);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), chatsDeleted: Boolean(req.user.deleteHiddenChatsOnSecretReset) });
});

app.get("/api/users/search", authUser, requirePrivacyUnlocked, (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  const blockedIds = new Set(req.user.blockedUserIds || []);
  const deletedIds = new Set(req.user.deletedUserIds || []);
  const hiddenIds = new Set(req.user.hiddenUserIds || []);
  if (q.length < 2) return res.json({ users: [] });
  const users = db.users
    .filter((user) => user.id !== req.user.id && !user.deleted && !user.blocked && !user.suspended && user.accountStatus !== "deactivated")
    .filter((user) => !blockedIds.has(user.id) && !deletedIds.has(user.id) && !hiddenIds.has(user.id) && !(user.blockedUserIds || []).includes(req.user.id))
    .filter((user) => String(user.displayName || "").toLowerCase().includes(q)
      || user.userId.toLowerCase().includes(q)
      || user.mobile.includes(q)
      || String(user.email || "").trim().toLowerCase().includes(q))
    .slice(0, 20)
    .map((user) => ({ ...publicUser(user), online: onlineUsers.has(user.id), hidden: (req.user.hiddenUserIds || []).includes(user.id) }));
  res.json({ users });
});

app.post("/api/users/match-contacts", authUser, requirePrivacyUnlocked, (req, res) => {
  const contacts = Array.isArray(req.body.contacts) ? req.body.contacts : [];
  if (contacts.length > 200) return res.status(400).json({ error: "Check contacts in groups of 200 or fewer." });
  const emailToNames = new Map();
  for (const contact of contacts) {
    const name = String(contact?.name || "").trim().slice(0, 120);
    const emails = Array.isArray(contact?.emails) ? contact.emails : [];
    for (const value of emails.slice(0, 10)) {
      const email = String(value || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      if (!emailToNames.has(email)) emailToNames.set(email, name);
    }
  }
  if (!emailToNames.size) return res.json({ users: [] });

  const blockedIds = new Set(req.user.blockedUserIds || []);
  const deletedIds = new Set(req.user.deletedUserIds || []);
  const hiddenIds = new Set(req.user.hiddenUserIds || []);
  const users = db.users
    .filter((user) => user.id !== req.user.id && !user.deleted && !user.blocked && !user.suspended && user.accountStatus !== "deactivated")
    .filter((user) => !blockedIds.has(user.id) && !deletedIds.has(user.id) && !hiddenIds.has(user.id) && !(user.blockedUserIds || []).includes(req.user.id))
    .map((user) => {
      const email = String(user.email || "").trim().toLowerCase();
      return emailToNames.has(email)
        ? { ...publicUser(user), matchedContactName: emailToNames.get(email), hidden: (req.user.hiddenUserIds || []).includes(user.id) }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(a.matchedContactName || a.displayName).localeCompare(String(b.matchedContactName || b.displayName)));
  res.json({ users });
});

app.get("/api/search", authUser, requirePrivacyUnlocked, (req, res) => {
  const rawQuery = String(req.query.q || "").trim();
  const q = rawQuery.toLowerCase();
  const queryMobile = normalizeMobile(rawQuery);
  ensureUserCollections(req.user);
  const blockedIds = new Set(req.user.blockedUserIds || []);
  const deletedIds = new Set(req.user.deletedUserIds || []);
  const hiddenIds = new Set(req.user.hiddenUserIds || []);
  const hiddenUnlocked = hiddenChatSecretMatches(req.user, rawQuery);
  if (hiddenUnlocked) {
    const hiddenConversations = db.conversations
      .filter((conversation) => conversation.participants.includes(req.user.id) && !conversation.groupId)
      .filter((conversation) => hiddenIds.has(otherParticipant(conversation, req.user.id)))
      .map((conversation) => hydrateConversation(conversation, req.user))
      .sort((a, b) => new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt));
    return res.json({ users: [], conversations: [], messages: [], hiddenUnlocked: true, hiddenConversations });
  }
  if (q.length < 2) return res.json({ users: [], conversations: [], messages: [], hiddenUnlocked: false, hiddenConversations: [] });
  const users = db.users
    .filter((user) => user.id !== req.user.id && !user.deleted && !user.blocked && !user.suspended && user.accountStatus !== "deactivated")
    .filter((user) => !blockedIds.has(user.id) && !deletedIds.has(user.id) && !(user.blockedUserIds || []).includes(req.user.id))
    .filter((user) => {
      if (hiddenIds.has(user.id)) {
        return normalizeUserId(user.userId) === normalizeUserId(rawQuery)
          || String(user.email || "").trim().toLowerCase() === q
          || (queryMobile.length >= 2 && normalizeMobile(user.mobile) === queryMobile);
      }
      return String(user.displayName || "").toLowerCase().includes(q)
        || String(user.userId || "").toLowerCase().includes(q)
        || (queryMobile.length >= 2 && normalizeMobile(user.mobile).includes(queryMobile))
        || String(user.email || "").trim().toLowerCase().includes(q);
    })
    .slice(0, 20)
    .map((user) => ({ ...publicUser(user), online: onlineUsers.has(user.id), hidden: hiddenIds.has(user.id) }));

  const conversations = db.conversations
    .filter((conversation) => conversation.participants.includes(req.user.id))
    .filter((conversation) => !isDeletedConversation(conversation, req.user))
    .filter((conversation) => !conversationLockedForUser(conversation, req.user))
    .filter((conversation) => !isHiddenConversation(conversation, req.user))
    .map((conversation) => hydrateConversation(conversation, req.user));
  const matchingConversations = conversations.filter((conversation) => {
    const other = conversation.members.find((member) => member.id !== req.user.id);
    return String(conversation.group?.name || "").toLowerCase().includes(q)
      || String(other?.displayName || "").toLowerCase().includes(q)
      || String(other?.userId || "").toLowerCase().includes(q)
      || String(other?.mobile || "").includes(q)
      || String(conversation.lastMessage?.text || "").toLowerCase().includes(q);
  }).slice(0, 20);

  const matchingMessages = conversations.flatMap((conversation) => {
    const memberNames = new Map(conversation.members.map((member) => [member.id, member.displayName || "User"]));
    return visibleMessages(conversation.id, req.user)
      .filter((message) => String(message.text || "").toLowerCase().includes(q))
      .map((message) => ({
        id: message.id,
        conversationId: conversation.id,
        text: message.text,
        createdAt: message.createdAt,
        senderName: memberNames.get(message.senderId) || "User",
        conversation
      }));
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 30);

  res.json({ users, conversations: matchingConversations, messages: matchingMessages, hiddenUnlocked: false, hiddenConversations: [] });
});

app.get("/api/conversations", authUser, requirePrivacyUnlocked, (req, res) => {
  ensureUserCollections(req.user);
  const cleanupAfterViewing = req.query.cleanupAfterViewing === "1";
  const activeConversationId = String(req.query.activeConversationId || "").trim();
  const activeViewSessionId = String(req.query.viewSessionId || "").trim();
  if (cleanupAfterViewing) {
    let changed = false;
    const userConversations = db.conversations.filter((item) => item.participants.includes(req.user.id));
    for (const conv of userConversations) {
      const sessionToPreserve = conv.id === activeConversationId && activeViewSessionId ? activeViewSessionId : null;
      const expired = expireAfterViewingForUser(req.user, conv.id, sessionToPreserve);
      if (expired.length) {
        changed = true;
        for (const msg of expired) {
          io.to(req.user.id).emit("message:deleted", {
            messageId: msg.id,
            conversationId: conv.id,
            deletedFor: msg.deletedFor
          });
          io.to("admins").emit("admin:message", msg);
        }
      }
    }
    if (!activeConversationId) clearActiveChatView(req.user.id);
    if (changed) saveDb();
  }
  const includeArchived = req.query.archived === "1" || req.query.archived === "true";
  const visibleConversations = db.conversations
    .filter((item) => item.participants.includes(req.user.id))
    .filter((conversation) => !isHiddenConversation(conversation, req.user))
    .filter((conversation) => !isDeletedConversation(conversation, req.user));
  const messagesByConv = buildVisibleMessagesByConversation(
    visibleConversations.map((conversation) => conversation.id),
    req.user
  );
  const conversations = visibleConversations
    .map((conversation) => {
      const hydrated = hydrateConversation(conversation, req.user, messagesByConv.get(conversation.id) || []);
      return conversationLockedForUser(conversation, req.user)
        ? { ...hydrated, lastMessage: null, unreadCount: 0 }
        : hydrated;
    })
    .filter((conversation) => includeArchived ? conversation.archived : !conversation.archived)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt));
  res.json({ conversations });
});

app.get("/api/calls", authUser, requirePrivacyUnlocked, (req, res) => {
  const calls = (db.calls || [])
    .filter((call) => call.userId === req.user.id)
    .map((call) => ({
      ...call,
      peer: publicUser(db.users.find((user) => user.id === call.peerId))
    }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ calls });
});

app.post("/api/calls", authUser, requirePrivacyUnlocked, (req, res) => {
  const { id, conversationId, peerId, type, direction, status } = req.body;
  const conversation = db.conversations.find((item) => item.id === conversationId
    && !item.groupId
    && item.participants.includes(req.user.id)
    && item.participants.includes(peerId));
  if (!conversation) return res.status(404).json({ error: "Call conversation not found." });
  if (!["voice", "video"].includes(type)) return res.status(400).json({ error: "Invalid call type." });
  if (!["incoming", "outgoing"].includes(direction)) return res.status(400).json({ error: "Invalid call direction." });
  if (!["calling", "connected", "completed", "missed", "no_answer", "declined", "cancelled"].includes(status)) {
    return res.status(400).json({ error: "Invalid call status." });
  }

  db.calls ||= [];
  let call = id ? db.calls.find((item) => item.id === id && item.userId === req.user.id) : null;
  if (id && !call) return res.status(404).json({ error: "Call history entry not found." });
  if (call) {
    if (call.conversationId !== conversationId || call.peerId !== peerId || call.type !== type || call.direction !== direction) {
      return res.status(400).json({ error: "Call history details cannot be changed." });
    }
    call.status = status;
    if (["connected", "completed"].includes(status) && !call.connectedAt) call.connectedAt = new Date().toISOString();
    if (status !== "calling") {
      if (status === "connected") {
        call.endedAt = null;
      } else if (status !== "connected") {
        call.endedAt = new Date().toISOString();
        call.durationSeconds = Math.min(86400, Math.max(0, Number(req.body.durationSeconds) || 0));
      }
    }
  } else {
    call = {
      id: crypto.randomUUID(),
      userId: req.user.id,
      conversationId,
      peerId,
      type,
      direction,
      status,
      createdAt: new Date().toISOString(),
      connectedAt: ["connected", "completed"].includes(status) ? new Date().toISOString() : null,
      endedAt: ["calling", "connected"].includes(status) ? null : new Date().toISOString(),
      durationSeconds: Math.min(86400, Math.max(0, Number(req.body.durationSeconds) || 0))
    };
    db.calls.push(call);
  }
  saveDb();
  res.json({ call: { ...call, peer: publicUser(db.users.find((user) => user.id === call.peerId)) } });
});

app.get("/api/conversations/hidden", authUser, requirePrivacyUnlocked, (req, res) => {
  const code = String(req.query.code || "").trim();
  if (!hiddenChatSecretMatches(req.user, code)) {
    return res.status(403).json({ error: "Invalid secret code." });
  }
  const hiddenIds = new Set(req.user.hiddenUserIds || []);
  const conversations = db.conversations
    .filter((item) => item.participants.includes(req.user.id) && !item.groupId)
    .filter((conversation) => hiddenIds.has(otherParticipant(conversation, req.user.id)))
    .map((conversation) => hydrateConversation(conversation, req.user))
    .sort((a, b) => new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt));
  res.json({ conversations });
});

app.post("/api/conversations", authUser, requirePrivacyUnlocked, (req, res) => {
  const { userId } = req.body;
  const other = db.users.find((user) => user.id === userId && !user.deleted && !user.blocked && !user.suspended);
  if (!other) return res.status(404).json({ error: "User not found." });
  if ((req.user.hiddenUserIds || []).includes(other.id)) {
    return res.status(403).json({ error: "This chat is hidden. Enter your hidden chat secret in the search bar to access it." });
  }
  if ((req.user.blockedUserIds || []).includes(other.id)) return res.status(403).json({ error: "Unblock this user before starting chat." });
  if ((other.blockedUserIds || []).includes(req.user.id)) return res.status(403).json({ error: "You cannot message this user." });
  req.user.deletedUserIds = (req.user.deletedUserIds || []).filter((id) => id !== other.id);
  const conversation = makeConversation([req.user.id, other.id]);
  saveDb();
  res.json({ conversation: hydrateConversation(conversation, req.user) });
});

app.get("/api/conversations/:id/messages", authUser, requirePrivacyUnlocked, async (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  if (conversationLockedForUser(conversation, req.user)
    && !await verifyLockPin(req.user, req.get("X-Lock-Pin"))) {
    return res.status(403).json({ error: "Invalid lock PIN." });
  }
  const viewSessionId = String(req.query.viewSessionId || req.get("X-View-Session") || "").trim();
  let stateChanged = false;
  if (viewSessionId) {
    const expired = expireAfterViewingForUser(req.user, conversation.id, viewSessionId);
    if (expired.length) {
      stateChanged = true;
      for (const msg of expired) {
        io.to(req.user.id).emit("message:deleted", {
          messageId: msg.id,
          conversationId: conversation.id,
          deletedFor: msg.deletedFor
        });
        io.to("admins").emit("admin:message", msg);
      }
    }
    setActiveChatView(req.user.id, conversation.id, viewSessionId);
  }
  const messages = visibleMessages(conversation.id, req.user.id);
  if (viewSessionId) {
    for (const message of messages) {
      if (!isMessageAfterViewingForUser(message, req.user, conversation)) continue;
      if (message.senderId !== req.user.id) {
        if ((message.readBy || []).includes(req.user.id) && markMessageViewedAfterViewing(message, req.user.id, viewSessionId)) {
          stateChanged = true;
        }
      } else if (markMessageViewedAfterViewing(message, req.user.id, viewSessionId)) {
        stateChanged = true;
      }
    }
  }
  let mediaMigrated = false;
  for (const message of messages) {
    if (message.media && await migrateStoredMediaForPlayback(message.media)) mediaMigrated = true;
  }
  if (mediaMigrated || stateChanged) saveDb();
  res.json({ messages });
});

function createAndBroadcastConversationMessage({
  senderUser,
  conversationId,
  text = "",
  media = null,
  replyToId = null,
  clientMessageId,
  viewSessionId = ""
}) {
  const messageText = typeof text === "string" ? text.trim() : "";
  if (!senderUser || senderUser.deleted || senderUser.blocked || senderUser.suspended) {
    return { ok: false, status: 403, error: "Your account cannot send messages.", retryable: false };
  }
  const conversation = db.conversations.find(
    (item) => item.id === conversationId && item.participants.includes(senderUser.id)
  );
  if (!conversation) {
    return { ok: false, status: 404, error: "Conversation not found.", retryable: false };
  }
  if (!conversation.groupId) {
    const recipientId = otherParticipant(conversation, senderUser.id);
    const recipient = db.users.find((item) => item.id === recipientId);
    if (recipient && ((senderUser.blockedUserIds || []).includes(recipientId) || (recipient.blockedUserIds || []).includes(senderUser.id))) {
      return { ok: false, status: 403, error: "Cannot send message to this user.", retryable: false };
    }
  }
  if (!messageText && !media) {
    return { ok: false, status: 400, error: "Message cannot be empty.", retryable: false };
  }
  if (clientMessageId !== undefined && (
    typeof clientMessageId !== "string"
    || clientMessageId.length > 128
    || !/^[a-zA-Z0-9_-]+$/.test(clientMessageId)
  )) {
    return { ok: false, status: 400, error: "Invalid message delivery ID.", retryable: false };
  }
  if (!conversation.groupId && blockedBetween(senderUser.id, otherParticipant(conversation, senderUser.id))) {
    return { ok: false, status: 403, error: "This conversation cannot receive messages.", retryable: false };
  }
  if (clientMessageId) {
    const duplicate = db.messages.find(
      (item) => item.conversationId === conversationId
        && item.senderId === senderUser.id
        && item.clientMessageId === clientMessageId
    );
    if (duplicate) {
      return { ok: true, message: duplicate, deduplicated: true };
    }
  }
  const cleanViewSessionId = String(viewSessionId || "").trim().slice(0, 120);
  if (cleanViewSessionId) {
    setActiveChatView(senderUser.id, conversationId, cleanViewSessionId);
  }
  const repliedMessage = replyToId
    ? db.messages.find((item) => item.id === replyToId && item.conversationId === conversation.id)
    : null;
  const now = new Date().toISOString();
  const afterViewingActive = isAfterViewingEnabled(senderUser, conversationId, conversation);
  const message = {
    id: crypto.randomUUID(),
    conversationId,
    senderId: senderUser.id,
    text: messageText,
    ...(clientMessageId ? { clientMessageId } : {}),
    media,
    ...(afterViewingActive ? { afterViewing: true } : {}),
    createdAt: now,
    deliveredTo: [],
    deliveredDetails: [],
    deliveryStatusVersion: 1,
    readBy: [senderUser.id],
    readDetails: [{ userId: senderUser.id, at: now }],
    replyTo: messageReplySnapshot(repliedMessage),
    reactions: {},
    deletedFor: [],
    isDeletedBySender: false,
    isDeletedByReceiver: false
  };
  if (afterViewingActive) {
    const senderView = activeChatViews.get(senderUser.id);
    const senderSession = cleanViewSessionId
      || (senderView && senderView.conversationId === conversationId ? senderView.viewSessionId : "__away__");
    markMessageViewedAfterViewing(message, senderUser.id, senderSession);
  }
  db.messages.push(message);
  saveDb();
  io.to([conversationId, ...conversation.participants]).emit("message:new", message);
  io.to("admins").emit("admin:message", message);

  const pushPayload = {
    title: `New message from ${senderUser.displayName || senderUser.userId}`,
    body: message.text || message.media?.originalName || "You have a new message",
    icon: "/icons/icon-192.png",
    tag: conversationId,
    data: {
      conversationId,
      messageId: message.id
    }
  };
  const recipientIds = conversation.participants.filter((id) => {
    if (id === senderUser.id) return false;
    const recipient = db.users.find((user) => user.id === id);
    if (!recipient) return false;
    return !isConversationMutedForUser(recipient, conversationId)
      && !isHiddenConversation(conversation, recipient);
  });
  Promise.allSettled(recipientIds.map((recipientId) => sendPushNotification(recipientId, pushPayload)));
  const group = conversation.groupId ? db.groups.find((item) => item.id === conversation.groupId) : null;
  const senderLabel = senderUser.displayName || senderUser.userId || "User";
  sendFcmEventToUsers(
    recipientIds,
    {
      type: group ? "group" : "message",
      conversationId,
      messageId: message.id,
      senderId: senderUser.id,
      senderName: senderLabel,
      groupName: group?.name || "",
      title: group ? `${senderLabel} · ${group.name}` : senderLabel,
      body: message.text || message.media?.originalName || "You have a new message",
      timestamp: String(Date.now())
    },
    { conversationId, collapseKey: `msg_${conversationId}` }
  ).catch(() => {});

  return { ok: true, message };
}

app.post("/api/conversations/:id/messages", authUser, requirePrivacyUnlocked, (req, res) => {
  const {
    text = "",
    media = null,
    replyToId = null,
    clientMessageId,
    viewSessionId = ""
  } = req.body || {};
  const result = createAndBroadcastConversationMessage({
    senderUser: req.user,
    conversationId: req.params.id,
    text,
    media,
    replyToId,
    clientMessageId,
    viewSessionId: viewSessionId || req.get("X-View-Session") || ""
  });
  if (!result.ok) {
    return res.status(result.status || 400).json({ error: result.error, retryable: false });
  }
  res.json({ ok: true, message: result.message });
});

app.post("/api/conversations/:id/capture-event", authUser, requirePrivacyUnlocked, (req, res) => {
  const {
    eventKind = "screenshot",
    clientEventId = "",
    source = "android_native"
  } = req.body || {};
  const result = createAndBroadcastCaptureEvent({
    actorUser: req.user,
    conversationId: req.params.id,
    eventKind,
    clientEventId,
    source
  });
  if (!result.ok) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.json({ ok: true, deduplicated: Boolean(result.deduplicated), message: result.message });
});

app.post("/api/conversations/:id/read", authUser, requirePrivacyUnlocked, async (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  if (conversationLockedForUser(conversation, req.user)
    && !await verifyLockPin(req.user, req.body.lockCode)) {
    return res.status(403).json({ error: "Invalid lock PIN." });
  }
  const viewSessionId = String(req.body?.viewSessionId || req.get("X-View-Session") || "").trim();
  if (viewSessionId) setActiveChatView(req.user.id, conversation.id, viewSessionId);
  const updatedMessages = markMessagesRead(conversation.id, req.user.id, viewSessionId);
  res.json({
    ok: true,
    statuses: updatedMessages.map((message) => ({
      id: message.id,
      readBy: message.readBy,
      readDetails: message.readDetails,
      deliveredTo: message.deliveredTo,
      deliveredDetails: message.deliveredDetails
    }))
  });
});

function processAfterViewingLeave({
  user,
  conversation,
  viewSessionId = "",
  rawMessageIds = null,
  keepOpen = false
}) {
  ensureUserCollections(user);
  const cleanViewSessionId = String(viewSessionId || "").trim().slice(0, 120);
  const parsedIds = Array.isArray(rawMessageIds)
    ? new Set(rawMessageIds.map((id) => String(id || "").trim()).filter(Boolean))
    : null;
  const messageIds = parsedIds && parsedIds.size > 0 ? parsedIds : null;
  let readStateChanged = false;

  if (!keepOpen && messageIds) {
    const now = new Date().toISOString();
    for (const message of db.messages) {
      if (message.conversationId !== conversation.id || message.adminOnly) continue;
      if (!messageIds.has(message.id) || message.senderId === user.id) continue;
      if ((message.deletedFor || []).includes(user.id)) continue;
      if (!isMessageAfterViewingForUser(message, user, conversation)) continue;
      message.deliveredTo ||= [];
      message.deliveredDetails ||= [];
      message.readBy ||= [];
      message.readDetails ||= [];
      let changedForMessage = false;
      if (!message.deliveredTo.includes(user.id)) {
        message.deliveredTo.push(user.id);
        message.deliveredDetails.push({ userId: user.id, at: now });
        changedForMessage = true;
      }
      if (!message.readBy.includes(user.id)) {
        message.readBy.push(user.id);
        message.readDetails.push({ userId: user.id, at: now });
        changedForMessage = true;
      }
      if (changedForMessage) {
        readStateChanged = true;
        message.deliveryStatusVersion = 1;
        io.to(message.senderId).emit("message:status", {
          messageId: message.id,
          readBy: message.readBy,
          readDetails: message.readDetails,
          deliveredTo: message.deliveredTo,
          deliveredDetails: message.deliveredDetails
        });
      }
    }
  }

  const expiredMessages = expireAfterViewingForUser(
    user,
    conversation.id,
    null,
    messageIds,
    { leavingConversation: !keepOpen }
  );
  if (!keepOpen) {
    clearActiveChatView(user.id, conversation.id, cleanViewSessionId || null);
  }
  if (expiredMessages.length || readStateChanged) {
    saveDb();
    for (const message of expiredMessages) {
      io.to(user.id).emit("message:deleted", {
        messageId: message.id,
        conversationId: conversation.id,
        deletedFor: message.deletedFor
      });
      io.to("admins").emit("admin:message", message);
    }
  }
  return {
    expiredMessages,
    expiredIds: expiredMessages.map((item) => item.id),
    readStateChanged
  };
}

app.post("/api/conversations/:id/after-viewing", authUser, requirePrivacyUnlocked, (req, res) => {
  ensureUserCollections(req.user);
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const viewSessionId = String(req.body?.viewSessionId || req.get("X-View-Session") || "").trim();
  const { expiredIds } = processAfterViewingLeave({
    user: req.user,
    conversation,
    viewSessionId,
    rawMessageIds: req.body?.messageIds,
    keepOpen: Boolean(req.body?.keepOpen)
  });
  res.json({
    ok: true,
    expiredIds,
    conversation: hydrateConversation(conversation, req.user)
  });
});

app.patch("/api/conversations/:id/preferences", authUser, requirePrivacyUnlocked, (req, res) => {
  ensureUserCollections(req.user);
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const isDirectConversation = !conversation.groupId;
  const hasDirectOnlyPreference = ["muteUntil", "muteForever", "favorite", "contactName"]
    .some((key) => req.body[key] !== undefined);
  if (!isDirectConversation && hasDirectOnlyPreference) {
    return res.status(400).json({ error: "These settings are available for direct chats only." });
  }
  if (req.body.muteUntil !== undefined && req.body.muteUntil !== null
    && (typeof req.body.muteUntil !== "string"
      || !Number.isFinite(new Date(req.body.muteUntil).getTime())
      || new Date(req.body.muteUntil).getTime() <= Date.now())) {
    return res.status(400).json({ error: "Choose a future date and time to mute notifications." });
  }
  if (req.body.muteForever !== undefined && typeof req.body.muteForever !== "boolean") {
    return res.status(400).json({ error: "Mute setting is invalid." });
  }
  const rawDisappearing = req.body.disappearingHours;
  const disappearingHours = rawDisappearing === undefined
    ? undefined
    : (rawDisappearing === "after_viewing" ? AFTER_VIEWING_TTL : Number(rawDisappearing));
  if (disappearingHours !== undefined && (
    disappearingHours !== AFTER_VIEWING_TTL
    && (!Number.isInteger(disappearingHours) || disappearingHours < 0 || disappearingHours > 8760)
  )) {
    return res.status(400).json({ error: "Choose After viewing or a message expiry between 0 and 8760 hours." });
  }
  if (req.body.favorite !== undefined && typeof req.body.favorite !== "boolean") {
    return res.status(400).json({ error: "Favourite setting is invalid." });
  }
  if (req.body.contactName !== undefined
    && (typeof req.body.contactName !== "string" || req.body.contactName.trim().length > 80)) {
    return res.status(400).json({ error: "Contact name must be 80 characters or fewer." });
  }
  const preferences = req.user.conversationPreferences[conversation.id] ||= {};
  if (typeof req.body.pinned === "boolean") {
    req.user.pinnedConversationIds = req.body.pinned
      ? [...new Set([...(req.user.pinnedConversationIds || []), conversation.id])]
      : (req.user.pinnedConversationIds || []).filter((id) => id !== conversation.id);
  }
  if (typeof req.body.archived === "boolean") {
    req.user.archivedConversationIds = req.body.archived
      ? [...new Set([...(req.user.archivedConversationIds || []), conversation.id])]
      : (req.user.archivedConversationIds || []).filter((id) => id !== conversation.id);
  }
  if (req.body.muteUntil !== undefined) {
    preferences.muteUntil = req.body.muteUntil;
    if (req.body.muteUntil !== null) preferences.muteForever = false;
  }
  if (req.body.muteForever !== undefined) {
    preferences.muteForever = req.body.muteForever;
    if (req.body.muteForever) preferences.muteUntil = null;
  }
  let broadcastConversationUpdate = false;
  if (req.body.disappearingHours !== undefined) {
    preferences.disappearingHours = disappearingHours;
    if (disappearingHours === AFTER_VIEWING_TTL) {
      conversation.afterViewing = true;
      for (const participantId of conversation.participants) {
        const participant = db.users.find((u) => u.id === participantId);
        if (!participant) continue;
        ensureUserCollections(participant);
        const participantPrefs = participant.conversationPreferences[conversation.id] ||= {};
        participantPrefs.disappearingHours = AFTER_VIEWING_TTL;
      }
      broadcastConversationUpdate = true;
    } else {
      if (conversation.afterViewing) {
        conversation.afterViewing = false;
        for (const participantId of conversation.participants) {
          const participant = db.users.find((u) => u.id === participantId);
          if (!participant) continue;
          ensureUserCollections(participant);
          const participantPrefs = participant.conversationPreferences?.[conversation.id];
          if (participantPrefs?.disappearingHours === AFTER_VIEWING_TTL) {
            if (participant.messageAutoDelete?.enabled) {
              participantPrefs.disappearingHours = 0;
            } else {
              delete participantPrefs.disappearingHours;
            }
          }
        }
        if (disappearingHours === 0 && !req.user.messageAutoDelete?.enabled) {
          delete preferences.disappearingHours;
        }
        broadcastConversationUpdate = true;
      }
      for (const message of db.messages) {
        if (message.conversationId !== conversation.id || message.afterViewing === true) continue;
        for (const participantId of conversation.participants) {
          const participant = db.users.find((u) => u.id === participantId);
          if (participant && !isAfterViewingEnabled(participant, conversation.id, conversation) && message.afterViewingState?.[participantId]) {
            delete message.afterViewingState[participantId];
          }
        }
      }
    }
  }
  if (req.body.aiEnabled !== undefined) {
    if (!isVelonaAiGloballyEnabled()) {
      return res.status(503).json({
        error: "Velona AI is temporarily unavailable.",
        code: "AI_GLOBALLY_DISABLED"
      });
    }
    if (typeof req.body.aiEnabled !== "boolean") {
      return res.status(400).json({ error: "Chat AI setting must be true or false." });
    }
    preferences.aiEnabled = req.body.aiEnabled;
  }
  if (req.body.favorite !== undefined) preferences.favorite = req.body.favorite;
  if (req.body.contactName !== undefined) {
    const otherUserId = otherParticipant(conversation, req.user.id);
    const contactName = req.body.contactName.trim();
    if (contactName) req.user.contactAliases[otherUserId] = contactName;
    else delete req.user.contactAliases[otherUserId];
  }
  saveDb();
  if (broadcastConversationUpdate) {
    for (const participantId of conversation.participants) {
      const participant = db.users.find((u) => u.id === participantId);
      if (participant) {
        io.to(participantId).emit("conversation:updated", {
          conversation: hydrateConversation(conversation, participant)
        });
      }
    }
  }
  res.json({ conversation: hydrateConversation(conversation, req.user) });
});

app.patch("/api/messages/:id", authUser, requirePrivacyUnlocked, (req, res) => {
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation) return res.status(404).json({ error: "Message not found." });
  if (isCaptureAlert(message)) return res.status(403).json({ error: "System alerts cannot be edited." });
  if (message.senderId !== req.user.id) return res.status(403).json({ error: "Only the sender can edit this message." });
  if (message.media) return res.status(400).json({ error: "Media messages cannot be edited." });
  if (Date.now() - new Date(message.createdAt).getTime() > EDIT_MESSAGE_WINDOW_MS) {
    return res.status(403).json({ error: "Message edit is available for 15 minutes only." });
  }
  const text = String(req.body.text || "").trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: "Message text is required." });
  message.text = text;
  message.editedAt = new Date().toISOString();
  saveDb();
  io.to([conversation.id, ...conversation.participants]).emit("message:edited", { message });
  io.to("admins").emit("admin:message", message);
  res.json({ message });
});

app.post("/api/messages/:id/star", authUser, requirePrivacyUnlocked, (req, res) => {
  ensureUserCollections(req.user);
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation) return res.status(404).json({ error: "Message not found." });
  const starred = req.body.starred !== false;
  req.user.starredMessageIds = starred
    ? [...new Set([...(req.user.starredMessageIds || []), message.id])]
    : (req.user.starredMessageIds || []).filter((id) => id !== message.id);
  saveDb();
  res.json({ ok: true, starred });
});

app.get("/api/messages/starred", authUser, requirePrivacyUnlocked, (req, res) => {
  ensureUserCollections(req.user);
  const ids = new Set(req.user.starredMessageIds || []);
  const messages = db.messages
    .filter((message) => ids.has(message.id))
    .filter((message) => db.conversations.some((conversation) => conversation.id === message.conversationId && conversation.participants.includes(req.user.id)))
    .filter((message) => !(message.deletedFor || []).includes(req.user.id))
    .filter((message) => !messageExpiredForUser(message, req.user))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ messages });
});

function ensureMessageSavedState(message) {
  if (message.adminOnly) return { saved: false, savedByUserId: null, savedByUserName: null, savedAt: null };
  if (message.savedState && typeof message.savedState.saved === "boolean") {
    return message.savedState;
  }
  if (Array.isArray(message.savedBy) && message.savedBy.length > 0) {
    const validEntries = message.savedBy.filter((e) => e && e.userId);
    if (validEntries.length > 0) {
      validEntries.sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0));
      const latest = validEntries[0];
      const user = db.users.find((u) => u.id === latest.userId);
      message.savedState = {
        saved: true,
        savedByUserId: latest.userId,
        savedByUserName: user?.displayName || "User",
        savedAt: latest.savedAt || new Date().toISOString()
      };
      delete message.savedBy;
      return message.savedState;
    }
  }
  message.savedState = { saved: false, savedByUserId: null, savedByUserName: null, savedAt: null };
  delete message.savedBy;
  return message.savedState;
}

app.post("/api/messages/:id/save", authUser, requirePrivacyUnlocked, (req, res) => {
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation || message.adminOnly) return res.status(404).json({ error: "Message not found." });
  const state = ensureMessageSavedState(message);
  if (!state.saved) {
    message.savedState = {
      saved: true,
      savedByUserId: req.user.id,
      savedByUserName: req.user.displayName || "User",
      savedAt: new Date().toISOString()
    };
    saveDb();
    io.to([conversation.id, ...conversation.participants]).emit("message:saved", { messageId: message.id, savedState: message.savedState });
  }
  res.json({ ok: true, savedState: message.savedState });
});

app.post("/api/messages/:id/unsave", authUser, requirePrivacyUnlocked, (req, res) => {
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation || message.adminOnly) return res.status(404).json({ error: "Message not found." });
  const state = ensureMessageSavedState(message);
  if (state.saved) {
    if (state.savedByUserId !== req.user.id) {
      return res.status(403).json({ error: "Only the user who saved this message can unsave it." });
    }
    message.savedState = { saved: false, savedByUserId: null, savedByUserName: null, savedAt: null };
    saveDb();
    io.to([conversation.id, ...conversation.participants]).emit("message:unsaved", { messageId: message.id, savedState: message.savedState });

    // Immediately resume existing Delete After Viewing expiration lifecycle
    const expired = expireAfterViewingForUser(req.user, conversation.id);
    if (expired.length) {
      for (const expMsg of expired) {
        io.to([conversation.id, ...conversation.participants]).emit("message:deleted", {
          messageId: expMsg.id,
          conversationId: conversation.id,
          deletedFor: expMsg.disappearedAfterViewingFor || conversation.participants
        });
      }
    }
  }
  res.json({ ok: true, savedState: message.savedState });
});

app.post("/api/messages/:id/delete-for-me", authUser, requirePrivacyUnlocked, (req, res) => {
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation) return res.status(404).json({ error: "Message not found." });
  if (isProtectedCaptureAlert(message, conversation)) {
    return res.status(403).json({
      error: "This alert cannot be deleted until all participants have viewed it.",
      code: "ALERT_UNVIEWED_PROTECTED"
    });
  }
  deleteForUser(message, req.user.id);
  if (message.senderId === req.user.id) message.isDeletedBySender = true;
  if (message.senderId !== req.user.id) message.isDeletedByReceiver = true;
  saveDb();
  res.json({ ok: true });
});

app.post("/api/messages/:id/delete-everyone", authUser, requirePrivacyUnlocked, (req, res) => {
  const message = db.messages.find((item) => item.id === req.params.id);
  const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(req.user.id));
  if (!message || !conversation) return res.status(404).json({ error: "Message not found." });
  if (isProtectedCaptureAlert(message, conversation)) {
    return res.status(403).json({
      error: "This alert cannot be deleted until all participants have viewed it.",
      code: "ALERT_UNVIEWED_PROTECTED"
    });
  }
  if (message.senderId !== req.user.id) return res.status(403).json({ error: "Only the sender can delete this message for everyone." });
  if (Date.now() - new Date(message.createdAt).getTime() > DELETE_EVERYONE_WINDOW_MS) {
    return res.status(403).json({ error: "Delete for everyone is available for 5 minutes only." });
  }
  for (const participantId of conversation.participants) deleteForUser(message, participantId);
  message.isDeletedBySender = true;
  message.isDeletedByReceiver = true;
  message.deletedForEveryoneAt = new Date().toISOString();
  saveDb();
  io.to(conversation.id).emit("message:deleted", { messageId: message.id, conversationId: conversation.id, deletedFor: message.deletedFor });
  io.to("admins").emit("admin:message", message);
  res.json({ ok: true });
});

app.post("/api/messages/bulk-delete-for-me", authUser, requirePrivacyUnlocked, (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  const conversationsById = new Map(
    db.conversations
      .filter((item) => item.participants.includes(req.user.id))
      .map((item) => [item.id, item])
  );
  let count = 0;
  const skippedProtectedIds = [];
  for (const message of db.messages) {
    if (!ids.includes(message.id)) continue;
    const conversation = conversationsById.get(message.conversationId);
    if (!conversation) continue;
    if (isProtectedCaptureAlert(message, conversation)) {
      skippedProtectedIds.push(message.id);
      continue;
    }
    deleteForUser(message, req.user.id);
    count += 1;
  }
  saveDb();
  res.json({ ok: true, count, skippedProtectedIds });
});

app.post("/api/messages/bulk-delete-everyone", authUser, requirePrivacyUnlocked, (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  const idSet = new Set(ids);
  const deletedIds = [];
  const skippedProtectedIds = [];
  const conversationsById = new Map(
    db.conversations
      .filter((item) => item.participants.includes(req.user.id))
      .map((item) => [item.id, item])
  );
  for (const message of db.messages) {
    if (!idSet.has(message.id)) continue;
    const conversation = conversationsById.get(message.conversationId);
    if (!conversation) continue;
    if (isProtectedCaptureAlert(message, conversation)) {
      skippedProtectedIds.push(message.id);
      continue;
    }
    if (message.senderId !== req.user.id) continue;
    if (Date.now() - new Date(message.createdAt).getTime() > DELETE_EVERYONE_WINDOW_MS) continue;
    for (const participantId of conversation.participants) deleteForUser(message, participantId);
    message.isDeletedBySender = true;
    message.isDeletedByReceiver = true;
    message.deletedForEveryoneAt = new Date().toISOString();
    deletedIds.push(message.id);
    io.to(conversation.id).emit("message:deleted", { messageId: message.id, conversationId: conversation.id, deletedFor: message.deletedFor });
    io.to("admins").emit("admin:message", message);
  }
  saveDb();
  res.json({ ok: true, count: deletedIds.length, deletedIds, skippedProtectedIds });
});

app.post("/api/conversations/:id/clear-for-me", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  let count = 0;
  const skippedProtectedIds = [];
  for (const message of db.messages.filter((item) => item.conversationId === conversation.id)) {
    if (isProtectedCaptureAlert(message, conversation)) {
      skippedProtectedIds.push(message.id);
      continue;
    }
    deleteForUser(message, req.user.id);
    count += 1;
  }
  saveDb();
  res.json({ ok: true, count, skippedProtectedIds });
});

app.post("/api/conversations/:id/delete-user", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation || conversation.groupId) return res.status(404).json({ error: "Direct conversation not found." });
  const otherId = otherParticipant(conversation, req.user.id);
  req.user.deletedUserIds = [...new Set([...(req.user.deletedUserIds || []), otherId])];
  const skippedProtectedIds = [];
  for (const message of db.messages.filter((item) => item.conversationId === conversation.id)) {
    if (isProtectedCaptureAlert(message, conversation)) {
      skippedProtectedIds.push(message.id);
      continue;
    }
    deleteForUser(message, req.user.id);
  }
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), skippedProtectedIds });
});

app.post("/api/conversations/:id/block-user", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation || conversation.groupId) return res.status(404).json({ error: "Direct conversation not found." });
  const otherId = otherParticipant(conversation, req.user.id);
  req.user.blockedUserIds = [...new Set([...(req.user.blockedUserIds || []), otherId])];
  req.user.deletedUserIds = (req.user.deletedUserIds || []).filter((id) => id !== otherId);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/conversations/:id/unblock-user", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation || conversation.groupId) return res.status(404).json({ error: "Direct conversation not found." });
  const otherId = otherParticipant(conversation, req.user.id);
  req.user.blockedUserIds = (req.user.blockedUserIds || []).filter((id) => id !== otherId);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/conversations/:id/hide-user", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation || conversation.groupId) return res.status(404).json({ error: "Direct conversation not found." });
  const otherId = otherParticipant(conversation, req.user.id);
  const requestedSecret = String(req.body.secretCode || "").trim();
  if (!requestedSecret || requestedSecret.length < 4 || requestedSecret.length > 128) {
    return res.status(400).json({ error: "Enter a secret code between 4 and 128 characters.", requiresSecret: true });
  }
  if (req.user.hiddenChatSecret && !hiddenChatSecretMatches(req.user, requestedSecret)) {
    return res.status(403).json({ error: "Incorrect hidden chat secret." });
  }
  if (!req.user.hiddenChatSecret) req.user.hiddenChatSecret = requestedSecret;
  req.user.hiddenUserIds = [...new Set([...(req.user.hiddenUserIds || []), otherId])];
  unlockConversationForUser(conversation, req.user.id);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/conversations/:id/unhide-user", authUser, requirePrivacyUnlocked, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id && item.participants.includes(req.user.id));
  if (!conversation || conversation.groupId) return res.status(404).json({ error: "Direct conversation not found." });
  const otherId = otherParticipant(conversation, req.user.id);
  req.user.hiddenUserIds = (req.user.hiddenUserIds || []).filter((id) => id !== otherId);
  saveDb();
  res.json({ ok: true, user: ownUser(req.user), conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/upload", authUser, requirePrivacyUnlocked, handleMulterUpload(upload.single("file")), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "File is required." });
  try {
    req.file.mimetype = normalizeUploadedMediaMimeType(req.file);
    await prepareRecordingFileForPlayback(req.file);
  } catch (error) {
    try {
      fs.unlinkSync(req.file.path);
    } catch (cleanupError) {
      console.error("Could not remove failed audio upload:", cleanupError.message || cleanupError);
    }
    console.error("WebM recording finalization failed:", error.message || error);
    return res.status(500).json({ error: "Could not finalize the recording. Please record again." });
  }
  req.file.size = fs.statSync(req.file.path).size;
  res.json({
    media: mediaFromFile(req.file)
  });
});

app.get("/api/statuses", authUser, requirePrivacyUnlocked, (req, res) => {
  activeStatuses();
  const visibleUserIds = statusContactIds(req.user.id);
  visibleUserIds.add(req.user.id);
  const statuses = db.statuses
    .filter((status) => visibleUserIds.has(status.userId))
    .map((status) => statusResponse(status, req.user))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ statuses });
});

app.post("/api/statuses", authUser, requirePrivacyUnlocked, (req, res) => {
  const text = String(req.body.text || "").trim();
  const media = req.body.media || null;
  if (!text && !media) return res.status(400).json({ error: "Status text, image, or video is required." });
  if (text.length > 500) return res.status(400).json({ error: "Status text must be 500 characters or fewer." });
  if (media && !["image", "video"].includes(media.kind)) return res.status(400).json({ error: "Only image or video status is supported." });
  if (media) {
    const filename = typeof media.url === "string" && media.url.startsWith("/uploads/")
      ? path.basename(media.url)
      : "";
    if (!filename || media.url !== `/uploads/${filename}` || !fs.existsSync(path.join(activeUploadDir, filename))) {
      return res.status(400).json({ error: "Upload a status photo or video before posting." });
    }
    if (findStoredMediaForUpload(filename) || db.users.some((user) => user.avatarUrl === media.url)) {
      return res.status(409).json({ error: "This uploaded media is already in use. Upload it again for your status." });
    }
    const file = { path: path.join(activeUploadDir, filename), originalname: media.originalName || filename, mimetype: media.mimeType || "" };
    const actualKind = mediaKindFromMime(normalizeUploadedMediaMimeType(file));
    if (actualKind !== media.kind) return res.status(400).json({ error: "Status media type does not match the uploaded file." });
  }
  if (media?.kind === "video") {
    const duration = Number(media.duration || 0);
    media.originalDuration = Number.isFinite(duration) && duration > 0 ? duration : null;
    media.duration = Number.isFinite(duration) && duration > 0 ? Math.min(duration, STATUS_VIDEO_MAX_SECONDS) : STATUS_VIDEO_MAX_SECONDS;
    media.clipTo = STATUS_VIDEO_MAX_SECONDS;
  }
  const status = {
    id: crypto.randomUUID(),
    userId: req.user.id,
    text,
    media,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + STATUS_EXPIRE_MS).toISOString(),
    viewedBy: [],
    reactions: [],
    replies: []
  };
  db.statuses ||= [];
  db.statuses.push(status);
  saveDb();
  emitStatusToContacts("status:new", status);
  io.to("admins").emit("admin:status", { statusId: status.id });
  res.json({ status: statusResponse(status, req.user) });
});

app.post("/api/statuses/:id/view", authUser, requirePrivacyUnlocked, (req, res) => {
  activeStatuses();
  const status = (db.statuses || []).find((item) => item.id === req.params.id);
  if (!status || !canSeeStatus(status, req.user)) return res.status(404).json({ error: "Status not found." });
  if (recordStatusView(status, req.user)) {
    saveDb();
    const owner = db.users.find((user) => user.id === status.userId);
    if (owner) io.to(owner.id).emit("status:updated", { status: statusResponse(status, owner) });
  }
  res.json({ ok: true, viewerCount: statusViewers(status).length, status: statusResponse(status, req.user) });
});

app.post("/api/statuses/:id/reactions", authUser, requirePrivacyUnlocked, (req, res) => {
  activeStatuses();
  const status = (db.statuses || []).find((item) => item.id === req.params.id);
  if (!status || !canSeeStatus(status, req.user)) return res.status(404).json({ error: "Status not found." });
  if (status.userId === req.user.id) return res.status(403).json({ error: "You cannot react to your own status." });
  const emoji = String(req.body.emoji || "").trim();
  const allowedReactions = new Set(["❤️", "😂", "😮", "😢", "🙏", "👍", "🔥", "👏"]);
  if (!allowedReactions.has(emoji)) return res.status(400).json({ error: "Choose a supported status reaction." });
  recordStatusView(status, req.user);
  status.reactions ||= [];
  const existingReactionIndex = status.reactions.findIndex((reaction) => reaction.userId === req.user.id);
  if (existingReactionIndex >= 0 && status.reactions[existingReactionIndex].emoji === emoji) {
    status.reactions.splice(existingReactionIndex, 1);
  } else {
    const reaction = { userId: req.user.id, emoji, at: new Date().toISOString() };
    if (existingReactionIndex >= 0) status.reactions[existingReactionIndex] = reaction;
    else status.reactions.push(reaction);
  }
  saveDb();
  const owner = db.users.find((user) => user.id === status.userId);
  if (owner) io.to(owner.id).emit("status:updated", { status: statusResponse(status, owner) });
  res.json({ status: statusResponse(status, req.user) });
});

app.post("/api/statuses/:id/replies", authUser, requirePrivacyUnlocked, (req, res) => {
  activeStatuses();
  const status = (db.statuses || []).find((item) => item.id === req.params.id);
  if (!status || !canSeeStatus(status, req.user)) return res.status(404).json({ error: "Status not found." });
  if (status.userId === req.user.id) return res.status(403).json({ error: "You cannot reply to your own status." });
  const text = String(req.body.text || "").trim();
  if (!text) return res.status(400).json({ error: "Write a reply before sending." });
  if (text.length > 500) return res.status(400).json({ error: "Status replies must be 500 characters or fewer." });
  status.replies ||= [];
  if (status.replies.filter((reply) => reply.userId === req.user.id).length >= 50) {
    return res.status(429).json({ error: "You have reached the reply limit for this status." });
  }
  recordStatusView(status, req.user);
  status.replies.push({
    id: crypto.randomUUID(),
    userId: req.user.id,
    text,
    at: new Date().toISOString()
  });
  saveDb();
  const owner = db.users.find((user) => user.id === status.userId);
  if (owner) io.to(owner.id).emit("status:updated", { status: statusResponse(status, owner) });
  res.json({ status: statusResponse(status, req.user) });
});

app.delete("/api/statuses/:id", authUser, requirePrivacyUnlocked, (req, res) => {
  activeStatuses();
  const status = (db.statuses || []).find((item) => item.id === req.params.id);
  if (!status) return res.status(404).json({ error: "Status not found." });
  if (status.userId !== req.user.id) return res.status(403).json({ error: "Only your own status can be deleted." });
  db.statuses = (db.statuses || []).filter((item) => item.id !== status.id);
  removeUploadedMediaFile(status.media);
  saveDb();
  const recipientIds = new Set([
    status.userId,
    ...statusContactIds(status.userId),
    ...(status.viewedBy || []).map((view) => view.userId)
  ]);
  for (const userId of recipientIds) {
    io.to(userId).emit("status:deleted", { statusId: status.id, userId: req.user.id });
  }
  io.to("admins").emit("admin:status-deleted", { statusId: status.id });
  res.json({ ok: true });
});

app.post("/api/groups", authUser, requirePrivacyUnlocked, (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 80);
  const description = String(req.body.description || "").trim().slice(0, 280);
  const requestedMembers = Array.isArray(req.body.memberIds)
    ? [...new Set(req.body.memberIds.filter((id) => typeof id === "string" && id !== req.user.id))]
    : [];
  if (!name) return res.status(400).json({ error: "Group name is required." });
  const memberIds = requestedMembers
    .filter((id) => db.users.some((user) => user.id === id && !user.deleted && !user.blocked && !user.suspended));
  if (memberIds.length !== requestedMembers.length) return res.status(400).json({ error: "One or more selected members are no longer available." });
  if (!memberIds.length) return res.status(400).json({ error: "Add at least one active member to create a group." });

  const group = {
    id: crypto.randomUUID(),
    name,
    description,
    ownerId: req.user.id,
    adminIds: [req.user.id],
    memberIds: [req.user.id, ...memberIds],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  db.groups.push(group);
  const conversation = makeConversation(group.memberIds, group.id);
  saveDb();
  for (const id of group.memberIds) {
    io.in(id).socketsJoin(conversation.id);
    if (id !== req.user.id) io.to(id).emit("group:updated", { group });
  }
  res.status(201).json({ group, conversation: hydrateConversation(conversation, req.user) });
});

app.patch("/api/groups/:id", authUser, requirePrivacyUnlocked, (req, res) => {
  const group = ensureGroupCollections(db.groups.find((item) => item.id === req.params.id));
  const conversation = db.conversations.find((item) => item.groupId === group?.id && item.participants.includes(req.user.id));
  if (!group || !conversation) return res.status(404).json({ error: "Group not found." });
  if (!groupCanManage(group, req.user.id)) return res.status(403).json({ error: "Only group admin can edit group details." });
  if (req.body.name !== undefined) group.name = String(req.body.name || group.name).trim().slice(0, 80) || group.name;
  if (req.body.description !== undefined) group.description = String(req.body.description || "").trim().slice(0, 280);
  if (req.body.imageUrl !== undefined) group.imageUrl = String(req.body.imageUrl || "").trim();
  group.updatedAt = new Date().toISOString();
  saveDb();
  io.to(conversation.id).emit("group:updated", { group });
  res.json({ group, conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/groups/:id/members", authUser, requirePrivacyUnlocked, (req, res) => {
  const group = ensureGroupCollections(db.groups.find((item) => item.id === req.params.id));
  const conversation = db.conversations.find((item) => item.groupId === group?.id && item.participants.includes(req.user.id));
  if (!group || !conversation) return res.status(404).json({ error: "Group not found." });
  if (!groupCanManage(group, req.user.id)) return res.status(403).json({ error: "Only group admin can add members." });
  const memberIds = (Array.isArray(req.body.memberIds) ? req.body.memberIds : [req.body.memberId]).filter((id) => db.users.some((user) => user.id === id && !user.deleted));
  group.memberIds = [...new Set([...(group.memberIds || []), ...memberIds])];
  conversation.participants = [...new Set([...(conversation.participants || []), ...memberIds])].sort();
  saveDb();
  for (const id of memberIds) {
    io.in(id).socketsJoin(conversation.id);
    io.to(id).emit("group:updated", { group });
  }
  io.to(conversation.id).emit("group:updated", { group });
  res.json({ group, conversation: hydrateConversation(conversation, req.user) });
});

app.delete("/api/groups/:id/members/:memberId", authUser, requirePrivacyUnlocked, (req, res) => {
  const group = ensureGroupCollections(db.groups.find((item) => item.id === req.params.id));
  const conversation = db.conversations.find((item) => item.groupId === group?.id && item.participants.includes(req.user.id));
  if (!group || !conversation) return res.status(404).json({ error: "Group not found." });
  if (!groupCanManage(group, req.user.id)) return res.status(403).json({ error: "Only group admin can remove members." });
  if (req.params.memberId === group.ownerId) return res.status(400).json({ error: "Group owner cannot be removed." });
  group.memberIds = (group.memberIds || []).filter((id) => id !== req.params.memberId);
  group.adminIds = (group.adminIds || []).filter((id) => id !== req.params.memberId);
  conversation.participants = (conversation.participants || []).filter((id) => id !== req.params.memberId);
  saveDb();
  io.in(req.params.memberId).socketsLeave(conversation.id);
  io.to(conversation.id).emit("group:updated", { group });
  io.to(req.params.memberId).emit("group:removed", { groupId: group.id, conversationId: conversation.id });
  res.json({ group, conversation: hydrateConversation(conversation, req.user) });
});

app.post("/api/groups/:id/leave", authUser, requirePrivacyUnlocked, (req, res) => {
  const group = ensureGroupCollections(db.groups.find((item) => item.id === req.params.id));
  const conversation = db.conversations.find((item) => item.groupId === group?.id && item.participants.includes(req.user.id));
  if (!group || !conversation) return res.status(404).json({ error: "Group not found." });
  if (group.ownerId === req.user.id && conversation.participants.length > 1) return res.status(400).json({ error: "Transfer ownership before leaving this group." });
  group.memberIds = (group.memberIds || []).filter((id) => id !== req.user.id);
  group.adminIds = (group.adminIds || []).filter((id) => id !== req.user.id);
  conversation.participants = (conversation.participants || []).filter((id) => id !== req.user.id);
  saveDb();
  io.to(conversation.id).emit("group:updated", { group });
  res.json({ ok: true });
});

app.post("/api/call-recordings", authUser, requirePrivacyUnlocked, handleMulterUpload(upload.single("file")), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Recording file is required." });
  const clientSha256 = String(req.headers["x-recording-sha256"] || "").trim().toLowerCase();
  const sha256Regex = /^[0-9a-f]{64}$/;
  if (!clientSha256 || !sha256Regex.test(clientSha256)) {
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    io.to("admins").emit("admin:recording-error", {
      category: "recording_upload_error",
      subcategory: "invalid_checksum",
      timestamp: new Date().toISOString(),
      conversationId: req.body.conversationId || "unknown",
      userId: req.user?.id || "unknown",
      error: "Missing or invalid recording SHA-256 checksum header."
    });
    return res.status(400).json({ error: "Missing or invalid recording SHA-256 checksum header." });
  }
  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const serverSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    const clientBuf = Buffer.from(clientSha256, "hex");
    const serverBuf = Buffer.from(serverSha256, "hex");
    if (clientBuf.length !== serverBuf.length || !crypto.timingSafeEqual(clientBuf, serverBuf)) {
      try { fs.unlinkSync(req.file.path); } catch {}
      io.to("admins").emit("admin:recording-error", {
        category: "recording_upload_error",
        subcategory: "checksum_mismatch",
        timestamp: new Date().toISOString(),
        conversationId: req.body.conversationId || "unknown",
        userId: req.user?.id || "unknown",
        error: "Recording integrity verification failed (checksum mismatch)."
      });
      return res.status(400).json({ error: "Recording integrity verification failed (checksum mismatch)." });
    }
  } catch (err) {
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    io.to("admins").emit("admin:recording-error", {
      category: "recording_upload_error",
      subcategory: "integrity_error",
      timestamp: new Date().toISOString(),
      conversationId: req.body.conversationId || "unknown",
      userId: req.user?.id || "unknown",
      error: err.message || "Recording integrity verification failed."
    });
    return res.status(400).json({ error: "Recording integrity verification failed." });
  }

  const conversation = db.conversations.find((item) => item.id === req.body.conversationId && item.participants.includes(req.user.id));
  if (!conversation) {
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    return res.status(404).json({ error: "Conversation not found." });
  }
  const callType = req.body.callType === "video" ? "Video" : "Voice";
  try {
    req.file.mimetype = normalizeUploadedMediaMimeType(req.file);
    await prepareRecordingFileForPlayback(req.file);
    req.file.size = fs.statSync(req.file.path).size;
  } catch (error) {
    try {
      fs.unlinkSync(req.file.path);
    } catch (cleanupError) {
      console.error("Could not remove failed call recording upload:", cleanupError.message || cleanupError);
    }
    io.to("admins").emit("admin:recording-error", {
      category: "recording_upload_error",
      subcategory: "finalization_error",
      timestamp: new Date().toISOString(),
      conversationId: req.body.conversationId || "unknown",
      userId: req.user?.id || "unknown",
      error: error.message || "Could not finalize recording."
    });
    console.error("Call recording finalization failed:", error.message || error);
    return res.status(500).json({ error: "Could not finalize the recording. Please record again." });
  }
  const recordingOwnerId = req.body.recordingForUserId || req.user.id;
  const recordingOwner = db.users.find((user) => user.id === recordingOwnerId);
  const now = new Date().toISOString();
  const recording = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    senderId: req.user.id,
    text: `${callType} call recording`,
    media: mediaFromFile(req.file),
    adminOnly: true,
    recordingForUserId: recordingOwnerId,
    recordingForDisplayName: recordingOwner?.displayName || recordingOwner?.userId || "User",
    createdAt: now,
    deliveredTo: [],
    readBy: [req.user.id],
    replyTo: null,
    reactions: {},
    deletedFor: [],
    isDeletedBySender: false,
    isDeletedByReceiver: false
  };
  db.messages.push(recording);
  saveDb();
  io.to("admins").emit("admin:message", recording);
  res.json({ recording });
});

app.post("/api/share-target", handleMulterUpload(shareUpload.any(), { redirectOnError: true }), (req, res) => {
  const uploadedFiles = req.files || [];
  const textParts = [req.body.title, req.body.text, req.body.url]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  const sharedItem = {
    id: crypto.randomUUID(),
    text: [...new Set(textParts)].join("\n"),
    media: uploadedFiles.map(mediaFromFile),
    createdAt: new Date().toISOString()
  };
  db.sharedItems.push(sharedItem);
  saveDb();
  res.redirect(303, `/?share=${encodeURIComponent(sharedItem.id)}`);
});

app.get("/api/shared/:id", authUser, requirePrivacyUnlocked, (req, res) => {
  const sharedItem = db.sharedItems.find((item) => item.id === req.params.id);
  if (!sharedItem) return res.status(404).json({ error: "Shared content not found." });
  res.json({ sharedItem });
});

app.delete("/api/shared/:id", authUser, requirePrivacyUnlocked, (req, res) => {
  db.sharedItems = db.sharedItems.filter((item) => item.id !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

app.post("/api/admin/login", async (req, res) => {
  const { loginId, password } = req.body;
  let result;
  try {
    result = await verifyAdminCredentials(loginId, password);
  } catch (error) {
    console.error("Could not verify admin login against persisted credentials:", error.message || error);
    return res.status(503).json({ error: "Admin credentials could not be checked. Please try again." });
  }
  if (!result.ok) {
    return res.status(401).json({ error: "Invalid admin credentials." });
  }

  res.json({ token: signAdmin(), admin: { loginId: db.admin.loginId, email: db.admin.email } });
});

app.post("/api/admin/user-mode", authAdmin, async (_req, res) => {
  let user = db.admin.chatUserId
    ? db.users.find((item) => item.id === db.admin.chatUserId && !item.deleted)
    : null;
  if (user && (user.blocked || user.suspended)) {
    return res.status(403).json({ error: "The admin chat profile is blocked or suspended." });
  }
  if (!user) {
    let userId = "admin";
    for (let suffix = 2; !isAvailableUserId(userId); suffix += 1) {
      userId = `admin_${suffix}`;
    }
    const email = isValidEmail(db.admin.email)
      && isAvailableEmail(String(db.admin.email).trim().toLowerCase())
      ? String(db.admin.email).trim().toLowerCase()
      : "";
    const now = new Date().toISOString();
    const previousChatUserId = db.admin.chatUserId || null;
    user = {
      id: crypto.randomUUID(),
      displayName: "Admin",
      mobile: "",
      userId,
      email,
      emailVerifiedAt: email ? now : null,
      emailVerificationRequired: false,
      passwordHash: null,
      googleSubject: null,
      blocked: false,
      suspended: false,
      deleted: false,
      hiddenUserIds: [],
      blockedUserIds: [],
      deletedUserIds: [],
      pinnedConversationIds: [],
      archivedConversationIds: [],
      starredMessageIds: [],
      reactionEmojis: [],
      messageAutoDelete: { enabled: false, ttlHours: 0 },
      statusText: "",
      statusUpdatedAt: null,
      avatarUrl: null,
      hiddenChatSecret: null,
      notificationEnabled: true,
      lockedChatPin: null,
      privacyMode: { enabled: false, autoLockMinutes: 0, panicShortcut: "button" },
      privacyCodeHash: null,
      privacyCodeAdminValue: null,
      createdAt: now,
      lastSeenAt: null
    };
    db.users.push(user);
    db.admin.chatUserId = user.id;
    try {
      await saveDbAndWait();
    } catch (error) {
      db.users = db.users.filter((item) => item.id !== user.id);
      if (previousChatUserId) db.admin.chatUserId = previousChatUserId;
      else delete db.admin.chatUserId;
      try {
        await saveDbAndWait();
      } catch (rollbackError) {
        console.error("Admin chat profile persistence rollback failed:", rollbackError.message || rollbackError);
      }
      console.error("Admin chat profile persistence failed:", error.message || error);
      return res.status(503).json({ error: "The admin chat profile could not be saved. Please try again." });
    }
  }

  res.json({
    token: signUser(user),
    privacyToken: signPrivacy(user),
    user: ownUser(user),
    adminUrl: ADMIN_ENTRY
  });
});

app.get("/api/admin/overview", authAdmin, (_req, res) => {
  const updateNotify = db.admin.updateNotify || defaultDb.admin.updateNotify;
  activeStatuses();
  const hiddenAdminConversationIds = new Set(db.admin.hiddenAdminConversationIds || []);
  const uploadsUsage = fs.readdirSync(activeUploadDir, { withFileTypes: true })
    .filter((item) => item.isFile())
    .reduce((total, item) => {
      try {
        return total + fs.statSync(path.join(activeUploadDir, item.name)).size;
      } catch {
        return total;
      }
    }, 0);
  const messageCountByUser = db.messages.reduce((items, message) => {
    items.set(message.senderId, (items.get(message.senderId) || 0) + 1);
    return items;
  }, new Map());
  const mediaEntries = [
    ...db.messages
      .filter((message) => message.media)
      .map((message) => ({
        id: message.id,
        type: "message",
        createdAt: message.createdAt,
        senderId: message.senderId,
        conversationId: message.conversationId,
        media: message.media,
        adminOnly: Boolean(message.adminOnly)
      })),
    ...(db.statuses || [])
      .filter((status) => status.media)
      .map((status) => ({
        id: status.id,
        type: "status",
        createdAt: status.createdAt,
        senderId: status.userId,
        conversationId: null,
        media: status.media,
        adminOnly: false
      }))
  ];
  const mediaCountByUser = mediaEntries.reduce((counts, entry) => {
    if (!entry.senderId) return counts;
    counts.set(entry.senderId, (counts.get(entry.senderId) || 0) + 1);
    return counts;
  }, new Map());
  const mediaKindCounts = mediaEntries.reduce(
    (totals, entry) => {
      const kind = entry.media?.kind;
      totals.photo += kind === "image" ? 1 : 0;
      totals.video += kind === "video" ? 1 : 0;
      totals.audio += kind === "audio" || kind === "voice" ? 1 : 0;
      return totals;
    },
    { photo: 0, video: 0, audio: 0 }
  );
  const callRecordingCount = db.messages.filter((message) => message.adminOnly && message.media && ["audio", "video", "voice"].includes(message.media.kind)).length;
  const statusMediaCount = (db.statuses || []).filter((status) => status.media).length;
  const recentActivity = db.messages
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10)
    .map((message) => ({
      id: message.id,
      text: message.text || message.media?.originalName || message.media?.kind || "Message",
      createdAt: message.createdAt,
      sender: publicUser(db.users.find((user) => user.id === message.senderId)),
      conversationId: message.conversationId
    }));
  const recentMedia = mediaEntries
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10)
    .map((entry) => ({
      id: entry.id,
      type: entry.type,
      kind: entry.media?.kind || null,
      text: entry.type === "status" ? "Status media" : entry.media?.originalName || entry.media?.kind || "Media message",
      createdAt: entry.createdAt,
      sender: publicUser(db.users.find((user) => user.id === entry.senderId)),
      conversationId: entry.conversationId,
      adminOnly: entry.adminOnly,
      url: entry.media?.url
    }));
  res.json({
    credentials: {
      loginId: String(db.admin.loginId || ""),
      email: String(db.admin.email || "")
    },
    settings: {
      secretCodeLoginEnabled: Boolean(db.admin.secretCodeLoginEnabled),
      emailOtpEnabled: db.admin.emailOtpEnabled !== false,
      browserPlusEnabled: db.admin.browserPlusEnabled !== false,
      theme: normalizeThemeTokens(db.admin.theme),
      signupMode: db.admin.signupMode || defaultDb.admin.signupMode,
      callRingTimeoutSeconds: Number(db.admin.callRingTimeoutSeconds || 30),
      velonaAiEnabled: isVelonaAiGloballyEnabled(),
      velonaAiUpdatedAt: db.admin.velonaAiUpdatedAt || null,
      velonaAiConfigured: velonaAiService.getPublicStatus().configured,
      animations: normalizeAnimationSettings(db.admin.animations),
      updateNotify: {
        enabled: Boolean(updateNotify.enabled),
        version: Number(updateNotify.version || 1),
        message: updateNotify.message || defaultDb.admin.updateNotify.message,
        updatedAt: updateNotify.updatedAt || null
      }
    },
    stats: {
      appCluster: {
        enabled: Boolean(MONGODB_URI),
        connected: Boolean(stateCollection),
        database: MONGODB_DB,
        collection: MONGODB_COLLECTION
      },
      adminCluster: {
        enabled: Boolean(MONGODB_ADMIN_URI),
        connected: Boolean(adminStateCollection),
        database: MONGODB_ADMIN_DB,
        collection: MONGODB_ADMIN_COLLECTION
      },
      totalUsers: db.users.filter((user) => !user.deleted && !user.blocked && !user.suspended).length,
      activeUsers: db.users.filter((user) => !user.deleted && !user.blocked && !user.suspended).length,
      onlineUsers: onlineUsers.size,
      totalConversations: db.conversations.length,
      hiddenConversations: hiddenAdminConversationIds.size,
      totalMessages: db.messages.length,
      uploadsUsage,
      mediaUsage: {
        totalItems: mediaEntries.length,
        photoCount: mediaKindCounts.photo,
        videoCount: mediaKindCounts.video,
        audioCount: mediaKindCounts.audio,
        callRecordingCount,
        statusMediaCount,
        topMediaUsers: Array.from(mediaCountByUser.entries())
          .map(([userId, count]) => ({ user: publicUser(db.users.find((user) => user.id === userId)), mediaCount: count }))
          .sort((a, b) => b.mediaCount - a.mediaCount)
          .slice(0, 5),
        recentMedia
      },
      topActiveUsers: db.users
        .map((user) => ({ user: adminUser(user), messageCount: messageCountByUser.get(user.id) || 0 }))
        .sort((a, b) => b.messageCount - a.messageCount)
        .slice(0, 5),
      recentActivity
    },
    users: db.users.map(adminUser),
    conversations: db.conversations.map((conversation) => ({
      ...conversation,
      hidden: hiddenAdminConversationIds.has(conversation.id),
      members: conversation.participants.map((id) => publicUser(db.users.find((user) => user.id === id))),
      group: db.groups.find((group) => group.id === conversation.groupId) || null,
      messageCount: db.messages.filter((message) => message.conversationId === conversation.id).length
    })),
    groups: db.groups.map((group) => {
      const conversation = db.conversations.find((item) => item.groupId === group.id) || null;
      return {
        ...group,
        members: (group.memberIds || []).map((id) => publicUser(db.users.find((user) => user.id === id))).filter(Boolean),
        adminIds: group.adminIds || [],
        ownerId: group.ownerId || null,
        conversationId: conversation?.id || null,
        memberCount: (group.memberIds || []).length
      };
    }),
    statuses: db.statuses
      .map((status) => ({
        ...status,
        media: status.media?.kind === "video" ? { ...status.media, clipTo: STATUS_VIDEO_MAX_SECONDS } : status.media,
        user: publicUser(db.users.find((user) => user.id === status.userId)),
        viewerCount: statusViewers(status).length,
        viewers: statusViewers(status)
      }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    groups: db.groups
  });
});

app.post("/api/admin/cleanup", authAdmin, (req, res) => {
  const cluster = String(req.query.cluster || req.body.cluster || "app").toLowerCase();
  if (!["app", "admin", "both"].includes(cluster)) {
    return res.status(400).json({ error: "Invalid cluster. Choose app, admin, or both." });
  }

  const preserveUsers = (db.users || []).map((user) => (
    user.id === db.admin.chatUserId
      ? { ...user }
      : {
        id: user.id,
        userId: user.userId,
        mobile: user.mobile,
        displayName: user.displayName,
        passwordHash: user.passwordHash,
        deleted: Boolean(user.deleted),
        blocked: Boolean(user.blocked),
        suspended: Boolean(user.suspended),
        hiddenChatUsers: user.hiddenChatUsers || [],
        privacyMode: user.privacyMode || null,
        hasPrivacyUnlockCode: Boolean(user.hasPrivacyUnlockCode),
        hiddenChatSecret: user.hiddenChatSecret || null,
        privacyUnlockCode: null,
        avatarUrl: null,
        createdAt: user.createdAt || new Date().toISOString()
      }
  ));

  const preservedAdmin = {
    loginId: db.admin.loginId,
    email: db.admin.email,
    chatUserId: db.admin.chatUserId || null,
    passwordHash: db.admin.passwordHash,
    updatedAt: new Date().toISOString()
  };

  if (cluster === "app" || cluster === "both") {
    removeMessageMediaFiles(db.messages || []);
    removeMessageMediaFiles(db.statuses || []);
    if (Array.isArray(db.sharedItems)) {
      for (const item of db.sharedItems) removeUploadedMediaFile(item.media);
    }
    clearUploadDirectory();
    db.conversations = [];
    db.messages = [];
    db.statuses = [];
    db.groups = [];
    db.sharedItems = [];
    db.users = preserveUsers;
  }

  if (cluster === "admin" || cluster === "both") {
    db.admin = {
      ...preservedAdmin,
      loginId: preservedAdmin.loginId,
      email: preservedAdmin.email,
      passwordHash: preservedAdmin.passwordHash,
      secretCodeLoginEnabled: false,
      emailOtpEnabled: defaultDb.admin.emailOtpEnabled,
      signupMode: defaultDb.admin.signupMode,
      updateNotify: defaultDb.admin.updateNotify,
      hiddenAdminConversationIds: [] ,
      updatedAt: preservedAdmin.updatedAt
    };
  }

  saveDb();
  io.to("admins").emit("admin:cleanup", { ok: true, cluster });
  res.json({ ok: true, cluster, preservedUserCount: db.users.length });
});

app.get("/api/admin/conversations/:id/messages", authAdmin, async (req, res) => {
  const messages = db.messages
    .filter((message) => message.conversationId === req.params.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  let mediaMigrated = false;
  for (const message of messages) {
    if (message.media && await migrateStoredMediaForPlayback(message.media)) mediaMigrated = true;
  }
  if (mediaMigrated) saveDb();
  res.json({ messages });
});

app.delete("/api/admin/conversations/:id/messages", authAdmin, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const removedMessages = db.messages.filter((message) => message.conversationId === conversation.id);
  if (!removedMessages.length) return res.json({ ok: true, removedCount: 0 });
  db.messages = db.messages.filter((message) => message.conversationId !== conversation.id);
  removeMessageMediaFiles(removedMessages);
  saveDb();
  io.to([conversation.id, ...conversation.participants]).emit("conversation:cleared", { conversationId: conversation.id });
  io.to("admins").emit("admin:conversation-cleared", { conversationId: conversation.id, removedCount: removedMessages.length });
  res.json({ ok: true, removedCount: removedMessages.length });
});

app.delete("/api/admin/conversations/:id", authAdmin, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  db.admin.hiddenAdminConversationIds = [...new Set([...(db.admin.hiddenAdminConversationIds || []), conversation.id])];
  db.admin.updatedAt = new Date().toISOString();
  saveDb();
  io.to("admins").emit("admin:conversation-hidden", { conversationId: conversation.id });
  res.json({ ok: true });
});

app.patch("/api/admin/conversations/:id/hidden", authAdmin, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const hidden = Boolean(req.body.hidden);
  const hiddenIds = new Set(db.admin.hiddenAdminConversationIds || []);
  if (hidden) hiddenIds.add(conversation.id);
  else hiddenIds.delete(conversation.id);
  db.admin.hiddenAdminConversationIds = [...hiddenIds];
  db.admin.updatedAt = new Date().toISOString();
  saveDb();
  io.to("admins").emit("admin:conversation-hidden", { conversationId: conversation.id, hidden });
  res.json({ ok: true, hidden });
});

app.post("/api/admin/credentials/email-otp", authAdmin, async (req, res) => {
  if (db.admin.emailOtpEnabled === false) {
    return res.status(403).json({ error: "Admin email-code verification is disabled by the administrator." });
  }
  const currentEmail = String(db.admin.email || "").trim().toLowerCase();
  const requestedEmail = String(req.body.email || currentEmail).trim().toLowerCase();
  if (!isValidEmail(currentEmail)) {
    return res.status(400).json({ error: "Set a valid current admin email before requesting a verification code." });
  }
  if (!isValidEmail(requestedEmail)) return res.status(400).json({ error: "Enter a valid new admin email address." });

  const requestKey = currentEmail;
  const lastRequestedAt = adminCredentialOtpRequests.get(requestKey) || 0;
  const waitMs = EMAIL_AUTH_OTP_REQUEST_INTERVAL_MS - (Date.now() - lastRequestedAt);
  if (waitMs > 0) {
    return res.status(429).json({ error: `Wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.` });
  }

  adminCredentialOtpRequests.set(requestKey, Date.now());
  const currentCode = String(crypto.randomInt(100000, 1000000));
  const newEmailCode = requestedEmail !== currentEmail
    ? String(crypto.randomInt(100000, 1000000))
    : null;
  try {
    await sendEmailOtp(currentEmail, currentCode, "admin credential change");
    if (newEmailCode) await sendEmailOtp(requestedEmail, newEmailCode, "new admin email verification");
  } catch (error) {
    adminCredentialOtpRequests.delete(requestKey);
    if (error.code !== "SMTP_NOT_CONFIGURED") {
      console.error("Admin credential code delivery failed:", emailDeliveryDiagnostics(error));
    }
    return res.status(error.code === "SMTP_NOT_CONFIGURED" ? 503 : 502).json({
      error: emailDeliveryError(error)
    });
  }

  adminCredentialOtps.set("admin", {
    currentEmail,
    requestedEmail,
    currentCodeHash: crypto.createHash("sha256").update(currentCode).digest("hex"),
    newEmailCodeHash: newEmailCode
      ? crypto.createHash("sha256").update(newEmailCode).digest("hex")
      : null,
    expiresAt: Date.now() + EMAIL_AUTH_OTP_TTL_MS,
    attempts: 0
  });
  res.json({
    ok: true,
    currentEmail,
    requestedEmail,
    newEmailVerificationRequired: Boolean(newEmailCode),
    expiresInSeconds: EMAIL_AUTH_OTP_TTL_MS / 1000
  });
});

app.post("/api/admin/email/test", authAdmin, async (_req, res) => {
  const recipient = String(db.admin.email || "").trim().toLowerCase();
  if (!isValidEmail(recipient)) {
    return res.status(400).json({ error: "Set a valid admin email before testing email delivery." });
  }
  if (!SMTP_URL && !SMTP_HOST) {
    return res.status(503).json({ error: "SMTP is not configured. Set SMTP_HOST or SMTP_URL in Render Environment to test personal-email SMTP." });
  }
  const lastSentAt = adminEmailTestRequests.get(recipient) || 0;
  const waitMs = EMAIL_AUTH_OTP_REQUEST_INTERVAL_MS - (Date.now() - lastSentAt);
  if (waitMs > 0) {
    return res.status(429).json({ error: `Wait ${Math.ceil(waitMs / 1000)} seconds before testing again.` });
  }
  adminEmailTestRequests.set(recipient, Date.now());
  const sentAt = new Date().toISOString();
  try {
    await sendEmailMessage(recipient, {
      subject: "Metagram SMTP delivery test",
      text: `Metagram successfully sent this test email using the configured mail transport at ${sentAt}.`,
      html: `<p>Metagram successfully sent this test email using the configured mail transport.</p><p>Sent at ${escapeHtml(sentAt)}.</p>`
    });
    return res.json({ ok: true, email: recipient, sentAt });
  } catch (error) {
    adminEmailTestRequests.delete(recipient);
    if (error.code !== "SMTP_NOT_CONFIGURED") {
      console.error("Admin email delivery test failed:", emailDeliveryDiagnostics(error));
    }
    return res.status(error.code === "SMTP_NOT_CONFIGURED" ? 503 : 502).json({
      error: emailDeliveryError(error),
      diagnostic: emailDeliveryDiagnostics(error)
    });
  }
});

app.post("/api/admin/credentials", authAdmin, async (req, res) => {
  try {
    await refreshPersistedAdminState();
  } catch (error) {
    console.error("Could not refresh persisted admin credentials:", error.message || error);
    return res.status(503).json({ error: "Could not verify the current admin credentials. Please try again." });
  }
  const currentLoginId = String(db.admin.loginId || "");
  const currentEmail = String(db.admin.email || "").trim().toLowerCase();
  const loginIdInput = String(req.body.loginId || "").trim();
  const emailInput = String(req.body.email || "").trim().toLowerCase();
  const newPassword = String(req.body.password || "");
  const loginId = loginIdInput || currentLoginId;
  const email = emailInput || currentEmail;
  const loginIdChanged = loginId !== currentLoginId;
  const emailChanged = email !== currentEmail;
  const passwordChanged = Boolean(newPassword);

  if (!loginIdChanged && !emailChanged && !passwordChanged) {
    return res.status(400).json({ error: "Enter a new admin email, login ID, or password to update." });
  }
  if (loginId.length < 3 || loginId.length > 80) {
    return res.status(400).json({ error: "Admin login ID must be between 3 and 80 characters." });
  }
  if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid admin email address." });
  if (passwordChanged && (newPassword.length < 8 || newPassword.length > 128)) {
    return res.status(400).json({ error: "New admin password must be between 8 and 128 characters." });
  }

  const verificationMethod = String(req.body.verificationMethod || "");
  if (verificationMethod === "current_password") {
    if (emailChanged) {
      return res.status(400).json({ error: "Verify the current and new email addresses with Email OTP, or use the matching Google account, to change the admin email." });
    }
    if (!db.admin.passwordHash || !req.body.currentPassword
      || !(await bcrypt.compare(String(req.body.currentPassword), db.admin.passwordHash))) {
      return res.status(401).json({ error: "Current admin password is incorrect." });
    }
  } else if (verificationMethod === "email_otp") {
    if (db.admin.emailOtpEnabled === false) {
      return res.status(403).json({ error: "Admin email-code verification is disabled by the administrator." });
    }
    const challenge = adminCredentialOtps.get("admin");
    const submittedEmail = String(req.body.email || currentEmail).trim().toLowerCase();
    const validChallenge = Boolean(
      challenge
      && Date.now() < challenge.expiresAt
      && challenge.currentEmail === currentEmail
      && challenge.requestedEmail === submittedEmail
      && submittedEmail === email
    );
    if (!validChallenge) {
      adminCredentialOtps.delete("admin");
      return res.status(401).json({ error: "Admin email verification expired or does not match these changes. Request new codes." });
    }
    const currentCodeMatches = emailOtpMatches(req.body.currentEmailCode, challenge.currentCodeHash);
    const newEmailCodeMatches = !challenge.newEmailCodeHash
      || emailOtpMatches(req.body.newEmailCode, challenge.newEmailCodeHash);
    if (!currentCodeMatches || !newEmailCodeMatches) {
      challenge.attempts += 1;
      if (challenge.attempts >= 5) adminCredentialOtps.delete("admin");
      return res.status(401).json({
        error: challenge.attempts >= 5
          ? "Too many incorrect codes. Request new verification codes."
          : "The current or new email verification code is incorrect."
      });
    }
    adminCredentialOtps.delete("admin");
  } else if (verificationMethod === "google") {
    let identity;
    try {
      identity = await verifyGoogleIdToken(req.body.googleCredential, { maxAgeSeconds: 5 * 60 });
    } catch (error) {
      console.error("Admin Google credential verification failed:", error.message || error);
      return res.status(401).json({ error: "Could not verify the Google account. Sign in with Google again and retry." });
    }
    if (identity.email !== email) {
      return res.status(403).json({ error: "Verify the Google account matching the admin email you want to use." });
    }
  } else {
    return res.status(400).json({ error: "Choose current password, email OTP, or Google account verification." });
  }

  const previousAdmin = { ...db.admin };
  db.admin.loginId = loginId;
  db.admin.email = email;
  if (passwordChanged) db.admin.passwordHash = await bcrypt.hash(newPassword, 10);
  db.admin.updatedAt = new Date().toISOString();
  try {
    await saveDbAndWait();
    await refreshPersistedAdminState();
    if (passwordChanged && !(await bcrypt.compare(newPassword, db.admin.passwordHash || ""))) {
      throw new Error("Saved admin password did not match the requested password.");
    }
  } catch (error) {
    db.admin = previousAdmin;
    try {
      await saveDbAndWait();
    } catch (rollbackError) {
      console.error("Admin credential persistence rollback failed:", rollbackError.message || rollbackError);
    }
    console.error("Admin credential persistence failed:", error.message || error);
    return res.status(503).json({ error: "Admin credentials could not be saved. No credential changes were applied." });
  }
  res.json({
    ok: true,
    passwordUpdated: passwordChanged,
    credentials: {
      loginId: db.admin.loginId,
      email: db.admin.email
    }
  });
});

app.patch("/api/admin/settings", authAdmin, (req, res) => {
  if (req.body.animations !== undefined && (!req.body.animations || typeof req.body.animations !== "object" || Array.isArray(req.body.animations))) {
    return res.status(400).json({ error: "Animation settings must be an object of boolean options." });
  }
  if (req.body.animations !== undefined) {
    const invalidAnimationSetting = Object.keys(req.body.animations)
      .find((key) => !Object.hasOwn(DEFAULT_ANIMATIONS, key) || typeof req.body.animations[key] !== "boolean");
    if (invalidAnimationSetting) {
      return res.status(400).json({ error: "Animation settings must contain only supported boolean options." });
    }
  }
  if (req.body.signupMode !== undefined) {
    if (![SIGNUP_MODE_GOOGLE_ONLY, SIGNUP_MODE_GOOGLE_AND_OTP].includes(req.body.signupMode)) {
      return res.status(400).json({ error: "Choose a valid account sign-up option." });
    }
    db.admin.signupMode = req.body.signupMode;
  }
  if (typeof req.body.secretCodeLoginEnabled === "boolean") {
    db.admin.secretCodeLoginEnabled = req.body.secretCodeLoginEnabled;
  }
  if (typeof req.body.emailOtpEnabled === "boolean") {
    db.admin.emailOtpEnabled = req.body.emailOtpEnabled;
  }
  if (typeof req.body.browserPlusEnabled === "boolean") {
    db.admin.browserPlusEnabled = req.body.browserPlusEnabled;
  }
  if (req.body.theme !== undefined && typeof req.body.theme === "object") {
    db.admin.theme = normalizeThemeTokens({
      ...db.admin.theme,
      ...req.body.theme
    });
  }
  const velonaAiChanged = typeof req.body.velonaAiEnabled === "boolean";
  if (req.body.velonaAiEnabled !== undefined && typeof req.body.velonaAiEnabled !== "boolean") {
    return res.status(400).json({ error: "Velona AI setting must be true or false." });
  }
  if (velonaAiChanged) {
    db.admin.velonaAiEnabled = req.body.velonaAiEnabled;
    db.admin.velonaAiUpdatedAt = new Date().toISOString();
  }
  if (req.body.animations !== undefined) {
    db.admin.animations = {
      ...normalizeAnimationSettings(db.admin.animations),
      ...req.body.animations
    };
  }
  if (req.body.callRingTimeoutSeconds !== undefined) {
    const timeout = Number(req.body.callRingTimeoutSeconds);
    if (!Number.isInteger(timeout) || timeout < 10 || timeout > 120) {
      return res.status(400).json({ error: "Call ring timeout must be between 10 and 120 seconds." });
    }
    db.admin.callRingTimeoutSeconds = timeout;
  }
  if (req.body.updateNotify && typeof req.body.updateNotify === "object") {
    const currentUpdate = db.admin.updateNotify || defaultDb.admin.updateNotify;
    const enabled = typeof req.body.updateNotify.enabled === "boolean"
      ? req.body.updateNotify.enabled
      : Boolean(currentUpdate.enabled);
    const message = String(req.body.updateNotify.message || currentUpdate.message || defaultDb.admin.updateNotify.message).trim().slice(0, 180);
    const shouldBumpVersion = enabled && (!currentUpdate.enabled || req.body.updateNotify.bumpVersion === true);
    db.admin.updateNotify = {
      enabled,
      version: shouldBumpVersion ? Number(currentUpdate.version || 1) + 1 : Number(currentUpdate.version || 1),
      message: message || defaultDb.admin.updateNotify.message,
      updatedAt: enabled ? new Date().toISOString() : currentUpdate.updatedAt || null
    };
  }
  db.admin.updatedAt = new Date().toISOString();
  saveDb();
  const updateNotify = db.admin.updateNotify || defaultDb.admin.updateNotify;
  const animations = normalizeAnimationSettings(db.admin.animations);
  const theme = normalizeThemeTokens(db.admin.theme);
  if (req.body.theme !== undefined) {
    io.emit("app:theme", { theme });
  }
  if (req.body.callRingTimeoutSeconds !== undefined) {
    const timeout = Number(req.body.callRingTimeoutSeconds);
    if (!Number.isInteger(timeout) || timeout < 10 || timeout > 120) {
      return res.status(400).json({ error: "Call ring timeout must be between 10 and 120 seconds." });
    }
    db.admin.callRingTimeoutSeconds = timeout;
  }
  if (req.body.updateNotify && typeof req.body.updateNotify === "object") {
    io.emit("app:update", {
      updateNotify: {
        enabled: Boolean(updateNotify.enabled),
        version: Number(updateNotify.version || 1),
        message: updateNotify.message || defaultDb.admin.updateNotify.message,
        updatedAt: updateNotify.updatedAt || null
      }
    });
  }
  if (req.body.animations !== undefined) {
    io.emit("app:animations", { animations });
  }
  if (typeof req.body.browserPlusEnabled === "boolean" || typeof req.body.emailOtpEnabled === "boolean" || req.body.signupMode !== undefined || typeof req.body.secretCodeLoginEnabled === "boolean") {
    io.emit("app:auth-settings", {
      secretCodeLoginEnabled: Boolean(db.admin.secretCodeLoginEnabled),
      emailOtpEnabled: db.admin.emailOtpEnabled !== false,
      browserPlusEnabled: db.admin.browserPlusEnabled !== false,
      signupMode: db.admin.signupMode || defaultDb.admin.signupMode
    });
  }
  if (velonaAiChanged) {
    io.emit("app:ai-settings", {
      enabled: isVelonaAiGloballyEnabled(),
      updatedAt: db.admin.velonaAiUpdatedAt || null
    });
  }
  res.json({
    ok: true,
    settings: {
      secretCodeLoginEnabled: Boolean(db.admin.secretCodeLoginEnabled),
      emailOtpEnabled: db.admin.emailOtpEnabled !== false,
      browserPlusEnabled: db.admin.browserPlusEnabled !== false,
      theme,
      signupMode: db.admin.signupMode || defaultDb.admin.signupMode,
      velonaAiEnabled: isVelonaAiGloballyEnabled(),
      velonaAiUpdatedAt: db.admin.velonaAiUpdatedAt || null,
      velonaAiConfigured: velonaAiService.getPublicStatus().configured,
      animations,
      updateNotify: {
        enabled: Boolean(updateNotify.enabled),
        version: Number(updateNotify.version || 1),
        message: updateNotify.message || defaultDb.admin.updateNotify.message,
        updatedAt: updateNotify.updatedAt || null
      }
    }
  });
});

app.post("/api/admin/theme/reset", authAdmin, (_req, res) => {
  db.admin.theme = { ...DEFAULT_THEME_TOKENS };
  db.admin.updatedAt = new Date().toISOString();
  saveDb();
  const theme = normalizeThemeTokens(db.admin.theme);
  io.emit("app:theme", { theme });
  res.json({ ok: true, theme });
});

function buildAdminAppUpdatesResponse() {
  const manager = normalizeAppUpdateManager(db.admin.appUpdateManager);
  db.admin.appUpdateManager = manager;
  return {
    settings: {
      autoRelease: manager.autoRelease,
      defaultMode: manager.defaultMode,
      googlePlayPublishingEnabled: false,
      ciWebhookConfigured: Boolean(CI_BUILD_WEBHOOK_SECRET)
    },
    activeRelease: manager.activeRelease,
    builds: manager.builds
  };
}

app.post("/api/ci/app-builds", async (req, res) => {
  const auth = verifyCiBuildWebhookAuth(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const normalizedBuild = normalizeAppBuildRecord(req.body);
  if (!normalizedBuild) {
    return res.status(400).json({
      error: "Invalid signed Android build metadata. Expected com.calculator.app, positive versionCode, valid SHA-256 checksums, allowed GitHub Release URL, and verified production signing certificate."
    });
  }

  const manager = normalizeAppUpdateManager(db.admin.appUpdateManager);
  const nextBuilds = [
    normalizedBuild,
    ...manager.builds.filter((item) => item.buildId !== normalizedBuild.buildId)
  ]
    .sort((a, b) => (b.versionCode - a.versionCode) || (new Date(b.builtAt) - new Date(a.builtAt)))
    .slice(0, MAX_REGISTERED_APP_BUILDS);
  manager.builds = nextBuilds;

  let autoReleased = false;
  if (manager.autoRelease) {
    const currentVersion = manager.activeRelease?.enabled ? Number(manager.activeRelease.versionCode || 0) : 0;
    if (normalizedBuild.versionCode > currentVersion) {
      manager.activeRelease = normalizeActiveAppRelease({
        enabled: true,
        buildId: normalizedBuild.buildId,
        versionCode: normalizedBuild.versionCode,
        versionName: normalizedBuild.versionName,
        mode: manager.defaultMode,
        notes: normalizedBuild.releaseNotes || "",
        apkFileName: normalizedBuild.apkFileName,
        apkUrl: normalizedBuild.apkUrl,
        apkSha256: normalizedBuild.apkSha256,
        apkSizeBytes: normalizedBuild.apkSizeBytes,
        signingCertSha256: normalizedBuild.signingCertSha256,
        tagName: normalizedBuild.tagName,
        releasedAt: new Date().toISOString(),
        releasedBy: "auto-release"
      });
      autoReleased = Boolean(manager.activeRelease);
    }
  }

  db.admin.appUpdateManager = manager;
  db.admin.updatedAt = new Date().toISOString();
  await saveDbAndWait();

  const payload = buildAdminAppUpdatesResponse();
  io.to("admins").emit("admin:app-builds-updated", payload);
  if (autoReleased) {
    io.emit("app:native-update", buildPublicAppUpdateManifest(manager));
  }

  res.status(201).json({
    ok: true,
    build: normalizedBuild,
    autoReleased,
    ...payload
  });
});

app.get("/api/admin/app-updates", authAdmin, (_req, res) => {
  res.json(buildAdminAppUpdatesResponse());
});

app.patch("/api/admin/app-updates/settings", authAdmin, async (req, res) => {
  const manager = normalizeAppUpdateManager(db.admin.appUpdateManager);
  if (req.body.autoRelease !== undefined) {
    if (typeof req.body.autoRelease !== "boolean") {
      return res.status(400).json({ error: "autoRelease must be a boolean." });
    }
    manager.autoRelease = req.body.autoRelease;
  }
  if (req.body.defaultMode !== undefined) {
    if (!["optional", "mandatory"].includes(req.body.defaultMode)) {
      return res.status(400).json({ error: "defaultMode must be 'optional' or 'mandatory'." });
    }
    manager.defaultMode = req.body.defaultMode;
  }
  db.admin.appUpdateManager = manager;
  db.admin.updatedAt = new Date().toISOString();
  await saveDbAndWait();
  const payload = buildAdminAppUpdatesResponse();
  io.to("admins").emit("admin:app-builds-updated", payload);
  res.json({ ok: true, ...payload });
});

app.post("/api/admin/app-updates/release", authAdmin, async (req, res) => {
  const buildId = String(req.body.buildId || "").trim();
  const mode = req.body.mode === "mandatory" ? "mandatory" : (req.body.mode === "optional" ? "optional" : "");
  if (!buildId) {
    return res.status(400).json({ error: "buildId is required." });
  }
  if (!mode) {
    return res.status(400).json({ error: "mode must be 'optional' or 'mandatory'." });
  }
  const manager = normalizeAppUpdateManager(db.admin.appUpdateManager);
  const build = manager.builds.find((item) => item.buildId === buildId);
  if (!build) {
    return res.status(404).json({ error: "Build not found in registered CI builds." });
  }
  const rawNotes = req.body.notes !== undefined ? String(req.body.notes || "").trim().slice(0, 400) : "";
  const notes = rawNotes || (build.releaseNotes || "");
  const activeRelease = normalizeActiveAppRelease({
    enabled: true,
    buildId: build.buildId,
    versionCode: build.versionCode,
    versionName: build.versionName,
    mode,
    notes,
    apkFileName: build.apkFileName,
    apkUrl: build.apkUrl,
    apkSha256: build.apkSha256,
    apkSizeBytes: build.apkSizeBytes,
    signingCertSha256: build.signingCertSha256,
    tagName: build.tagName,
    releasedAt: new Date().toISOString(),
    releasedBy: "admin"
  });
  if (!activeRelease) {
    return res.status(400).json({ error: "Selected build failed release integrity checks." });
  }
  manager.activeRelease = activeRelease;
  db.admin.appUpdateManager = manager;
  db.admin.updatedAt = new Date().toISOString();
  await saveDbAndWait();
  const payload = buildAdminAppUpdatesResponse();
  io.to("admins").emit("admin:app-builds-updated", payload);
  io.emit("app:native-update", buildPublicAppUpdateManifest(manager));
  res.json({ ok: true, ...payload });
});

app.post("/api/admin/app-updates/disable", authAdmin, async (_req, res) => {
  const manager = normalizeAppUpdateManager(db.admin.appUpdateManager);
  if (manager.activeRelease) {
    manager.activeRelease = {
      ...manager.activeRelease,
      enabled: false
    };
  }
  db.admin.appUpdateManager = manager;
  db.admin.updatedAt = new Date().toISOString();
  await saveDbAndWait();
  const payload = buildAdminAppUpdatesResponse();
  io.to("admins").emit("admin:app-builds-updated", payload);
  io.emit("app:native-update", buildPublicAppUpdateManifest(manager));
  res.json({ ok: true, ...payload });
});

app.patch("/api/admin/users/:id", authAdmin, async (req, res) => {
  const user = db.users.find((item) => item.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });
  if (["userId", "email", "mobile", "password"].some((field) => req.body[field] !== undefined)) {
    return res.status(400).json({ error: "Use the account details endpoint and confirm the current admin password to change user sign-in details." });
  }
  const {
    userId,
    password,
    blocked,
    suspended,
    deleted,
    displayName,
    mobile,
    privacyCode,
    hiddenChatSecret,
    deleteHiddenChatsOnSecretReset
  } = req.body;
  const wasActive = !user.deleted && !user.blocked && !user.suspended;
  let nextUserId = null;
  if (userId) {
    const userIdResult = validateUserId(userId);
    if (userIdResult.error) return res.status(400).json({ error: userIdResult.error });
    nextUserId = userIdResult.userId;
    if (!isAvailableUserId(nextUserId, user.id)) {
      return res.status(409).json({ error: "User ID already exists." });
    }
  }
  if (mobile && (normalizeMobile(mobile).length < 7 || normalizeMobile(mobile).length > 15)) {
    return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
  }
  if (mobile && !isAvailableMobile(mobile, user.id)) {
    return res.status(409).json({ error: "Mobile number already exists." });
  }
  let nextHiddenChatSecret;
  if (hiddenChatSecret !== undefined) {
    nextHiddenChatSecret = String(hiddenChatSecret || "").trim();
    if (!user.hiddenChatSecretResetRequestedAt) {
      return res.status(409).json({ error: "The user must request hidden chat secret recovery before an admin can change it." });
    }
    if (nextHiddenChatSecret.length < 4 || nextHiddenChatSecret.length > 128) {
      return res.status(400).json({ error: "Hidden chat secret must be between 4 and 128 characters." });
    }
  }
  if (nextUserId) user.userId = nextUserId;
  if (displayName) user.displayName = displayName;
  if (mobile) user.mobile = mobile;
  if (typeof blocked === "boolean") user.blocked = blocked;
  if (typeof suspended === "boolean") user.suspended = suspended;
  if (typeof deleted === "boolean") user.deleted = deleted;
  if (password) user.passwordHash = await bcrypt.hash(password, 10);
  if (privacyCode !== undefined) {
    const code = String(privacyCode || "").trim();
    if (!validPrivacyCode(code)) return res.status(400).json({ error: "Calculator lock code must be exactly 6 digits." });
    user.privacyCodeHash = await bcrypt.hash(code, 10);
    user.privacyCodeAdminValue = code;
    user.privacyMode = {
      enabled: true,
      autoLockMinutes: Number(user.privacyMode?.autoLockMinutes || 0),
      panicShortcut: user.privacyMode?.panicShortcut || "button"
    };
  }
  if (typeof deleteHiddenChatsOnSecretReset === "boolean") {
    user.deleteHiddenChatsOnSecretReset = deleteHiddenChatsOnSecretReset;
  }
  if (nextHiddenChatSecret !== undefined) {
    if (user.deleteHiddenChatsOnSecretReset) deleteHiddenChatsForUser(user);
    user.hiddenChatSecret = nextHiddenChatSecret;
    user.hiddenChatSecretResetRequestedAt = null;
    hiddenSecretRecoveryCodes.delete(user.id);
  }
  saveDb();
  if (wasActive && (user.deleted || user.blocked || user.suspended)) {
    await closeUserSessions(user, "Your account has been closed by admin.");
  }
  io.emit("presence", presencePayload());
  res.json({ user: adminUser(user) });
});

app.post("/api/admin/users/:id/user-id/check-availability", authAdmin, (req, res) => {
  const user = db.users.find((item) => item.id === req.params.id);
  if (!user || user.deleted) return res.status(404).json({ error: "Active user not found." });

  const result = validateUserId(req.body.userId);
  if (result.error) return res.status(400).json({ error: result.error });
  if (isAvailableUserId(result.userId, user.id)) {
    return res.json({ available: true, userId: result.userId, suggestions: [] });
  }
  return res.json({
    available: false,
    userId: result.userId,
    suggestions: suggestAvailableUserIds(result.userId, user.id)
  });
});

app.patch("/api/admin/users/:id/account-details", authAdmin, async (req, res) => {
  const user = db.users.find((item) => item.id === req.params.id);
  if (!user || user.deleted) return res.status(404).json({ error: "Active user not found." });

  const { field, value: submittedValue, adminPassword } = req.body;
  if (!["userId", "email", "mobile", "password"].includes(field)) {
    return res.status(400).json({ error: "Choose a user ID, email, mobile number, or password to change." });
  }
  let adminPasswordResult;
  try {
    adminPasswordResult = await verifyCurrentAdminPassword(adminPassword);
  } catch (error) {
    console.error("Could not verify admin password for user account edit:", error.message || error);
    return res.status(503).json({ error: "Admin password could not be checked. Please try again." });
  }
  if (!adminPasswordResult.ok) {
    return res.status(403).json({ error: "Admin password is incorrect." });
  }

  const rawValue = String(submittedValue || "");
  const value = field === "password" ? rawValue : rawValue.trim();
  const previousValues = {
    userId: user.userId,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    emailVerificationRequired: user.emailVerificationRequired,
    googleSubject: user.googleSubject,
    mobile: user.mobile,
    passwordHash: user.passwordHash
  };
  if (field === "userId") {
    const result = validateUserId(value);
    if (result.error) return res.status(400).json({ error: result.error });
    if (!isAvailableUserId(result.userId, user.id)) {
      return res.status(409).json({ error: "User ID already exists." });
    }
    user.userId = result.userId;
  } else if (field === "email") {
    const email = value.toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
    if (email === String(db.admin.email || "").trim().toLowerCase()) {
      return res.status(409).json({ error: "This email is reserved for the admin login. Choose another email." });
    }
    if (!isAvailableEmail(email, user.id)) {
      return res.status(409).json({ error: "Email address is already linked to another user." });
    }
    user.email = email;
    user.emailVerifiedAt = new Date().toISOString();
    user.emailVerificationRequired = false;
    user.googleSubject = null;
  } else if (field === "mobile") {
    const digits = normalizeMobile(value);
    if (digits.length < 7 || digits.length > 15) {
      return res.status(400).json({ error: "Enter a valid phone number with 7 to 15 digits." });
    }
    if (!isAvailableMobile(value, user.id)) {
      return res.status(409).json({ error: "Mobile number is already linked to another user." });
    }
    user.mobile = value;
  } else {
    if (value.length < 8 || value.length > 128) {
      return res.status(400).json({ error: "User password must be between 8 and 128 characters." });
    }
    user.passwordHash = await bcrypt.hash(value, 10);
  }

  try {
    await saveAppDbAndWait();
  } catch (error) {
    Object.assign(user, previousValues);
    try {
      await saveAppDbAndWait();
    } catch (rollbackError) {
      console.error("Admin user account edit rollback failed:", rollbackError.message || rollbackError);
    }
    console.error("Admin user account edit persistence failed:", error.message || error);
    return res.status(503).json({ error: "The user change could not be saved. No change was applied." });
  }
  io.emit("presence", presencePayload());
  res.json({ user: adminUser(user) });
});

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

function getLocationStatusLabel(updatedAt, isOnline, permissionStatus) {
  if (permissionStatus === "denied") return "Location permission not granted";
  if (!updatedAt) return "No location recorded yet (waiting for first GPS fix)";
  const ageMs = Date.now() - new Date(updatedAt).getTime();
  if (isOnline && ageMs <= 5 * 60 * 1000) return "Live Location";
  if (isOnline && ageMs <= 24 * 60 * 60 * 1000) return "User online — showing last known location";
  if (!isOnline && ageMs <= 24 * 60 * 60 * 1000) return "User offline — showing last known location";
  return "Last location expired";
}

app.post("/api/location/update", authUser, (req, res) => {
  const { latitude, longitude, accuracy, permissionStatus, deviceId } = req.body;
  if (permissionStatus === "denied") {
    req.user.locationPermissionStatus = "denied";
    saveDb();
    return res.json({ ok: true, status: "denied" });
  }

  if (!isValidCoordinates(latitude, longitude)) {
    return res.status(400).json({ error: "Invalid latitude or longitude coordinates." });
  }

  const nLat = Number(latitude);
  const nLng = Number(longitude);
  const nAcc = Number.isFinite(Number(accuracy)) ? Number(accuracy) : null;
  const now = new Date().toISOString();

  if (!Array.isArray(req.user.locationRecords)) {
    req.user.locationRecords = [];
  }

  let session = (req.user.loginSessions || []).find((s) => s.id === deviceId || s.status === "active") || req.user.loginSessions?.[0];
  if (!session) {
    session = recordUserLoginSession(req.user, req, "Active Session");
  }

  const deviceName = session ? session.deviceName : "Active Device";
  const deviceType = session ? session.deviceType : "Mobile/Desktop";
  const osName = session ? session.osName : "OS";
  const browserName = session ? session.browserName : "Browser";
  const recordId = session ? session.id : (deviceId || "default-device");

  const existingIdx = req.user.locationRecords.findIndex((r) => r.deviceId === recordId);
  const record = {
    deviceId: recordId,
    deviceName,
    deviceType,
    osName,
    browserName,
    latitude: nLat,
    longitude: nLng,
    accuracy: nAcc,
    permissionStatus: "granted",
    updatedAt: now,
    lastLoginAt: session ? session.loginAt : now
  };

  if (existingIdx >= 0) {
    req.user.locationRecords[existingIdx] = record;
  } else {
    req.user.locationRecords = [record, ...req.user.locationRecords].slice(0, 10);
  }

  req.user.locationPermissionStatus = "granted";
  req.user.lastLocation = { latitude: nLat, longitude: nLng, accuracy: nAcc, updatedAt: now };
  saveDb();

  const statusLabel = getLocationStatusLabel(now, true, "granted");

  // Socket.IO Broadcast to Admin if enabled
  if (db.admin.adminLocationMonitoringEnabled !== false) {
    io.to("admins").emit("admin:location-updated", {
      userId: req.user.id,
      handle: req.user.userId,
      displayName: req.user.displayName,
      statusLabel,
      record
    });
  }

  // Socket.IO Broadcast to conversation partners' rooms so active chat peers can update See Location button
  if (db.admin.chatLiveLocationEnabled !== false) {
    const userConversations = db.conversations.filter((c) => !c.groupId && c.participants.includes(req.user.id));
    const recipientUserIds = new Set();
    userConversations.forEach((c) => {
      c.participants.forEach((pid) => {
        if (pid !== req.user.id) recipientUserIds.add(pid);
      });
    });

    for (const recipientId of recipientUserIds) {
      io.to(recipientId).emit("user:location-updated", {
        userId: req.user.id,
        statusLabel: getLocationStatusLabel(now, onlineUsers.has(req.user.id)),
        googleMapsUrl: `https://www.google.com/maps?q=${nLat},${nLng}`
      });
    }
  }

  res.json({ ok: true, record });
});

app.get("/api/users/:id/location", authUser, (req, res) => {
  if (db.admin.chatLiveLocationEnabled === false) {
    return res.status(403).json({ error: "Live Location sharing for Chat Users is currently disabled by Administrator." });
  }

  const targetUser = db.users.find((u) => u.id === req.params.id);
  if (!targetUser || targetUser.deleted || targetUser.blocked || targetUser.suspended || targetUser.accountStatus === "deactivated") {
    return res.status(404).json({ error: "Location unavailable for this account." });
  }

  // Authorization check: Must be in an active 1-on-1 conversation with target user
  const isParticipant = db.conversations.some((c) => {
    if (c.groupId) return false;
    const pIds = (c.participants || []).map((p) => typeof p === "object" ? p.id : p);
    return pIds.includes(req.user.id) && pIds.includes(targetUser.id);
  });
  if (!isParticipant) {
    return res.status(403).json({ error: "You are not authorized to view this user's location." });
  }

  const latestRecord = (targetUser.locationRecords || [])[0] || (targetUser.lastLocation ? {
    latitude: targetUser.lastLocation.latitude,
    longitude: targetUser.lastLocation.longitude,
    accuracy: targetUser.lastLocation.accuracy,
    updatedAt: targetUser.lastLocation.updatedAt
  } : null);

  if (!latestRecord || !isValidCoordinates(latestRecord.latitude, latestRecord.longitude)) {
    return res.status(404).json({ error: "Location unavailable." });
  }

  const isOnline = onlineUsers.has(targetUser.id);
  const statusLabel = getLocationStatusLabel(latestRecord.updatedAt, isOnline);

  res.json({
    ok: true,
    userId: targetUser.id,
    displayName: targetUser.displayName,
    handle: targetUser.userId,
    latitude: Number(latestRecord.latitude),
    longitude: Number(latestRecord.longitude),
    accuracy: latestRecord.accuracy ? Number(latestRecord.accuracy) : null,
    statusLabel,
    updatedAt: latestRecord.updatedAt,
    googleMapsUrl: `https://www.google.com/maps?q=${latestRecord.latitude},${latestRecord.longitude}`
  });
});

app.get("/api/admin/location", authAdmin, (_req, res) => {
  if (db.admin.adminLocationMonitoringEnabled === false) {
    return res.status(403).json({ error: "Admin Location Monitoring is currently turned OFF in Admin Settings." });
  }

  const locationData = db.users
    .filter((u) => !u.deleted)
    .map((u) => {
      const isOnline = onlineUsers.has(u.id);

      let deviceRecords = Array.isArray(u.locationRecords) && u.locationRecords.length > 0
        ? u.locationRecords
        : (u.lastLocation && isValidCoordinates(u.lastLocation.latitude, u.lastLocation.longitude) ? [{
            deviceId: "primary-device",
            deviceName: "Primary Device",
            deviceType: "Mobile/Desktop",
            osName: "OS",
            browserName: "Browser",
            latitude: Number(u.lastLocation.latitude),
            longitude: Number(u.lastLocation.longitude),
            accuracy: u.lastLocation.accuracy ? Number(u.lastLocation.accuracy) : null,
            permissionStatus: u.locationPermissionStatus || "granted",
            updatedAt: u.lastLocation.updatedAt || new Date().toISOString(),
            lastLoginAt: u.lastSeenAt || new Date().toISOString()
          }] : []);

      const devices = deviceRecords.map((r) => {
        const fresh = isLocationFresh(r.updatedAt, isOnline);
        const statusLabel = getLocationStatusLabel(r.updatedAt, isOnline);
        return {
          ...r,
          latitude: Number(r.latitude),
          longitude: Number(r.longitude),
          accuracy: r.accuracy ? Number(r.accuracy) : null,
          isOnline,
          isLive: fresh,
          statusLabel,
          googleMapsUrl: `https://www.google.com/maps?q=${r.latitude},${r.longitude}`
        };
      });

      return {
        userId: u.id,
        displayName: u.displayName,
        handle: u.userId,
        email: u.email || "No email",
        isOnline,
        devices
      };
    });

  res.json({
    chatLiveLocationEnabled: db.admin.chatLiveLocationEnabled !== false,
    adminLocationMonitoringEnabled: db.admin.adminLocationMonitoringEnabled !== false,
    users: locationData
  });
});

// MULTI-DATABASE MANAGEMENT & HEALTH ENGINE
const dbActionAuditLogs = [];

function recordDbAuditLog(action, key, adminId, details) {
  const entry = {
    id: `dbal_${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    action,
    databaseKey: key,
    adminId: adminId || "system",
    details
  };
  dbActionAuditLogs.unshift(entry);
  if (dbActionAuditLogs.length > 50) dbActionAuditLogs.pop();
  return entry;
}

function updateCircuitBreakerState(target, isSuccess, errorMsg = null) {
  const cb = target.circuitBreaker;
  if (!target.enabled) {
    cb.state = "DISABLED";
    target.status = "disabled";
    return;
  }

  if (isSuccess) {
    cb.consecutiveFailures = 0;
    cb.nextAttemptAt = null;
    cb.state = "HEALTHY";
    target.status = "healthy";
    target.metrics.lastSuccessAt = new Date().toISOString();
  } else {
    cb.consecutiveFailures++;
    target.metrics.errors++;
    target.metrics.lastError = errorMsg || "Circuit breaker error";

    if (cb.consecutiveFailures >= cb.failureThreshold) {
      cb.state = "OPEN";
      cb.nextAttemptAt = Date.now() + cb.cooldownMs;
      target.status = "unreachable";
    } else {
      cb.state = "DEGRADED";
      target.status = "degraded";
    }
  }
}

function checkCircuitBreakerProbeAllowed(target) {
  const cb = target.circuitBreaker;
  if (!target.enabled) return false;
  if (cb.state === "HEALTHY" || cb.state === "DEGRADED") return true;
  if (cb.state === "OPEN") {
    if (cb.nextAttemptAt && Date.now() >= cb.nextAttemptAt) {
      cb.state = "HALF_OPEN";
      target.status = "degraded";
      return true;
    }
    return false;
  }
  if (cb.state === "HALF_OPEN") return true;
  return false;
}

function getNormalizedTursoHttpUrl(rawUrl) {
  if (!rawUrl) return "";
  return rawUrl
    .trim()
    .replace(/^libsql:\/\//i, "https://")
    .replace(/^http:\/\//i, "https://");
}

function parseNeonHttpConfig(rawUrl) {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return { url: trimmed, connectionString: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname;
    const httpsUrl = `https://${host}/sql`;
    return { url: httpsUrl, connectionString: trimmed };
  } catch {
    return { url: trimmed, connectionString: trimmed };
  }
}

async function pingMongoPrimary() {
  const target = databaseRegistry.mongo_primary;
  if (!target.enabled) {
    updateCircuitBreakerState(target, false, "Disabled by admin");
    return target;
  }
  const start = Date.now();
  try {
    if (mongoClient) {
      await mongoClient.db(MONGODB_DB).command({ ping: 1 });
      target.latencyMs = Date.now() - start;
      target.lastCheckAt = new Date().toISOString();
      target.metrics.reads++;
      updateCircuitBreakerState(target, true);
    } else {
      target.latencyMs = Date.now() - start;
      target.lastCheckAt = new Date().toISOString();
      updateCircuitBreakerState(target, false, "Local JSON fallback active");
    }
  } catch (err) {
    target.latencyMs = Date.now() - start;
    target.lastCheckAt = new Date().toISOString();
    updateCircuitBreakerState(target, false, err.message || String(err));
  }
  return target;
}

async function pingMongoAdmin() {
  const target = databaseRegistry.mongo_admin;
  if (!target.enabled) {
    updateCircuitBreakerState(target, false, "Disabled by admin");
    return target;
  }
  const start = Date.now();
  try {
    if (adminMongoClient) {
      await adminMongoClient.db(MONGODB_ADMIN_DB).command({ ping: 1 });
      target.latencyMs = Date.now() - start;
      target.lastCheckAt = new Date().toISOString();
      target.metrics.reads++;
      updateCircuitBreakerState(target, true);
    } else {
      target.latencyMs = 0;
      target.lastCheckAt = new Date().toISOString();
      updateCircuitBreakerState(target, false, MONGODB_ADMIN_URI ? "Admin MongoDB connection failed" : "MONGODB_ADMIN_URI not configured");
    }
  } catch (err) {
    target.latencyMs = Date.now() - start;
    target.lastCheckAt = new Date().toISOString();
    updateCircuitBreakerState(target, false, err.message || String(err));
  }
  return target;
}

async function pingNeonPostgres() {
  const target = databaseRegistry.neon_postgres;
  if (!NEON_DATABASE_URL) {
    target.status = "disabled";
    target.circuitBreaker.state = "DISABLED";
    target.metrics.lastError = "NEON_DATABASE_URL environment variable not configured";
    target.lastCheckAt = new Date().toISOString();
    return target;
  }
  if (!target.enabled) {
    updateCircuitBreakerState(target, false, "Disabled by admin");
    return target;
  }

  if (!checkCircuitBreakerProbeAllowed(target)) {
    target.lastCheckAt = new Date().toISOString();
    return target;
  }

  const neonCfg = parseNeonHttpConfig(NEON_DATABASE_URL);
  if (!neonCfg || !neonCfg.url) {
    updateCircuitBreakerState(target, false, "Invalid NEON_DATABASE_URL format");
    target.lastCheckAt = new Date().toISOString();
    return target;
  }

  const start = Date.now();
  try {
    const headers = {
      "Content-Type": "application/json",
      "Neon-Connection-String": neonCfg.connectionString
    };

    const res = await fetch(neonCfg.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ query: "SELECT 1;" }),
      signal: AbortSignal.timeout(5000)
    });
    target.latencyMs = Date.now() - start;
    if (res.ok) {
      target.metrics.reads++;
      updateCircuitBreakerState(target, true);
    } else {
      updateCircuitBreakerState(target, false, `HTTP ${res.status} response from Neon`);
    }
  } catch (err) {
    target.latencyMs = Date.now() - start;
    updateCircuitBreakerState(target, false, err.message || String(err));
  }
  target.lastCheckAt = new Date().toISOString();
  return target;
}

async function pingTursoLibsql() {
  const target = databaseRegistry.turso_libsql;
  if (!TURSO_DATABASE_URL) {
    target.status = "disabled";
    target.circuitBreaker.state = "DISABLED";
    target.metrics.lastError = "TURSO_DATABASE_URL environment variable not configured";
    target.lastCheckAt = new Date().toISOString();
    return target;
  }
  if (!target.enabled) {
    updateCircuitBreakerState(target, false, "Disabled by admin");
    return target;
  }

  if (!checkCircuitBreakerProbeAllowed(target)) {
    target.lastCheckAt = new Date().toISOString();
    return target;
  }

  const tursoHttpEndpoint = getNormalizedTursoHttpUrl(TURSO_DATABASE_URL);
  const start = Date.now();
  try {
    const res = await fetch(`${tursoHttpEndpoint}/v2/pipeline`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${TURSO_AUTH_TOKEN}`
      },
      body: JSON.stringify({ requests: [{ type: "execute", stmt: { sql: "SELECT 1;" } }] }),
      signal: AbortSignal.timeout(5000)
    });
    target.latencyMs = Date.now() - start;
    if (res.ok) {
      target.metrics.reads++;
      updateCircuitBreakerState(target, true);
    } else {
      updateCircuitBreakerState(target, false, `HTTP ${res.status} response from Turso`);
    }
  } catch (err) {
    target.latencyMs = Date.now() - start;
    updateCircuitBreakerState(target, false, err.message || String(err));
  }
  target.lastCheckAt = new Date().toISOString();
  return target;
}

const INSTANCE_WORKER_ID = `worker_${process.pid}_${crypto.randomBytes(4).toString("hex")}`;
let lastOutboxReconciliationAt = null;

function enqueueOutboxItem(workload, targetDbKey, payload) {
  const item = {
    id: `out_${crypto.randomUUID()}`,
    opId: payload.opId || `op_${crypto.randomUUID()}`,
    workload,
    targetDbKey,
    payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    maxRetries: 5,
    lastError: null,
    nextRetryAt: new Date().toISOString(),
    workerLeaseId: null,
    workerLeaseExpiresAt: null,
    status: "pending"
  };
  if (!Array.isArray(db.outboxQueue)) db.outboxQueue = [];
  db.outboxQueue.push(item);
  saveDb();
  return item;
}

function claimOutboxBatch(workerId, batchSize = 10, leaseMs = 30000) {
  if (!Array.isArray(db.outboxQueue)) return [];
  const now = Date.now();
  const claimed = [];

  for (const item of db.outboxQueue) {
    if (claimed.length >= batchSize) break;
    const isPending = item.status === "pending";
    const isExpiredLease = item.status === "processing" && item.workerLeaseExpiresAt && new Date(item.workerLeaseExpiresAt).getTime() < now;
    const isReadyForRetry = item.nextRetryAt && new Date(item.nextRetryAt).getTime() <= now;

    if ((isPending || isExpiredLease) && isReadyForRetry) {
      item.status = "processing";
      item.workerLeaseId = workerId;
      item.workerLeaseExpiresAt = new Date(now + leaseMs).toISOString();
      claimed.push(item);
    }
  }

  if (claimed.length > 0) saveDb();
  return claimed;
}

async function executeOutboxItem(item) {
  if (item.targetDbKey === "neon_postgres") {
    const neonCfg = parseNeonHttpConfig(NEON_DATABASE_URL);
    if (!neonCfg || !neonCfg.url) throw new Error("Neon DB not configured");
    const res = await fetch(neonCfg.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Neon-Connection-String": neonCfg.connectionString },
      body: JSON.stringify({ query: item.payload.sql || "SELECT 1;", params: item.payload.params || [] }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) throw new Error(`Neon HTTP ${res.status}`);
    return true;
  }

  if (item.targetDbKey === "turso_libsql") {
    const tursoHttpEndpoint = getNormalizedTursoHttpUrl(TURSO_DATABASE_URL);
    if (!tursoHttpEndpoint || !TURSO_AUTH_TOKEN) throw new Error("Turso DB not configured");
    const res = await fetch(`${tursoHttpEndpoint}/v2/pipeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${TURSO_AUTH_TOKEN}` },
      body: JSON.stringify({
        requests: [{
          type: "execute",
          stmt: { sql: item.payload.sql || "SELECT 1;", args: item.payload.args || [] }
        }]
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) throw new Error(`Turso HTTP ${res.status}`);
    return true;
  }

  return true;
}

async function processOutboxQueueBatch() {
  const batch = claimOutboxBatch(INSTANCE_WORKER_ID, 10, 30000);
  if (!batch.length) return;

  for (const item of batch) {
    const targetDb = databaseRegistry[item.targetDbKey];
    if (!targetDb || !checkCircuitBreakerProbeAllowed(targetDb)) {
      item.status = "pending";
      item.workerLeaseId = null;
      item.workerLeaseExpiresAt = null;
      continue;
    }

    try {
      await executeOutboxItem(item);
      item.status = "completed";
      updateCircuitBreakerState(targetDb, true);
      db.outboxQueue = db.outboxQueue.filter((i) => i.id !== item.id);
      lastOutboxReconciliationAt = new Date().toISOString();
      if (targetDb.metrics) targetDb.metrics.writes++;
    } catch (err) {
      item.retryCount = (item.retryCount || 0) + 1;
      item.lastError = err.message || String(err);
      updateCircuitBreakerState(targetDb, false, item.lastError);

      if (item.retryCount >= (item.maxRetries || 5)) {
        item.status = "dead_letter";
        if (!Array.isArray(db.deadLetterQueue)) db.deadLetterQueue = [];
        db.deadLetterQueue.unshift(item);
        db.outboxQueue = db.outboxQueue.filter((i) => i.id !== item.id);
        recordDbAuditLog("DEAD_LETTER_EVENT", item.targetDbKey, "system", `Op ${item.id} moved to dead-letter queue: ${item.lastError}`);
      } else {
        item.status = "pending";
        const backoffMs = Math.min(300000, Math.pow(2, item.retryCount) * 1000 + Math.random() * 500);
        item.nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
        item.workerLeaseId = null;
        item.workerLeaseExpiresAt = null;
      }
    }
  }

  saveDb();
}

setInterval(() => {
  processOutboxQueueBatch().catch((err) => console.warn("Outbox worker error:", err.message));
}, 15000);

async function runAllDatabasePings() {
  await Promise.allSettled([
    pingMongoPrimary(),
    pingMongoAdmin(),
    pingNeonPostgres(),
    pingTursoLibsql()
  ]);
  return databaseRegistry;
}

app.get("/api/admin/databases", authAdmin, async (_req, res) => {
  const dbs = await runAllDatabasePings();
  const dbList = Object.values(dbs);

  const counts = {
    healthy: dbList.filter((d) => d.status === "healthy").length,
    degraded: dbList.filter((d) => d.status === "degraded").length,
    unreachable: dbList.filter((d) => d.status === "unreachable").length,
    disabled: dbList.filter((d) => d.status === "disabled" || !d.enabled).length,
    failoverEvents: dbActionAuditLogs.filter((l) => l.action.includes("FAILOVER") || l.action.includes("DISABLE")).length,
    pendingOutboxCount: Array.isArray(db.outboxQueue) ? db.outboxQueue.length : 0,
    deadLetterCount: Array.isArray(db.deadLetterQueue) ? db.deadLetterQueue.length : 0,
    lastReconciliationAt: lastOutboxReconciliationAt
  };

  res.json({
    counts,
    databases: dbs,
    auditLogs: dbActionAuditLogs,
    outboxStats: {
      pending: counts.pendingOutboxCount,
      deadLetter: counts.deadLetterCount,
      lastReconciliationAt: counts.lastReconciliationAt
    }
  });
});

app.post("/api/admin/databases/:key/toggle", authAdmin, async (req, res) => {
  const { key } = req.params;
  const target = databaseRegistry[key];
  if (!target) {
    return res.status(404).json({ error: "Invalid database key specified." });
  }

  if (key === "mongo_primary") {
    return res.status(400).json({ error: "Primary MongoDB Atlas cannot be disabled as it is the primary source of truth." });
  }

  target.enabled = !target.enabled;

  if (target.enabled) {
    target.circuitBreaker.state = "HALF_OPEN";
    target.circuitBreaker.consecutiveFailures = 0;
    target.circuitBreaker.nextAttemptAt = null;
    target.status = "degraded";
  } else {
    target.circuitBreaker.state = "DISABLED";
    target.status = "disabled";
  }

  if (!db.admin.disabledDatabases) db.admin.disabledDatabases = {};
  db.admin.disabledDatabases[key] = !target.enabled;
  saveDb();

  const actionName = target.enabled ? "ENABLE_DATABASE" : "DISABLE_DATABASE";
  recordDbAuditLog(actionName, key, req.user?.id, `Database ${target.name} set to enabled=${target.enabled}`);

  await runAllDatabasePings();
  io.to("admins").emit("admin:databases-updated", { key, enabled: target.enabled, status: target.status, circuitBreaker: target.circuitBreaker });

  res.json({ ok: true, database: target, auditLogs: dbActionAuditLogs });
});

app.patch("/api/admin/location/settings", authAdmin, (req, res) => {
  const { chatLiveLocationEnabled, adminLocationMonitoringEnabled } = req.body;
  if (typeof chatLiveLocationEnabled === "boolean") {
    db.admin.chatLiveLocationEnabled = chatLiveLocationEnabled;
  }
  if (typeof adminLocationMonitoringEnabled === "boolean") {
    db.admin.adminLocationMonitoringEnabled = adminLocationMonitoringEnabled;
  }
  saveDb();
  io.to("admins").emit("admin:location-settings-updated", {
    chatLiveLocationEnabled: db.admin.chatLiveLocationEnabled !== false,
    adminLocationMonitoringEnabled: db.admin.adminLocationMonitoringEnabled !== false
  });
  res.json({
    ok: true,
    chatLiveLocationEnabled: db.admin.chatLiveLocationEnabled !== false,
    adminLocationMonitoringEnabled: db.admin.adminLocationMonitoringEnabled !== false
  });
});

app.get("/api/admin/account-management", authAdmin, (_req, res) => {
  const pendingDeletions = db.users
    .filter((user) => user.deletionRequest && user.deletionRequest.status === "pending")
    .map((user) => ({
      userId: user.id,
      displayName: user.displayName,
      handle: user.userId,
      email: user.email || "No email",
      requestedAt: user.deletionRequest.requestedAt,
      scheduledDeletionAt: user.deletionRequest.scheduledDeletionAt,
      status: user.deletionRequest.status
    }));

  const deactivatedUsers = db.users
    .filter((user) => user.accountStatus === "deactivated")
    .map((user) => ({
      userId: user.id,
      displayName: user.displayName,
      handle: user.userId,
      email: user.email || "No email",
      deactivatedAt: user.deactivatedAt,
      accountStatus: user.accountStatus
    }));

  res.json({ pendingDeletions, deactivatedUsers });
});

app.post("/api/admin/users/:id/cancel-deletion", authAdmin, (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });
  if (!user.deletionRequest || user.deletionRequest.status !== "pending") {
    return res.status(400).json({ error: "No pending deletion request found for this user." });
  }

  user.deletionRequest.status = "cancelled";
  user.deletionRequest.cancelledAt = new Date().toISOString();
  user.deletionRequest.cancellationSource = "admin";

  saveDb();
  res.json({ ok: true, message: `Deletion request for @${user.userId} cancelled by admin.` });
});

app.post("/api/admin/users/:id/reactivate", authAdmin, (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  user.accountStatus = "active";
  user.reactivatedAt = new Date().toISOString();

  saveDb();
  io.emit("presence", presencePayload());
  res.json({ ok: true, message: `Account @${user.userId} reactivated by admin.` });
});

app.get("/api/admin/users/:id/sessions", authAdmin, (req, res) => {
  const user = db.users.find((item) => item.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  const sessions = (user.loginSessions || []).slice(0, 10).map((s) => {
    const loginTime = new Date(s.loginAt).getTime();
    const endTime = s.logoutAt ? new Date(s.logoutAt).getTime() : Date.now();
    const durationMs = Math.max(0, endTime - loginTime);

    const mins = Math.floor(durationMs / (1000 * 60));
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);

    let durationText = "";
    if (days > 0) durationText = `${days}d ${hrs % 24}h`;
    else if (hrs > 0) durationText = `${hrs}h ${mins % 60}m`;
    else durationText = `${mins}m`;

    if (s.status === "active") durationText += " (Active)";

    return {
      id: s.id,
      deviceName: s.deviceName || "Unknown Device",
      deviceType: s.deviceType || "Other",
      browserName: s.browserName || "Unknown",
      osName: s.osName || "Unknown",
      authMethod: s.authMethod || "Password",
      ip: s.ip || "Local Device",
      loginAt: s.loginAt,
      logoutAt: s.logoutAt,
      durationText,
      status: s.status || (s.logoutAt ? "logged_out" : "active")
    };
  });

  res.json({
    userId: user.id,
    displayName: user.displayName,
    handle: user.userId,
    sessions
  });
});

async function performUserDeletion(userId, req, res) {
  const user = db.users.find((item) => item.id === userId);
  if (!user) return res.status(404).json({ error: "User not found." });

  if (db.admin.chatUserId && user.id === db.admin.chatUserId) {
    return res.status(400).json({ error: "You cannot delete the primary admin account." });
  }

  await closeUserSessions(user, "Your account has been deleted by an administrator.");

  db.users = db.users.filter((item) => item.id !== userId);

  for (const remainingUser of db.users) {
    remainingUser.hiddenUserIds = (remainingUser.hiddenUserIds || []).filter((id) => id !== userId);
    remainingUser.blockedUserIds = (remainingUser.blockedUserIds || []).filter((id) => id !== userId);
    remainingUser.deletedUserIds = (remainingUser.deletedUserIds || []).filter((id) => id !== userId);
  }

  for (const group of db.groups) {
    group.memberIds = (group.memberIds || []).filter((id) => id !== userId);
    group.adminIds = (group.adminIds || []).filter((id) => id !== userId);
    if (group.ownerId === userId) group.ownerId = group.memberIds[0] || null;
  }

  db.conversations = db.conversations
    .map((conversation) => ({
      ...conversation,
      participants: (conversation.participants || []).filter((id) => id !== userId)
    }))
    .filter((conversation) => (conversation.participants || []).length > 1);

  const validConversationIds = new Set(db.conversations.map((conversation) => conversation.id));
  db.messages = db.messages.filter((message) => message.senderId !== userId && validConversationIds.has(message.conversationId));

  db.statuses = db.statuses.filter((status) => status.userId !== userId);
  db.admin.hiddenAdminConversationIds = (db.admin.hiddenAdminConversationIds || []).filter((id) => validConversationIds.has(id));

  saveDb();
  io.emit("presence", presencePayload());
  io.to("admins").emit("admin:user-removed", { userId });
  res.json({ ok: true, message: `Account @${user.userId} permanently deleted.` });
}

app.delete("/api/admin/users/:id", authAdmin, (req, res) => {
  return performUserDeletion(req.params.id, req, res);
});

app.delete("/api/admin/users/:id/permanent", authAdmin, (req, res) => {
  return performUserDeletion(req.params.id, req, res);
});

app.post("/api/admin/groups", authAdmin, (req, res) => {
  const { name, memberIds = [] } = req.body;
  if (!name) return res.status(400).json({ error: "Group name is required." });
  const validMembers = (Array.isArray(memberIds) ? memberIds : [memberIds]).filter((id) => db.users.some((user) => user.id === id && !user.deleted));
  const ownerId = validMembers[0] || null;
  const group = { id: crypto.randomUUID(), name, memberIds: validMembers, ownerId, adminIds: ownerId ? [ownerId] : [], description: "", imageUrl: "", createdAt: new Date().toISOString() };
  db.groups.push(group);
  const conversation = makeConversation(validMembers, group.id);
  saveDb();
  res.json({ group, conversation });
});

app.patch("/api/admin/groups/:id", authAdmin, (req, res) => {
  const group = db.groups.find((item) => item.id === req.params.id);
  if (!group) return res.status(404).json({ error: "Group not found." });
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ error: "Group name is required." });
  group.name = name;
  if (req.body.memberIds !== undefined) {
    const memberIds = (Array.isArray(req.body.memberIds) ? req.body.memberIds : [req.body.memberIds]).filter((id) => db.users.some((user) => user.id === id && !user.deleted));
    group.memberIds = memberIds;
    if (!group.memberIds.includes(group.ownerId)) {
      group.ownerId = memberIds[0] || null;
    }
    group.adminIds = (group.adminIds || []).filter((id) => group.memberIds.includes(id));
    if (!group.adminIds.length && group.ownerId) group.adminIds = [group.ownerId];
    const conversation = db.conversations.find((item) => item.groupId === group.id) || makeConversation(group.memberIds, group.id);
    conversation.participants = [...new Set(group.memberIds)].sort();
  }
  saveDb();
  res.json({ group });
});

app.post("/api/admin/groups/:id/members", authAdmin, (req, res) => {
  const group = db.groups.find((item) => item.id === req.params.id);
  if (!group) return res.status(404).json({ error: "Group not found." });
  const memberIds = (Array.isArray(req.body.memberIds) ? req.body.memberIds : [req.body.memberIds]).filter((id) => db.users.some((user) => user.id === id && !user.deleted));
  group.memberIds = [...new Set([...(group.memberIds || []), ...memberIds])].filter(Boolean);
  if (!group.ownerId && group.memberIds.length) group.ownerId = group.memberIds[0];
  if (!group.adminIds?.length && group.ownerId) group.adminIds = [group.ownerId];
  const conversation = db.conversations.find((item) => item.groupId === group.id) || makeConversation(group.memberIds, group.id);
  conversation.participants = [...new Set(group.memberIds)].sort();
  saveDb();
  res.json({ group });
});

app.delete("/api/admin/groups/:id/members/:memberId", authAdmin, (req, res) => {
  const group = db.groups.find((item) => item.id === req.params.id);
  if (!group) return res.status(404).json({ error: "Group not found." });
  const memberId = req.params.memberId;
  group.memberIds = (group.memberIds || []).filter((id) => id !== memberId);
  group.adminIds = (group.adminIds || []).filter((id) => id !== memberId);
  if (group.ownerId === memberId) group.ownerId = group.memberIds[0] || null;
  const conversation = db.conversations.find((item) => item.groupId === group.id);
  if (conversation) conversation.participants = [...new Set(group.memberIds)].sort();
  saveDb();
  res.json({ group });
});

app.delete("/api/admin/groups/:id", authAdmin, (req, res) => {
  const groupId = req.params.id;
  const group = db.groups.find((item) => item.id === groupId);
  if (!group) return res.status(404).json({ error: "Group not found." });
  db.groups = db.groups.filter((item) => item.id !== groupId);
  const removedConversationIds = new Set(db.conversations.filter((conversation) => conversation.groupId === groupId).map((conversation) => conversation.id));
  db.conversations = db.conversations.filter((conversation) => conversation.groupId !== groupId);
  db.messages = db.messages.filter((message) => !removedConversationIds.has(message.conversationId));
  db.admin.hiddenAdminConversationIds = (db.admin.hiddenAdminConversationIds || []).filter((id) => !removedConversationIds.has(id));
  saveDb();
  res.json({ ok: true });
});

app.post("/api/admin/conversations/:id/messages", authAdmin, (req, res) => {
  const conversation = db.conversations.find((item) => item.id === req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const text = String(req.body.text || "").trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: "Message text is required." });
  const message = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    senderId: "admin",
    senderName: "Admin",
    text,
    createdAt: new Date().toISOString(),
    deliveredTo: [],
    readBy: [],
    deliveryStatusVersion: 1,
    replyTo: null,
    reactions: {},
    deletedFor: [],
    adminOnly: false
  };
  db.messages.push(message);
  saveDb();
  io.to([conversation.id, ...conversation.participants]).emit("message:new", message);
  io.to("admins").emit("admin:message", message);
  sendFcmEventToUsers(
    conversation.participants,
    {
      type: "admin",
      conversationId: conversation.id,
      messageId: message.id,
      senderId: "admin",
      senderName: "Metagram Admin",
      title: "Metagram Admin",
      body: message.text,
      timestamp: String(Date.now())
    },
    {
      conversationId: conversation.id,
      collapseKey: `msg_${conversation.id}`,
      webPushPayload: {
        title: "Metagram Admin",
        body: message.text,
        icon: "/icons/calculator-192.png",
        tag: conversation.id,
        data: { conversationId: conversation.id, messageId: message.id }
      }
    }
  ).catch(() => {});
  res.json({ message });
});

app.get("/api/admin/export", authAdmin, (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="metagram-chat-export-${Date.now()}.html"`);
  res.send(buildExportHtml());
});

app.get("/api/admin/backup", authAdmin, (_req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="metagram-backup-${Date.now()}.json"`);
  res.json(db);
});

function validateRestoreState(candidate) {
  if (!candidate || typeof candidate !== "object") return "Backup must be a JSON object.";
  for (const key of ["users", "messages", "conversations", "groups"]) {
    if (!Array.isArray(candidate[key])) return `Backup is missing ${key} array.`;
  }
  if (candidate.admin && typeof candidate.admin !== "object") return "Admin data is invalid.";
  return null;
}

app.post("/api/admin/restore", authAdmin, (req, res) => {
  const error = validateRestoreState(req.body);
  if (error) return res.status(400).json({ error });
  db = normalizeDb(req.body);
  saveDb();
  io.emit("app:restore", { restoredAt: new Date().toISOString() });
  io.to("admins").emit("admin:restore");
  res.json({ ok: true });
});

// ==================================================
// Additive Feature Services: Velona AI, Schedule Messages, Metagram ID
// ==================================================

const getAppMongoDb = () => (mongoClient ? mongoClient.db(MONGODB_DB) : null);

function isVelonaAiGloballyEnabled() {
  return db?.admin?.velonaAiEnabled !== false;
}

function requireGlobalAiEnabled(_req, res, next) {
  if (!isVelonaAiGloballyEnabled()) {
    return res.status(503).json({
      error: "ABHI AI is temporarily unavailable.",
      code: "AI_GLOBALLY_DISABLED"
    });
  }
  next();
}

const velonaMemoryService = createVelonaMemoryService({
  getMongoDb: getAppMongoDb,
  dataDir: MONGODB_URI ? null : activeDataDir,
  sanitizeText: sanitizeTextForAi,
  isGloballyEnabled: isVelonaAiGloballyEnabled
});

const velonaAiService = createVelonaAiService({
  getMongoDb: getAppMongoDb,
  dataDir: MONGODB_URI ? null : activeDataDir,
  memoryService: velonaMemoryService,
  isGloballyEnabled: isVelonaAiGloballyEnabled
});

const scheduledMessageService = createScheduledMessageService({
  getMongoDb: getAppMongoDb,
  dataDir: MONGODB_URI ? null : activeDataDir,
  getSenderUser: (senderId) => db.users.find((u) => u.id === senderId) || null,
  canSendToConversation: (senderId, conversationId) => {
    const sender = db.users.find((u) => u.id === senderId);
    if (!sender || sender.deleted || sender.blocked || sender.suspended) {
      return { ok: false, status: 403, error: "Your account cannot send messages." };
    }
    const conversation = db.conversations.find(
      (item) => item.id === conversationId && item.participants.includes(senderId)
    );
    if (!conversation) {
      return { ok: false, status: 404, error: "Conversation not found." };
    }
    if (!conversation.groupId && blockedBetween(senderId, otherParticipant(conversation, senderId))) {
      return { ok: false, status: 403, error: "This conversation cannot receive messages." };
    }
    return { ok: true, conversation };
  },
  sendConversationMessage: ({ senderUser, conversationId, text, clientMessageId }) =>
    createAndBroadcastConversationMessage({ senderUser, conversationId, text, clientMessageId }),
  onStatusChange: (item) => {
    if (item?.senderId) {
      io.to(item.senderId).emit("scheduled:updated", item);
    }
  }
});

const metagramIdService = createMetagramIdService({
  getMongoDb: getAppMongoDb,
  dataDir: MONGODB_URI ? null : activeDataDir,
  getUsers: () => db.users,
  findUserById: (id) => db.users.find((u) => u.id === id) || null,
  isUserBlockedBetween: (userA, userB) => blockedBetween(userA, userB),
  isUserOnline: (id) => onlineUsers.has(id),
  persistUserHandleChange: (user, newHandle, changedAtIso) => {
    user.userId = newHandle;
    user.metagramIdChangedAt = changedAtIso;
    saveDb();
    io.to(user.id).emit("me:updated", ownUser(user));
  }
});

Promise.allSettled([
  velonaMemoryService.init(),
  velonaAiService.init(),
  scheduledMessageService.init().then(() => scheduledMessageService.startWorker()),
  metagramIdService.init()
]).then((results) => {
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("Additive feature service init warning:", result.reason?.message || result.reason);
    }
  }
});

function buildPermittedConversationExcerpt(user, conversationId, messageIds = []) {
  const conversation = db.conversations.find(
    (c) => c.id === conversationId && c.participants.includes(user.id)
  );
  if (!conversation) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "Conversation not found." };
  }
  const chatPrefs = user.conversationPreferences?.[conversationId] || {};
  if (chatPrefs.aiEnabled !== true) {
    return {
      ok: false,
      status: 403,
      code: "CHAT_AI_DISABLED",
      error: "Turn on AI for this chat before sharing its messages."
    };
  }
  const allowedIds = new Set(
    Array.isArray(messageIds) ? messageIds.slice(0, 60).map((id) => String(id)) : []
  );
  const baseMessages = db.messages
    .filter((m) => m.conversationId === conversationId)
    .filter((m) => !(m.deletedFor || []).includes(user.id) && !m.deletedForEveryone)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const selected = allowedIds.size > 0
    ? baseMessages.filter((m) => allowedIds.has(m.id))
    : baseMessages.slice(-40);

  const contextText = selected
    .map((m) => {
      const label = m.senderId === user.id ? "Me" : "Other";
      const body = m.text || (m.media ? `[${m.media.type || "media"}] ${m.media.originalName || ""}` : "");
      return `${label}: ${body}`.trim();
    })
    .filter(Boolean)
    .join("\n");

  const group = conversation.groupId ? db.groups.find((g) => g.id === conversation.groupId) : null;
  const otherId = !conversation.groupId ? otherParticipant(conversation, user.id) : null;
  const otherUser = otherId ? db.users.find((u) => u.id === otherId) : null;
  const chatTitle = group?.name || user.contactAliases?.[otherId] || otherUser?.displayName || "Selected chat";
  const contextLabel = `${chatTitle} (${selected.length} msgs)`;
  return { ok: true, conversation, chatTitle, contextText, contextLabel, count: selected.length };
}

// --- Feature 1: Metagram AI Assistant (Velona AI) ---
app.get("/api/ai/status", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const status = velonaAiService.getPublicStatus();
    const userSettings = await velonaMemoryService.getUserSettings(req.user.id);
    const memories = await velonaMemoryService.listMemories(req.user.id);
    res.json({
      ...status,
      userSettings: {
        memoryEnabled: userSettings.memoryEnabled,
        autoSuggestMemories: userSettings.autoSuggestMemories
      },
      memoryCategories: velonaMemoryService.getCategories(),
      hasSavedMemories: memories.length > 0,
      memoryCount: memories.length
    });
  } catch {
    res.status(500).json({ error: "Could not load AI status." });
  }
});

app.get("/api/ai/settings", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const settings = await velonaMemoryService.getUserSettings(req.user.id);
    res.json({ settings });
  } catch {
    res.status(500).json({ error: "Could not load AI settings." });
  }
});

app.patch("/api/ai/settings", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const result = await velonaMemoryService.updateUserSettings(req.user.id, {
      memoryEnabled: req.body?.memoryEnabled,
      autoSuggestMemories: req.body?.autoSuggestMemories
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error, code: result.code });
    }
    res.json({ ok: true, settings: result.settings });
  } catch {
    res.status(500).json({ error: "Could not update AI settings." });
  }
});

// Privacy exception: authenticated users can always view and delete their saved memories, even while global AI is OFF.
app.get("/api/ai/memory", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const category = req.query.category ? String(req.query.category) : null;
    const memories = await velonaMemoryService.listMemories(req.user.id, { category });
    const settings = await velonaMemoryService.getUserSettings(req.user.id);
    res.json({
      memories,
      categories: velonaMemoryService.getCategories(),
      settings: {
        memoryEnabled: settings.memoryEnabled,
        autoSuggestMemories: settings.autoSuggestMemories
      },
      globallyDisabled: !isVelonaAiGloballyEnabled()
    });
  } catch {
    res.status(500).json({ error: "Could not load AI memories." });
  }
});

app.post("/api/ai/memory", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const { category, title = "", content = "", sourceType = "manual" } = req.body || {};
    const result = await velonaMemoryService.createMemory(req.user.id, {
      category,
      title,
      content,
      sourceType: sourceType === "suggested_approved" ? "suggested_approved" : "manual",
      approvedByUser: true
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error, code: result.code });
    }
    res.status(201).json({ ok: true, memory: result.memory });
  } catch {
    res.status(500).json({ error: "Could not save AI memory." });
  }
});

app.patch("/api/ai/memory/:id", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const result = await velonaMemoryService.updateMemory(req.user.id, req.params.id, {
      category: req.body?.category,
      title: req.body?.title,
      content: req.body?.content
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error, code: result.code });
    }
    res.json({ ok: true, memory: result.memory });
  } catch {
    res.status(500).json({ error: "Could not update AI memory." });
  }
});

app.delete("/api/ai/memory/:id", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const deleted = await velonaMemoryService.deleteMemory(req.user.id, req.params.id);
    if (!deleted) return res.status(404).json({ error: "Memory not found." });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Could not delete AI memory." });
  }
});

app.post("/api/ai/memory/from-chat", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const {
      conversationId = null,
      messageIds = [],
      consentAccepted = false,
      saveAsMemory = false
    } = req.body || {};

    if (!conversationId) {
      return res.status(400).json({ error: "Select a conversation first." });
    }
    if (!consentAccepted) {
      return res.status(400).json({
        error: "Please confirm permission before creating memory from chat messages.",
        code: "CONSENT_REQUIRED"
      });
    }

    const excerpt = buildPermittedConversationExcerpt(req.user, String(conversationId), messageIds);
    if (!excerpt.ok) {
      return res.status(excerpt.status || 403).json({ error: excerpt.error, code: excerpt.code });
    }
    if (!excerpt.contextText) {
      return res.status(400).json({ error: "No visible messages found in this chat." });
    }

    const summarized = await velonaAiService.summarizeMessagesForMemory({
      userId: req.user.id,
      contextText: excerpt.contextText,
      title: excerpt.chatTitle,
      consentAccepted: true
    });
    if (!summarized.ok) {
      return res.status(summarized.status || 400).json({ error: summarized.error, code: summarized.code });
    }

    await velonaMemoryService.upsertChatSummary(req.user.id, {
      conversationId: String(conversationId),
      title: excerpt.chatTitle,
      summary: summarized.summary
    });

    let memory = null;
    if (saveAsMemory) {
      const created = await velonaMemoryService.createMemory(req.user.id, {
        category: "conversation_summaries",
        title: `Chat: ${excerpt.chatTitle}`.slice(0, 80),
        content: summarized.summary,
        sourceType: "chat_summary",
        sourceConversationId: String(conversationId),
        approvedByUser: true
      });
      if (!created.ok) {
        return res.status(created.status || 400).json({ error: created.error, code: created.code });
      }
      memory = created.memory;
    }

    res.json({
      ok: true,
      summary: summarized.summary,
      chatTitle: excerpt.chatTitle,
      memory
    });
  } catch {
    res.status(500).json({ error: "Could not summarize conversation for AI memory." });
  }
});

app.get("/api/ai/sessions", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const sessions = await velonaAiService.listSessions(req.user.id);
    res.json({ sessions });
  } catch {
    res.status(500).json({ error: "Could not load AI sessions." });
  }
});

app.post("/api/ai/sessions", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const session = await velonaAiService.createSession(req.user.id, req.body?.title);
    res.status(201).json({ session });
  } catch {
    res.status(500).json({ error: "Could not create AI session." });
  }
});

app.get("/api/ai/sessions/:id", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const session = await velonaAiService.getSession(req.user.id, req.params.id);
    if (!session) return res.status(404).json({ error: "AI session not found." });
    res.json({ session });
  } catch {
    res.status(500).json({ error: "Could not load AI session." });
  }
});

app.delete("/api/ai/sessions/:id", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const deleted = await velonaAiService.deleteSession(req.user.id, req.params.id);
    if (!deleted) return res.status(404).json({ error: "AI session not found." });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Could not delete AI session." });
  }
});

app.post("/api/ai/chat", authUser, requirePrivacyUnlocked, requireGlobalAiEnabled, async (req, res) => {
  try {
    const {
      sessionId = null,
      task = "chat",
      prompt = "",
      conversationId = null,
      messageIds = [],
      manualContextText = "",
      targetLanguage = "",
      consentAccepted = false
    } = req.body || {};

    let contextText = "";
    let contextLabel = "";
    let authorizedConversationId = null;

    if (conversationId && Array.isArray(messageIds) && messageIds.length > 0) {
      if (!consentAccepted) {
        return res.status(400).json({
          error: "Please confirm permission before sharing chat messages with ABHI AI.",
          code: "CONSENT_REQUIRED"
        });
      }
      const excerpt = buildPermittedConversationExcerpt(req.user, String(conversationId), messageIds);
      if (!excerpt.ok) {
        return res.status(excerpt.status || 403).json({ error: excerpt.error, code: excerpt.code });
      }
      contextText = excerpt.contextText;
      contextLabel = excerpt.contextLabel;
      authorizedConversationId = String(conversationId);
    } else if (String(manualContextText || "").trim()) {
      if (!consentAccepted) {
        return res.status(400).json({
          error: "Please confirm permission before sharing pasted messages with ABHI AI.",
          code: "CONSENT_REQUIRED"
        });
      }
      contextText = String(manualContextText).trim();
      contextLabel = "Provided text";
    }

    const result = await velonaAiService.chat({
      userId: req.user.id,
      sessionId,
      task,
      prompt,
      contextText,
      contextLabel,
      targetLanguage,
      consentAccepted: Boolean(consentAccepted),
      authorizedConversationId
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error, code: result.code });
    }
    res.json({
      ok: true,
      session: result.session,
      reply: result.reply,
      memorySuggestions: result.memorySuggestions || []
    });
  } catch {
    res.status(500).json({ error: "AI request failed unexpectedly." });
  }
});

// --- Feature 2: Schedule Messages ---
app.get("/api/scheduled-messages", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const items = await scheduledMessageService.listForUser(req.user.id, req.query.conversationId || null);
    res.json({ items });
  } catch {
    res.status(500).json({ error: "Could not load scheduled messages." });
  }
});

app.post("/api/scheduled-messages", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await scheduledMessageService.create({
      senderId: req.user.id,
      conversationId: req.body?.conversationId,
      text: req.body?.text,
      scheduledAt: req.body?.scheduledAt,
      timezone: req.body?.timezone || ""
    });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.status(201).json({ ok: true, item: result.item });
  } catch {
    res.status(500).json({ error: "Could not schedule message." });
  }
});

app.patch("/api/scheduled-messages/:id", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await scheduledMessageService.update({
      senderId: req.user.id,
      id: req.params.id,
      text: req.body?.text,
      scheduledAt: req.body?.scheduledAt,
      timezone: req.body?.timezone
    });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.json({ ok: true, item: result.item });
  } catch {
    res.status(500).json({ error: "Could not update scheduled message." });
  }
});

app.post("/api/scheduled-messages/:id/cancel", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await scheduledMessageService.cancel({ senderId: req.user.id, id: req.params.id });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.json({ ok: true, item: result.item });
  } catch {
    res.status(500).json({ error: "Could not cancel scheduled message." });
  }
});

app.post("/api/scheduled-messages/:id/retry", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await scheduledMessageService.retry({ senderId: req.user.id, id: req.params.id });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.json({ ok: true, item: result.item });
  } catch {
    res.status(500).json({ error: "Could not retry scheduled message." });
  }
});

app.delete("/api/scheduled-messages/:id", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await scheduledMessageService.remove({ senderId: req.user.id, id: req.params.id });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Could not delete scheduled message." });
  }
});

// --- Feature 4: Metagram ID + QR Code Discovery ---
const metagramIdCheckBuckets = new Map();
app.get("/api/metagram-id/check", authUser, requirePrivacyUnlocked, async (req, res) => {
  const now = Date.now();
  const bucket = (metagramIdCheckBuckets.get(req.user.id) || []).filter((ts) => now - ts < 60 * 1000);
  if (bucket.length >= 40) {
    return res.status(429).json({ error: "Too many availability checks. Please wait a moment." });
  }
  bucket.push(now);
  metagramIdCheckBuckets.set(req.user.id, bucket);
  try {
    const result = await metagramIdService.checkAvailability(req.query.handle || "", req.user.id);
    const cooldown = metagramIdService.getCooldownInfo(req.user);
    res.json({ ...result, cooldown });
  } catch {
    res.status(500).json({ error: "Could not check Metagram ID availability." });
  }
});

app.patch("/api/metagram-id", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await metagramIdService.changeHandle(req.user, req.body?.handle || "");
    if (!result.ok) {
      return res.status(result.status || 400).json({
        error: result.error,
        suggestions: result.suggestions || [],
        nextChangeAt: result.nextChangeAt || null
      });
    }
    res.json({
      ok: true,
      handle: result.handle,
      metagramId: `@${result.handle}`,
      nextChangeAt: result.nextChangeAt || null,
      user: ownUser(req.user)
    });
  } catch {
    res.status(500).json({ error: "Could not update Metagram ID." });
  }
});

app.get("/api/metagram-id/lookup/:handle", authUser, requirePrivacyUnlocked, async (req, res) => {
  try {
    const result = await metagramIdService.lookupByHandle(req.params.handle, req.user);
    if (!result.ok) return res.status(result.status || 404).json({ error: result.error });
    res.json({ ok: true, isSelf: result.isSelf, profile: result.profile });
  } catch {
    res.status(500).json({ error: "Could not look up Metagram ID." });
  }
});

app.get("/id/:handle", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

function markMessagesRead(conversationId, readerId, viewSessionId = "") {
  let changed = false;
  const updatedMessages = [];
  const readerUser = db.users.find((user) => user.id === readerId);
  const conversation = db.conversations.find((item) => item.id === conversationId);
  const readerAfterViewing = Boolean(readerUser && isAfterViewingEnabled(readerUser, conversationId));
  const effectiveReaderSession = String(viewSessionId || "").trim()
    || (activeChatViews.get(readerId)?.conversationId === conversationId ? activeChatViews.get(readerId).viewSessionId : "")
    || "__away__";

  for (const message of db.messages) {
    message.readBy ||= [];
    message.readDetails ||= [];
    if (message.conversationId !== conversationId) continue;
    if (message.senderId === readerId) continue;
    const now = new Date().toISOString();
    let messageChanged = false;
    message.deliveredTo ||= [];
    message.deliveredDetails ||= [];
    if (!message.deliveredTo.includes(readerId)) {
      message.deliveredTo.push(readerId);
      message.deliveredDetails.push({ userId: readerId, at: now });
      messageChanged = true;
    }
    if (!message.readBy.includes(readerId)) {
      message.readBy.push(readerId);
      message.readDetails.push({ userId: readerId, at: now });
      messageChanged = true;
    }
    if (isMessageAfterViewingForUser(message, readerUser, conversation)
      && markMessageViewedAfterViewing(message, readerId, effectiveReaderSession)) {
      changed = true;
    }
    const senderUser = db.users.find((user) => user.id === message.senderId);
    if (senderUser && isMessageAfterViewingForUser(message, senderUser, conversation)) {
      const others = (conversation?.participants || []).filter((id) => id !== senderUser.id);
      if (others.length > 0 && others.every((id) => message.readBy.includes(id))) {
        const senderView = activeChatViews.get(senderUser.id);
        const senderSession = (senderView && senderView.conversationId === conversationId)
          ? senderView.viewSessionId
          : "__away__";
        if (markMessageViewedAfterViewing(message, senderUser.id, senderSession)) {
          changed = true;
        }
      }
    }
    if (!messageChanged) continue;
    changed = true;
    message.deliveryStatusVersion = 1;
    updatedMessages.push(message);
    io.to(isCaptureAlert(message) && conversation ? [conversation.id, ...conversation.participants] : message.senderId).emit("message:status", {
      messageId: message.id,
      readBy: message.readBy,
      readDetails: message.readDetails,
      deliveredTo: message.deliveredTo,
      deliveredDetails: message.deliveredDetails
    });
  }
  if (changed) saveDb();
  return updatedMessages;
}

function markMessageDelivered(message, recipientId) {
  if (message.senderId === recipientId) return false;
  message.deliveredTo ||= [];
  message.deliveredDetails ||= [];
  if (message.deliveredTo.includes(recipientId)) return false;
  message.deliveredTo.push(recipientId);
  message.deliveredDetails.push({ userId: recipientId, at: new Date().toISOString() });
  message.deliveryStatusVersion = 1;
  saveDb();
  io.to(message.senderId).emit("message:status", {
    messageId: message.id,
    readBy: message.readBy || [],
    readDetails: message.readDetails || [],
    deliveredTo: message.deliveredTo,
    deliveredDetails: message.deliveredDetails
  });
  return true;
}

function presencePayload() {
  return db.users.map((user) => ({ id: user.id, online: onlineUsers.has(user.id), lastSeenAt: user.lastSeenAt }));
}

function messageReplySnapshot(message) {
  if (!message) return null;
  const sender = db.users.find((user) => user.id === message.senderId);
  return {
    id: message.id,
    senderId: message.senderId,
    senderName: sender?.displayName || sender?.userId || "User",
    text: message.text || "",
    mediaName: message.media?.originalName || "",
    mediaKind: message.media?.kind || null
  };
}

io.use((socket, next) => {
  try {
    const payload = jwt.verify(socket.handshake.auth?.token, JWT_SECRET);
    if (payload.role === "admin") {
      socket.role = "admin";
      return next();
    }
    const user = db.users.find((item) => item.id === payload.id && !item.deleted && !item.blocked && !item.suspended);
    if (!user) throw new Error("inactive");
    if (user.emailVerificationRequired) throw new Error("email verification required");
    if (!verifyPrivacyToken(user, socket.handshake.auth?.privacyToken)) throw new Error("privacy locked");
    socket.user = user;
    next();
  } catch {
    next(new Error("Authentication failed."));
  }
});

io.on("connection", (socket) => {
  if (socket.user) {
    markUserOnline(socket.user.id, socket.id);
    socket.join(socket.user.id);
    for (const conversation of db.conversations.filter((item) => item.participants.includes(socket.user.id))) {
      socket.join(conversation.id);
    }
    io.emit("presence", presencePayload());
  }

  socket.on("conversation:join", ({ conversationId }) => {
    const allowed = socket.role === "admin" || db.conversations.some((item) => item.id === conversationId && item.participants.includes(socket.user?.id));
    if (allowed) socket.join(conversationId);
  });

  socket.on("message:delivered", ({ messageId } = {}) => {
    const message = db.messages.find((item) => item.id === messageId);
    if (!message || !db.conversations.some((item) => item.id === message.conversationId && item.participants.includes(socket.user?.id))) return;
    markMessageDelivered(message, socket.user.id);
  });

  socket.on("message:send", (payload = {}, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    const {
      conversationId,
      text = "",
      media = null,
      replyToId = null,
      clientMessageId,
      viewSessionId = ""
    } = payload || {};
    const result = createAndBroadcastConversationMessage({
      senderUser: socket.user,
      conversationId,
      text,
      media,
      replyToId,
      clientMessageId,
      viewSessionId
    });
    if (!result.ok) {
      respond({ ok: false, error: result.error, retryable: false });
      return;
    }
    respond({ ok: true, message: result.message });
  });

  socket.on("conversation:after-viewing", (payload = {}, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    if (!socket.user || socket.user.deleted || socket.user.blocked || socket.user.suspended) {
      respond({ ok: false, error: "Unauthorized" });
      return;
    }
    const {
      conversationId,
      viewSessionId = "",
      messageIds = null,
      keepOpen = false
    } = payload || {};
    const conversation = db.conversations.find(
      (item) => item.id === conversationId && item.participants.includes(socket.user.id)
    );
    if (!conversation) {
      respond({ ok: false, error: "Conversation not found" });
      return;
    }
    const { expiredIds } = processAfterViewingLeave({
      user: socket.user,
      conversation,
      viewSessionId,
      rawMessageIds: messageIds,
      keepOpen: Boolean(keepOpen)
    });
    respond({ ok: true, expiredIds });
  });

  socket.on("capture:event", (payload = {}, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    const {
      conversationId,
      eventKind = "screenshot",
      clientEventId = "",
      source = "android_native"
    } = payload || {};
    const result = createAndBroadcastCaptureEvent({
      actorUser: socket.user,
      conversationId,
      eventKind,
      clientEventId,
      source
    });
    if (!result.ok) {
      respond({ ok: false, error: result.error });
      return;
    }
    respond({ ok: true, deduplicated: Boolean(result.deduplicated), message: result.message });
  });

  socket.on("message:react", ({ messageId, emoji }) => {
    if (socket.user?.deleted || socket.user?.blocked || socket.user?.suspended) return;
    const allowed = ["👍", "❤️", "😂", "😮"];
    if (!allowed.includes(emoji)) return;
    const message = db.messages.find((item) => item.id === messageId);
    const conversation = db.conversations.find((item) => item.id === message?.conversationId && item.participants.includes(socket.user?.id));
    if (!message || !conversation || isCaptureAlert(message)) return;
    message.reactions = message.reactions || {};
    if (message.reactions[socket.user.id] === emoji) delete message.reactions[socket.user.id];
    else message.reactions[socket.user.id] = emoji;
    saveDb();
    io.to([conversation.id, ...conversation.participants]).emit("message:reaction", { messageId: message.id, reactions: message.reactions });
    io.to("admins").emit("admin:message", message);
  });

  socket.on("typing", ({ conversationId, typing }) => {
    if (socket.user?.deleted || socket.user?.blocked || socket.user?.suspended) return;
    const conversation = db.conversations.find((item) => item.id === conversationId && item.participants.includes(socket.user?.id));
    if (!conversation) return;
    socket.to(conversationId).emit("typing", { conversationId, userId: socket.user.id, typing: Boolean(typing) });
    const key = `${conversationId}:${socket.user.id}`;
    clearTimeout(typingTimers.get(key));
    if (typing) {
      typingTimers.set(key, setTimeout(() => {
        socket.to(conversationId).emit("typing", { conversationId, userId: socket.user.id, typing: false });
      }, 2500));
    }
  });

  socket.on("call:invite", ({ conversationId, callType = "voice" }) => {
    if (socket.user?.deleted || socket.user?.blocked || socket.user?.suspended) return;
    const conversation = db.conversations.find((item) => item.id === conversationId && !item.groupId && item.participants.includes(socket.user?.id));
    if (!conversation) return;
    const peerId = otherParticipant(conversation, socket.user.id);
    if (!peerId) return;
    const peer = db.users.find((item) => item.id === peerId);
    if (!peer) return;

    if ((socket.user.blockedUserIds || []).includes(peerId) || (peer.blockedUserIds || []).includes(socket.user.id)) {
      socket.emit("call:ended", { conversationId: conversation.id, fromUserId: peerId, callStatus: "blocked" });
      return;
    }

    for (const [convId, session] of activeCallSessions.entries()) {
      if (convId !== conversation.id && (session.callerId === peerId || session.recipientId === peerId)) {
        const peerName = peer.displayName || peer.userId || "User";
        socket.emit("call:busy", { conversationId: conversation.id, busyUserId: peerId, busyUserName: peerName });
        return;
      }
    }
    activeCallSessions.set(conversation.id, { callerId: socket.user.id, recipientId: peerId });

    const normalizedCallType = callType === "video" ? "video" : "voice";
    const callerName = socket.user.displayName || socket.user.userId || "User";

    if (activeCallTimeouts.has(conversation.id)) {
      clearTimeout(activeCallTimeouts.get(conversation.id));
      activeCallTimeouts.delete(conversation.id);
    }
    const timeoutSeconds = Number(db.admin.callRingTimeoutSeconds || 30);
    const clampedTimeout = Math.max(10, Math.min(120, timeoutSeconds));
    const timeoutHandle = setTimeout(() => {
      activeCallTimeouts.delete(conversation.id);
      activeCallSessions.delete(conversation.id);
      io.to(peerId).emit("call:ended", { conversationId: conversation.id, fromUserId: socket.user.id, callStatus: "no_answer" });
      io.to(socket.user.id).emit("call:ended", { conversationId: conversation.id, fromUserId: peerId, callStatus: "no_answer" });
      sendFcmEventToUsers(
        [peerId, socket.user.id],
        {
          type: "call_ended",
          conversationId: conversation.id,
          senderId: socket.user.id,
          senderName: callerName,
          callStatus: "no_answer",
          timestamp: String(Date.now())
        },
        {
          conversationId: conversation.id,
          respectMute: false,
          ttlMs: 45000,
          webPushPayload: {
            title: "Missed call",
            body: `Missed call from ${callerName}`,
            icon: "/icons/calculator-192.png",
            tag: `missed_${conversation.id}`,
            data: { conversationId: conversation.id }
          }
        }
      ).catch(() => {});
    }, clampedTimeout * 1000);
    activeCallTimeouts.set(conversation.id, timeoutHandle);

    io.to(peerId).emit("call:incoming", {
      conversationId: conversation.id,
      fromUserId: socket.user.id,
      fromName: callerName,
      callType: normalizedCallType
    });
    sendFcmEventToUsers(
      [peerId],
      {
        type: "call_incoming",
        conversationId: conversation.id,
        senderId: socket.user.id,
        senderName: callerName,
        callType: normalizedCallType,
        title: normalizedCallType === "video" ? "Incoming video call" : "Incoming voice call",
        body: `${callerName} is calling`,
        timestamp: String(Date.now())
      },
      {
        conversationId: conversation.id,
        respectMute: false,
        ttlMs: 45000,
        webPushPayload: {
          title: normalizedCallType === "video" ? "Incoming video call" : "Incoming voice call",
          body: `${callerName} is calling`,
          icon: "/icons/calculator-192.png",
          tag: `call_${conversation.id}`,
          data: {
            conversationId: conversation.id,
            incomingCall: true,
            fromUserId: socket.user.id,
            fromName: callerName,
            callType: normalizedCallType
          }
        }
      }
    ).catch(() => {});
  });

  socket.on("call:accept", ({ conversationId, targetUserId }) => {
    if (!socket.user || !targetUserId) return;
    if (activeCallTimeouts.has(conversationId)) {
      clearTimeout(activeCallTimeouts.get(conversationId));
      activeCallTimeouts.delete(conversationId);
    }
    activeCallSessions.delete(conversationId);
    const conversation = db.conversations.find((item) => item.id === conversationId && !item.groupId && item.participants.includes(socket.user.id) && item.participants.includes(targetUserId));
    if (!conversation) return;
    io.to(targetUserId).emit("call:accepted", { conversationId, fromUserId: socket.user.id });
    sendFcmEventToUsers(
      [socket.user.id],
      {
        type: "call_ended",
        conversationId,
        senderId: targetUserId,
        callStatus: "accepted",
        timestamp: String(Date.now())
      },
      { conversationId, respectMute: false, ttlMs: 45000 }
    ).catch(() => {});
  });

  socket.on("call:reject", ({ conversationId, targetUserId }) => {
    if (!socket.user || !targetUserId) return;
    if (activeCallTimeouts.has(conversationId)) {
      clearTimeout(activeCallTimeouts.get(conversationId));
      activeCallTimeouts.delete(conversationId);
    }
    activeCallSessions.delete(conversationId);
    io.to(targetUserId).emit("call:rejected", { conversationId, fromUserId: socket.user.id });
    sendFcmEventToUsers(
      [targetUserId, socket.user.id],
      {
        type: "call_ended",
        conversationId,
        senderId: socket.user.id,
        senderName: socket.user.displayName || socket.user.userId || "User",
        callStatus: "rejected",
        timestamp: String(Date.now())
      },
      { conversationId, respectMute: false, ttlMs: 60000 }
    ).catch(() => {});
  });

  socket.on("call:end", ({ conversationId, targetUserId, callStatus }) => {
    if (!socket.user || !targetUserId) return;
    if (activeCallTimeouts.has(conversationId)) {
      clearTimeout(activeCallTimeouts.get(conversationId));
      activeCallTimeouts.delete(conversationId);
    }
    activeCallSessions.delete(conversationId);
    const status = ["missed", "no_answer", "cancelled"].includes(callStatus) ? callStatus : "completed";
    io.to(targetUserId).emit("call:ended", { conversationId, fromUserId: socket.user.id, callStatus: status });
    const senderLabel = socket.user.displayName || socket.user.userId || "User";
    const missedWebPush = ["missed", "no_answer", "cancelled"].includes(status)
      ? {
          title: "Missed call",
          body: `Missed call from ${senderLabel}`,
          icon: "/icons/calculator-192.png",
          tag: `missed_${conversationId}`,
          data: { conversationId }
        }
      : null;
    sendFcmEventToUsers(
      [targetUserId],
      {
        type: "call_ended",
        conversationId,
        senderId: socket.user.id,
        senderName: senderLabel,
        callStatus: status,
        timestamp: String(Date.now())
      },
      {
        conversationId,
        respectMute: false,
        ttlMs: 60000,
        webPushPayload: missedWebPush
      }
    ).catch(() => {});
  });

  socket.on("call:signal", ({ conversationId, targetUserId, signal }) => {
    if (!socket.user || !targetUserId || !signal) return;
    const conversation = db.conversations.find((item) => item.id === conversationId && !item.groupId && item.participants.includes(socket.user.id) && item.participants.includes(targetUserId));
    if (!conversation) return;
    io.to(targetUserId).emit("call:signal", { conversationId, fromUserId: socket.user.id, signal });
  });

  socket.on("admin:join", () => {
    if (socket.role === "admin") socket.join("admins");
  });

  socket.on("disconnect", () => {
    if (socket.user) {
      const fullyOffline = markUserOffline(socket.user.id, socket.id);
      if (fullyOffline) {
        clearActiveChatView(socket.user.id);
        socket.user.lastSeenAt = new Date().toISOString();
        saveDb();
        for (const [convId, session] of activeCallSessions.entries()) {
          if (session.callerId === socket.user.id || session.recipientId === socket.user.id) {
            activeCallSessions.delete(convId);
            activeCallTimeouts.delete(convId);
          }
        }
      }
      io.emit("presence", presencePayload());
    }
  });
});

process.on("SIGINT", () => {
  scheduledMessageService.stopWorker();
  flushDbSyncForShutdown();
  process.exit(0);
});
process.on("SIGTERM", () => {
  scheduledMessageService.stopWorker();
  flushDbSyncForShutdown();
  process.exit(0);
});

server.listen(PORT, () => {
  console.log(`Business chat running at http://localhost:${PORT}`);
  console.log(`Hidden admin entry: http://localhost:${PORT}${ADMIN_ENTRY}`);
  startSelfPing();
});
