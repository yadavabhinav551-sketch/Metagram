import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MIN_FUTURE_LEAD_MS = 5 * 1000;
const MAX_FUTURE_LEAD_MS = 365 * 24 * 60 * 60 * 1000;
const MAX_TEXT_LENGTH = 4000;
const POLL_INTERVAL_MS = 10 * 1000;

export function createScheduledMessageService({
  getMongoDb = () => null,
  dataDir = null,
  getSenderUser,
  canSendToConversation,
  sendConversationMessage,
  onStatusChange = () => {},
  nowFn = () => Date.now(),
  pollIntervalMs = POLL_INTERVAL_MS
} = {}) {
  let collection = null;
  let memoryItems = [];
  let pollTimer = null;
  let tickRunning = false;
  const localSendingLocks = new Set();
  const filePath = dataDir ? path.join(dataDir, "scheduled_messages.json") : null;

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
    fs.writeFileSync(filePath, JSON.stringify(memoryItems, null, 2));
  }

  function sanitizeItem(item) {
    if (!item) return null;
    const { _id, ...rest } = item;
    return rest;
  }

  function parseScheduledAt(rawValue) {
    if (!rawValue) return { error: "Please select a valid date and time." };
    const parsedMs = Date.parse(String(rawValue));
    if (!Number.isFinite(parsedMs)) {
      return { error: "Invalid scheduling date or time." };
    }
    const now = nowFn();
    if (parsedMs < now + MIN_FUTURE_LEAD_MS) {
      return { error: "Scheduled time must be in the future." };
    }
    if (parsedMs > now + MAX_FUTURE_LEAD_MS) {
      return { error: "Messages can be scheduled up to 1 year in advance." };
    }
    return { iso: new Date(parsedMs).toISOString(), ms: parsedMs };
  }

  async function init() {
    const mongoDb = getMongoDb();
    if (mongoDb) {
      collection = mongoDb.collection("scheduled_messages");
      await collection.createIndex({ id: 1 }, { unique: true });
      await collection.createIndex({ status: 1, scheduledAt: 1 });
      await collection.createIndex({ senderId: 1, scheduledAt: 1 });
      // Recover any items stuck in "sending" after an unexpected crash/restart.
      // Because delivery uses deterministic clientMessageId (`sched_<id>`), re-processing is idempotent.
      await collection.updateMany(
        { status: "sending" },
        { $set: { status: "scheduled", updatedAt: new Date(nowFn()).toISOString() } }
      );
    } else {
      memoryItems = loadLocal();
      let recovered = false;
      for (const item of memoryItems) {
        if (item.status === "sending") {
          item.status = "scheduled";
          item.updatedAt = new Date(nowFn()).toISOString();
          recovered = true;
        }
      }
      if (recovered) saveLocal();
    }
  }

  function startWorker() {
    if (pollTimer) return;
    // Run an immediate catch-up pass for messages that became due while offline/restarting
    processDueMessages().catch((err) => {
      console.warn("Scheduled message catch-up failed:", err?.message || err);
    });
    pollTimer = setInterval(() => {
      processDueMessages().catch((err) => {
        console.warn("Scheduled message poll failed:", err?.message || err);
      });
    }, pollIntervalMs);
    if (typeof pollTimer.unref === "function") pollTimer.unref();
  }

  function stopWorker() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function listForUser(senderId, conversationId = null) {
    const filter = { senderId };
    if (conversationId) filter.conversationId = String(conversationId);
    if (collection) {
      const docs = await collection
        .find(filter, { projection: { _id: 0 } })
        .sort({ scheduledAt: 1 })
        .limit(200)
        .toArray();
      return docs;
    }
    return memoryItems
      .filter((item) => item.senderId === senderId && (!conversationId || item.conversationId === conversationId))
      .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
      .slice(0, 200)
      .map(sanitizeItem);
  }

  async function getByIdForUser(senderId, id) {
    if (collection) {
      return collection.findOne({ id, senderId }, { projection: { _id: 0 } });
    }
    return sanitizeItem(memoryItems.find((item) => item.id === id && item.senderId === senderId));
  }

  async function create({ senderId, conversationId, text, scheduledAt, timezone = "" }) {
    const cleanText = String(text || "").trim();
    if (!cleanText) return { ok: false, status: 400, error: "Scheduled message text cannot be empty." };
    if (cleanText.length > MAX_TEXT_LENGTH) {
      return { ok: false, status: 400, error: `Message must be ${MAX_TEXT_LENGTH} characters or fewer.` };
    }
    const cleanConvId = String(conversationId || "").trim();
    if (!cleanConvId) return { ok: false, status: 400, error: "Conversation is required." };

    const authCheck = canSendToConversation(senderId, cleanConvId);
    if (!authCheck.ok) {
      return { ok: false, status: authCheck.status || 403, error: authCheck.error || "Not allowed to schedule in this chat." };
    }

    const timeCheck = parseScheduledAt(scheduledAt);
    if (timeCheck.error) return { ok: false, status: 400, error: timeCheck.error };

    const nowIso = new Date(nowFn()).toISOString();
    const item = {
      id: `sch_${crypto.randomUUID()}`,
      senderId,
      conversationId: cleanConvId,
      text: cleanText,
      scheduledAt: timeCheck.iso,
      timezone: String(timezone || "").trim().slice(0, 64),
      status: "scheduled",
      attempts: 0,
      retryable: false,
      lastError: "",
      sentMessageId: null,
      sentAt: null,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    if (collection) {
      await collection.insertOne({ ...item });
    } else {
      memoryItems.push(item);
      saveLocal();
    }
    onStatusChange(item);
    return { ok: true, item };
  }

  async function update({ senderId, id, text, scheduledAt, timezone }) {
    const existing = await getByIdForUser(senderId, id);
    if (!existing) return { ok: false, status: 404, error: "Scheduled message not found." };
    if (!["scheduled", "failed"].includes(existing.status)) {
      return { ok: false, status: 409, error: `Cannot edit a message that is already ${existing.status}.` };
    }

    const nextText = text !== undefined ? String(text).trim() : existing.text;
    if (!nextText) return { ok: false, status: 400, error: "Scheduled message text cannot be empty." };
    if (nextText.length > MAX_TEXT_LENGTH) {
      return { ok: false, status: 400, error: `Message must be ${MAX_TEXT_LENGTH} characters or fewer.` };
    }

    let nextScheduledAt = existing.scheduledAt;
    if (scheduledAt !== undefined) {
      const timeCheck = parseScheduledAt(scheduledAt);
      if (timeCheck.error) return { ok: false, status: 400, error: timeCheck.error };
      nextScheduledAt = timeCheck.iso;
    }

    const authCheck = canSendToConversation(senderId, existing.conversationId);
    if (!authCheck.ok) {
      return { ok: false, status: authCheck.status || 403, error: authCheck.error || "Not allowed to edit this scheduled message." };
    }

    const patch = {
      text: nextText,
      scheduledAt: nextScheduledAt,
      ...(timezone !== undefined ? { timezone: String(timezone || "").trim().slice(0, 64) } : {}),
      status: "scheduled",
      lastError: "",
      retryable: false,
      updatedAt: new Date(nowFn()).toISOString()
    };

    if (collection) {
      const updated = await collection.findOneAndUpdate(
        { id, senderId, status: { $in: ["scheduled", "failed"] } },
        { $set: patch },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      if (!updated) return { ok: false, status: 409, error: "Scheduled message state changed. Please refresh." };
      onStatusChange(updated);
      return { ok: true, item: updated };
    }

    const idx = memoryItems.findIndex((i) => i.id === id && i.senderId === senderId);
    if (idx < 0 || !["scheduled", "failed"].includes(memoryItems[idx].status)) {
      return { ok: false, status: 409, error: "Scheduled message state changed. Please refresh." };
    }
    memoryItems[idx] = { ...memoryItems[idx], ...patch };
    saveLocal();
    const out = sanitizeItem(memoryItems[idx]);
    onStatusChange(out);
    return { ok: true, item: out };
  }

  async function cancel({ senderId, id }) {
    const nowIso = new Date(nowFn()).toISOString();
    if (collection) {
      const updated = await collection.findOneAndUpdate(
        { id, senderId, status: { $in: ["scheduled", "failed"] } },
        { $set: { status: "cancelled", retryable: false, updatedAt: nowIso } },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      if (!updated) return { ok: false, status: 409, error: "Only scheduled or failed messages can be cancelled." };
      onStatusChange(updated);
      return { ok: true, item: updated };
    }
    const idx = memoryItems.findIndex((i) => i.id === id && i.senderId === senderId);
    if (idx < 0) return { ok: false, status: 404, error: "Scheduled message not found." };
    if (!["scheduled", "failed"].includes(memoryItems[idx].status)) {
      return { ok: false, status: 409, error: "Only scheduled or failed messages can be cancelled." };
    }
    memoryItems[idx] = { ...memoryItems[idx], status: "cancelled", retryable: false, updatedAt: nowIso };
    saveLocal();
    const out = sanitizeItem(memoryItems[idx]);
    onStatusChange(out);
    return { ok: true, item: out };
  }

  async function remove({ senderId, id }) {
    if (collection) {
      const result = await collection.deleteOne({ id, senderId, status: { $ne: "sending" } });
      if (!result.deletedCount) {
        const exists = await getByIdForUser(senderId, id);
        if (exists?.status === "sending") return { ok: false, status: 409, error: "Message is currently sending." };
        return { ok: false, status: 404, error: "Scheduled message not found." };
      }
      onStatusChange({ id, senderId, deleted: true });
      return { ok: true };
    }
    const target = memoryItems.find((i) => i.id === id && i.senderId === senderId);
    if (!target) return { ok: false, status: 404, error: "Scheduled message not found." };
    if (target.status === "sending") return { ok: false, status: 409, error: "Message is currently sending." };
    memoryItems = memoryItems.filter((i) => !(i.id === id && i.senderId === senderId));
    saveLocal();
    onStatusChange({ id, senderId, deleted: true });
    return { ok: true };
  }

  async function retry({ senderId, id }) {
    const existing = await getByIdForUser(senderId, id);
    if (!existing) return { ok: false, status: 404, error: "Scheduled message not found." };
    if (existing.status !== "failed") {
      return { ok: false, status: 409, error: "Only failed scheduled messages can be retried." };
    }
    if (!existing.retryable) {
      return { ok: false, status: 400, error: existing.lastError || "This failure cannot be retried automatically." };
    }
    const authCheck = canSendToConversation(senderId, existing.conversationId);
    if (!authCheck.ok) {
      return { ok: false, status: authCheck.status || 403, error: authCheck.error || "Recipient cannot receive messages right now." };
    }

    const nowIso = new Date(nowFn()).toISOString();
    if (collection) {
      const updated = await collection.findOneAndUpdate(
        { id, senderId, status: "failed" },
        { $set: { status: "scheduled", scheduledAt: nowIso, lastError: "", retryable: false, updatedAt: nowIso } },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      if (!updated) return { ok: false, status: 409, error: "Scheduled message state changed." };
      onStatusChange(updated);
      await deliverClaimedItem(updated.id);
      const latest = await getByIdForUser(senderId, id);
      return { ok: true, item: latest || updated };
    }
    const idx = memoryItems.findIndex((i) => i.id === id && i.senderId === senderId);
    memoryItems[idx] = { ...memoryItems[idx], status: "scheduled", scheduledAt: nowIso, lastError: "", retryable: false, updatedAt: nowIso };
    saveLocal();
    await deliverClaimedItem(id);
    return { ok: true, item: await getByIdForUser(senderId, id) };
  }

  async function claimItem(id, nowIso) {
    if (collection) {
      return collection.findOneAndUpdate(
        { id, status: "scheduled", scheduledAt: { $lte: nowIso } },
        {
          $set: { status: "sending", updatedAt: nowIso },
          $inc: { attempts: 1 }
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    }
    if (localSendingLocks.has(id)) return null;
    const idx = memoryItems.findIndex((i) => i.id === id && i.status === "scheduled" && i.scheduledAt <= nowIso);
    if (idx < 0) return null;
    localSendingLocks.add(id);
    memoryItems[idx] = {
      ...memoryItems[idx],
      status: "sending",
      attempts: (memoryItems[idx].attempts || 0) + 1,
      updatedAt: nowIso
    };
    saveLocal();
    return sanitizeItem(memoryItems[idx]);
  }

  async function finalizeItem(id, patch) {
    const nowIso = new Date(nowFn()).toISOString();
    const fullPatch = { ...patch, updatedAt: nowIso };
    if (collection) {
      const updated = await collection.findOneAndUpdate(
        { id },
        { $set: fullPatch },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      if (updated) onStatusChange(updated);
      return updated;
    }
    localSendingLocks.delete(id);
    const idx = memoryItems.findIndex((i) => i.id === id);
    if (idx < 0) return null;
    memoryItems[idx] = { ...memoryItems[idx], ...fullPatch };
    saveLocal();
    const out = sanitizeItem(memoryItems[idx]);
    onStatusChange(out);
    return out;
  }

  async function deliverClaimedItem(id) {
    const nowIso = new Date(nowFn()).toISOString();
    const claimed = await claimItem(id, nowIso);
    if (!claimed) return false;
    onStatusChange(claimed);

    try {
      const senderUser = getSenderUser(claimed.senderId);
      if (!senderUser || senderUser.deleted || senderUser.blocked || senderUser.suspended) {
        await finalizeItem(claimed.id, {
          status: "failed",
          retryable: false,
          lastError: "Sender account is no longer active."
        });
        return false;
      }

      const authCheck = canSendToConversation(claimed.senderId, claimed.conversationId);
      if (!authCheck.ok) {
        await finalizeItem(claimed.id, {
          status: "failed",
          retryable: false,
          lastError: authCheck.error || "No longer permitted to message this conversation."
        });
        return false;
      }

      const clientMessageId = `sched_${claimed.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
      const result = sendConversationMessage({
        senderUser,
        conversationId: claimed.conversationId,
        text: claimed.text,
        clientMessageId
      });

      if (!result?.ok) {
        await finalizeItem(claimed.id, {
          status: "failed",
          retryable: result?.retryable !== false,
          lastError: result?.error || "Message delivery failed."
        });
        return false;
      }

      await finalizeItem(claimed.id, {
        status: "sent",
        retryable: false,
        lastError: "",
        sentMessageId: result.message?.id || null,
        sentAt: new Date(nowFn()).toISOString()
      });
      return true;
    } catch (error) {
      await finalizeItem(claimed.id, {
        status: "failed",
        retryable: true,
        lastError: error?.message || "Unexpected delivery error."
      });
      return false;
    }
  }

  async function processDueMessages() {
    if (tickRunning) return { processed: 0 };
    tickRunning = true;
    let processed = 0;
    try {
      const nowIso = new Date(nowFn()).toISOString();
      let dueIds = [];
      if (collection) {
        const docs = await collection
          .find({ status: "scheduled", scheduledAt: { $lte: nowIso } }, { projection: { id: 1 } })
          .sort({ scheduledAt: 1 })
          .limit(50)
          .toArray();
        dueIds = docs.map((d) => d.id);
      } else {
        dueIds = memoryItems
          .filter((item) => item.status === "scheduled" && item.scheduledAt <= nowIso)
          .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
          .slice(0, 50)
          .map((i) => i.id);
      }
      for (const id of dueIds) {
        const ok = await deliverClaimedItem(id);
        if (ok) processed++;
      }
      return { processed };
    } finally {
      tickRunning = false;
    }
  }

  return {
    init,
    startWorker,
    stopWorker,
    listForUser,
    getByIdForUser,
    create,
    update,
    cancel,
    remove,
    retry,
    processDueMessages
  };
}
