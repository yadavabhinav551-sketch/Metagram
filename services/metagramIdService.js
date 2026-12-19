import fs from "node:fs";
import path from "node:path";

const DEFAULT_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const RESERVED_HANDLES = new Set([
  "admin",
  "administrator",
  "metagram",
  "support",
  "help",
  "system",
  "official",
  "security",
  "ai",
  "velona",
  "bot",
  "root",
  "null",
  "undefined",
  "api",
  "login",
  "signup",
  "profile",
  "settings",
  "id",
  "calls",
  "updates",
  "communities",
  "status"
]);

export function normalizeMetagramId(value = "") {
  return String(value || "").trim().replace(/^@+/, "").toLowerCase();
}

export function validateMetagramId(value = "") {
  const handle = normalizeMetagramId(value);
  if (handle.length < 3 || handle.length > 30) {
    return { error: "Metagram ID must be between 3 and 30 characters." };
  }
  if (!/^[a-z0-9._]+$/.test(handle)) {
    return { error: "Metagram ID can only use lowercase letters, numbers, dots (.), and underscores (_)." };
  }
  if (handle.startsWith(".") || handle.endsWith(".") || handle.includes("..")) {
    return { error: "Metagram ID cannot start or end with a dot or contain consecutive dots." };
  }
  if (RESERVED_HANDLES.has(handle)) {
    return { error: "This Metagram ID is reserved. Please choose another." };
  }
  return { handle };
}

