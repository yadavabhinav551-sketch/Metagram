import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MAX_CONTEXT_CHARS = 12000;
const MAX_PROMPT_CHARS = 4000;
const MAX_SESSION_MESSAGES = 60;
const DEFAULT_TIMEOUT_MS = 45000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const ALLOWED_TASKS = new Set([
  "chat",
  "smart_reply",
  "write",
  "rewrite",
  "translate",
  "summarize",
  "extract",
  "understand_chat"
]);

const TASK_SYSTEM_PROMPTS = {
  chat: "You are Metagram AI, a helpful, concise, privacy-conscious assistant fluent in both English and Hindi (including Hinglish). Respond in the same language the user uses unless asked otherwise.",
  smart_reply: "Generate 3 short, natural, ready-to-send reply suggestions for the given message/conversation. Keep the same language (Hindi/Hinglish/English). Format as a clean numbered list (1., 2., 3.) with no extra preamble.",
  write: "Draft a clear, natural message based on the user's request. Match the requested tone and language (Hindi/Hinglish/English). Return the ready-to-send message clearly.",
  rewrite: "Rewrite the provided message to be clearer, more polished, and natural while preserving its original meaning and language (Hindi/Hinglish/English). Provide the improved message directly.",
  translate: "Translate the provided text accurately between Hindi and English (or the language requested by the user). Preserve tone and formatting. Return the translation clearly.",
  summarize: "Summarize the provided chat excerpt concisely in bullet points: main topic, key decisions, action items, and open questions. Match the user's language (Hindi/Hinglish/English).",
  extract: "Extract important structured details from the provided messages: dates/times, commitments/tasks, amounts, links, locations, and key facts. Do not invent facts not present in the messages.",
  understand_chat: "Explain the provided conversation clearly so the user can quickly catch up: context, participants' viewpoints, key turning points, and anything requiring a reply."
};

export function sanitizeTextForAi(input = "") {
  let text = String(input || "");
  // Redact JWTs / Bearer tokens
  text = text.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
  text = text.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\b/g, "[REDACTED_TOKEN]");
  // Redact common API key patterns
  text = text.replace(/\b(key_[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{16,})\b/g, "[REDACTED_KEY]");
  // Redact password-like assignments
  text = text.replace(/\b(password|passwd|secret|token|otp|pin)\s*[:=]\s*["']?[^\s"',;]{3,}["']?/gi, "$1: [REDACTED]");
  // Redact email addresses
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]");
  // Redact phone-like sequences (10+ digits with optional separators/country code)
  text = text.replace(/(?<!\w)(?:\+?\d[\d\s\-()]{8,}\d)(?!\w)/g, (match) => {
    const digits = match.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15 ? "[REDACTED_PHONE]" : match;
  });
  return text.trim();
}

export function getVelonaConfig(env = process.env) {
  const apiKey = String(env.VELONA_API_KEY || "").trim();
  const rawBaseUrl = String(env.VELONA_BASE_URL || "https://velona.in/v1").trim().replace(/\/+$/, "");
  const defaultModel = String(env.VELONA_DEFAULT_MODEL || "").trim();
  const fastModel = String(env.VELONA_FAST_MODEL || "").trim();
  const strongModel = String(env.VELONA_STRONG_MODEL || "").trim();
  const isNativeGateway = rawBaseUrl.endsWith("/gateway/v1");
  return {
    apiKey,
    baseUrl: rawBaseUrl,
    isNativeGateway,
    defaultModel,
    fastModel,
    strongModel,
    configured: Boolean(apiKey && (defaultModel || fastModel || strongModel))
  };
}

export function selectModelForTask(task, promptLength = 0, contextLength = 0, config = getVelonaConfig()) {
  const totalLen = Number(promptLength || 0) + Number(contextLength || 0);
  const fastTasks = new Set(["smart_reply", "rewrite", "translate"]);
  const strongTasks = new Set(["summarize", "extract", "understand_chat"]);

  if (fastTasks.has(task) && totalLen < 2500) {
    return config.fastModel || config.defaultModel || config.strongModel;
  }
  if (strongTasks.has(task) || totalLen >= 2500) {
    return config.strongModel || config.defaultModel || config.fastModel;
  }
  return config.defaultModel || config.fastModel || config.strongModel;
}

