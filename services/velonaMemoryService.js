import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const MEMORY_CATEGORIES = Object.freeze([
  { id: "profile", label: "Personal profile" },
  { id: "communication_style", label: "Communication style" },
  { id: "interests", label: "Interests" },
  { id: "projects_goals", label: "Projects and goals" },
  { id: "preferences", label: "User-provided preferences" },
  { id: "conversation_facts", label: "Approved conversation facts" },
  { id: "conversation_summaries", label: "Conversation summaries" }
]);

const ALLOWED_CATEGORY_IDS = new Set(MEMORY_CATEGORIES.map((c) => c.id));
const MAX_MEMORIES_PER_USER = 150;
const MAX_MEMORY_TITLE_CHARS = 80;
const MAX_MEMORY_CONTENT_CHARS = 600;
const MAX_MEMORY_INJECT_CHARS = 1800;
const MAX_SUMMARIES_PER_USER = 40;
const MAX_SUMMARY_CHARS = 800;
const MAX_SUMMARY_INJECT_CHARS = 1500;

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "what", "when", "where",
  "which", "your", "about", "into", "just", "like", "also", "then", "than", "them", "they",
  "will", "would", "could", "should", "been", "being", "some", "more", "very", "here", "there",
  "hai", "hain", "kya", "mein", "nahi", "kar", "karo", "mera", "meri", "mere", "aur", "bhi",
  "tha", "thi", "the", "ho", "raha", "rahi", "please", "tell", "give", "make", "help"
]);

function defaultSanitize(input = "") {
  let text = String(input || "");
  text = text.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
  text = text.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\b/g, "[REDACTED_TOKEN]");
  text = text.replace(/\b(key_[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{16,})\b/g, "[REDACTED_KEY]");
  text = text.replace(/\b(password|passwd|secret|token|otp|pin)\s*[:=]\s*["']?[^\s"',;]{3,}["']?/gi, "$1: [REDACTED]");
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]");
  text = text.replace(/(?<!\w)(?:\+?\d[\d\s\-()]{8,}\d)(?!\w)/g, (match) => {
    const digits = match.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15 ? "[REDACTED_PHONE]" : match;
  });
  return text.trim();
}