export function createMetagramIdService({
  getMongoDb = () => null,
  dataDir = null,
  getUsers = () => [],
  findUserById = () => null,
  isUserBlockedBetween = () => false,
  isUserOnline = () => false,
  persistUserHandleChange = () => {},
  cooldownMs = Number(process.env.METAGRAM_ID_COOLDOWN_MS || DEFAULT_COOLDOWN_MS),
  nowFn = () => Date.now()
} = {}) {
  let collection = null;
  let memoryMap = new Map(); // handle -> { handle, userId, updatedAt }
  const filePath = dataDir ? path.join(dataDir, "metagram_ids.json") : null;

  function loadLocal() {
    const map = new Map();
    if (!filePath || !fs.existsSync(filePath)) return map;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (entry?.handle && entry?.userId) {
            map.set(normalizeMetagramId(entry.handle), entry);
          }
        }
      }
    } catch {
      return map;
    }
    return map;
  }

  function saveLocal() {
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify([...memoryMap.values()], null, 2));
  }

  async function init() {
    const mongoDb = getMongoDb();
    const users = getUsers().filter((u) => u && !u.deleted && u.userId);
    const nowIso = new Date(nowFn()).toISOString();

    if (mongoDb) {
      collection = mongoDb.collection("metagram_ids");
      await collection.createIndex({ handle: 1 }, { unique: true });
      await collection.createIndex({ userId: 1 });
      for (const user of users) {
        const handle = normalizeMetagramId(user.userId);
        if (!handle) continue;
        try {
          await collection.updateOne(
            { handle },
            { $setOnInsert: { handle, userId: user.id, updatedAt: nowIso } },
            { upsert: true }
          );
        } catch {
          // Ignore duplicate race during idempotent backfill
        }
      }
    } else {
      memoryMap = loadLocal();
      let changed = false;
      for (const user of users) {
        const handle = normalizeMetagramId(user.userId);
        if (!handle || memoryMap.has(handle)) continue;
        memoryMap.set(handle, { handle, userId: user.id, updatedAt: nowIso });
        changed = true;
      }
      if (changed) saveLocal();
    }
  }

  async function isHandleAvailable(handle, excludeUserId = null) {
    const clean = normalizeMetagramId(handle);
    if (RESERVED_HANDLES.has(clean)) return false;

    const existingInUsers = getUsers().some(
      (u) => u && u.id !== excludeUserId && !u.deleted && normalizeMetagramId(u.userId) === clean
    );
    if (existingInUsers) return false;

    if (collection) {
      const doc = await collection.findOne({ handle: clean }, { projection: { _id: 0, userId: 1 } });
      return !doc || doc.userId === excludeUserId;
    }
    const existing = memoryMap.get(clean);
    return !existing || existing.userId === excludeUserId;
  }

  async function suggestHandles(baseHandle, excludeUserId = null) {
    const base = normalizeMetagramId(baseHandle).replace(/[^a-z0-9_]/g, "").slice(0, 22) || "user";
    const candidates = [
      `${base}_1`,
      `${base}_2`,
      `${base}_official`,
      `${base}.${Math.floor(10 + Math.random() * 89)}`,
      `${base}_${Math.floor(100 + Math.random() * 899)}`
    ];
    const suggestions = [];
    for (const candidate of candidates) {
      const valid = validateMetagramId(candidate);
      if (valid.error) continue;
      if (await isHandleAvailable(valid.handle, excludeUserId)) {
        suggestions.push(valid.handle);
      }
      if (suggestions.length >= 3) break;
    }
    return suggestions;
  }

  async function checkAvailability(rawHandle, excludeUserId = null) {
    const validated = validateMetagramId(rawHandle);
    if (validated.error) {
      return { valid: false, available: false, handle: normalizeMetagramId(rawHandle), error: validated.error, suggestions: [] };
    }
    const available = await isHandleAvailable(validated.handle, excludeUserId);
    const suggestions = available ? [] : await suggestHandles(validated.handle, excludeUserId);
    return {
      valid: true,
      available,
      handle: validated.handle,
      suggestions
    };
  }

  function getCooldownInfo(user) {
    if (!user?.metagramIdChangedAt || cooldownMs <= 0) {
      return { canChange: true, nextChangeAt: null };
    }
    const lastMs = Date.parse(user.metagramIdChangedAt);
    if (!Number.isFinite(lastMs)) return { canChange: true, nextChangeAt: null };
    const nextMs = lastMs + cooldownMs;
    const canChange = nowFn() >= nextMs;
    return {
      canChange,
      nextChangeAt: canChange ? null : new Date(nextMs).toISOString()
    };
  }

  async function changeHandle(user, rawHandle) {
    if (!user) return { ok: false, status: 401, error: "Unauthorized." };
    const validated = validateMetagramId(rawHandle);
    if (validated.error) return { ok: false, status: 400, error: validated.error };

    const currentHandle = normalizeMetagramId(user.userId);
    if (validated.handle === currentHandle) {
      return { ok: true, handle: currentHandle, unchanged: true, nextChangeAt: getCooldownInfo(user).nextChangeAt };
    }

    const cooldown = getCooldownInfo(user);
    if (!cooldown.canChange) {
      const dateText = new Date(cooldown.nextChangeAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });
      return {
        ok: false,
        status: 429,
        nextChangeAt: cooldown.nextChangeAt,
        error: `You can change your Metagram ID again on ${dateText}.`
      };
    }

    if (!(await isHandleAvailable(validated.handle, user.id))) {
      const suggestions = await suggestHandles(validated.handle, user.id);
      return {
        ok: false,
        status: 409,
        suggestions,
        error: "This Metagram ID is already taken."
      };
    }

    const nowIso = new Date(nowFn()).toISOString();
    if (collection) {
      try {
        await collection.insertOne({ handle: validated.handle, userId: user.id, updatedAt: nowIso });
      } catch (err) {
        if (err?.code === 11000) {
          const suggestions = await suggestHandles(validated.handle, user.id);
          return { ok: false, status: 409, suggestions, error: "This Metagram ID is already taken." };
        }
        throw err;
      }
      if (currentHandle && currentHandle !== validated.handle) {
        await collection.deleteOne({ handle: currentHandle, userId: user.id });
      }
    } else {
      const taken = memoryMap.get(validated.handle);
      if (taken && taken.userId !== user.id) {
        const suggestions = await suggestHandles(validated.handle, user.id);
        return { ok: false, status: 409, suggestions, error: "This Metagram ID is already taken." };
      }
      if (currentHandle && currentHandle !== validated.handle) {
        const prev = memoryMap.get(currentHandle);
        if (prev?.userId === user.id) memoryMap.delete(currentHandle);
      }
      memoryMap.set(validated.handle, { handle: validated.handle, userId: user.id, updatedAt: nowIso });
      saveLocal();
    }

    persistUserHandleChange(user, validated.handle, nowIso);
    const nextChangeAt = cooldownMs > 0 ? new Date(nowFn() + cooldownMs).toISOString() : null;
    return { ok: true, handle: validated.handle, nextChangeAt };
  }

  // Privacy-safe discovery profile: NEVER returns mobile, email, tokens, or secrets.
  function safeDiscoveryProfile(targetUser) {
    return {
      id: targetUser.id,
      userId: targetUser.userId,
      metagramId: `@${normalizeMetagramId(targetUser.userId)}`,
      displayName: targetUser.displayName || targetUser.userId,
      avatarUrl: targetUser.avatarUrl || "",
      statusText: targetUser.statusText || "",
      online: Boolean(isUserOnline(targetUser.id))
    };
  }

  async function lookupByHandle(rawHandle, requesterUser) {
    const validated = validateMetagramId(rawHandle);
    if (validated.error) {
      return { ok: false, status: 400, error: "Invalid Metagram ID." };
    }

    let ownerId = null;
    if (collection) {
      const doc = await collection.findOne({ handle: validated.handle }, { projection: { _id: 0, userId: 1 } });
      ownerId = doc?.userId || null;
    } else {
      ownerId = memoryMap.get(validated.handle)?.userId || null;
    }

    let targetUser = ownerId ? findUserById(ownerId) : null;
    if (!targetUser) {
      targetUser = getUsers().find((u) => u && !u.deleted && normalizeMetagramId(u.userId) === validated.handle) || null;
    }
    if (!targetUser || targetUser.deleted || targetUser.blocked || targetUser.suspended) {
      return { ok: false, status: 404, error: "Metagram user not found." };
    }
    if (requesterUser && targetUser.id !== requesterUser.id && isUserBlockedBetween(requesterUser.id, targetUser.id)) {
      return { ok: false, status: 404, error: "Metagram user not found." };
    }

    return {
      ok: true,
      isSelf: Boolean(requesterUser && requesterUser.id === targetUser.id),
      profile: safeDiscoveryProfile(targetUser)
    };
  }

  return {
    init,
    checkAvailability,
    changeHandle,
    lookupByHandle,
    getCooldownInfo,
    safeDiscoveryProfile
  };
}