function buildTurns({ task, history, prompt, contextText, targetLanguage }) {
  const systemBase = TASK_SYSTEM_PROMPTS[task] || TASK_SYSTEM_PROMPTS.chat;
  const langNote = targetLanguage ? ` Target language: ${sanitizeTextForAi(targetLanguage).slice(0, 40)}.` : "";
  const privacyNote = " Only analyze the text provided by the user. Never claim access to other private chats.";
  const turns = [{ role: "system", content: systemBase + langNote + privacyNote }];

  for (const item of history.slice(-16)) {
    if (!item || !["user", "assistant"].includes(item.role)) continue;
    const content = sanitizeTextForAi(item.content).slice(0, 3000);
    if (content) turns.push({ role: item.role, content });
  }

  let userContent = sanitizeTextForAi(prompt).slice(0, MAX_PROMPT_CHARS);
  if (contextText) {
    const cleanContext = sanitizeTextForAi(contextText).slice(0, MAX_CONTEXT_CHARS);
    userContent = userContent
      ? `${userContent}\n\n---\nShared chat context:\n${cleanContext}`
      : `Shared chat context:\n${cleanContext}`;
  }
  turns.push({ role: "user", content: userContent });
  return turns;
}

function extractAssistantText(payload, isNativeGateway) {
  if (!payload || typeof payload !== "object") return "";
  if (isNativeGateway) {
    const out = payload?.data?.output;
    if (typeof out === "string") return out.trim();
    if (out && typeof out.text === "string") return out.text.trim();
    if (Array.isArray(out)) {
      return out.map((part) => (typeof part === "string" ? part : part?.text || "")).join("").trim();
    }
  }
  const choice = payload?.choices?.[0];
  if (typeof choice?.message?.content === "string") return choice.message.content.trim();
  if (Array.isArray(choice?.message?.content)) {
    return choice.message.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("").trim();
  }
  if (typeof payload?.output === "string") return payload.output.trim();
  return "";
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 1500;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(8000, Math.max(500, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) {
    return Math.min(8000, Math.max(500, dateMs - Date.now()));
  }
  return 1500;
}

export function createVelonaAiService({
  getMongoDb = () => null,
  dataDir = null,
  fetchImpl = globalThis.fetch,
  env = process.env,
  nowFn = () => Date.now()
} = {}) {
  let collection = null;
  let memorySessions = [];
  const filePath = dataDir ? path.join(dataDir, "ai_sessions.json") : null;
  const rateBuckets = new Map();

  function loadLocal() {
    if (!filePath || !fs.existsSync(filePath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocal() {
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(memorySessions, null, 2));
  }

  async function init() {
    const mongoDb = getMongoDb();
    if (mongoDb) {
      collection = mongoDb.collection("ai_sessions");
      await collection.createIndex({ userId: 1, updatedAt: -1 });
      await collection.createIndex({ id: 1 }, { unique: true });
    } else {
      memorySessions = loadLocal();
    }
  }

  function checkRateLimit(userId) {
    const now = nowFn();
    const bucket = (rateBuckets.get(userId) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (bucket.length >= RATE_LIMIT_MAX_REQUESTS) {
      const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - bucket[0])) / 1000));
      return { allowed: false, retryAfterSec };
    }
    bucket.push(now);
    rateBuckets.set(userId, bucket);
    return { allowed: true, retryAfterSec: 0 };
  }

  function sessionSummary(session) {
    return {
      id: session.id,
      title: session.title || "New AI chat",
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messageCount: Array.isArray(session.messages) ? session.messages.length : 0
    };
  }

  async function listSessions(userId) {
    if (collection) {
      const docs = await collection
        .find({ userId }, { projection: { _id: 0 } })
        .sort({ updatedAt: -1 })
        .limit(50)
        .toArray();
      return docs.map(sessionSummary);
    }
    return memorySessions
      .filter((s) => s.userId === userId)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, 50)
      .map(sessionSummary);
  }

  async function getSession(userId, sessionId) {
    if (!sessionId) return null;
    if (collection) {
      return collection.findOne({ id: sessionId, userId }, { projection: { _id: 0 } });
    }
    return memorySessions.find((s) => s.id === sessionId && s.userId === userId) || null;
  }

  async function createSession(userId, title = "New AI chat") {
    const nowIso = new Date(nowFn()).toISOString();
    const session = {
      id: `ai_${crypto.randomUUID()}`,
      userId,
      title: String(title || "New AI chat").trim().slice(0, 80) || "New AI chat",
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso
    };
    if (collection) {
      await collection.insertOne({ ...session });
    } else {
      memorySessions.unshift(session);
      saveLocal();
    }
    return session;
  }

  async function deleteSession(userId, sessionId) {
    if (collection) {
      const result = await collection.deleteOne({ id: sessionId, userId });
      return result.deletedCount > 0;
    }
    const before = memorySessions.length;
    memorySessions = memorySessions.filter((s) => !(s.id === sessionId && s.userId === userId));
    if (memorySessions.length !== before) {
      saveLocal();
      return true;
    }
    return false;
  }

  async function persistSession(session) {
    if (session.messages.length > MAX_SESSION_MESSAGES) {
      session.messages = session.messages.slice(-MAX_SESSION_MESSAGES);
    }
    session.updatedAt = new Date(nowFn()).toISOString();
    if (collection) {
      await collection.updateOne(
        { id: session.id, userId: session.userId },
        {
          $set: {
            title: session.title,
            messages: session.messages,
            updatedAt: session.updatedAt
          }
        }
      );
    } else {
      const idx = memorySessions.findIndex((s) => s.id === session.id && s.userId === session.userId);
      if (idx >= 0) memorySessions[idx] = session;
      else memorySessions.unshift(session);
      saveLocal();
    }
  }

  async function callVelonaUpstream({ config, model, turns, maxTokens = 900, temperature = 0.5 }) {
    const endpoint = config.isNativeGateway
      ? `${config.baseUrl}/inference/run`
      : `${config.baseUrl}/chat/completions`;
    const body = config.isNativeGateway
      ? {
          model,
          turns,
          stream: false,
          config: { temperature, max_tokens: maxTokens },
          output: { format: "text" }
        }
      : {
          model,
          messages: turns,
          stream: false,
          temperature,
          max_tokens: maxTokens
        };

    const maxAttempts = 2;
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        clearTimeout(timer);

        const rawText = await response.text();
        let data = null;
        try {
          data = rawText ? JSON.parse(rawText) : null;
        } catch {
          data = null;
        }

        if (response.ok) {
          const text = extractAssistantText(data, config.isNativeGateway);
          if (!text) {
            return { ok: false, status: 502, code: "EMPTY_RESPONSE", error: "AI returned an empty response. Please try again." };
          }
          return { ok: true, text, model };
        }

        const errCode = String(data?.error?.code || "");
        if ((response.status === 429 || response.status === 503) && attempt < maxAttempts) {
          const waitMs = parseRetryAfterMs(response.headers?.get?.("retry-after"));
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        if (response.status === 401 || errCode === "INVALID_KEY") {
          return { ok: false, status: 502, code: "PROVIDER_AUTH_FAILED", error: "Velona AI authentication failed on the server." };
        }
        if (response.status === 402 || errCode === "INSUFFICIENT_CREDITS") {
          return { ok: false, status: 503, code: "INSUFFICIENT_CREDITS", error: "Velona AI account credits are exhausted." };
        }
        if (response.status === 429 || errCode === "RATE_LIMIT_EXCEEDED") {
          return { ok: false, status: 429, code: "RATE_LIMIT_EXCEEDED", error: "AI is temporarily busy. Please try again in a moment." };
        }
        if (response.status === 404 || errCode === "MODEL_NOT_AVAILABLE") {
          return { ok: false, status: 503, code: "MODEL_NOT_AVAILABLE", error: "Configured Velona AI model is unavailable. Check server env settings." };
        }
        if (response.status === 403 || errCode === "ACCOUNT_SUSPENDED") {
          return { ok: false, status: 503, code: "ACCOUNT_SUSPENDED", error: "Velona AI provider account is restricted." };
        }
        return { ok: false, status: 502, code: errCode || "UPSTREAM_ERROR", error: "Velona AI could not complete the request." };
      } catch (error) {
        clearTimeout(timer);
        lastError = error;
        const isAbort = error?.name === "AbortError";
        if (!isAbort && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        return {
          ok: false,
          status: isAbort ? 504 : 502,
          code: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
          error: isAbort
            ? "Velona AI timed out. Please try a shorter prompt."
            : "Could not reach Velona AI. Please try again."
        };
      }
    }
    return {
      ok: false,
      status: 502,
      code: "UPSTREAM_ERROR",
      error: lastError?.name === "AbortError" ? "Velona AI timed out." : "Velona AI request failed."
    };
  }

  function getPublicStatus() {
    const config = getVelonaConfig(env);
    return {
      configured: config.configured,
      provider: "Velona AI",
      autoModelRouting: true,
      tasks: [...ALLOWED_TASKS]
    };
  }

  async function chat({
    userId,
    sessionId = null,
    task = "chat",
    prompt = "",
    contextText = "",
    contextLabel = "",
    targetLanguage = "",
    consentAccepted = false
  }) {
    const config = getVelonaConfig(env);
    if (!config.configured) {
      return {
        ok: false,
        status: 503,
        code: "NOT_CONFIGURED",
        error: "Metagram AI is not configured yet. Set VELONA_API_KEY and VELONA_DEFAULT_MODEL on the server."
      };
    }

    const rate = checkRateLimit(userId);
    if (!rate.allowed) {
      return {
        ok: false,
        status: 429,
        code: "RATE_LIMITED",
        retryAfterSec: rate.retryAfterSec,
        error: `Too many AI requests. Please wait ${rate.retryAfterSec}s and try again.`
      };
    }

    const normalizedTask = ALLOWED_TASKS.has(task) ? task : "chat";
    const rawPrompt = String(prompt || "").trim();
    const rawContext = String(contextText || "").trim();

    if (!rawPrompt && !rawContext) {
      return { ok: false, status: 400, code: "EMPTY_INPUT", error: "Please enter a prompt or select messages to share." };
    }
    if (rawPrompt.length > MAX_PROMPT_CHARS) {
      return { ok: false, status: 400, code: "PROMPT_TOO_LONG", error: `Prompt must be ${MAX_PROMPT_CHARS} characters or fewer.` };
    }
    if (rawContext.length > MAX_CONTEXT_CHARS) {
      return { ok: false, status: 400, code: "CONTEXT_TOO_LONG", error: `Shared context must be ${MAX_CONTEXT_CHARS} characters or fewer.` };
    }
    if (rawContext && !consentAccepted) {
      return {
        ok: false,
        status: 400,
        code: "CONSENT_REQUIRED",
        error: "Please confirm permission before sharing selected chat messages with Velona AI."
      };
    }

    let session = sessionId ? await getSession(userId, sessionId) : null;
    if (!session) {
      const initialTitle = (rawPrompt || `${normalizedTask.replace(/_/g, " ")}`).slice(0, 48);
      session = await createSession(userId, initialTitle);
    }

    const selectedModel = selectModelForTask(normalizedTask, rawPrompt.length, rawContext.length, config);
    const turns = buildTurns({
      task: normalizedTask,
      history: session.messages || [],
      prompt: rawPrompt || `Please perform: ${normalizedTask.replace(/_/g, " ")}.`,
      contextText: rawContext,
      targetLanguage
    });

    const upstream = await callVelonaUpstream({
      config,
      model: selectedModel,
      turns
    });
    if (!upstream.ok) return upstream;

    const nowIso = new Date(nowFn()).toISOString();
    const cleanUserText = sanitizeTextForAi(rawPrompt || `[${normalizedTask.replace(/_/g, " ")}]`).slice(0, MAX_PROMPT_CHARS);
    const cleanLabel = contextLabel ? String(contextLabel).trim().slice(0, 120) : "";

    session.messages.push({
      id: `m_${crypto.randomUUID()}`,
      role: "user",
      task: normalizedTask,
      content: cleanUserText,
      sharedContextLabel: rawContext ? (cleanLabel || "Selected messages") : "",
      sharedContextIncluded: Boolean(rawContext),
      createdAt: nowIso
    });
    session.messages.push({
      id: `m_${crypto.randomUUID()}`,
      role: "assistant",
      task: normalizedTask,
      content: upstream.text,
      createdAt: nowIso
    });
    if (session.messages.length === 2 && session.title === "New AI chat") {
      session.title = cleanUserText.slice(0, 48) || "AI conversation";
    }
    await persistSession(session);

    return {
      ok: true,
      session,
      reply: upstream.text
    };
  }

  return {
    init,
    getPublicStatus,
    listSessions,
    getSession,
    createSession,
    deleteSession,
    chat
  };
}
