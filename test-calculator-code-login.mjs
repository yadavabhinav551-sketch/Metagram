import test from "node:test";
import assert from "node:assert";
import bcrypt from "bcryptjs";

test("Admin-controlled Calculator Code Login test suite", async () => {
  const userPasswordHash = await bcrypt.hash("Password123!", 10);
  const userCalcCodeHash = await bcrypt.hash("654321", 10);

  const db = {
    admin: {
      secretCodeLoginEnabled: false
    },
    users: [
      {
        id: "user-1",
        userId: "testuser",
        email: "testuser@example.com",
        mobile: "+1234567890",
        passwordHash: userPasswordHash,
        privacyCodeHash: userCalcCodeHash,
        blocked: false,
        suspended: false,
        deleted: false
      }
    ]
  };

  const attemptLogin = async (login, candidateSecret) => {
    const user = db.users.find(u => !u.deleted && (
      u.userId === login || u.email === login || u.mobile === login
    ));
    if (!user) return { ok: false, status: 401, error: "Invalid credentials." };

    const passwordMatches = Boolean(user.passwordHash && candidateSecret && await bcrypt.compare(candidateSecret, user.passwordHash));

    let calculatorCodeMatches = false;
    if (db.admin.secretCodeLoginEnabled && user && candidateSecret) {
      if (user.privacyCodeHash) {
        calculatorCodeMatches = await bcrypt.compare(candidateSecret, user.privacyCodeHash);
      }
    }

    if (!passwordMatches && !calculatorCodeMatches) {
      return { ok: false, status: 401, error: "Invalid credentials." };
    }
    return { ok: true, user };
  };

  // 1. Admin OFF (default): Calculator Code login MUST fail
  db.admin.secretCodeLoginEnabled = false;
  const offCalcRes = await attemptLogin("testuser", "654321");
  assert.strictEqual(offCalcRes.ok, false, "When admin toggle is OFF, Calculator Code login must be rejected");

  // Standard password login works when admin toggle is OFF
  const offPasswordRes = await attemptLogin("testuser", "Password123!");
  assert.strictEqual(offPasswordRes.ok, true, "Standard password login must succeed when admin toggle is OFF");

  // 2. Admin ON: Calculator Code login MUST succeed for eligible user
  db.admin.secretCodeLoginEnabled = true;
  const onCalcRes = await attemptLogin("testuser", "654321");
  assert.strictEqual(onCalcRes.ok, true, "When admin toggle is ON, correct Calculator Code login must succeed");

  // Also via email identifier
  const onCalcEmailRes = await attemptLogin("testuser@example.com", "654321");
  assert.strictEqual(onCalcEmailRes.ok, true, "Login via email identifier + Calculator Code must succeed");

  // Also via mobile identifier
  const onCalcMobileRes = await attemptLogin("+1234567890", "654321");
  assert.strictEqual(onCalcMobileRes.ok, true, "Login via mobile identifier + Calculator Code must succeed");

  // Incorrect Calculator Code MUST fail
  const wrongCalcRes = await attemptLogin("testuser", "111111");
  assert.strictEqual(wrongCalcRes.ok, false, "Incorrect Calculator Code must be rejected");

  // Standard password login MUST still work when admin toggle is ON
  const onPasswordRes = await attemptLogin("testuser", "Password123!");
  assert.strictEqual(onPasswordRes.ok, true, "Standard password login must continue to succeed when admin toggle is ON");
});
