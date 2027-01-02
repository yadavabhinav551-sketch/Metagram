const adminState = {
  token: localStorage.getItem("adminToken"),
  credentials: { loginId: "", email: "" },
  googleClientId: "",
  googleInitialized: false,
  googleCredential: "",
  credentialMethod: "current_password",
  animationDefaults: { enabled: true, ambient: true, surfaces: true, accents: true, interactions: true },
  users: [],
  conversations: [],
  statuses: [],
  groups: [],
  stats: null,
  settings: { secretCodeLoginEnabled: false, emailOtpEnabled: true, signupMode: "google_and_otp", animations: { enabled: true, ambient: true, surfaces: true, accents: true, interactions: true }, updateNotify: { enabled: false, version: 1, message: "" } },
  activeConversationId: null,
  socket: null,
  installPrompt: null,
  revealedHiddenCodes: new Set(),
  revealedPrivacyCodes: new Set(),
  showHiddenConversations: false,
  conversationSearch: "",
  recordingFilterUserId: "",
  accountEdit: null,
  hasLoadedOverview: false,
  overviewInFlight: null,
  overviewQueued: false,
  overviewRetryTimer: null,
  overviewRetryAttempt: 0,
  transcriptRequestSeq: 0,
  appUpdates: {
    settings: { autoRelease: false, defaultMode: "optional", googlePlayPublishingEnabled: false, ciWebhookConfigured: false },
    activeRelease: null,
    builds: []
  }
};

const $ = (id) => document.getElementById(id);
const ADMIN_SECTIONS = {
  overview: { title: "Overview", description: "A live snapshot of your platform." },
  users: { title: "Users", description: "Review accounts, access and privacy controls." },
  conversations: { title: "Conversations", description: "Find chats and review their transcripts." },
  activity: { title: "Activity & media", description: "Recent status updates and shared media usage." },
  groups: { title: "Groups", description: "Organize members and manage group spaces." },
  settings: { title: "Settings", description: "Configure access, appearance and platform data." },
  "app-updates": { title: "App Updates", description: "Manage automated GitHub Actions Android builds and release rollouts." },
  "account-mgmt": { title: "Account Management", description: "Monitor 30-day pending deletions and deactivated accounts." },
  location: { title: "User Location Monitoring", description: "Device-wise GPS location records, live updates, and Leaflet map visualization." },
  databases: { title: "Multi-Database Management", description: "Provider health monitoring, workload allocation, real-time pings, and circuit breakers." }
};

function showAdminSection(sectionName, persist = true) {
  const section = ADMIN_SECTIONS[sectionName] ? sectionName : "overview";
  document.querySelectorAll("[data-admin-view]").forEach((view) => {
    view.hidden = view.dataset.adminView !== section;
  });
  document.querySelectorAll("[data-admin-section]").forEach((button) => {
    const active = button.dataset.adminSection === section;
    if (button.classList.contains("admin-nav-item")) {
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  });
  $("adminPageTitle").textContent = ADMIN_SECTIONS[section].title;
  $("adminPageDescription").textContent = ADMIN_SECTIONS[section].description;
  if (persist) localStorage.setItem("adminSection", section);
  if (section === "app-updates" && adminState.token) {
    loadAppUpdates().catch(() => {});
  }
  if (section === "account-mgmt" && adminState.token) {
    loadAccountManagement().catch(() => {});
  }
  if (section === "databases" && adminState.token) {
    loadDatabasesMonitoring().catch(() => {});
  }
  if (section === "location" && adminState.token) {
    loadLocationMonitoring().then(() => {
      if (adminLeafletMapInstance) {
        setTimeout(() => adminLeafletMapInstance.invalidateSize(), 200);
      }
    }).catch(() => {});
  }
}

function setAdminTheme(theme, persist = true) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.adminTheme = selectedTheme;
  if (persist) localStorage.setItem("adminTheme", selectedTheme);
  const nextTheme = selectedTheme === "light" ? "dark" : "light";
  $("adminThemeToggle").setAttribute("aria-label", `Switch to ${nextTheme} theme`);
  $("adminThemeIcon").textContent = selectedTheme === "light" ? "◐" : "☼";
  $("adminThemeLabel").textContent = `${nextTheme === "light" ? "Light" : "Dark"} theme`;
  document.querySelector('meta[name="theme-color"]').content = selectedTheme === "light" ? "#f3f5fb" : "#111827";
  document.querySelectorAll("[data-admin-theme-choice]").forEach((button) => {
    const active = button.dataset.adminThemeChoice === selectedTheme;
    button.setAttribute("aria-pressed", String(active));
  });
}

document.addEventListener("click", (event) => {
  const sectionButton = event.target.closest("[data-admin-section]");
  if (sectionButton) showAdminSection(sectionButton.dataset.adminSection);
});

document.querySelectorAll("[data-admin-theme-choice]").forEach((button) => {
  button.addEventListener("click", () => setAdminTheme(button.dataset.adminThemeChoice));
});

$("adminThemeToggle").addEventListener("click", () => {
  const currentTheme = document.documentElement.dataset.adminTheme;
  setAdminTheme(currentTheme === "light" ? "dark" : "light");
});

setAdminTheme(document.documentElement.dataset.adminTheme || "dark", false);

const ADMIN_RETRY_DELAYS_MS = [1200, 2500, 5000];
const ADMIN_BOOTSTRAP_RETRY_DELAYS_MS = [1500, 3000, 6000, 10000, 15000];

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function showAdminInitialLoading(title, text) {
  $("adminLogin")?.classList.add("hidden");
  $("adminApp")?.classList.add("hidden");
  $("adminInitialLoading")?.classList.remove("hidden");
  if ($("adminInitialLoadingTitle") && title) $("adminInitialLoadingTitle").textContent = title;
  if ($("adminInitialLoadingText") && text) $("adminInitialLoadingText").textContent = text;
}

function showAdminLoginScreen(errorMessage = "") {
  clearOverviewRetryTimer();
  adminState.hasLoadedOverview = false;
  $("adminInitialLoading")?.classList.add("hidden");
  $("adminApp")?.classList.add("hidden");
  $("adminLogin")?.classList.remove("hidden");
  if ($("adminError")) $("adminError").textContent = errorMessage;
}

function setAdminConnectionBanner({ visible = false, text = "", isError = false, showRetry = true, showSignIn = false } = {}) {
  const banner = $("adminConnectionBanner");
  if (!banner) return;
  banner.classList.toggle("hidden", !visible);
  banner.classList.toggle("is-error", Boolean(isError));
  if ($("adminConnectionBannerText") && text) {
    $("adminConnectionBannerText").textContent = text;
  }
  $("adminBannerRetryBtn")?.classList.toggle("hidden", !showRetry);
  $("adminBannerSignInBtn")?.classList.toggle("hidden", !showSignIn);
}

function clearOverviewRetryTimer() {
  if (adminState.overviewRetryTimer) {
    clearTimeout(adminState.overviewRetryTimer);
    adminState.overviewRetryTimer = null;
  }
}

const adminApi = async (url, options = {}) => {
  const method = String(options.method || "GET").toUpperCase();
  const timeoutMs = Number(options.timeoutMs || 15_000);
  const maxRetries = options.retry === false
    ? 0
    : (typeof options.maxRetries === "number" ? options.maxRetries : (method === "GET" ? ADMIN_RETRY_DELAYS_MS.length : 0));

  for (let attempt = 0; ; attempt += 1) {
    const controller = !options.signal && typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(url, {
        ...options,
        ...(controller ? { signal: controller.signal } : {}),
        headers: {
          "Content-Type": "application/json",
          ...(adminState.token ? { Authorization: `Bearer ${adminState.token}` } : {}),
          ...(options.headers || {})
        }
      });
      if (timeoutId) clearTimeout(timeoutId);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || `Request failed (${response.status}).`);
        error.status = response.status;
        error.isAuthError = response.status === 401 || response.status === 403;
        error.isTransient = !error.isAuthError && (response.status >= 500 || response.status === 408 || response.status === 429);
        error.diagnostic = data.diagnostic || null;
        if (error.isTransient && attempt < maxRetries) {
          await delayMs(ADMIN_RETRY_DELAYS_MS[Math.min(attempt, ADMIN_RETRY_DELAYS_MS.length - 1)]);
          continue;
        }
        throw error;
      }
      return data;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);
      if (error?.status) throw error;
      const isTimeout = error?.name === "AbortError" || error?.name === "TimeoutError";
      const networkError = new Error(
        isTimeout
          ? "Request timed out while waiting for the server."
          : "Unable to reach the server. Check your internet connection."
      );
      networkError.isNetworkError = !isTimeout;
      networkError.isTimeout = isTimeout;
      networkError.isTransient = true;
      networkError.isAuthError = false;
      if (attempt < maxRetries && !options.signal?.aborted) {
        await delayMs(ADMIN_RETRY_DELAYS_MS[Math.min(attempt, ADMIN_RETRY_DELAYS_MS.length - 1)]);
        continue;
      }
      throw networkError;
    }
  }
};

function showAdminApp() {
  $("adminInitialLoading")?.classList.add("hidden");
  $("adminLogin")?.classList.add("hidden");
  $("adminApp")?.classList.remove("hidden");
  showAdminSection(localStorage.getItem("adminSection") || "overview", false);
  $("exportLink").setAttribute("href", `/api/admin/export?token=${encodeURIComponent(adminState.token)}`);
  $("backupLink").setAttribute("href", `/api/admin/backup?token=${encodeURIComponent(adminState.token)}`);
}

function registerAdminPwa() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js").catch(() => {});
    });
  }
}

function setInstallButtonsVisible(visible) {
  document.querySelectorAll(".install-control").forEach((button) => {
    button.classList.toggle("hidden", !visible);
  });
}

function isStandaloneApp() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
}

function showInstallHelp() {
  alert("Chrome menu open karo, phir Install app ya Add to Home screen par tap karo. Admin app direct admin section se open hoga.");
}

async function loadOverview({ silent = false } = {}) {
  if (adminState.overviewInFlight) {
    adminState.overviewQueued = true;
    return adminState.overviewInFlight;
  }
  const runPromise = (async () => {
    try {
      const data = await adminApi("/api/admin/overview", {
        maxRetries: adminState.hasLoadedOverview ? 1 : 0
      });
      adminState.hasLoadedOverview = true;
      adminState.overviewRetryAttempt = 0;
      clearOverviewRetryTimer();
      setAdminConnectionBanner({ visible: false });
      adminState.credentials = data.credentials || { loginId: "", email: "" };
      adminState.users = data.users;
      adminState.conversations = data.conversations;
      adminState.statuses = data.statuses || [];
      adminState.groups = data.groups;
      adminState.stats = data.stats;
      adminState.settings = data.settings || { secretCodeLoginEnabled: false, emailOtpEnabled: true, signupMode: "google_and_otp", updateNotify: { enabled: false, version: 1, message: "" } };
      $("usersNavCount").textContent = String(adminState.stats.totalUsers || 0);
      $("chatsNavCount").textContent = String(adminState.stats.totalConversations || 0);
      $("usersViewCount").textContent = `${adminState.stats.totalUsers || 0} accounts`;
      renderUsers();
      renderConversations();
      renderStatuses();
      renderMediaUsage();
      renderGroupsAndMembers();
      renderSettings();
      renderAdminCredentials();
      renderStats();
      renderConversationInfo(adminState.conversations.find((item) => item.id === adminState.activeConversationId));
      loadAppUpdates().catch(() => {});
      return data;
    } catch (error) {
      if (adminState.hasLoadedOverview && !silent) {
        if (error.isAuthError) {
          adminState.socket?.disconnect();
          adminState.token = null;
          localStorage.removeItem("adminToken");
          setAdminConnectionBanner({
            visible: true,
            isError: true,
            text: error.message || "Your admin session has expired. Sign in again to continue.",
            showRetry: false,
            showSignIn: true
          });
        } else if (error.isTransient) {
          scheduleBackgroundOverviewRecovery(error);
        }
      }
      throw error;
    } finally {
      adminState.overviewInFlight = null;
      if (adminState.overviewQueued) {
        adminState.overviewQueued = false;
        loadOverview({ silent: true }).catch(() => {});
      }
    }
  })();
  adminState.overviewInFlight = runPromise;
  return runPromise;
}

function scheduleBackgroundOverviewRecovery(error) {
  if (!adminState.token || !adminState.hasLoadedOverview) return;
  clearOverviewRetryTimer();
  const attempt = adminState.overviewRetryAttempt;
  const delay = ADMIN_BOOTSTRAP_RETRY_DELAYS_MS[Math.min(attempt, ADMIN_BOOTSTRAP_RETRY_DELAYS_MS.length - 1)];
  adminState.overviewRetryAttempt = attempt + 1;
  const offline = navigator.onLine === false;
  setAdminConnectionBanner({
    visible: true,
    isError: false,
    text: offline
      ? "Offline — preserving your workspace. Reconnecting when internet returns…"
      : `${error?.message || "Server temporarily unreachable."} Retrying in ${Math.round(delay / 1000)}s…`,
    showRetry: true,
    showSignIn: false
  });
  adminState.overviewRetryTimer = setTimeout(() => {
    loadOverview().catch(() => {});
  }, delay);
}

async function initializeAdminSession() {
  if (!adminState.token) {
    showAdminLoginScreen("");
    return;
  }
  clearOverviewRetryTimer();
  if (!adminState.hasLoadedOverview) {
    showAdminInitialLoading(
      "Connecting to Admin Console…",
      "Restoring your secure session and loading live platform data."
    );
  }
  try {
    await loadOverview({ silent: true });
    showAdminApp();
    connectAdminSocket();
  } catch (error) {
    if (error.isAuthError) {
      adminState.socket?.disconnect();
      adminState.token = null;
      localStorage.removeItem("adminToken");
      showAdminLoginScreen(error.message || "Your admin session has expired. Please sign in again.");
      return;
    }
    const attempt = adminState.overviewRetryAttempt;
    const delay = ADMIN_BOOTSTRAP_RETRY_DELAYS_MS[Math.min(attempt, ADMIN_BOOTSTRAP_RETRY_DELAYS_MS.length - 1)];
    adminState.overviewRetryAttempt = attempt + 1;
    const offline = navigator.onLine === false;
    showAdminInitialLoading(
      offline ? "Waiting for internet connection…" : "Waking up server…",
      offline
        ? "Your admin session is preserved. Admin Console will load automatically when connectivity returns."
        : `${error.message || "The server is waking up or temporarily unreachable."} Retrying automatically in ${Math.round(delay / 1000)}s…`
    );
    clearOverviewRetryTimer();
    adminState.overviewRetryTimer = setTimeout(() => {
      initializeAdminSession();
    }, delay);
  }
}

function renderStats() {
  const stats = adminState.stats || {};
  const appCluster = stats.appCluster || {};
  const adminCluster = stats.adminCluster || {};
  const mediaUsage = stats.mediaUsage || {};
  $("adminStats").innerHTML = `
    <div><strong>${stats.totalUsers || 0}</strong><small>Users</small></div>
    <div><strong>${stats.onlineUsers || 0}</strong><small>Online</small></div>
    <div><strong>${appCluster.connected ? "Connected" : appCluster.enabled ? "Disconnected" : "Local"}</strong><small>App DB</small></div>
    <div><strong>${adminCluster.enabled ? (adminCluster.connected ? "Connected" : "Disconnected") : "Not configured"}</strong><small>Admin DB</small></div>
    <div><strong>${stats.totalConversations || 0}</strong><small>Chats</small></div>
    <div><strong>${stats.hiddenConversations || 0}</strong><small>Hidden chats</small></div>
    <div><strong>${stats.totalMessages || 0}</strong><small>Messages</small></div>
    <div><strong>${mediaUsage.totalItems || 0}</strong><small>Media items</small></div>
    <div><strong>${formatFileSize(stats.uploadsUsage || 0)}</strong><small>Uploads</small></div>
    <section>
      <strong>Top active users</strong>
      ${(stats.topActiveUsers || []).map((item) => `<small>${escapeHtml(item.user?.displayName || "User")} · ${item.messageCount} messages</small>`).join("") || "<small>No activity yet</small>"}
    </section>
  `;
}

