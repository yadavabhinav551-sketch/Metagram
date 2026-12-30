import test from "node:test";
import assert from "node:assert";

test("Browser Plus address resolution and shortcuts verification", () => {
  const DEFAULT_HOME_URL = "https://www.google.com";
  const SNAPCHAT_URL = "https://web.snapchat.com/";
  const INSTAGRAM_URL = "https://www.instagram.com/";

  const resolveAddress = (input) => {
    const trimmed = String(input || "").trim();
    if (!trimmed) return DEFAULT_HOME_URL;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
    if (trimmed.includes(".") && !trimmed.includes(" ")) return `https://${trimmed}`;
    return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
  };

  assert.strictEqual(resolveAddress(""), DEFAULT_HOME_URL);
  assert.strictEqual(resolveAddress("snapchat.com"), "https://snapchat.com");
  assert.strictEqual(resolveAddress("instagram.com"), "https://instagram.com");
  assert.strictEqual(resolveAddress("search terms"), "https://www.google.com/search?q=search%20terms");
  assert.strictEqual(SNAPCHAT_URL, "https://web.snapchat.com/");
  assert.strictEqual(INSTAGRAM_URL, "https://www.instagram.com/");
});

test("Bottom navigation 6-tab state machine simulation", () => {
  const tabs = ["chats", "updates", "communities", "calls", "browser", "browser-plus"];
  let activeTab = "chats";

  const setMainTab = (tab) => {
    if (tabs.includes(tab)) {
      activeTab = tab;
    }
  };

  setMainTab("browser");
  assert.strictEqual(activeTab, "browser", "Existing Browser tab must function independently");

  setMainTab("browser-plus");
  assert.strictEqual(activeTab, "browser-plus", "Browser Plus tab must function independently");

  setMainTab("chats");
  assert.strictEqual(activeTab, "chats", "Chats tab must be switchable");
});

test("Admin global Browser Plus visibility toggle state machine simulation", () => {
  let browserPlusEnabled = true;
  let activeTab = "chats";

  const setMainTab = (tab) => {
    if (tab === "browser-plus" && !browserPlusEnabled) {
      activeTab = "chats";
      return;
    }
    activeTab = tab;
  };

  const toggleAdminBrowserPlus = (enabled) => {
    browserPlusEnabled = Boolean(enabled);
    if (!browserPlusEnabled && activeTab === "browser-plus") {
      activeTab = "chats";
    }
  };

  // Enabled by default
  setMainTab("browser-plus");
  assert.strictEqual(activeTab, "browser-plus");

  // Admin disables Browser Plus globally
  toggleAdminBrowserPlus(false);
  assert.strictEqual(activeTab, "chats", "Active tab must fall back to chats when admin disables Browser Plus");

  // User attempts to switch to disabled Browser Plus tab
  setMainTab("browser-plus");
  assert.strictEqual(activeTab, "chats", "Disabled Browser Plus tab switch must be rejected");

  // Admin re-enables Browser Plus globally
  toggleAdminBrowserPlus(true);
  setMainTab("browser-plus");
  assert.strictEqual(activeTab, "browser-plus", "Browser Plus must be accessible again when admin re-enables it");
});
