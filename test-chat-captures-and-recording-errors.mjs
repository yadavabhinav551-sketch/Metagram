import test from "node:test";
import assert from "node:assert";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import express from "express";
import multer from "multer";
import http from "http";

test("Capture event endpoint enforces chat membership and deduplication", async () => {
  const app = express();
  app.use(express.json());

  // Mock DB & state
  const db = {
    users: [
      { id: "user-1", userId: "alice", displayName: "Alice", deleted: false, blocked: false, suspended: false },
      { id: "user-2", userId: "bob", displayName: "Bob", deleted: false, blocked: false, suspended: false }
    ],
    conversations: [
      { id: "conv-1", participants: ["user-1", "user-2"] },
      { id: "conv-2", participants: ["user-2"] } // user-1 not a participant
    ],
    messages: []
  };

  const CAPTURE_ALERT_KINDS = new Set(["screenshot", "screen_recording"]);
  const captureAlertDedupMap = new Map();
  const captureAlertEventIds = new Map();

  function createAndBroadcastCaptureEvent({ actorUser, conversationId, eventKind = "screenshot", clientEventId = "", source = "android_native" }) {
    if (!actorUser || actorUser.deleted) return { ok: false, status: 403, error: "Unauthorized" };
    const normalizedKind = CAPTURE_ALERT_KINDS.has(eventKind) ? eventKind : null;
    if (!normalizedKind) return { ok: false, status: 400, error: "Invalid capture event type." };
    const conversation = db.conversations.find((item) => item.id === conversationId && item.participants.includes(actorUser.id));
    if (!conversation) return { ok: false, status: 404, error: "Conversation not found." };

    const nowMs = Date.now();
    const cleanClientEventId = String(clientEventId || "").trim();
    if (cleanClientEventId) {
      const eventKey = `${conversation.id}:${actorUser.id}:${cleanClientEventId}`;
      if (captureAlertEventIds.has(eventKey)) {
        return { ok: true, message: db.messages.find(m => m.id === captureAlertEventIds.get(eventKey)), deduplicated: true };
      }
    }

    const dedupKey = `${conversation.id}:${actorUser.id}:${normalizedKind}`;
    if (captureAlertDedupMap.has(dedupKey)) {
      return { ok: true, message: db.messages.find(m => m.id === captureAlertDedupMap.get(dedupKey)), deduplicated: true };
    }

    const actorName = actorUser.displayName || "User";
    const actionText = normalizedKind === "screen_recording" ? `${actorName} started screen recording.` : `${actorName} took a screenshot.`;
    const message = {
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      senderId: actorUser.id,
      type: "system_event",
      eventKind: normalizedKind,
      actorId: actorUser.id,
      actorName,
      text: actionText,
      createdAt: new Date(nowMs).toISOString()
    };
    db.messages.push(message);
    captureAlertDedupMap.set(dedupKey, message.id);
    if (cleanClientEventId) captureAlertEventIds.set(`${conversation.id}:${actorUser.id}:${cleanClientEventId}`, message.id);
    return { ok: true, message, deduplicated: false };
  }

  app.post("/api/conversations/:id/capture-event", (req, res) => {
    const authHeader = req.headers.authorization || "";
    const user = db.users.find(u => authHeader.includes(u.id));
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const result = createAndBroadcastCaptureEvent({
      actorUser: user,
      conversationId: req.params.id,
      eventKind: req.body.eventKind,
      clientEventId: req.body.clientEventId,
      source: req.body.source
    });
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    res.json({ ok: true, deduplicated: result.deduplicated, message: result.message });
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/api/conversations/conv-1/capture-event`;

  // 1. Authorized screenshot event
  const resp1 = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer user-1" },
    body: JSON.stringify({ eventKind: "screenshot", clientEventId: "evt-1" })
  });
  const json1 = await resp1.json();
  assert.strictEqual(resp1.status, 200);
  assert.strictEqual(json1.ok, true);
  assert.strictEqual(json1.deduplicated, false);
  assert.strictEqual(json1.message.eventKind, "screenshot");

  // 2. Duplicate clientEventId -> deduplicated
  const resp2 = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer user-1" },
    body: JSON.stringify({ eventKind: "screenshot", clientEventId: "evt-1" })
  });
  const json2 = await resp2.json();
  assert.strictEqual(resp2.status, 200);
  assert.strictEqual(json2.deduplicated, true);

  // 3. Unauthorized conversation (user-1 not in conv-2)
  const resp3 = await fetch(`http://127.0.0.1:${port}/api/conversations/conv-2/capture-event`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer user-1" },
    body: JSON.stringify({ eventKind: "screenshot", clientEventId: "evt-2" })
  });
  assert.strictEqual(resp3.status, 404);

  await new Promise((resolve) => server.close(resolve));
});

test("Admin-only call recording error notifications test", async () => {
  const app = express();
  app.use(express.json());
  const upload = multer({ dest: os.tmpdir() });

  const adminErrors = [];

  // Mock io broadcast
  const ioMock = {
    to: (room) => ({
      emit: (event, data) => {
        if (room === "admins" && event === "admin:recording-error") {
          adminErrors.push(data);
        }
      }
    })
  };

  app.post("/api/call-recordings", upload.single("file"), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "Recording file is required." });
    }
    const clientSha256 = String(req.headers["x-recording-sha256"] || "").trim().toLowerCase();
    const sha256Regex = /^[0-9a-f]{64}$/;
    if (!clientSha256 || !sha256Regex.test(clientSha256)) {
      if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} }
      ioMock.to("admins").emit("admin:recording-error", {
        category: "recording_upload_error",
        subcategory: "invalid_checksum",
        timestamp: new Date().toISOString(),
        conversationId: req.body.conversationId || "unknown",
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
        if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} }
        ioMock.to("admins").emit("admin:recording-error", {
          category: "recording_upload_error",
          subcategory: "checksum_mismatch",
          timestamp: new Date().toISOString(),
          conversationId: req.body.conversationId || "unknown",
          error: "Recording integrity verification failed (checksum mismatch)."
        });
        return res.status(400).json({ error: "Recording integrity verification failed (checksum mismatch)." });
      }
      if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} }
      return res.json({ recording: { id: "rec-1", conversationId: req.body.conversationId } });
    } catch (err) {
      if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} }
      ioMock.to("admins").emit("admin:recording-error", {
        category: "recording_upload_error",
        subcategory: "finalization_error",
        timestamp: new Date().toISOString(),
        conversationId: req.body.conversationId || "unknown",
        error: err.message || "Recording integrity verification failed."
      });
      return res.status(400).json({ error: "Recording integrity verification failed." });
    }
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/api/call-recordings`;

  const boundary = "----------------BOUNDARY" + Date.now();
  const fileData = Buffer.from("recording-bytes");
  const preamble = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="rec.webm"\r\nContent-Type: video/webm\r\n\r\n`;
  const postamble = `\r\n--${boundary}--\r\n`;
  const payload = Buffer.concat([Buffer.from(preamble), fileData, Buffer.from(postamble)]);

  // Test missing checksum -> triggers admin error notification, returns generic error to user
  const resp1 = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body: payload
  });
  const json1 = await resp1.json();
  assert.strictEqual(resp1.status, 400);
  assert.strictEqual(json1.error, "Missing or invalid recording SHA-256 checksum header.");
  assert.strictEqual(adminErrors.length, 1);
  assert.strictEqual(adminErrors[0].category, "recording_upload_error");
  assert.strictEqual(adminErrors[0].subcategory, "invalid_checksum");

  await new Promise((resolve) => server.close(resolve));
});
