import test from "node:test";
import assert from "node:assert";
import crypto from "crypto";

const PRODUCTION_CERT = "807b4f7198e088aa30d3ab22286bcb0b810ba84427035c86f5dc179be34c362d";
const SHA256_REGEX = /^[0-9a-f]{64}$/;

function normalizeSha256Hex(value) {
  const clean = String(value || "").replace(/[:\s]/g, "").trim().toLowerCase();
  return SHA256_REGEX.test(clean) ? clean : "";
}

test("App update SHA-256 normalization and validation", () => {
  const validHash = PRODUCTION_CERT;
  assert.strictEqual(normalizeSha256Hex(validHash), validHash);
  assert.strictEqual(normalizeSha256Hex("  807b4f71:98e088aa:30d3ab22:286bcb0b:810ba844:27035c86:f5dc179b:e34c362d "), validHash);
  assert.strictEqual(normalizeSha256Hex("invalid"), "");
  assert.strictEqual(normalizeSha256Hex(""), "");
});

test("App update signing certificate and apk sha256 verification", () => {
  const manifest = {
    apkSha256: crypto.createHash("sha256").update("apk-content").digest("hex"),
    signingCertSha256: PRODUCTION_CERT
  };

  const normalizedApkSha = normalizeSha256Hex(manifest.apkSha256);
  const normalizedCertSha = normalizeSha256Hex(manifest.signingCertSha256);

  assert.match(normalizedApkSha, SHA256_REGEX);
  assert.strictEqual(normalizedCertSha, PRODUCTION_CERT);
});
