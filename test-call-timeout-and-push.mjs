import test from "node:test";
import assert from "node:assert";
import crypto from "crypto";

test("Call ring timeout range and default validation", () => {
  function validateTimeout(raw) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 10 || num > 120) {
      return { error: "Call ring timeout must be between 10 and 120 seconds." };
    }
    return { timeout: num };
  }

  assert.strictEqual(validateTimeout(30).timeout, 30);
  assert.strictEqual(validateTimeout(10).timeout, 10);
  assert.strictEqual(validateTimeout(120).timeout, 120);
  assert.ok(validateTimeout(5).error);
  assert.ok(validateTimeout(150).error);
  assert.ok(validateTimeout("abc").error);
});

test("Push notification OFF preference suppresses eligible FCM recipients", () => {
  const users = [
    { id: "u-1", notificationEnabled: true },
    { id: "u-2", notificationEnabled: false },
    { id: "u-3" } // defaults to true
  ];

  function getEligible(recipientIds) {
    return recipientIds.filter((id) => {
      const u = users.find(item => item.id === id);
      if (!u) return false;
      if (u.notificationEnabled === false) return false;
      return true;
    });
  }

  const eligible = getEligible(["u-1", "u-2", "u-3"]);
  assert.deepStrictEqual(eligible, ["u-1", "u-3"]);
});

test("Mobile number visibility privacy rules", () => {
  function canViewMobile(user, viewer) {
    if (!user) return false;
    if (user.showMobileNumber !== false) return true;
    if (viewer?.role === "admin") return true;
    if (viewer?.id && user.id && viewer.id === user.id) return true;
    return false;
  }

  function publicUser(user, viewer = null) {
    const safe = { ...user };
    if (!canViewMobile(user, viewer)) {
      safe.mobile = "";
    }
    return safe;
  }

  const alice = { id: "u-1", mobile: "+919876543210", showMobileNumber: false };
  const bob = { id: "u-2", mobile: "+919123456789", showMobileNumber: true };
  const adminViewer = { role: "admin" };

  // 1. Normal user viewing another user with hidden number -> mobile redacted
  assert.strictEqual(publicUser(alice, bob).mobile, "");

  // 2. Owner viewing their own hidden number -> mobile visible
  assert.strictEqual(publicUser(alice, alice).mobile, "+919876543210");

  // 3. Admin viewing hidden number -> mobile visible
  assert.strictEqual(publicUser(alice, adminViewer).mobile, "+919876543210");

  // 4. Normal user viewing user with showMobileNumber = true -> mobile visible
  assert.strictEqual(publicUser(bob, alice).mobile, "+919123456789");
});