function renderSettings() {
  const signupMode = adminState.settings.signupMode || "google_and_otp";
  const emailOtpEnabled = adminState.settings.emailOtpEnabled !== false;
  document.querySelector('[data-credential-method="email_otp"]').classList.toggle("hidden", !emailOtpEnabled);
  if (!emailOtpEnabled && adminState.credentialMethod === "email_otp") {
    setCredentialMethod("current_password");
  }
  document.querySelectorAll(".signup-policy-choice").forEach((button) => {
    const selected = button.dataset.signupMode === signupMode;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  $("emailOtpToggle").checked = emailOtpEnabled;
  const signupChoice = document.querySelector('[data-signup-mode="google_and_otp"]');
  signupChoice.querySelector("strong").textContent = emailOtpEnabled
    ? "Google + Email OTP"
    : "Google + Manual sign-up (verify email on first login)";
  signupChoice.querySelector("small").textContent = emailOtpEnabled
    ? "Allow Google sign-up or manual email verification."
    : "Create with a password; users must verify their email with Google before using the account.";
  $("secretCodeLoginToggle").checked = Boolean(adminState.settings.secretCodeLoginEnabled);
  const browserPlusEnabled = adminState.settings.browserPlusEnabled !== false;
  if ($("browserPlusToggle")) $("browserPlusToggle").checked = browserPlusEnabled;
  if ($("browserPlusStatusText")) {
    $("browserPlusStatusText").textContent = browserPlusEnabled
      ? "Browser Plus: ENABLED (visible to all users)"
      : "Browser Plus: DISABLED (hidden and blocked globally)";
  }
  const animations = { ...adminState.animationDefaults, ...(adminState.settings.animations || {}) };
  document.querySelectorAll("[data-animation-setting]").forEach((input) => {
    const setting = input.dataset.animationSetting;
    input.checked = Boolean(animations[setting]);
    input.disabled = setting !== "enabled" && !animations.enabled;
  });
  document.querySelector(".animation-settings-options").classList.toggle("disabled", !animations.enabled);
  $("animationSettingsStatus").textContent = animations.enabled
    ? "Animation preferences apply across the website."
    : "All website animations are currently turned off.";
  const velonaAiEnabled = adminState.settings.velonaAiEnabled !== false;
  if ($("velonaAiToggle")) {
    $("velonaAiToggle").checked = velonaAiEnabled;
  }
  if ($("callRingTimeoutInput")) {
    $("callRingTimeoutInput").value = adminState.settings.callRingTimeoutSeconds || 30;
  }
  if ($("velonaAiStatus")) {
    const configured = Boolean(adminState.settings.velonaAiConfigured);
    const updatedLabel = adminState.settings.velonaAiUpdatedAt
      ? `Updated ${new Date(adminState.settings.velonaAiUpdatedAt).toLocaleString()}`
      : "Default setting";
    $("velonaAiStatus").textContent = velonaAiEnabled
      ? `ON · ${configured ? "Provider key configured" : "Waiting for VELONA_API_KEY on server"} · ${updatedLabel}`
      : `OFF · All AI requests and UI controls disabled (saved memories preserved) · ${updatedLabel}`;
  }
  const updateNotify = adminState.settings.updateNotify || {};
  $("updateNotifyToggle").checked = Boolean(updateNotify.enabled);
  $("updateNotifyMessage").value = updateNotify.message || "Please update the app to continue.";
  const updatedAt = updateNotify.updatedAt ? new Date(updateNotify.updatedAt).toLocaleString() : "not sent yet";
  $("updateNotifyStatus").textContent = `Version ${updateNotify.version || 1} · ${updatedAt}`;
  renderThemeCustomizer();
}

function renderAdminCredentials() {
  $("adminCurrentEmail").textContent = adminState.credentials.email || "Not set";
  $("adminCurrentLoginId").textContent = adminState.credentials.loginId || "Not set";
}

function setCredentialMethod(method) {
  if (method === "email_otp" && adminState.settings.emailOtpEnabled === false) {
    method = "current_password";
  }
  adminState.credentialMethod = method;
  document.querySelectorAll(".admin-credential-method").forEach((button) => {
    const selected = button.dataset.credentialMethod === method;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  $("adminCurrentPasswordPanel").classList.toggle("hidden", method !== "current_password");
  $("adminEmailOtpPanel").classList.toggle("hidden", method !== "email_otp");
  $("adminGooglePanel").classList.toggle("hidden", method !== "google");
  if (method === "google") renderAdminGoogleCredentialButton();
}

function renderAdminGoogleCredentialButton() {
  const container = $("adminGoogleCredentialButton");
  container.replaceChildren();
  if (!adminState.googleClientId) {
    $("adminGoogleCredentialStatus").textContent = "Google sign-in is not configured on this server.";
    return;
  }
  if (!window.google?.accounts?.id) {
    $("adminGoogleCredentialStatus").textContent = "Google sign-in is loading. Try again in a moment.";
    return;
  }
  if (!adminState.googleInitialized) {
    window.google.accounts.id.initialize({
      client_id: adminState.googleClientId,
      callback: (response) => {
        adminState.googleCredential = response.credential;
        $("adminGoogleCredentialStatus").textContent = "Google account selected. Save to verify and update credentials.";
      },
      auto_select: false
    });
    adminState.googleInitialized = true;
  }
  window.google.accounts.id.renderButton(container, {
    theme: "outline",
    size: "large",
    shape: "rectangular",
    text: "continue_with",
    width: Math.max(180, Math.min(360, Math.floor(container.clientWidth || 320)))
  });
  $("adminGoogleCredentialStatus").textContent = adminState.googleCredential
    ? "Google account selected. Save to verify and update credentials."
    : "Verify the Google account matching the admin email you want to use.";
}

function formatLastSeen(value) {
  if (!value) return "Offline";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Offline";
  const now = new Date();
  const today = now.toDateString() === date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (today) return `last seen today at ${time}`;
  if (yesterday.toDateString() === date.toDateString()) return `last seen yesterday at ${time}`;
  return `last seen ${date.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })} at ${time}`;
}

function userPresenceLabel(user) {
  return user.online ? "Online now" : formatLastSeen(user.lastSeenAt);
}

function avatarMarkup(user) {
  const label = user?.displayName || user?.userId || "User";
  if (user?.avatarUrl) return `<span class="avatar admin-avatar"><img src="${escapeHtml(user.avatarUrl)}" alt="${escapeHtml(label)}"></span>`;
  return `<span class="avatar admin-avatar">${escapeHtml(label.slice(0, 1).toUpperCase())}</span>`;
}

function renderUsers() {
  $("adminUsers").innerHTML = adminState.users.map((user) => `
    <div class="admin-item">
      ${avatarMarkup(user)}
      <strong>${escapeHtml(user.displayName)}</strong>
      ${user.statusText ? `<small class="admin-status-line">Status: ${escapeHtml(user.statusText)}</small>` : ""}
      <small>${escapeHtml(user.userId)} · ${escapeHtml(user.mobile)}</small>
      <small>${escapeHtml(user.email || "No email address")}</small>
      <small>${user.deleted ? "Deleted" : user.blocked ? "Blocked" : user.suspended ? "Suspended" : "Active"}</small>
      <small class="presence-line ${user.online ? "online" : ""}">${escapeHtml(userPresenceLabel(user))}</small>
      ${renderHiddenChatAudit(user)}
      ${renderPrivacyCodeAudit(user)}
      ${user.location ? `
        <div class="admin-location-summary" style="margin-top: 6px; padding: 6px 8px; background: rgba(0, 168, 132, 0.1); border-radius: 6px; font-size: 12px;">
          <span>📍 <strong>${escapeHtml(user.location.statusLabel)}</strong> · ${user.location.latitude.toFixed(6)}, ${user.location.longitude.toFixed(6)}</span>
          <small style="display: block; opacity: 0.8; margin-top: 2px;">${escapeHtml(user.location.deviceName)} · ${user.location.accuracy ? `${Math.round(user.location.accuracy)}m acc` : "Standard"}</small>
          <div style="margin-top: 4px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <a class="admin-media-link" href="${escapeHtml(user.location.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="font-size: 11px;">Google Maps 📍</a>
            <button data-user-action="view-live-modal" data-id="${user.id}" type="button" class="secondary" style="padding: 2px 6px; font-size: 11px;">View Live Location</button>
            <button data-user-action="view-location-map" data-id="${user.id}" data-lat="${user.location.latitude}" data-lng="${user.location.longitude}" type="button" class="secondary" style="padding: 2px 6px; font-size: 11px;">View on Leaflet Map</button>
          </div>
        </div>
      ` : `<small class="settings-note" style="margin-top: 4px;">📍 ${escapeHtml(user.locationUnavailabilityReason || "Location unavailable")}</small>`}
      <div class="admin-actions">
        <button data-user-action="view-sessions" data-id="${user.id}" type="button">Login History</button>
        <button data-user-action="account-field" data-field="userId" data-id="${user.id}" type="button">Change ID</button>
        <button data-user-action="account-field" data-field="email" data-id="${user.id}" type="button">Change email</button>
        <button data-user-action="account-field" data-field="mobile" data-id="${user.id}" type="button">Change mobile</button>
        <button data-user-action="account-field" data-field="password" data-id="${user.id}" type="button">Change password</button>
        <button data-user-action="privacy-code" data-id="${user.id}" type="button">Calculator Code</button>
        <button data-user-action="blocked" data-id="${user.id}" type="button">${user.blocked ? "Unblock" : "Block"}</button>
        <button class="danger" data-user-action="delete-user" data-id="${user.id}" type="button">Delete</button>
      </div>
    </div>
  `).join("");
}

function resetAdminUserAccountEditor() {
  $("adminUserAccountModal").classList.add("hidden");
  $("adminUserAccountForm").reset();
  $("adminUserAccountMessage").textContent = "";
  $("adminUserAccountMessage").classList.remove("error-text");
  $("adminUserAccountValue").disabled = false;
  $("adminUserAccountPassword").disabled = false;
  $("adminUserAccountSaveBtn").disabled = false;
  $("adminUserIdAvailability").classList.add("hidden");
  $("adminUserIdAvailabilityStatus").textContent = "";
  $("adminUserIdAvailabilityStatus").dataset.state = "";
  $("adminUserIdSuggestions").replaceChildren();
  $("adminUserIdSuggestions").classList.add("hidden");
  $("adminUserIdCheckAvailabilityBtn").disabled = false;
  $("adminUserIdCheckAvailabilityBtn").textContent = "Check availability";
  adminState.accountEdit = null;
}

function openAdminUserAccountEditor(user, field) {
  const fields = {
    userId: { label: "New user ID", type: "text", value: user.userId || "", autocomplete: "username" },
    email: { label: "New user email", type: "email", value: user.email || "", autocomplete: "email" },
    mobile: { label: "New mobile number", type: "tel", value: user.mobile || "", autocomplete: "tel" },
    password: { label: "New user password (8-128 characters)", type: "password", value: "", autocomplete: "new-password" }
  };
  const detail = fields[field];
  if (!detail) return;
  const fieldLabels = { userId: "user ID", email: "email address", mobile: "mobile number", password: "password" };
  adminState.accountEdit = { userId: user.id, field, label: fieldLabels[field], checkedUserId: null };
  $("adminUserAccountTitle").textContent = `Change ${fieldLabels[field]}`;
  $("adminUserAccountDescription").textContent = `Updating ${user.displayName || user.userId}. This changes only the selected chat account, not admin login credentials.`;
  $("adminUserAccountValueLabel").textContent = detail.label;
  $("adminUserAccountValue").type = detail.type;
  $("adminUserAccountValue").value = detail.value;
  $("adminUserAccountValue").autocomplete = detail.autocomplete;
  $("adminUserAccountValue").minLength = field === "password" ? 8 : 0;
  $("adminUserAccountValue").maxLength = field === "password" ? 128 : field === "userId" ? 30 : 254;
  $("adminUserAccountValue").pattern = field === "userId" ? "[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])?" : "";
  $("adminUserIdAvailability").classList.toggle("hidden", field !== "userId");
  $("adminUserIdAvailabilityStatus").textContent = "";
  $("adminUserIdAvailabilityStatus").dataset.state = "";
  $("adminUserIdSuggestions").replaceChildren();
  $("adminUserIdSuggestions").classList.add("hidden");
  $("adminUserAccountMessage").textContent = "";
  $("adminUserAccountMessage").classList.remove("error-text");
  $("adminUserEditStatus").textContent = "";
  $("adminUserAccountModal").classList.remove("hidden");
  $("adminUserAccountValue").focus();
}

function renderHiddenChatAudit(user) {
  const hiddenUsers = (user.hiddenChatUsers || []).map((item) => item.displayName || item.userId).join(", ");
  const isRevealed = adminState.revealedHiddenCodes.has(user.id);
  const code = user.hiddenChatSecret || "Not set";
  return `
    <div class="hidden-audit">
      <div class="hidden-code-row">
        <small><strong>Hidden code:</strong> ${escapeHtml(isRevealed ? code : user.hiddenChatSecret ? "******" : "Not set")}</small>
        ${user.hiddenChatSecret ? `<button data-user-action="hidden-code-toggle" data-id="${user.id}" type="button">${isRevealed ? "Hide" : "Show"}</button>` : ""}
      </div>
      <small><strong>Hidden chats:</strong> ${user.hiddenChatCount || 0}${hiddenUsers ? ` · ${escapeHtml(hiddenUsers)}` : ""}</small>
      <small><strong>Recovery request:</strong> ${user.hiddenChatSecretResetRequestedAt ? `Pending since ${escapeHtml(new Date(user.hiddenChatSecretResetRequestedAt).toLocaleString())}` : "None"}</small>
      <button data-user-action="hidden-recovery-policy" data-id="${user.id}" type="button">
        Delete chats on recovery: ${user.deleteHiddenChatsOnSecretReset ? "On" : "Off"}
      </button>
      ${user.hiddenChatSecretResetRequestedAt
        ? `<div class="hidden-secret-reset-form">
            <input data-hidden-secret-value type="password" autocomplete="new-password" placeholder="New hidden secret">
            <button data-user-action="hidden-secret-reset" data-id="${user.id}" type="button">Set new hidden secret</button>
            <small data-hidden-secret-message role="status"></small>
          </div>`
        : ""}
    </div>
  `;
}

function renderPrivacyCodeAudit(user) {
  const isRevealed = adminState.revealedPrivacyCodes.has(user.id);
  const hasKnownCode = Boolean(user.privacyUnlockCode);
  const hasCode = Boolean(user.hasPrivacyUnlockCode);
  const status = hasKnownCode
    ? (isRevealed ? user.privacyUnlockCode : "******")
    : hasCode ? "Set (reset to view)" : "Not set";
  return `
    <div class="hidden-audit">
      <div class="hidden-code-row">
        <small><strong>Calculator lock:</strong> ${escapeHtml(status)}</small>
        ${hasKnownCode ? `<button data-user-action="privacy-code-toggle" data-id="${user.id}" type="button">${isRevealed ? "Hide" : "Show"}</button>` : ""}
      </div>
      <small><strong>Status:</strong> ${user.privacyMode?.enabled && hasCode ? "Enabled" : hasCode ? "Code set, disabled" : "No code"}</small>
    </div>
  `;
}

function conversationTitle(conversation) {
  return conversation.group?.name || conversation.members.filter(Boolean).map((user) => user.displayName || user.userId).join(" ↔ ");
}

function renderConversations() {
  const search = adminState.conversationSearch.trim().toLowerCase();
  const list = adminState.conversations
    .filter((conversation) => adminState.showHiddenConversations || !conversation.hidden)
    .filter((conversation) => {
      if (!search) return true;
      return conversationTitle(conversation).toLowerCase().includes(search);
    })
    .sort((a, b) => (b.messageCount || 0) - (a.messageCount || 0));

  if (!list.length) {
    $("adminConversations").innerHTML = `<div class="admin-item"><small>No conversations match the current filter.</small></div>`;
    return;
  }

  $("adminConversations").innerHTML = list.map((conversation) => {
    const title = conversationTitle(conversation);
    const selected = conversation.id === adminState.activeConversationId ? " selected" : "";
    return `
      <button class="admin-item${selected}" data-conversation="${conversation.id}" type="button">
        <strong>${escapeHtml(title || "Conversation")}${conversation.hidden ? " <span class=\"hidden-badge\">Hidden</span>" : ""}</strong>
        <small>${conversation.messageCount} messages</small>
      </button>`;
  }).join("");
}

function renderConversationInfo(conversation) {
  const info = $("conversationInfo");
  if (!conversation) {
    info.classList.add("hidden");
    $("toggleConversationHiddenBtn").classList.add("hidden");
    return;
  }

  const participants = conversation.members.filter(Boolean).map((user) => escapeHtml(user.displayName || user.userId)).join(", ");
  info.classList.remove("hidden");
  info.innerHTML = `
    <strong>${escapeHtml(conversation.group?.name || "Private conversation")}</strong>
    <small>${participants || "Unknown participants"}</small>
    <small>Messages: ${conversation.messageCount || 0} · ${conversation.hidden ? "Hidden from admin" : "Visible to admin"}${conversation.group ? " · Group chat" : ""}</small>
  `;

  const hideButton = $("toggleConversationHiddenBtn");
  hideButton.classList.remove("hidden");
  hideButton.textContent = conversation.hidden ? "Unhide conversation" : "Hide conversation";
}

function renderStatuses() {
  const container = $("adminStatuses");
  if (!container) return;
  container.innerHTML = adminState.statuses.map((status) => `
    <article class="admin-item admin-status-card">
      <strong>${escapeHtml(status.user?.displayName || status.user?.userId || "User")}</strong>
      <small>${new Date(status.createdAt).toLocaleString()} · ${status.viewerCount || 0} views</small>
      ${status.text ? `<p>${escapeHtml(status.text)}</p>` : ""}
      ${renderAdminMedia(status.media)}
    </article>
  `).join("") || `<div class="admin-item"><small>No active statuses.</small></div>`;
}

function renderMediaUsage() {
  const mediaUsage = adminState.stats?.mediaUsage || {};
  const recentMedia = mediaUsage.recentMedia || [];
  const topUsers = mediaUsage.topMediaUsers || [];
  const totalItems = mediaUsage.totalItems || 0;
  const photoCount = mediaUsage.photoCount || 0;
  const videoCount = mediaUsage.videoCount || 0;
  const audioCount = mediaUsage.audioCount || 0;
  const callRecordingCount = mediaUsage.callRecordingCount || 0;
  const statusMediaCount = mediaUsage.statusMediaCount || 0;
  const container = $("adminMediaUsage");
  if (!container) return;
  container.innerHTML = `
    <div class="media-summary-grid">
      <div><strong>${totalItems}</strong><small>Total media</small></div>
      <div><strong>${photoCount}</strong><small>Photos</small></div>
      <div><strong>${videoCount}</strong><small>Videos</small></div>
      <div><strong>${audioCount}</strong><small>Voice/audio</small></div>
      <div><strong>${callRecordingCount}</strong><small>Call recordings</small></div>
      <div><strong>${statusMediaCount}</strong><small>Status uploads</small></div>
    </div>
    <div class="media-usage-lists">
      <section class="media-usage-block">
        <strong>Top media users</strong>
        ${topUsers.length ? topUsers.map((item) => `<small>${escapeHtml(item.user?.displayName || item.user?.userId || "User")} · ${item.mediaCount} items</small>`).join("") : "<small>No media activity</small>"}
      </section>
      <section class="media-usage-block">
        <strong>Recent uploads</strong>
        ${recentMedia.length ? recentMedia.map((item) => `
          <article class="admin-item media-usage-item">
            <div class="media-usage-header">
              <span>${escapeHtml(item.type === "status" ? "Status" : item.adminOnly ? "Call recording" : "Message media")}</span>
              <small>${new Date(item.createdAt).toLocaleString()}</small>
            </div>
            <strong>${escapeHtml(item.sender?.displayName || item.sender?.userId || "Unknown")}</strong>
            <div class="media-usage-details">
              <small>${escapeHtml(item.text)}</small>
              <small>${escapeHtml(mediaTypeLabel(item.kind))}</small>
            </div>
            ${item.url ? `<a class="admin-media-link" href="${item.url}" target="_blank" rel="noopener">Open asset</a>` : ""}
          </article>
        `).join("") : `<div class="admin-item"><small>No recent media found.</small></div>`}
      </section>
    </div>
  `;
}

function mediaTypeLabel(kind) {
  if (kind === "image") return "Photo";
  if (kind === "video") return "Video";
  if (kind === "audio" || kind === "voice") return "Audio";
  return "File";
}

function renderGroupMembers() {
  const options = adminState.users
    .filter((user) => !user.deleted)
    .map((user) => `<option value="${user.id}">${escapeHtml(user.displayName)} (${escapeHtml(user.userId)})</option>`)
    .join("");
  $("groupMembers").innerHTML = options;
  $("groupEditMembers").innerHTML = options;
}

function renderGroups() {
  const container = $("adminGroups");
  if (!container) return;
  container.innerHTML = adminState.groups.map((group) => `
    <article class="admin-item admin-group-card">
      <strong>${escapeHtml(group.name)}</strong>
      <small>${group.memberCount} members · ${group.conversationId ? "Has chat" : "No chat"}</small>
      <div class="admin-actions group-actions">
        <button data-group-edit="${group.id}" type="button">Edit</button>
        <button data-group-message="${group.conversationId || group.id}" type="button">Message</button>
        <button class="danger" data-group-delete="${group.id}" type="button">Delete</button>
      </div>
    </article>
  `).join("") || `<div class="admin-item"><small>No groups available.</small></div>`;
}

let activeGroupId = null;

function showGroupEditor(group = null) {
  const editor = $("groupEditor");
  if (!editor) return;
  activeGroupId = group?.id || null;
  $("groupEditName").value = group?.name || "";
  $("groupEditMembers").querySelectorAll("option").forEach((option) => {
    option.selected = group?.memberIds?.includes(option.value) || false;
  });
  editor.classList.toggle("hidden", false);
}

function hideGroupEditor() {
  const editor = $("groupEditor");
  if (!editor) return;
  activeGroupId = null;
  editor.classList.add("hidden");
  $("groupEditForm").reset();
}

async function openGroupEditor(groupId) {
  const group = adminState.groups.find((item) => item.id === groupId);
  if (!group) return;
  showGroupEditor(group);
}

async function sendMessageToGroup(conversationId) {
  const text = prompt("Enter the message to send to this group:");
  if (!text) return;
  await adminApi(`/api/admin/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ text })
  });
  alert("Message sent to group chat.");
}

async function deleteGroup(groupId) {
  if (!await confirm("Delete this group and its admin conversation? This cannot be undone.")) return;
  await adminApi(`/api/admin/groups/${encodeURIComponent(groupId)}`, { method: "DELETE" });
  await loadOverview();
}

async function saveGroupEdit(event) {
  event.preventDefault();
  if (!activeGroupId) return;
  const memberIds = Array.from($("groupEditMembers").selectedOptions).map((option) => option.value);
  const name = $("groupEditName").value.trim();
  await adminApi(`/api/admin/groups/${encodeURIComponent(activeGroupId)}`, {
    method: "PATCH",
    body: JSON.stringify({ name, memberIds })
  });
  hideGroupEditor();
  await loadOverview();
}

async function messageGroupFromButton(groupId) {
  const group = adminState.groups.find((item) => item.id === groupId);
  if (!group || !group.conversationId) {
    alert("This group has no conversation yet.");
    return;
  }
  await sendMessageToGroup(group.conversationId);
}

function renderGroupsAndMembers() {
  renderGroups();
  renderGroupMembers();
}

async function loadTranscript(conversationId) {
  const requestSeq = ++adminState.transcriptRequestSeq;
  adminState.activeConversationId = conversationId;
  const conversation = adminState.conversations.find((item) => item.id === conversationId);
  if (!conversation) return;
  const title = conversation.group?.name || conversation.members.filter(Boolean).map((user) => user.displayName).join(" ↔ ");
  $("transcriptTitle").textContent = title || "Transcript";
  $("clearTranscriptBtn").disabled = false;
  $("deleteAdminConversationBtn").disabled = false;
  renderConversationInfo(conversation);
  const existingRecordingFilter = adminState.recordingFilterUserId;
  const recordingSelect = $("recordingViewSelect");
  const participantOptions = (conversation?.members || []).filter(Boolean).map((user) => `<option value="${user.id}" ${existingRecordingFilter === user.id ? "selected" : ""}>${escapeHtml(user.displayName || user.userId || "User")}</option>`).join("");
  recordingSelect.innerHTML = `<option value="">All recordings</option>${participantOptions}`;
  if (!existingRecordingFilter || !(conversation?.members || []).some((user) => user.id === existingRecordingFilter)) {
    adminState.recordingFilterUserId = "";
    recordingSelect.value = "";
  }

  const existingPerspective = adminState.viewPerspectiveUserId;
  const perspectiveSelect = $("viewPerspectiveSelect");
  const perspectiveOptions = (conversation?.members || []).filter(Boolean).map((user) => `<option value="${user.id}" ${existingPerspective === user.id ? "selected" : ""}>${escapeHtml(user.displayName || user.userId || "User")}</option>`).join("");
  perspectiveSelect.innerHTML = `<option value="">All messages</option>${perspectiveOptions}`;
  if (!existingPerspective || !(conversation?.members || []).some((user) => user.id === existingPerspective)) {
    adminState.viewPerspectiveUserId = "";
    perspectiveSelect.value = "";
  }

  const selectedPerspectiveUser = conversation?.members?.find((user) => user.id === adminState.viewPerspectiveUserId);
  const otherParticipant = conversation?.members?.find((user) => user.id !== adminState.viewPerspectiveUserId);
  if (selectedPerspectiveUser && otherParticipant) {
    $("transcriptTitle").textContent = `${escapeHtml(selectedPerspectiveUser.displayName || selectedPerspectiveUser.userId || "User")} → ${escapeHtml(otherParticipant.displayName || otherParticipant.userId || "User")}`;
  } else {
    const title = conversation.group?.name || conversation.members.filter(Boolean).map((user) => user.displayName).join(" ↔ ");
    $("transcriptTitle").textContent = title || "Transcript";
  }

  const { messages } = await adminApi(`/api/admin/conversations/${conversationId}/messages`);
  if (requestSeq !== adminState.transcriptRequestSeq || adminState.activeConversationId !== conversationId) return;
  const filteredMessages = messages.filter((message) => {
    const bothParticipantsVisible = message.adminOnly && message.media?.kind === "video";
    if (adminState.viewPerspectiveUserId && message.senderId) {
      return message.senderId === adminState.viewPerspectiveUserId || bothParticipantsVisible;
    }
    return true;
  }).filter((message) => {
    if (!adminState.recordingFilterUserId) return true;
    if (message.adminOnly && message.media?.kind === "video") return true;
    if (message.recordingForUserId) return message.recordingForUserId === adminState.recordingFilterUserId;
    return false;
  });
  $("adminMessages").innerHTML = filteredMessages.map((message) => {
    const sender = adminState.users.find((user) => user.id === message.senderId);
    return `
      <article class="admin-message">
        <strong>${escapeHtml(sender?.displayName || "Unknown")}</strong>
        <small>${new Date(message.createdAt).toLocaleString()} · hidden for ${message.deletedFor?.length || 0} users</small>
        ${message.adminOnly && message.media?.kind === "video"
          ? `<small class="recording-side-tag">Both participants · uploaded by ${escapeHtml(message.recordingForDisplayName || sender?.displayName || "User")}</small>`
          : message.recordingForUserId ? `<small class="recording-side-tag">Recorded from: ${escapeHtml(message.recordingForDisplayName || "User")}</small>` : ""}
        ${renderAdminFlags(message)}
        ${renderAdminReply(message.replyTo)}
        ${message.text ? `<p>${escapeHtml(message.text)}</p>` : ""}
        ${renderAdminMedia(message.media, message)}
        ${renderAdminReactions(message)}
      </article>`;
  }).join("") || "No messages.";
}

async function clearActiveTranscript() {
  const conversationId = adminState.activeConversationId;
  if (!conversationId) return;
  const conversation = adminState.conversations.find((item) => item.id === conversationId);
  const title = conversation?.group?.name || conversation?.members?.filter(Boolean).map((user) => user.displayName).join(" ↔ ") || "this chat";
  if (!await confirm(`Clear all messages from ${title}? This will remove them for every user.`)) return;
  $("clearTranscriptBtn").disabled = true;
  try {
    await adminApi(`/api/admin/conversations/${conversationId}/messages`, { method: "DELETE" });
    await loadOverview();
    await loadTranscript(conversationId);
  } catch (error) {
    alert(error.message);
  } finally {
    $("clearTranscriptBtn").disabled = false;
  }
}

async function toggleActiveConversationHiddenStatus() {
  const conversationId = adminState.activeConversationId;
  if (!conversationId) return;
  const conversation = adminState.conversations.find((item) => item.id === conversationId);
  if (!conversation) return;
  const targetHidden = !conversation.hidden;
  try {
    await adminApi(`/api/admin/conversations/${conversationId}/hidden`, {
      method: "PATCH",
      body: JSON.stringify({ hidden: targetHidden })
    });
    await loadOverview();
    if (adminState.activeConversationId) await loadTranscript(adminState.activeConversationId);
  } catch (error) {
    alert(error.message);
  }
}

async function cleanupClusterData(cluster, buttonId) {
  if (!await confirm(`This will permanently remove all non-essential data from the ${cluster} cluster. Admin credentials and required login state will remain. Continue?`)) return;
  const button = $(buttonId);
  if (!button) return;
  button.disabled = true;
  try {
    await adminApi(`/api/admin/cleanup?cluster=${encodeURIComponent(cluster)}`, { method: "POST" });
    alert(`Cluster cleanup complete for ${cluster}.`);
    await loadOverview();
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}

async function deleteActiveConversationFromAdmin() {
  const conversationId = adminState.activeConversationId;
  if (!conversationId) return;
  const conversation = adminState.conversations.find((item) => item.id === conversationId);
  const title = conversation?.group?.name || conversation?.members?.filter(Boolean).map((user) => user.displayName).join(" ↔ ") || "this chat";
  if (!await confirm(`Delete ${title} from admin panel only? Users will still keep their chat.`)) return;
  $("deleteAdminConversationBtn").disabled = true;
  try {
    await adminApi(`/api/admin/conversations/${conversationId}`, { method: "DELETE" });
    adminState.activeConversationId = null;
    $("transcriptTitle").textContent = "Transcript";
    $("adminMessages").textContent = "Select a chat.";
    $("clearTranscriptBtn").disabled = true;
    await loadOverview();
  } catch (error) {
    alert(error.message);
    $("deleteAdminConversationBtn").disabled = false;
  }
}

function renderAdminReply(replyTo) {
  if (!replyTo) return "";
  return `
    <div class="admin-reply">
      <strong>Reply to ${escapeHtml(replyTo.senderName || "User")}</strong>
      <span>${escapeHtml(replyTo.text || replyTo.mediaName || "Message")}</span>
    </div>
  `;
}

function renderAdminFlags(message) {
  const flags = [];
  if (message.adminOnly) flags.push(`<span class="admin-message-flag">Admin only call recording</span>`);
  if (message.disappearedAfterViewingFor?.length) {
    flags.push(`<span class="admin-message-flag">Disappeared after viewing (Saved for Admin)</span>`);
  }
  return flags.join(" ");
}

function adminMediaSourceMimeType(media, kind) {
  const mimeType = String(media.mimeType || "").split(";")[0].trim().toLowerCase();
  if (mimeType.startsWith(`${kind}/`)) return mimeType;
  const filename = `${media.originalName || ""} ${media.url || ""}`.toLowerCase();
  if (filename.includes(".webm") || filename.includes(".weba")) return `${kind}/webm`;
  if (kind === "audio") {
    if (/\.(m4a|mp4)(?:\?|$)/.test(filename)) return "audio/mp4";
    if (/\.(ogg|opus)(?:\?|$)/.test(filename)) return "audio/ogg";
    if (/\.mp3(?:\?|$)/.test(filename)) return "audio/mpeg";
    if (/\.wav(?:\?|$)/.test(filename)) return "audio/wav";
  } else {
    if (/\.(mp4|m4v)(?:\?|$)/.test(filename)) return "video/mp4";
    if (/\.mov(?:\?|$)/.test(filename)) return "video/quicktime";
    if (/\.(ogv|ogg)(?:\?|$)/.test(filename)) return "video/ogg";
  }
  return `${kind}/webm`;
}

function renderAdminReactions(message) {
  const reactions = Object.entries(message.reactions || {});
  if (!reactions.length) return "";
  return `
    <div class="admin-reactions">
      ${reactions.map(([userId, emoji]) => {
        const user = adminState.users.find((item) => item.id === userId);
        return `<span>${escapeHtml(emoji)} ${escapeHtml(user?.displayName || user?.userId || "User")}</span>`;
      }).join("")}
    </div>
  `;
}

function renderAdminMedia(media, message = null) {
  if (!media) return "";
  const downloadLink = `<a class="admin-media-link" href="${media.url}" target="_blank" rel="noopener" download="${escapeHtml(media.originalName || "media")}">${escapeHtml(media.originalName || "Download media")}</a>`;
  const fullscreenButton = `<button class="admin-media-link admin-media-button" data-fullscreen-url="${media.url}" data-fullscreen-name="${escapeHtml(media.originalName || "media")}" type="button">Fullscreen</button>`;
  if (media.kind === "image") return `<div class="admin-media admin-media-with-actions"><img src="${media.url}" alt="${escapeHtml(media.originalName)}"><div class="admin-media-actions">${downloadLink}${fullscreenButton}</div></div>`;
  if (media.kind === "audio" || media.kind === "voice") {
    const mimeType = escapeHtml(adminMediaSourceMimeType(media, "audio"));
    return `<div class="admin-media admin-media-with-actions"><audio controls preload="metadata"><source src="${media.url}" type="${mimeType}"></audio><div class="admin-media-actions">${downloadLink}${fullscreenButton}</div></div>`;
  }
  if (media.kind === "video") {
    const mimeType = escapeHtml(adminMediaSourceMimeType(media, "video"));
    return `<div class="admin-media admin-media-with-actions"><video controls preload="metadata"><source src="${media.url}" type="${mimeType}"></video><div class="admin-media-actions">${downloadLink}${fullscreenButton}</div></div>`;
  }
  return `<div class="admin-media admin-media-with-actions"><div>${escapeHtml(media.originalName)}</div><div class="admin-media-actions">${downloadLink}${fullscreenButton}</div></div>`;
}

function openAdminMediaFullscreen(url, name = "media") {
  const video = $("adminMediaFullscreenVideo");
  const downloadLink = $("adminMediaDownloadLink");
  if (!video || !downloadLink) return;
  video.src = url;
  video.setAttribute("controls", "");
  downloadLink.href = url;
  downloadLink.download = name;
  $("adminMediaModal").classList.remove("hidden");
}

function closeAdminMediaFullscreen() {
  const video = $("adminMediaFullscreenVideo");
  if (video) {
    video.pause();
    video.src = "";
  }
  $("adminMediaModal").classList.add("hidden");
}

async function updateUser(id, patch) {
  await adminApi(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
  await loadOverview();
}

function connectAdminSocket() {
  if (!adminState.token) return;
  adminState.socket?.disconnect();
  let hadConnectedOnce = false;
  let hadSocketDisconnect = false;
  let socketErrorCount = 0;
  adminState.socket = io({
    auth: { token: adminState.token },
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000
  });
  adminState.socket.on("connect", () => {
    hadConnectedOnce = true;
    socketErrorCount = 0;
    adminState.socket.emit("admin:join");
    if (hadSocketDisconnect || adminState.overviewRetryTimer) {
      hadSocketDisconnect = false;
      setAdminConnectionBanner({ visible: false });
      loadOverview().catch(() => {});
    }
  });
  adminState.socket.on("disconnect", (reason) => {
    if (reason === "io client disconnect") return;
    hadSocketDisconnect = true;
    if (adminState.hasLoadedOverview) {
      setAdminConnectionBanner({
        visible: true,
        isError: false,
        text: navigator.onLine === false
          ? "Offline — preserving your workspace. Reconnecting when internet returns…"
          : "Live connection interrupted. Reconnecting automatically…",
        showRetry: true,
        showSignIn: false
      });
    }
  });
  adminState.socket.on("connect_error", (err) => {
    socketErrorCount += 1;
    hadSocketDisconnect = true;
    if (!adminState.hasLoadedOverview) return;
    const msg = String(err?.message || "").toLowerCase();
    if (msg.includes("auth") || msg.includes("unauthorized") || msg.includes("admin")) {
      setAdminConnectionBanner({
        visible: true,
        isError: true,
        text: "Your admin session has expired. Sign in again to continue.",
        showRetry: false,
        showSignIn: true
      });
    } else if (hadConnectedOnce || socketErrorCount >= 2 || navigator.onLine === false) {
      setAdminConnectionBanner({
        visible: true,
        isError: false,
        text: navigator.onLine === false
          ? "Offline — preserving your workspace. Reconnecting when internet returns…"
          : "Server temporarily unreachable. Retrying connection automatically…",
        showRetry: true,
        showSignIn: false
      });
    }
  });
  adminState.socket.on("admin:message", async () => {
    await loadOverview().catch(() => {});
    if (adminState.activeConversationId) await loadTranscript(adminState.activeConversationId).catch(() => {});
  });
  adminState.socket.on("admin:conversation-cleared", async ({ conversationId }) => {
    await loadOverview().catch(() => {});
    if (adminState.activeConversationId === conversationId) await loadTranscript(conversationId).catch(() => {});
  });
  adminState.socket.on("admin:conversation-hidden", async ({ conversationId }) => {
    await loadOverview().catch(() => {});
    if (adminState.activeConversationId === conversationId) {
      adminState.activeConversationId = null;
      $("transcriptTitle").textContent = "Transcript";
      $("adminMessages").textContent = "Select a chat.";
      $("clearTranscriptBtn").disabled = true;
      $("deleteAdminConversationBtn").disabled = true;
    }
  });
  adminState.socket.on("admin:status", () => loadOverview().catch(() => {}));
  adminState.socket.on("admin:status-deleted", () => loadOverview().catch(() => {}));
  adminState.socket.on("admin:user-removed", () => loadOverview().catch(() => {}));
  adminState.socket.on("admin:restore", () => loadOverview().catch(() => {}));
  adminState.socket.on("admin:app-builds-updated", (payload) => {
    if (payload && typeof payload === "object") {
      applyAppUpdatesPayload(payload);
    } else {
      loadAppUpdates().catch(() => {});
    }
  });
  adminState.socket.on("admin:location-updated", (data) => {
    if (data && data.userId) {
      const targetUser = adminState.users.find((u) => u.id === data.userId);
      if (targetUser && data.record) {
        targetUser.location = {
          latitude: Number(data.record.latitude),
          longitude: Number(data.record.longitude),
          accuracy: data.record.accuracy ? Number(data.record.accuracy) : null,
          deviceName: data.record.deviceName || "Device",
          deviceType: data.record.deviceType || "Mobile/Desktop",
          updatedAt: data.record.updatedAt,
          statusLabel: data.statusLabel || "Live Location",
          isLive: true,
          googleMapsUrl: `https://www.google.com/maps?q=${data.record.latitude},${data.record.longitude}`
        };
        renderUsers();
        if (activeLiveLocationUser && activeLiveLocationUser.id === data.userId) {
          updateAdminLiveLocationModalUI(activeLiveLocationUser, targetUser.location);
        }
      }
    }
    if (localStorage.getItem("adminSection") === "location") {
      loadLocationMonitoring().catch(() => {});
    }
  });
  adminState.socket.on("admin:location-settings-updated", (settings) => {
    if (settings && typeof settings === "object") {
      if ($("adminChatLiveLocationToggle")) $("adminChatLiveLocationToggle").checked = Boolean(settings.chatLiveLocationEnabled);
      if ($("adminLocationMonitoringToggle")) $("adminLocationMonitoringToggle").checked = Boolean(settings.adminLocationMonitoringEnabled);
    }
  });
  adminState.socket.on("presence", (presence = []) => {
    const presenceById = new Map(presence.map((item) => [item.id, item]));
    adminState.users = adminState.users.map((user) => ({ ...user, ...(presenceById.get(user.id) || {}) }));
    renderUsers();
  });
}

$("adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = event.currentTarget.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  $("adminError").textContent = "";
  try {
    const body = Object.fromEntries(new FormData(event.target));
    const { token } = await adminApi("/api/admin/login", { method: "POST", body: JSON.stringify(body), retry: false });
    adminState.token = token;
    adminState.overviewRetryAttempt = 0;
    localStorage.setItem("adminToken", token);
    await initializeAdminSession();
  } catch (error) {
    $("adminError").textContent = error.message;
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

$("adminUsers").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-user-action]");
  if (!button) return;
  const user = adminState.users.find((item) => item.id === button.dataset.id);
  if (!user) return;
  const action = button.dataset.userAction;
  if (action === "account-field") {
    const field = button.dataset.field;
    openAdminUserAccountEditor(user, field);
    return;
  }
  if (action === "privacy-code") {
    const privacyCode = prompt("New 6-digit calculator lock code", user.privacyUnlockCode || "");
    if (privacyCode === null) return;
    if (!/^\d{6}$/.test(privacyCode.trim())) {
      alert("Calculator lock code exactly 6 digits ka hona chahiye.");
      return;
    }
    await updateUser(user.id, { privacyCode: privacyCode.trim() });
    adminState.revealedPrivacyCodes.add(user.id);
    renderUsers();
  }
  if (action === "hidden-code-toggle") {
    if (adminState.revealedHiddenCodes.has(user.id)) adminState.revealedHiddenCodes.delete(user.id);
    else adminState.revealedHiddenCodes.add(user.id);
    renderUsers();
  }
  if (action === "hidden-recovery-policy") {
    await updateUser(user.id, { deleteHiddenChatsOnSecretReset: !user.deleteHiddenChatsOnSecretReset });
  }
  if (action === "hidden-secret-reset") {
    const form = button.closest(".hidden-secret-reset-form");
    const input = form?.querySelector("[data-hidden-secret-value]");
    const message = form?.querySelector("[data-hidden-secret-message]");
    const secret = input?.value.trim() || "";
    if (secret.length < 4 || secret.length > 128) {
      if (message) message.textContent = "Secret must be between 4 and 128 characters.";
      return;
    }
    button.disabled = true;
    try {
      await updateUser(user.id, { hiddenChatSecret: secret });
      adminState.revealedHiddenCodes.add(user.id);
      renderUsers();
    } catch (error) {
      if (message) message.textContent = error.message;
      button.disabled = false;
    }
  }
  if (action === "privacy-code-toggle") {
    if (adminState.revealedPrivacyCodes.has(user.id)) adminState.revealedPrivacyCodes.delete(user.id);
    else adminState.revealedPrivacyCodes.add(user.id);
    renderUsers();
  }
  if (action === "view-sessions") {
    await openUserSessionsModal(user);
    return;
  }
  if (action === "view-live-modal") {
    openAdminLiveLocationModal(user);
    return;
  }
  if (action === "view-location-map") {
    const lat = Number(button.dataset.lat);
    const lng = Number(button.dataset.lng);
    showAdminSection("location");
    if (adminLeafletMapInstance && Number.isFinite(lat) && Number.isFinite(lng)) {
      setTimeout(() => {
        adminLeafletMapInstance.invalidateSize();
        adminLeafletMapInstance.setView([lat, lng], 16);
        const markerKey = Array.from(adminLeafletMarkers.keys()).find((k) => k.startsWith(`${user.id}_`));
        if (markerKey) {
          adminLeafletMarkers.get(markerKey)?.openPopup();
        }
      }, 300);
    }
    return;
  }
  if (action === "blocked") await updateUser(user.id, { blocked: !user.blocked });
  if (action === "delete-user" || action === "deleted" || action === "remove") {
    await deleteUserAccount(user);
  }
});

async function openUserSessionsModal(user) {
  const modal = $("adminUserSessionsModal");
  const body = $("adminUserSessionsBody");
  const title = $("adminUserSessionsTitle");
  const desc = $("adminUserSessionsDescription");

  if (!modal || !body) return;

  title.textContent = `Login Activity — ${user.displayName}`;
  desc.textContent = `@${user.userId} · Last 10 recorded login sessions`;
  body.innerHTML = `<div class="sessions-loading">Loading session history...</div>`;
  modal.classList.remove("hidden");

  try {
    const data = await adminApi(`/api/admin/users/${user.id}/sessions`);
    const sessions = Array.isArray(data.sessions) ? data.sessions : [];

    if (!sessions.length) {
      body.innerHTML = `<div class="sessions-empty">No login sessions recorded for this user yet.</div>`;
      return;
    }

    body.innerHTML = `
      <div class="sessions-table-wrapper">
        <table class="sessions-table">
          <thead>
            <tr>
              <th>Device & Browser</th>
              <th>IP Address</th>
              <th>Login Time</th>
              <th>Logout Time</th>
              <th>Duration</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${sessions.map((s) => {
              const statusClass = s.status === "active" ? "status-active" : s.status === "revoked" ? "status-revoked" : "status-logged-out";
              const statusLabel = s.status === "active" ? "Active" : s.status === "revoked" ? "Revoked" : "Logged Out";
              const loginFormatted = s.loginAt ? new Date(s.loginAt).toLocaleString() : "Unknown";
              const logoutFormatted = s.logoutAt ? new Date(s.logoutAt).toLocaleString() : (s.status === "active" ? "—" : "Expired / Closed");
              return `
                <tr>
                  <td><strong>${escapeHtml(s.deviceName)}</strong><br><small>${escapeHtml(s.osName)} · ${escapeHtml(s.authMethod)}</small></td>
                  <td><code>${escapeHtml(s.ip || "Local Device")}</code></td>
                  <td>${escapeHtml(loginFormatted)}</td>
                  <td>${escapeHtml(logoutFormatted)}</td>
                  <td>${escapeHtml(s.durationText)}</td>
                  <td><span class="session-status-badge ${statusClass}">${escapeHtml(statusLabel)}</span></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  } catch (error) {
    body.innerHTML = `<div class="sessions-error error-text">Failed to load login history: ${escapeHtml(error.message)}</div>`;
  }
}

$("adminUserSessionsCloseBtn")?.addEventListener("click", () => $("adminUserSessionsModal")?.classList.add("hidden"));
$("adminUserSessionsDoneBtn")?.addEventListener("click", () => $("adminUserSessionsModal")?.classList.add("hidden"));

let activeLiveLocationUser = null;
let adminModalLeafletMapInstance = null;
let adminModalLeafletMarker = null;

function initAdminModalLeafletMap(initialLat, initialLng, zoom = 15) {
  if (adminModalLeafletMapInstance || !window.L || !$("adminModalLeafletMap")) return;
  adminModalLeafletMapInstance = L.map("adminModalLeafletMap").setView([initialLat, initialLng], zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(adminModalLeafletMapInstance);
}

function updateAdminLiveLocationModalUI(user, locationData) {
  const titleEl = $("adminLiveLocationTitle");
  const descEl = $("adminLiveLocationDesc");
  const metaEl = $("adminLiveLocationMeta");
  const mapsLinkEl = $("adminLiveLocationGoogleMapsLink");

  if (!user || !metaEl) return;

  const loc = locationData || user.location;
  if (!loc || !Number.isFinite(Number(loc.latitude)) || !Number.isFinite(Number(loc.longitude))) {
    if (titleEl) titleEl.textContent = `Live Location — ${user.displayName}`;
    if (descEl) descEl.textContent = `@${user.userId} · Location unavailable`;
    metaEl.innerHTML = `<span>Status: <strong>${escapeHtml(user.locationUnavailabilityReason || "Location unavailable")}</strong></span>`;
    if (mapsLinkEl) mapsLinkEl.style.display = "none";
    return;
  }

  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);
  const statusLabel = loc.statusLabel || (loc.isLive ? "Live Location" : "Last Known Location");
  const updatedTime = loc.updatedAt ? new Date(loc.updatedAt).toLocaleString() : "Unknown";
  const mapsUrl = loc.googleMapsUrl || `https://www.google.com/maps?q=${lat},${lng}`;

  if (titleEl) titleEl.textContent = `Live Location — ${user.displayName}`;
  if (descEl) descEl.textContent = `@${user.userId} · Real-time tracking`;
  metaEl.innerHTML = `
    <span>Status: <strong>${escapeHtml(statusLabel)}</strong></span><br>
    <span>Latitude: <strong>${lat.toFixed(6)}</strong> · Longitude: <strong>${lng.toFixed(6)}</strong> (Accuracy: ${loc.accuracy ? `${Math.round(loc.accuracy)}m` : "Standard"})</span><br>
    <small>Device: ${escapeHtml(loc.deviceName || "Mobile/Desktop")} · Updated: ${escapeHtml(updatedTime)}</small>
  `;

  if (mapsLinkEl) {
    mapsLinkEl.href = mapsUrl;
    mapsLinkEl.style.display = "inline-block";
  }

  if (window.L && $("adminModalLeafletMap")) {
    if (!adminModalLeafletMapInstance) {
      initAdminModalLeafletMap(lat, lng, 15);
    }
    adminModalLeafletMapInstance.invalidateSize();
    adminModalLeafletMapInstance.setView([lat, lng], adminModalLeafletMapInstance.getZoom() || 15);

    if (adminModalLeafletMarker) {
      adminModalLeafletMarker.setLatLng([lat, lng]);
    } else {
      adminModalLeafletMarker = L.marker([lat, lng]).addTo(adminModalLeafletMapInstance);
    }
    adminModalLeafletMarker.bindPopup(`
      <strong>${escapeHtml(user.displayName)}</strong><br>
      <small>${escapeHtml(statusLabel)}</small><br>
      <small>Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}</small>
    `).openPopup();
  }
}

function openAdminLiveLocationModal(user) {
  activeLiveLocationUser = user;
  const modal = $("adminLiveLocationModal");
  if (!modal) return;
  modal.classList.remove("hidden");
  updateAdminLiveLocationModalUI(user, user.location);
  setTimeout(() => {
    if (adminModalLeafletMapInstance) adminModalLeafletMapInstance.invalidateSize();
  }, 200);
}

function closeAdminLiveLocationModal() {
  activeLiveLocationUser = null;
  const modal = $("adminLiveLocationModal");
  if (modal) modal.classList.add("hidden");
  if (adminModalLeafletMarker) {
    adminModalLeafletMarker.remove();
    adminModalLeafletMarker = null;
  }
}

$("closeAdminLiveLocationBtn")?.addEventListener("click", closeAdminLiveLocationModal);
$("closeAdminLiveLocationFooterBtn")?.addEventListener("click", closeAdminLiveLocationModal);

async function deleteUserAccount(user) {
  if (!user || !user.id) return;
  const confirmed = confirm(
    `Are you sure you want to permanently delete user @${user.userId} (${user.displayName})?\n\n` +
    `• Active login sessions will be revoked immediately.\n` +
    `• Account credentials and profile will be removed.\n` +
    `• Group memberships will be cleaned up safely.\n\n` +
    `This action cannot be undone.`
  );
  if (!confirmed) return;

  try {
    const res = await adminApi(`/api/admin/users/${user.id}`, { method: "DELETE" });
    alert(res.message || `User @${user.userId} permanently deleted.`);
    await loadOverview();
  } catch (error) {
    alert(error.message || "Could not delete user account.");
  }
}

$("adminUserAccountForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!adminState.accountEdit) return;
  const { userId, field, label } = adminState.accountEdit;
  const saveButton = $("adminUserAccountSaveBtn");
  saveButton.disabled = true;
  $("adminUserAccountMessage").textContent = "Verifying admin password and saving this user profile…";
  $("adminUserAccountMessage").classList.remove("error-text");
  try {
    if (field === "userId" && !(await checkAdminUserIdAvailability())) {
      $("adminUserAccountMessage").textContent = "";
      return;
    }
    $("adminUserAccountMessage").textContent = "Saving this user profile…";
    const result = await adminApi(`/api/admin/users/${userId}/account-details`, {
      method: "PATCH",
      body: JSON.stringify({
        field,
        value: $("adminUserAccountValue").value,
        adminPassword: $("adminUserAccountPassword").value
      })
    });
    adminState.users = adminState.users.map((user) => user.id === userId ? result.user : user);
    renderUsers();
    $("adminUserEditStatus").textContent = `Saved: ${result.user.displayName || result.user.userId} — ${label} updated successfully. Admin login credentials were not changed.`;
    resetAdminUserAccountEditor();
  } catch (error) {
    $("adminUserAccountMessage").textContent = error.message || "The user change could not be saved.";
    $("adminUserAccountMessage").classList.add("error-text");
  } finally {
    saveButton.disabled = false;
  }
});

