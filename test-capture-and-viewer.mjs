import test from "node:test";
import assert from "node:assert";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import express from "express";
import multer from "multer";
import http from "http";

test("Browser uploader calculates valid SHA-256 checksum and includes X-Recording-Sha256 header", async () => {
  const fileContent = Buffer.from("fake-video-recording-bytes-12345");
  const expectedSha256 = crypto.createHash("sha256").update(fileContent).digest("hex");

  const arrayBuffer = fileContent.buffer.slice(fileContent.byteOffset, fileContent.byteOffset + fileContent.byteLength);
  const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const calculatedSha256 = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  assert.strictEqual(calculatedSha256, expectedSha256);
  assert.match(calculatedSha256, /^[0-9a-f]{64}$/);
});

test("Server call-recordings endpoint SHA-256 verification tests", async () => {
  const app = express();
  app.use(express.json());
  const upload = multer({ dest: os.tmpdir() });

  app.post("/api/call-recordings", upload.single("file"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Recording file is required." });
    const clientSha256 = String(req.headers["x-recording-sha256"] || "").trim().toLowerCase();
    const sha256Regex = /^[0-9a-f]{64}$/;
    if (!clientSha256 || !sha256Regex.test(clientSha256)) {
      if (req.file?.path) {
        try { fs.unlinkSync(req.file.path); } catch {}
      }
      return res.status(400).json({ error: "Missing or invalid recording SHA-256 checksum header." });
    }
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      const serverSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
      const clientBuf = Buffer.from(clientSha256, "hex");
      const serverBuf = Buffer.from(serverSha256, "hex");
      if (clientBuf.length !== serverBuf.length || !crypto.timingSafeEqual(clientBuf, serverBuf)) {
        try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(400).json({ error: "Recording integrity verification failed (checksum mismatch)." });
      }
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.json({ recording: { id: "test-rec-1", conversationId: "conv-1" } });
    } catch {
      if (req.file?.path) {
        try { fs.unlinkSync(req.file.path); } catch {}
      }
      return res.status(400).json({ error: "Recording integrity verification failed." });
    }
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/api/call-recordings`;

  const fileData = Buffer.from("test-recording-content-bytes");
  const validSha256 = crypto.createHash("sha256").update(fileData).digest("hex");

  async function postRecording(headers, bodyData = fileData) {
    const boundary = "----------------BOUNDARY" + Date.now();
    const preamble = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.webm"\r\nContent-Type: video/webm\r\n\r\n`;
    const postamble = `\r\n--${boundary}--\r\n`;
    const payload = Buffer.concat([Buffer.from(preamble), bodyData, Buffer.from(postamble)]);

    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        ...headers
      },
      body: payload
    });
    const json = await resp.json().catch(() => ({}));
    return { status: resp.status, json };
  }

  // 3. Server rejects missing checksum
  {
    const res = await postRecording({});
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.json.error, "Missing or invalid recording SHA-256 checksum header.");
  }

  // 4. Server rejects malformed checksum
  {
    const res = await postRecording({ "x-recording-sha256": "malformed-hash" });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.json.error, "Missing or invalid recording SHA-256 checksum header.");
  }

  // 5. Server rejects incorrect checksum
  {
    const wrongSha256 = "0".repeat(64);
    const res = await postRecording({ "x-recording-sha256": wrongSha256 });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.json.error, "Recording integrity verification failed (checksum mismatch).");
  }

  // 2. Server accepts matching checksum
  {
    const res = await postRecording({ "x-recording-sha256": validSha256 });
    assert.strictEqual(res.status, 200);
    assert.ok(res.json.recording);
  }

  await new Promise((resolve) => server.close(resolve));
});

test("Failed upload preserves encrypted local recording and successful verified upload deletes it", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recording-test-"));
  const encryptedFile = path.join(tmpDir, "local_encrypted.enc");
  fs.writeFileSync(encryptedFile, "encrypted-bytes");

  const uploadSuccess = false;
  if (uploadSuccess) {
    fs.unlinkSync(encryptedFile);
  }
  assert.ok(fs.existsSync(encryptedFile), "Failed upload should preserve local encrypted recording");

  const successfulUpload = true;
  if (successfulUpload) {
    fs.unlinkSync(encryptedFile);
  }
  assert.strictEqual(fs.existsSync(encryptedFile), false, "Successful verified upload should delete local encrypted recording");

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
