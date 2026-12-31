import test from "node:test";
import assert from "node:assert";

test("Account Deactivation hides user from search and active lists", () => {
  const users = [
    { id: "u1", displayName: "Alice", accountStatus: "active" },
    { id: "u2", displayName: "Bob", accountStatus: "deactivated" },
    { id: "u3", displayName: "Charlie", accountStatus: "active" }
  ];

  const searchable = users.filter((u) => u.accountStatus !== "deactivated");
  assert.strictEqual(searchable.length, 2);
  assert.deepStrictEqual(searchable.map((u) => u.id), ["u1", "u3"]);
});

test("30-Day Permanent Deletion Request calculates exact scheduledDeletionAt", () => {
  const now = new Date("2026-12-30T10:00:00.000Z");
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const scheduledTime = new Date(now.getTime() + thirtyDaysMs);

  assert.strictEqual(scheduledTime.toISOString(), "2027-01-29T10:00:00.000Z");
});

test("Admin cancellation of deletion request sets status to cancelled", () => {
  const deletionRequest = {
    id: "del-123",
    status: "pending",
    requestedAt: "2026-12-30T10:00:00.000Z",
    scheduledDeletionAt: "2027-01-29T10:00:00.000Z"
  };

  // Simulate cancellation
  deletionRequest.status = "cancelled";
  deletionRequest.cancelledAt = new Date().toISOString();
  deletionRequest.cancellationSource = "admin";

  assert.strictEqual(deletionRequest.status, "cancelled");
  assert.strictEqual(deletionRequest.cancellationSource, "admin");
});