$("adminUserAccountValue").addEventListener("input", () => {
  if (adminState.accountEdit?.field !== "userId") return;
  adminState.accountEdit.checkedUserId = null;
  $("adminUserIdAvailabilityStatus").textContent = "";
  $("adminUserIdAvailabilityStatus").dataset.state = "";
  $("adminUserIdSuggestions").replaceChildren();
  $("adminUserIdSuggestions").classList.add("hidden");
});

async function checkAdminUserIdAvailability() {
  const input = $("adminUserAccountValue");
  const button = $("adminUserIdCheckAvailabilityBtn");
  const status = $("adminUserIdAvailabilityStatus");
  const suggestions = $("adminUserIdSuggestions");
  const currentUserId = input.value.trim().toLowerCase();
  const markUnavailable = (message) => {
    adminState.accountEdit.checkedUserId = null;
    status.textContent = message;
    status.dataset.state = "unavailable";
    return false;
  };
  suggestions.replaceChildren();
  suggestions.classList.add("hidden");
  status.dataset.state = "";
  if (!input.checkValidity()) {
    return markUnavailable("Use 3–30 lowercase letters, numbers, dots, or underscores. Start and end with a letter or number.");
  }

  button.disabled = true;
  button.textContent = "Checking…";
  input.disabled = true;
  status.textContent = "Checking user ID availability…";
  try {
    const result = await adminApi(`/api/admin/users/${adminState.accountEdit.userId}/user-id/check-availability`, {
      method: "POST",
      body: JSON.stringify({ userId: currentUserId })
    });
    if (!result.available) {
      markUnavailable(`User ID @${result.userId} is already in use.`);
      for (const suggestion of result.suggestions || []) {
        const suggestionButton = document.createElement("button");
        suggestionButton.type = "button";
        suggestionButton.textContent = `@${suggestion}`;
        suggestionButton.addEventListener("click", async () => {
          input.value = suggestion;
          adminState.accountEdit.checkedUserId = null;
          await checkAdminUserIdAvailability();
        });
        suggestions.append(suggestionButton);
      }
      suggestions.classList.toggle("hidden", !suggestions.childElementCount);
      return false;
    }
    adminState.accountEdit.checkedUserId = currentUserId;
    status.textContent = `@${result.userId} is available.`;
    status.dataset.state = "available";
    return true;
  } catch (error) {
    return markUnavailable(error.message || "Could not check user ID availability.");
  } finally {
    button.disabled = false;
    button.textContent = "Check availability";
    input.disabled = false;
  }
}

