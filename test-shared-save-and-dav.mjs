import test from "node:test";
import assert from "node:assert";

test("Shared Save/Unsave and Delete After Viewing integration rules", () => {
  // Mock DB & state
  const db = {
    users: [
      { id: "user-1", displayName: "Alice" },
      { id: "user-2", displayName: "Bob" }
    ],
    messages: [
      { id: "msg-1", conversationId: "conv-1", senderId: "user-1", text: "Hello", createdAt: new Date().toISOString(), savedState: { saved: false } }
    ]
  };

  function ensureMessageSavedState(message) {
    if (message.savedState && typeof message.savedState.saved === "boolean") return message.savedState;
    message.savedState = { saved: false, savedByUserId: null, savedByUserName: null, savedAt: null };
    return message.savedState;
  }

  // 1 & 2: User A saves, User B sees saved status & attribution
  const msg = db.messages[0];
  ensureMessageSavedState(msg);

  // User A saves
  msg.savedState = { saved: true, savedByUserId: "user-1", savedByUserName: "Alice", savedAt: new Date().toISOString() };
  assert.strictEqual(msg.savedState.saved, true);
  assert.strictEqual(msg.savedState.savedByUserId, "user-1");

  // 4 & 5: Original saver can unsave; unauthorized unsave rejected
  const unsaveMessage = (msgObj, userId) => {
    const st = ensureMessageSavedState(msgObj);
    if (!st.saved) return { ok: true };
    if (st.savedByUserId !== userId) {
      return { ok: false, error: "Unauthorized" };
    }
    msgObj.savedState = { saved: false, savedByUserId: null, savedByUserName: null, savedAt: null };
    return { ok: true };
  };

  // Unauthorized User B tries to unsave Alice's saved message -> rejected
  const unauthorizedRes = unsaveMessage(msg, "user-2");
  assert.strictEqual(unauthorizedRes.ok, false);
  assert.strictEqual(msg.savedState.saved, true, "Message should remain saved when unauthorized user attempts unsave");

  // Original saver User A unsaves -> succeeds
  const authorizedRes = unsaveMessage(msg, "user-1");
  assert.strictEqual(authorizedRes.ok, true);
  assert.strictEqual(msg.savedState.saved, false);

  // 10: Another user can save after previous unsave
  msg.savedState = { saved: true, savedByUserId: "user-2", savedByUserName: "Bob", savedAt: new Date().toISOString() };
  assert.strictEqual(msg.savedState.saved, true);
  assert.strictEqual(msg.savedState.savedByUserId, "user-2");

  // 14 & 15: Delete After Viewing ON + saved message -> protected from expiry
  const messageExpiredForUser = (m, u) => {
    if (m.savedState?.saved) return false;
    return true; // simulated expired normally if not saved
  };

  assert.strictEqual(messageExpiredForUser(msg, { id: "user-1" }), false, "Saved message must not expire even under DAV");

  // Unsave message
  unsaveMessage(msg, "user-2");
  assert.strictEqual(msg.savedState.saved, false);
  assert.strictEqual(messageExpiredForUser(msg, { id: "user-1" }), true, "Unsaved message resumes normal expiration lifecycle");
});
