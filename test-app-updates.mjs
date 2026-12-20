import test from "node:test";
import assert from "node:assert";
import crypto from "crypto";

const PRODUCTION_CERT = "807b4f7198e088aa30d3ab22286bcb0b810ba84427035c86f5dc179be34c362d";
const SHA256_REGEX = /^[0-9a-f]{64}$/;

function normalizeSha256Hex(value) {
  const clean = String(value || "").replace(/[:\s]/g, "").trim().toLowerCase();
  return SHA256_REGEX.test(clean) ? clean : "";
}

function evaluateUpdateManifest(manifest, installedVersionCode, installedPackageName) {
  if (!manifest || !manifest.enabled) return { action: "none" };
  if (manifest.applicationId !== installedPackageName) return { action: "none", reason: "package_id_mismatch" };
  if (manifest.versionCode <= 0 || manifest.versionCode <= installedVersionCode) {
    return { action: "none", reason: "older_or_equal_version" };
  }
  if (normalizeSha256Hex(manifest.signingCertSha256) !== PRODUCTION_CERT) {
    return { action: "none", reason: "wrong_signing_certificate" };
  }
  if (!SHA256_REGEX.test(normalizeSha256Hex(manifest.apkSha256))) {
    return { action: "none", reason: "invalid_apk_checksum" };
  }
  return { action: "prompt", manifest };
}

test("App update SHA-256 normalization and validation", () => {
  const validHash = PRODUCTION_CERT;
  assert.strictEqual(normalizeSha256Hex(validHash), validHash);
  assert.strictEqual(normalizeSha256Hex("  807b4f71:98e088aa:30d3ab22:286bcb0b:810ba844:27035c86:f5dc179b:e34c362d "), validHash);
  assert.strictEqual(normalizeSha256Hex("invalid"), "");
  assert.strictEqual(normalizeSha256Hex(""), "");
});

test("App update signing certificate and apk sha256 verification", () => {
  const apkContent = Buffer.from("apk-binary-content");
  const apkSha256 = crypto.createHash("sha256").update(apkContent).digest("hex");

  const manifest = {
    enabled: true,
    applicationId: "com.calculator.app",
    versionCode: 25,
    versionName: "1.0.24",
    apkSha256,
    signingCertSha256: PRODUCTION_CERT
  };

  const decision = evaluateUpdateManifest(manifest, 22, "com.calculator.app");
  assert.strictEqual(decision.action, "prompt");
});

test("App update rejects wrong signing certificate", () => {
  const manifest = {
    enabled: true,
    applicationId: "com.calculator.app",
    versionCode: 25,
    versionName: "1.0.24",
    apkSha256: "a".repeat(64),
    signingCertSha256: "f".repeat(64) // wrong cert
  };

  const decision = evaluateUpdateManifest(manifest, 22, "com.calculator.app");
  assert.strictEqual(decision.action, "none");
  assert.strictEqual(decision.reason, "wrong_signing_certificate");
});

test("App update rejects package ID mismatch", () => {
  const manifest = {
    enabled: true,
    applicationId: "com.other.app",
    versionCode: 25,
    versionName: "1.0.24",
    apkSha256: "a".repeat(64),
    signingCertSha256: PRODUCTION_CERT
  };

  const decision = evaluateUpdateManifest(manifest, 22, "com.calculator.app");
  assert.strictEqual(decision.action, "none");
  assert.strictEqual(decision.reason, "package_id_mismatch");
});

test("App update rejects older or equal version", () => {
  const manifestEqual = {
    enabled: true,
    applicationId: "com.calculator.app",
    versionCode: 22,
    versionName: "1.0.21",
    apkSha256: "a".repeat(64),
    signingCertSha256: PRODUCTION_CERT
  };
  const decisionEqual = evaluateUpdateManifest(manifestEqual, 22, "com.calculator.app");
  assert.strictEqual(decisionEqual.action, "none");
  assert.strictEqual(decisionEqual.reason, "older_or_equal_version");

  const manifestOlder = {
    ...manifestEqual,
    versionCode: 20
  };
  const decisionOlder = evaluateUpdateManifest(manifestOlder, 22, "com.calculator.app");
  assert.strictEqual(decisionOlder.action, "none");
  assert.strictEqual(decisionOlder.reason, "older_or_equal_version");
});