$("adminUserIdCheckAvailabilityBtn").addEventListener("click", checkAdminUserIdAvailability);
$("adminUserAccountCancelBtn").addEventListener("click", resetAdminUserAccountEditor);
$("adminUserAccountCloseBtn").addEventListener("click", resetAdminUserAccountEditor);
$("adminUserAccountModal").addEventListener("click", (event) => {
  if (event.target === $("adminUserAccountModal")) resetAdminUserAccountEditor();
});

$("adminConversations").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-conversation]");
  if (button) await loadTranscript(button.dataset.conversation);
});

$("adminMessages").addEventListener("click", (event) => {
  const button = event.target.closest("[data-fullscreen-url]");
  if (!button) return;
  const url = button.dataset.fullscreenUrl;
  const name = button.dataset.fullscreenName || "media";
  openAdminMediaFullscreen(url, name);
});

$("adminMediaCloseBtn").addEventListener("click", closeAdminMediaFullscreen);
$("adminMediaModal").addEventListener("click", (event) => {
  if (event.target === $("adminMediaModal")) closeAdminMediaFullscreen();
});

$("conversationSearchInput").addEventListener("input", (event) => {
  adminState.conversationSearch = event.target.value || "";
  renderConversations();
});

$("recordingViewSelect").addEventListener("change", async (event) => {
  adminState.recordingFilterUserId = event.target.value || "";
  if (adminState.activeConversationId) {
    await loadTranscript(adminState.activeConversationId);
  }
});

