import test from "node:test";
import assert from "node:assert";

test("Offline message draft saving and retrieval per conversation", () => {
  const localStorageMap = new Map();
  const state = {
    user: { id: "user-101" },
    token: "test-token-xyz-12345"
  };

  const cacheKey = (name) => `${name}:${state.token.slice(0, 24)}`;

  const saveMessageDraft = (conversationId, text) => {
    if (!conversationId || !state.user?.id) return;
    const key = cacheKey(`draft:${conversationId}:${state.user.id}`);
    if (text && text.trim()) {
      localStorageMap.set(key, text);
    } else {
      localStorageMap.delete(key);
    }
  };

  const getMessageDraft = (conversationId) => {
    if (!conversationId || !state.user?.id) return "";
    const key = cacheKey(`draft:${conversationId}:${state.user.id}`);
    return localStorageMap.get(key) || "";
  };

  // Draft saved for Conv A
  saveMessageDraft("conv-A", "Unsent draft for Alice");
  assert.strictEqual(getMessageDraft("conv-A"), "Unsent draft for Alice");
  assert.strictEqual(getMessageDraft("conv-B"), "");

  // Draft saved for Conv B
  saveMessageDraft("conv-B", "Draft for Bob");
  assert.strictEqual(getMessageDraft("conv-B"), "Draft for Bob");

  // Clear draft on send
  saveMessageDraft("conv-A", "");
  assert.strictEqual(getMessageDraft("conv-A"), "");
  assert.strictEqual(getMessageDraft("conv-B"), "Draft for Bob");
});

test("Offline outbox queueing and deduplication via clientMessageId", () => {
  const offlineOutbox = [];

  const queueMessage = (conversationId, text, clientMessageId) => {
    if (!offlineOutbox.some(item => item.clientMessageId === clientMessageId)) {
      offlineOutbox.push({ conversationId, text, clientMessageId, pending: true, createdAt: new Date().toISOString() });
    }
  };

  const removeFromOutbox = (clientMessageId) => {
    const idx = offlineOutbox.findIndex(item => item.clientMessageId === clientMessageId);
    if (idx >= 0) offlineOutbox.splice(idx, 1);
  };

  queueMessage("conv-1", "Offline msg 1", "client-evt-1");
  queueMessage("conv-1", "Offline msg 1", "client-evt-1"); // Duplicate attempt
  assert.strictEqual(offlineOutbox.length, 1, "Duplicate clientMessageId must not create duplicate outbox entries");

  queueMessage("conv-1", "Offline msg 2", "client-evt-2");
  assert.strictEqual(offlineOutbox.length, 2);

  removeFromOutbox("client-evt-1");
  assert.strictEqual(offlineOutbox.length, 1);
  assert.strictEqual(offlineOutbox[0].clientMessageId, "client-evt-2");
});

test("Account isolation in storage key generation", () => {
  const cacheKey = (name, token) => `${name}:${token.slice(0, 24)}`;
  const tokenUser1 = "user1-token-secret-alpha";
  const tokenUser2 = "user2-token-secret-beta";

  const key1 = cacheKey("cachedMessages:conv-1", tokenUser1);
  const key2 = cacheKey("cachedMessages:conv-1", tokenUser2);

  assert.notStrictEqual(key1, key2, "Storage keys for different users must be isolated");
});