function tokenize(text = "") {
  const tokens = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function scoreOverlap(queryTokens, text) {
  if (!queryTokens.size) return 0;
  const docTokens = tokenize(text);
  let hits = 0;
  for (const tok of queryTokens) {
    if (docTokens.has(tok)) hits += 1;
  }
  return hits;
}

export function normalizeMemoryCategory(category) {
  const value = String(category || "").trim().toLowerCase();
  return ALLOWED_CATEGORY_IDS.has(value) ? value : null;
}

export function createVelonaMemoryService({
  getMongoDb = () => null,
  dataDir = null,
  sanitizeText = defaultSanitize,
  isGloballyEnabled = () => true,
  nowFn = () => Date.now()
} = {}) {
  let memoriesCol = null;
  let settingsCol = null;
  let summariesCol = null;

  let localMemories = [];
  let localSettings = [];
  let localSummaries = [];

  const memoriesFile = dataDir ? path.join(dataDir, "ai_memories.json") : null;
  const settingsFile = dataDir ? path.join(dataDir, "ai_user_settings.json") : null;
  const summariesFile = dataDir ? path.join(dataDir, "ai_chat_summaries.json") : null;

  function loadJsonArray(filePath) {
    if (!filePath || !fs.existsSync(filePath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveJsonArray(filePath, data) {
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  function sanitizeSingleLine(value, maxLen) {
    return sanitizeText(String(value || "").replace(/[\r\n\t]+/g, " ").trim()).slice(0, maxLen).trim();
  }

  function sanitizeContent(value, maxLen) {
    return sanitizeText(String(value || "").trim()).slice(0, maxLen).trim();
  }

  function globallyDisabledError() {
    return {
      ok: false,
      status: 503,
      code: "AI_GLOBALLY_DISABLED",
      error: "Velona AI is temporarily unavailable."
    };
  }

  function formatMemory(doc) {
    if (!doc) return null;
    return {
      id: doc.id,
      userId: doc.userId,
      category: doc.category,
      title: doc.title || "",
      content: doc.content || "",
      sourceType: doc.sourceType || "manual",
      sourceConversationId: doc.sourceConversationId || null,
      approvedByUser: Boolean(doc.approvedByUser),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt
    };
  }

  function formatSettings(userId, doc = null) {
    return {
      userId,
      memoryEnabled: doc ? doc.memoryEnabled !== false : true,
      autoSuggestMemories: doc ? Boolean(doc.autoSuggestMemories) : true,
      updatedAt: doc?.updatedAt || null
    };
  }

  async function init() {
    const mongoDb = getMongoDb();
    if (mongoDb) {
      memoriesCol = mongoDb.collection("ai_memories");
      settingsCol = mongoDb.collection("ai_user_settings");
      summariesCol = mongoDb.collection("ai_chat_summaries");
      await Promise.all([
        memoriesCol.createIndex({ id: 1 }, { unique: true }),
        memoriesCol.createIndex({ userId: 1, category: 1, updatedAt: -1 }),
        settingsCol.createIndex({ userId: 1 }, { unique: true }),
        summariesCol.createIndex({ id: 1 }, { unique: true }),
        summariesCol.createIndex({ userId: 1, conversationId: 1 }, { unique: true }),
        summariesCol.createIndex({ userId: 1, updatedAt: -1 })
      ]);
    } else {
      localMemories = loadJsonArray(memoriesFile);
      localSettings = loadJsonArray(settingsFile);
      localSummaries = loadJsonArray(summariesFile);
    }
  }

  async function getUserSettings(userId) {
    const uid = String(userId || "").trim();
    if (!uid) return formatSettings("");
    if (settingsCol) {
      const doc = await settingsCol.findOne({ userId: uid }, { projection: { _id: 0 } });
      return formatSettings(uid, doc);
    }
    const found = localSettings.find((s) => s.userId === uid) || null;
    return formatSettings(uid, found);
  }

  async function updateUserSettings(userId, patch = {}) {
    if (!isGloballyEnabled()) return globallyDisabledError();
    const uid = String(userId || "").trim();
    if (!uid) return { ok: false, status: 401, code: "UNAUTHORIZED", error: "Authentication required." };

    const current = await getUserSettings(uid);
    const next = {
      userId: uid,
      memoryEnabled: typeof patch.memoryEnabled === "boolean" ? patch.memoryEnabled : current.memoryEnabled,
      autoSuggestMemories: typeof patch.autoSuggestMemories === "boolean" ? patch.autoSuggestMemories : current.autoSuggestMemories,
      updatedAt: new Date(nowFn()).toISOString()
    };

    if (settingsCol) {
      await settingsCol.updateOne({ userId: uid }, { $set: next }, { upsert: true });
    } else {
      const idx = localSettings.findIndex((s) => s.userId === uid);
      if (idx >= 0) localSettings[idx] = next;
      else localSettings.push(next);
      saveJsonArray(settingsFile, localSettings);
    }
    return { ok: true, settings: formatSettings(uid, next) };
  }

  async function countMemories(userId) {
    if (memoriesCol) {
      return memoriesCol.countDocuments({ userId });
    }
    return localMemories.filter((m) => m.userId === userId).length;
  }

  async function listMemories(userId, { category = null } = {}) {
    const uid = String(userId || "").trim();
    if (!uid) return [];
    const normalizedCat = category ? normalizeMemoryCategory(category) : null;
    if (category && !normalizedCat) return [];

    if (memoriesCol) {
      const filter = normalizedCat ? { userId: uid, category: normalizedCat } : { userId: uid };
      const docs = await memoriesCol
        .find(filter, { projection: { _id: 0 } })
        .sort({ updatedAt: -1 })
        .limit(MAX_MEMORIES_PER_USER)
        .toArray();
      return docs.map(formatMemory);
    }

    return localMemories
      .filter((m) => m.userId === uid && (!normalizedCat || m.category === normalizedCat))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, MAX_MEMORIES_PER_USER)
      .map(formatMemory);
  }

  async function getMemory(userId, memoryId) {
    const uid = String(userId || "").trim();
    const id = String(memoryId || "").trim();
    if (!uid || !id) return null;
    if (memoriesCol) {
      const doc = await memoriesCol.findOne({ id, userId: uid }, { projection: { _id: 0 } });
      return formatMemory(doc);
    }
    const found = localMemories.find((m) => m.id === id && m.userId === uid) || null;
    return formatMemory(found);
  }

  async function createMemory(userId, {
    category,
    title = "",
    content,
    sourceType = "manual",
    sourceConversationId = null,
    approvedByUser = true
  } = {}) {
    if (!isGloballyEnabled()) return globallyDisabledError();
    const uid = String(userId || "").trim();
    if (!uid) return { ok: false, status: 401, code: "UNAUTHORIZED", error: "Authentication required." };

    const normalizedCat = normalizeMemoryCategory(category);
    if (!normalizedCat) {
      return { ok: false, status: 400, code: "INVALID_CATEGORY", error: "Choose a valid memory category." };
    }
    const cleanContent = sanitizeContent(content, MAX_MEMORY_CONTENT_CHARS);
    if (!cleanContent || cleanContent.length < 2) {
      return { ok: false, status: 400, code: "EMPTY_CONTENT", error: "Memory content must be at least 2 characters." };
    }
    const cleanTitle = sanitizeSingleLine(title, MAX_MEMORY_TITLE_CHARS);

    const existingCount = await countMemories(uid);
    if (existingCount >= MAX_MEMORIES_PER_USER) {
      return {
        ok: false,
        status: 400,
        code: "MEMORY_LIMIT_REACHED",
        error: `Memory limit reached (${MAX_MEMORIES_PER_USER} items). Please delete old memories first.`
      };
    }

    const allowedSources = new Set(["manual", "chat_summary", "suggested_approved"]);
    const safeSource = allowedSources.has(sourceType) ? sourceType : "manual";
    const nowIso = new Date(nowFn()).toISOString();
    const entry = {
      id: `mem_${crypto.randomUUID()}`,
      userId: uid,
      category: normalizedCat,
      title: cleanTitle,
      content: cleanContent,
      sourceType: safeSource,
      sourceConversationId: sourceConversationId ? String(sourceConversationId).trim().slice(0, 120) : null,
      approvedByUser: Boolean(approvedByUser),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    if (memoriesCol) {
      await memoriesCol.insertOne({ ...entry });
    } else {
      localMemories.unshift(entry);
      saveJsonArray(memoriesFile, localMemories);
    }
    return { ok: true, memory: formatMemory(entry) };
  }

  async function updateMemory(userId, memoryId, patch = {}) {
    if (!isGloballyEnabled()) return globallyDisabledError();
    const uid = String(userId || "").trim();
    const id = String(memoryId || "").trim();
    if (!uid || !id) return { ok: false, status: 404, code: "NOT_FOUND", error: "Memory not found." };

    const existing = await getMemory(uid, id);
    if (!existing) return { ok: false, status: 404, code: "NOT_FOUND", error: "Memory not found." };

    let nextCategory = existing.category;
    if (patch.category !== undefined) {
      const normalized = normalizeMemoryCategory(patch.category);
      if (!normalized) {
        return { ok: false, status: 400, code: "INVALID_CATEGORY", error: "Choose a valid memory category." };
      }
      nextCategory = normalized;
    }

    const nextTitle = patch.title !== undefined
      ? sanitizeSingleLine(patch.title, MAX_MEMORY_TITLE_CHARS)
      : existing.title;

    const nextContent = patch.content !== undefined
      ? sanitizeContent(patch.content, MAX_MEMORY_CONTENT_CHARS)
      : existing.content;

    if (!nextContent || nextContent.length < 2) {
      return { ok: false, status: 400, code: "EMPTY_CONTENT", error: "Memory content must be at least 2 characters." };
    }

    const updatedAt = new Date(nowFn()).toISOString();
    const updates = {
      category: nextCategory,
      title: nextTitle,
      content: nextContent,
      updatedAt
    };

    if (memoriesCol) {
      await memoriesCol.updateOne({ id, userId: uid }, { $set: updates });
    } else {
      const idx = localMemories.findIndex((m) => m.id === id && m.userId === uid);
      if (idx >= 0) {
        localMemories[idx] = { ...localMemories[idx], ...updates };
        saveJsonArray(memoriesFile, localMemories);
      }
    }
    return { ok: true, memory: formatMemory({ ...existing, ...updates }) };
  }

  // Privacy exception: allowed even when Admin global AI is OFF.
  async function deleteMemory(userId, memoryId) {
    const uid = String(userId || "").trim();
    const id = String(memoryId || "").trim();
    if (!uid || !id) return false;
    if (memoriesCol) {
      const result = await memoriesCol.deleteOne({ id, userId: uid });
      return result.deletedCount > 0;
    }
    const before = localMemories.length;
    localMemories = localMemories.filter((m) => !(m.id === id && m.userId === uid));
    if (localMemories.length !== before) {
      saveJsonArray(memoriesFile, localMemories);
      return true;
    }
    return false;
  }

  async function retrieveRelevantMemories(userId, query = "", { maxChars = MAX_MEMORY_INJECT_CHARS, limit = 12 } = {}) {
    const all = await listMemories(userId);
    if (!all.length) return [];

    const queryTokens = tokenize(query);
    const categoryWeight = {
      profile: 3.0,
      communication_style: 3.0,
      preferences: 2.5,
      projects_goals: 1.5,
      interests: 1.2,
      conversation_facts: 1.0,
      conversation_summaries: 1.0
    };

    const nowMs = nowFn();
    const ranked = all.map((m) => {
      const overlap = scoreOverlap(queryTokens, `${m.title} ${m.content}`);
      const ageDays = Math.max(0, (nowMs - Date.parse(m.updatedAt || m.createdAt || 0)) / (1000 * 60 * 60 * 24));
      const recencyBoost = Math.max(0, 1.5 - ageDays / 30);
      const score = (overlap * 4) + (categoryWeight[m.category] || 1) + recencyBoost;
      return { memory: m, score };
    });

    ranked.sort((a, b) => b.score - a.score);

    const selected = [];
    let usedChars = 0;
    for (const item of ranked) {
      if (selected.length >= limit) break;
      const lineLen = (item.memory.title?.length || 0) + item.memory.content.length + item.memory.category.length + 12;
      if (selected.length > 0 && usedChars + lineLen > maxChars) continue;
      selected.push(item.memory);
      usedChars += lineLen;
    }
    return selected;
  }

  async function upsertChatSummary(userId, { conversationId, title = "", summary = "" } = {}) {
    if (!isGloballyEnabled()) return globallyDisabledError();
    const uid = String(userId || "").trim();
    const convId = String(conversationId || "").trim();
    if (!uid || !convId) {
      return { ok: false, status: 400, code: "INVALID_INPUT", error: "Conversation is required." };
    }
    const cleanSummary = sanitizeContent(summary, MAX_SUMMARY_CHARS);
    if (!cleanSummary) {
      return { ok: false, status: 400, code: "EMPTY_SUMMARY", error: "Summary is empty." };
    }
    const cleanTitle = sanitizeSingleLine(title, MAX_MEMORY_TITLE_CHARS);
    const nowIso = new Date(nowFn()).toISOString();

    if (summariesCol) {
      const existing = await summariesCol.findOne({ userId: uid, conversationId: convId });
      if (existing) {
        await summariesCol.updateOne(
          { userId: uid, conversationId: convId },
          { $set: { title: cleanTitle, summary: cleanSummary, updatedAt: nowIso } }
        );
        return { ok: true, summary: { ...existing, title: cleanTitle, summary: cleanSummary, updatedAt: nowIso } };
      }
      const count = await summariesCol.countDocuments({ userId: uid });
      if (count >= MAX_SUMMARIES_PER_USER) {
        const oldest = await summariesCol.find({ userId: uid }).sort({ updatedAt: 1 }).limit(count - MAX_SUMMARIES_PER_USER + 1).toArray();
        if (oldest.length) {
          await summariesCol.deleteMany({ id: { $in: oldest.map((o) => o.id) }, userId: uid });
        }
      }
      const doc = {
        id: `sum_${crypto.randomUUID()}`,
        userId: uid,
        conversationId: convId,
        title: cleanTitle,
        summary: cleanSummary,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await summariesCol.insertOne({ ...doc });
      return { ok: true, summary: doc };
    }

    const idx = localSummaries.findIndex((s) => s.userId === uid && s.conversationId === convId);
    if (idx >= 0) {
      localSummaries[idx] = { ...localSummaries[idx], title: cleanTitle, summary: cleanSummary, updatedAt: nowIso };
      saveJsonArray(summariesFile, localSummaries);
      return { ok: true, summary: localSummaries[idx] };
    }
    const doc = {
      id: `sum_${crypto.randomUUID()}`,
      userId: uid,
      conversationId: convId,
      title: cleanTitle,
      summary: cleanSummary,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    localSummaries.unshift(doc);
    // Bound per-user summaries
    const userItems = localSummaries.filter((s) => s.userId === uid).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    if (userItems.length > MAX_SUMMARIES_PER_USER) {
      const dropIds = new Set(userItems.slice(MAX_SUMMARIES_PER_USER).map((x) => x.id));
      localSummaries = localSummaries.filter((s) => !(s.userId === uid && dropIds.has(s.id)));
    }
    saveJsonArray(summariesFile, localSummaries);
    return { ok: true, summary: doc };
  }

  async function retrieveRelevantChatSummaries(userId, { allowedConversationIds = [], query = "", maxChars = MAX_SUMMARY_INJECT_CHARS, limit = 3 } = {}) {
    const uid = String(userId || "").trim();
    const allowedSet = new Set((allowedConversationIds || []).map((id) => String(id)));
    if (!uid || !allowedSet.size) return [];

    let docs = [];
    if (summariesCol) {
      docs = await summariesCol
        .find({ userId: uid, conversationId: { $in: [...allowedSet] } }, { projection: { _id: 0 } })
        .sort({ updatedAt: -1 })
        .limit(20)
        .toArray();
    } else {
      docs = localSummaries
        .filter((s) => s.userId === uid && allowedSet.has(s.conversationId))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .slice(0, 20);
    }
    if (!docs.length) return [];

    const queryTokens = tokenize(query);
    const ranked = docs.map((s) => ({
      item: s,
      score: scoreOverlap(queryTokens, `${s.title} ${s.summary}`) * 3 + 1
    }));
    ranked.sort((a, b) => b.score - a.score || String(b.item.updatedAt).localeCompare(String(a.item.updatedAt)));

    const selected = [];
    let usedChars = 0;
    for (const r of ranked) {
      if (selected.length >= limit) break;
      const len = (r.item.title?.length || 0) + (r.item.summary?.length || 0) + 12;
      if (selected.length > 0 && usedChars + len > maxChars) continue;
      selected.push({
        conversationId: r.item.conversationId,
        title: r.item.title || "Authorized chat",
        summary: r.item.summary,
        updatedAt: r.item.updatedAt
      });
      usedChars += len;
    }
    return selected;
  }

  async function deleteChatSummary(userId, conversationId) {
    const uid = String(userId || "").trim();
    const convId = String(conversationId || "").trim();
    if (!uid || !convId) return false;
    if (summariesCol) {
      const res = await summariesCol.deleteOne({ userId: uid, conversationId: convId });
      return res.deletedCount > 0;
    }
    const before = localSummaries.length;
    localSummaries = localSummaries.filter((s) => !(s.userId === uid && s.conversationId === convId));
    if (localSummaries.length !== before) {
      saveJsonArray(summariesFile, localSummaries);
      return true;
    }
    return false;
  }

  return {
    init,
    getCategories: () => MEMORY_CATEGORIES,
    getUserSettings,
    updateUserSettings,
    listMemories,
    getMemory,
    createMemory,
    updateMemory,
    deleteMemory,
    retrieveRelevantMemories,
    upsertChatSummary,
    retrieveRelevantChatSummaries,
    deleteChatSummary
  };
}