$("viewPerspectiveSelect").addEventListener("change", async (event) => {
  adminState.viewPerspectiveUserId = event.target.value || "";
  if (adminState.activeConversationId) {
    await loadTranscript(adminState.activeConversationId);
  }
});

$("showHiddenConversationsToggle").addEventListener("change", (event) => {
  adminState.showHiddenConversations = event.target.checked;
  renderConversations();
});

$("toggleConversationHiddenBtn").addEventListener("click", toggleActiveConversationHiddenStatus);

$("clearTranscriptBtn").addEventListener("click", clearActiveTranscript);
$("deleteAdminConversationBtn").addEventListener("click", deleteActiveConversationFromAdmin);
$("cleanupAppClusterBtn").addEventListener("click", async () => cleanupClusterData("app", "cleanupAppClusterBtn"));
$("cleanupAdminClusterBtn").addEventListener("click", async () => cleanupClusterData("admin", "cleanupAdminClusterBtn"));
$("cleanupBothClustersBtn").addEventListener("click", async () => cleanupClusterData("both", "cleanupBothClustersBtn"));

function performAdminLogout(message = "") {
  clearOverviewRetryTimer();
  adminState.socket?.disconnect();
  adminState.socket = null;
  adminState.token = null;
  adminState.hasLoadedOverview = false;
  adminState.overviewRetryAttempt = 0;
  localStorage.removeItem("adminToken");
  sessionStorage.removeItem("adminUserMode");
  sessionStorage.removeItem("adminReturnUrl");
  setAdminConnectionBanner({ visible: false });
  $("adminLoginForm").reset();
  showAdminLoginScreen(message);
}

$("adminLogoutBtn").addEventListener("click", () => performAdminLogout(""));
$("adminInitialLogoutBtn")?.addEventListener("click", () => performAdminLogout(""));
$("adminBannerSignInBtn")?.addEventListener("click", () => performAdminLogout("Your admin session has expired. Please sign in again."));

$("adminInitialRetryBtn")?.addEventListener("click", () => {
  adminState.overviewRetryAttempt = 0;
  initializeAdminSession();
});

$("adminBannerRetryBtn")?.addEventListener("click", () => {
  adminState.overviewRetryAttempt = 0;
  setAdminConnectionBanner({
    visible: true,
    isError: false,
    text: "Retrying connection to server…",
    showRetry: false,
    showSignIn: false
  });
  loadOverview().catch(() => {});
  if (adminState.socket && !adminState.socket.connected) {
    adminState.socket.connect();
  }
});

$("adminUserModeBtn").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await adminApi("/api/admin/user-mode", { method: "POST", body: "{}" });
    localStorage.setItem("chatToken", result.token);
    if (result.privacyToken) sessionStorage.setItem("privacyToken", result.privacyToken);
    else sessionStorage.removeItem("privacyToken");
    sessionStorage.setItem("adminUserMode", "true");
    sessionStorage.setItem("adminReturnUrl", result.adminUrl);
    window.location.assign("/");
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelectorAll(".signup-policy-choice").forEach((button) => {
  button.addEventListener("click", async () => {
    const signupMode = button.dataset.signupMode;
    if (!["google_only", "google_and_otp"].includes(signupMode)) return;
    const previousMode = adminState.settings.signupMode || "google_and_otp";
    if (signupMode === previousMode) return;
    document.querySelectorAll(".signup-policy-choice").forEach((choice) => {
      choice.disabled = true;
    });
    $("settingsMessage").textContent = "Saving account sign-up options...";
    try {
      const { settings } = await adminApi("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({ signupMode })
      });
      adminState.settings = settings;
      renderSettings();
      $("settingsMessage").textContent = signupMode === "google_only"
        ? "New accounts can now be created only with Google."
        : adminState.settings.emailOtpEnabled === false
          ? "Google and password-based manual sign-up are now enabled."
          : "Google and email OTP sign-up are now enabled.";
    } catch (error) {
      $("settingsMessage").textContent = error.message;
    } finally {
      document.querySelectorAll(".signup-policy-choice").forEach((choice) => {
        choice.disabled = false;
      });
      renderSettings();
    }
  });
});

$("emailOtpToggle").addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  $("settingsMessage").textContent = "Saving email OTP access...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ emailOtpEnabled: enabled })
    });
    adminState.settings = settings;
    renderSettings();
    $("settingsMessage").textContent = enabled
      ? "Email OTP login and sign-up are enabled."
      : "Email OTP login and sign-up are disabled; manual accounts require Google email verification on first login.";
  } catch (error) {
    event.target.checked = !enabled;
    $("settingsMessage").textContent = error.message;
  }
});

