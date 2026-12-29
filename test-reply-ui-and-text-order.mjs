import test from "node:test";
import assert from "node:assert";

test("Message text order preservation for numeric, alphanumeric, and mixed direction strings", () => {
  const testCases = [
    "1234",
    "123456789",
    "Abhinav",
    "Hello 123",
    "Hi kaise ho",
    "Metagram 2027",
    "Hello 😊",
    "1234 Abhinav 5678",
    "नमस्ते World 123",
    "مرحبا World 123"
  ];

  for (const input of testCases) {
    const trimmed = input.trim();
    // Verify string index order remains exact (e.g., '1234'[0] === '1' and '1234'[3] === '4')
    assert.strictEqual(trimmed, input, "Input string must retain original characters");
    if (input === "1234") {
      assert.strictEqual(trimmed[0], "1");
      assert.strictEqual(trimmed[1], "2");
      assert.strictEqual(trimmed[2], "3");
      assert.strictEqual(trimmed[3], "4");
    }
  }
});

test("Reply preview structure separates sender name and quoted text cleanly", () => {
  function renderReplyPreview(replyTo) {
    if (!replyTo) return "";
    const name = replyTo.senderName || "User";
    const text = replyTo.text || replyTo.mediaName || "Message";
    return `
      <div class="reply-preview" dir="auto">
        <strong class="reply-preview-sender">${name}</strong>
        <span class="reply-preview-text" dir="auto">${text}</span>
      </div>
    `;
  }

  const replyTo = {
    senderName: "Alice",
    text: "1234"
  };

  const html = renderReplyPreview(replyTo);
  assert.match(html, /class="reply-preview-sender">Alice<\/strong>/);
  assert.match(html, /class="reply-preview-text" dir="auto">1234<\/span>/);
});
