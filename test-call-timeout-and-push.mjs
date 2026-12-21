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

test("User blocking enforcement rules", () => {
  const users = [
    { id: "u-1", blockedUserIds: ["u-2"] },
    { id: "u-2", blockedUserIds: [] }
  ];

  function canSendOrCall(senderId, recipientId) {
    const sender = users.find(u => u.id === senderId);
    const recipient = users.find(u => u.id === recipientId);
    if (!sender || !recipient) return false;
    if ((sender.blockedUserIds || []).includes(recipientId)) return false;
    if ((recipient.blockedUserIds || []).includes(senderId)) return false;
    return true;
  }

  assert.strictEqual(canSendOrCall("u-2", "u-1"), false);
  assert.strictEqual(canSendOrCall("u-1", "u-2"), false);
  assert.strictEqual(canSendOrCall("u-2", "u-3"), false);
});

test("Active call session reservation and busy detection", () => {
  const activeCallSessions = new Map();

  function inviteCall(convId, callerId, recipientId) {
    for (const [cId, session] of activeCallSessions.entries()) {
      if (cId !== convId && (session.callerId === recipientId || session.recipientId === recipientId)) {
        return { status: "busy", busyUser: recipientId };
      }
      if (cId !== convId && (session.callerId === callerId || session.recipientId === callerId)) {
        return { status: "busy", busyUser: callerId };
      }
    }
    activeCallSessions.set(convId, { callerId, recipientId });
    return { status: "ringing" };
  }

  // A calls B (conv-1)
  const res1 = inviteCall("conv-1", "user-a", "user-b");
  assert.strictEqual(res1.status, "ringing");

  // C calls B while A and B are talking (conv-2) -> B is busy
  const res2 = inviteCall("conv-2", "user-c", "user-b");
  assert.strictEqual(res2.status, "busy");
  assert.strictEqual(res2.busyUser, "user-b");

  // End conv-1
  activeCallSessions.delete("conv-1");

  // Now C can call B successfully
  const res3 = inviteCall("conv-3", "user-c", "user-b");
  assert.strictEqual(res3.status, "ringing");
});