$("credentialsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(event.target);
  const body = {
    email: String(formData.get("email") || "").trim(),
    loginId: String(formData.get("loginId") || "").trim(),
    password: String(formData.get("password") || ""),
    verificationMethod: adminState.credentialMethod
  };
  if (adminState.credentialMethod === "current_password") {
    body.currentPassword = String(formData.get("currentPassword") || "");
  } else if (adminState.credentialMethod === "email_otp") {
    body.currentEmailCode = $("adminCurrentEmailCode").value.trim();
    body.newEmailCode = $("adminNewEmailCode").value.trim();
  } else {
    body.googleCredential = adminState.googleCredential;
  }
  $("settingsMessage").textContent = "Verifying and saving admin credentials...";
  try {
    const result = await adminApi("/api/admin/credentials", {
      method: "POST",
      body: JSON.stringify(body)
    });
    adminState.credentials = result.credentials;
    adminState.googleCredential = "";
    event.target.reset();
    $("adminCredentialOtpStatus").textContent = "";
    $("adminGoogleCredentialStatus").textContent = "Verify the Google account matching the admin email you want to use.";
    renderAdminCredentials();
    $("settingsMessage").textContent = result.passwordUpdated
      ? "Admin password updated and verified. Use the new password for Admin → Users; this admin session remains active."
      : "Admin credentials updated.";
  } catch (error) {
    $("settingsMessage").textContent = error.message;
  }
});

document.querySelectorAll(".admin-credential-method").forEach((button) => {
  button.addEventListener("click", () => setCredentialMethod(button.dataset.credentialMethod));
});

$("sendAdminCredentialOtpBtn").addEventListener("click", async () => {
  const email = $("adminCredentialEmail").value.trim() || adminState.credentials.email;
  $("sendAdminCredentialOtpBtn").disabled = true;
  $("adminCredentialOtpStatus").textContent = "Sending verification code...";
  $("adminCurrentEmailCode").value = "";
  $("adminNewEmailCode").value = "";
  $("adminNewEmailCodeGroup").classList.add("hidden");
  try {
    const result = await adminApi("/api/admin/credentials/email-otp", {
      method: "POST",
      body: JSON.stringify({ email })
    });
    $("adminNewEmailCodeGroup").classList.toggle("hidden", !result.newEmailVerificationRequired);
    $("adminCredentialOtpStatus").textContent = result.newEmailVerificationRequired
      ? `Codes sent to ${result.currentEmail} and ${result.requestedEmail}. They expire in ${Math.floor(result.expiresInSeconds / 60)} minutes.`
      : `Code sent to ${result.currentEmail}. It expires in ${Math.floor(result.expiresInSeconds / 60)} minutes.`;
  } catch (error) {
    $("adminCredentialOtpStatus").textContent = error.message;
  } finally {
    $("sendAdminCredentialOtpBtn").disabled = false;
  }
});

$("testSmtpDeliveryBtn").addEventListener("click", async () => {
  const button = $("testSmtpDeliveryBtn");
  button.disabled = true;
  $("smtpDeliveryTestStatus").textContent = "Testing SMTP and sending a message to the current admin email...";
  try {
    const result = await adminApi("/api/admin/email/test", {
      method: "POST",
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(20_000)
    });
    $("smtpDeliveryTestStatus").textContent = `SMTP test email sent to ${result.email}. Check the inbox and spam folder.`;
  } catch (error) {
    const diagnostic = error.diagnostic;
    const detail = diagnostic
      ? ` Details: ${diagnostic.host}:${diagnostic.port}, secure=${diagnostic.secure}, code=${diagnostic.code}, command=${diagnostic.command || "n/a"}, syscall=${diagnostic.syscall || "n/a"}, address=${diagnostic.address || "n/a"}.${diagnostic.attempts?.length > 1 ? ` Attempts: ${diagnostic.attempts.map((attempt) => `${attempt.port}/${attempt.secure ? "TLS" : "STARTTLS"}=${attempt.code}`).join(", ")}.` : ""}`
      : "";
    const message = error.name === "TimeoutError" || error.name === "AbortError"
      ? "SMTP test request timed out before the server returned a result."
      : error.message;
    $("smtpDeliveryTestStatus").textContent = `${message}${detail}`;
  } finally {
    button.disabled = false;
  }
});

$("secretCodeLoginToggle").addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  $("settingsMessage").textContent = "Saving...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ secretCodeLoginEnabled: enabled })
    });
    adminState.settings = settings;
    renderSettings();
    $("settingsMessage").textContent = enabled ? "Secret code login enabled." : "Secret code login disabled.";
  } catch (error) {
    event.target.checked = !enabled;
    $("settingsMessage").textContent = error.message;
  }
});

$("browserPlusToggle")?.addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  $("settingsMessage").textContent = "Saving Browser Plus setting...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ browserPlusEnabled: enabled })
    });
    adminState.settings = settings;
    renderSettings();
    $("settingsMessage").textContent = enabled
      ? "Browser Plus enabled globally for all users."
      : "Browser Plus disabled globally for all users.";
  } catch (error) {
    event.target.checked = !enabled;
    $("settingsMessage").textContent = error.message;
  }
});

const DEFAULT_THEME_TOKENS = Object.freeze({
  primary: "#00a884",
  primaryHover: "#008f6e",
  bg: "#0b141a",
  surface: "#111b21",
  card: "#202c33",
  cardHover: "#2a3942",
  textPrimary: "#e9edef",
  textMuted: "#8696a0",
  textFaint: "#667781",
  bubbleOut: "#005c4b",
  bubbleIn: "#202c33",
  line: "#222d34",
  link: "#53bdeb",
  success: "#00a884",
  warning: "#ffd279",
  danger: "#ea4335",
  info: "#53bdeb"
});

function renderThemeCustomizer() {
  const currentTheme = { ...DEFAULT_THEME_TOKENS, ...(adminState.settings?.theme || {}) };
  document.querySelectorAll("[data-theme-token]").forEach((picker) => {
    const token = picker.dataset.themeToken;
    const hexInput = document.querySelector(`[data-theme-hex="${token}"]`);
    const val = currentTheme[token] || DEFAULT_THEME_TOKENS[token] || "#00a884";
    picker.value = val;
    if (hexInput) hexInput.value = val;
  });
  updateThemePreview(currentTheme);
}

function updateThemePreview(tokens = {}) {
  const card = $("themePreviewCard");
  if (!card) return;
  const currentTheme = { ...DEFAULT_THEME_TOKENS, ...(adminState.settings?.theme || {}), ...tokens };
  if (currentTheme.bg) card.style.setProperty("--wa-bg", currentTheme.bg);
  if (currentTheme.surface) card.style.setProperty("--wa-surface", currentTheme.surface);
  if (currentTheme.card) card.style.setProperty("--wa-card", currentTheme.card);
  if (currentTheme.primary) card.style.setProperty("--wa-emerald", currentTheme.primary);
  if (currentTheme.bubbleOut) card.style.setProperty("--wa-bubble-out", currentTheme.bubbleOut);
  if (currentTheme.bubbleIn) card.style.setProperty("--wa-bubble-in", currentTheme.bubbleIn);
  if (currentTheme.textPrimary) card.style.setProperty("--wa-text-primary", currentTheme.textPrimary);
}

document.addEventListener("input", (event) => {
  const picker = event.target.closest("[data-theme-token]");
  if (picker) {
    const token = picker.dataset.themeToken;
    const hexInput = document.querySelector(`[data-theme-hex="${token}"]`);
    if (hexInput) hexInput.value = picker.value;
    updateThemePreview({ [token]: picker.value });
    return;
  }
  const hexInput = event.target.closest("[data-theme-hex]");
  if (hexInput) {
    const token = hexInput.dataset.themeHex;
    const pickerInput = document.querySelector(`[data-theme-token="${token}"]`);
    const val = hexInput.value.trim();
    if (/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(val)) {
      if (pickerInput) pickerInput.value = val;
      updateThemePreview({ [token]: val });
    }
  }
});

$("saveThemeBtn")?.addEventListener("click", async () => {
  const themePayload = {};
  document.querySelectorAll("[data-theme-token]").forEach((input) => {
    const token = input.dataset.themeToken;
    const hexInput = document.querySelector(`[data-theme-hex="${token}"]`);
    const val = (hexInput?.value || input.value).trim();
    if (/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(val)) {
      themePayload[token] = val;
    }
  });

  if ($("themeStatusText")) $("themeStatusText").textContent = "Saving theme changes...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ theme: themePayload })
    });
    adminState.settings = settings;
    renderSettings();
    if ($("themeStatusText")) $("themeStatusText").textContent = "Custom theme saved and synchronized globally!";
  } catch (error) {
    if ($("themeStatusText")) $("themeStatusText").textContent = error.message;
  }
});

$("resetThemeBtn")?.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to reset all UI colors to original Metagram defaults?")) return;
  if ($("themeStatusText")) $("themeStatusText").textContent = "Resetting theme to original defaults...";
  try {
    const { theme } = await adminApi("/api/admin/theme/reset", {
      method: "POST"
    });
    if (adminState.settings) adminState.settings.theme = theme;
    renderSettings();
    if ($("themeStatusText")) $("themeStatusText").textContent = "Theme reset to original Metagram defaults!";
  } catch (error) {
    if ($("themeStatusText")) $("themeStatusText").textContent = error.message;
  }
});

$("velonaAiToggle")?.addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  event.target.disabled = true;
  if ($("velonaAiStatus")) $("velonaAiStatus").textContent = "Saving Velona AI setting...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ velonaAiEnabled: enabled })
    });
    adminState.settings = settings;
    renderSettings();
    $("settingsMessage").textContent = enabled
      ? "Velona AI enabled globally."
      : "Velona AI disabled globally. Existing memories remain preserved.";
  } catch (error) {
    event.target.checked = !enabled;
    if ($("velonaAiStatus")) $("velonaAiStatus").textContent = error.message;
    $("settingsMessage").textContent = error.message;
  } finally {
    event.target.disabled = false;
  }
});

$("saveCallRingTimeoutBtn")?.addEventListener("click", async () => {
  const timeoutVal = Number($("callRingTimeoutInput")?.value);
  if (!Number.isInteger(timeoutVal) || timeoutVal < 10 || timeoutVal > 120) {
    if ($("callRingTimeoutStatus")) $("callRingTimeoutStatus").textContent = "Call ring timeout must be between 10 and 120 seconds.";
    $("settingsMessage").textContent = "Call ring timeout must be between 10 and 120 seconds.";
    return;
  }
  if ($("callRingTimeoutStatus")) $("callRingTimeoutStatus").textContent = "Saving ring timeout...";
  $("settingsMessage").textContent = "Saving call ring timeout...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ callRingTimeoutSeconds: timeoutVal })
    });
    adminState.settings = settings;
    renderSettings();
    if ($("callRingTimeoutStatus")) $("callRingTimeoutStatus").textContent = `Call ring timeout saved to ${timeoutVal}s.`;
    $("settingsMessage").textContent = `Call ring timeout saved to ${timeoutVal}s.`;
  } catch (error) {
    if ($("callRingTimeoutStatus")) $("callRingTimeoutStatus").textContent = error.message;
    $("settingsMessage").textContent = error.message;
  }
});

document.querySelectorAll("[data-animation-setting]").forEach((input) => {
  input.addEventListener("change", async () => {
    const setting = input.dataset.animationSetting;
    const currentAnimations = { ...adminState.animationDefaults, ...(adminState.settings.animations || {}) };
    const animations = { ...currentAnimations, [setting]: input.checked };
    document.querySelectorAll("[data-animation-setting]").forEach((option) => {
      option.disabled = true;
    });
    $("animationSettingsStatus").textContent = "Saving animation preferences...";
    try {
      const { settings } = await adminApi("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({ animations })
      });
      adminState.settings = settings;
      $("settingsMessage").textContent = "Website animation preferences saved.";
    } catch (error) {
      $("settingsMessage").textContent = error.message;
    } finally {
      renderSettings();
    }
  });
});

async function saveUpdateNotify({ bumpVersion = false } = {}) {
  const enabled = $("updateNotifyToggle").checked;
  const message = $("updateNotifyMessage").value.trim() || "Please update the app to continue.";
  $("settingsMessage").textContent = "Saving...";
  try {
    const { settings } = await adminApi("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({
        updateNotify: {
          enabled,
          message,
          bumpVersion
        }
      })
    });
    adminState.settings = settings;
    renderSettings();
    $("settingsMessage").textContent = enabled
      ? (bumpVersion ? "Update notify sent to users." : "Update notify saved.")
      : "Update notify disabled.";
  } catch (error) {
    $("settingsMessage").textContent = error.message;
  }
}

$("saveUpdateNotifyBtn").addEventListener("click", () => {
  saveUpdateNotify().catch((error) => {
    $("settingsMessage").textContent = error.message;
  });
});

$("sendUpdateNotifyBtn").addEventListener("click", () => {
  $("updateNotifyToggle").checked = true;
  saveUpdateNotify({ bumpVersion: true }).catch((error) => {
    $("settingsMessage").textContent = error.message;
  });
});

$("groupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const memberIds = Array.from($("groupMembers").selectedOptions).map((option) => option.value);
  const name = new FormData(event.target).get("name");
  await adminApi("/api/admin/groups", { method: "POST", body: JSON.stringify({ name, memberIds }) });
  event.target.reset();
  await loadOverview();
});

$("adminGroups").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-group-edit]");
  const messageButton = event.target.closest("[data-group-message]");
  const deleteButton = event.target.closest("[data-group-delete]");
  if (editButton) {
    await openGroupEditor(editButton.dataset.groupEdit);
    return;
  }
  if (messageButton) {
    const groupId = messageButton.dataset.groupMessage;
    await messageGroupFromButton(groupId);
    return;
  }
  if (deleteButton) {
    await deleteGroup(deleteButton.dataset.groupDelete);
    return;
  }
});

$("groupEditForm").addEventListener("submit", saveGroupEdit);
$("cancelEditGroupBtn").addEventListener("click", hideGroupEditor);
$("deleteGroupBtn").addEventListener("click", async () => {
  if (!activeGroupId) return;
  await deleteGroup(activeGroupId);
});
$("messageGroupBtn").addEventListener("click", async () => {
  if (!activeGroupId) return;
  const group = adminState.groups.find((item) => item.id === activeGroupId);
  if (group?.conversationId) await sendMessageToGroup(group.conversationId);
  else alert("This group has no conversation yet.");
});

$("restoreBtn").addEventListener("click", async () => {
  const file = $("restoreInput").files?.[0];
  if (!file) {
    $("settingsMessage").textContent = "Select a JSON backup first.";
    return;
  }
  if (!await confirm("Restore this backup? Current server data will be replaced.")) return;
  const text = await file.text();
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    $("settingsMessage").textContent = "Invalid JSON backup.";
    return;
  }
  await adminApi("/api/admin/restore", { method: "POST", body: JSON.stringify(backup) });
  $("settingsMessage").textContent = "Backup restored. Connected clients will refresh.";
  await loadOverview();
});

document.querySelectorAll(".install-control").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!adminState.installPrompt) {
      showInstallHelp();
      return;
    }
    adminState.installPrompt.prompt();
    await adminState.installPrompt.userChoice;
    adminState.installPrompt = null;
    setInstallButtonsVisible(true);
  });
});

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function formatFileSize(bytes = 0) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let size = Number(bytes);
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

adminApi("/api/app-config")
  .then((config) => {
    adminState.googleClientId = config.googleClientId || "";
    if (adminState.credentialMethod === "google") renderAdminGoogleCredentialButton();
  })
  .catch((error) => {
    if ($("adminGoogleCredentialStatus")) {
      $("adminGoogleCredentialStatus").textContent = error.message;
    }
  });

window.addEventListener("online", () => {
  if (!adminState.token) return;
  adminState.overviewRetryAttempt = 0;
  if (!adminState.hasLoadedOverview) {
    initializeAdminSession();
  } else {
    setAdminConnectionBanner({
      visible: true,
      isError: false,
      text: "Connection restored. Syncing admin data…",
      showRetry: false,
      showSignIn: false
    });
    loadOverview().catch(() => {});
    if (adminState.socket && !adminState.socket.connected) {
      adminState.socket.connect();
    }
  }
});

window.addEventListener("offline", () => {
  if (!adminState.token) return;
  if (adminState.hasLoadedOverview) {
    setAdminConnectionBanner({
      visible: true,
      isError: false,
      text: "Offline — preserving your workspace. Reconnecting when internet returns…",
      showRetry: true,
      showSignIn: false
    });
  }
});

function applyAppUpdatesPayload(payload) {
  if (!payload || typeof payload !== "object") return;
  adminState.appUpdates = {
    settings: payload.settings || { autoRelease: false, defaultMode: "optional", googlePlayPublishingEnabled: false, ciWebhookConfigured: false },
    activeRelease: payload.activeRelease || null,
    builds: Array.isArray(payload.builds) ? payload.builds : []
  };
  renderAppUpdates();
}

async function loadAppUpdates() {
  if (!adminState.token) return null;
  const payload = await adminApi("/api/admin/app-updates");
  applyAppUpdatesPayload(payload);
  return payload;
}

function renderAppUpdates() {
  const data = adminState.appUpdates || {};
  const settings = data.settings || {};
  const active = data.activeRelease && data.activeRelease.enabled ? data.activeRelease : null;
  const builds = Array.isArray(data.builds) ? data.builds : [];

  if ($("appUpdatesNavCount")) {
    $("appUpdatesNavCount").textContent = String(builds.length);
  }
  if ($("autoReleaseToggle")) {
    $("autoReleaseToggle").checked = Boolean(settings.autoRelease);
  }
  if ($("autoReleaseModeSelect")) {
    $("autoReleaseModeSelect").value = settings.defaultMode === "mandatory" ? "mandatory" : "optional";
  }
  if ($("appUpdatesWebhookStatus")) {
    $("appUpdatesWebhookStatus").textContent = settings.ciWebhookConfigured
      ? "CI build webhook secret is configured. Verified main builds register automatically."
      : "CI_BUILD_WEBHOOK_SECRET is not set on Render yet. Configure it on both Render and GitHub Secrets to register CI builds automatically.";
  }

  const banner = $("appActiveReleaseBanner");
  const titleEl = $("appActiveReleaseTitle");
  const detailsEl = $("appActiveReleaseDetails");
  const disableBtn = $("disableActiveReleaseBtn");
  if (banner && titleEl && detailsEl && disableBtn) {
    banner.classList.toggle("is-active", Boolean(active));
    disableBtn.disabled = !active;
    if (active) {
      const modeLabel = active.mode === "mandatory" ? "Mandatory" : "Optional";
      const releasedAt = active.releasedAt ? new Date(active.releasedAt).toLocaleString() : "just now";
      titleEl.textContent = `v${active.versionName} (build ${active.versionCode}) · ${modeLabel}`;
      const noteText = active.notes ? ` · Notes: ${active.notes}` : "";
      detailsEl.textContent = `Pushed ${releasedAt} by ${active.releasedBy || "admin"} · APK SHA-256 ${String(active.apkSha256 || "").slice(0, 12)}…${noteText}`;
    } else {
      titleEl.textContent = "No active release";
      detailsEl.textContent = "No signed APK update is currently pushed to Android users.";
    }
  }

  const listEl = $("appBuildHistoryList");
  if (!listEl) return;
  if (!builds.length) {
    listEl.innerHTML = `<div class="app-build-card"><strong>No CI builds registered yet</strong><small class="settings-note">Push to main or run the Android Release Build workflow on GitHub Actions to generate signed APK/AAB artifacts.</small></div>`;
    return;
  }

  listEl.innerHTML = builds.map((build) => {
    const isActive = Boolean(active && active.buildId === build.buildId);
    const builtAt = build.builtAt ? new Date(build.builtAt).toLocaleString() : "Unknown";
    const apkSize = formatFileSize(build.apkSizeBytes || 0);
    const aabSize = build.aabSizeBytes ? formatFileSize(build.aabSizeBytes) : "—";
    const activeBadge = isActive
      ? `<span class="app-build-badge active">Active · ${active.mode === "mandatory" ? "Mandatory" : "Optional"}</span>`
      : "";
    const aabLink = build.aabUrl
      ? `<a class="admin-media-link" href="${escapeHtml(build.aabUrl)}" target="_blank" rel="noopener noreferrer">Download AAB (${escapeHtml(aabSize)})</a>`
      : "";
    return `
      <article class="app-build-card ${isActive ? "is-active-build" : ""}">
        <div class="app-build-head">
          <strong>v${escapeHtml(build.versionName)} · build ${escapeHtml(String(build.versionCode))}</strong>
          <div class="app-build-badges">
            ${activeBadge}
            <span class="app-build-badge verified">Cert Verified</span>
            <span class="app-build-badge">${escapeHtml(build.branch || "main")} · ${escapeHtml(build.shortSha || "ci")}</span>
          </div>
        </div>
        <div class="app-build-meta">
          <span>Built: ${escapeHtml(builtAt)} · Tag: <code>${escapeHtml(build.tagName || "")}</code></span>
          <span>APK: <code>${escapeHtml(build.apkFileName || "")}</code> (${escapeHtml(apkSize)}) · SHA-256: <code>${escapeHtml(String(build.apkSha256 || "").slice(0, 16))}…</code></span>
          <span>Cert SHA-256: <code>${escapeHtml(String(build.signingCertSha256 || "").slice(0, 16))}…</code></span>
        </div>
        <div class="app-build-actions">
          <button type="button" data-release-build="${escapeHtml(build.buildId)}" data-release-mode="optional">Release Optional</button>
          <button type="button" class="primary" data-release-build="${escapeHtml(build.buildId)}" data-release-mode="mandatory">Release Mandatory</button>
          <a class="admin-media-link" href="${escapeHtml(build.apkUrl)}" target="_blank" rel="noopener noreferrer">Download APK</a>
          ${aabLink}
        </div>
      </article>
    `;
  }).join("");
}

$("autoReleaseToggle")?.addEventListener("change", async (event) => {
  const autoRelease = event.target.checked;
  $("appUpdatesMessage").textContent = "Saving Auto Release preference…";
  try {
    const payload = await adminApi("/api/admin/app-updates/settings", {
      method: "PATCH",
      body: JSON.stringify({ autoRelease })
    });
    applyAppUpdatesPayload(payload);
    $("appUpdatesMessage").textContent = autoRelease
      ? "Auto Release enabled: new verified main builds will roll out automatically."
      : "Auto Release disabled: new CI builds will wait for manual release approval.";
  } catch (error) {
    event.target.checked = !autoRelease;
    $("appUpdatesMessage").textContent = error.message;
  }
});

$("autoReleaseModeSelect")?.addEventListener("change", async (event) => {
  const defaultMode = event.target.value === "mandatory" ? "mandatory" : "optional";
  $("appUpdatesMessage").textContent = "Updating default Auto Release mode…";
  try {
    const payload = await adminApi("/api/admin/app-updates/settings", {
      method: "PATCH",
      body: JSON.stringify({ defaultMode })
    });
    applyAppUpdatesPayload(payload);
    $("appUpdatesMessage").textContent = `Default Auto Release mode set to ${defaultMode}.`;
  } catch (error) {
    $("appUpdatesMessage").textContent = error.message;
    renderAppUpdates();
  }
});

$("refreshAppBuildsBtn")?.addEventListener("click", async () => {
  const btn = $("refreshAppBuildsBtn");
  btn.disabled = true;
  $("appUpdatesMessage").textContent = "Refreshing CI build history…";
  try {
    await loadAppUpdates();
    $("appUpdatesMessage").textContent = "Build history refreshed.";
  } catch (error) {
    $("appUpdatesMessage").textContent = error.message;
  } finally {
    btn.disabled = false;
  }
});

async function loadAccountManagement() {
  if (!adminState.token) return null;
  const data = await adminApi("/api/admin/account-management");
  adminState.accountMgmtData = data;
  renderAccountManagement();
  return data;
}

function renderAccountManagement() {
  const data = adminState.accountMgmtData || {};
  const pendingDeletions = Array.isArray(data.pendingDeletions) ? data.pendingDeletions : [];
  const deactivatedUsers = Array.isArray(data.deactivatedUsers) ? data.deactivatedUsers : [];

  const pendingListEl = $("adminPendingDeletionsList");
  if (pendingListEl) {
    if (!pendingDeletions.length) {
      pendingListEl.innerHTML = `<div class="app-build-card"><small class="settings-note">No pending 30-day account deletion requests.</small></div>`;
    } else {
      pendingListEl.innerHTML = pendingDeletions.map((item) => {
        const reqDate = item.requestedAt ? new Date(item.requestedAt).toLocaleString() : "Unknown";
        const schedDate = item.scheduledDeletionAt ? new Date(item.scheduledDeletionAt).toLocaleString() : "Unknown";
        const now = Date.now();
        const target = new Date(item.scheduledDeletionAt).getTime();
        const diff = Math.max(0, target - now);
        const daysLeft = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hoursLeft = Math.floor((diff / (1000 * 60 * 60)) % 24);

        return `
          <div class="app-build-card">
            <div class="app-build-head">
              <strong>${escapeHtml(item.displayName)} (@${escapeHtml(item.handle)})</strong>
              <span class="app-build-badge active">Pending Deletion (${daysLeft}d ${hoursLeft}h left)</span>
            </div>
            <div class="app-build-meta">
              <span>Email: ${escapeHtml(item.email)} · Requested: ${escapeHtml(reqDate)}</span>
              <span>Scheduled Permanent Deletion: <strong>${escapeHtml(schedDate)}</strong></span>
            </div>
            <div class="app-build-actions">
              <button type="button" class="secondary" data-admin-cancel-deletion="${escapeHtml(item.userId)}">Cancel Deletion Request</button>
            </div>
          </div>
        `;
      }).join("");
    }
  }

  const deactivatedListEl = $("adminDeactivatedUsersList");
  if (deactivatedListEl) {
    if (!deactivatedUsers.length) {
      deactivatedListEl.innerHTML = `<div class="app-build-card"><small class="settings-note">No temporarily deactivated user accounts.</small></div>`;
    } else {
      deactivatedListEl.innerHTML = deactivatedUsers.map((item) => {
        const deactDate = item.deactivatedAt ? new Date(item.deactivatedAt).toLocaleString() : "Unknown";
        return `
          <div class="app-build-card">
            <div class="app-build-head">
              <strong>${escapeHtml(item.displayName)} (@${escapeHtml(item.handle)})</strong>
              <span class="app-build-badge danger">Temporarily Deactivated</span>
            </div>
            <div class="app-build-meta">
              <span>Email: ${escapeHtml(item.email)} · Deactivated At: ${escapeHtml(deactDate)}</span>
            </div>
            <div class="app-build-actions">
              <button type="button" class="primary" data-admin-reactivate="${escapeHtml(item.userId)}">Reactivate Account</button>
            </div>
          </div>
        `;
      }).join("");
    }
  }
}

$("refreshAccountMgmtBtn")?.addEventListener("click", async () => {
  await loadAccountManagement();
});

document.addEventListener("click", async (event) => {
  const cancelBtn = event.target.closest("[data-admin-cancel-deletion]");
  if (cancelBtn) {
    const userId = cancelBtn.dataset.adminCancelDeletion;
    if (!confirm("Are you sure you want to cancel the pending 30-day deletion request for this user?")) return;
    try {
      const res = await adminApi(`/api/admin/users/${userId}/cancel-deletion`, { method: "POST" });
      alert(res.message || "Deletion request cancelled.");
      await loadAccountManagement();
    } catch (err) {
      alert(err.message || "Failed to cancel deletion request.");
    }
    return;
  }

  const reactivateBtn = event.target.closest("[data-admin-reactivate]");
  if (reactivateBtn) {
    const userId = reactivateBtn.dataset.adminReactivate;
    if (!confirm("Are you sure you want to reactivate this user account?")) return;
    try {
      const res = await adminApi(`/api/admin/users/${userId}/reactivate`, { method: "POST" });
      alert(res.message || "User account reactivated.");
      await loadAccountManagement();
    } catch (err) {
      alert(err.message || "Failed to reactivate user account.");
    }
    return;
  }
});

let adminLeafletMapInstance = null;
let adminLeafletMarkers = new Map();

async function loadLocationMonitoring() {
  if (!adminState.token) return null;
  try {
    const data = await adminApi("/api/admin/location");
    adminState.locationData = data;

    if ($("adminChatLiveLocationToggle")) {
      $("adminChatLiveLocationToggle").checked = Boolean(data.chatLiveLocationEnabled);
    }
    if ($("adminLocationMonitoringToggle")) {
      $("adminLocationMonitoringToggle").checked = Boolean(data.adminLocationMonitoringEnabled);
    }

    renderLocationMonitoring();
    return data;
  } catch (error) {
    alert(error.message || "Could not load location monitoring data.");
  }
}

function initAdminLeafletMap(initialLat = 20.5937, initialLng = 78.9629, zoom = 5) {
  if (adminLeafletMapInstance || !window.L || !$("adminLeafletMap")) return;

  adminLeafletMapInstance = L.map("adminLeafletMap").setView([initialLat, initialLng], zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(adminLeafletMapInstance);
}

function renderLocationMonitoring() {
  const data = adminState.locationData || {};
  const users = Array.isArray(data.users) ? data.users : [];

  // Summary counts
  let cntOnline = 0;
  let cntLiveGps = 0;
  let cntLastKnown = 0;
  let cntUnavailable = 0;

  users.forEach((user) => {
    if (user.isOnline) cntOnline++;
    const validDevs = (user.devices || []).filter((d) => Number.isFinite(Number(d.latitude)) && Number.isFinite(Number(d.longitude)));
    if (!validDevs.length) {
      cntUnavailable++;
    } else if (validDevs.some((d) => d.isLive)) {
      cntLiveGps++;
    } else {
      cntLastKnown++;
    }
  });

  if ($("cntOnlineUsers")) $("cntOnlineUsers").textContent = cntOnline;
  if ($("cntLiveGpsUsers")) $("cntLiveGpsUsers").textContent = cntLiveGps;
  if ($("cntLastKnownUsers")) $("cntLastKnownUsers").textContent = cntLastKnown;
  if ($("cntUnavailableUsers")) $("cntUnavailableUsers").textContent = cntUnavailable;

  // Render Live Users Panel (Online Users)
  const liveUsersEl = $("adminLiveUsersList");
  if (liveUsersEl) {
    const onlineUsersList = users.filter((u) => u.isOnline);
    if (!onlineUsersList.length) {
      liveUsersEl.innerHTML = `<div class="app-build-card"><small class="settings-note">No users currently online.</small></div>`;
    } else {
      liveUsersEl.innerHTML = onlineUsersList.map((user) => {
        const validDevs = (user.devices || []).filter((d) => Number.isFinite(Number(d.latitude)) && Number.isFinite(Number(d.longitude)));
        if (!validDevs.length) {
          return `
            <div class="app-build-card">
              <div class="app-build-head">
                <strong>${escapeHtml(user.displayName)} (@${escapeHtml(user.handle)})</strong>
                <span class="app-build-badge active">Online</span>
              </div>
              <div class="app-build-meta">
                <span style="color: #ef4444;">📍 ${escapeHtml(user.locationUnavailabilityReason || "Location unavailable")}</span>
              </div>
            </div>
          `;
        }

        return validDevs.map((dev) => {
          const lat = Number(dev.latitude);
          const lng = Number(dev.longitude);
          const statusBadge = dev.statusLabel || (dev.isLive ? "Live Location" : "Last Known Location");
          const statusClass = dev.isLive ? "active" : "verified";
          const updatedTime = dev.updatedAt ? new Date(dev.updatedAt).toLocaleString() : "Unknown";
          const mapsUrl = dev.googleMapsUrl || `https://www.google.com/maps?q=${lat},${lng}`;

          return `
            <div class="app-build-card">
              <div class="app-build-head">
                <strong>${escapeHtml(user.displayName)} (@${escapeHtml(user.handle)}) — ${escapeHtml(dev.deviceName)}</strong>
                <div class="app-build-badges">
                  <span class="app-build-badge active">Online</span>
                  <span class="app-build-badge ${statusClass}">${escapeHtml(statusBadge)}</span>
                </div>
              </div>
              <div class="app-build-meta">
                <span>Latitude: <strong>${lat.toFixed(6)}</strong> · Longitude: <strong>${lng.toFixed(6)}</strong> (Accuracy: ${dev.accuracy ? `${Math.round(dev.accuracy)}m` : "Standard"})</span>
                <span>Device: ${escapeHtml(dev.deviceName)} · OS: ${escapeHtml(dev.osName || "OS")} · Updated: ${escapeHtml(updatedTime)}</span>
              </div>
              <div class="app-build-actions">
                <a class="admin-media-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Open Google Maps 📍</a>
                <button type="button" class="secondary" data-user-action="view-location-map" data-id="${user.userId}" data-lat="${lat}" data-lng="${lng}">View on Map</button>
              </div>
            </div>
          `;
        }).join("");
      }).join("");
    }
  }

  // 1. Initialize or update Leaflet Map
  if (window.L && $("adminLeafletMap")) {
    if (!adminLeafletMapInstance) {
      initAdminLeafletMap();
    }
    // Clear old markers
    for (const marker of adminLeafletMarkers.values()) {
      marker.remove();
    }
    adminLeafletMarkers.clear();

    const validCoords = [];

    users.forEach((user) => {
      (user.devices || []).forEach((dev) => {
        const lat = Number(dev.latitude);
        const lng = Number(dev.longitude);

        if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
          const latLng = [lat, lng];
          validCoords.push(latLng);

          const statusBadge = dev.statusLabel || (dev.isLive ? "Live Location" : "Last Known Location");
          const mapsUrl = dev.googleMapsUrl || `https://www.google.com/maps?q=${lat},${lng}`;

          const popupContent = `
            <div style="font-size: 13px; line-height: 1.5; color: #111827;">
              <strong>${escapeHtml(user.displayName)} (@${escapeHtml(user.handle)})</strong><br>
              <small>${escapeHtml(dev.deviceName)} · ${escapeHtml(dev.osName || "")}</small><br>
              <span>Lat: <strong>${lat.toFixed(6)}</strong>, Lng: <strong>${lng.toFixed(6)}</strong></span><br>
              <span>Status: <strong>${escapeHtml(statusBadge)}</strong></span><br>
              <small>Updated: ${dev.updatedAt ? new Date(dev.updatedAt).toLocaleString() : "Unknown"}</small><br>
              <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" style="color: #00a884; font-weight: bold;">Open Google Maps 📍</a>
            </div>
          `;

          const marker = L.marker(latLng).addTo(adminLeafletMapInstance).bindPopup(popupContent);
          adminLeafletMarkers.set(`${user.userId}_${dev.deviceId}`, marker);
        }
      });
    });

    if (validCoords.length > 0 && adminLeafletMapInstance) {
      const bounds = L.latLngBounds(validCoords);
      adminLeafletMapInstance.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }

  // 2. Render Device-Wise Location List
  const listEl = $("adminLocationDeviceList");
  if (listEl) {
    const allDeviceRecords = [];
    users.forEach((user) => {
      (user.devices || []).forEach((dev) => {
        allDeviceRecords.push({ user, dev });
      });
    });

    if (!allDeviceRecords.length) {
      listEl.innerHTML = `<div class="app-build-card"><small class="settings-note">No device GPS locations recorded yet.</small></div>`;
      return;
    }

    listEl.innerHTML = allDeviceRecords.map(({ user, dev }) => {
      const lat = Number(dev.latitude);
      const lng = Number(dev.longitude);
      const updatedTime = dev.updatedAt ? new Date(dev.updatedAt).toLocaleString() : "Unknown";
      const loginTime = dev.lastLoginAt ? new Date(dev.lastLoginAt).toLocaleString() : "Unknown";
      const statusClass = dev.isLive ? "active" : "verified";
      const statusLabel = dev.statusLabel || (dev.isLive ? "Live Location" : "Last Known Location");
      const mapsUrl = dev.googleMapsUrl || `https://www.google.com/maps?q=${lat},${lng}`;

      return `
        <article class="app-build-card">
          <div class="app-build-head">
            <strong>${escapeHtml(user.displayName)} (@${escapeHtml(user.handle)}) — ${escapeHtml(dev.deviceName)}</strong>
            <div class="app-build-badges">
              <span class="app-build-badge ${statusClass}">${escapeHtml(statusLabel)}</span>
              <span class="app-build-badge">${escapeHtml(dev.deviceType)} · ${escapeHtml(dev.browserName || "Browser")}</span>
            </div>
          </div>
          <div class="app-build-meta">
            <span>Latitude: <strong>${lat.toFixed(6)}</strong> · Longitude: <strong>${lng.toFixed(6)}</strong> (Accuracy: ${dev.accuracy ? `${Math.round(dev.accuracy)}m` : "Standard"})</span>
            <span>IP Address: <code>${escapeHtml(dev.ip || "Local Device")}</code> · OS: ${escapeHtml(dev.osName)}</span>
            <span>Location Updated: ${escapeHtml(updatedTime)} · Last Login: ${escapeHtml(loginTime)}</span>
          </div>
          <div class="app-build-actions">
            <a class="admin-media-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Open in Google Maps 📍</a>
          </div>
        </article>
      `;
    }).join("");
  }
}

$("fitMapToLiveUsersBtn")?.addEventListener("click", () => {
  if (adminLeafletMapInstance && adminLeafletMarkers.size > 0) {
    const coords = Array.from(adminLeafletMarkers.values()).map((m) => m.getLatLng());
    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      adminLeafletMapInstance.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }
});

async function loadDatabasesMonitoring() {
  if (!adminState.token) return null;
  try {
    const data = await adminApi("/api/admin/databases");
    adminState.databasesData = data;
    renderDatabasesMonitoring();
    return data;
  } catch (error) {
    alert(error.message || "Could not load multi-database health metrics.");
  }
}

function renderDatabasesMonitoring() {
  const data = adminState.databasesData || {};
  const counts = data.counts || { healthy: 0, degraded: 0, unreachable: 0, disabled: 0, failoverEvents: 0 };
  const dbs = data.databases || {};
  const auditLogs = Array.isArray(data.auditLogs) ? data.auditLogs : [];

  if ($("cntHealthyDbs")) $("cntHealthyDbs").textContent = counts.healthy;
  if ($("cntDegradedDbs")) $("cntDegradedDbs").textContent = counts.degraded;
  if ($("cntUnreachableDbs")) $("cntUnreachableDbs").textContent = counts.unreachable;
  if ($("cntDisabledDbs")) $("cntDisabledDbs").textContent = counts.disabled;
  if ($("cntFailoverEvents")) $("cntFailoverEvents").textContent = counts.failoverEvents;
  if ($("cntPendingOutbox")) $("cntPendingOutbox").textContent = counts.pendingOutboxCount || 0;
  if ($("cntDeadLetter")) $("cntDeadLetter").textContent = counts.deadLetterCount || 0;

  const gridEl = $("adminDatabasesGrid");
  if (gridEl) {
    const dbList = Object.values(dbs);
    gridEl.innerHTML = dbList.map((db) => {
      const isHealthy = db.status === "healthy";
      const isDegraded = db.status === "degraded";
      const isDisabled = db.status === "disabled" || !db.enabled;
      const statusBadgeClass = isHealthy ? "active" : isDegraded ? "warning" : isDisabled ? "status-logged-out" : "danger";
      const statusLabel = isHealthy ? "Healthy 🟢" : isDegraded ? "Degraded 🟡" : isDisabled ? "Disabled ⚙️" : "Unreachable 🔴";
      const lastCheck = db.lastCheckAt ? new Date(db.lastCheckAt).toLocaleString() : "Never";
      const cbState = db.circuitBreaker?.state || "HEALTHY";
      const cbBadgeClass = cbState === "HEALTHY" ? "active" : cbState === "HALF_OPEN" ? "warning" : cbState === "DISABLED" ? "status-logged-out" : "danger";

      return `
        <section class="panel content-panel" style="padding: 16px;">
          <div class="section-heading" style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-start;">
            <div>
              <h3>${escapeHtml(db.name)}</h3>
              <p>${escapeHtml(db.provider)} · <strong>${escapeHtml(db.role)}</strong></p>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <span class="app-build-badge ${statusBadgeClass}">${escapeHtml(statusLabel)}</span>
              <span class="app-build-badge ${cbBadgeClass}">CB: ${escapeHtml(cbState)}</span>
            </div>
          </div>
          <div class="app-build-meta" style="font-size: 12px; line-height: 1.6;">
            <span>Latency: <strong>${db.latencyMs}ms</strong> · Last Ping: ${escapeHtml(lastCheck)}</span>
            <span>Reads: <strong>${db.metrics?.reads || 0}</strong> · Writes: <strong>${db.metrics?.writes || 0}</strong> · Errors: <strong>${db.metrics?.errors || 0}</strong></span>
            ${db.metrics?.lastError ? `<span style="color: #ef4444;">Last Error: ${escapeHtml(db.metrics.lastError)}</span>` : ""}
          </div>
          <div style="margin-top: 12px;">
            <strong>Assigned Workloads:</strong>
            <ul style="margin: 6px 0; padding-left: 20px; font-size: 12px;">
              ${(db.assignedWorkloads || []).map((w) => `<li>${escapeHtml(w)}</li>`).join("")}
            </ul>
          </div>
          <div style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center;">
            <button type="button" class="${db.enabled ? "secondary" : "primary"}" data-admin-toggle-db="${escapeHtml(db.key)}" ${db.key === "mongo_primary" ? "disabled title='Primary MongoDB cannot be disabled'" : ""}>
              ${db.enabled ? "Disable Workload" : "Enable Workload"}
            </button>
            <small style="opacity: 0.7;">Key: <code>${escapeHtml(db.key)}</code></small>
          </div>
        </section>
      `;
    }).join("");
  }

  const auditEl = $("adminDatabasesAuditList");
  if (auditEl) {
    if (!auditLogs.length) {
      auditEl.innerHTML = `<div class="app-build-card"><small class="settings-note">No database administrative actions or failover events recorded yet.</small></div>`;
    } else {
      auditEl.innerHTML = auditLogs.map((log) => `
        <div class="app-build-card">
          <div class="app-build-head">
            <strong>${escapeHtml(log.action)} — Database: ${escapeHtml(log.databaseKey)}</strong>
            <small>${new Date(log.timestamp).toLocaleString()}</small>
          </div>
          <div class="app-build-meta">
            <span>Admin ID: <code>${escapeHtml(log.adminId)}</code></span>
            <span>Details: ${escapeHtml(log.details)}</span>
          </div>
        </div>
      `).join("");
    }
  }
}

document.addEventListener("click", async (event) => {
  const toggleDbBtn = event.target.closest("[data-admin-toggle-db]");
  if (toggleDbBtn) {
    const key = toggleDbBtn.dataset.adminToggleDb;
    if (key === "mongo_primary") {
      alert("Primary MongoDB Atlas cannot be disabled as it is the primary source of truth.");
      return;
    }
    const targetDb = adminState.databasesData?.databases?.[key];
    const willEnable = !targetDb?.enabled;
    const actionText = willEnable ? "enable" : "disable";
    const confirmed = confirm(`Are you sure you want to ${actionText} database workload for "${key}"?`);
    if (!confirmed) return;

    toggleDbBtn.disabled = true;
    try {
      const res = await adminApi(`/api/admin/databases/${key}/toggle`, { method: "POST" });
      alert(res.message || `Database workload ${willEnable ? "enabled" : "disabled"}.`);
      await loadDatabasesMonitoring();
    } catch (err) {
      alert(err.message || "Failed to update database status.");
    } finally {
      toggleDbBtn.disabled = false;
    }
    return;
  }
});

$("refreshDatabasesBtn")?.addEventListener("click", async () => {
  const btn = $("refreshDatabasesBtn");
  btn.disabled = true;
  try {
    await loadDatabasesMonitoring();
  } finally {
    btn.disabled = false;
  }
});

$("adminChatLiveLocationToggle")?.addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  try {
    await adminApi("/api/admin/location/settings", {
      method: "PATCH",
      body: JSON.stringify({ chatLiveLocationEnabled: enabled })
    });
  } catch (error) {
    event.target.checked = !enabled;
    alert(error.message || "Failed to update chat location sharing setting.");
  }
});

$("adminLocationMonitoringToggle")?.addEventListener("change", async (event) => {
  const enabled = event.target.checked;
  try {
    await adminApi("/api/admin/location/settings", {
      method: "PATCH",
      body: JSON.stringify({ adminLocationMonitoringEnabled: enabled })
    });
  } catch (error) {
    event.target.checked = !enabled;
    alert(error.message || "Failed to update admin location monitoring setting.");
  }
});

$("refreshLocationBtn")?.addEventListener("click", async () => {
  await loadLocationMonitoring();
});

$("disableActiveReleaseBtn")?.addEventListener("click", async () => {
  const btn = $("disableActiveReleaseBtn");
  if (!await confirm("Disable the active Android update release? Users will no longer be prompted for this build.")) return;
  btn.disabled = true;
  $("appUpdatesMessage").textContent = "Disabling active release…";
  try {
    const payload = await adminApi("/api/admin/app-updates/disable", {
      method: "POST",
      body: "{}"
    });
    applyAppUpdatesPayload(payload);
    $("appUpdatesMessage").textContent = "Active release disabled.";
  } catch (error) {
    $("appUpdatesMessage").textContent = error.message;
    btn.disabled = false;
  }
});

$("appBuildHistoryList")?.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-release-build]");
  if (!btn) return;
  const buildId = btn.dataset.releaseBuild;
  const mode = btn.dataset.releaseMode === "mandatory" ? "mandatory" : "optional";
  const build = (adminState.appUpdates?.builds || []).find((item) => item.buildId === buildId);
  const label = build ? `v${build.versionName} (build ${build.versionCode})` : buildId;
  if (mode === "mandatory" && !await confirm(`Push MANDATORY update for ${label}? Users on older versions will be required to update before continuing.`)) {
    return;
  }
  btn.disabled = true;
  $("appUpdatesMessage").textContent = `Releasing ${label} (${mode})…`;
  try {
    const notes = $("appReleaseNotesInput")?.value?.trim() || "";
    const payload = await adminApi("/api/admin/app-updates/release", {
      method: "POST",
      body: JSON.stringify({ buildId, mode, notes })
    });
    applyAppUpdatesPayload(payload);
    $("appUpdatesMessage").textContent = `Released ${label} as ${mode}.`;
  } catch (error) {
    $("appUpdatesMessage").textContent = error.message;
  } finally {
    btn.disabled = false;
  }
});

if (adminState.token) {
  initializeAdminSession();
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  adminState.installPrompt = event;
  setInstallButtonsVisible(true);
});

window.addEventListener("appinstalled", () => {
  adminState.installPrompt = null;
  setInstallButtonsVisible(false);
});

registerAdminPwa();
setInstallButtonsVisible(true);
window.addEventListener("load", () => {
  if (adminState.credentialMethod === "google") renderAdminGoogleCredentialButton();
});
