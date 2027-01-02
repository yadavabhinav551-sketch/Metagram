const state = {
  token: localStorage.getItem("chatToken"),
  privacyToken: sessionStorage.getItem("privacyToken"),
  googleClientId: "",
  googleInitialized: false,
  googleSetupToken: "",
  googleOnboardingUserIdChecked: "",
  googleOnboardingAvailabilityRequest: 0,
  googleFlow: null,
  nativeGoogleAuthActive: false,
  lastNativeGoogleCredential: "",
  lastNativeGoogleCredentialAt: 0,
  signupMode: "google_and_otp",
  emailOtpEnabled: true,
  browserPlusEnabled: true,
  secretCodeLoginEnabled: false,
  animations: { enabled: true, ambient: true, surfaces: true, accents: true, interactions: true },
  authLoginMethod: "password",
  authMode: "login",
  manualSignupAvailabilityChecked: "",
  manualSignupAvailabilityRequest: 0,
  signupOtpSent: false,
  signupOtpEmail: "",
  signupOtpPayload: null,
  loginOtpSent: false,
  loginOtpEmail: "",
  emailVerificationToken: "",
  emailVerificationExpiresAt: 0,
  emailVerificationMethod: "",
  profileEmailOtpSent: false,
  profileContactChallengeRequested: false,
  profileContactChangeToken: "",
  profileContactChangeExpiresAt: 0,
  accountField: null,
  accountChangeOtpSent: false,
  passwordResetOtpSent: false,
  pendingVerificationToken: "",
  pendingVerificationPrivacyToken: "",
  user: null,
  socket: null,
  conversations: [],
  mainTab: "chats",
  conversationView: "active",
  activeConversation: null,
  activeViewSessionId: null,
  viewedAfterViewingIds: new Set(),
  pendingAfterViewingFlushes: new Map(),
  contactDetailsConversationId: null,
  messages: [],
  messageExpirationTimer: null,
  starredMessages: [],
  statuses: [],
  statusSequenceIds: [],
  statusViewerIndex: -1,
  activeStatusId: null,
  callHistory: [],
  createGroupMembers: [],
  createGroupSearchResults: [],
  createGroupSearchTimer: null,
  messageSearch: { open: false, query: "", date: "", matches: [], index: 0 },
  editingMessageId: null,
  statusPreviewUrl: null,
  presence: [],
  recorder: null,
  audioChunks: [],
  audioStream: null,
  audioRecordingCancelled: false,
  audioRecordingRequestId: 0,
  videoRecorder: null,
  videoChunks: [],
  videoTimer: null,
  videoStream: null,
  videoAudioStream: null,
  videoCanvas: null,
  videoCanvasStream: null,
  videoCanvasAnimation: null,
  videoCameraFacingMode: "environment",
  videoRecordingCancelled: false,
  videoAudioPaused: false,
  recordingIndicatorTimer: null,
  recordingStartedAt: 0,
  cameraFacingMode: localStorage.getItem("cameraFacingMode") || "user",
  installPrompt: null,
  selectionMode: false,
  selectedMessageIds: new Set(),
  pendingShare: null,
  queuedBrowserSharePayload: null,
  shareRecipients: new Map(),
  hiddenConversations: [],
  searchRequestId: 0,
  searchTimer: null,
  searchConversationMap: new Map(),
  newChatContacts: [],
  newChatSearchRequestId: 0,
  lockedChatCode: "",
  calculatorExpression: "",
  calculatorJustEvaluated: false,
  calculatorResetTimer: null,
  privacyAutoLockTimer: null,
  privacyAwayStartedAt: Number(localStorage.getItem("privacyAwayStartedAt") || 0),
  calculatorAdvancedMode: false,
  outboxInFlight: new Set(),
  mediaUploadProgress: new Map(),
  outboxFlushing: false,
  outboxFlushPromise: null,
  outboxNeedsReflush: false,
  outboxRetryTimer: null,
  outboxRetryAttempt: 0,
  networkOnline: navigator.onLine !== false,
  deviceOffline: navigator.onLine === false,
  serverReachable: navigator.onLine !== false,
  backendProbeTimer: null,
  backendProbeAttempt: 0,
  backendProbeInFlight: false,
  connectionRestoredUntil: 0,
  connectionRestoredTimer: null,
  needsPostOfflineProfileSync: false,
  messageReadTimer: null,
  conversationRefreshTimer: null,
  conversationsRequestId: 0,
  conversationsAbortController: null,
  messagesRequestId: 0,
  messagesAbortController: null,
  notificationAudioContext: null,
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" }
  ],
  offlineOutbox: (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("offlineOutbox") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })(),
  replyToMessageId: null,
  reactionPickerMessageId: null,
  reactionPickerAnchor: null,
  deleteOptionsMessageId: null,
  reactionLongPressTimer: null,
  suppressNextMessageClick: false,
  userActionLongPressTimer: null,
  userActionConversation: null,
  userActionPressPoint: null,
  suppressNextConversationClick: false,
  userActionClickResetTimer: null,
  updateNotify: null,
  updateBlocked: false,
  pendingLaunchAction: null,
  nativeOverlayOpen: false,
  bootstrapPromise: null,
  call: {
    callSessionId: 0,
    peerConnection: null,
    localStream: null,
    remoteStream: null,
    preparePromise: null,
    signalChain: Promise.resolve(),
    pendingIceCandidates: [],
    disconnectTimer: null,
    recorder: null,
    recorderAudioContext: null,
    recorderStream: null,
    recorderChunks: [],
    recorderCanvas: null,
    recorderAnimation: null,
    conversationId: null,
    peerId: null,
    type: "voice",
    direction: "outgoing",
    historyId: null,
    historyState: null,
    connectedAt: null,
    ringTimeout: null,
    shouldRecord: false,
    incoming: false,
    active: false,
    muted: false,
    cameraOff: false,
    speakerOn: false,
    viewMode: "default",
    durationTimer: null,
    pipPosition: null
  }
};

const $ = (id) => document.getElementById(id);
let activeCustomSelect = null;
let customSelectMenu = null;
let appInputDialogResolver = null;
const APP_VERSION_STORAGE_KEY = "calculatorInstalledVersion";
const DEFAULT_CALCULATOR_LOCK_CODE = "123456";
const THEME_PREFERENCE_KEY = "metagramThemePreference";
const themeMediaQuery = window.matchMedia("(prefers-color-scheme: light)");

function selectedOptionLabel(select) {
  const option = select.selectedOptions[0];
  return option?.label || option?.textContent?.trim() || "";
}

function refreshCustomSelect(select) {
  const control = select._customSelectControl;
  if (!control) return;
  const trigger = control.querySelector(".custom-select-trigger");
  trigger.textContent = "";
  const label = document.createElement("span");
  label.className = "custom-select-value";
  label.textContent = selectedOptionLabel(select);
  const chevron = document.createElement("span");
  chevron.className = "custom-select-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "⌄";
  trigger.append(label, chevron);
  trigger.disabled = select.disabled || !select.options.length;
  control.classList.toggle("is-disabled", select.disabled);
}

function closeCustomSelect(restoreFocus = true) {
  if (!customSelectMenu) return;
  customSelectMenu.remove();
  customSelectMenu = null;
  if (activeCustomSelect?._customSelectControl) {
    const trigger = activeCustomSelect._customSelectControl.querySelector(".custom-select-trigger");
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }
  activeCustomSelect = null;
}

function placeCustomSelectMenu(select, trigger) {
  const rect = trigger.getBoundingClientRect();
  const gap = 6;
  const edge = 12;
  const maxHeight = Math.min(320, window.innerHeight - edge * 2);
  const below = window.innerHeight - rect.bottom - edge - gap;
  const above = rect.top - edge - gap;
  const placeAbove = below < Math.min(220, maxHeight) && above > below;
  const availableHeight = Math.max(100, Math.min(maxHeight, placeAbove ? above : below));
  const width = Math.min(Math.max(rect.width, 190), window.innerWidth - edge * 2);
  const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
  const optionsHeight = customSelectMenu.scrollHeight;
  const height = Math.min(optionsHeight, availableHeight);
  const top = placeAbove
    ? Math.max(edge, rect.top - gap - height)
    : Math.min(window.innerHeight - edge - height, rect.bottom + gap);
  customSelectMenu.style.left = `${left}px`;
  customSelectMenu.style.top = `${top}px`;
  customSelectMenu.style.width = `${width}px`;
  customSelectMenu.style.maxHeight = `${availableHeight}px`;
  customSelectMenu.style.setProperty("--custom-select-max-height", `${availableHeight}px`);
  customSelectMenu.dataset.owner = select.id;
}

function openCustomSelect(select, focusSelected = false) {
  if (select.disabled || !select.options.length) return;
  if (activeCustomSelect === select) {
    closeCustomSelect();
    return;
  }
  closeCustomSelect(false);
  refreshCustomSelect(select);
  activeCustomSelect = select;
  customSelectMenu = document.createElement("div");
  customSelectMenu.className = "custom-select-menu";
  customSelectMenu.setAttribute("role", "listbox");
  customSelectMenu.setAttribute("aria-label", select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.trim() || "Choose an option");
  customSelectMenu.id = `${select.id || "select"}-options`;
  for (const [index, option] of Array.from(select.options).entries()) {
    const item = document.createElement("button");
    item.className = "custom-select-option";
    item.type = "button";
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", String(option.selected));
    item.disabled = option.disabled;
    item.textContent = option.label || option.textContent.trim();
    item.dataset.optionIndex = String(index);
    item.addEventListener("click", () => {
      if (option.disabled) return;
      select.value = option.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      refreshCustomSelect(select);
      closeCustomSelect();
    });
    customSelectMenu.append(item);
  }
  customSelectMenu.addEventListener("keydown", (event) => {
    const options = [...customSelectMenu.querySelectorAll(".custom-select-option:not(:disabled)")];
    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown") nextIndex = Math.min(options.length - 1, currentIndex + 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, currentIndex < 0 ? 0 : currentIndex - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      closeCustomSelect();
      return;
    } else if (event.key === "Tab") {
      closeCustomSelect(false);
      return;
    } else return;
    event.preventDefault();
    options[nextIndex]?.focus();
    options[nextIndex]?.scrollIntoView({ block: "nearest" });
  });
  document.body.append(customSelectMenu);
  const trigger = select._customSelectControl.querySelector(".custom-select-trigger");
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-controls", customSelectMenu.id);
  placeCustomSelectMenu(select, trigger);
  if (focusSelected) {
    const selected = customSelectMenu.querySelector('[aria-selected="true"]:not(:disabled)')
      || customSelectMenu.querySelector(".custom-select-option:not(:disabled)");
    selected?.focus();
    selected?.scrollIntoView({ block: "nearest" });
  }
}

function enhanceNativeSelects() {
  document.querySelectorAll("select").forEach((select, index) => {
    if (select._customSelectControl) return;
    const control = document.createElement("div");
    control.className = "custom-select-control";
    if (select.classList.contains("hidden")) control.classList.add("hidden");
    control.dataset.selectId = select.id || `custom-select-${index}`;
    const trigger = document.createElement("button");
    trigger.className = "custom-select-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.trim() || "Choose an option");
    trigger.addEventListener("click", () => openCustomSelect(select));
    trigger.addEventListener("keydown", (event) => {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openCustomSelect(select, true);
      }
    });
    select.classList.add("native-select-source");
    select.setAttribute("aria-hidden", "true");
    select.tabIndex = -1;
    select._customSelectControl = control;
    select.insertAdjacentElement("afterend", control);
    control.append(trigger);
    select.labels?.forEach((label) => {
      if (label.htmlFor === select.id) label.htmlFor = `${control.dataset.selectId}-trigger`;
    });
    trigger.id = `${control.dataset.selectId}-trigger`;
    select.addEventListener("change", () => refreshCustomSelect(select));
    new MutationObserver(() => {
      control.classList.toggle("hidden", select.classList.contains("hidden"));
      refreshCustomSelect(select);
    }).observe(select, { attributes: true, attributeFilter: ["class", "disabled"] });
    refreshCustomSelect(select);
  });
}

document.addEventListener("click", (event) => {
  if (!activeCustomSelect || event.target.closest(".custom-select-menu")
    || event.target.closest(".custom-select-control")) return;
  closeCustomSelect(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeCustomSelect) closeCustomSelect();
});
document.addEventListener("scroll", (event) => {
  if (activeCustomSelect && event.target !== customSelectMenu) closeCustomSelect(false);
}, true);
window.addEventListener("resize", () => {
  if (activeCustomSelect) closeCustomSelect(false);
});

function applyThemePreference(preference) {
  const resolvedTheme = preference === "system"
    ? (themeMediaQuery.matches ? "light" : "dark")
    : preference;
  document.documentElement.dataset.theme = resolvedTheme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = resolvedTheme === "light" ? "#f0f2f5" : "#000000";
  syncAndroidSystemBars();
}

function getThemePreference() {
  try {
    return localStorage.getItem(THEME_PREFERENCE_KEY) || "light";
  } catch {
    return "light";
  }
}

function saveThemePreference(preference) {
  if (!["system", "light", "dark"].includes(preference)) return;
  try {
    localStorage.setItem(THEME_PREFERENCE_KEY, preference);
    applyThemePreference(preference);
    $("profileMessage").textContent = "Theme preference saved on this device.";
    $("profileMessage").classList.add("success-text");
  } catch (error) {
    applyThemePreference(preference);
    $("profileMessage").textContent = `Theme changed, but could not be saved on this device: ${error.message}`;
    $("profileMessage").classList.remove("success-text");
  }
}

const handleSystemThemeChange = () => {
  if (getThemePreference() === "system") {
    applyThemePreference("system");
  }
};
if (typeof themeMediaQuery.addEventListener === "function") {
  themeMediaQuery.addEventListener("change", handleSystemThemeChange);
} else {
  themeMediaQuery.addListener(handleSystemThemeChange);
}

const EMOJI_OPTIONS = [
  "\u{1F600}", "\u{1F602}", "\u{1F60A}", "\u{1F60D}", "\u{1F618}", "\u{1F60E}",
  "\u{1F973}", "\u{1F622}", "\u{1F621}", "\u{1F64F}", "\u{1F44D}", "\u{1F44E}",
  "\u{1F44F}", "\u{1F525}", "\u2764\uFE0F", "\u{1F494}", "\u2705", "\u{1F389}",
  "\u{1F4AF}", "\u2728", "\u{1F634}", "\u{1F914}", "\u{1F62E}", "\u{1F62D}",
  "\u{1F607}", "\u{1F609}", "\u{1F60B}", "\u{1F91D}", "\u{1F64C}", "\u{1F44C}"
];
const DEFAULT_REACTION_EMOJIS = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}"];
const api = async (url, options = {}) => {
  const { timeoutMs = 8000, signal: externalSignal, headers: customHeaders, ...fetchOptions } = options;
  if (externalSignal?.aborted) {
    const aborted = new Error("Request aborted.");
    aborted.name = "AbortError";
    aborted.aborted = true;
    throw aborted;
  }
  const hasAbortController = typeof AbortController === "function" && timeoutMs > 0;
  const controller = hasAbortController ? new AbortController() : null;
  let timedOut = false;
  let timeoutId = null;
  const onExternalAbort = () => {
    controller?.abort();
  };
  if (externalSignal && controller) {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  if (controller) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }
  try {
    const response = await fetch(url, {
      ...fetchOptions,
      ...(controller ? { signal: controller.signal } : (externalSignal ? { signal: externalSignal } : {})),
      headers: {
        "Content-Type": "application/json",
        ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
        ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {}),
        ...(state.emailVerificationToken ? { "X-Email-Verification": state.emailVerificationToken } : {}),
        ...(state.profileContactChangeToken ? { "X-Profile-Contact-Change": state.profileContactChangeToken } : {}),
        ...(customHeaders || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status >= 502 && response.status <= 504) {
      markBackendUnreachable();
    } else if (response.status > 0 && response.status < 500) {
      markBackendReachable();
    }
    if (!response.ok) {
      const error = new Error(data.error || "Request failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  } catch (error) {
    if (externalSignal?.aborted) {
      const aborted = new Error("Request aborted.");
      aborted.name = "AbortError";
      aborted.aborted = true;
      throw aborted;
    }
    if (timedOut || error.name === "TimeoutError" || error.name === "AbortError") {
      markBackendUnreachable();
      const timeoutError = new Error("Unable to reach server right now. Check your connection.");
      timeoutError.offline = true;
      timeoutError.timedOut = true;
      throw timeoutError;
    }
    if (error.status) throw error;
    error.offline = true;
    markBackendUnreachable();
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (externalSignal && controller) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
};

function markBackendUnreachable() {
  state.deviceOffline = navigator.onLine === false;
  state.networkOnline = false;
  state.serverReachable = false;
  updateNetworkStatusBanner();
  if (navigator.onLine !== false) {
    scheduleBackendRecoveryProbe();
  }
}

function markBackendReachable() {
  const wasUnreachable = !state.serverReachable || !state.networkOnline || state.deviceOffline;
  clearTimeout(state.backendProbeTimer);
  state.backendProbeTimer = null;
  state.backendProbeAttempt = 0;
  state.deviceOffline = false;
  state.networkOnline = true;
  state.serverReachable = true;
  if (isAndroidNativeApp()) {
    notifyAndroidNativeBridge({ type: "backend_reachable" });
  }
  return wasUnreachable;
}

function scheduleBackendRecoveryProbe(immediate = false) {
  if (navigator.onLine === false || state.deviceOffline) return;
  if (state.backendProbeInFlight || state.backendProbeTimer) return;
  const backoffDelays = [2500, 4000, 7000, 11000, 18000, 30000];
  const delay = immediate
    ? 100
    : backoffDelays[Math.min(state.backendProbeAttempt, backoffDelays.length - 1)];
  state.backendProbeTimer = setTimeout(async () => {
    state.backendProbeTimer = null;
    if (navigator.onLine === false || state.deviceOffline || state.serverReachable) return;
    state.backendProbeInFlight = true;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3000) : null;
    try {
      const response = await fetch("/healthz", {
        method: "GET",
        cache: "no-store",
        ...(controller ? { signal: controller.signal } : {})
      });
      if (response.ok) {
        markBackendReachable();
        handleNetworkOnline({ force: true }).catch(() => {});
        return;
      }
    } catch {
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      state.backendProbeInFlight = false;
    }
    state.backendProbeAttempt += 1;
    if (navigator.onLine !== false && !state.serverReachable) {
      scheduleBackendRecoveryProbe();
    }
  }, delay);
}

function cacheKey(name, tokenOverride = state.token) {
  return tokenOverride ? `${name}:${tokenOverride.slice(0, 24)}` : name;
}

function readJson(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getOfflineUnlockCode() {
  return state.user?.id ? localStorage.getItem(cacheKey(`offlinePrivacyCode:${state.user.id}`)) : null;
}

function syncSessionToAndroid() {
  if (!state.token) return;
  try {
    const userJson = state.user
      ? JSON.stringify(state.user)
      : (localStorage.getItem(cacheKey("cachedUser")) || "");
    const offlineUnlockCode = getOfflineUnlockCode() || "";
    if (window.AndroidSession && typeof window.AndroidSession.saveSession === "function") {
      window.AndroidSession.saveSession(state.token, userJson, offlineUnlockCode);
    }
    notifyAndroidNativeBridge({
      type: "session_sync",
      token: state.token,
      userJson,
      offlineUnlockCode
    });
  } catch {
  }
}

function clearNativeSessionBackup() {
  try {
    notifyAndroidPushBridge({ type: "logout" });
    notifyAndroidNativeBridge({ type: "logout" });
    if (window.AndroidSession && typeof window.AndroidSession.clearSession === "function") {
      window.AndroidSession.clearSession();
    }
  } catch {
  }
}

function restorePersistedSessionFromAndroid() {
  try {
    const bridge = window.AndroidSession;
    if (!bridge || typeof bridge.getPersistedSession !== "function") {
      state.token = state.token || localStorage.getItem("chatToken");
      return Boolean(state.token);
    }
    const raw = bridge.getPersistedSession();
    if (!raw) {
      state.token = state.token || localStorage.getItem("chatToken");
      return Boolean(state.token);
    }
    const persisted = JSON.parse(raw);
    if (persisted?.explicitlyLoggedOut) {
      state.token = state.token || localStorage.getItem("chatToken");
      return Boolean(state.token);
    }
    if (persisted?.token && !localStorage.getItem("chatToken")) {
      localStorage.setItem("chatToken", persisted.token);
    }
    state.token = state.token || localStorage.getItem("chatToken") || persisted?.token || null;
    if (state.token && persisted?.cachedUserJson && !localStorage.getItem(cacheKey("cachedUser"))) {
      localStorage.setItem(cacheKey("cachedUser"), persisted.cachedUserJson);
    }
    if (state.token && persisted?.offlineUnlockCode && /^\d{6}$/.test(persisted.offlineUnlockCode)) {
      const cached = loadCachedUser();
      if (cached?.id && !localStorage.getItem(cacheKey(`offlinePrivacyCode:${cached.id}`))) {
        localStorage.setItem(cacheKey(`offlinePrivacyCode:${cached.id}`), persisted.offlineUnlockCode);
      }
    }
    return Boolean(state.token);
  } catch {
    state.token = state.token || localStorage.getItem("chatToken");
    return Boolean(state.token);
  }
}

window.__metagramRestoreSessionIfNeeded = () => {
  const restored = restorePersistedSessionFromAndroid();
  if (restored && !state.user) {
    state.user = loadCachedUser();
  }
  return restored;
};

function updateAuthToken(nextToken) {
  const cleanToken = String(nextToken || "").trim();
  if (!cleanToken) return;
  const previousToken = state.token;
  if (previousToken && previousToken !== cleanToken) {
    const previousUser = localStorage.getItem(cacheKey("cachedUser", previousToken));
    const previousConversations = localStorage.getItem(cacheKey("cachedConversations", previousToken));
    const userId = state.user?.id;
    const previousOfflineCode = userId
      ? localStorage.getItem(cacheKey(`offlinePrivacyCode:${userId}`, previousToken))
      : null;
    state.token = cleanToken;
    localStorage.setItem("chatToken", cleanToken);
    if (previousUser) localStorage.setItem(cacheKey("cachedUser", cleanToken), previousUser);
    if (previousConversations) localStorage.setItem(cacheKey("cachedConversations", cleanToken), previousConversations);
    if (userId && previousOfflineCode) {
      localStorage.setItem(cacheKey(`offlinePrivacyCode:${userId}`, cleanToken), previousOfflineCode);
    }
  } else {
    state.token = cleanToken;
    localStorage.setItem("chatToken", cleanToken);
  }
  notifyAndroidPushBridge({
    type: "auth",
    token: cleanToken,
    notificationEnabled: state.user ? state.user.notificationEnabled !== false : undefined
  });
  syncSessionToAndroid();
}

function cacheCurrentUser() {
  if (!state.user) return;
  writeJson(cacheKey("cachedUser"), state.user);
  syncSessionToAndroid();
}

function loadCachedUser() {
  return readJson(cacheKey("cachedUser"));
}

function conversationsCacheSuffix(view = state.conversationView) {
  return view === "archived" ? "cachedConversations:archived" : "cachedConversations";
}

function syncPeerAvatarsToAndroid(conversations = state.conversations) {
  if (!isAndroidNativeApp() || !Array.isArray(conversations) || !conversations.length) return;
  const avatars = {};
  for (const conv of conversations) {
    if (!conv || typeof conv !== "object") continue;
    if (conv.id && conv.group?.avatarUrl) {
      avatars[`conv:${conv.id}`] = conv.group.avatarUrl;
    }
    for (const member of conv.members || []) {
      if (member?.id && member.avatarUrl && member.id !== state.user?.id) {
        avatars[member.id] = member.avatarUrl;
      }
    }
    const other = conv.peer || (!conv.group ? getOtherMember(conv) : null);
    if (other?.id && other.avatarUrl && other.id !== state.user?.id) {
      avatars[other.id] = other.avatarUrl;
      if (conv.id && !conv.group) {
        avatars[`conv:${conv.id}`] = other.avatarUrl;
      }
    }
  }
  if (Object.keys(avatars).length > 0) {
    notifyAndroidPushBridge({ type: "peer_avatars", avatars });
  }
}

function cacheConversations(view = state.conversationView) {
  if (view === "starred" || view === "status") return;
  writeJson(cacheKey(conversationsCacheSuffix(view)), state.conversations);
  syncPeerAvatarsToAndroid(state.conversations);
}

function loadCachedConversations(view = state.conversationView) {
  return readJson(cacheKey(conversationsCacheSuffix(view)), []);
}

function cacheMessages(conversationId, messages = state.messages) {
  if (!conversationId) return;
  writeJson(cacheKey(`cachedMessages:${conversationId}`), messages);
}

function loadCachedMessages(conversationId) {
  return readJson(cacheKey(`cachedMessages:${conversationId}`), []);
}

function saveMessageDraft(conversationId, text) {
  if (!conversationId || !state.user?.id) return;
  const key = cacheKey(`draft:${conversationId}:${state.user.id}`);
  if (text && text.trim()) {
    localStorage.setItem(key, text);
  } else {
    localStorage.removeItem(key);
  }
}

function getMessageDraft(conversationId) {
  if (!conversationId || !state.user?.id) return "";
  const key = cacheKey(`draft:${conversationId}:${state.user.id}`);
  return localStorage.getItem(key) || "";
}

function cacheOfflineUnlockCode(code) {
  if (state.user?.id && /^\d{6}$/.test(code)) {
    localStorage.setItem(cacheKey(`offlinePrivacyCode:${state.user.id}`), code);
    syncSessionToAndroid();
  }
}

function clearOfflineUnlockCode() {
  if (state.user?.id) {
    localStorage.removeItem(cacheKey(`offlinePrivacyCode:${state.user.id}`));
    syncSessionToAndroid();
  }
}

function setAppReady() {
  document.body.classList.remove("app-booting");
  ensureTopbarControlsVisible();
  normalizeUiText();
  setTimeout(ensureTopbarControlsVisible, 250);
  setTimeout(ensureTopbarControlsVisible, 1200);
}

function ensureTopbarControlsVisible() {
  const sidebar = document.querySelector(".sidebar");
  if (sidebar && !document.querySelector(".sidebar-fixed-actions")) {
    sidebar.insertAdjacentHTML("afterbegin", `
      <div class="sidebar-fixed-actions">
        <button id="panicHideBtn" class="icon-button" type="button" title="Hide">H</button>
        <button id="topbarMenuBtn" class="icon-button" type="button" title="More options">&#8942;</button>
        <div id="topbarActionMenu" class="topbar-action-menu hidden" role="menu" aria-label="More options">
          <button id="profileBtn" type="button" role="menuitem"><span class="menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c.6-3.4 3.2-5.5 7-5.5s6.4 2.1 7 5.5"></path></svg></span> Profile</button>
          <button id="forgotHiddenSecretBtn" type="button" role="menuitem">Forgot hidden chat code?</button>
          <button id="sidebarUpdateBtn" type="button" role="menuitem"><span class="menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5"></path><path d="M5 17v3h14v-3"></path></svg></span> Update</button>
          <button id="shareAppBtn" type="button" role="menuitem"><span class="menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"></circle><circle cx="6" cy="12" r="2.5"></circle><circle cx="18" cy="19" r="2.5"></circle><path d="m8.3 10.8 7.4-4.5m-7.4 6.9 7.4 4.5"></path></svg></span> Share App</button>
          <button id="logoutBtn" type="button" role="menuitem"><span class="menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 5H5v14h5"></path><path d="M13 8l4 4-4 4m4-4H9"></path></svg></span> Logout</button>
        </div>
      </div>
    `);
  }
  ["panicHideBtn", "topbarMenuBtn", "profileBtn", "forgotHiddenSecretBtn", "sidebarUpdateBtn", "shareAppBtn", "logoutBtn"].forEach((id) => {
    const button = $(id);
    if (!button) return;
    button.classList.remove("hidden");
    button.hidden = false;
    button.style.removeProperty("display");
    button.style.removeProperty("visibility");
    button.style.removeProperty("opacity");
  });
}

function normalizeUiText() {
  const replacements = new Map([
    ["â€¹", "<"],
    ["ï¼‹", "+"],
    ["âž¤", ">"],
    ["Ã—", "x"],
    ["â—‰", "●"],
    ["â–£", "▣"],
    ["â˜º", ":)"],
    ["Â·", "·"],
    ["âœ“", "✓"],
    ["âœ“âœ“", "✓✓"],
    ["â†”", "↔"]
  ]);
  document.querySelectorAll("button, small, span").forEach((node) => {
    if (!node.childElementCount) {
      let text = node.textContent;
      replacements.forEach((value, key) => {
        text = text.split(key).join(value);
      });
      node.textContent = text;
    }
  });
}

function setAuthMode(mode) {
  state.authMode = mode === "signup" ? "signup" : "login";
  $("authSuccess").classList.add("hidden");
  $("authModeSwitch").classList.remove("hidden");
  $("authGoogleSection").classList.remove("hidden");
  $("loginModePrompt").classList.toggle("hidden", state.authMode !== "login");
  $("loginGoogleOnlyPrompt").classList.toggle("hidden", state.authMode !== "login" || state.signupMode !== "google_only");
  $("signupModePrompt").classList.toggle("hidden", state.authMode !== "signup");
  $("signupGoogleOnlyPrompt").classList.toggle("hidden", state.authMode !== "signup" || state.signupMode !== "google_only");
  $("loginMethodTabs").classList.toggle("hidden", state.authMode !== "login");
  $("loginForm").classList.toggle("hidden", state.authMode !== "login");
  $("loginOtpForm").classList.toggle("hidden", state.authMode !== "login" || state.authLoginMethod !== "otp");
  $("signupForm").classList.toggle("hidden", state.authMode !== "signup" || state.signupMode === "google_only");
  $("authError").textContent = "";
  renderGoogleSignInButton(state.authMode);
}

function applySignupMode(mode) {
  state.signupMode = mode === "google_only" ? "google_only" : "google_and_otp";
  $("signupTab").classList.remove("hidden");
  if (state.signupMode === "google_only") resetSignupEmailCode();
  if (!$("authView").classList.contains("hidden")) {
    setAuthMode(state.authMode);
  }
}

function applySecretCodeLoginEnabled(enabled) {
  state.secretCodeLoginEnabled = Boolean(enabled);
  $("calculatorCodeLoginTab")?.classList.toggle("hidden", !state.secretCodeLoginEnabled);
  $("loginMethodTabs")?.classList.toggle("hidden", !state.emailOtpEnabled && !state.secretCodeLoginEnabled);
  if (!state.secretCodeLoginEnabled && state.authLoginMethod === "code") {
    setAuthLoginMethod("password");
  }
}

function applyEmailOtpEnabled(enabled) {
  state.emailOtpEnabled = enabled !== false;
  if (!$("accountChangeMethod").closest("label").classList.contains("hidden")) {
    syncAccountChangeMethodOptions();
  }
  $("passwordRecoveryOtpOption").classList.toggle("hidden", !state.emailOtpEnabled);
  $("passwordRecoveryHint").textContent = state.emailOtpEnabled
    ? "Recover with an email code or verify the Google account linked to your verified email."
    : "Email-code recovery is disabled. Verify the Google account linked to your verified email.";
  $("recoverPasswordSubmit").classList.toggle("hidden", !state.emailOtpEnabled);
  $("recoverPasswordSubmit").disabled = !state.emailOtpEnabled || !state.passwordResetOtpSent;
  $("loginMethodTabs").classList.toggle("hidden", !state.emailOtpEnabled && !state.secretCodeLoginEnabled);
  $("otpLoginTab").classList.toggle("hidden", !state.emailOtpEnabled);
  $("manualSignupPasswordGroup").classList.toggle("hidden", state.emailOtpEnabled);
  $("manualSignupCheckUserId").classList.toggle("hidden", state.emailOtpEnabled);
  $("manualSignupUserIdStatus").classList.toggle("hidden", state.emailOtpEnabled);
  $("manualSignupPassword").required = !state.emailOtpEnabled;
  $("signupSubmit").textContent = state.emailOtpEnabled
    ? (state.signupOtpSent ? "Verify code and create account" : "Send email code")
    : "Create account";
  $("signupOtpCodeGroup").classList.toggle("hidden", state.emailOtpEnabled ? !state.signupOtpSent : true);
  $("signupOtpCode").required = state.emailOtpEnabled && state.signupOtpSent;
  $("signupFields").disabled = state.emailOtpEnabled && state.signupOtpSent;
  $("signupForm").querySelector(".auth-google-intro").textContent = state.emailOtpEnabled
    ? "Create an account with a verified email. Name, email, phone number, and username are required."
    : "Create an account with a password. On first login, verify your email with Google before using the account.";
  if (!state.emailOtpEnabled) {
    if (state.authLoginMethod === "otp") setAuthLoginMethod("password");
    if (state.signupOtpSent) resetSignupEmailCode();
    resetProfileEmailOtp();
    if (state.emailVerificationMethod === "email-otp") {
      state.emailVerificationToken = "";
      state.emailVerificationExpiresAt = 0;
      state.emailVerificationMethod = "";
    }
  }
}

function setAuthLoginMethod(method) {
  if (method === "otp" && !state.emailOtpEnabled) method = "password";
  if (method === "code" && !state.secretCodeLoginEnabled) method = "password";
  state.authLoginMethod = method;
  $("passwordLoginTab")?.classList.toggle("active", state.authLoginMethod === "password");
  $("otpLoginTab")?.classList.toggle("active", state.authLoginMethod === "otp");
  $("calculatorCodeLoginTab")?.classList.toggle("active", state.authLoginMethod === "code");
  $("loginForm")?.classList.toggle("hidden", state.authLoginMethod === "otp");
  $("loginOtpForm")?.classList.toggle("hidden", state.authLoginMethod !== "otp");

  const passwordInput = $("loginForm")?.querySelector('input[name="password"]');
  if (passwordInput) {
    if (state.authLoginMethod === "code") {
      passwordInput.placeholder = "6-digit Calculator Lock Code";
      passwordInput.inputMode = "numeric";
      passwordInput.pattern = "[0-9]{6}";
      passwordInput.maxLength = 6;
    } else {
      passwordInput.placeholder = "Password";
      passwordInput.removeAttribute("inputMode");
      passwordInput.removeAttribute("pattern");
      passwordInput.removeAttribute("maxLength");
    }
  }
  $("authError").textContent = "";
  renderGoogleSignInButton("login");
}

function requestNativeGoogleAuth({ flow = "auth", emailHint = "", statusEl = null } = {}) {
  state.googleFlow = flow;
  if (!state.googleClientId) {
    if (statusEl) statusEl.textContent = "Google sign-in is not configured on this server.";
    return false;
  }
  state.nativeGoogleAuthActive = true;
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  if (flow === "auth") {
    $("authError").textContent = "";
    $("authSuccess").textContent = "Opening Google account selector...";
    $("authSuccess").classList.remove("hidden");
  } else if (statusEl) {
    statusEl.textContent = "Opening Google account selector...";
  }
  const sent = notifyAndroidNativeBridge({
    type: "google_auth",
    flow,
    clientId: state.googleClientId,
    emailHint: String(emailHint || "").trim(),
    theme
  });
  if (!sent) {
    state.nativeGoogleAuthActive = false;
  }
  return sent;
}

function renderNativeAndroidGoogleButton(container, { flow = "auth", label = "Continue with Google", emailHint = "", statusEl = null } = {}) {
  if (!container) return false;
  if (!isAndroidNativeApp()) return false;
  container.replaceChildren();
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "native-google-auth-btn";
  btn.innerHTML = `
    <span class="native-google-auth-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"/>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"/>
        <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z"/>
        <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"/>
      </svg>
    </span>
    <span>${escapeHtml(label)}</span>
  `;
  btn.addEventListener("click", () => {
    requestNativeGoogleAuth({ flow, emailHint, statusEl });
  });
  container.appendChild(btn);
  return true;
}

function renderGoogleSignInButton(mode = ($("signupTab")?.classList.contains("active") ? "signup" : "login")) {
  state.googleFlow = "auth";
  const button = $("googleSignInButton");
  const unavailable = $("googleSignInUnavailable");
  button.replaceChildren();
  if (!state.googleClientId) {
    unavailable.textContent = "Google sign-in is not configured yet. Set GOOGLE_CLIENT_ID on the server.";
    unavailable.classList.remove("hidden");
    return;
  }
  if (isAndroidNativeApp()) {
    unavailable.classList.add("hidden");
    const label = mode === "signup" ? "Sign up with Google" : "Continue with Google";
    renderNativeAndroidGoogleButton(button, { flow: "auth", label, statusEl: $("authError") });
    return;
  }
  if (!window.google?.accounts?.id) {
    unavailable.textContent = "Google sign-in could not load. Check your internet connection and try again.";
    unavailable.classList.remove("hidden");
    return;
  }
  unavailable.classList.add("hidden");
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false
    });
    state.googleInitialized = true;
  }
  window.google.accounts.id.renderButton(button, {
    theme: "outline",
    size: "large",
    shape: "rectangular",
    text: mode === "signup" ? "signup_with" : "signin_with",
    width: Math.max(120, Math.min(360, Math.floor(button.clientWidth || $("authCard").clientWidth - 48)))
  });
}

async function checkGoogleOnboardingUserId() {
  const input = $("googleOnboardingUserId");
  const checkButton = $("googleOnboardingCheckUserId");
  const status = $("googleOnboardingUserIdStatus");
  const suggestions = $("googleOnboardingUserIdSuggestions");
  const userId = input.value.trim().toLowerCase();
  input.value = userId;
  state.googleOnboardingUserIdChecked = "";
  suggestions.replaceChildren();
  suggestions.classList.add("hidden");
  status.dataset.state = "";
  if (!input.checkValidity()) {
    status.textContent = "Use 3–30 lowercase letters, numbers, dots, or underscores. Start and end with a letter or number.";
    status.dataset.state = "error";
    input.focus();
    return false;
  }

  const requestId = ++state.googleOnboardingAvailabilityRequest;
  checkButton.disabled = true;
  checkButton.textContent = "Checking...";
  status.textContent = "Checking username availability...";
  try {
    const result = await api("/api/auth/google/check-user-id", {
      method: "POST",
      body: JSON.stringify({ setupToken: state.googleSetupToken, userId })
    });
    if (requestId !== state.googleOnboardingAvailabilityRequest || input.value.trim().toLowerCase() !== userId) {
      return false;
    }
    if (result.available) {
      state.googleOnboardingUserIdChecked = userId;
      status.textContent = `@${userId} is available.`;
      status.dataset.state = "available";
      return true;
    }

    status.textContent = `@${userId} is already taken. Try one of these:`;
    status.dataset.state = "unavailable";
    for (const suggestion of result.suggestions || []) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.userIdSuggestion = suggestion;
      button.textContent = `@${suggestion}`;
      suggestions.append(button);
    }
    suggestions.classList.toggle("hidden", !suggestions.childElementCount);
    return false;
  } catch (error) {
    if (requestId === state.googleOnboardingAvailabilityRequest) {
      status.textContent = error.message;
      status.dataset.state = "error";
    }
    return false;
  } finally {
    if (requestId === state.googleOnboardingAvailabilityRequest) {
      checkButton.disabled = false;
      checkButton.textContent = "Check availability";
    }
  }
}

function renderFirstLoginGoogleVerifyButton() {
  const button = $("firstLoginGoogleVerifyButton");
  button.replaceChildren();
  state.googleFlow = "pending-verification";
  if (!state.googleClientId) {
    $("firstLoginEmailVerificationStatus").textContent = "Google email verification is not configured on this server.";
    return;
  }
  if (isAndroidNativeApp()) {
    renderNativeAndroidGoogleButton(button, {
      flow: "pending-verification",
      label: "Continue with Google",
      emailHint: state.user?.email || "",
      statusEl: $("firstLoginEmailVerificationStatus")
    });
    return;
  }
  if (!window.google?.accounts?.id) {
    $("firstLoginEmailVerificationStatus").textContent = "Google sign-in is loading. Try again in a moment.";
    return;
  }
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false
    });
    state.googleInitialized = true;
  }
  window.google.accounts.id.renderButton(button, {
    theme: "outline",
    size: "large",
    shape: "rectangular",
    text: "continue_with",
    width: Math.max(220, Math.min(360, Math.floor(button.clientWidth || 320)))
  });
}

function resetProfileEmailOtp() {
  state.profileEmailOtpSent = false;
  $("profileEmailOtpCodeGroup")?.classList.add("hidden");
  if ($("profileEmailOtpCode")) {
    $("profileEmailOtpCode").value = "";
    $("profileEmailOtpCode").required = false;
  }
  if ($("sendProfileEmailOtpBtn")) {
    $("sendProfileEmailOtpBtn").disabled = false;
    $("sendProfileEmailOtpBtn").textContent = "Send code to verified email";
  }
}

function renderPasswordResetGoogleButton() {
  const button = $("passwordResetGoogleButton");
  button.replaceChildren();
  state.googleFlow = "password-reset";
  if (!state.googleClientId) {
    $("passwordRecoveryHint").textContent = "Google password recovery is not configured on this server.";
    return;
  }
  if (isAndroidNativeApp()) {
    renderNativeAndroidGoogleButton(button, {
      flow: "password-reset",
      label: "Continue with Google",
      emailHint: state.user?.email || "",
      statusEl: $("passwordChangeMessage")
    });
    return;
  }
  if (!window.google?.accounts?.id) {
    $("passwordRecoveryHint").textContent = "Google sign-in is loading. Try again in a moment.";
    return;
  }
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false
    });
    state.googleInitialized = true;
  }
  window.google.accounts.id.renderButton(button, {
    theme: "outline",
    size: "large",
    shape: "rectangular",
    text: "continue_with",
    width: Math.max(220, Math.min(360, Math.floor($("passwordChangeModal").clientWidth - 64)))
  });
}

function renderAccountChangeGoogleButton() {
  const button = $("accountChangeGoogleButton");
  button.replaceChildren();
  state.googleFlow = "profile-account-change";
  if (!state.googleClientId) {
    $("accountFieldMessage").textContent = "Google verification is not configured on this server.";
    return;
  }
  if (isAndroidNativeApp()) {
    renderNativeAndroidGoogleButton(button, {
      flow: "profile-account-change",
      label: "Continue with Google",
      emailHint: state.user?.email || "",
      statusEl: $("accountFieldMessage")
    });
    return;
  }
  if (!window.google?.accounts?.id) {
    $("accountFieldMessage").textContent = "Google sign-in is loading. Try again in a moment.";
    return;
  }
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false
    });
    state.googleInitialized = true;
  }
  window.google.accounts.id.renderButton(button, {
    theme: "outline",
    size: "large",
    shape: "rectangular",
    text: "continue_with",
    width: Math.max(220, Math.min(360, Math.floor(button.clientWidth || 320)))
  });
}

const googleIdentityScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
let authGoogleResizeTimer = null;
googleIdentityScript?.addEventListener("load", () => renderGoogleSignInButton());
googleIdentityScript?.addEventListener("load", () => {
  if (!$("firstLoginEmailVerificationOverlay").classList.contains("hidden")) renderFirstLoginGoogleVerifyButton();
  if (!$("passwordChangeModal").classList.contains("hidden") && !$("passwordRecoveryPanel").classList.contains("hidden")) {
    renderPasswordResetGoogleButton();
  }
  if (!$("accountFieldModal").classList.contains("hidden") && $("accountChangeMethod").value === "google") {
    renderAccountChangeGoogleButton();
  }
});
window.addEventListener("resize", () => {
  clearTimeout(authGoogleResizeTimer);
  if (!$("authView").classList.contains("hidden") && state.googleClientId) {
    authGoogleResizeTimer = setTimeout(() => renderGoogleSignInButton(), 120);
  }
});
googleIdentityScript?.addEventListener("error", () => {
  if (isAndroidNativeApp()) return;
  $("googleSignInUnavailable").textContent = "Google sign-in could not load. Check your internet connection and try again.";
  $("googleSignInUnavailable").classList.remove("hidden");
  if (!$("accountFieldModal").classList.contains("hidden")) {
    $("accountFieldMessage").textContent = "Google sign-in could not load. Check your internet connection and try again.";
  }
  if (!$("firstLoginEmailVerificationOverlay").classList.contains("hidden")) {
    $("firstLoginEmailVerificationStatus").textContent = "Google sign-in could not load. Check your internet connection and try again.";
  }
});

async function handleGoogleCredential(response) {
  if (state.googleFlow === "pending-verification" && state.pendingVerificationToken) {
    state.googleFlow = null;
    $("firstLoginEmailVerificationStatus").textContent = "Verifying your Google email...";
    try {
      const result = await api("/api/me/verify-email", {
        method: "POST",
        body: JSON.stringify({ credential: response.credential })
      });
      const token = state.pendingVerificationToken;
      const privacyToken = state.pendingVerificationPrivacyToken;
      $("firstLoginEmailVerificationOverlay").classList.add("hidden");
      await establishSession({ token, privacyToken, user: result.user });
    } catch (error) {
      $("firstLoginEmailVerificationStatus").textContent = error.message;
      renderFirstLoginGoogleVerifyButton();
    }
    return;
  }
  if (state.googleFlow === "password-reset") {
    state.googleFlow = null;
    $("passwordChangeMessage").textContent = "Verifying your Google account...";
    try {
      const newPassword = $("recoveryPasswordNext").value;
      const confirmPassword = $("recoveryPasswordConfirm").value;
      if (newPassword.length < 8 || newPassword.length > 128) {
        throw new Error("New password must be between 8 and 128 characters.");
      }
      if (newPassword !== confirmPassword) throw new Error("New password and confirmation do not match.");
      const result = await api("/api/me/password-reset/google", {
        method: "POST",
        body: JSON.stringify({ credential: response.credential, newPassword })
      });
      state.user = result.user;
      cacheCurrentUser();
      $("passwordChangeModal").classList.add("hidden");
      $("profileMessage").textContent = "Password updated.";
      $("profileMessage").classList.add("success-text");
      $("recoveryPasswordNext").value = "";
      $("recoveryPasswordConfirm").value = "";
    } catch (error) {
      $("passwordChangeMessage").textContent = error.message;
      if (!$("passwordChangeModal").classList.contains("hidden")) renderPasswordResetGoogleButton();
    }
    return;
  }
  if (state.googleFlow === "profile-account-change") {
    const field = state.accountField;
    state.googleFlow = null;
    if (!$("accountFieldForm").reportValidity()) {
      renderAccountChangeGoogleButton();
      return;
    }
    $("accountFieldMessage").textContent = "Verifying your Google account...";
    try {
      const result = await api("/api/me/account-details/google", {
        method: "POST",
        body: JSON.stringify({
          field,
          value: $("accountFieldValue").value.trim(),
          currentPassword: $("accountChangePassword").value,
          credential: response.credential
        })
      });
      finishAccountDetailChange(result.user);
    } catch (error) {
      $("accountFieldMessage").textContent = error.message;
      if (!$("accountFieldModal").classList.contains("hidden")) renderAccountChangeGoogleButton();
    }
    return;
  }
  if (state.googleFlow !== "auth") return;
  $("authError").textContent = "";
  $("authSuccess").textContent = "Verifying Google account...";
  $("authSuccess").classList.remove("hidden");
  try {
    const result = await api("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential: response.credential })
    });
    $("authSuccess").classList.add("hidden");
    if (result.setupToken) {
      state.googleSetupToken = result.setupToken;
      state.googleOnboardingUserIdChecked = "";
      $("googleOnboardingUserId").value = "";
      $("googleOnboardingUserIdStatus").textContent = "";
      $("googleOnboardingUserIdStatus").dataset.state = "";
      $("googleOnboardingUserIdSuggestions").replaceChildren();
      $("googleOnboardingUserIdSuggestions").classList.add("hidden");
      $("googleOnboardingEmail").textContent = `Verified Google account: ${result.email}`;
      $("googleOnboardingForm").elements.displayName.value = result.displayName || "";
      $("googleOnboardingOverlay").classList.remove("hidden");
      return;
    }
    if (result.admin === true) {
      localStorage.setItem("adminToken", result.token);
      window.location.assign("/vault-6388391842");
      return;
    }
    if (result.emailVerificationRequired) {
      beginPendingEmailVerification(result);
      return;
    }
    await establishSession(result);
  } catch (error) {
    $("authSuccess").classList.add("hidden");
    $("authError").textContent = error.message;
    $("authError")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

function signupFormPayload() {
  const form = $("signupForm");
  return {
    displayName: form.elements.displayName.value.trim(),
    email: form.elements.email.value.trim(),
    mobile: form.elements.mobile.value.trim(),
    userId: form.elements.userId.value.trim(),
    calculatorLockPassword: form.elements.calculatorLockPassword.value.trim(),
    ...(!state.emailOtpEnabled ? { password: form.elements.password.value } : {})
  };
}

function manualSignupAvailabilityKey(payload = signupFormPayload()) {
  return JSON.stringify({
    email: payload.email.trim().toLowerCase(),
    mobile: payload.mobile.replace(/\D/g, ""),
    userId: payload.userId.trim().toLowerCase()
  });
}

async function checkManualSignupAvailability() {
  const userIdInput = $("manualSignupUserId");
  const checkButton = $("manualSignupCheckUserId");
  const status = $("manualSignupUserIdStatus");
  const suggestions = $("manualSignupUserIdSuggestions");
  const payload = signupFormPayload();
  const userId = payload.userId.toLowerCase();
  state.manualSignupAvailabilityChecked = "";
  suggestions.replaceChildren();
  suggestions.classList.add("hidden");
  status.dataset.state = "";

  if (!userIdInput.checkValidity()) {
    status.textContent = "Use 3–30 letters, numbers, dots, or underscores. Start and end with a letter or number.";
    status.dataset.state = "error";
    userIdInput.focus();
    return false;
  }

  const requestId = ++state.manualSignupAvailabilityRequest;
  checkButton.disabled = true;
  checkButton.textContent = "Checking...";
  status.textContent = "Checking username, email, and phone availability...";
  try {
    const result = await api("/api/auth/manual-signup/check-availability", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (requestId !== state.manualSignupAvailabilityRequest
      || manualSignupAvailabilityKey() !== manualSignupAvailabilityKey(payload)) {
      return false;
    }

    if (!result.available) {
      const conflicts = [];
      if (result.emailAvailable === false) conflicts.push("Email address is already registered. Use another email.");
      if (result.mobileAvailable === false) conflicts.push("Phone number is already registered. Use another phone number.");
      if (!result.userIdAvailable) conflicts.push(`Username @${userId} is already taken.`);
      status.textContent = conflicts.join(" ");
      status.dataset.state = "unavailable";
      for (const suggestion of result.suggestions || []) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.manualUserIdSuggestion = suggestion;
        button.textContent = `@${suggestion}`;
        suggestions.append(button);
      }
      suggestions.classList.toggle("hidden", !suggestions.childElementCount);
      return false;
    }

    state.manualSignupAvailabilityChecked = manualSignupAvailabilityKey(payload);
    const availableDetails = [`@${userId} is available.`];
    if (result.emailAvailable === true) availableDetails.push("Email address is available.");
    if (result.mobileAvailable === true) availableDetails.push("Phone number is available.");
    status.textContent = availableDetails.join(" ");
    status.dataset.state = "available";
    return true;
  } catch (error) {
    if (requestId === state.manualSignupAvailabilityRequest) {
      status.textContent = error.message;
      status.dataset.state = "error";
    }
    return false;
  } finally {
    if (requestId === state.manualSignupAvailabilityRequest) {
      checkButton.disabled = false;
      checkButton.textContent = "Check availability";
    }
  }
}

async function requestSignupEmailCode(payload = state.signupOtpPayload) {
  if (!payload) throw new Error("Fill in your account details first.");
  $("signupMessage").textContent = "Sending email code...";
  const response = await api("/api/auth/email/signup/request", {
    method: "POST",
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90_000)
  });
  state.signupOtpPayload = payload;
  state.signupOtpEmail = response.email;
  state.signupOtpSent = true;
  $("signupFields").disabled = true;
  $("signupOtpCodeGroup").classList.remove("hidden");
  $("signupOtpCode").required = true;
  $("signupSubmit").textContent = "Verify code and create account";
  $("signupMessage").textContent = `A verification code was sent to ${response.email}. It expires in 10 minutes.`;
  $("signupOtpCode").focus();
}

function resetSignupEmailCode() {
  state.signupOtpSent = false;
  state.signupOtpEmail = "";
  state.signupOtpPayload = null;
  $("signupFields").disabled = false;
  $("signupOtpCodeGroup").classList.add("hidden");
  $("signupOtpCode").required = false;
  $("signupOtpCode").value = "";
  $("signupSubmit").textContent = state.emailOtpEnabled ? "Send email code" : "Create account";
  $("signupMessage").textContent = "";
}

async function requestLoginEmailCode() {
  const email = $("loginOtpEmail").value.trim();
  $("loginOtpMessage").textContent = "Sending email code...";
  const response = await api("/api/auth/email/login/request", {
    method: "POST",
    body: JSON.stringify({ email }),
    signal: AbortSignal.timeout(90_000)
  });
  state.loginOtpSent = true;
  state.loginOtpEmail = response.email;
  $("loginOtpEmail").disabled = true;
  $("loginOtpCodeGroup").classList.remove("hidden");
  $("loginOtpCode").required = true;
  $("loginOtpSubmit").textContent = "Verify code and login";
  $("loginOtpMessage").textContent = `A sign-in code was sent to ${response.email}. It expires in 10 minutes.`;
  $("loginOtpCode").focus();
}

function resetLoginEmailCode() {
  state.loginOtpSent = false;
  state.loginOtpEmail = "";
  $("loginOtpEmail").disabled = false;
  $("loginOtpCodeGroup").classList.add("hidden");
  $("loginOtpCode").required = false;
  $("loginOtpCode").value = "";
  $("loginOtpSubmit").textContent = "Send email code";
  $("loginOtpMessage").textContent = "";
}

function beginPendingEmailVerification({ token, privacyToken, user }) {
  state.pendingVerificationToken = token;
  state.pendingVerificationPrivacyToken = privacyToken || "";
  state.token = token;
  state.user = user;
  state.privacyToken = null;
  localStorage.removeItem("chatToken");
  sessionStorage.removeItem("privacyToken");
  $("chatView").classList.add("hidden");
  $("firstLoginEmailVerificationAddress").textContent = `Account email: ${user.email || "not set"}`;
  $("firstLoginEmailVerificationStatus").textContent = "Choose a Google account to verify your email.";
  $("firstLoginEmailVerificationOverlay").classList.remove("hidden");
  renderFirstLoginGoogleVerifyButton();
}

async function establishSession({ token, privacyToken, user }) {
  state.pendingVerificationToken = "";
  state.pendingVerificationPrivacyToken = "";
  $("firstLoginEmailVerificationOverlay").classList.add("hidden");
  state.token = token;
  state.user = user;
  state.emailVerificationToken = "";
  state.emailVerificationExpiresAt = 0;
  state.emailVerificationMethod = "";
  resetProfileEmailOtp();
  state.googleFlow = null;
  if (privacyToken) {
    state.privacyToken = privacyToken;
    sessionStorage.setItem("privacyToken", privacyToken);
  }
  localStorage.setItem("chatToken", token);
  cacheCurrentUser();
  syncNotificationPreferencesToNative();
  notifyAndroidPushBridge({
    type: "auth",
    token,
    notificationEnabled: state.user?.notificationEnabled !== false
  });
  showChat();
  connectSocket();
  await loadConversations();
  await loadPendingShare();
  if (state.user?.notificationEnabled !== false && "Notification" in window && !isAndroidNativeApp()) {
    await requestNotificationPermission();
    if (Notification.permission === "granted") await ensurePushSubscription();
  }
}

function syncProfileIdentity() {
  if (!state.user) return;
  $("profileName").value = state.user.displayName || "";
  $("profileStatusInput").value = state.user.statusText || "";
  $("profileSummaryName").textContent = state.user.displayName || "Your name";
  $("profileSummaryUserId").textContent = state.user.userId ? `@${state.user.userId}` : "";
  $("profileSummaryEmail").textContent = state.user.email || "No email address";
  $("profileSummaryMobile").textContent = state.user.mobile || "No phone number";
  $("profileSummaryStatus").textContent = state.user.statusText || "No status added";
  $("editUserIdValue").textContent = state.user.userId || "Not set";
  $("editMobileValue").textContent = state.user.mobile || "Not set";
  $("editEmailValue").textContent = state.user.email || "Not set";
  renderAvatarInto($("profileAvatarPreview"), state.user, state.user.displayName);
  renderAvatarInto($("profileEditAvatarPreview"), state.user, state.user.displayName);
}

function showChat() {
  if (state.updateBlocked) return;
  $("updateRequiredView").classList.add("hidden");
  $("calculatorPrivacyView").classList.add("hidden");
  $("calculatorPrivacyView").classList.remove("unlocking");
  $("authView").classList.add("hidden");
  $("chatView").classList.remove("hidden");
  setAppReady();
  $("meName").textContent = state.user.displayName;
  $("meHandle").textContent = [state.user.userId, state.user.mobile].filter(Boolean).join(" · ");
  const isAdminUserMode = sessionStorage.getItem("adminUserMode") === "true"
    && Boolean(localStorage.getItem("adminToken"));
  $("adminModeBtn").classList.toggle("hidden", !isAdminUserMode);
  $("adminAccountEditNotice").classList.toggle("hidden", !isAdminUserMode);
  ensureTopbarControlsVisible();
  syncProfileIdentity();
  syncPrivacySettings();
  syncMessageAutoDeleteSettings();
  syncProfileSettings();
  clearPrivacyAwayLock();
  syncAndroidSystemBars();
  syncNotificationPreferencesToNative();
  updateNetworkStatusBanner();
  if (state.user?.notificationEnabled !== false && !isAndroidNativeApp()) {
    requestNotificationPermission();
    if ("Notification" in window && Notification.permission === "granted") {
      ensurePushSubscription().catch(() => {});
    }
  }
}

async function showAuth() {
  if (state.updateBlocked) return;
  $("updateRequiredView").classList.add("hidden");
  endCall(false);
  state.socket?.disconnect();
  clearTimeout(state.privacyAutoLockTimer);
  clearPrivacyAwayLock();
  $("calculatorPrivacyView").classList.add("hidden");
  $("authView").classList.remove("hidden");
  $("chatView").classList.add("hidden");
  setAuthMode(state.authMode);
  setAppReady();
}

async function logout() {
  handleAfterViewingAppBackground();
  syncActiveConversationToAndroid("");
  clearNativeSessionBackup();
  if (state.token) {
    localStorage.removeItem(cacheKey("cachedUser"));
    localStorage.removeItem(cacheKey("cachedConversations"));
    localStorage.removeItem(cacheKey("cachedConversations:archived"));
    if (state.user?.id) {
      localStorage.removeItem(cacheKey(`offlinePrivacyCode:${state.user.id}`));
    }
  }
  const previousUserId = state.user?.id;
  localStorage.removeItem("chatToken");
  sessionStorage.removeItem("privacyToken");
  sessionStorage.removeItem("adminUserMode");
  sessionStorage.removeItem("adminReturnUrl");
  clearTimeout(state.outboxRetryTimer);
  state.outboxRetryTimer = null;
  clearTimeout(state.backendProbeTimer);
  state.backendProbeTimer = null;
  clearTimeout(state.connectionRestoredTimer);
  state.connectionRestoredTimer = null;
  state.connectionRestoredUntil = 0;
  state.needsPostOfflineProfileSync = false;
  state.outboxInFlight.clear();
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_MEDIA_CACHE" });
  } catch {
  }
  if (previousUserId) {
    const removed = state.offlineOutbox.filter((item) => !item.senderId || item.senderId === previousUserId);
    for (const item of removed) {
      if (item.pendingMediaId) deleteOfflineMediaRecord(item.pendingMediaId).catch(() => {});
    }
    state.offlineOutbox = state.offlineOutbox.filter((item) => item.senderId && item.senderId !== previousUserId);
    saveOfflineOutbox();
  } else {
    localStorage.removeItem("offlineOutbox");
    state.offlineOutbox = [];
  }
  state.token = null;
  state.privacyToken = null;
  state.emailVerificationToken = "";
  state.emailVerificationExpiresAt = 0;
  state.emailVerificationMethod = "";
  state.pendingVerificationToken = "";
  state.pendingVerificationPrivacyToken = "";
  state.googleFlow = null;
  state.user = null;
  updateNetworkStatusBanner();
  await showAuth();
  syncAndroidSystemBars();
}

function connectSocket() {
  if (!state.token || (privacyEnabled() && !state.privacyToken) || typeof io !== "function") return;
  if (state.socket?.connected) return;
  state.socket?.disconnect();
  let hasConnectedOnce = false;
  state.socket = io({
    auth: { token: state.token, privacyToken: state.privacyToken },
    transports: ["websocket", "polling"],
    reconnectionDelay: 600,
    reconnectionDelayMax: 4000
  });
  state.socket.on("connect", () => {
    const wasUnreachable = markBackendReachable();
    state.outboxRetryAttempt = 0;
    if (state.activeConversation?.id) {
      state.socket.emit("conversation:join", { conversationId: state.activeConversation.id });
    }
    if (wasUnreachable && getPendingOutboxItemsForUser().length > 0) {
      showConnectionRestoredBannerBrief();
    }
    updateNetworkStatusBanner();
    flushOfflineOutbox().catch(() => {});
    if (hasConnectedOnce || state.needsPostOfflineProfileSync) {
      syncPostOfflineState().catch(() => {});
      scheduleConversationRefresh();
    }
    hasConnectedOnce = true;
  });
  state.socket.on("disconnect", () => {
    if (navigator.onLine === false) {
      state.deviceOffline = true;
      state.networkOnline = false;
      state.serverReachable = false;
    }
    updateNetworkStatusBanner();
  });
  state.socket.on("connect_error", () => {
    markBackendUnreachable();
  });
  state.socket.on("app:update", async ({ updateNotify } = {}) => {
    await checkRequiredUpdate(updateNotify);
  });
  state.socket.on("app:native-update", (_manifest) => {
    if (window.AndroidAppUpdate?.checkForUpdates) {
      try {
        window.AndroidAppUpdate.checkForUpdates(true);
      } catch (err) {
        console.error("Error triggering native update check:", err);
      }
    }
  });
  state.socket.on("app:animations", ({ animations } = {}) => {
    applyAnimationSettings(animations);
  });
  state.socket.on("app:theme", ({ theme } = {}) => {
    if (theme) applyCustomTheme(theme);
  });
  state.socket.on("app:auth-settings", ({ emailOtpEnabled, signupMode, secretCodeLoginEnabled, browserPlusEnabled } = {}) => {
    if (emailOtpEnabled !== undefined) applyEmailOtpEnabled(emailOtpEnabled);
    if (browserPlusEnabled !== undefined) applyBrowserPlusEnabled(browserPlusEnabled);
    if (signupMode !== undefined) applySignupMode(signupMode);
    if (secretCodeLoginEnabled !== undefined) applySecretCodeLoginEnabled(secretCodeLoginEnabled);
  });
  state.socket.on("app:ai-settings", ({ enabled } = {}) => {
    applyVelonaAiGlobalSetting(Boolean(enabled));
  });
  state.socket.on("presence", (presence) => {
    state.presence = presence;
    renderConversations();
    renderHeader();
  });
  state.socket.on("user:location-updated", ({ userId } = {}) => {
    if (state.activeConversation && otherParticipant(state.activeConversation, state.user?.id) === userId) {
      updateSeeLocationButton();
    }
  });
  state.socket.on("scheduled:updated", (item) => {
    window.__metagramOnScheduledUpdate?.(item);
  });
  state.socket.on("me:updated", (updatedUser) => {
    if (!updatedUser?.id || updatedUser.id !== state.user?.id) return;
    window.__metagramApp?.setUser?.(updatedUser);
  });
  state.socket.on("message:new", (message) => {
    if (message.senderId !== state.user.id) {
      state.socket.emit("message:delivered", { messageId: message.id });
    }
    applyRealtimeMessage(message);
    if (message.senderId !== state.user.id && canMarkActiveConversationRead(message.conversationId)) {
      scheduleActiveConversationRead(message.conversationId);
    }
    notifyNewMessage(message);
  });
  state.socket.on("message:status", ({ messageId, readBy, readDetails, deliveredTo, deliveredDetails }) => {
    const message = state.messages.find((item) => item.id === messageId);
    if (message && state.activeConversation?.id === message.conversationId) {
      message.readBy = readBy || message.readBy;
      message.readDetails = readDetails || message.readDetails;
      message.deliveredTo = deliveredTo || message.deliveredTo;
      message.deliveredDetails = deliveredDetails || message.deliveredDetails;
      cacheMessages(message.conversationId);
      if (isCaptureAlert(message)) {
        renderMessages({ preserveScroll: true });
      } else {
        renderMessageDeliveryStatus(message);
      }
      recordViewedAfterViewingMessages(message.conversationId);
      return;
    }
    const matchingConv = state.conversations.find((item) => item.lastMessage?.id === messageId);
    if (matchingConv) {
      if (readBy) matchingConv.lastMessage.readBy = readBy;
      if (readDetails) matchingConv.lastMessage.readDetails = readDetails;
      if (deliveredTo) matchingConv.lastMessage.deliveredTo = deliveredTo;
      if (deliveredDetails) matchingConv.lastMessage.deliveredDetails = deliveredDetails;
      const cached = loadCachedMessages(matchingConv.id);
      const cachedMsg = cached.find((item) => item.id === messageId);
      if (cachedMsg) {
        if (readBy) cachedMsg.readBy = readBy;
        if (readDetails) cachedMsg.readDetails = readDetails;
        if (deliveredTo) cachedMsg.deliveredTo = deliveredTo;
        if (deliveredDetails) cachedMsg.deliveredDetails = deliveredDetails;
        cacheMessages(matchingConv.id, cached);
      }
      if (isAfterViewingConversation(matchingConv) || matchingConv.lastMessage?.afterViewing) {
        scheduleConversationRefresh();
      } else {
        cacheConversations();
        renderConversations();
      }
    }
  });
  state.socket.on("message:edited", ({ message }) => {
    const index = state.messages.findIndex((item) => item.id === message?.id);
    if (index >= 0) state.messages[index] = message;
    renderMessages({ preserveScroll: true });
    scheduleConversationRefresh();
  });
  state.socket.on("message:reaction", ({ messageId, reactions }) => {
    const message = state.messages.find((item) => item.id === messageId);
    if (message) {
      message.reactions = reactions;
      renderMessages({ preserveScroll: true });
    }
    scheduleConversationRefresh();
  });
  state.socket.on("message:saved", ({ messageId, savedState }) => {
    const message = state.messages.find((item) => item.id === messageId);
    if (message) {
      message.savedState = savedState;
      renderMessages({ preserveScroll: true });
    }
    scheduleConversationRefresh();
  });
  state.socket.on("message:unsaved", ({ messageId, savedState }) => {
    const message = state.messages.find((item) => item.id === messageId);
    if (message) {
      message.savedState = savedState;
      renderMessages({ preserveScroll: true });
    }
    scheduleConversationRefresh();
  });
  state.socket.on("message:deleted", ({ messageId, conversationId, deletedFor }) => {
    if (!deletedFor?.includes(state.user.id)) return;
    const cached = loadCachedMessages(conversationId).filter((message) => message.id !== messageId);
    cacheMessages(conversationId, cached);
    if (conversationId !== state.activeConversation?.id) {
      scheduleConversationRefresh();
      return;
    }
    state.messages = state.messages.filter((message) => message.id !== messageId);
    state.viewedAfterViewingIds.delete(messageId);
    state.selectedMessageIds.delete(messageId);
    renderMessages();
    updateBulkActions();
    scheduleConversationRefresh();
  });
  state.socket.on("conversation:updated", ({ conversation }) => {
    if (!conversation?.id) return;
    const index = state.conversations.findIndex((item) => item.id === conversation.id);
    if (index >= 0) {
      state.conversations[index] = conversation;
      state.conversations = mergeOutboxIntoConversations(state.conversations);
      cacheConversations();
      renderConversations();
    } else {
      scheduleConversationRefresh();
    }
    if (state.activeConversation?.id === conversation.id) {
      state.activeConversation = conversation;
      renderHeader();
      renderMessages({ preserveScroll: true });
      recordViewedAfterViewingMessages(conversation.id);
    }
    if (!$("contactDetailsModal").classList.contains("hidden")
      && currentContactDetailsConversation()?.id === conversation.id) {
      showContactDetails();
    }
  });
  state.socket.on("conversation:cleared", ({ conversationId }) => {
    if (conversationId === state.activeConversation?.id) {
      state.messages = [];
      state.selectedMessageIds.clear();
      renderMessages();
      updateBulkActions();
    }
    scheduleConversationRefresh();
  });
  state.socket.on("group:updated", ({ group }) => {
    if (state.activeConversation?.groupId === group?.id) {
      state.activeConversation.group = group;
      renderHeader();
    }
    scheduleConversationRefresh();
  });
  state.socket.on("group:removed", ({ conversationId }) => {
    if (state.activeConversation?.id === conversationId) state.activeConversation = null;
    scheduleConversationRefresh();
    renderHeader();
    renderMessages();
  });
  state.socket.on("status:new", () => {
    if (state.mainTab === "updates") loadStatuses();
  });
  state.socket.on("status:updated", ({ status }) => {
    if (!status?.id) return;
    const index = state.statuses.findIndex((item) => item.id === status.id);
    if (index >= 0) state.statuses[index] = status;
    if (state.activeStatusId === status.id) openStatusViewer(status);
    if (state.mainTab === "updates") renderSectionPanel();
  });
  state.socket.on("status:deleted", ({ statusId }) => {
    state.statuses = state.statuses.filter((status) => status.id !== statusId);
    state.statusSequenceIds = state.statusSequenceIds.filter((id) => id !== statusId);
    if (state.activeStatusId === statusId) closeStatusViewer();
    if (state.mainTab === "updates") renderSectionPanel();
  });
  state.socket.on("app:restore", () => {
    alert("Backup restore hua hai. App sync ke liye refresh hoga.");
    location.reload();
  });
  state.socket.on("typing", ({ conversationId, userId, typing }) => {
    if (conversationId !== state.activeConversation?.id || userId === state.user.id) return;
    $("typingLine").textContent = typing ? "Typing..." : "";
  });
  state.socket.on("account:disabled", ({ reason } = {}) => {
    alert(reason || "Your account is not active.");
    showAuth();
  });
  state.socket.on("call:incoming", ({ conversationId, fromUserId, fromName, callType = "voice" }) => {
    showIncomingCall({ conversationId, fromUserId, fromName, callType });
  });
  state.socket.on("call:accepted", async ({ conversationId, fromUserId }) => {
    if (!state.call.active || state.call.conversationId !== conversationId || state.call.peerId !== fromUserId) return;
    stopCallerRingback();
    const callSessionId = state.call.callSessionId;
    clearTimeout(state.call.ringTimeout);
    state.call.ringTimeout = null;
    $("callStatus").textContent = "Connected. Starting audio...";
    state.call.connectedAt = Date.now();
    persistCallHistory(state.call, "connected");
    syncCallDurationTimer();
    syncCallUiState();
    notifyAndroidPushBridge({
      type: "call_state",
      state: "accepted",
      conversationId,
      callType: state.call.type === "video" ? "video" : "voice"
    });
    syncAndroidCallPiPState();
    try {
      if (state.call.preparePromise) await state.call.preparePromise;
      if (!state.call.active || state.call.callSessionId !== callSessionId || !state.call.peerConnection) return;
      const peerConnection = state.call.peerConnection;
      if (peerConnection.signalingState !== "stable") return;
      const offer = await peerConnection.createOffer();
      if (!state.call.active || state.call.callSessionId !== callSessionId) return;
      await peerConnection.setLocalDescription(offer);
      sendCallSignal({ type: "offer", sdp: peerConnection.localDescription || offer });
    } catch (error) {
      if (state.call.callSessionId === callSessionId) {
        endCall(false);
        alert(error.message);
      }
    }
  });
  state.socket.on("call:rejected", ({ conversationId }) => {
    if (state.call.conversationId !== conversationId) return;
    stopCallerRingback();
    endCall(false, "declined");
    alert("Call declined.");
  });
  state.socket.on("call:busy", ({ conversationId, busyUserName }) => {
    if (state.call.conversationId && state.call.conversationId !== conversationId) return;
    stopCallerRingback();
    endCall(false, "busy");
    showAppMessage("Call Busy", `${busyUserName || "User"} is busy on another call.`);
  });
  state.socket.on("call:ended", ({ conversationId, callStatus }) => {
    if (state.call.conversationId !== conversationId) return;
    stopCallerRingback();
    endCall(false, state.call.direction === "outgoing" && callStatus === "missed" ? "no_answer" : null);
  });
  state.socket.on("call:signal", ({ conversationId, fromUserId, signal }) => {
    handleCallSignal({ conversationId, fromUserId, signal }).catch((error) => {
      endCall(true);
      alert(error.message);
    });
  });
}

function captureLaunchActionFromUrl(rawUrl = location.href) {
  try {
    const parsed = new URL(rawUrl, location.origin);
    const searchParams = parsed.searchParams;
    const conversationId = searchParams.get("conversationId");
    if (!conversationId) return null;
    const action = {
      type: searchParams.get("incomingCall") === "1" && searchParams.get("fromUserId") ? "call" : "conversation",
      conversationId,
      fromUserId: searchParams.get("fromUserId") || "",
      fromName: searchParams.get("fromName") || "User",
      callType: searchParams.get("callType") === "video" ? "video" : "voice",
      callAction: searchParams.get("callAction") || ""
    };
    state.pendingLaunchAction = action;
    return action;
  } catch {
    return null;
  }
}

async function consumePendingLaunchAction() {
  const action = state.pendingLaunchAction;
  if (!action || !state.user || (privacyEnabled() && !state.privacyToken && navigator.onLine)) return;
  state.pendingLaunchAction = null;
  if (action.type === "call" && action.fromUserId) {
    if (!state.socket) connectSocket();
    else if (!state.socket.connected) state.socket.connect();
    handleNativeCallAction(action);
    openConversationById(action.conversationId).catch(() => {});
  } else {
    await openConversationById(action.conversationId).catch(() => {});
  }
  if (location.search.includes("conversationId=")) {
    history.replaceState(null, "", `/?conversationId=${encodeURIComponent(action.conversationId)}`);
  }
}

async function bootstrap() {
  setAppReady();
  registerPwa();
  setInstallButtonsVisible(true);
  showPendingShareError();
  captureLaunchActionFromUrl(location.href);
  restorePersistedSessionFromAndroid();
  state.token = state.token || localStorage.getItem("chatToken");
  if (state.token && !state.user) {
    state.user = loadCachedUser();
  }
  const canContinue = await checkRequiredUpdate();
  if (!canContinue) return;
  if (!state.token) {
    if (state.nativeGoogleAuthActive || !$("authView").classList.contains("hidden")) {
      return;
    }
    showCalculatorPrivacy();
    return;
  }
  state.audioStream?.getTracks().forEach((track) => track.stop());
  state.audioStream = null;
  state.recorder = null;
  if (!navigator.onLine && state.user) {
    state.deviceOffline = true;
    state.networkOnline = false;
    state.serverReachable = false;
    state.needsPostOfflineProfileSync = true;
    if (privacyEnabled() && (privacyAwayExpired() || !state.privacyToken)) {
      showCalculatorPrivacy();
      return;
    }
    showChat();
    ensureTopbarControlsVisible();
    updateNetworkStatusBanner();
    await loadConversations().catch(() => {});
    await consumePendingLaunchAction();
    return;
  }
  try {
    const meData = await api("/api/me", { timeoutMs: 4000 });
    markBackendReachable();
    if (meData.token) {
      updateAuthToken(meData.token);
    }
    state.user = meData.user;
    cacheCurrentUser();
    if (privacyEnabled() && privacyAwayExpired()) {
      lockToCalculator();
      return;
    }
    if (privacyEnabled() && !(await verifyPrivacySession())) {
      showCalculatorPrivacy();
      return;
    }
    showChat();
    checkAccountStatusAndPendingDeletion();
    initLocationSystem();
    syncNotificationPreferencesToNative();
    notifyAndroidPushBridge({
      type: "auth",
      token: state.token,
      notificationEnabled: state.user?.notificationEnabled !== false
    });
    syncSessionToAndroid();
    connectSocket();
    await loadConversations();
    await loadPendingShare();
    await flushOfflineOutbox().catch(() => {});
    ensureTopbarControlsVisible();
    updateNetworkStatusBanner();
    await consumePendingLaunchAction();
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      clearNativeSessionBackup();
      localStorage.removeItem("chatToken");
      sessionStorage.removeItem("privacyToken");
      state.token = null;
      state.privacyToken = null;
      state.user = null;
      showAuth();
      return;
    }
    const cachedUser = state.user || loadCachedUser();
    if (!cachedUser) {
      showCalculatorPrivacy();
      return;
    }
    state.user = cachedUser;
    state.needsPostOfflineProfileSync = true;
    if (error.offline || error.status >= 500) {
      markBackendUnreachable();
    }
    if (privacyEnabled() && (privacyAwayExpired() || !state.privacyToken)) {
      showCalculatorPrivacy();
      return;
    }
    showChat();
    ensureTopbarControlsVisible();
    updateNetworkStatusBanner();
    await loadConversations().catch(() => {});
    if (navigator.onLine && state.serverReachable && state.offlineOutbox.length) {
      flushOfflineOutbox().catch(() => {});
    }
    await consumePendingLaunchAction();
  }
}

async function syncPostOfflineState() {
  if (!state.token) return;
  try {
    const canContinue = await checkRequiredUpdate();
    if (!canContinue) return;
    const meData = await api("/api/me", { timeoutMs: 4500 });
    markBackendReachable();
    if (meData.token) {
      updateAuthToken(meData.token);
    }
    if (meData.user) {
      state.user = meData.user;
      cacheCurrentUser();
      syncNotificationPreferencesToNative();
      notifyAndroidPushBridge({
        type: "auth",
        token: state.token,
        notificationEnabled: state.user?.notificationEnabled !== false
      });
      syncSessionToAndroid();
    }
    state.needsPostOfflineProfileSync = false;
  } catch (error) {
    if (error?.status === 401 || error?.status === 403) {
      clearNativeSessionBackup();
      localStorage.removeItem("chatToken");
      sessionStorage.removeItem("privacyToken");
      state.token = null;
      state.privacyToken = null;
      state.user = null;
      await showAuth();
    }
  }
}

async function checkRequiredUpdate(updateNotify = null) {
  try {
    if (!updateNotify && navigator.onLine === false) {
      state.needsPostOfflineProfileSync = true;
      return true;
    }
    const config = updateNotify ? { updateNotify } : await api("/api/app-config", { timeoutMs: 3200 });
    if (config.googleClientId !== undefined) {
      state.googleClientId = config.googleClientId;
      renderGoogleSignInButton();
      if (!$("accountFieldModal").classList.contains("hidden")) {
        syncAccountChangeMethodOptions();
        syncAccountChangeMethodControls();
      }
    }
    if (config.signupMode !== undefined) applySignupMode(config.signupMode);
    if (config.emailOtpEnabled !== undefined) applyEmailOtpEnabled(config.emailOtpEnabled);
    if (config.browserPlusEnabled !== undefined) applyBrowserPlusEnabled(config.browserPlusEnabled);
    if (config.secretCodeLoginEnabled !== undefined) applySecretCodeLoginEnabled(config.secretCodeLoginEnabled);
    if (config.velonaAiEnabled !== undefined) applyVelonaAiGlobalSetting(Boolean(config.velonaAiEnabled));
    if (config.animations !== undefined) applyAnimationSettings(config.animations);
    if (config.theme) applyCustomTheme(config.theme);
    if (Array.isArray(config.iceServers) && config.iceServers.length) {
      state.iceServers = config.iceServers;
    }
    const notify = config.updateNotify || {};
    state.updateNotify = notify;
    const serverVersion = Number(notify.version || 1);
    const updatedVersion = Number(new URLSearchParams(location.search).get("updated") || 0);
    let installedVersion = Number(localStorage.getItem(APP_VERSION_STORAGE_KEY) || 0);
    if (updatedVersion >= serverVersion) {
      installedVersion = updatedVersion;
      localStorage.setItem(APP_VERSION_STORAGE_KEY, String(updatedVersion));
      history.replaceState(null, "", location.pathname);
    }
    if (!notify.enabled || installedVersion >= serverVersion) {
      state.updateBlocked = false;
      $("updateRequiredView").classList.add("hidden");
      if (serverVersion > installedVersion) {
        localStorage.setItem(APP_VERSION_STORAGE_KEY, String(serverVersion));
      }
      return true;
    }
    showRequiredUpdate(notify);
    return false;
  } catch {
    return true;
  }
}

function applyAnimationSettings(settings = {}) {
  const defaults = { enabled: true, ambient: true, surfaces: true, accents: true, interactions: true };
  state.animations = Object.fromEntries(
    Object.entries(defaults).map(([key, defaultValue]) => [
      key,
      typeof settings?.[key] === "boolean" ? settings[key] : defaultValue
    ])
  );
  const root = document.documentElement;
  root.dataset.animations = state.animations.enabled ? "on" : "off";
  root.dataset.animationAmbient = state.animations.enabled && state.animations.ambient ? "on" : "off";
  root.dataset.animationSurfaces = state.animations.enabled && state.animations.surfaces ? "on" : "off";
  root.dataset.animationAccents = state.animations.enabled && state.animations.accents ? "on" : "off";
  root.dataset.animationInteractions = state.animations.enabled && state.animations.interactions ? "on" : "off";
  try {
    localStorage.setItem("metagramAnimationSettings", JSON.stringify(state.animations));
  } catch (error) {
    console.warn("Could not cache website animation preferences:", error);
  }
}

function applyVelonaAiGlobalSetting(enabled) {
  const isEnabled = Boolean(enabled);
  state.velonaAiEnabled = isEnabled;
  if ($("openAiAssistantBtn")) $("openAiAssistantBtn").classList.toggle("hidden", !isEnabled);
  if ($("chatAiToggleMenuBtn")) {
    $("chatAiToggleMenuBtn").classList.toggle("hidden", !isEnabled || !state.activeConversation);
  }
  if ($("contactAiSection")) {
    $("contactAiSection").classList.toggle("hidden", !isEnabled);
  }
  syncChatOptionsMenu();
  window.__metagramOnAiSettings?.(isEnabled);
}

function applyBrowserPlusEnabled(enabled) {
  state.browserPlusEnabled = enabled !== false;
  const navItem = document.querySelector('[data-main-tab="browser-plus"]');
  if (navItem) {
    navItem.classList.toggle("hidden", !state.browserPlusEnabled);
  }
  if (!state.browserPlusEnabled && state.mainTab === "browser-plus") {
    setMainTab("chats");
  }
}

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

const THEME_CSS_VAR_MAP = Object.freeze({
  primary: "--wa-emerald",
  primaryHover: "--wa-emerald-hover",
  bg: "--wa-bg",
  surface: "--wa-surface",
  card: "--wa-card",
  cardHover: "--wa-card-hover",
  textPrimary: "--wa-text-primary",
  textMuted: "--wa-text-muted",
  textFaint: "--wa-text-faint",
  bubbleOut: "--wa-bubble-out",
  bubbleIn: "--wa-bubble-in",
  line: "--wa-line",
  link: "--wa-link",
  danger: "--wa-danger",
  warning: "--wa-warning",
  info: "--wa-info",
  success: "--wa-success"
});

function isValidHexColor(color) {
  return typeof color === "string" && /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color.trim());
}

function isDefaultThemeTokens(tokens = {}) {
  if (!tokens || Object.keys(tokens).length === 0) return true;
  for (const [key, defaultVal] of Object.entries(DEFAULT_THEME_TOKENS)) {
    if (tokens[key] && tokens[key].toLowerCase() !== defaultVal.toLowerCase()) {
      return false;
    }
  }
  return true;
}

function applyCustomTheme(tokens = {}) {
  const root = document.documentElement;
  if (!root) return;

  if (isDefaultThemeTokens(tokens)) {
    for (const cssVar of Object.values(THEME_CSS_VAR_MAP)) {
      root.style.removeProperty(cssVar);
    }
    return;
  }

  for (const [key, cssVar] of Object.entries(THEME_CSS_VAR_MAP)) {
    if (tokens[key] && isValidHexColor(tokens[key])) {
      root.style.setProperty(cssVar, tokens[key]);
    } else {
      root.style.removeProperty(cssVar);
    }
  }
}

async function refreshPublicAnimationSettings() {
  const response = await fetch("/api/app-config", { cache: "no-store" });
  if (!response.ok) throw new Error(`Animation settings request failed (${response.status}).`);
  const config = await response.json();
  if (config.animations) applyAnimationSettings(config.animations);
  if (config.theme) applyCustomTheme(config.theme);
  if (config.signupMode !== undefined) applySignupMode(config.signupMode);
  if (config.emailOtpEnabled !== undefined) applyEmailOtpEnabled(config.emailOtpEnabled);
  if (config.browserPlusEnabled !== undefined) applyBrowserPlusEnabled(config.browserPlusEnabled);
  if (config.secretCodeLoginEnabled !== undefined) applySecretCodeLoginEnabled(config.secretCodeLoginEnabled);
  if (config.velonaAiEnabled !== undefined) applyVelonaAiGlobalSetting(Boolean(config.velonaAiEnabled));
}

let deletionCountdownInterval = null;

function updateDeletionCountdown(scheduledDeletionAt) {
  const box = $("countdownText");
  if (!box || !scheduledDeletionAt) return;
  const now = Date.now();
  const target = new Date(scheduledDeletionAt).getTime();
  const diff = Math.max(0, target - now);

  if (diff <= 0) {
    box.textContent = "00 Days : 00 Hours : 00 Minutes : 00 Seconds (Processing Deletion)";
    return;
  }

  const seconds = Math.floor((diff / 1000) % 60);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  const pad = (num) => String(num).padStart(2, "0");
  box.textContent = `${pad(days)} Days : ${pad(hours)} Hours : ${pad(minutes)} Minutes : ${pad(seconds)} Seconds`;
}

function startDeletionCountdownTimer(scheduledDeletionAt) {
  if (deletionCountdownInterval) clearInterval(deletionCountdownInterval);
  updateDeletionCountdown(scheduledDeletionAt);
  deletionCountdownInterval = setInterval(() => {
    updateDeletionCountdown(scheduledDeletionAt);
  }, 1000);
}

function checkAccountStatusAndPendingDeletion() {
  if (!state.user) return;

  // 1. Check if account is temporarily deactivated
  if (state.user.accountStatus === "deactivated") {
    $("accountReactivationModal")?.classList.remove("hidden");
    state.socket?.disconnect();
    return;
  }

  // 2. Check if account deletion is pending (30-day grace period)
  if (state.user.deletionRequest && state.user.deletionRequest.status === "pending") {
    startDeletionCountdownTimer(state.user.deletionRequest.scheduledDeletionAt);
    $("accountDeletionPendingModal")?.classList.remove("hidden");
  }
}

function initAccountManagementHandlers() {
  // Deactivation Modal Triggers
  $("deactivateAccountBtn")?.addEventListener("click", () => {
    $("deactivatePasswordInput").value = "";
    $("deactivateMessage").textContent = "";
    $("accountDeactivationModal")?.classList.remove("hidden");
  });

  $("closeDeactivateModalBtn")?.addEventListener("click", () => $("accountDeactivationModal")?.classList.add("hidden"));
  $("cancelDeactivateBtn")?.addEventListener("click", () => $("accountDeactivationModal")?.classList.add("hidden"));

  $("confirmDeactivateBtn")?.addEventListener("click", async () => {
    const password = $("deactivatePasswordInput").value.trim();
    $("deactivateMessage").textContent = "Processing account deactivation...";
    try {
      const res = await api("/api/account/deactivate", {
        method: "POST",
        body: JSON.stringify({ password })
      });
      alert(res.message || "Your account has been temporarily deactivated.");
      localStorage.removeItem("chat_token");
      location.reload();
    } catch (err) {
      $("deactivateMessage").textContent = err.message || "Deactivation failed.";
    }
  });

  // Deletion Request Modal Triggers
  $("deleteAccountBtn")?.addEventListener("click", () => {
    $("deletePasswordInput").value = "";
    $("deleteMessage").textContent = "";
    $("accountDeletionModal")?.classList.remove("hidden");
  });

  $("closeDeleteModalBtn")?.addEventListener("click", () => $("accountDeletionModal")?.classList.add("hidden"));
  $("cancelDeleteBtn")?.addEventListener("click", () => $("accountDeletionModal")?.classList.add("hidden"));

  $("confirmDeleteBtn")?.addEventListener("click", async () => {
    const password = $("deletePasswordInput").value.trim();
    $("deleteMessage").textContent = "Submitting deletion request...";
    try {
      const res = await api("/api/account/delete-request", {
        method: "POST",
        body: JSON.stringify({ password })
      });
      state.user.deletionRequest = res.deletionRequest;
      $("accountDeletionModal")?.classList.add("hidden");
      $("profileModal")?.classList.add("hidden");
      startDeletionCountdownTimer(res.deletionRequest.scheduledDeletionAt);
      $("accountDeletionPendingModal")?.classList.remove("hidden");
    } catch (err) {
      $("deleteMessage").textContent = err.message || "Deletion request failed.";
    }
  });

  // Countdown Login Popup Handlers
  $("ignoreDeletionBtn")?.addEventListener("click", () => {
    $("accountDeletionPendingModal")?.classList.add("hidden");
  });

  $("cancelDeletionRequestBtn")?.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to cancel your 30-day account deletion request? / क्या आप अकाउंट डिलीट करने का अनुरोध रद्द करना चाहते हैं?")) return;
    $("pendingDeletionMessage").textContent = "Cancelling deletion request...";
    try {
      await api("/api/account/cancel-deletion", { method: "POST" });
      if (deletionCountdownInterval) clearInterval(deletionCountdownInterval);
      if (state.user.deletionRequest) state.user.deletionRequest.status = "cancelled";
      $("accountDeletionPendingModal")?.classList.add("hidden");
      alert("Account deletion request cancelled successfully. / आपका अकाउंट डिलीट करने का अनुरोध रद्द कर दिया गया है।");
    } catch (err) {
      $("pendingDeletionMessage").textContent = err.message || "Could not cancel deletion request.";
    }
  });

  // Reactivation Modal Handler
  $("confirmReactivateBtn")?.addEventListener("click", async () => {
    $("reactivateMessage").textContent = "Reactivating your account...";
    try {
      const res = await api("/api/account/reactivate", { method: "POST" });
      state.user = res.user;
      $("accountReactivationModal")?.classList.add("hidden");
      alert(res.message || "Your account has been reactivated!");
      location.reload();
    } catch (err) {
      $("reactivateMessage").textContent = err.message || "Could not reactivate account.";
    }
  });
}

let locationWatchId = null;
let currentChatLocationData = null;

function getOrCreateDeviceId() {
  let devId = localStorage.getItem("metagram_device_id");
  if (!devId) {
    devId = `dev_${crypto.randomUUID()}`;
    localStorage.setItem("metagram_device_id", devId);
  }
  return devId;
}

let locationHeartbeatInterval = null;
let lastAcquiredPosition = null;

function stopLocationSystem() {
  if (locationWatchId !== null && "geolocation" in navigator) {
    navigator.geolocation.clearWatch(locationWatchId);
    locationWatchId = null;
  }
  if (locationHeartbeatInterval !== null) {
    clearInterval(locationHeartbeatInterval);
    locationHeartbeatInterval = null;
  }
}

async function sendLocationUpdate(position) {
  if (!state.user || !position?.coords) return;
  lastAcquiredPosition = position;
  const { latitude, longitude, accuracy } = position.coords;
  const stableDeviceId = getOrCreateDeviceId();
  try {
    await api("/api/location/update", {
      method: "POST",
      body: JSON.stringify({
        latitude,
        longitude,
        accuracy,
        deviceId: stableDeviceId,
        permissionStatus: "granted"
      })
    });
  } catch (error) {
    console.warn("Location update submission failed:", error.message || error);
  }
}

function initLocationSystem() {
  if (!state.user || !("geolocation" in navigator)) return;

  if (localStorage.getItem("metagram_location_denied") === "true") {
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      sendLocationUpdate(position);
      if (locationWatchId === null) {
        locationWatchId = navigator.geolocation.watchPosition(
          sendLocationUpdate,
          (err) => console.warn("Watch position error:", err.message),
          { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }
        );
      }
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        localStorage.setItem("metagram_location_denied", "true");
        stopLocationSystem();
        api("/api/location/update", {
          method: "POST",
          body: JSON.stringify({ permissionStatus: "denied" })
        }).catch(() => {});
      }
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
  );

  if (locationHeartbeatInterval === null) {
    locationHeartbeatInterval = setInterval(() => {
      if (state.user && "geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => sendLocationUpdate(pos),
          (err) => console.warn("Periodic GPS heartbeat error:", err.message),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
        );
      }
    }, 30000);
  }

  window.__metagramLocationPermissionGranted = () => {
    localStorage.removeItem("metagram_location_denied");
    if (state.user) {
      initLocationSystem();
    }
  };

  window.requestLocationPermissionFromApp = () => {
    localStorage.removeItem("metagram_location_denied");
    if (window.AndroidSession?.requestLocationPermission) {
      window.AndroidSession.requestLocationPermission();
    } else if ("geolocation" in navigator) {
      initLocationSystem();
    }
  };

  $("profileSeeLocationBtn")?.addEventListener("click", () => {
    if (!currentChatLocationData?.googleMapsUrl) return;
    const url = currentChatLocationData.googleMapsUrl;
    if (window.MetagramAndroidApp?.openExternalUrl) {
      window.MetagramAndroidApp.openExternalUrl(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  });
}

async function updateSeeLocationButton() {
  const btn = $("profileSeeLocationBtn");
  const label = $("profileSeeLocationLabel");
  if (!btn) return;

  currentChatLocationData = null;
  btn.classList.add("hidden");

  const conversation = currentContactDetailsConversation() || state.activeConversation;
  if (!conversation || conversation.groupId) return;

  const otherUser = getOtherMember(conversation);
  const otherId = otherUser?.id;
  if (!otherId) return;

  try {
    const res = await api(`/api/users/${encodeURIComponent(otherId)}/location`);
    if (res?.ok && res.googleMapsUrl) {
      currentChatLocationData = res;
      if (label) label.textContent = `See Location (${res.statusLabel || "Live Location"})`;
      btn.classList.remove("hidden");
    }
  } catch {
    btn.classList.add("hidden");
  }
}

function buildUpdateUrl(version = state.updateNotify?.version || 1) {
  return `${location.origin}/?updated=${encodeURIComponent(version)}&t=${Date.now()}`;
}

function showRequiredUpdate(updateNotify) {
  state.updateBlocked = true;
  endCall(false);
  state.socket?.disconnect();
  $("calculatorPrivacyView").classList.add("hidden");
  $("authView").classList.add("hidden");
  $("chatView").classList.add("hidden");
  $("profileModal").classList.add("hidden");
  $("shareModal").classList.add("hidden");
  $("callModal").classList.add("hidden");
  $("videoPreviewModal").classList.add("hidden");
  $("updateRequiredMessage").textContent = updateNotify.message || "Please update the app to continue.";
  $("updateAppLink").href = buildUpdateUrl(updateNotify.version || 1);
  $("updateHelpText").textContent = "One tap update. The app will restart automatically, or open the update link.";
  $("updateRequiredView").classList.remove("hidden");
  setAppReady();
}

async function performRequiredUpdate() {
  const button = $("updateNowBtn");
  button.disabled = true;
  button.textContent = "Updating...";
  const updateUrl = buildUpdateUrl(state.updateNotify?.version || 1);
  $("updateAppLink").href = updateUrl;
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(async (registration) => {
        await registration.update().catch(() => {});
        registration.waiting?.postMessage({ type: "SKIP_WAITING" });
        return registration.unregister();
      }));
    }
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    location.replace(updateUrl);
  } catch (error) {
    button.disabled = false;
    button.textContent = "Update app";
    $("updateHelpText").textContent = "Update failed. Open the update link, or close and reopen the app.";
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function ensurePushSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || Notification.permission !== "granted") return;
  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const { publicKey } = await api("/api/push/vapid-public-key");
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }
    if (subscription) {
      await api("/api/push/subscribe", { method: "POST", body: JSON.stringify({ subscription }) });
    }
  } catch (error) {
    console.warn("Push subscription failed:", error);
  }
}

async function unregisterPushSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await api("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) });
      await subscription.unsubscribe();
    }
  } catch (error) {
    console.warn("Push unsubscribe failed:", error);
  }
}

function registerPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js")
      .then((registration) => registration.update().catch(() => {}))
      .catch(() => {});
  }
}

function setInstallButtonsVisible(visible = true) {
  const show = Boolean(visible) && !isAndroidNativeApp();
  document.querySelectorAll(".install-control").forEach((button) => {
    button.classList.toggle("hidden", !show);
  });
}

async function installApp() {
  if (isAndroidNativeApp()) return;
  const isAndroid = /android/i.test(navigator.userAgent);
  if (!isAndroid) {
    if (!await confirm("The Metagram APK is intended for Android devices. Do you still want to download the APK?")) {
      return;
    }
  }
  try {
    const response = await fetch("/api/app-update/manifest", { headers: { "Cache-Control": "no-store" } });
    if (response.ok) {
      const res = await response.json();
      if (res && res.enabled && res.apkUrl) {
        const a = document.createElement("a");
        a.href = res.apkUrl;
        a.download = res.apkFileName || "Metagram.apk";
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
    }
  } catch (error) {
    console.error("APK download error:", error);
  }
  alert("Latest Android APK is currently unavailable for download. Please check back later.");
}

async function shareWithDeviceOrCopy({ title = "Metagram", text = "", url = "", copiedAlert = "Copied to clipboard." }) {
  const cleanUrl = url ? String(url) : "";
  if (notifyAndroidNativeBridge({ type: "share", title, text, url: cleanUrl })) {
    return;
  }
  if (navigator.share) {
    await navigator.share({ title, text, url: cleanUrl || undefined });
    return;
  }
  const copiedText = [text, cleanUrl].filter(Boolean).join("\n");
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(copiedText);
    alert(copiedAlert);
    return;
  }
  if (notifyAndroidNativeBridge({ type: "copy", text: copiedText })) {
    alert(copiedAlert);
    return;
  }
  await showAppInputDialog({
    title: "Copy details",
    message: "Copy this content to share.",
    label: "Content",
    initialValue: copiedText,
    submitLabel: "Done",
    showCancel: false
  });
}

async function shareApp() {
  try {
    const res = await api("/api/app-update/manifest");
    if (res && res.enabled && res.apkUrl) {
      await shareWithDeviceOrCopy({
        title: `Metagram v${res.versionName || ""} (build ${res.versionCode || ""})`,
        text: `Download and install Metagram v${res.versionName || ""} (build ${res.versionCode || ""}).`,
        url: res.apkUrl,
        copiedAlert: "APK download link copied."
      });
      return;
    }
  } catch {}
  const appUrl = "https://metagram-wfbe.onrender.com/";
  await shareWithDeviceOrCopy({
    title: "Metagram",
    text: "Download and install the latest Metagram app.",
    url: appUrl,
    copiedAlert: "App link copied."
  });
}

function openUpdateModal() {
  closeTopbarMenu();
  const modal = $("updateModal");
  if (!modal) return;
  modal.classList.remove("hidden");
  let info = { versionCode: 1, versionName: "1.0.0" };
  if (window.AndroidAppUpdate?.getInstalledVersionInfo) {
    try {
      info = JSON.parse(window.AndroidAppUpdate.getInstalledVersionInfo());
    } catch {}
  }
  $("updateCurrentVersionText").textContent = `v${info.versionName || "1.0.0"} (build ${info.versionCode || 1})`;
  checkUpdatesInModal();
}

function closeUpdateModal() {
  $("updateModal")?.classList.add("hidden");
}

async function checkUpdatesInModal() {
  const latestEl = $("updateLatestVersionText");
  const statusEl = $("updateStatusText");
  const notesContainer = $("updateNotesContainer");
  const notesText = $("updateNotesText");
  const errorNote = $("updateErrorNote");
  const nowBtn = $("updateCenterNowBtn");
  const retryBtn = $("updateCenterRetryBtn");

  if (!latestEl) return;
  latestEl.textContent = "Checking...";
  statusEl.textContent = "Checking for updates...";
  statusEl.style.color = "var(--wa-text-secondary, #667781)";
  notesContainer.classList.add("hidden");
  errorNote.classList.add("hidden");
  nowBtn.classList.add("hidden");
  retryBtn.classList.add("hidden");

  try {
    const res = await fetch("/api/app-update/manifest", { cache: "no-store" });
    if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
    const manifest = await res.json();

    let info = { versionCode: 1, versionName: "1.0.0" };
    if (window.AndroidAppUpdate?.getInstalledVersionInfo) {
      try { info = JSON.parse(window.AndroidAppUpdate.getInstalledVersionInfo()); } catch {}
    }

    if (!manifest.enabled || !manifest.versionCode) {
      latestEl.textContent = `v${info.versionName} (build ${info.versionCode})`;
      statusEl.textContent = "No active update release is currently published by Admin.";
      statusEl.style.color = "var(--wa-text-secondary, #667781)";
      return;
    }

    latestEl.textContent = `v${manifest.versionName} (build ${manifest.versionCode})`;
    if (manifest.versionCode < (info.versionCode || 1)) {
      statusEl.textContent = `Selected release v${manifest.versionName} (build ${manifest.versionCode}) is older than installed version (rollback candidate - manual installation required).`;
      statusEl.style.color = "var(--wa-warn, #f0ad4e)";
      if (manifest.notes) {
        notesText.textContent = manifest.notes;
        notesContainer.classList.remove("hidden");
      }
      return;
    }
    if (manifest.versionCode === (info.versionCode || 1)) {
      statusEl.textContent = `Selected release v${manifest.versionName} (build ${manifest.versionCode}) matches your installed version.`;
      statusEl.style.color = "var(--wa-emerald, #00a884)";
      if (manifest.notes) {
        notesText.textContent = manifest.notes;
        notesContainer.classList.remove("hidden");
      }
      return;
    }

    latestEl.textContent = `v${manifest.versionName} (build ${manifest.versionCode})`;
    statusEl.textContent = `New update available (${manifest.mode || "optional"})`;
    statusEl.style.color = "var(--wa-primary, #005c4b)";
    if (manifest.notes) {
      notesText.textContent = manifest.notes;
      notesContainer.classList.remove("hidden");
    }
    nowBtn.classList.remove("hidden");
    nowBtn.onclick = () => {
      if (window.AndroidAppUpdate?.checkForUpdates) {
        window.AndroidAppUpdate.checkForUpdates(true);
      } else {
        location.href = manifest.apkUrl;
      }
    };
  } catch (err) {
    latestEl.textContent = "Unavailable";
    statusEl.textContent = "Check failed";
    statusEl.style.color = "var(--wa-danger, #ea0038)";
    errorNote.textContent = err.message || "Failed to retrieve update manifest.";
    errorNote.classList.remove("hidden");
    retryBtn.classList.remove("hidden");
    retryBtn.onclick = checkUpdatesInModal;
  }
}

function closeTopbarMenu() {
  $("topbarActionMenu")?.classList.add("hidden");
}

function toggleTopbarMenu() {
  $("topbarActionMenu")?.classList.toggle("hidden");
}

function privacyEnabled() {
  return Boolean(state.user?.privacyMode?.enabled && state.user.privacyMode.hasCode);
}

function syncPrivacySettings() {
  if (!$("privacyModeToggle") || !state.user) return;
  const settings = state.user.privacyMode || {};
  $("privacyModeToggle").checked = Boolean(settings.enabled);
  $("privacyAutoLock").value = String(settings.autoLockMinutes || 0);
  $("privacyPanicShortcut").value = settings.panicShortcut || "button";
  $("privacyCodeLabel").textContent = settings.hasCode ? "Change calculator lock code" : "Set calculator lock code";
  if (settings.hasCode && settings.enabled) {
    $("privacyCodeStatus").textContent = "Your custom calculator lock code is active (default 123456 is disabled). Leave blank to keep it.";
  } else if (settings.hasCode) {
    $("privacyCodeStatus").textContent = "Custom code is saved, but privacy mode is OFF (default 123456 is active).";
  } else {
    $("privacyCodeStatus").textContent = "Default calculator lock (123456) is active. Set a 6-digit code to replace it.";
  }
  if ($("privacyCodeInput")) $("privacyCodeInput").dataset.wasEmpty = "true";
  syncPrivacyCodeControls();
  ensureTopbarControlsVisible();
}

function syncPrivacyCodeControls() {
  const input = $("privacyCodeInput");
  const value = input?.value.trim() || "";
  const changingCode = Boolean(value);
  if (input && changingCode && input.dataset.wasEmpty !== "false" && $("privacyModeToggle") && !$("privacyModeToggle").checked) {
    $("privacyModeToggle").checked = true;
  }
  if (input) input.dataset.wasEmpty = changingCode ? "false" : "true";
  $("privacyCurrentPasswordGroup")?.classList.toggle("hidden", !changingCode);
  if ($("privacyCurrentPassword")) $("privacyCurrentPassword").required = changingCode;
}

$("privacyCodeInput")?.addEventListener("input", syncPrivacyCodeControls);

function syncNotificationPreferencesToNative({ requestPermission = false } = {}) {
  if (!state.user) return;
  const enabled = state.user.notificationEnabled !== false;
  notifyAndroidPushBridge({
    type: "settings",
    notificationEnabled: enabled,
    requestPermission: Boolean(requestPermission && enabled)
  });
}

function syncActiveConversationToAndroid(conversationId = "") {
  notifyAndroidPushBridge({
    type: "active_conversation",
    conversationId: String(conversationId || "")
  });
}

function syncProfileSettings() {
  if (!state.user) return;
  if ($("notificationToggle")) $("notificationToggle").checked = state.user.notificationEnabled !== false;
  if ($("showMobileToggle")) $("showMobileToggle").checked = state.user.showMobileNumber !== false;
  syncNotificationPreferencesToNative();
  loadBlockedUsers();
}

async function loadBlockedUsers() {
  const container = $("blockedUsersList");
  if (!container) return;
  try {
    const res = await api("/api/users/blocked");
    const users = Array.isArray(res?.users) ? res.users : [];
    if (!users.length) {
      container.innerHTML = `<p class="section-empty">No blocked users.</p>`;
      return;
    }
    container.innerHTML = users.map((u) => `
      <div class="blocked-user-row">
        <div class="blocked-user-info">
          <span class="avatar sm">${esc(u.displayName?.[0] || u.userId?.[0] || "U")}</span>
          <div>
            <strong>${esc(u.displayName || u.userId)}</strong>
            <small>@${esc(u.userId)}</small>
          </div>
        </div>
        <button class="secondary sm" type="button" data-unblock-id="${esc(u.id)}">Unblock</button>
      </div>
    `).join("");
  } catch {
    container.innerHTML = `<p class="section-empty">Could not load blocked users.</p>`;
  }
}

$("blockedUsersList")?.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-unblock-id]");
  if (!btn) return;
  const userId = btn.dataset.unblockId;
  try {
    const res = await api(`/api/users/${encodeURIComponent(userId)}/unblock`, { method: "POST" });
    if (res?.user) {
      state.user = res.user;
      cacheCurrentUser();
    }
    loadBlockedUsers();
    showAppMessage("Unblocked", "User has been unblocked successfully.");
  } catch (error) {
    showAppMessage("Unblock Failed", error.message);
  }
});

async function blockUser(userId, userName) {
  const confirmed = await showAppConfirm(`You will no longer receive messages or calls from ${userName || "this user"}.`, "Block User?");
  if (!confirmed) return;
  try {
    const res = await api(`/api/users/${encodeURIComponent(userId)}/block`, { method: "POST" });
    if (res?.user) {
      state.user = res.user;
      cacheCurrentUser();
    }
    showAppMessage("Blocked", "User has been blocked.");
  } catch (error) {
    showAppMessage("Block Failed", error.message);
  }
}

$("notificationToggle")?.addEventListener("change", async (event) => {
  if (!state.user) return;
  const nextEnabled = event.target.checked === true;
  const previousEnabled = state.user.notificationEnabled !== false;
  state.user.notificationEnabled = nextEnabled;
  cacheCurrentUser();
  syncNotificationPreferencesToNative({ requestPermission: nextEnabled });
  if (!isAndroidNativeApp()) {
    if (nextEnabled) {
      requestNotificationPermission().catch(() => {});
    } else {
      unregisterPushSubscription().catch(() => {});
    }
  }
  try {
    const result = await api("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ notificationEnabled: nextEnabled })
    });
    if (result?.user) {
      state.user = result.user;
      cacheCurrentUser();
      const confirmed = state.user.notificationEnabled !== false;
      $("notificationToggle").checked = confirmed;
      syncNotificationPreferencesToNative({ requestPermission: confirmed });
    }
    if ($("profileMessage")) {
      $("profileMessage").textContent = nextEnabled ? "Push notifications enabled." : "Push notifications disabled.";
      $("profileMessage").classList.add("success-text");
    }
  } catch (error) {
    if (error?.offline) {
      if ($("profileMessage")) {
        $("profileMessage").textContent = nextEnabled
          ? "Connect to internet to enable notifications on server."
          : "Notifications muted on this device. Connect to internet to sync.";
        $("profileMessage").classList.remove("success-text");
      }
      return;
    }
    state.user.notificationEnabled = previousEnabled;
    $("notificationToggle").checked = previousEnabled;
    cacheCurrentUser();
    syncNotificationPreferencesToNative({ requestPermission: false });
    if ($("profileMessage")) {
      $("profileMessage").textContent = error?.message || "Could not update notification setting.";
      $("profileMessage").classList.remove("success-text");
    }
  }
});

$("showMobileToggle")?.addEventListener("change", async (event) => {
  if (!state.user) return;
  const nextShow = event.target.checked === true;
  const previousShow = state.user.showMobileNumber !== false;
  state.user.showMobileNumber = nextShow;
  cacheCurrentUser();
  try {
    const result = await api("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ showMobileNumber: nextShow })
    });
    if (result?.user) {
      state.user = result.user;
      cacheCurrentUser();
      $("showMobileToggle").checked = state.user.showMobileNumber !== false;
    }
    if ($("profileMessage")) {
      $("profileMessage").textContent = nextShow ? "Mobile number is now visible to other users." : "Mobile number is now hidden from other users.";
      $("profileMessage").classList.add("success-text");
    }
  } catch (error) {
    state.user.showMobileNumber = previousShow;
    $("showMobileToggle").checked = previousShow;
    cacheCurrentUser();
    if ($("profileMessage")) {
      $("profileMessage").textContent = error?.message || "Could not update mobile number visibility.";
      $("profileMessage").classList.remove("success-text");
    }
  }
});

function updateMessageAutoDeleteHint() {
  const hint = $("messageAutoDeleteHint");
  if (!hint) return;
  const enabled = Boolean($("messageAutoDeleteToggle")?.checked);
  const ttl = Number($("messageAutoDeleteTtl")?.value || 24);
  if (!enabled) {
    hint.textContent = "Turn on Auto-delete messages to choose Delete after viewing or a timer.";
  } else if (ttl === -1) {
    hint.textContent = "Messages will be deleted from your chat after viewing as soon as you leave or close it.";
  } else {
    hint.textContent = "Messages will automatically be deleted from your chat after your selected time.";
  }
}

function syncMessageAutoDeleteSettings() {
  if (!$("messageAutoDeleteToggle") || !state.user) return;
  const settings = state.user.messageAutoDelete || {};
  $("messageAutoDeleteToggle").checked = Boolean(settings.enabled);
  const ttl = Number(settings.ttlHours);
  $("messageAutoDeleteTtl").value = ttl === -1 || ttl > 0 ? String(ttl) : "24";
  $("messageAutoDeleteTtl").disabled = !$("messageAutoDeleteToggle").checked;
  refreshCustomSelect($("messageAutoDeleteTtl"));
  updateMessageAutoDeleteHint();
}

async function verifyPrivacySession() {
  if (!privacyEnabled()) return true;
  if (!state.privacyToken) return false;
  try {
    await api("/api/privacy/session", {
      timeoutMs: 3500,
      headers: { "X-Privacy-Token": state.privacyToken }
    });
    return true;
  } catch (error) {
    if (error?.offline || error?.status >= 500) {
      state.needsPostOfflineProfileSync = true;
      return true;
    }
    sessionStorage.removeItem("privacyToken");
    state.privacyToken = null;
    return false;
  }
}

async function refreshPrivacyTokenFromCachedPin() {
  const code = getOfflineUnlockCode();
  if (!privacyEnabled() || state.privacyToken || !code) return false;
  try {
    const data = await api("/api/privacy/unlock", {
      method: "POST",
      timeoutMs: 4000,
      body: JSON.stringify({ code })
    });
    if (!data.ok || !data.privacyToken) return false;
    state.privacyToken = data.privacyToken;
    sessionStorage.setItem("privacyToken", data.privacyToken);
    state.user = data.user;
    cacheCurrentUser();
    return true;
  } catch {
    return false;
  }
}

function showCalculatorPrivacy() {
  if (state.updateBlocked) return;
  endCall(false);
  clearTimeout(state.privacyAutoLockTimer);
  clearPrivacyAwayLock();
  state.socket?.disconnect();
  state.calculatorExpression = "";
  state.calculatorJustEvaluated = false;
  clearCalculatorResetTimer();
  updateCalculatorHistory("");
  updateCalculatorDisplay("0");
  $("profileModal").classList.add("hidden");
  $("shareModal").classList.add("hidden");
  $("callModal").classList.add("hidden");
  $("videoPreviewModal").classList.add("hidden");
  $("authView").classList.add("hidden");
  $("chatView").classList.add("hidden");
  $("calculatorPrivacyView").classList.remove("hidden", "unlocking");
  syncActiveConversationToAndroid("");
  syncAndroidSystemBars();
  if (isAndroidNativeApp()) {
    notifyAndroidNativeBridge({ type: "lock_calculator" });
  }
  setAppReady();
}

async function openUnlockedChat() {
  if (!isAndroidNativeApp()) {
    $("calculatorPrivacyView").classList.add("unlocking");
    await new Promise((resolve) => setTimeout(resolve, 160));
  }
  showChat();
  ensureTopbarControlsVisible();
  updateNetworkStatusBanner();
  if (navigator.onLine !== false && state.serverReachable) {
    if (privacyEnabled() && !state.privacyToken) {
      await refreshPrivacyTokenFromCachedPin().catch(() => false);
    }
    connectSocket();
    flushOfflineOutbox().catch(() => {});
  } else if (navigator.onLine !== false && !state.serverReachable) {
    scheduleBackendRecoveryProbe(true);
  }
  await loadConversations().catch(() => {});
  await loadPendingShare().catch(() => {});
  await consumePendingLaunchAction();
}

function lockToCalculator() {
  if (!privacyEnabled()) return;
  handleAfterViewingAppBackground();
  sessionStorage.removeItem("privacyToken");
  state.privacyToken = null;
  showCalculatorPrivacy();
}

function privacyAutoLockMs() {
  const minutes = Number(state.user?.privacyMode?.autoLockMinutes || 0);
  return privacyEnabled() && minutes > 0 ? minutes * 60 * 1000 : 0;
}

function clearPrivacyAwayLock() {
  clearTimeout(state.privacyAutoLockTimer);
  state.privacyAwayStartedAt = 0;
  localStorage.removeItem("privacyAwayStartedAt");
}

function startPrivacyAwayLock() {
  clearTimeout(state.privacyAutoLockTimer);
  const timeoutMs = privacyAutoLockMs();
  if (!timeoutMs || $("chatView").classList.contains("hidden") || state.nativeOverlayOpen || state.call.active) return;
  if (!state.privacyAwayStartedAt) {
    state.privacyAwayStartedAt = Date.now();
    localStorage.setItem("privacyAwayStartedAt", String(state.privacyAwayStartedAt));
  }
  const elapsed = Date.now() - state.privacyAwayStartedAt;
  const remaining = Math.max(0, timeoutMs - elapsed);
  state.privacyAutoLockTimer = setTimeout(lockToCalculator, remaining);
}

function privacyAwayExpired() {
  const timeoutMs = privacyAutoLockMs();
  const startedAt = Number(localStorage.getItem("privacyAwayStartedAt") || state.privacyAwayStartedAt || 0);
  return Boolean(timeoutMs && startedAt && Date.now() - startedAt >= timeoutMs);
}

function handlePrivacyReturn() {
  if (!privacyEnabled()) return;
  if (privacyAwayExpired()) {
    lockToCalculator();
    return;
  }
  clearPrivacyAwayLock();
}

function handlePrivacyVisibilityChange() {
  if (document.visibilityState === "hidden") startPrivacyAwayLock();
  else handlePrivacyReturn();
}

function formatCalculatorDisplayValue(value) {
  return String(value).replace(/\*/g, "×").replace(/\//g, "÷");
}

function updateCalculatorDisplay(value = state.calculatorExpression || "0") {
  $("calculatorDisplay").textContent = formatCalculatorDisplayValue(value);
}

function updateCalculatorHistory(text = "") {
  $("calculatorHistory").textContent = text;
}

function clearCalculatorResetTimer() {
  if (state.calculatorResetTimer) {
    clearTimeout(state.calculatorResetTimer);
    state.calculatorResetTimer = null;
  }
}

function scheduleCalculatorResetTimer() {
  clearCalculatorResetTimer();
  // Only reset if calculator is still visible and not actively in use
  state.calculatorResetTimer = setTimeout(() => {
    if ($("calculatorPrivacyView").classList.contains("hidden")) return;
    state.calculatorExpression = "";
    state.calculatorJustEvaluated = false;
    updateCalculatorHistory("");
    updateCalculatorDisplay("0");
  }, 60 * 1000);
}

function formatCalculatorValue(value) {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (!Number.isFinite(value)) return "Error";
  if (Number.isInteger(value)) {
    return value.toString();
  }
  const normalized = Number(value.toPrecision(12));
  if (!Number.isFinite(normalized)) return "Error";
  let text = String(normalized);
  if (/e/i.test(text)) {
    const [mantissa, exponentText] = text.split(/e/i);
    const exponent = Number(exponentText || "0");
    const sign = mantissa.startsWith("-") ? "-" : "";
    const unsignedMantissa = sign ? mantissa.slice(1) : mantissa;
    const [integerPart, fractionPart = ""] = unsignedMantissa.split(".");
    const digits = integerPart + fractionPart;
    if (exponent >= 0) {
      const zerosNeeded = exponent - fractionPart.length;
      if (zerosNeeded >= 0) {
        text = sign + digits + "0".repeat(zerosNeeded);
      } else {
        const splitIndex = integerPart.length + exponent;
        text = sign + digits.slice(0, splitIndex) + "." + digits.slice(splitIndex);
      }
    } else {
      const zerosNeeded = Math.abs(exponent) - integerPart.length;
      if (zerosNeeded >= 0) {
        text = sign + "0." + "0".repeat(zerosNeeded) + digits;
      } else {
        const splitIndex = integerPart.length + exponent;
        text = sign + digits.slice(0, splitIndex) + "." + digits.slice(splitIndex);
      }
    }
  }
  if (text.includes(".")) {
    text = text.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  }
  if (text === "-0") text = "0";
  return text;
}

function getCalculatorPreview(expression) {
  const trimmed = String(expression || "").trim();
  const normalized = trimmed.replace(/\s+/g, "").replace(/[×÷]/g, (match) => match === "×" ? "*" : "/");
  const cleanedExpression = normalized.replace(/[+\-*/]+$/, "");
  if (!cleanedExpression || !/[+\-*/]/.test(cleanedExpression)) return "";
  if (!/^[\d+\-*/.]+$/.test(cleanedExpression)) return "";
  const result = evaluateCalculator(cleanedExpression);
  return result === "Error" ? "" : result;
}

function tokenizeCalculatorExpression(expression) {
  const rawTokens = expression.match(/\d*\.?\d+|[+\-*/]/g) || [];
  const tokens = [];
  for (let index = 0; index < rawTokens.length; index += 1) {
    const token = rawTokens[index];
    if (token === "-" && (index === 0 || /[+\-*/]/.test(rawTokens[index - 1]))) {
      const next = rawTokens[index + 1];
      if (!/^\d*\.?\d+$/.test(next || "")) throw new Error("Invalid expression");
      tokens.push(`-${next}`);
      index += 1;
    } else {
      tokens.push(token);
    }
  }
  return tokens;
}

function evaluateCalculator(expression) {
  const trimmed = String(expression || "").trim().replace(/\s+/g, "");
  const normalizedExpression = trimmed.replace(/[×÷]/g, (match) => match === "×" ? "*" : "/");
  const cleanedExpression = normalizedExpression.replace(/[+\-*/]+$/, "");
  if (!cleanedExpression) return "0";
  if (!/^[\d+\-*/.]+$/.test(cleanedExpression)) return "Error";

  let tokens;
  try {
    tokens = tokenizeCalculatorExpression(cleanedExpression);
  } catch {
    return "Error";
  }
  if (!tokens.length) return "0";

  const canUseBigInt = !cleanedExpression.includes(".") && !cleanedExpression.includes("/");
  if (canUseBigInt) {
    try {
      const values = [];
      const operators = [];
      const precedence = { "+": 1, "-": 1, "*": 2 };
      const applyOperator = () => {
        const operator = operators.pop();
        const right = values.pop();
        const left = values.pop();
        if (!operator || left === undefined || right === undefined) throw new Error("Invalid expression");
        if (operator === "+") values.push(left + right);
        if (operator === "-") values.push(left - right);
        if (operator === "*") values.push(left * right);
      };

      for (const token of tokens) {
        if (/^-?\d+$/.test(token)) {
          values.push(BigInt(token));
          continue;
        }
        while (operators.length && precedence[operators.at(-1)] >= precedence[token]) applyOperator();
        operators.push(token);
      }
      while (operators.length) applyOperator();
      if (values.length !== 1) throw new Error("Invalid expression");
      return formatCalculatorValue(values[0]);
    } catch {
      return "Error";
    }
  }

  try {
    const values = [];
    const operators = [];
    const precedence = { "+": 1, "-": 1, "*": 2, "/": 2 };
    const applyOperator = () => {
      const operator = operators.pop();
      const right = values.pop();
      const left = values.pop();
      if (!operator || left === undefined || right === undefined) throw new Error("Invalid expression");
      if (operator === "+") values.push(left + right);
      if (operator === "-") values.push(left - right);
      if (operator === "*") values.push(left * right);
      if (operator === "/") values.push(left / right);
    };

    for (const token of tokens) {
      if (/^-?\d*\.?\d+$/.test(token)) {
        values.push(Number(token));
        continue;
      }
      while (operators.length && precedence[operators.at(-1)] >= precedence[token]) applyOperator();
      operators.push(token);
    }
    while (operators.length) applyOperator();
    if (values.length !== 1) throw new Error("Invalid expression");
    return formatCalculatorValue(values[0]);
  } catch {
    return "Error";
  }
}

function updateCalculatorOutput(displayValue, historyValue = "") {
  updateCalculatorDisplay(displayValue);
  updateCalculatorHistory(historyValue);
}

async function tryPrivacyUnlock(code) {
  const tryLocalUnlock = async () => {
    if (state.user && !privacyEnabled()) {
      if (code === DEFAULT_CALCULATOR_LOCK_CODE) {
        state.needsPostOfflineProfileSync = true;
        await openUnlockedChat();
        return { ok: true };
      }
      return { ok: false, reason: "invalid_code" };
    }
    if (privacyEnabled() && getOfflineUnlockCode() === code) {
      state.needsPostOfflineProfileSync = true;
      await openUnlockedChat();
      return { ok: true };
    }
    return { ok: false, reason: "invalid_code" };
  };
  if (!navigator.onLine) {
    markBackendUnreachable();
    return tryLocalUnlock();
  }
  try {
    const data = await api("/api/privacy/unlock", {
      method: "POST",
      timeoutMs: 3500,
      body: JSON.stringify({ code })
    });
    if (!data.ok || !data.privacyToken) return { ok: false, reason: "invalid_code" };
    if (data.token) {
      updateAuthToken(data.token);
    }
    state.privacyToken = data.privacyToken;
    sessionStorage.setItem("privacyToken", data.privacyToken);
    state.user = data.user;
    cacheCurrentUser();
    if (privacyEnabled()) {
      cacheOfflineUnlockCode(code);
    } else {
      clearOfflineUnlockCode();
    }
    await openUnlockedChat();
    return { ok: true };
  } catch (error) {
    if (error.offline || error.status >= 500) {
      markBackendUnreachable();
      return tryLocalUnlock();
    }
    if (error.status === 401 || error.status === 403) {
      return { ok: false, reason: "unauthorized" };
    }
    return { ok: false, reason: "invalid_code" };
  }
}

function appendCalculatorValue(value) {
  if (!/^[\d.+\-*/]$/.test(value)) return;
  if (state.calculatorJustEvaluated && /[\d.]/.test(value)) {
    state.calculatorExpression = "";
  }
  state.calculatorJustEvaluated = false;
  const last = state.calculatorExpression.slice(-1);
  if ("+-*/".includes(value) && (!state.calculatorExpression || "+-*/".includes(last))) {
    if (value !== "-" || last === "-") return;
  }
  if (value === ".") {
    const part = state.calculatorExpression.split(/[+\-*/]/).pop();
    if (part.includes(".")) return;
  }
  state.calculatorExpression = (state.calculatorExpression + value).slice(0, 32);
  clearCalculatorResetTimer();
  scheduleCalculatorResetTimer();
  updateCalculatorDisplay();
  updateCalculatorHistory(getCalculatorPreview(state.calculatorExpression));
}

async function handleCalculatorEquals() {
  const expression = state.calculatorExpression.trim();
  const unlockMatch = expression.match(/^(\d{6})$/);
  if (unlockMatch) {
    const code = unlockMatch[1];
    restorePersistedSessionFromAndroid();
    state.token = state.token || localStorage.getItem("chatToken");
    if (state.token && !state.user) {
      state.user = loadCachedUser();
    }
    if (state.token) {
      if (state.user && !privacyEnabled()) {
        if (code === DEFAULT_CALCULATOR_LOCK_CODE) {
          await openUnlockedChat();
          return;
        }
      } else {
        const result = await tryPrivacyUnlock(code);
        if (result.ok) return;
        if (result.reason === "unauthorized") {
          clearNativeSessionBackup();
          localStorage.removeItem("chatToken");
          sessionStorage.removeItem("privacyToken");
          state.token = null;
          state.privacyToken = null;
          state.user = null;
          showAuth();
          return;
        }
      }
      updateCalculatorOutput(code, `${code} =`);
      state.calculatorExpression = code;
      state.calculatorJustEvaluated = true;
      clearCalculatorResetTimer();
      scheduleCalculatorResetTimer();
      return;
    }
    if (code === DEFAULT_CALCULATOR_LOCK_CODE) {
      showAuth();
      return;
    }
    updateCalculatorOutput(code, `${code} =`);
    state.calculatorExpression = code;
    state.calculatorJustEvaluated = true;
    clearCalculatorResetTimer();
    scheduleCalculatorResetTimer();
    return;
  }
  const result = evaluateCalculator(expression || "0");
  updateCalculatorOutput(result, expression ? `${expression} =` : "");
  state.calculatorExpression = result === "Error" ? "" : result;
  state.calculatorJustEvaluated = true;
  clearCalculatorResetTimer();
}

window.__metagramNativeUnlockAttempt = async (rawCode) => {
  const code = String(rawCode || "").trim();
  if (!/^\d{6}$/.test(code)) {
    notifyAndroidNativeBridge({ type: "unlock_result", unlocked: false, reason: "invalid_code", code });
    return;
  }
  restorePersistedSessionFromAndroid();
  state.token = state.token || localStorage.getItem("chatToken");
  if (state.token && !state.user) {
    state.user = loadCachedUser();
    if (!state.user && state.bootstrapPromise) {
      await Promise.race([state.bootstrapPromise.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2500))]);
    }
  }
  if (!state.token) {
    if (code === DEFAULT_CALCULATOR_LOCK_CODE) {
      await showAuth();
      syncAndroidSystemBars();
      notifyAndroidNativeBridge({ type: "unlock_result", unlocked: true, mode: "auth", code });
      return;
    }
    notifyAndroidNativeBridge({ type: "unlock_result", unlocked: false, reason: "invalid_code", code });
    return;
  }
  if (state.user && !privacyEnabled()) {
    if (code === DEFAULT_CALCULATOR_LOCK_CODE) {
      await openUnlockedChat();
      notifyAndroidNativeBridge({ type: "unlock_result", unlocked: true, mode: "chat", code });
      return;
    }
    notifyAndroidNativeBridge({ type: "unlock_result", unlocked: false, reason: "invalid_code", code });
    return;
  }
  const result = await tryPrivacyUnlock(code);
  if (result.ok) {
    notifyAndroidNativeBridge({ type: "unlock_result", unlocked: true, mode: "chat", code });
    return;
  }
  if (result.reason === "unauthorized") {
    clearNativeSessionBackup();
    localStorage.removeItem("chatToken");
    sessionStorage.removeItem("privacyToken");
    state.token = null;
    state.privacyToken = null;
    state.user = null;
    await showAuth();
    syncAndroidSystemBars();
    notifyAndroidNativeBridge({ type: "unlock_result", unlocked: true, mode: "auth", code });
    return;
  }
  notifyAndroidNativeBridge({ type: "unlock_result", unlocked: false, reason: "invalid_code", code });
};

function showAppInputDialog({
  title,
  message = "",
  label = "Enter value",
  initialValue = "",
  inputType = "text",
  submitLabel = "Continue",
  cancelLabel = "Cancel",
  showCancel = true,
  minLength = 0,
  errorMessage = ""
}) {
  if (appInputDialogResolver) return Promise.resolve(null);
  const dialog = $("appInputDialog");
  const input = $("appInputDialogValue");
  $("appInputDialogTitle").textContent = title;
  $("appInputDialogMessage").textContent = message;
  $("appInputDialogMessage").classList.toggle("hidden", !message);
  $("appInputDialogLabel").textContent = label;
  $("appInputDialogLabel").classList.toggle("hidden", inputType === "hidden" || !label);
  $("appInputDialogCancel").classList.toggle("hidden", !showCancel);
  $("appInputDialogSubmit").textContent = submitLabel;
  $("appInputDialogCancel").textContent = cancelLabel;
  $("appInputDialogError").textContent = "";
  input.type = inputType;
  input.value = initialValue;
  input.autocomplete = inputType === "password" ? "current-password" : "off";
  dialog.classList.remove("hidden");
  if (inputType === "hidden") $("appInputDialogSubmit").focus();
  else {
    input.focus();
    input.select();
  }

  return new Promise((resolve) => {
    appInputDialogResolver = resolve;
    const finish = (value) => {
      if (!appInputDialogResolver) return;
      const currentResolver = appInputDialogResolver;
      appInputDialogResolver = null;
      dialog.classList.add("hidden");
      $("appInputDialogForm").removeEventListener("submit", onSubmit);
      $("appInputDialogCancel").removeEventListener("click", onCancel);
      $("appInputDialogClose").removeEventListener("click", onCancel);
      dialog.removeEventListener("click", onOverlayClick);
      document.removeEventListener("keydown", onKeyDown);
      currentResolver(value);
    };
    const onSubmit = (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (value.length < minLength) {
        $("appInputDialogError").textContent = errorMessage || `Enter at least ${minLength} characters.`;
        input.focus();
        return;
      }
      finish(value);
    };
    const onCancel = () => finish(null);
    const onOverlayClick = (event) => {
      if (event.target === dialog) onCancel();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !dialog.classList.contains("hidden")) {
        event.preventDefault();
        onCancel();
      }
    };
    $("appInputDialogForm").addEventListener("submit", onSubmit);
    $("appInputDialogCancel").addEventListener("click", onCancel);
    $("appInputDialogClose").addEventListener("click", onCancel);
    dialog.addEventListener("click", onOverlayClick);
    document.addEventListener("keydown", onKeyDown);
  });
}

function showAppMessage(title, message, buttonLabel = "Done") {
  return showAppInputDialog({
    title,
    message,
    label: "",
    submitLabel: buttonLabel,
    cancelLabel: buttonLabel,
    showCancel: false,
    inputType: "hidden"
  });
}

async function showAppConfirm(message, title = "Please confirm") {
  const result = await showAppInputDialog({
    title,
    message,
    label: "",
    submitLabel: "Continue",
    cancelLabel: "Cancel",
    inputType: "hidden"
  });
  return result !== null;
}

window.alert = function (msg) {
  showAppMessage("Notice", String(msg || ""));
};

window.confirm = async function (msg) {
  return await showAppConfirm(String(msg || ""), "Please confirm");
};

async function promptForLockPin(action) {
  if (!state.user) return null;
  if (!state.user.hasLockedChatPin) {
    const newPin = await showAppInputDialog({
      title: "Set chat lock PIN",
      message: "Create a PIN with at least 4 characters. You will need it to open locked chats.",
      label: "New lock PIN",
      inputType: "password",
      minLength: 4,
      errorMessage: "Lock PIN must be at least 4 characters."
    });
    if (!newPin) return null;
    try {
      await api("/api/lock-pin", {
        method: "POST",
        body: JSON.stringify({ currentPin: "", newPin: newPin.trim() })
      });
      state.user.hasLockedChatPin = true;
      cacheCurrentUser();
      return newPin.trim();
    } catch (error) {
      await showAppMessage("Could not set PIN", error.message);
      return null;
    }
  }
  const title = action === "view" ? "Unlock chat" : `${action === "unlock" ? "Unlock" : "Lock"} chat`;
  return showAppInputDialog({
    title,
    message: action === "view" ? "Enter the PIN you set when locking this chat." : `Enter your lock PIN to ${action} this chat.`,
    label: "Lock PIN",
    inputType: "password",
    minLength: 4,
    errorMessage: "Lock PIN must be at least 4 characters."
  });
}

async function loadConversations(retryingPrivacy = false) {
  const requestId = ++state.conversationsRequestId;
  state.conversationsAbortController?.abort();
  const abortController = typeof AbortController === "function" ? new AbortController() : null;
  state.conversationsAbortController = abortController;
  if (!navigator.onLine) {
    state.deviceOffline = true;
    state.networkOnline = false;
    state.serverReachable = false;
    state.conversations = mergeOutboxIntoConversations(loadCachedConversations());
    renderConversations();
    updateNetworkStatusBanner();
    return;
  }
  try {
    const params = new URLSearchParams();
    if (state.conversationView === "archived") params.set("archived", "1");
    if (state.token && (!privacyEnabled() || Boolean(state.privacyToken))) {
      params.set("cleanupAfterViewing", "1");
      if (state.activeConversation?.id && $("chatView").classList.contains("conversation-open")) {
        params.set("activeConversationId", state.activeConversation.id);
        if (state.activeViewSessionId) params.set("viewSessionId", state.activeViewSessionId);
      }
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    const { conversations } = await api(`/api/conversations${query}`, {
      timeoutMs: 6500,
      ...(abortController ? { signal: abortController.signal } : {})
    });
    if (requestId !== state.conversationsRequestId) return;
    markBackendReachable();
    state.conversations = mergeOutboxIntoConversations(conversations);
    cacheConversations();
    renderConversations();
    updateNetworkStatusBanner();
  } catch (error) {
    if (error.aborted || requestId !== state.conversationsRequestId) return;
    if (error.status === 423 && privacyEnabled()) {
      if (!retryingPrivacy && navigator.onLine && await refreshPrivacyTokenFromCachedPin().catch(() => false)) {
        return loadConversations(true);
      }
      if (!navigator.onLine || !state.serverReachable) {
        state.conversations = mergeOutboxIntoConversations(loadCachedConversations());
        renderConversations();
        updateNetworkStatusBanner();
        return;
      }
    }
    if (!error.offline && error.status < 500) throw error;
    markBackendUnreachable();
    state.conversations = mergeOutboxIntoConversations(loadCachedConversations());
    renderConversations();
    updateNetworkStatusBanner();
  }
}

async function toggleConversationLock(conversation = state.activeConversation) {
  if (!conversation || conversation.groupId) return;
  const action = conversation.locked ? "unlock" : "lock";
  const code = await promptForLockPin(action);
  if (!code) return;
  if (action === "lock" && state.activeConversation?.id === conversation.id) {
    await flushAfterViewingMessages(conversation.id);
  }
  const url = `/api/conversations/${encodeURIComponent(conversation.id)}/${action}`;
  const result = await api(url, { method: "POST", body: JSON.stringify({ code }) });
  state.lockedChatCode = action === "lock" ? code : "";
  if (state.activeConversation?.id === conversation.id) state.activeConversation = result.conversation;
  const conversationIndex = state.conversations.findIndex((item) => item.id === conversation.id);
  if (conversationIndex >= 0) state.conversations[conversationIndex] = result.conversation;
  await loadConversations();
  if (state.activeConversation?.id === conversation.id) {
    renderHeader();
    await loadMessages(conversation.id);
  }
}

async function toggleConversationHidden(conversation) {
  if (!conversation || conversation.groupId) return;
  const action = conversation.hidden ? "unhide-user" : "hide-user";
  const hadSecret = Boolean(state.user?.hasHiddenChatSecret);
  const body = {};
  if (action === "hide-user") {
    const secretCode = await requestHiddenChatSecret(hadSecret);
    if (!secretCode) return;
    body.secretCode = secretCode;
  }
  const { user, conversation: updatedConversation } = await api(`/api/conversations/${encodeURIComponent(conversation.id)}/${action}`, {
    method: "POST",
    body: JSON.stringify(body)
  });
  if (user) state.user = user;
  else if (action === "hide-user" && !hadSecret && state.user) state.user.hasHiddenChatSecret = true;
  if (updatedConversation) Object.assign(conversation, updatedConversation);
  else {
    conversation.hidden = action === "hide-user";
    if (action === "hide-user") conversation.locked = false;
  }
  const isActive = state.activeConversation?.id === conversation.id;
  if (isActive && updatedConversation) {
    state.activeConversation = updatedConversation;
  } else if (isActive) {
    state.activeConversation.hidden = Boolean(conversation.hidden);
    if (conversation.hidden) state.activeConversation.locked = false;
  }
  if (action === "hide-user") {
    if (state.contactDetailsConversationId === conversation.id) {
      $("contactDetailsModal")?.classList.add("hidden");
    }
    if (isActive) {
      state.lockedChatCode = "";
      state.activeConversation = null;
      state.messages = [];
      renderHeader();
      renderMessages();
      $("chatView").classList.remove("conversation-open");
    }
    clearSidebarSearch();
  } else {
    state.hiddenConversations = state.hiddenConversations.filter((item) => item.id !== conversation.id);
    if ($("searchResults")?.querySelector(".hidden-vault-title")) {
      $("searchResults").innerHTML = renderHiddenVault(state.hiddenConversations);
    }
  }
  await loadConversations();
  if (action === "hide-user" && !hadSecret) {
    await showAppMessage("Hidden chat secret saved", `Your secret code is ${body.secretCode}. Enter it in the search bar to access hidden chats.`);
  }
}

async function toggleConversationBlock(conversation) {
  if (!conversation || conversation.groupId) return;
  const action = conversation.blockedByMe ? "unblock-user" : "block-user";
  if (!conversation.blockedByMe && !await showAppConfirm("They will not be able to message you.", "Block user")) return;
  const { user, conversation: updatedConversation } = await api(
    `/api/conversations/${encodeURIComponent(conversation.id)}/${action}`,
    { method: "POST" }
  );
  if (user) state.user = user;
  if (updatedConversation) Object.assign(conversation, updatedConversation);
  if (state.activeConversation?.id === conversation.id && updatedConversation) {
    state.activeConversation = updatedConversation;
    renderHeader();
  }
  await loadConversations();
}

async function deleteConversationUser(conversation) {
  if (!conversation || conversation.groupId) return;
  if (!await showAppConfirm("Delete this user from your account? This will not remove them from the admin panel.", "Delete user")) return;
  const { user } = await api(`/api/conversations/${encodeURIComponent(conversation.id)}/delete-user`, { method: "POST" });
  if (user) state.user = user;
  if (state.activeConversation?.id === conversation.id) {
    state.activeConversation = null;
    state.messages = [];
    renderHeader();
    renderMessages();
    $("chatView").classList.remove("conversation-open");
  }
  await loadConversations();
}

function runUserAction(action) {
  const conversation = state.userActionConversation;
  closeUserActionMenu();
  Promise.resolve(action(conversation)).catch((error) => {
    showAppMessage("Action failed", error.message);
  });
}

async function loadStarredMessages() {
  const { messages } = await api("/api/messages/starred");
  state.starredMessages = messages;
  renderConversations();
}

async function loadStatuses() {
  const { statuses } = await api("/api/statuses");
  state.statuses = statuses;
  if (state.mainTab === "updates") renderSectionPanel();
}

async function loadCallHistory() {
  const { calls } = await api("/api/calls");
  state.callHistory = calls;
  if (state.mainTab === "calls") renderSectionPanel();
}

function formatCallDuration(seconds) {
  const duration = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(duration / 60);
  const remainingSeconds = duration % 60;
  return minutes ? `${minutes}:${String(remainingSeconds).padStart(2, "0")}` : `${remainingSeconds}s`;
}

function callStatusLabel(call) {
  if (call.status === "missed") return "Missed";
  if (call.status === "no_answer") return "No answer";
  if (call.status === "declined") return "Declined";
  if (call.status === "cancelled") return "Cancelled";
  if (call.status === "calling") return "No answer";
  if (call.status === "completed") return `Completed · ${formatCallDuration(call.durationSeconds)}`;
  return call.direction === "incoming" ? "Incoming" : "Outgoing";
}

function resolveBrowserTargetUrl(rawInput = "") {
  const value = String(rawInput || "").trim();
  if (!value) return "https://www.google.com";
  if (/^https:\/\//i.test(value)) return value;
  if (/^http:\/\//i.test(value)) return value.replace(/^http:\/\//i, "https://");
  if (!/\s/.test(value) && /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(value)) {
    return `https://${value}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(value)}`;
}

function openInAppBrowser(rawInput = "https://www.google.com") {
  const targetUrl = resolveBrowserTargetUrl(rawInput);
  try {
    localStorage.setItem("metagramLastBrowserUrl", targetUrl);
  } catch {}
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const email = String(state.user?.email || "").trim();
  const launchedNative = notifyAndroidNativeBridge({
    type: "open_browser",
    url: targetUrl,
    theme,
    email
  });
  if (!launchedNative) {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }
}

function openBrowserPlus(rawInput = "https://www.google.com") {
  if (state.browserPlusEnabled === false) {
    alert("Browser Plus is currently disabled by administrator.");
    return;
  }
  const targetUrl = resolveBrowserTargetUrl(rawInput);
  console.log("[METAGRAM_BROWSER_PLUS] 2. openBrowserPlus entered, rawInput:", rawInput, "targetUrl:", targetUrl);
  try {
    localStorage.setItem("metagramLastBrowserPlusUrl", targetUrl);
  } catch {}
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  console.log("[METAGRAM_BROWSER_PLUS] 3. window.AndroidNative available:", Boolean(window.AndroidNative));
  const launchedNative = notifyAndroidNativeBridge({
    type: "open_browser_plus",
    url: targetUrl,
    theme,
    browserPlusEnabled: state.browserPlusEnabled !== false
  });
  console.log("[METAGRAM_BROWSER_PLUS] 3b. notifyAndroidNativeBridge result:", launchedNative);
  if (!launchedNative && !isAndroidNativeApp()) {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }
}

function renderSectionPanel() {
  const title = {
    updates: ["Updates", "Share a status and catch up with your friends."],
    communities: ["Communities", "Your group conversations, all in one place."],
    calls: ["Calls", "Your recent voice and video call history."],
    browser: ["Browser", "Browse the web directly inside the app."],
    "browser-plus": ["Browser Plus", "Independent multi-tab browser with shortcuts for Snapchat, Instagram, and search."]
  }[state.mainTab];
  if (!title) return;

  $("sectionPanelTitle").textContent = title[0];
  $("sectionPanelSubtitle").textContent = title[1];
  $("sectionPanelAction").classList.toggle("hidden", state.mainTab !== "communities");
  $("sectionPanelAction").textContent = "New group";
  $("sectionPanelAction").dataset.action = "create-group";
  $("statusComposer").classList.toggle("hidden", state.mainTab !== "updates" || $("statusComposer").dataset.open !== "true");

  if (state.mainTab === "browser") {
    let savedUrl = "https://www.google.com";
    try {
      savedUrl = localStorage.getItem("metagramLastBrowserUrl") || "https://www.google.com";
    } catch {}
    const shortcuts = [
      { name: "Snapchat", subtitle: "accounts.snapchat.com", icon: "👻", url: "https://accounts.snapchat.com/v2/login" },
      { name: "Instagram", subtitle: "instagram.com", icon: "📸", url: "https://www.instagram.com" },
      { name: "Google", subtitle: "google.com", icon: "G", url: "https://www.google.com" },
      { name: "YouTube", subtitle: "youtube.com", icon: "▶", url: "https://m.youtube.com" },
      { name: "Wikipedia", subtitle: "wikipedia.org", icon: "W", url: "https://www.wikipedia.org" },
      { name: "Google News", subtitle: "news.google.com", icon: "N", url: "https://news.google.com" }
    ];
    $("sectionPanelContent").innerHTML = `
      <section class="browser-section">
        <div class="browser-launcher-card">
          <form id="browserUrlForm" class="browser-search-form">
            <input id="browserUrlInput" type="search" inputmode="url" placeholder="Search Google or type URL..." autocomplete="off" autocapitalize="none">
            <button class="primary" type="submit">Go</button>
          </form>
          <button class="primary" type="button" data-browser-url="${escapeHtml(savedUrl)}">Open Chrome Browser</button>
          <div class="browser-shortcuts-grid">
            ${shortcuts.map((item) => `
              <button class="browser-shortcut-btn" type="button" data-browser-url="${escapeHtml(item.url)}">
                <span class="browser-shortcut-icon">${escapeHtml(item.icon)}</span>
                <span>
                  <strong>${escapeHtml(item.name)}</strong>
                  <small>${escapeHtml(item.subtitle)}</small>
                </span>
              </button>
            `).join("")}
          </div>
        </div>
      </section>`;
    return;
  }

  if (state.mainTab === "browser-plus") {
    let savedUrl = "https://www.google.com";
    try {
      savedUrl = localStorage.getItem("metagramLastBrowserPlusUrl") || "https://www.google.com";
    } catch {}
    const shortcuts = [
      { name: "Snapchat", subtitle: "web.snapchat.com", icon: "👻", url: "https://web.snapchat.com/" },
      { name: "Instagram", subtitle: "instagram.com", icon: "📸", url: "https://www.instagram.com" },
      { name: "Google", subtitle: "google.com", icon: "G", url: "https://www.google.com" },
      { name: "YouTube", subtitle: "youtube.com", icon: "▶", url: "https://m.youtube.com" }
    ];
    $("sectionPanelContent").innerHTML = `
      <section class="browser-section">
        <div class="browser-launcher-card">
          <form id="browserPlusUrlForm" class="browser-search-form">
            <input id="browserPlusUrlInput" type="search" inputmode="url" placeholder="Search Google or type URL..." autocomplete="off" autocapitalize="none">
            <button class="primary" type="submit">Go</button>
          </form>
          <button class="primary" type="button" data-browser-plus-url="${escapeHtml(savedUrl)}">Open Browser Plus</button>
          <div class="browser-shortcuts-grid">
            ${shortcuts.map((item) => `
              <button class="browser-shortcut-btn" type="button" data-browser-plus-url="${escapeHtml(item.url)}">
                <span class="browser-shortcut-icon">${escapeHtml(item.icon)}</span>
                <span>
                  <strong>${escapeHtml(item.name)}</strong>
                  <small>${escapeHtml(item.subtitle)}</small>
                </span>
              </button>
            `).join("")}
          </div>
        </div>
      </section>`;
    return;
  }

  if (state.mainTab === "updates") {
    const myStatuses = state.statuses.filter((status) => status.userId === state.user.id);
    const latestOwnStatus = myStatuses[0];
    const byUser = new Map();
    state.statuses
      .filter((status) => status.userId !== state.user.id)
      .forEach((status) => {
        const group = byUser.get(status.userId) || { user: status.user, statuses: [] };
        group.statuses.push(status);
        byUser.set(status.userId, group);
      });
    const friends = [...byUser.values()].map((group) => {
      const latest = group.statuses[0];
      return `
        <button class="section-list-row status-story-row ${group.statuses.some((status) => !status.viewedByMe) ? "unread" : ""}" type="button" data-section-status="${latest.id}">
          <span class="story-avatar ${group.statuses.some((status) => !status.viewedByMe) ? "unread" : ""}">${avatarMarkup(group.user, "U")}</span>
          <span class="section-list-main">
            <strong>${escapeHtml(group.user?.displayName || group.user?.userId || "Friend")}</strong>
            <small>${group.statuses.length > 1 ? `${group.statuses.length} updates · ` : ""}${escapeHtml(statusPreviewText(latest))}</small>
          </span>
          <small class="section-list-meta">${new Date(latest.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
        </button>`;
    }).join("");
    $("sectionPanelContent").innerHTML = `
      <section class="updates-section">
        <h2>My status</h2>
        <div class="my-status-card">
          <span class="story-avatar own-story">${avatarMarkup(state.user, "You")}</span>
          <span class="section-list-main">
            <strong>My status</strong>
            <small>${latestOwnStatus
    ? `${escapeHtml(statusPreviewText(latestOwnStatus))} · ${myStatuses.length} updates · ${latestOwnStatus.viewerCount || 0} views · ${latestOwnStatus.reactionCount || 0} reactions · ${latestOwnStatus.replyCount || 0} replies`
    : "Share a photo, video, or text"}</small>
          </span>
          <button class="icon-button add-status-button" type="button" data-action="add-status" title="Add status" aria-label="Add status">+</button>
          ${latestOwnStatus ? `<button class="text-button own-status-open" type="button" data-section-status="${latestOwnStatus.id}">View</button>` : ""}
        </div>
      </section>
      <section class="updates-section">
        <h2>Recent updates</h2>
        ${friends || `<p class="section-empty">When a friend shares a status, it will appear here.</p>`}
      </section>`;
    return;
  }

  if (state.mainTab === "communities") {
    const groups = state.conversations.filter((conversation) => conversation.groupId);
    $("sectionPanelContent").innerHTML = groups.length ? `
      <section class="communities-section">
        <h2>Your groups</h2>
        ${groups.map((conversation) => {
          const group = conversation.group || {};
          const latest = conversation.lastMessage;
          return `
            <div class="section-list-row community-row">
              <button class="community-open" type="button" data-community-conversation="${conversation.id}">
                <span class="avatar">${avatarMarkup({ displayName: group.name }, "G")}</span>
                <span class="section-list-main">
                  <strong>${escapeHtml(group.name || "Group")}</strong>
                  <small>${escapeHtml(latest ? messageSnippet(latest) : group.description || `${conversation.members?.length || 0} members`)}</small>
                </span>
              </button>
              <small class="section-list-meta">${conversation.members?.length || 0} members</small>
            </div>`;
        }).join("")}
      </section>` : `
      <div class="section-empty-card">
        <span class="section-empty-icon">✦</span>
        <h2>Bring people together</h2>
        <p>Create a group for friends, family, or a community you care about.</p>
        <button class="primary" type="button" data-action="create-group">Create a group</button>
      </div>`;
    return;
  }

  const calls = state.callHistory;
  $("sectionPanelContent").innerHTML = calls.length ? `
    <section class="calls-section">
      <h2>Recent</h2>
      ${calls.map((call) => {
        const peerName = call.peer?.displayName || call.peer?.userId || "Unknown contact";
        const directionLabel = call.direction === "incoming" ? "Incoming" : "Outgoing";
        const date = new Date(call.createdAt);
        const dateLabel = date.toLocaleDateString([], { day: "numeric", month: "short" });
        const timeLabel = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const missed = ["missed", "no_answer", "declined"].includes(call.status);
        return `
          <div class="section-list-row call-history-row">
            <button class="call-history-open" type="button" data-call-conversation="${call.conversationId}">
              <span class="avatar">${avatarMarkup(call.peer, "U")}</span>
              <span class="section-list-main">
                <strong class="${missed ? "call-missed" : ""}">${escapeHtml(peerName)}</strong>
                <small class="call-history-meta">${call.type === "video" ? "Video" : "Voice"} · ${directionLabel} · ${callStatusLabel(call)}</small>
              </span>
              <small class="section-list-meta">${dateLabel} · ${timeLabel}</small>
            </button>
            <button class="icon-button call-again-button" type="button" data-call-again="${call.conversationId}" data-call-type="${call.type}" title="Call again" aria-label="Call ${escapeHtml(peerName)} again">
              <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a14 14 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1C10 20 4 14 4 5a1 1 0 0 1 1-1Z"></path></svg>
            </button>
          </div>`;
      }).join("")}
    </section>` : `
    <div class="section-empty-card">
      <span class="section-empty-icon">⌕</span>
      <h2>No calls yet</h2>
      <p>Voice and video calls with your contacts will show up here.</p>
    </div>`;
}

async function setMainTab(tab) {
  console.log("[METAGRAM_BROWSER_PLUS] setMainTab called with tab:", tab);
  if (!["chats", "updates", "communities", "calls", "browser", "browser-plus"].includes(tab)) return;
  let flushTask = null;
  if (tab !== "chats" && state.activeConversation?.id && $("chatView").classList.contains("conversation-open")) {
    const closingConversationId = state.activeConversation.id;
    recordViewedAfterViewingMessages(closingConversationId);
    const snapshot = {
      conversation: state.activeConversation,
      messages: [...state.messages],
      viewSessionId: state.activeViewSessionId,
      messageIds: [...state.viewedAfterViewingIds]
    };
    clearTimeout(state.messageReadTimer);
    state.messageReadTimer = null;
    state.activeConversation = null;
    state.activeViewSessionId = null;
    state.viewedAfterViewingIds.clear();
    state.lockedChatCode = "";
    state.messages = [];
    renderHeader();
    renderMessages();
    flushTask = flushAfterViewingMessages(closingConversationId, snapshot);
  } else if (tab !== "chats" && state.activeConversation?.locked) {
    state.lockedChatCode = "";
    state.messages = [];
    renderMessages();
  }
  state.mainTab = tab;
  if (tab === "chats") state.conversationView = "active";
  $("chatView").classList.toggle("section-mode", tab !== "chats");
  $("sectionPanel").classList.toggle("hidden", tab === "chats");
  $("chatView").classList.remove("conversation-open");
  syncActiveConversationToAndroid("");
  if (flushTask) await flushTask;
  document.querySelectorAll("[data-main-tab]").forEach((button) => {
    const active = button.dataset.mainTab === tab;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  $("statusComposer").classList.add("hidden");
  $("statusComposer").dataset.open = "false";
  if (tab === "updates") await loadStatuses();
  else if (tab === "communities") {
    state.conversationView = "active";
    await loadConversations();
    renderSectionPanel();
  } else if (tab === "calls") {
    await loadCallHistory();
  } else if (tab === "browser") {
    renderSectionPanel();
    if (isAndroidNativeApp()) {
      openInAppBrowser(localStorage.getItem("metagramLastBrowserUrl") || "https://www.google.com");
    }
    return;
  } else if (tab === "browser-plus") {
    renderSectionPanel();
    openBrowserPlus(localStorage.getItem("metagramLastBrowserPlusUrl") || "https://www.google.com");
    return;
  } else {
    state.conversationView = "active";
    await loadConversations();
  }
  if (tab !== "chats") renderSectionPanel();
}

function getPendingShareId() {
  return new URLSearchParams(location.search).get("share");
}

function showPendingShareLoginHint() {
  if (getPendingShareId()) {
    $("authError").textContent = "Shared content ready hai. Send karne ke liye login karein.";
  }
}

function showPendingShareError() {
  const shareError = new URLSearchParams(location.search).get("shareError");
  if (shareError) {
    $("authError").textContent = shareError;
    history.replaceState({}, "", location.pathname);
  }
}

async function loadPendingShare() {
  const shareId = getPendingShareId();
  if (shareId) {
    try {
      const { sharedItem } = await api(`/api/shared/${encodeURIComponent(shareId)}`);
      state.pendingShare = sharedItem;
      history.replaceState({}, "", location.pathname);
      showShareModal();
    } catch (error) {
      $("authError").textContent = error.message;
    }
  }
  await flushPendingBrowserShare();
}

function isAfterViewingConversation(conversation) {
  if (!conversation) return false;
  return Number(conversation.disappearingHours || 0) === -1 || conversation.disappearingMode === "after_viewing";
}

function createViewSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isAfterViewingMessage(message, conversation = state.activeConversation) {
  if (!message) return false;
  if (message.afterViewing) return true;
  if (conversation && conversation.id === message.conversationId && isAfterViewingConversation(conversation)) return true;
  const listed = state.conversations.find((item) => item.id === message.conversationId);
  return isAfterViewingConversation(listed);
}

function recordViewedAfterViewingMessages(conversationId = state.activeConversation?.id) {
  const conversation = state.activeConversation;
  if (!conversation || conversation.id !== conversationId) return;
  if (!canMarkActiveConversationRead(conversationId)) return;
  for (const message of state.messages) {
    if (!message?.id || message.pending || message.deliveryFailed) continue;
    if (!isAfterViewingMessage(message, conversation)) continue;
    state.viewedAfterViewingIds.add(message.id);
  }
}

async function flushAfterViewingMessages(
  conversationId,
  {
    keepalive = false,
    reloadConversations = false,
    conversation: providedConversation = null,
    messages: providedMessages = null,
    viewSessionId: providedViewSessionId = null,
    messageIds: providedMessageIds = null
  } = {}
) {
  if (!conversationId) return;
  const conversation = providedConversation
    || (state.activeConversation?.id === conversationId
      ? state.activeConversation
      : state.conversations.find((item) => item.id === conversationId));
  const viewSessionId = providedViewSessionId !== null ? providedViewSessionId : state.activeViewSessionId;
  const sourceMessages = providedMessages
    || (state.activeConversation?.id === conversationId ? state.messages : loadCachedMessages(conversationId));
  const idsSet = new Set(
    providedMessageIds !== null
      ? providedMessageIds
      : (state.activeConversation?.id === conversationId ? state.viewedAfterViewingIds : [])
  );
  if (conversation) {
    for (const message of sourceMessages) {
      if (!message?.id || message.pending || message.deliveryFailed) continue;
      if (!isAfterViewingMessage(message, conversation)) continue;
      if (message.senderId === state.user?.id) {
        idsSet.add(message.id);
      } else if (idsSet.has(message.id) || (message.readBy || []).includes(state.user?.id)) {
        idsSet.add(message.id);
      }
    }
  }
  if (state.activeConversation?.id === conversationId) {
    for (const id of idsSet) state.viewedAfterViewingIds.delete(id);
    state.activeViewSessionId = null;
  }

  const hasAfterViewingContent = isAfterViewingConversation(conversation)
    || sourceMessages.some((message) => Boolean(message?.afterViewing))
    || idsSet.size > 0;
  if (!conversation || !hasAfterViewingContent) return;

  const messageIds = [...idsSet];
  if (messageIds.length) {
    const expiredSet = new Set(messageIds);
    const cached = loadCachedMessages(conversationId).filter((message) => !expiredSet.has(message.id));
    cacheMessages(conversationId, cached);
    if (state.activeConversation?.id === conversationId) {
      state.messages = state.messages.filter((message) => !expiredSet.has(message.id));
      renderMessages({ preserveScroll: true });
    }
    const convInList = state.conversations.find((item) => item.id === conversationId);
    if (convInList?.lastMessage && expiredSet.has(convInList.lastMessage.id)) {
      convInList.lastMessage = cached.at(-1) || null;
      convInList.unreadCount = 0;
      cacheConversations();
      renderConversations();
    }
  }

  if (!state.token || (privacyEnabled() && !state.privacyToken)) return;
  if (!messageIds.length && !viewSessionId) return;

  const url = `/api/conversations/${encodeURIComponent(conversationId)}/after-viewing`;
  const payloadObj = {
    ...(messageIds.length ? { messageIds } : {}),
    viewSessionId: viewSessionId || ""
  };
  const payload = JSON.stringify(payloadObj);
  if (keepalive) {
    if (state.socket?.connected) {
      try {
        state.socket.emit("conversation:after-viewing", {
          conversationId,
          ...payloadObj
        });
      } catch {}
    }
    if (typeof fetch === "function") {
      try {
        fetch(url, {
          method: "POST",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${state.token}`,
            ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {})
          },
          body: payload
        }).catch(() => {});
      } catch {}
    }
    return;
  }

  const flushPromise = (async () => {
    try {
      await api(url, { method: "POST", body: payload });
      if (reloadConversations) await loadConversations();
    } catch (error) {
      console.error("Could not clear viewed disappearing messages:", error);
    }
  })();
  state.pendingAfterViewingFlushes.set(conversationId, flushPromise);
  try {
    await flushPromise;
  } finally {
    if (state.pendingAfterViewingFlushes.get(conversationId) === flushPromise) {
      state.pendingAfterViewingFlushes.delete(conversationId);
    }
  }
}

function handleAfterViewingAppBackground() {
  if (state.nativeOverlayOpen || state.call.active) return;
  const conversationId = state.activeConversation?.id;
  if (!conversationId) return;
  if ($("chatView")?.classList.contains("hidden") || !$("chatView")?.classList.contains("conversation-open")) return;
  const conversation = state.activeConversation;
  const hasAfterViewing = isAfterViewingConversation(conversation)
    || state.messages.some((message) => Boolean(message?.afterViewing))
    || state.viewedAfterViewingIds.size > 0;
  if (!hasAfterViewing) return;
  clearTimeout(state.messageReadTimer);
  state.messageReadTimer = null;
  const snapshot = {
    conversation,
    messages: [...state.messages],
    viewSessionId: state.activeViewSessionId,
    messageIds: [...state.viewedAfterViewingIds],
    keepalive: true
  };
  state.viewedAfterViewingIds.clear();
  state.activeViewSessionId = null;
  flushAfterViewingMessages(conversationId, snapshot);
}
window.__metagramHandleAppBackground = handleAfterViewingAppBackground;

async function loadMessages(conversationId, preserveScroll = false, retryingPrivacy = false) {
  const requestId = ++state.messagesRequestId;
  state.messagesAbortController?.abort();
  const abortController = typeof AbortController === "function" ? new AbortController() : null;
  state.messagesAbortController = abortController;
  let loadedFromServer = false;
  if (state.activeConversation?.id === conversationId && !state.activeViewSessionId) {
    state.activeViewSessionId = createViewSessionId();
  }
  const pendingFlush = state.pendingAfterViewingFlushes.get(conversationId);
  if (pendingFlush) {
    await pendingFlush.catch(() => {});
    if (requestId !== state.messagesRequestId || state.activeConversation?.id !== conversationId) return;
  }
  if (!navigator.onLine) {
    state.deviceOffline = true;
    state.networkOnline = false;
    state.serverReachable = false;
    state.messages = mergeOutboxIntoMessages(conversationId, loadCachedMessages(conversationId));
  } else {
    try {
      const lockCode = state.activeConversation?.id === conversationId && state.activeConversation.locked
        ? state.lockedChatCode
        : "";
      const viewSessionQuery = state.activeConversation?.id === conversationId && state.activeViewSessionId
        ? `?viewSessionId=${encodeURIComponent(state.activeViewSessionId)}`
        : "";
      const { messages } = await api(`/api/conversations/${conversationId}/messages${viewSessionQuery}`, {
        timeoutMs: 6500,
        headers: lockCode ? { "X-Lock-Pin": lockCode } : {},
        ...(abortController ? { signal: abortController.signal } : {})
      });
      if (requestId !== state.messagesRequestId || state.activeConversation?.id !== conversationId) return;
      markBackendReachable();
      state.messages = mergeOutboxIntoMessages(conversationId, messages);
      cacheMessages(conversationId);
      loadedFromServer = true;
    } catch (error) {
      if (error.aborted || requestId !== state.messagesRequestId || state.activeConversation?.id !== conversationId) return;
      if (error.status === 423 && privacyEnabled()) {
        if (!retryingPrivacy && navigator.onLine && await refreshPrivacyTokenFromCachedPin().catch(() => false)) {
          return loadMessages(conversationId, preserveScroll, true);
        }
        if (!navigator.onLine || !state.serverReachable) {
          state.messages = mergeOutboxIntoMessages(conversationId, loadCachedMessages(conversationId));
        } else {
          throw error;
        }
      } else {
        if (!error.offline && error.status < 500) throw error;
        markBackendUnreachable();
        state.messages = mergeOutboxIntoMessages(conversationId, loadCachedMessages(conversationId));
      }
    }
  }
  if (requestId !== state.messagesRequestId || state.activeConversation?.id !== conversationId) return;
  rehydrateOfflineMediaPreviews(conversationId).catch(() => {});
  renderMessages({ preserveScroll });
  updateNetworkStatusBanner();
  const canMarkRead = loadedFromServer && canMarkActiveConversationRead(conversationId);
  const hasUnreadMessages = state.messages.some((message) => (
    message.senderId !== state.user.id && !(message.readBy || []).includes(state.user.id)
  ));
  if (canMarkRead && hasUnreadMessages) {
    const lockCode = state.activeConversation?.id === conversationId && state.activeConversation.locked
      ? state.lockedChatCode
      : "";
    const viewSessionId = state.activeViewSessionId || "";
    api(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: "POST",
      body: JSON.stringify({ lockCode, viewSessionId })
    }).then(({ statuses = [] }) => {
      if (state.activeConversation?.id !== conversationId) return;
      const statusById = new Map(statuses.map((status) => [status.id, status]));
      state.messages = state.messages.map((message) => (
        statusById.has(message.id) ? { ...message, ...statusById.get(message.id) } : message
      ));
      cacheMessages(conversationId);
      renderMessages({ preserveScroll: true });
      const activeConv = state.conversations.find((item) => item.id === conversationId);
      if (activeConv) {
        activeConv.unreadCount = 0;
        cacheConversations();
        renderConversations();
      }
      scheduleConversationRefresh();
    }).catch((error) => {
      console.error("Could not mark conversation messages as read:", error);
    });
  }
  if (loadedFromServer) recordViewedAfterViewingMessages(conversationId);
  scheduleMessageExpiry(conversationId);
}

function scheduleMessageExpiry(conversationId) {
  const conversation = state.activeConversation;
  if (!conversation || conversation.id !== conversationId) return;
  clearTimeout(state.messageExpirationTimer);
  const ttlHours = Number(conversation?.id === conversationId ? conversation.disappearingHours : 0);
  if (!Number.isFinite(ttlHours) || ttlHours <= 0) return;
  const ttlMs = ttlHours * 60 * 60 * 1000;
  const now = Date.now();
  const unexpiredMessages = state.messages.filter((message) => {
    const createdAt = new Date(message.createdAt).getTime();
    return !Number.isFinite(createdAt) || createdAt + ttlMs > now;
  });
  if (unexpiredMessages.length !== state.messages.length) {
    state.messages = unexpiredMessages;
    cacheMessages(conversationId);
    renderMessages({ preserveScroll: true });
  }
  const nextExpiry = state.messages.reduce((earliest, message) => {
    const expiresAt = new Date(message.createdAt).getTime() + ttlMs;
    return Number.isFinite(expiresAt) && expiresAt < earliest ? expiresAt : earliest;
  }, Infinity);
  if (!Number.isFinite(nextExpiry)) return;
  state.messageExpirationTimer = setTimeout(() => {
    if (state.activeConversation?.id !== conversationId) return;
    loadMessages(conversationId).catch((error) => {
      console.error("Could not refresh expired chat messages:", error);
    });
  }, Math.max(100, Math.min(2147483647, nextExpiry - Date.now() + 100)));
}

function getOtherMember(conversation) {
  return conversation.members?.find((member) => member.id !== state.user.id) || conversation.members?.[0];
}

function contactDisplayName(user) {
  return user?.contactName || user?.displayName || user?.userId || "User";
}

function avatarMarkup(user, fallback = "User") {
  const label = user?.displayName || user?.userId || fallback || "User";
  if (user?.avatarUrl) return `<img src="${escapeHtml(user.avatarUrl)}" alt="${escapeHtml(label)}">`;
  return escapeHtml(label.slice(0, 1).toUpperCase());
}

function renderAvatarInto(element, user, fallback = "User") {
  if (!element) return;
  element.innerHTML = avatarMarkup(user, fallback);
}

function isOnline(userId) {
  return state.presence.find((item) => item.id === userId)?.online;
}

function presenceFor(userId) {
  return state.presence.find((item) => item.id === userId);
}

function formatPresenceStatus(userId) {
  const presence = presenceFor(userId);
  if (presence?.online) return "Online";
  return formatLastSeen(presence?.lastSeenAt);
}

function statusLine(user) {
  return user?.statusText ? `Status: ${user.statusText}` : "";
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

function renderConversations() {
  $("activeChatsBtn")?.classList.toggle("active", state.conversationView === "active");
  $("archivedChatsBtn")?.classList.toggle("active", state.conversationView === "archived");
  $("statusViewBtn")?.classList.toggle("active", state.conversationView === "status");
  $("starredViewBtn")?.classList.toggle("active", state.conversationView === "starred");
  if (state.conversationView === "starred") {
    $("conversationList").innerHTML = state.starredMessages.map((message) => {
      const conversation = state.conversations.find((item) => item.id === message.conversationId);
      const title = conversation?.group?.name || getOtherMember(conversation || {})?.displayName || "Chat";
      return `
        <button class="conversation" data-starred-message="${message.id}" data-conversation="${message.conversationId}" type="button">
          <span class="avatar">*</span>
          <span class="conversation-main">
            <strong>${escapeHtml(title)}</strong>
            <small>${escapeHtml(messageSnippet(message))}</small>
          </span>
        </button>`;
    }).join("") || `<div class="empty-list">No starred messages.</div>`;
    return;
  }
  if (state.conversationView === "status") {
    $("conversationList").innerHTML = state.statuses.map((status) => `
      <button class="conversation status-item ${status.viewedByMe ? "" : "unread-status"}" data-status="${status.id}" type="button">
        <span class="avatar">${avatarMarkup(status.user, "S")}</span>
        <span class="conversation-main">
          <strong>${escapeHtml(status.user?.displayName || "Status")}</strong>
          <small>${escapeHtml(statusPreviewText(status))} · ${status.viewerCount || 0} views</small>
        </span>
      </button>
    `).join("") || `<div class="empty-list">No recent statuses.</div>`;
    normalizeUiText();
    return;
  }
  const sortedConversations = state.conversations.slice().sort((a, b) => {
    if (Boolean(a.favorite) !== Boolean(b.favorite)) return Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    const timeA = new Date(a.lastMessage?.createdAt || a.createdAt || 0).getTime();
    const timeB = new Date(b.lastMessage?.createdAt || b.createdAt || 0).getTime();
    return timeB - timeA;
  });

  $("conversationList").innerHTML = sortedConversations.map((conversation) => {
    const title = conversation.group?.name || contactDisplayName(getOtherMember(conversation)) || "Chat";
    const other = getOtherMember(conversation);
    const status = conversation.group ? `${conversation.members.length} members` : formatPresenceStatus(other?.id);
    const profileStatus = !conversation.group ? statusLine(other) : "";
    const last = conversation.locked
      ? "Locked chat"
      : (conversation.lastMessage?.media
        ? `[${conversation.lastMessage.media.kind || "file"}]${conversation.lastMessage.media.originalName ? ` ${conversation.lastMessage.media.originalName}` : ""}`
        : (isCaptureAlert(conversation.lastMessage)
          ? formatCaptureAlertText(conversation.lastMessage)
          : conversation.lastMessage?.text || "No messages yet"));
    const lastIsPending = Boolean(conversation.lastMessage?.pending);
    const pendingUploadState = lastIsPending && conversation.lastMessage?.media
      ? getMediaUploadDisplayState(conversation.lastMessage)
      : null;
    const pendingPrefix = pendingUploadState
      ? (pendingUploadState.phase === "uploading"
        ? `Uploading ${pendingUploadState.percent}%`
        : pendingUploadState.phase === "sending" || pendingUploadState.phase === "finalizing"
          ? "Sending"
          : pendingUploadState.phase === "preparing"
            ? "Preparing"
            : "Waiting")
      : "Waiting";
    const secondaryLine = conversation.locked
      ? `${profileStatus ? `${profileStatus} · ` : ""}Locked chat`
      : (lastIsPending
        ? `<span class="conversation-pending-tag">${escapeHtml(pendingPrefix)} · ${escapeHtml(last)}</span>`
        : escapeHtml(profileStatus || last));
    return `
      <button class="conversation ${state.activeConversation?.id === conversation.id ? "active" : ""}" data-id="${conversation.id}" type="button">
        <span class="avatar">${avatarMarkup(other, title)}</span>
        <span class="conversation-main">
          <strong>${conversation.pinned ? "Pinned " : ""}${escapeHtml(title)}${conversation.favorite ? `<span class="conversation-favorite" aria-label="Favourite"> ★</span>` : ""}</strong>
          <small>${secondaryLine}</small>
        </span>
        ${conversation.unreadCount ? `<span class="unread-badge">${conversation.unreadCount}</span>` : ""}
        <span class="status-dot ${status === "Online" ? "online" : ""}" title="${status}"></span>
      </button>`;
  }).join("") || `<div class="empty-list">No conversations found.</div>`;
  normalizeUiText();
  if (state.mainTab === "communities") renderSectionPanel();
}

function closeChatOptionsMenu() {
  $("chatOptionsMenu")?.classList.add("hidden");
  $("chatOptionsBtn")?.setAttribute("aria-expanded", "false");
}

function syncChatOptionsMenu() {
  const conversation = state.activeConversation;
  if ($("chatOptionsBtn")) $("chatOptionsBtn").disabled = !conversation;
  if (!conversation) {
    closeChatOptionsMenu();
    return;
  }
  const afterViewing = isAfterViewingConversation(conversation);
  if ($("chatAfterViewingMenuBtn")) {
    $("chatAfterViewingMenuBtn").textContent = afterViewing ? "After viewing: On" : "After viewing: Off";
  }
  if ($("chatAiToggleMenuBtn")) {
    const showAi = Boolean(state.velonaAiEnabled);
    $("chatAiToggleMenuBtn").classList.toggle("hidden", !showAi);
    $("chatAiToggleMenuBtn").textContent = conversation.aiEnabled ? "AI in this chat: On" : "AI in this chat: Off";
  }
  if ($("chatPinMenuBtn")) $("chatPinMenuBtn").textContent = conversation.pinned ? "Unpin chat" : "Pin chat";
  if ($("chatArchiveMenuBtn")) $("chatArchiveMenuBtn").textContent = conversation.archived ? "Unarchive chat" : "Archive chat";
}

function renderHeader() {
  const conversation = state.activeConversation;
  $("selectMessagesBtn").disabled = !conversation;
  $("clearChatBtn").disabled = !conversation;
  $("messageSearchBtn").disabled = !conversation;
  $("pinChatBtn").disabled = !conversation;
  $("archiveChatBtn").disabled = !conversation;
  $("groupInfoBtn").classList.add("hidden");
  $("callBtn").classList.add("hidden");
  $("videoCallBtn").classList.add("hidden");
  syncChatOptionsMenu();
  if (!conversation) return;
  const other = getOtherMember(conversation);
  const title = conversation.group?.name || contactDisplayName(other);
  $("chatTitle").textContent = title;
  renderAvatarInto($("chatAvatar"), other, title);
  $("chatStatus").textContent = conversation.group ? `${conversation.members.length} members` : formatPresenceStatus(other?.id);
  $("pinChatBtn").textContent = conversation.pinned ? "Unpin" : "Pin";
  $("archiveChatBtn").textContent = conversation.archived ? "Unarchive" : "Archive";
  $("groupInfoBtn").classList.toggle("hidden", !conversation.groupId);
  if (!conversation.groupId && other?.statusText) {
    $("chatStatus").textContent = `${other.statusText} · ${formatPresenceStatus(other.id)}`;
  }
  if (!conversation.groupId && other?.id) {
    $("callBtn").classList.remove("hidden");
    $("videoCallBtn").classList.remove("hidden");
    $("callBtn").classList.toggle("active-call", state.call.active && state.call.conversationId === conversation.id);
    $("videoCallBtn").classList.toggle("active-call", state.call.active && state.call.conversationId === conversation.id);
  }
  updateSeeLocationButton();
  syncChatOptionsMenu();
}

function currentContactDetailsConversation() {
  const conversationId = state.contactDetailsConversationId;
  return state.activeConversation?.id === conversationId
    ? state.activeConversation
    : state.conversations.find((item) => item.id === conversationId) || null;
}

function localDateTimeValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function showContactDetails() {
  const conversation = state.activeConversation;
  if (!conversation) return;
  if (conversation.groupId) {
    $("groupInfoBtn").click();
    return;
  }
  state.contactDetailsConversationId = conversation.id;
  const other = getOtherMember(conversation);
  if (!other) return;
  const presence = formatPresenceStatus(other.id);
  const details = [
    ["User ID", other.userId],
    ["Mobile", other.mobile],
    ["About", other.statusText],
    ["Last seen", presence]
  ].filter(([, value]) => String(value || "").trim());
  $("contactDetailsTitle").textContent = "Contact info";
  $("contactDetailsBody").innerHTML = `
    <div class="contact-details-profile">
      <span class="avatar">${avatarMarkup(other, other.displayName || "User")}</span>
      <strong id="contactDetailsName">${escapeHtml(contactDisplayName(other))}</strong>
      <small>${escapeHtml(presence)}</small>
    </div>
    <div class="contact-details-fields">
      ${details.map(([label, value]) => `
        <div class="contact-detail-item">
          <small>${escapeHtml(label)}</small>
          <span>${escapeHtml(value)}</span>
        </div>`).join("")}
    </div>`;
  $("contactNameForm").classList.add("hidden");
  $("contactDetailsMenu").classList.add("hidden");
  $("contactDetailsMenuBtn").setAttribute("aria-expanded", "false");
  $("contactNameInput").value = contactDisplayName(other);
  $("contactNameMessage").textContent = "";
  $("favoriteContactBtn").textContent = conversation.favorite ? "★ Remove favourite" : "☆ Add to favourites";
  const muteRemainingHours = conversation.muteUntil
    ? (new Date(conversation.muteUntil).getTime() - Date.now()) / (60 * 60 * 1000)
    : 0;
  const presetMute = Math.abs(muteRemainingHours - 8) < 0.1
    ? "8h"
    : Math.abs(muteRemainingHours - 168) < 1 ? "1w" : "custom";
  $("contactMuteSelect").value = conversation.muteForever
    ? "forever"
    : conversation.muted && conversation.muteUntil ? presetMute : "off";
  $("contactMuteCustom").classList.toggle("hidden", $("contactMuteSelect").value !== "custom");
  $("contactMuteUntil").value = $("contactMuteSelect").value === "custom" ? localDateTimeValue(conversation.muteUntil) : "";
  $("contactMuteStatus").textContent = conversation.muteForever
    ? "Notifications are muted until you turn them back on."
    : conversation.muted ? `Muted until ${new Date(conversation.muteUntil).toLocaleString()}.` : "Notifications are on.";
  const disappearingValue = Number(conversation.disappearingHours || 0);
  const commonDurations = new Set([-1, 0, 1, 6, 12, 24, 72, 168, 720]);
  if ($("contactAfterViewingToggle")) {
    $("contactAfterViewingToggle").checked = disappearingValue === -1;
  }
  if ($("contactAiSection")) {
    $("contactAiSection").classList.toggle("hidden", !state.velonaAiEnabled);
  }
  if ($("contactAiToggle")) {
    $("contactAiToggle").checked = Boolean(conversation.aiEnabled);
    $("contactAiToggle").disabled = !state.velonaAiEnabled;
  }
  $("contactDisappearingSelect").value = commonDurations.has(disappearingValue) ? String(disappearingValue) : "custom";
  refreshCustomSelect($("contactDisappearingSelect"));
  $("contactDisappearingHours").value = disappearingValue > 0 && !commonDurations.has(disappearingValue) ? String(disappearingValue) : "";
  $("contactDisappearingCustom").classList.toggle("hidden", $("contactDisappearingSelect").value !== "custom");
  if ($("contactDisappearingNote")) {
    $("contactDisappearingNote").textContent = disappearingValue === -1
      ? "Messages disappear from your chat after viewing when you leave the chat. This only changes what is retained in your account."
      : "This only changes what is retained in your account for this chat.";
  }
  $("contactLockChatBtn").textContent = conversation.locked ? "Unlock chat" : "Lock chat";
  $("contactHideChatBtn").textContent = conversation.hidden ? "Unhide chat" : "Hide chat";
  updateSeeLocationButton();
  $("contactDetailsModal").classList.remove("hidden");
}

async function setConversationDisappearing(conversationId, hours) {
  if (!conversationId) return null;
  const numericHours = Number(hours);
  const { conversation: updatedConversation } = await api(
    `/api/conversations/${encodeURIComponent(conversationId)}/preferences`,
    { method: "PATCH", body: JSON.stringify({ disappearingHours: numericHours }) }
  );
  if (numericHours !== -1 && state.activeConversation?.id === conversationId) {
    state.viewedAfterViewingIds.clear();
  }
  if (state.activeConversation?.id === conversationId) {
    state.activeConversation = updatedConversation;
  }
  const index = state.conversations.findIndex((item) => item.id === conversationId);
  if (index >= 0) state.conversations[index] = updatedConversation;
  cacheConversations();
  renderConversations();
  if (state.activeConversation?.id === conversationId) {
    renderHeader();
    await loadMessages(conversationId);
  }
  if ($("groupAfterViewingToggle") && state.activeConversation?.id === conversationId) {
    $("groupAfterViewingToggle").checked = isAfterViewingConversation(updatedConversation);
  }
  if (!$("contactDetailsModal").classList.contains("hidden") && currentContactDetailsConversation()?.id === conversationId) {
    showContactDetails();
  }
  return updatedConversation;
}

async function updateContactConversationPreferences(changes) {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  if (changes.disappearingHours !== undefined && Object.keys(changes).length === 1) {
    await setConversationDisappearing(conversation.id, changes.disappearingHours);
    return;
  }
  const editingContactName = !$("contactNameForm").classList.contains("hidden");
  const { conversation: updatedConversation } = await api(
    `/api/conversations/${encodeURIComponent(conversation.id)}/preferences`,
    { method: "PATCH", body: JSON.stringify(changes) }
  );
  Object.assign(conversation, updatedConversation);
  if (state.activeConversation?.id === conversation.id) state.activeConversation = updatedConversation;
  const index = state.conversations.findIndex((item) => item.id === conversation.id);
  if (index >= 0) state.conversations[index] = updatedConversation;
  cacheConversations();
  renderConversations();
  if (state.activeConversation?.id === conversation.id) renderHeader();
  showContactDetails();
  if (editingContactName && changes.contactName !== undefined) {
    $("contactNameForm").classList.remove("hidden");
    $("contactNameMessage").textContent = "Contact name saved on this account.";
  }
  if (changes.disappearingHours !== undefined && state.activeConversation?.id === conversation.id) {
    if (Number(changes.disappearingHours) !== -1) state.viewedAfterViewingIds.clear();
    await loadMessages(conversation.id);
  }
}

function contactShareText(conversation) {
  const other = getOtherMember(conversation);
  if (!other) return "";
  return [
    `Contact: ${contactDisplayName(other)}`,
    other.userId ? `User ID: ${other.userId}` : "",
    other.mobile ? `Mobile: ${other.mobile}` : ""
  ].filter(Boolean).join("\n");
}

function openContactShare() {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  state.pendingShare = { id: null, text: contactShareText(conversation), media: [] };
  $("contactDetailsModal").classList.add("hidden");
  $("contactDetailsMenu").classList.add("hidden");
  showShareModal();
}

async function shareContactOutside() {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  const text = contactShareText(conversation);
  await shareWithDeviceOrCopy({
    title: "Contact",
    text,
    copiedAlert: "Contact details copied."
  });
}

function startGroupWithContact() {
  const conversation = currentContactDetailsConversation();
  const other = conversation && getOtherMember(conversation);
  if (!other) return;
  state.createGroupMembers = [other];
  state.createGroupSearchResults = [];
  $("createGroupMessage").textContent = "";
  $("createGroupName").value = "";
  $("createGroupDescription").value = "";
  $("createGroupMemberSearch").value = "";
  $("createGroupSearchResults").innerHTML = "";
  renderCreateGroupMembers();
  $("contactDetailsModal").classList.add("hidden");
  $("createGroupModal").classList.remove("hidden");
  $("createGroupName").focus();
}

function toggleContactDetailsMenu() {
  const menu = $("contactDetailsMenu");
  const open = menu.classList.contains("hidden");
  menu.classList.toggle("hidden", !open);
  $("contactDetailsMenuBtn").setAttribute("aria-expanded", String(open));
}

async function setContactMute(value) {
  if (value === "custom") {
    $("contactMuteCustom").classList.remove("hidden");
    $("contactMuteUntil").focus();
    return;
  }
  const changes = value === "forever"
    ? { muteForever: true, muteUntil: null }
    : {
        muteForever: false,
        muteUntil: value === "off"
          ? null
          : new Date(Date.now() + (value === "8h" ? 8 : 168) * 60 * 60 * 1000).toISOString()
      };
  await updateContactConversationPreferences(changes);
}

async function saveCustomContactMute() {
  const muteUntil = new Date($("contactMuteUntil").value);
  if (!Number.isFinite(muteUntil.getTime()) || muteUntil.getTime() <= Date.now()) {
    alert("Choose a future date and time.");
    return;
  }
  await updateContactConversationPreferences({ muteForever: false, muteUntil: muteUntil.toISOString() });
}

async function setContactDisappearing(value) {
  if (value === "custom") {
    $("contactDisappearingCustom").classList.remove("hidden");
    $("contactDisappearingHours").focus();
    return;
  }
  await updateContactConversationPreferences({ disappearingHours: Number(value) });
}

async function saveContactDisappearing() {
  const hours = Number($("contactDisappearingHours").value);
  if (!Number.isInteger(hours) || hours < 1 || hours > 8760) {
    alert("Enter a duration between 1 and 8760 hours.");
    return;
  }
  await updateContactConversationPreferences({ disappearingHours: hours });
}

function syncUserActionMenuLabels(conversation = state.userActionConversation) {
  $("menuBlockUserBtn").textContent = conversation?.blockedByMe ? "Unblock user" : "Block user";
  $("menuLockChatBtn").textContent = conversation?.locked ? "Unlock chat" : "Lock chat";
  $("menuHideChatBtn").textContent = conversation?.hidden ? "Unhide chat" : "Hide chat";
  $("menuHideChatBtn").hidden = !conversation?.locked && !conversation?.hidden;
}

function conversationForUserAction(row) {
  const conversationId = row?.dataset.id || row?.dataset.searchConversation || row?.dataset.hiddenConversation;
  return state.conversations.find((conversation) => conversation.id === conversationId)
    || state.searchConversationMap.get(conversationId)
    || state.hiddenConversations.find((conversation) => conversation.id === conversationId)
    || null;
}

function openUserActionMenu(conversation, x, y) {
  if (!conversation || conversation.groupId || !getOtherMember(conversation)?.id) return false;
  closeUserActionMenu();
  state.userActionConversation = conversation;
  syncUserActionMenuLabels(conversation);
  const menu = $("userActionMenu");
  menu.classList.remove("hidden");
  const bounds = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - bounds.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - bounds.height - 8))}px`;
  return true;
}

function closeUserActionMenu() {
  $("userActionMenu")?.classList.add("hidden");
  state.userActionConversation = null;
}

function startSidebarUserActionLongPress(event) {
  if (event.pointerType === "mouse" || event.button !== 0) return;
  const row = event.target.closest(".conversation[data-id], .search-result[data-search-conversation], .search-result[data-hidden-conversation]");
  const conversation = conversationForUserAction(row);
  if (!row || !conversation || conversation.groupId) return;
  clearTimeout(state.userActionLongPressTimer);
  state.userActionPressPoint = { x: event.clientX, y: event.clientY };
  state.userActionLongPressTimer = setTimeout(() => {
    state.suppressNextConversationClick = true;
    clearTimeout(state.userActionClickResetTimer);
    state.userActionClickResetTimer = setTimeout(() => {
      state.suppressNextConversationClick = false;
    }, 1200);
    const bounds = row.getBoundingClientRect();
    openUserActionMenu(
      conversation,
      Math.min(bounds.left + 24, window.innerWidth - 220),
      Math.min(bounds.bottom, window.innerHeight - 190)
    );
  }, 520);
}

function cancelSidebarUserActionLongPress() {
  clearTimeout(state.userActionLongPressTimer);
  state.userActionPressPoint = null;
}

function cancelSidebarUserActionIfMoved(event) {
  const start = state.userActionPressPoint;
  if (!start) return;
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) {
    cancelSidebarUserActionLongPress();
  }
}

function consumeSuppressedConversationClick(event) {
  if (!state.suppressNextConversationClick) return false;
  if (!event.target.closest(".conversation[data-id], .search-result[data-search-conversation], .search-result[data-hidden-conversation]")) return false;
  state.suppressNextConversationClick = false;
  clearTimeout(state.userActionClickResetTimer);
  event.preventDefault();
  event.stopImmediatePropagation();
  return true;
}

function formatMessageDateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" });
}

function renderMessages({ preserveScroll = true } = {}) {
  if (!state.activeConversation) {
    clearReplyComposer();
    $("messages").className = "messages empty-state";
    $("messages").textContent = "No conversation selected.";
    return;
  }
  $("messages").className = "messages";
  const messagesEl = $("messages");
  const previousScrollHeight = messagesEl.scrollHeight;
  const previousScrollTop = messagesEl.scrollTop;
  const wasScrolledToBottom = previousScrollHeight - previousScrollTop - messagesEl.clientHeight <= 80;
  updateMessageSearchMatches();
  const showAfterViewingBanner = isAfterViewingConversation(state.activeConversation)
    || state.messages.some((message) => Boolean(message?.afterViewing));
  const afterViewingBanner = showAfterViewingBanner
    ? `<div class="disappearing-banner"><span>After viewing · Viewed messages disappear when you leave this chat</span>${isAfterViewingConversation(state.activeConversation) ? `<button class="disappearing-banner-action" type="button" data-toggle-after-viewing="off">Turn off</button>` : ""}</div>`
    : "";
  let previousDateKey = "";
  $("messages").innerHTML = afterViewingBanner + state.messages.map((message) => {
    const messageDate = new Date(message.createdAt);
    const dateKey = Number.isNaN(messageDate.getTime()) ? "" : messageDate.toDateString();
    const dateDivider = dateKey && dateKey !== previousDateKey
      ? `<div class="message-date-divider"><span>${escapeHtml(formatMessageDateLabel(message.createdAt))}</span></div>`
      : "";
    previousDateKey = dateKey;
    const own = message.senderId === state.user.id;
    const selected = state.selectedMessageIds.has(message.id);
    if (isCaptureAlert(message)) {
      const alertText = formatCaptureAlertText(message);
      const protectedAlert = isProtectedCaptureAlert(message, state.activeConversation);
      const eventIcon = message.eventKind === "screen_recording" ? "🎥" : "📸";
      const eventClass = message.eventKind === "screen_recording" ? "recording-event" : "screenshot-event";
      const selectMarkup = state.selectionMode && !protectedAlert
        ? `<label class="system-event-select"><input type="checkbox" data-select-message="${message.id}" ${selected ? "checked" : ""}></label>`
        : "";
      return `
      ${dateDivider}
      <div class="system-event-message ${eventClass} ${protectedAlert ? "protected" : ""} ${selected ? "selected" : ""}" data-message="${message.id}" data-system-event="true" data-protected="${protectedAlert ? "true" : "false"}" role="status" aria-live="polite">
        ${selectMarkup}
        <span class="system-event-icon" aria-hidden="true">${eventIcon}</span>
        <span class="system-event-text">${escapeHtml(alertText)}</span>
        <time class="system-event-time">${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
      </div>`;
    }
    const ticks = own ? tickLabel(message) : "";
    const searchHit = state.messageSearch.matches.includes(message.id);
    const currentHit = searchHit && state.messageSearch.matches[state.messageSearch.index] === message.id;
    const starred = (state.user.starredMessageIds || []).includes(message.id);
    const savedState = message.savedState;
    const isSaved = Boolean(savedState?.saved);
    const savedByMe = savedState?.savedByUserId === state.user?.id;
    const savedLabel = isSaved ? (savedByMe ? "You saved this message" : `${savedState.savedByUserName || "Someone"} saved this message`) : "";
    return `
      ${dateDivider}
      <article class="message ${own ? "own" : ""} ${message.pending ? "pending" : ""} ${selected ? "selected" : ""} ${searchHit ? "search-hit" : ""} ${currentHit ? "current-hit" : ""}" data-message="${message.id}" ${message.clientMessageId ? `data-client-message-id="${escapeHtml(message.clientMessageId)}"` : ""}>
        ${state.selectionMode ? `<label class="message-select"><input type="checkbox" data-select-message="${message.id}" ${selected ? "checked" : ""}> Select</label>` : ""}
        ${renderReplyPreview(message.replyTo)}
        ${renderMedia(message.media, message)}
        ${message.text ? `<p dir="auto" class="message-text-content">${renderMessageText(message.text, state.messageSearch.query)}</p>` : ""}
        ${renderReactions(message)}
        <footer>
          <time>${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
          ${message.editedAt ? `<span class="edited-label">edited</span>` : ""}
          ${starred ? `<span class="star-label">saved</span>` : ""}
          ${isSaved ? `<span class="saved-badge" title="${escapeHtml(savedLabel)}">★ ${escapeHtml(savedByMe ? "You saved" : (savedState.savedByUserName || "Saved"))}</span>` : ""}
          ${own ? renderOutgoingStatusMarkup(message, ticks) : ""}
        </footer>
        ${state.reactionPickerMessageId === message.id ? renderReactionPicker(message) : ""}
      </article>`;
  }).join("");
  if (!preserveScroll || wasScrolledToBottom) {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  } else {
    messagesEl.scrollTop = Math.max(0, previousScrollTop + messagesEl.scrollHeight - previousScrollHeight);
  }
  scrollToCurrentSearchHit();
  renderReplyComposer();
  renderEditComposer();
  updateBulkActions();
  if (state.reactionPickerMessageId) {
    positionReactionPicker();
  }
}

function renderOutgoingStatusMarkup(message, ticks = tickLabel(message)) {
  const clientIdAttr = message.clientMessageId ? ` data-upload-footer-for="${escapeHtml(message.clientMessageId)}"` : "";
  if (message.deliveryFailed) {
    const retryId = escapeHtml(message.clientMessageId || message.id);
    return `<span class="delivery-failed">Not sent</span><button class="delivery-retry-btn" type="button" data-retry-message="${retryId}">Retry</button>`;
  }
  if (message.pending) {
    const uploadState = message.media ? getMediaUploadDisplayState(message) : null;
    if (uploadState) {
      const activeUploadClass = ["preparing", "uploading", "finalizing", "sending"].includes(uploadState.phase)
        ? " uploading-state"
        : "";
      const footerLabel = uploadState.phase === "preparing"
        ? "Preparing upload..."
        : uploadState.phase === "uploading"
          ? `Uploading ${uploadState.percent}%`
          : uploadState.phase === "finalizing"
            ? "Finalizing upload..."
            : uploadState.phase === "sending"
              ? "Sending message..."
              : uploadState.phase === "waiting"
                ? (navigator.onLine === false ? "Waiting for internet connection" : "Queued for upload...")
                : "Uploading...";
      return `<span class="pending-indicator${activeUploadClass}"${clientIdAttr} title="${escapeHtml(footerLabel)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><span class="pending-label">${escapeHtml(footerLabel)}</span></span>`;
    }
    return `<span class="pending-indicator"${clientIdAttr} title="Waiting for internet connection"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><span class="pending-label">Waiting for internet connection</span></span>`;
  }
  return `<span class="ticks ${ticks === "blue" ? "blue" : ""}">${ticks === "single" ? "&check;" : "&check;&check;"}</span>`;
}

function renderMessageDeliveryStatus(message) {
  const article = $("messages").querySelector(`[data-message="${CSS.escape(message.id)}"]`);
  const footer = article?.querySelector("footer");
  if (!footer) return;
  article.classList.toggle("pending", Boolean(message.pending));
  footer.querySelectorAll(".ticks, .delivery-failed, .delivery-retry-btn, .pending-indicator").forEach((el) => el.remove());
  footer.insertAdjacentHTML("beforeend", renderOutgoingStatusMarkup(message, tickLabel(message)));
}

function updateBulkActions() {
  $("bulkActions").classList.toggle("hidden", !state.selectionMode);
  $("selectedCount").textContent = `${state.selectedMessageIds.size} selected`;
  $("selectMessagesBtn").textContent = state.selectionMode ? "Selecting" : "Select";
  const selectedMessages = state.messages.filter((message) => state.selectedMessageIds.has(message.id));
  const canBulkDeleteEveryone = selectedMessages.length > 1 && selectedMessages.every((message) => (
    message.senderId === state.user.id
    && Date.now() - new Date(message.createdAt).getTime() <= 5 * 60 * 1000
  ));
  $("bulkDeleteEveryoneBtn").classList.toggle("hidden", !canBulkDeleteEveryone);
}

function exitSelectionMode() {
  state.selectionMode = false;
  state.selectedMessageIds.clear();
  renderMessages();
}

function renderReplyPreview(replyTo) {
  if (!replyTo) return "";
  const name = escapeHtml(replyTo.senderName || "User");
  const text = escapeHtml(replyTo.text || replyTo.mediaName || "Message");
  return `
    <div class="reply-preview" dir="auto">
      <strong class="reply-preview-sender">${name}</strong>
      <span class="reply-preview-text" dir="auto">${text}</span>
    </div>
  `;
}

function renderReactions(message) {
  const reactions = Object.entries(message.reactions || {});
  if (!reactions.length) return "";
  const grouped = reactions.reduce((items, [, emoji]) => {
    items.set(emoji, (items.get(emoji) || 0) + 1);
    return items;
  }, new Map());
  return `<div class="message-reactions">${[...grouped.entries()].map(([emoji, count]) => `<span>${escapeHtml(emoji)}${count > 1 ? ` ${count}` : ""}</span>`).join("")}</div>`;
}

function renderReactionButtons(message) {
  const options = ["👍", "❤️", "😂", "😮"];
  const current = message.reactions?.[state.user.id];
  options.splice(0, options.length, ...new Set([...DEFAULT_REACTION_EMOJIS, ...(state.user?.reactionEmojis || [])]));
  return `<span class="reaction-actions">${options.map((emoji) => `<button class="${current === emoji ? "active" : ""}" data-react="${message.id}" data-emoji="${emoji}" type="button" title="React ${emoji}">${emoji}</button>`).join("")}</span>`;
}

function isCaptureAlert(message) {
  return Boolean(message && message.type === "system_event" && (message.eventKind === "screenshot" || message.eventKind === "screen_recording"));
}

function getConversationParticipantIds(conversation) {
  if (!conversation) return [];
  if (Array.isArray(conversation.participants) && conversation.participants.length) {
    return conversation.participants;
  }
  if (Array.isArray(conversation.members) && conversation.members.length) {
    return conversation.members.map((member) => (typeof member === "string" ? member : member?.id)).filter(Boolean);
  }
  return [];
}

function hasAllParticipantsViewedAlert(message, conversation = state.activeConversation) {
  if (!isCaptureAlert(message)) return true;
  const participants = getConversationParticipantIds(conversation);
  if (!participants.length) return false;
  const readSet = new Set(Array.isArray(message.readBy) ? message.readBy : []);
  return participants.every((participantId) => readSet.has(participantId));
}

function isProtectedCaptureAlert(message, conversation = state.activeConversation) {
  return isCaptureAlert(message) && !hasAllParticipantsViewedAlert(message, conversation);
}

function formatCaptureAlertText(message) {
  if (!isCaptureAlert(message)) return message?.text || "";
  const isActor = message.actorId === state.user?.id || message.senderId === state.user?.id;
  if (message.eventKind === "screen_recording") {
    return isActor
      ? "You started screen recording."
      : `${message.actorName || "Someone"} started screen recording.`;
  }
  return isActor
    ? "You took a screenshot."
    : `${message.actorName || "Someone"} took a screenshot.`;
}

function canEditMessage(message) {
  return message.senderId === state.user.id
    && !isCaptureAlert(message)
    && !message.pending
    && !message.deliveryFailed
    && !message.media
    && Date.now() - new Date(message.createdAt).getTime() <= 15 * 60 * 1000;
}

function canDeleteMessageForEveryone(message) {
  return message.senderId === state.user.id
    && !isProtectedCaptureAlert(message, state.activeConversation)
    && !message.pending
    && !message.deliveryFailed
    && Date.now() - new Date(message.createdAt).getTime() <= 5 * 60 * 1000;
}

const MESSAGE_ACTION_ICONS = {
  reply: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>`,
  save: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>`,
  saved: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill="currentColor"></path></svg>`,
  edit: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"></path></svg>`,
  details: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 10v6"></path><path d="M12 7h.01"></path></svg>`,
  forward: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path></svg>`,
  share: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>`,
  delete: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>`,
  retry: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>`,
  plus: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`
};

function renderMessageActionButton({ attrs, icon, label, extraClass = "" }) {
  return `<button class="message-action-button${extraClass ? ` ${extraClass}` : ""}" ${attrs} role="menuitem" type="button"><span class="message-action-icon" aria-hidden="true">${MESSAGE_ACTION_ICONS[icon] || ""}</span><span class="message-action-label">${escapeHtml(label)}</span></button>`;
}

function renderReactionPicker(message) {
  const showDeleteOptions = state.deleteOptionsMessageId === message.id;
  if (message.pending || message.deliveryFailed) {
    return `
      <div class="reaction-picker message-action-popover" role="menu" aria-label="Message actions">
        <div class="message-action-grid">
          ${message.deliveryFailed ? renderMessageActionButton({ attrs: `data-retry-message="${escapeHtml(message.clientMessageId || message.id)}"`, icon: "retry", label: "Retry" }) : ""}
          ${renderMessageActionButton({ attrs: `data-action-reply="${message.id}"`, icon: "reply", label: "Reply" })}
          ${renderMessageActionButton({ attrs: `data-delete-for-me="${message.id}"`, icon: "delete", label: "Remove", extraClass: "danger" })}
        </div>
      </div>
    `;
  }
  const isStarred = (state.user.starredMessageIds || []).includes(message.id);
  const isSaved = Boolean(message.savedState?.saved);
  return `
    <div class="reaction-picker message-action-popover" role="menu" aria-label="Message actions">
      <div class="reaction-picker-reactions">
        ${renderReactionButtons(message)}
        <button class="reaction-add" data-add-reaction="${message.id}" type="button" title="Add emoji" aria-label="Add emoji">${MESSAGE_ACTION_ICONS.plus}</button>
      </div>
      <span class="message-action-divider" role="separator"></span>
      <div class="message-action-grid">
        ${renderMessageActionButton({ attrs: `data-action-reply="${message.id}"`, icon: "reply", label: "Reply" })}
        ${renderMessageActionButton({ attrs: `data-save-msg="${message.id}"`, icon: isSaved ? "saved" : "save", label: isSaved ? "Unsave" : "Save" })}
        ${canEditMessage(message) ? renderMessageActionButton({ attrs: `data-edit="${message.id}"`, icon: "edit", label: "Edit" }) : ""}
        ${message.senderId === state.user.id ? renderMessageActionButton({ attrs: `data-details="${message.id}"`, icon: "details", label: "Details" }) : ""}
        ${renderMessageActionButton({ attrs: `data-share-message="${message.id}"`, icon: "forward", label: "Forward" })}
        ${renderMessageActionButton({ attrs: `data-share-outside="${message.id}"`, icon: "share", label: "Share outside" })}
        ${renderMessageActionButton({ attrs: `data-delete-options="${message.id}"`, icon: "delete", label: "Delete", extraClass: `danger${showDeleteOptions ? " active" : ""}` })}
      </div>
      ${showDeleteOptions ? `
        <span class="message-action-divider delete-divider" role="separator"></span>
        <div class="message-action-delete-group">
          ${renderMessageActionButton({ attrs: `data-delete-for-me="${message.id}"`, icon: "delete", label: "Delete for me", extraClass: "danger" })}
          ${canDeleteMessageForEveryone(message) ? renderMessageActionButton({ attrs: `data-delete-everyone="${message.id}"`, icon: "delete", label: "Delete everyone", extraClass: "danger" }) : ""}
        </div>
      ` : ""}
    </div>
  `;
}

function statusPreviewText(status) {
  if (status.text) return status.text;
  if (status.media?.kind === "video") return "Video status";
  if (status.media?.kind === "image") return "Photo status";
  return "Status";
}

function renderStatusMedia(status) {
  const media = status.media;
  if (!media) return "";
  if (media.kind === "image") {
    return `<img class="status-viewer-media" src="${media.url}" alt="${escapeHtml(media.originalName || "Status image")}">`;
  }
  if (media.kind === "video") {
    return `<video class="status-viewer-media" controls playsinline preload="metadata" data-status-clip="${media.clipTo || 60}" src="${media.url}#t=0,${media.clipTo || 60}"></video>`;
  }
  return "";
}

function statusTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

function closeStatusViewer() {
  $("statusViewerModal").classList.add("hidden");
  state.activeStatusId = null;
  state.statusSequenceIds = [];
  state.statusViewerIndex = -1;
}

function renderStatusSequenceProgress() {
  return state.statusSequenceIds.map((id, index) => `
    <span class="status-progress-segment ${index < state.statusViewerIndex ? "complete" : ""} ${index === state.statusViewerIndex ? "current" : ""}" aria-hidden="true"></span>
  `).join("");
}

function openStatusViewer(status) {
  state.activeStatusId = status.id;
  $("statusViewerTitle").textContent = status.user?.displayName || "Status";
  const viewers = Array.isArray(status.viewers) ? status.viewers : [];
  const reactions = Array.isArray(status.reactions) ? status.reactions : [];
  const replies = Array.isArray(status.replies) ? status.replies : [];
  const viewerHtml = status.canDelete
    ? `<div class="status-viewers">
        <strong>Viewed by ${status.viewerCount || 0}</strong>
        ${viewers.map((view) => `<small>${escapeHtml(view.user?.displayName || view.user?.userId || "User")} · ${escapeHtml(statusTime(view.at))}</small>`).join("") || "<small>No viewers yet.</small>"}
      </div>
      <div class="status-interaction-details">
        <strong>Reactions (${status.reactionCount || 0})</strong>
        ${reactions.map((reaction) => `<small>${escapeHtml(reaction.emoji)} ${escapeHtml(reaction.user?.displayName || reaction.user?.userId || "User")} · ${escapeHtml(statusTime(reaction.at))}</small>`).join("") || "<small>No reactions yet.</small>"}
        <strong>Replies (${status.replyCount || 0})</strong>
        ${replies.map((reply) => `<small><b>${escapeHtml(reply.user?.displayName || reply.user?.userId || "User")}:</b> ${escapeHtml(reply.text)} · ${escapeHtml(statusTime(reply.at))}</small>`).join("") || "<small>No replies yet.</small>"}
      </div>
      <button class="text-button danger" data-delete-status="${escapeHtml(status.id)}" type="button">Delete status</button>`
    : "";
  const reactionPicker = status.canDelete ? "" : `
    <div class="status-reaction-picker" aria-label="React to status">
      ${["❤️", "😂", "😮", "😢", "🙏", "👍", "🔥", "👏"].map((emoji) => `
        <button type="button" class="${status.myReaction === emoji ? "selected" : ""}" data-status-reaction="${escapeHtml(emoji)}" aria-label="React ${escapeHtml(emoji)}" aria-pressed="${status.myReaction === emoji}">${escapeHtml(emoji)}</button>
      `).join("")}
    </div>
    <form class="status-reply-form">
      <input name="reply" maxlength="500" placeholder="Reply privately to ${escapeHtml(status.user?.displayName || "this status")}" aria-label="Reply to status">
      <button class="primary" type="submit">Send</button>
    </form>
    <small class="status-reply-privacy">Only you and the status poster can see this reply.</small>
    ${replies.map((reply) => `<p class="status-own-reply">${escapeHtml(reply.text)} <small>${escapeHtml(statusTime(reply.at))}</small></p>`).join("")}
  `;
  const progress = renderStatusSequenceProgress();
  const previousDisabled = state.statusViewerIndex <= 0;
  const nextDisabled = state.statusViewerIndex < 0 || state.statusViewerIndex >= state.statusSequenceIds.length - 1;
  $("statusViewerBody").innerHTML = `
    ${renderStatusMedia(status)}
    ${status.text ? `<p>${escapeHtml(status.text)}</p>` : ""}
    ${reactionPicker}
    ${viewerHtml}
  `;
  $("statusViewerMeta").innerHTML = `
    <div class="status-viewer-navigation">
      <button class="text-button" type="button" data-status-previous ${previousDisabled ? "disabled" : ""} aria-label="Previous status">‹</button>
      <div class="status-viewer-progress">${progress}</div>
      <button class="text-button" type="button" data-status-next ${nextDisabled ? "disabled" : ""} aria-label="Next status">›</button>
    </div>
    <small>${status.canDelete ? `${status.viewerCount || 0} views · ` : ""}${escapeHtml(statusTime(status.createdAt))}</small>
    <small>${status.expiresAt ? `Expires ${escapeHtml(statusTime(status.expiresAt))}` : "Expires after 24 hours"}</small>
  `;
  $("statusViewerModal").classList.remove("hidden");
  enforceStatusVideoClip($("statusViewerBody").querySelector("video[data-status-clip]"));
}

async function showStatusAt(index) {
  const statusId = state.statusSequenceIds[index];
  const status = state.statuses.find((item) => item.id === statusId);
  if (!status) return;
  const result = await api(`/api/statuses/${encodeURIComponent(status.id)}/view`, { method: "POST" });
  Object.assign(status, result.status || {}, { viewedByMe: true });
  state.statusViewerIndex = index;
  openStatusViewer(status);
  if (state.mainTab === "updates") renderSectionPanel();
}

async function openStatusSequence(status) {
  const sequence = state.statuses
    .filter((item) => item.userId === status.userId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  state.statusSequenceIds = sequence.map((item) => item.id);
  const firstUnseenIndex = sequence.findIndex((item) => !item.viewedByMe);
  const statusIndex = state.statusSequenceIds.indexOf(status.id);
  const startIndex = status.userId === state.user.id
    ? 0
    : firstUnseenIndex >= 0 ? firstUnseenIndex : Math.max(0, statusIndex);
  try {
    await showStatusAt(startIndex);
  } catch (error) {
    alert(error.message);
  }
}

function enforceStatusVideoClip(video) {
  if (!video) return;
  const clipTo = Number(video.dataset.statusClip || 60);
  if (!Number.isFinite(clipTo) || clipTo <= 0) return;
  video.addEventListener("timeupdate", () => {
    if (video.currentTime >= clipTo) {
      video.pause();
      video.currentTime = 0;
    }
  });
}

function messageSnippet(message) {
  if (!message) return "";
  if (message.text) return message.text;
  if (message.media?.originalName) return message.media.originalName;
  return "Message";
}

function senderName(senderId) {
  if (senderId === state.user.id) return "You";
  return contactDisplayName(state.activeConversation?.members?.find((member) => member.id === senderId));
}

function renderReplyComposer() {
  const message = state.messages.find((item) => item.id === state.replyToMessageId);
  const composer = $("replyComposer");
  if (!composer) return;
  composer.classList.toggle("hidden", !message);
  if (!message) {
    if ($("replyComposerName")) $("replyComposerName").textContent = "";
    if ($("replyComposerText")) $("replyComposerText").textContent = "";
    return;
  }
  const name = senderName(message.senderId);
  const snippet = messageSnippet(message);

  if ($("replyComposerName")) $("replyComposerName").textContent = name;
  if ($("replyComposerText")) $("replyComposerText").textContent = snippet;
}

function clearReplyComposer() {
  state.replyToMessageId = null;
  renderReplyComposer();
}

function renderEditComposer() {
  const message = state.messages.find((item) => item.id === state.editingMessageId);
  $("editComposer")?.classList.toggle("hidden", !message);
}

function cancelEditComposer() {
  state.editingMessageId = null;
  $("messageInput").value = "";
  renderEditComposer();
}

function searchableMessageText(message) {
  return [message.text, message.media?.originalName, message.media?.kind, message.media?.caption]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function updateMessageSearchMatches() {
  const query = state.messageSearch.query.trim().toLowerCase();
  const date = state.messageSearch.date;
  if (!query && !date) {
    state.messageSearch.matches = [];
    state.messageSearch.index = 0;
    $("messageSearchCount").textContent = "0/0";
    return;
  }
  state.messageSearch.matches = state.messages
    .filter((message) => !query || searchableMessageText(message).includes(query))
    .filter((message) => !date || message.createdAt?.slice(0, 10) === date)
    .map((message) => message.id);
  if (state.messageSearch.index >= state.messageSearch.matches.length) state.messageSearch.index = 0;
  $("messageSearchCount").textContent = state.messageSearch.matches.length
    ? `${state.messageSearch.index + 1}/${state.messageSearch.matches.length}`
    : "0/0";
}

function scrollToCurrentSearchHit() {
  if (!state.messageSearch.open || (!state.messageSearch.query.trim() && !state.messageSearch.date)) return;
  const id = state.messageSearch.matches[state.messageSearch.index];
  if (!id) return;
  const element = $ ("messages").querySelector(`[data-message="${CSS.escape(id)}"]`);
  element?.scrollIntoView({ block: "center" });
}

function setMessageSearchOpen(open) {
  state.messageSearch.open = open;
  if (!open) {
    state.messageSearch.query = "";
    state.messageSearch.date = "";
    $("messageSearchInput").value = "";
    $("messageSearchDate").value = "";
  }
  $("messageSearchBar").classList.toggle("hidden", !open);
  if (open) $("messageSearchInput").focus();
  renderMessages({ preserveScroll: true });
}

function memberLabel(userId) {
  const user = state.activeConversation?.members?.find((item) => item.id === userId);
  return user?.displayName || user?.userId || "User";
}

function detailRows(items = []) {
  if (!items.length) return "<p>No users yet.</p>";
  return items.map((item) => `<p><strong>${escapeHtml(memberLabel(item.userId || item))}</strong><small>${escapeHtml(item.at ? new Date(item.at).toLocaleString() : "")}</small></p>`).join("");
}

function showMessageDetails(messageId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message) return;
  $("detailsBody").innerHTML = `
    <h3>Delivered to</h3>
    ${detailRows(message.deliveredDetails || (message.deliveredTo || []).map((userId) => ({ userId })))}
    <h3>Read by</h3>
    ${detailRows((message.readDetails || []).filter((item) => item.userId !== state.user.id))}
  `;
  $("detailsModal").classList.remove("hidden");
}

function currentUserCanManageGroup() {
  const group = state.activeConversation?.group;
  return Boolean(group && (group.ownerId === state.user.id || (group.adminIds || []).includes(state.user.id)));
}

function renderGroupMembersList() {
  const canManage = currentUserCanManageGroup();
  const group = state.activeConversation?.group;
  $("groupMembersList").innerHTML = (state.activeConversation?.members || []).map((member) => `
    <div class="group-member-row">
      <span>${escapeHtml(member.displayName || member.userId || "User")}${group?.ownerId === member.id ? " · owner" : (group?.adminIds || []).includes(member.id) ? " · admin" : ""}</span>
      ${canManage && group?.ownerId !== member.id ? `<button data-remove-group-member="${member.id}" type="button">Remove</button>` : ""}
    </div>
  `).join("");
}

function closeReactionPicker() {
  const previousMessageId = state.reactionPickerMessageId;
  state.reactionPickerMessageId = null;
  state.reactionPickerAnchor = null;
  state.deleteOptionsMessageId = null;
  if (previousMessageId) {
    $("messages")?.querySelector(`[data-message="${CSS.escape(previousMessageId)}"] .reaction-picker`)?.remove();
  }
}

function positionReactionPicker(anchorPoint = state.reactionPickerAnchor) {
  const messageId = state.reactionPickerMessageId;
  if (!messageId) return;
  const messagesEl = $("messages");
  if (!messagesEl) return;
  const article = messagesEl.querySelector(`[data-message="${CSS.escape(messageId)}"]`);
  const picker = article?.querySelector(".reaction-picker");
  if (!article || !picker) return;

  const vv = window.visualViewport;
  const vpLeft = vv ? vv.offsetLeft : 0;
  const vpTop = vv ? vv.offsetTop : 0;
  const vpWidth = vv ? vv.width : window.innerWidth;
  const vpHeight = vv ? vv.height : window.innerHeight;
  const margin = 10;
  const gap = 8;

  picker.style.maxHeight = `${Math.max(120, Math.floor(vpHeight - margin * 2))}px`;
  const maxLeft = vpLeft + vpWidth - margin;
  const maxTop = vpTop + vpHeight - margin;

  const menuW = picker.offsetWidth;
  const menuH = picker.offsetHeight;

  let left;
  let top;
  let originX = "left";
  let originY = "top";

  if (anchorPoint && vpWidth > 640) {
    left = anchorPoint.x;
    top = anchorPoint.y;
    if (left + menuW > maxLeft) {
      left = anchorPoint.x - menuW;
      originX = "right";
    }
    if (top + menuH > maxTop) {
      top = anchorPoint.y - menuH;
      originY = "bottom";
    }
  } else {
    const articleRect = article.getBoundingClientRect();
    const isOwn = article.classList.contains("own");
    if (isOwn) {
      left = articleRect.right - menuW;
      originX = "right";
    } else {
      left = articleRect.left;
      originX = "left";
    }
    const spaceAbove = articleRect.top - (vpTop + margin);
    const spaceBelow = maxTop - articleRect.bottom;
    if (spaceAbove >= menuH + gap || spaceAbove >= spaceBelow) {
      top = articleRect.top - menuH - gap;
      originY = "bottom";
    } else {
      top = articleRect.bottom + gap;
      originY = "top";
    }
  }

  left = Math.max(vpLeft + margin, Math.min(left, maxLeft - menuW));
  top = Math.max(vpTop + margin, Math.min(top, maxTop - menuH));

  picker.style.left = `${Math.round(left)}px`;
  picker.style.top = `${Math.round(top)}px`;
  picker.style.transformOrigin = `${originY} ${originX}`;
}

function openReactionPicker(messageId, { toggle = true, anchorPoint = null } = {}) {
  if (!messageId || state.selectionMode) return;
  const target = state.messages.find((item) => item.id === messageId);
  if (isCaptureAlert(target)) return;
  const previousMessageId = state.reactionPickerMessageId;
  state.reactionPickerMessageId = toggle && previousMessageId === messageId ? null : messageId;
  state.reactionPickerAnchor = state.reactionPickerMessageId ? anchorPoint : null;
  state.deleteOptionsMessageId = null;
  if (previousMessageId) {
    $("messages").querySelector(`[data-message="${CSS.escape(previousMessageId)}"] .reaction-picker`)?.remove();
  }
  if (state.reactionPickerMessageId) {
    const message = state.messages.find((item) => item.id === state.reactionPickerMessageId);
    const article = $("messages").querySelector(`[data-message="${CSS.escape(state.reactionPickerMessageId)}"]`);
    if (message && article) {
      article.insertAdjacentHTML("beforeend", renderReactionPicker(message));
      positionReactionPicker(anchorPoint);
    }
  }
}

function clearReactionLongPress() {
  if (!state.reactionLongPressTimer) return;
  clearTimeout(state.reactionLongPressTimer);
  state.reactionLongPressTimer = null;
}

function startReactionLongPress(event) {
  const article = event.target.closest("[data-message]");
  if (!article || article.dataset.systemEvent === "true" || event.target.closest("button, a, input, label, select")) return;
  clearReactionLongPress();
  state.reactionLongPressTimer = setTimeout(() => {
    state.reactionLongPressTimer = null;
    state.suppressNextMessageClick = true;
    event.preventDefault();
    openReactionPicker(article.dataset.message, { toggle: false });
    setTimeout(() => {
      state.suppressNextMessageClick = false;
    }, 900);
  }, 550);
}

function pendingShareFromMessage(message) {
  return {
    id: null,
    text: message.text || "",
    media: message.media ? [{ ...message.media }] : []
  };
}

function openMessageShare(messageId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message) return;
  state.pendingShare = pendingShareFromMessage(message);
  state.reactionPickerMessageId = null;
  renderMessages({ preserveScroll: true });
  showShareModal();
}

async function shareMessageOutside(messageId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message) return;
  const mediaUrl = message.media?.url ? new URL(message.media.url, location.origin).href : "";
  const text = [message.text, message.media?.originalName, mediaUrl].filter(Boolean).join("\n");
  state.reactionPickerMessageId = null;
  renderMessages({ preserveScroll: true });
  await shareWithDeviceOrCopy({
    title: "Shared message",
    text: text || "Message",
    url: mediaUrl || "",
    copiedAlert: "Share content copied."
  });
}

const MEDIA_UPLOAD_RING_CIRCUMFERENCE = 2 * Math.PI * 19;

function computeMediaUploadProgressLabel(phase, percent = 0) {
  if (phase === "preparing") return "Preparing...";
  if (phase === "uploading") return `Uploading ${percent}%`;
  if (phase === "finalizing") return "Upload complete · Finalizing...";
  if (phase === "sending") return "Upload complete · Sending...";
  if (phase === "failed") return "Upload failed · Tap Retry";
  if (phase === "waiting") {
    return navigator.onLine === false ? "Waiting for internet connection" : "Queued for upload...";
  }
  return "Uploading...";
}

function getMediaUploadDisplayState(message) {
  if (!message || !message.media) return null;
  const key = message.clientMessageId || message.media.pendingMediaId || "";
  const tracked = key ? state.mediaUploadProgress.get(key) : null;
  if (tracked) {
    const phase = message.deliveryFailed ? "failed" : tracked.phase;
    const percent = Math.max(0, Math.min(99, Number(tracked.percent || 0)));
    const indeterminate = Boolean(tracked.indeterminate || phase === "preparing");
    const percentText = phase === "failed"
      ? "!"
      : phase === "preparing" || (indeterminate && percent === 0)
        ? "..."
        : `${percent}%`;
    return {
      key,
      phase,
      percent,
      indeterminate,
      percentText,
      label: tracked.label || computeMediaUploadProgressLabel(phase, percent)
    };
  }
  if (message.deliveryFailed && (message.media.pendingMediaId || message.media.pendingUpload)) {
    return {
      key,
      phase: "failed",
      percent: 0,
      indeterminate: false,
      percentText: "!",
      label: computeMediaUploadProgressLabel("failed", 0)
    };
  }
  if (message.pending && (message.media.pendingMediaId || message.media.pendingUpload)) {
    const isOffline = navigator.onLine === false || state.deviceOffline;
    return {
      key,
      phase: "waiting",
      percent: 0,
      indeterminate: false,
      percentText: "0%",
      label: isOffline ? "Waiting for internet connection" : "Queued for upload..."
    };
  }
  return null;
}

function setMediaUploadProgress(clientMessageId, nextState) {
  if (!clientMessageId) return;
  const prev = state.mediaUploadProgress.get(clientMessageId);
  const phase = nextState?.phase || prev?.phase || "preparing";
  const percent = nextState?.percent !== undefined
    ? Math.max(0, Math.min(99, Math.round(Number(nextState.percent) || 0)))
    : (prev?.percent || 0);
  const indeterminate = Boolean(nextState?.indeterminate);
  const label = nextState?.label || computeMediaUploadProgressLabel(phase, percent);
  const updated = {
    phase,
    percent,
    indeterminate,
    label,
    updatedAt: Date.now()
  };
  state.mediaUploadProgress.set(clientMessageId, updated);
  updateMediaUploadProgressDom(clientMessageId);
  if (!prev || prev.phase !== phase) {
    if (state.conversationView === "active") renderConversations();
  }
}

function clearMediaUploadProgress(clientMessageId) {
  if (!clientMessageId) return;
  if (state.mediaUploadProgress.delete(clientMessageId)) {
    if (state.conversationView === "active") renderConversations();
  }
}

function updateMediaUploadProgressDom(clientMessageId) {
  const messagesEl = $("messages");
  if (!messagesEl || !clientMessageId) return;
  const tracked = state.mediaUploadProgress.get(clientMessageId);
  if (!tracked) return;
  const escapedId = CSS.escape(clientMessageId);
  const percent = Math.max(0, Math.min(99, Number(tracked.percent || 0)));
  const dashRatio = tracked.indeterminate && percent === 0 ? 0.25 : Math.max(0.03, percent / 100);
  const offset = (MEDIA_UPLOAD_RING_CIRCUMFERENCE * (1 - dashRatio)).toFixed(2);
  const percentText = tracked.phase === "failed"
    ? "!"
    : tracked.phase === "preparing" || (tracked.indeterminate && percent === 0)
      ? "..."
      : `${percent}%`;
  const card = messagesEl.querySelector(`[data-upload-card-for="${escapedId}"]`);
  if (card) {
    card.dataset.phase = tracked.phase;
    card.dataset.indeterminate = String(Boolean(tracked.indeterminate || tracked.phase === "preparing"));
    const fill = card.querySelector(".media-upload-ring-fill");
    if (fill) fill.setAttribute("stroke-dashoffset", offset);
    const pctEl = card.querySelector(".media-upload-percent");
    if (pctEl) pctEl.textContent = percentText;
    const pillEl = card.querySelector(".media-upload-pill, .media-upload-inline-sub");
    if (pillEl) pillEl.textContent = tracked.label;
  }
  const footerIndicator = messagesEl.querySelector(`[data-upload-footer-for="${escapedId}"]`);
  if (footerIndicator) {
    const activeUpload = ["preparing", "uploading", "finalizing", "sending"].includes(tracked.phase);
    footerIndicator.classList.toggle("uploading-state", activeUpload);
    const footerText = tracked.phase === "preparing"
      ? "Preparing upload..."
      : tracked.phase === "uploading"
        ? `Uploading ${percent}%`
        : tracked.phase === "finalizing"
          ? "Finalizing upload..."
          : tracked.phase === "sending"
            ? "Sending message..."
            : tracked.label;
    footerIndicator.title = footerText;
    const labelEl = footerIndicator.querySelector(".pending-label");
    if (labelEl) labelEl.textContent = footerText;
  }
}

function renderMediaUploadRingSvg(uploadState) {
  const dashRatio = uploadState.indeterminate && uploadState.percent === 0
    ? 0.25
    : Math.max(0.03, uploadState.percent / 100);
  const dashOffset = (MEDIA_UPLOAD_RING_CIRCUMFERENCE * (1 - dashRatio)).toFixed(2);
  return `
    <div class="media-upload-ring-wrap">
      <svg class="media-upload-ring" viewBox="0 0 44 44" aria-hidden="true">
        <circle class="media-upload-ring-track" cx="22" cy="22" r="19"></circle>
        <circle class="media-upload-ring-fill" cx="22" cy="22" r="19" stroke-dasharray="${MEDIA_UPLOAD_RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${dashOffset}"></circle>
      </svg>
      <span class="media-upload-percent">${escapeHtml(uploadState.percentText)}</span>
    </div>`;
}

function renderMediaUploadOverlay(uploadState) {
  if (!uploadState) return "";
  const attr = uploadState.key ? ` data-upload-card-for="${escapeHtml(uploadState.key)}"` : "";
  return `
    <div class="media-upload-overlay"${attr} data-phase="${escapeHtml(uploadState.phase)}" data-indeterminate="${String(Boolean(uploadState.indeterminate))}">
      ${renderMediaUploadRingSvg(uploadState)}
      <span class="media-upload-pill">${escapeHtml(uploadState.label)}</span>
    </div>`;
}

function renderMediaUploadInline(uploadState, title) {
  if (!uploadState) return "";
  const attr = uploadState.key ? ` data-upload-card-for="${escapeHtml(uploadState.key)}"` : "";
  return `
    <div class="media-upload-inline"${attr} data-phase="${escapeHtml(uploadState.phase)}" data-indeterminate="${String(Boolean(uploadState.indeterminate))}">
      ${renderMediaUploadRingSvg(uploadState)}
      <div class="media-upload-inline-meta">
        <span class="media-upload-inline-title">${escapeHtml(title || "Attachment")}</span>
        <span class="media-upload-inline-sub">${escapeHtml(uploadState.label)}</span>
      </div>
    </div>`;
}

function uploadMediaWithProgress(blob, fileName, { onStateChange } = {}) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    let uploadBytesCompleted = false;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      xhr.open("POST", "/api/upload", true);
      xhr.timeout = 120000;
      if (state.token) xhr.setRequestHeader("Authorization", `Bearer ${state.token}`);
      if (state.privacyToken) xhr.setRequestHeader("X-Privacy-Token", state.privacyToken);

      onStateChange?.({ phase: "preparing", percent: 0, indeterminate: true, label: "Preparing..." });

      xhr.upload.onprogress = (event) => {
        if (uploadBytesCompleted) return;
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
          onStateChange?.({
            phase: "uploading",
            percent: pct,
            indeterminate: false,
            label: `Uploading ${pct}%`
          });
        } else {
          onStateChange?.({
            phase: "uploading",
            percent: 0,
            indeterminate: true,
            label: "Uploading..."
          });
        }
      };

      xhr.upload.onload = () => {
        uploadBytesCompleted = true;
        onStateChange?.({
          phase: "finalizing",
          percent: 99,
          indeterminate: true,
          label: "Upload complete · Finalizing..."
        });
      };

      xhr.onload = () => {
        let data = {};
        try {
          data = JSON.parse(xhr.responseText || "{}");
        } catch {}
        if (xhr.status >= 200 && xhr.status < 300 && data.media) {
          onStateChange?.({
            phase: "sending",
            percent: 99,
            indeterminate: true,
            label: "Upload complete · Sending..."
          });
          finish({ ok: true, media: data.media });
          return;
        }
        const retryable = xhr.status === 0 || xhr.status >= 500 || xhr.status === 429 || xhr.status === 423;
        finish({
          ok: false,
          retryable,
          status: xhr.status,
          error: data.error || `Upload failed (${xhr.status || "error"}).`
        });
      };

      xhr.onerror = () => {
        finish({ ok: false, retryable: true, offline: true, error: "Network error during upload" });
      };
      xhr.ontimeout = () => {
        finish({ ok: false, retryable: true, timedOut: true, error: "Upload timed out" });
      };
      xhr.onabort = () => {
        finish({ ok: false, retryable: true, aborted: true, error: "Upload interrupted" });
      };

      const form = new FormData();
      form.append("file", blob, fileName || "attachment");
      xhr.send(form);
    } catch (error) {
      finish({ ok: false, retryable: true, offline: true, error: error?.message || "Upload failed" });
    }
  });
}

function renderMedia(media, message = null) {
  if (!media) return "";
  const previewUrl = media.url || (media.pendingMediaId ? offlineMediaPreviewUrls.get(media.pendingMediaId) : "") || "";
  const meta = media.size ? `<small>${escapeHtml(formatFileSize(media.size))}</small>` : "";
  const uploadState = message ? getMediaUploadDisplayState(message) : null;
  if (!previewUrl) {
    if (uploadState) {
      return `
        <div class="media-card">
          ${renderMediaUploadInline(uploadState, media.originalName || "Attachment")}
          ${meta}
        </div>
      `;
    }
    return `
      <div class="media-card">
        <span>${escapeHtml(media.originalName || "Queued attachment (waiting for network)")}</span>
        ${meta}
      </div>
    `;
  }
  if (media.kind === "image") {
    const viewerMsgIdAttr = message?.id ? ` data-image-viewer-message="${escapeHtml(message.id)}"` : "";
    return `
      <div class="media-card image-card">
        <div class="media-visual-wrap">
          <img class="message-image" src="${previewUrl}" alt="${escapeHtml(media.originalName || "Image")}" draggable="false"${viewerMsgIdAttr}>
          ${renderMediaUploadOverlay(uploadState)}
        </div>
        ${media.url ? `<a href="${media.url}" download="${escapeHtml(media.originalName)}">${escapeHtml(media.originalName || "Image")}</a>` : `<small>${escapeHtml(media.originalName || "Image")}</small>`}
        ${meta}
      </div>
    `;
  }
  if (media.kind === "audio" || media.kind === "voice") {
    const mimeType = escapeHtml(mediaSourceMimeType(media, "audio"));
    return `
      <div class="media-card">
        ${uploadState ? renderMediaUploadInline(uploadState, media.originalName || (media.kind === "voice" ? "Voice message" : "Audio")) : ""}
        <audio controls preload="metadata"><source src="${previewUrl}" type="${mimeType}"></audio>
        ${media.url ? `<a href="${media.url}" download="${escapeHtml(media.originalName)}">${escapeHtml(media.originalName)}</a>` : `<small>${escapeHtml(media.originalName || "Audio")}</small>`}
        ${meta}
      </div>
    `;
  }
  if (media.kind === "video") {
    const mimeType = escapeHtml(mediaSourceMimeType(media, "video"));
    return `
      <div class="media-card">
        <div class="media-visual-wrap">
          <video class="message-video" controls preload="metadata"><source src="${previewUrl}" type="${mimeType}"></video>
          ${renderMediaUploadOverlay(uploadState)}
        </div>
        ${media.url ? `<a href="${media.url}" download="${escapeHtml(media.originalName)}">${escapeHtml(media.originalName)}</a>` : `<small>${escapeHtml(media.originalName || "Video")}</small>`}
        ${meta}
      </div>
    `;
  }
  if (uploadState) {
    return `
      <div class="media-card">
        ${renderMediaUploadInline(uploadState, media.originalName || "Document")}
        ${meta}
      </div>
    `;
  }
  if (!media.url) {
    return `<div class="media-card"><span>${escapeHtml(media.originalName || "Queued file")}</span>${meta}</div>`;
  }
  return `<a class="document-link" href="${media.url}" target="_blank" rel="noopener">${escapeHtml(media.originalName)}</a>`;
}

function clearPendingShareState() {
  const previewUrl = state.pendingShare?.previewUrl;
  if (previewUrl) {
    try {
      URL.revokeObjectURL(previewUrl);
    } catch {}
  }
  state.pendingShare = null;
}

function showShareModal() {
  if (!state.pendingShare) return;
  state.shareRecipients.clear();
  $("shareMessage").textContent = "";
  $("shareSearchInput").value = "";
  $("sharePreview").innerHTML = renderSharePreview();
  $("shareModal").classList.remove("hidden");
  renderShareRecipients();
  if (!state.conversations.length && state.token) {
    loadConversations().then(() => {
      if (!$("shareModal").classList.contains("hidden") && !$("shareSearchInput").value.trim()) {
        renderShareRecipients();
      }
    }).catch(() => {});
  }
}

function renderSharePreview() {
  const item = state.pendingShare;
  const text = item.text ? `<p>${escapeHtml(item.text)}</p>` : "";
  const localCards = (item.localFiles || []).map((entry) => {
    const mediaTag = entry.kind === "video" && item.previewUrl
      ? `<video class="share-preview-media" src="${item.previewUrl}" controls playsinline muted preload="metadata"></video>`
      : entry.kind === "image" && item.previewUrl
        ? `<img class="share-preview-media" src="${item.previewUrl}" alt="${escapeHtml(entry.originalName || "Shared image")}">`
        : "";
    return `
      <div class="share-file">
        ${mediaTag}
        <strong>${escapeHtml(entry.originalName || "Shared media")}</strong>
        <span>${escapeHtml(entry.kind || "file")}${entry.size ? ` · ${formatFileSize(entry.size)}` : ""}</span>
      </div>
    `;
  }).join("");
  const files = (item.media || []).map((media) => {
    const mediaTag = media.kind === "video" && media.url
      ? `<video class="share-preview-media" src="${media.url}" controls playsinline muted preload="metadata"></video>`
      : media.kind === "image" && media.url
        ? `<img class="share-preview-media" src="${media.url}" alt="${escapeHtml(media.originalName || "Shared image")}">`
        : "";
    return `
      <div class="share-file">
        ${mediaTag}
        <strong>${escapeHtml(media.originalName || "Shared file")}</strong>
        <span>${escapeHtml(media.kind || "file")}${media.size ? ` · ${formatFileSize(media.size)}` : ""}</span>
      </div>
    `;
  }).join("");
  const allFiles = `${localCards}${files}`;
  return `${text}${allFiles || (!text ? "<p>No preview available.</p>" : "")}`;
}

function renderShareRecipients(extraUsers = []) {
  const rows = [];
  for (const conversation of state.conversations) {
    if (conversation.groupId) {
      rows.push({
        key: `conv:${conversation.id}`,
        label: conversation.title || "Group",
        sub: "Group chat",
        value: { conversationId: conversation.id }
      });
      continue;
    }
    const other = getOtherMember(conversation);
    if (!other) continue;
    rows.push({
      key: `user:${other.id}`,
      label: contactDisplayName(other),
      sub: other.userId || other.mobile,
      value: { conversationId: conversation.id, userId: other.id }
    });
  }
  for (const user of extraUsers) {
    if (user.id === state.user.id) continue;
    if (rows.some((row) => row.key === `user:${user.id}`)) continue;
    rows.push({
      key: `user:${user.id}`,
      label: user.displayName,
      sub: user.userId || user.mobile,
      value: { userId: user.id }
    });
  }
  const uniqueRows = Array.from(new Map(rows.map((row) => [row.key, row])).values());
  $("shareRecipients").innerHTML = uniqueRows.map((row) => `
    <label class="share-recipient">
      <input type="checkbox" data-share-key="${escapeHtml(row.key)}" ${state.shareRecipients.has(row.key) ? "checked" : ""}>
      <span>
        <strong>${escapeHtml(row.label)}</strong>
        <small>${escapeHtml(row.sub || "")}</small>
      </span>
    </label>
  `).join("") || "<p>Search a user to send.</p>";
  $("shareRecipients").querySelectorAll("[data-share-key]").forEach((input) => {
    const row = uniqueRows.find((item) => item.key === input.dataset.shareKey);
    input.addEventListener("change", () => {
      if (input.checked) state.shareRecipients.set(row.key, row.value);
      else state.shareRecipients.delete(row.key);
    });
  });
}

async function sendPendingShare() {
  if (!state.pendingShare) return;
  const recipients = Array.from(state.shareRecipients.values());
  if (!recipients.length) {
    $("shareMessage").textContent = "Select at least one user.";
    return;
  }
  $("sendShareBtn").disabled = true;
  $("shareMessage").textContent = state.pendingShare.localFiles?.length ? "Uploading media..." : "";
  try {
    const resolvedMedia = [...(state.pendingShare.media || [])];
    const offlineFallbackFiles = [];

    for (const entry of state.pendingShare.localFiles || []) {
      if (navigator.onLine === false) {
        offlineFallbackFiles.push(entry.file);
        continue;
      }
      try {
        const form = new FormData();
        form.append("file", entry.file);
        const uploadResponse = await fetch("/api/upload", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${state.token}`,
            ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {})
          },
          body: form
        });
        const uploadData = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok || !uploadData.media) {
          throw new Error(uploadData.error || "Upload failed.");
        }
        resolvedMedia.push(uploadData.media);
      } catch (uploadError) {
        if (navigator.onLine === false || uploadError.name === "TypeError") {
          offlineFallbackFiles.push(entry.file);
        } else {
          throw uploadError;
        }
      }
    }

    let firstConversationId = null;
    for (const recipient of recipients) {
      let conversationId = recipient.conversationId;
      if (!conversationId) {
        const { conversation } = await api("/api/conversations", { method: "POST", body: JSON.stringify({ userId: recipient.userId }) });
        conversationId = conversation.id;
      }
      if (!firstConversationId) firstConversationId = conversationId;
      if (state.pendingShare.text) {
        queueMessageForDelivery({ conversationId, text: state.pendingShare.text }, { optimistic: false });
      }
      for (const media of resolvedMedia) {
        queueMessageForDelivery({ conversationId, media }, { optimistic: false });
      }
      for (const file of offlineFallbackFiles) {
        await uploadMediaToConversation(file, conversationId);
      }
    }
    if (state.pendingShare.id) {
      await api(`/api/shared/${encodeURIComponent(state.pendingShare.id)}`, { method: "DELETE" });
    }
    clearPendingShareState();
    $("shareModal").classList.add("hidden");
    await loadConversations();
    if (firstConversationId) {
      if (state.mainTab !== "chats") {
        await setMainTab("chats");
      }
      await openConversationById(firstConversationId);
    }
  } catch (error) {
    $("shareMessage").textContent = error.message;
  } finally {
    $("sendShareBtn").disabled = false;
  }
}

function tickLabel(message) {
  if (message.pending) return "single";
  const participantIds = Array.isArray(state.activeConversation?.participants)
    ? state.activeConversation.participants
    : (state.activeConversation?.members || []).map((member) => member?.id || member).filter(Boolean);
  const others = participantIds.filter((id) => id !== state.user?.id);
  if (!others.length) return "single";
  if (others.every((id) => message.readBy?.includes(id))) return "blue";
  if (message.deliveryStatusVersion === 1 && others.every((id) => message.deliveredTo?.includes(id))) return "double";
  return "single";
}

function saveOfflineOutbox() {
  localStorage.setItem("offlineOutbox", JSON.stringify(state.offlineOutbox));
  updateNetworkStatusBanner();
}

const offlineMediaPreviewUrls = new Map();

function inferOfflineMediaKind(file) {
  const mime = String(file?.type || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  return "file";
}

function openOfflineMediaDb() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("metagramOfflineMedia", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

async function saveOfflineMediaRecord(id, file) {
  const db = await openOfflineMediaDb();
  const record = {
    id,
    blob: file,
    name: file.name || "attachment",
    type: file.type || "application/octet-stream",
    size: Number(file.size || 0),
    kind: inferOfflineMediaKind(file)
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  if (typeof URL?.createObjectURL === "function") {
    offlineMediaPreviewUrls.set(id, URL.createObjectURL(file));
  }
  return record;
}

async function getOfflineMediaRecord(id) {
  if (!id) return null;
  try {
    const db = await openOfflineMediaDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readonly");
      const req = tx.objectStore("files").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

async function deleteOfflineMediaRecord(id) {
  if (!id) return;
  const preview = offlineMediaPreviewUrls.get(id);
  if (preview) {
    try { URL.revokeObjectURL(preview); } catch {}
    offlineMediaPreviewUrls.delete(id);
  }
  try {
    const db = await openOfflineMediaDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
  }
}

async function rehydrateOfflineMediaPreviews(conversationId) {
  const pendingItems = getPendingOutboxItemsForUser(conversationId).filter((item) => item.pendingMediaId);
  if (!pendingItems.length || typeof URL?.createObjectURL !== "function") return;
  let updated = false;
  for (const item of pendingItems) {
    if (!offlineMediaPreviewUrls.has(item.pendingMediaId)) {
      const record = await getOfflineMediaRecord(item.pendingMediaId);
      if (record?.blob) {
        offlineMediaPreviewUrls.set(item.pendingMediaId, URL.createObjectURL(record.blob));
        updated = true;
      }
    }
  }
  if (updated && state.activeConversation?.id === conversationId) {
    renderMessages({ preserveScroll: true });
  }
}

function getPendingOutboxItemsForUser(conversationId = null) {
  const userId = state.user?.id;
  return state.offlineOutbox.filter((item) => (
    (!item.senderId || !userId || item.senderId === userId)
    && (!conversationId || item.conversationId === conversationId)
  ));
}

function outboxItemToLocalMessage(item) {
  const senderId = item.senderId || state.user?.id;
  return {
    id: item.localId || `pending-${item.clientMessageId}`,
    clientMessageId: item.clientMessageId,
    conversationId: item.conversationId,
    senderId,
    text: String(item.text || "").trim(),
    media: item.media || null,
    createdAt: item.queuedAt || new Date().toISOString(),
    deliveredTo: [],
    readBy: senderId ? [senderId] : [],
    replyTo: item.replyToSnapshot || null,
    reactions: {},
    deletedFor: [],
    pending: true
  };
}

function mergeOutboxIntoMessages(conversationId, messages = []) {
  const base = Array.isArray(messages) ? messages.slice() : [];
  const pendingItems = getPendingOutboxItemsForUser(conversationId);
  if (!pendingItems.length) return base;
  const knownClientIds = new Set(base.map((msg) => msg.clientMessageId).filter(Boolean));
  for (const item of pendingItems) {
    if (item.clientMessageId && knownClientIds.has(item.clientMessageId)) continue;
    base.push(outboxItemToLocalMessage(item));
    if (item.clientMessageId) knownClientIds.add(item.clientMessageId);
  }
  base.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  return base;
}

function mergeOutboxIntoConversations(conversations = []) {
  const list = Array.isArray(conversations) ? conversations.map((c) => ({ ...c })) : [];
  const pendingItems = getPendingOutboxItemsForUser();
  if (!pendingItems.length) return list;
  const byConversation = new Map();
  for (const item of pendingItems) {
    const arr = byConversation.get(item.conversationId) || [];
    arr.push(item);
    byConversation.set(item.conversationId, arr);
  }
  for (const conv of list) {
    if (conv.locked) continue;
    const queued = byConversation.get(conv.id);
    if (!queued?.length) continue;
    const latestQueued = outboxItemToLocalMessage(queued[queued.length - 1]);
    const existingTime = new Date(conv.lastMessage?.createdAt || 0).getTime();
    const queuedTime = new Date(latestQueued.createdAt || 0).getTime();
    if (!conv.lastMessage || (conv.lastMessage.clientMessageId !== latestQueued.clientMessageId && queuedTime >= existingTime)) {
      conv.lastMessage = latestQueued;
    }
  }
  return list;
}

function showConnectionRestoredBannerBrief() {
  clearTimeout(state.connectionRestoredTimer);
  state.connectionRestoredUntil = Date.now() + 3000;
  updateNetworkStatusBanner();
  state.connectionRestoredTimer = setTimeout(() => {
    state.connectionRestoredTimer = null;
    state.connectionRestoredUntil = 0;
    updateNetworkStatusBanner();
  }, 3100);
}

function updateNetworkStatusBanner() {
  const pendingCount = state.user ? getPendingOutboxItemsForUser().length : 0;
  const isDeviceOffline = state.deviceOffline || navigator.onLine === false;
  const isServerUnreachable = !isDeviceOffline && (!state.serverReachable || state.networkOnline === false);
  const showRestoredSync = !isDeviceOffline && !isServerUnreachable && (
    pendingCount > 0 || state.outboxFlushing || Date.now() < state.connectionRestoredUntil
  );
  const banners = [$("sidebarNetworkBanner"), $("chatNetworkBanner")].filter(Boolean);
  for (const banner of banners) {
    if (!state.user || (!isDeviceOffline && !isServerUnreachable && !showRestoredSync)) {
      banner.classList.add("hidden");
      banner.classList.remove("offline", "connecting", "syncing");
      banner.textContent = "";
      continue;
    }
    banner.classList.remove("hidden", "offline", "connecting", "syncing");
    if (isDeviceOffline) {
      banner.classList.add("offline");
      banner.textContent = pendingCount > 0
        ? `You're offline. Your saved chats are still available. (${pendingCount} waiting)`
        : "You're offline. Your saved chats are still available.";
    } else if (isServerUnreachable) {
      banner.classList.add("connecting");
      banner.textContent = pendingCount > 0
        ? `Connecting to Metagram... (${pendingCount} pending)`
        : "Connecting to Metagram...";
    } else {
      banner.classList.add("syncing");
      banner.textContent = "Connection restored. Syncing pending messages...";
    }
  }
}

function canMarkActiveConversationRead(conversationId) {
  return state.activeConversation?.id === conversationId
    && state.mainTab === "chats"
    && document.visibilityState === "visible"
    && !$("chatView").classList.contains("hidden")
    && $("chatView").classList.contains("conversation-open")
    && (!privacyEnabled() || Boolean(state.privacyToken));
}

function scheduleActiveConversationRead(conversationId) {
  clearTimeout(state.messageReadTimer);
  state.messageReadTimer = setTimeout(async () => {
    state.messageReadTimer = null;
    if (!canMarkActiveConversationRead(conversationId)) return;
    const lockCode = state.activeConversation.locked ? state.lockedChatCode : "";
    try {
      const { statuses = [] } = await api(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
        method: "POST",
        body: JSON.stringify({ lockCode, viewSessionId: state.activeViewSessionId || "" })
      });
      const statusById = new Map(statuses.map((status) => [status.id, status]));
      if (statusById.size && state.activeConversation?.id === conversationId) {
        state.messages = state.messages.map((message) => (
          statusById.has(message.id) ? { ...message, ...statusById.get(message.id) } : message
        ));
        cacheMessages(conversationId);
        renderMessages({ preserveScroll: true });
      }
      recordViewedAfterViewingMessages(conversationId);
      const conversation = state.conversations.find((item) => item.id === conversationId);
      if (conversation) {
        conversation.unreadCount = 0;
        cacheConversations();
        renderConversations();
      }
    } catch (error) {
      console.error("Could not mark conversation messages as read:", error);
    }
  }, 120);
}

function scheduleConversationRefresh() {
  clearTimeout(state.conversationRefreshTimer);
  state.conversationRefreshTimer = setTimeout(() => {
    state.conversationRefreshTimer = null;
    loadConversations().catch((error) => {
      console.error("Could not refresh conversations:", error);
    });
  }, 200);
}

function applyRealtimeMessage(message) {
  if (!message?.id || !message.conversationId) return;
  if (!message.pending && message.clientMessageId) {
    clearMediaUploadProgress(message.clientMessageId);
    const outboxMatch = state.offlineOutbox.find((item) => item.clientMessageId === message.clientMessageId);
    if (outboxMatch && !outboxMatch.pendingMediaId) {
      removeFromOfflineOutbox(message.clientMessageId);
    }
  }
  const isActiveConversation = state.activeConversation?.id === message.conversationId;
  if (isActiveConversation) {
    const existingIndex = state.messages.findIndex((item) => (
      item.id === message.id
      || (message.clientMessageId && item.clientMessageId === message.clientMessageId)
    ));
    if (existingIndex < 0) state.messages.push(message);
    else state.messages[existingIndex] = message;
    state.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    cacheMessages(message.conversationId);
    renderMessages({ preserveScroll: true });
    recordViewedAfterViewingMessages(message.conversationId);
  } else {
    const conv = state.conversations.find((item) => item.id === message.conversationId);
    if (!conv || (!conv.locked && !isAfterViewingConversation(conv))) {
      const cached = loadCachedMessages(message.conversationId);
      const idx = cached.findIndex((item) => (
        item.id === message.id
        || (message.clientMessageId && item.clientMessageId === message.clientMessageId)
      ));
      if (idx < 0) cached.push(message);
      else cached[idx] = message;
      cached.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      cacheMessages(message.conversationId, cached);
    }
  }

  const conversation = state.conversations.find((item) => item.id === message.conversationId);
  if (!conversation) {
    const isHidden = (state.user?.hiddenConversationIds || []).includes(message.conversationId)
      || state.hiddenConversations.some((item) => item.id === message.conversationId);
    if (isHidden) {
      const hiddenConv = state.hiddenConversations.find((item) => item.id === message.conversationId);
      if (hiddenConv) {
        hiddenConv.lastMessage = message;
        if ($("searchResults")?.querySelector(".hidden-vault-title")) {
          $("searchResults").innerHTML = renderHiddenVault(state.hiddenConversations);
        }
      }
      return;
    }
    scheduleConversationRefresh();
    return;
  }
  const isNewConversationMessage = conversation.lastMessage?.id !== message.id;
  conversation.lastMessage = message;
  if (isActiveConversation) state.activeConversation.lastMessage = message;
  if (
    message.senderId !== state.user.id
    && isNewConversationMessage
    && !canMarkActiveConversationRead(message.conversationId)
  ) {
    conversation.unreadCount = Number(conversation.unreadCount || 0) + 1;
  }
  cacheConversations();
  renderConversations();
}

function updateCachedConversationPreview(conversationId, message) {
  const conversation = state.conversations.find((item) => item.id === conversationId);
  if (!conversation) return;
  conversation.lastMessage = message;
  cacheConversations();
  renderConversations();
}

function buildReplySnapshot(replyToId) {
  if (!replyToId) return null;
  const replyTo = state.messages.find((message) => message.id === replyToId);
  if (!replyTo) return null;
  return {
    id: replyTo.id,
    senderId: replyTo.senderId,
    senderName: senderName(replyTo.senderId),
    text: replyTo.text || "",
    mediaName: replyTo.media?.originalName || ""
  };
}

function addLocalOutgoingMessage({ conversationId, text, media, replyToId, replyToSnapshot, clientMessageId, localId, queuedAt }) {
  const message = {
    id: localId || `pending-${clientMessageId}`,
    clientMessageId,
    conversationId,
    senderId: state.user.id,
    text: String(text || "").trim(),
    media: media || null,
    createdAt: queuedAt || new Date().toISOString(),
    deliveredTo: [],
    readBy: [state.user.id],
    replyTo: replyToSnapshot || buildReplySnapshot(replyToId),
    reactions: {},
    deletedFor: [],
    pending: true
  };
  state.messages.push(message);
  cacheMessages(conversationId);
  updateCachedConversationPreview(conversationId, message);
  renderMessages({ preserveScroll: false });
  return message;
}

function queueMessageForDelivery(payload, { optimistic = true } = {}) {
  const clientMessageId = payload.clientMessageId
    || window.crypto?.randomUUID?.()
    || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const queuedAt = payload.queuedAt || new Date().toISOString();
  const replyToSnapshot = payload.replyToSnapshot || buildReplySnapshot(payload.replyToId);
  const localId = payload.localId || `pending-${clientMessageId}`;
  const queuedMessage = {
    ...payload,
    clientMessageId,
    localId,
    senderId: state.user?.id || payload.senderId || "",
    replyToSnapshot,
    queuedAt
  };
  if (!String(queuedMessage.text || "").trim() && !queuedMessage.media && !queuedMessage.pendingMediaId) return;
  if (!state.offlineOutbox.some((item) => item.clientMessageId === clientMessageId)) {
    state.offlineOutbox.push(queuedMessage);
    saveOfflineOutbox();
  }
  if (optimistic && state.activeConversation?.id === queuedMessage.conversationId) {
    addLocalOutgoingMessage(queuedMessage);
  }
  if (navigator.onLine !== false && state.networkOnline !== false) {
    flushOfflineOutbox().catch(() => {});
  } else {
    updateNetworkStatusBanner();
  }
}

function removeFromOfflineOutbox(clientMessageId) {
  state.offlineOutbox = state.offlineOutbox.filter((item) => item.clientMessageId !== clientMessageId);
  saveOfflineOutbox();
}

function markOutgoingMessageFailed(clientMessageId, errorText = "") {
  const message = state.messages.find((item) => item.clientMessageId === clientMessageId || item.id === clientMessageId);
  if (!message) return;
  if (message.media) {
    setMediaUploadProgress(clientMessageId, {
      phase: "failed",
      percent: 0,
      indeterminate: false,
      label: errorText ? `Failed: ${errorText}` : "Upload failed · Tap Retry"
    });
  }
  message.pending = false;
  message.deliveryFailed = true;
  cacheMessages(message.conversationId);
  renderMessages({ preserveScroll: true });
}

function retryFailedMessage(idOrClientMessageId) {
  const msg = state.messages.find((item) => item.clientMessageId === idOrClientMessageId || item.id === idOrClientMessageId);
  if (!msg) return;
  const clientId = msg.clientMessageId || window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  msg.clientMessageId = clientId;
  msg.deliveryFailed = false;
  msg.pending = true;
  if (msg.media) {
    const initialPhase = msg.media?.url
      ? "sending"
      : (navigator.onLine === false ? "waiting" : "preparing");
    setMediaUploadProgress(clientId, {
      phase: initialPhase,
      percent: initialPhase === "sending" ? 99 : 0,
      indeterminate: initialPhase !== "waiting",
      label: initialPhase === "sending"
        ? "Sending message..."
        : initialPhase === "waiting"
          ? "Waiting for internet connection"
          : "Preparing..."
    });
  }
  cacheMessages(msg.conversationId);
  renderMessages({ preserveScroll: true });
  queueMessageForDelivery({
    conversationId: msg.conversationId,
    text: msg.text || "",
    media: msg.media?.url ? msg.media : (msg.media?.pendingMediaId ? msg.media : null),
    pendingMediaId: msg.media?.pendingMediaId || null,
    replyToId: msg.replyTo?.id || null,
    replyToSnapshot: msg.replyTo || null,
    clientMessageId: clientId,
    localId: msg.id
  }, { optimistic: false });
}

function scheduleOutboxRetry() {
  if (state.outboxRetryTimer) return;
  if (navigator.onLine === false) {
    updateNetworkStatusBanner();
    return;
  }
  const delay = Math.min(15000, 1500 * Math.pow(1.6, Math.min(state.outboxRetryAttempt, 5)));
  state.outboxRetryAttempt += 1;
  state.outboxRetryTimer = setTimeout(() => {
    state.outboxRetryTimer = null;
    flushOfflineOutbox().catch((error) => {
      console.error("Could not retry queued messages:", error);
    });
  }, delay);
}

async function deliverSingleQueuedMessage(payload) {
  const isConversationVisibleOpen = state.activeConversation?.id === payload.conversationId
    && state.mainTab === "chats"
    && $("chatView").classList.contains("conversation-open")
    && !$("chatView").classList.contains("hidden");
  const sendPayload = {
    conversationId: payload.conversationId,
    text: payload.text || "",
    media: payload.media?.url ? payload.media : null,
    replyToId: payload.replyToId || null,
    clientMessageId: payload.clientMessageId,
    viewSessionId: isConversationVisibleOpen ? (state.activeViewSessionId || "") : ""
  };
  const cleanupMediaId = payload.pendingMediaId || payload.media?.pendingMediaId || payload.uploadedMediaId || "";
  if (cleanupMediaId) {
    payload.uploadedMediaId = cleanupMediaId;
  }

  if (payload.pendingMediaId && !sendPayload.media) {
    const record = await getOfflineMediaRecord(payload.pendingMediaId);
    if (!record?.blob) {
      return { ok: false, retryable: false, error: "Offline attachment is no longer available." };
    }
    const uploadResult = await uploadMediaWithProgress(record.blob, record.name || "attachment", {
      onStateChange: (progressState) => {
        setMediaUploadProgress(payload.clientMessageId, progressState);
      }
    });
    if (!uploadResult?.ok || !uploadResult.media) {
      if (uploadResult?.retryable) {
        setMediaUploadProgress(payload.clientMessageId, {
          phase: "waiting",
          percent: 0,
          indeterminate: false,
          label: navigator.onLine === false ? "Waiting for internet connection" : "Connection interrupted · Retrying..."
        });
      }
      return {
        ok: false,
        retryable: Boolean(uploadResult?.retryable),
        offline: Boolean(uploadResult?.offline),
        status: uploadResult?.status,
        error: uploadResult?.error || "Upload failed."
      };
    }
    sendPayload.media = uploadResult.media;
    payload.media = {
      ...uploadResult.media,
      pendingMediaId: cleanupMediaId
    };
    payload.uploadedMediaId = cleanupMediaId;
    delete payload.pendingMediaId;
    saveOfflineOutbox();
    const localMsg = state.messages.find((item) => item.clientMessageId === payload.clientMessageId);
    if (localMsg) {
      localMsg.media = payload.media;
      cacheMessages(localMsg.conversationId);
    }
  } else if (sendPayload.media) {
    setMediaUploadProgress(payload.clientMessageId, {
      phase: "sending",
      percent: 99,
      indeterminate: true,
      label: "Sending message..."
    });
  }

  const socket = state.socket;
  if (socket?.connected) {
    const socketResult = await new Promise((resolve) => {
      socket.timeout(8000).emit("message:send", sendPayload, (timeoutError, result) => {
        if (timeoutError) {
          resolve({ ok: false, retryable: true, timedOut: true });
          return;
        }
        resolve(result || { ok: false, retryable: true });
      });
    });
    if (socketResult?.ok || socketResult?.retryable === false) {
      return socketResult;
    }
  }

  if (navigator.onLine === false) {
    if (sendPayload.media) {
      setMediaUploadProgress(payload.clientMessageId, {
        phase: "waiting",
        percent: 99,
        indeterminate: false,
        label: "Upload complete · Waiting for internet..."
      });
    }
    return { ok: false, retryable: true, offline: true };
  }

  try {
    const restResult = await api(`/api/conversations/${encodeURIComponent(sendPayload.conversationId)}/messages`, {
      method: "POST",
      timeoutMs: 10000,
      body: JSON.stringify({
        text: sendPayload.text,
        media: sendPayload.media,
        replyToId: sendPayload.replyToId,
        clientMessageId: sendPayload.clientMessageId,
        viewSessionId: sendPayload.viewSessionId
      })
    });
    markBackendReachable();
    return { ok: true, message: restResult.message };
  } catch (error) {
    if (error.offline || error.status >= 500 || error.status === 429 || error.status === 423) {
      if (error.offline || error.status >= 500) markBackendUnreachable();
      if (sendPayload.media) {
        setMediaUploadProgress(payload.clientMessageId, {
          phase: "waiting",
          percent: 99,
          indeterminate: false,
          label: "Waiting to send message..."
        });
      }
      return { ok: false, retryable: true, error: error.message, status: error.status };
    }
    return { ok: false, retryable: false, error: error.message || "Message could not be sent." };
  }
}

function sendTextMessage(conversationId, text, replyToId = null) {
  const normalizedText = text.trim();
  if (!normalizedText) return;
  queueMessageForDelivery({ conversationId, text: normalizedText, replyToId });
}

async function flushOfflineOutbox({ force = false } = {}) {
  if (!state.token || !state.user) return;
  const pending = getPendingOutboxItemsForUser();
  if (!pending.length) {
    updateNetworkStatusBanner();
    return;
  }
  if (!force && (navigator.onLine === false || state.deviceOffline)) {
    state.deviceOffline = navigator.onLine === false;
    state.networkOnline = false;
    state.serverReachable = false;
    updateNetworkStatusBanner();
    return;
  }
  if (state.outboxFlushing) {
    state.outboxNeedsReflush = true;
    return state.outboxFlushPromise;
  }
  state.outboxFlushing = true;
  clearTimeout(state.outboxRetryTimer);
  state.outboxRetryTimer = null;
  updateNetworkStatusBanner();

  state.outboxFlushPromise = (async () => {
    try {
      if (privacyEnabled() && !state.privacyToken) {
        const refreshed = await refreshPrivacyTokenFromCachedPin();
        if (!refreshed) {
          if (navigator.onLine !== false) scheduleOutboxRetry();
          return;
        }
      }
      if (!state.socket?.connected && navigator.onLine !== false) {
        connectSocket();
      }
      for (const payload of getPendingOutboxItemsForUser()) {
        if (!state.token || !state.user) break;
        payload.clientMessageId ||= window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        if (state.outboxInFlight.has(payload.clientMessageId)) continue;
        state.outboxInFlight.add(payload.clientMessageId);
        let result;
        try {
          result = await deliverSingleQueuedMessage(payload);
        } finally {
          state.outboxInFlight.delete(payload.clientMessageId);
        }

        if (result?.ok) {
          state.outboxRetryAttempt = 0;
          const cleanupMediaId = payload.uploadedMediaId || payload.pendingMediaId || payload.media?.pendingMediaId;
          clearMediaUploadProgress(payload.clientMessageId);
          removeFromOfflineOutbox(payload.clientMessageId);
          if (cleanupMediaId) {
            deleteOfflineMediaRecord(cleanupMediaId).catch(() => {});
          }
          if (result.message) applyRealtimeMessage(result.message);
          if (getPendingOutboxItemsForUser().length === 0) {
            showConnectionRestoredBannerBrief();
          }
          continue;
        }

        if (result?.retryable === false) {
          removeFromOfflineOutbox(payload.clientMessageId);
          markOutgoingMessageFailed(payload.clientMessageId, result.error || "");
          showAppMessage("Message not sent", result.error || "Please check the chat and try again.")
            .catch((error) => console.error("Could not display message delivery error:", error));
          continue;
        }

        if (result?.status === 423 && privacyEnabled()) {
          state.privacyToken = null;
          sessionStorage.removeItem("privacyToken");
          await refreshPrivacyTokenFromCachedPin();
        }
        scheduleOutboxRetry();
        break;
      }
    } finally {
      state.outboxFlushing = false;
      state.outboxFlushPromise = null;
      updateNetworkStatusBanner();
      if (state.outboxNeedsReflush) {
        state.outboxNeedsReflush = false;
        flushOfflineOutbox().catch(() => {});
      }
    }
  })();
  return state.outboxFlushPromise;
}

function notifyNewMessage(message) {
  if (!state.user || message.senderId === state.user.id) return;
  if (state.user.notificationEnabled === false) return;
  const conversation = state.conversations.find((item) => item.id === message.conversationId);
  const isHidden = Boolean(conversation?.hidden)
    || (state.user?.hiddenConversationIds || []).includes(message.conversationId)
    || state.hiddenConversations.some((item) => item.id === message.conversationId);
  if (isHidden) return;
  if (conversation?.muteForever || (conversation?.muteUntil && new Date(conversation.muteUntil).getTime() > Date.now())) return;
  const isCalculatorVisible = !$("calculatorPrivacyView")?.classList.contains("hidden");
  const isChatVisible = !$("chatView")?.classList.contains("hidden");
  const isConversationVisible = isChatVisible && ($("chatView")?.classList.contains("conversation-open") || window.innerWidth > 900);
  const isViewingThisConversation = document.visibilityState === "visible"
    && !isCalculatorVisible
    && isConversationVisible
    && state.activeConversation?.id === message.conversationId;
  if (!isAndroidNativeApp() && document.visibilityState === "visible" && !isCalculatorVisible && !state.call.active) {
    try {
      navigator.vibrate?.(80);
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        if (!state.notificationAudioContext || state.notificationAudioContext.state === "closed") {
          state.notificationAudioContext = new AudioContextClass();
        }
        const context = state.notificationAudioContext;
        if (context.state === "suspended") context.resume().catch(() => {});
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.connect(gain);
        gain.connect(context.destination);
        gain.gain.value = 0.04;
        oscillator.frequency.value = 680;
        oscillator.start();
        oscillator.stop(context.currentTime + 0.08);
      }
    } catch {}
  }
  if (isViewingThisConversation) return;

  const isAdmin = message.senderId === "admin";
  const groupName = conversation?.group?.name || "";
  const senderName = isAdmin
    ? "Metagram Admin"
    : message.senderName
      || (conversation?.groupId ? conversation?.group?.members?.find((member) => member.id === message.senderId)?.displayName : conversation?.peer?.displayName)
      || conversation?.peer?.userId
      || "New message";
  const title = isAdmin
    ? "Metagram Admin"
    : conversation?.groupId && groupName
      ? `${senderName} · ${groupName}`
      : senderName;
  const body = message.text || message.media?.originalName || "You have a new message";

  if (isAndroidNativeApp()) {
    notifyAndroidPushBridge({
      type: "show_message_notification",
      pushType: isAdmin ? "admin" : conversation?.groupId ? "group" : "message",
      conversationId: message.conversationId || "",
      messageId: message.id || "",
      senderId: message.senderId || "",
      senderName,
      groupName,
      title,
      body,
      timestamp: Date.parse(message.createdAt || "") || Date.now()
    });
    return;
  }

  if (document.visibilityState === "visible" || !("Notification" in window) || Notification.permission !== "granted") return;
  const notification = new Notification(title || "New message", {
    body,
    tag: message.conversationId
  });
  notification.onclick = () => {
    window.focus();
    openConversationById(message.conversationId);
    notification.close();
  };
}

async function requestNotificationPermission() {
  if (state.user?.notificationEnabled === false) return;
  if (isAndroidNativeApp()) {
    syncNotificationPreferencesToNative({ requestPermission: true });
    return;
  }
  if (!("Notification" in window) || Notification.permission !== "default") return;
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      await ensurePushSubscription();
    }
  } catch {
    // ignore
  }
}

async function openConversationById(conversationId, messageId = null, knownConversation = null) {
  let conversation = knownConversation?.id === conversationId
    ? knownConversation
    : state.conversations.find((item) => item.id === conversationId);
  if (!conversation) {
    state.conversationView = "active";
    await loadConversations();
    conversation = state.conversations.find((item) => item.id === conversationId);
  }
  if (!conversation) {
    state.conversationView = "archived";
    await loadConversations();
    conversation = state.conversations.find((item) => item.id === conversationId);
  }
  if (!conversation) return;
  if (conversation.locked) {
    const code = await promptForLockPin("view");
    if (!code) return;
    try {
      await api("/api/lock-pin/verify", {
        method: "POST",
        body: JSON.stringify({ code })
      });
    } catch (error) {
      if (error.offline) {
        await showAppMessage("Offline", "Connect to the internet to unlock a locked chat.");
        return;
      }
      if (error.status === 403) {
        await showAppMessage("Incorrect PIN", "That PIN did not match. The chat is still locked.");
        return;
      }
      throw error;
    }
    state.lockedChatCode = code;
  } else {
    state.lockedChatCode = "";
  }
  if (state.activeConversation?.id && state.activeConversation.id !== conversationId) {
    saveMessageDraft(state.activeConversation.id, $("messageInput")?.value || "");
    const prevConversationId = state.activeConversation.id;
    recordViewedAfterViewingMessages(prevConversationId);
    const snapshot = {
      conversation: state.activeConversation,
      messages: [...state.messages],
      viewSessionId: state.activeViewSessionId,
      messageIds: [...state.viewedAfterViewingIds]
    };
    clearTimeout(state.messageReadTimer);
    state.messageReadTimer = null;
    flushAfterViewingMessages(prevConversationId, snapshot).catch(() => {});
  }
  state.mainTab = "chats";
  $("chatView").classList.remove("section-mode");
  $("sectionPanel").classList.add("hidden");
  document.querySelectorAll("[data-main-tab]").forEach((button) => {
    const active = button.dataset.mainTab === "chats";
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  state.activeConversation = conversation;
  state.activeViewSessionId = createViewSessionId();
  state.viewedAfterViewingIds.clear();
  state.selectionMode = false;
  state.selectedMessageIds.clear();
  $("chatView").classList.add("conversation-open");
  syncActiveConversationToAndroid(conversationId);
  clearReplyComposer();
  if (state.socket?.connected) state.socket.emit("conversation:join", { conversationId });
  renderHeader();
  renderConversations();
  const initialCached = conversation.locked || (navigator.onLine && isAfterViewingConversation(conversation))
    ? []
    : loadCachedMessages(conversationId);
  state.messages = conversation.locked ? [] : mergeOutboxIntoMessages(conversationId, initialCached);
  if (!conversation.locked) rehydrateOfflineMediaPreviews(conversationId).catch(() => {});
  renderMessages({ preserveScroll: false });
  if ($("messageInput")) $("messageInput").value = getMessageDraft(conversationId);
  await loadMessages(conversationId);
  if (messageId) {
    const element = $("messages").querySelector(`[data-message="${CSS.escape(messageId)}"]`);
    element?.scrollIntoView({ block: "center" });
    element?.classList.add("current-hit");
  }
}

async function searchUsers() {
  const q = $("searchInput").value.trim();
  const requestId = ++state.searchRequestId;
  $("searchResults").setAttribute("aria-busy", q.length >= 2 ? "true" : "false");
  document.querySelector(".sidebar")?.classList.toggle("searching", q.length >= 2);
  if (q.length < 2) {
    $("searchResults").innerHTML = "";
    $("searchResults").setAttribute("aria-busy", "false");
    state.hiddenConversations = [];
    state.searchConversationMap.clear();
    return;
  }
  $("searchResults").innerHTML = `<p class="search-feedback">Searching contacts, chats, and messages...</p>`;
  const url = `/api/search?q=${encodeURIComponent(q)}`;
  const results = await api(url);
  if (requestId !== state.searchRequestId) return;
  if (results.hiddenUnlocked) {
    state.searchConversationMap.clear();
    state.hiddenConversations = results.hiddenConversations;
    $("searchResults").innerHTML = renderHiddenVault(results.hiddenConversations);
    $("searchResults").setAttribute("aria-busy", "false");
    return;
  }
  state.searchConversationMap = new Map();
  [...results.conversations, ...results.messages.map((item) => item.conversation)].forEach((conversation) => {
    if (conversation?.id) state.searchConversationMap.set(conversation.id, conversation);
  });
  $("searchResults").innerHTML = renderSearchResults(results, q);
  $("searchResults").setAttribute("aria-busy", "false");
}

async function openNewChatModal() {
  const requestId = ++state.newChatSearchRequestId;
  $("newChatModal").classList.remove("hidden");
  $("newChatSearchInput").value = "";
  $("newChatMessage").textContent = "";
  $("deviceContactsBtn").classList.toggle("hidden", typeof navigator.contacts?.select !== "function"
    && typeof window.AndroidContacts?.postMessage !== "function");
  $("newChatContacts").innerHTML = `<p class="search-feedback">Loading your contacts...</p>`;
  $("newChatSearchInput").focus();
  try {
    const { conversations } = await api("/api/conversations");
    state.newChatContacts = [...new Map(conversations
      .filter((conversation) => !conversation.groupId && !conversation.hidden && !conversation.locked)
      .map((conversation) => getOtherMember(conversation))
      .filter(Boolean)
      .map((user) => [user.id, user])).values()]
      .sort((a, b) => String(a.displayName).localeCompare(String(b.displayName)));
    if (requestId === state.newChatSearchRequestId && !$("newChatSearchInput").value.trim()) {
      renderNewChatContacts(state.newChatContacts, "contacts");
    }
  } catch (error) {
    $("newChatMessage").textContent = error.message;
    $("newChatContacts").innerHTML = "";
  }
}

function renderNewChatContacts(users, view) {
  if (!users.length) {
    $("newChatContacts").innerHTML = `<p class="search-feedback">${view === "contacts"
      ? "No contacts yet. Search by name, user ID, or mobile to start a chat."
      : "No matching contacts found."}</p>`;
    return;
  }
  const sectionTitle = view === "contacts" ? "Your contacts" : view === "matches" ? "On Metagram" : "Search results";
  $("newChatContacts").innerHTML = `<div class="new-chat-section-title">${sectionTitle}</div>${users.map((user) => `
    <button class="search-result new-chat-contact" data-new-chat-user="${escapeHtml(user.id)}" type="button">
      <span class="avatar">${avatarMarkup(user, user.displayName)}</span>
      <span><strong>${escapeHtml(user.displayName)}</strong><small>${user.matchedContactName ? `Saved as ${escapeHtml(user.matchedContactName)} · ` : ""}${escapeHtml(user.userId)} · ${escapeHtml(user.mobile)}${user.hidden ? " · Hidden chat" : ""}</small></span>
      <svg class="new-chat-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"></path></svg>
    </button>`).join("")}`;
}

async function matchDeviceContacts() {
  const nativeContacts = window.AndroidContacts;
  if (typeof nativeContacts?.postMessage === "function") {
    $("newChatMessage").textContent = "";
    nativeContacts.onmessage = (event) => {
      let result;
      try {
        result = JSON.parse(event.data);
      } catch {
        $("newChatMessage").textContent = "Could not read the selected contacts.";
        return;
      }
      if (result.type === "picked") {
        matchSelectedDeviceContacts(result.contacts || []).catch((error) => {
          $("newChatMessage").textContent = error.message;
        });
      } else if (result.type === "error") {
        $("newChatMessage").textContent = result.message || "Could not access device contacts.";
      }
    };
    nativeContacts.postMessage("pick-contacts");
    return;
  }
  if (typeof navigator.contacts?.select !== "function") {
    $("newChatMessage").textContent = "This browser cannot open device contacts. Search by email, name, user ID, or mobile instead.";
    return;
  }
  $("newChatMessage").textContent = "";
  try {
    const contacts = await navigator.contacts.select(["name", "email"], { multiple: true });
    await matchSelectedDeviceContacts(contacts.map((contact) => ({
      name: Array.isArray(contact.name) ? contact.name[0] : contact.name || "",
      emails: Array.isArray(contact.email) ? contact.email : contact.email ? [contact.email] : []
    })));
  } catch (error) {
    if (error.name === "AbortError") return;
    $("newChatMessage").textContent = error.message;
  }
}

async function matchSelectedDeviceContacts(contacts) {
  const selected = contacts.map((contact) => ({
    name: Array.isArray(contact.name) ? contact.name[0] : contact.name || "",
    emails: Array.isArray(contact.emails) ? contact.emails : Array.isArray(contact.email) ? contact.email : contact.email ? [contact.email] : []
  })).filter((contact) => contact.emails.length);
  if (!selected.length) {
    $("newChatMessage").textContent = "The selected contacts do not have email addresses.";
    return;
  }
  $("newChatMessage").textContent = "";
  $("newChatContacts").innerHTML = `<p class="search-feedback">Matching selected email contacts...</p>`;
  const matchedUsers = new Map();
  for (let offset = 0; offset < selected.length; offset += 200) {
    const { users } = await api("/api/users/match-contacts", {
      method: "POST",
      body: JSON.stringify({ contacts: selected.slice(offset, offset + 200) })
    });
    users.forEach((user) => matchedUsers.set(user.id, user));
  }
  const users = [...matchedUsers.values()];
  renderNewChatContacts(users, "matches");
  if (!users.length) {
    $("newChatMessage").textContent = "No selected contact emails match a Metagram account yet. You can still search by email or username.";
  }
}

async function searchNewChatContacts() {
  const q = $("newChatSearchInput").value.trim();
  const requestId = ++state.newChatSearchRequestId;
  $("newChatMessage").textContent = "";
  if (!q) {
    renderNewChatContacts(state.newChatContacts, "contacts");
    return;
  }
  if (q.length < 2) {
    $("newChatContacts").innerHTML = `<p class="search-feedback">Enter at least 2 characters to search all users.</p>`;
    return;
  }
  $("newChatContacts").innerHTML = `<p class="search-feedback">Searching contacts...</p>`;
  try {
    const { users } = await api(`/api/users/search?q=${encodeURIComponent(q)}`);
    if (requestId !== state.newChatSearchRequestId) return;
    renderNewChatContacts(users, "search");
  } catch (error) {
    if (requestId !== state.newChatSearchRequestId) return;
    $("newChatMessage").textContent = error.message;
    $("newChatContacts").innerHTML = "";
  }
}

async function startConversationWithUser(userId) {
  const { conversation } = await api("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ userId })
  });
  state.conversationView = "active";
  if (!conversation.hidden && !conversation.archived && !conversation.locked) {
    const index = state.conversations.findIndex((item) => item.id === conversation.id);
    if (index >= 0) state.conversations[index] = conversation;
    else state.conversations.unshift(conversation);
    cacheConversations();
    renderConversations();
  }
  $("newChatModal").classList.add("hidden");
  await openConversationById(conversation.id, null, conversation);
}

function renderSearchResults({ users, conversations, messages }, query) {
  const sections = [];
  if (users.length) {
    sections.push(`<div class="search-result-section"><h2>Contacts</h2>${users.map((user) => `
      <button class="search-result" ${user.hidden ? `data-hidden-user="${escapeHtml(user.id)}"` : `data-user="${escapeHtml(user.id)}"`} type="button">
        <span class="avatar">${avatarMarkup(user, user.displayName)}</span>
        <span><strong>${escapeHtml(user.displayName)}</strong><small>${escapeHtml(user.userId)} · ${escapeHtml(user.mobile)}${user.hidden ? " · Hidden chat (secret required)" : ""}</small></span>
      </button>`).join("")}</div>`);
  }
  if (conversations.length) {
    sections.push(`<div class="search-result-section"><h2>Chats</h2>${conversations.map((conversation) => {
      const other = getOtherMember(conversation);
      const title = conversation.group?.name || contactDisplayName(other);
      const last = conversation.lastMessage?.media
        ? `[${conversation.lastMessage.media.kind}]`
        : conversation.lastMessage?.text || "No messages yet";
      return `<button class="search-result" data-search-conversation="${escapeHtml(conversation.id)}" type="button">
        <span class="avatar">${avatarMarkup(other, title)}</span>
        <span><strong>${escapeHtml(title)}${conversation.hidden ? " · Hidden" : ""}</strong><small>${escapeHtml(last)}</small></span>
      </button>`;
    }).join("")}</div>`);
  }
  if (messages.length) {
    sections.push(`<div class="search-result-section"><h2>Messages</h2>${messages.map((item) => {
      const conversation = item.conversation;
      const other = getOtherMember(conversation);
      const title = conversation.group?.name || contactDisplayName(other);
      return `<button class="search-result message-search-result" data-search-message="${escapeHtml(item.id)}" data-search-conversation="${escapeHtml(item.conversationId)}" type="button">
        <span class="avatar">${avatarMarkup(other, title)}</span>
        <span><strong>${escapeHtml(title)} · ${escapeHtml(item.senderName)}</strong><small>${highlightSearchText(item.text, query)}</small></span>
      </button>`;
    }).join("")}</div>`);
  }
  return sections.join("") || `<p class="search-feedback">No contacts, chats, or messages found.</p>`;
}

async function openHiddenSearchResult(userId) {
  const code = await showAppInputDialog({
    title: "Unlock hidden chat",
    message: "Enter your hidden chat secret to open this conversation.",
    label: "Secret code",
    inputType: "password",
    minLength: 4,
    errorMessage: "Secret code must be at least 4 characters."
  });
  if (!code) return;
  const { conversations } = await api(`/api/conversations/hidden?code=${encodeURIComponent(code)}`);
  const conversation = conversations.find((item) => getOtherMember(item)?.id === userId);
  if (!conversation) {
    await showAppMessage("Hidden chat unavailable", "No hidden conversation was found for this user.");
    return;
  }
  await openConversationById(conversation.id, null, conversation);
  clearSidebarSearch();
}

function clearSidebarSearch() {
  clearTimeout(state.searchTimer);
  state.searchRequestId += 1;
  $("searchInput").value = "";
  $("searchResults").innerHTML = "";
  $("searchResults").setAttribute("aria-busy", "false");
  document.querySelector(".sidebar")?.classList.remove("searching");
  state.hiddenConversations = [];
  state.searchConversationMap.clear();
}

function renderHiddenVault(conversations) {
  return `
      <div class="hidden-vault-title">
        <strong>Hidden chats unlocked</strong>
        <small>${conversations.length} hidden chat${conversations.length === 1 ? "" : "s"}</small>
      </div>
      <div class="hidden-code-change">
        <input id="oldHiddenCodeInput" type="password" autocomplete="current-password" placeholder="Old secret code">
        <input id="newHiddenCodeInput" type="password" autocomplete="new-password" placeholder="New secret code">
        <button class="text-button" data-change-hidden-code type="button">Change code</button>
        <button class="text-button" data-recover-hidden-secret type="button">Forgot secret code?</button>
        <small id="hiddenCodeMessage"></small>
      </div>
      ${conversations.map((conversation) => {
        const other = getOtherMember(conversation);
        const title = contactDisplayName(other);
        const last = conversation.lastMessage?.media ? `[${conversation.lastMessage.media.kind}]` : conversation.lastMessage?.text || "No messages yet";
        return `
          <button class="search-result hidden-result" data-hidden-conversation="${conversation.id}" type="button">
            <span class="avatar">${avatarMarkup(other, title)}</span>
            <span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(last)}</small></span>
          </button>`;
      }).join("") || `<p class="hidden-vault-empty">No hidden chats yet.</p>`}
    `;
}

async function requestHiddenChatSecret(secretExists) {
  return showAppInputDialog({
    title: secretExists ? "Enter hidden chat secret" : "Create hidden chat secret",
    message: secretExists
      ? "Enter your current secret code to hide this chat."
      : "Choose a secret code. Enter it in the search bar later to open hidden chats.",
    label: "Secret code",
    inputType: "password",
    minLength: 4,
    errorMessage: "Secret code must be at least 4 characters."
  });
}

async function recoverHiddenChatSecret() {
  const { email } = await api("/api/me/hidden-secret/recovery/request", {
    method: "POST",
    body: JSON.stringify({})
  });
  const code = await showAppInputDialog({
    title: "Enter email recovery code",
    message: `A 6-digit code was sent to ${email}.`,
    label: "Email code",
    inputType: "text",
    minLength: 6,
    errorMessage: "Enter the 6-digit code from your email."
  });
  if (!code) return;
  const newSecret = await showAppInputDialog({
    title: "Create a new hidden chat secret",
    message: "Use this new secret in the search bar to open hidden chats.",
    label: "New secret code",
    inputType: "password",
    minLength: 4,
    errorMessage: "Secret code must be at least 4 characters."
  });
  if (!newSecret) return;
  const result = await api("/api/me/hidden-secret/recovery/verify", {
    method: "POST",
    body: JSON.stringify({ code, newSecret })
  });
  state.user = result.user;
  if (state.activeConversation?.hidden) {
    state.activeConversation = null;
    state.lockedChatCode = "";
    state.messages = [];
    renderHeader();
    renderMessages();
    $("chatView").classList.remove("conversation-open");
  }
  clearSidebarSearch();
  await loadConversations();
  await showAppMessage(
    "Hidden chat secret updated",
    result.chatsDeleted
      ? "Your hidden chat messages were deleted from your account according to the recovery policy."
      : "Your hidden chats are still available with the new secret code."
  );
}

async function sendMediaFile(file) {
  if (state.activeConversation?.blockedByMe || state.activeConversation?.blockedMe) throw new Error("Unblock this user before sending media.");
  const conversationId = state.activeConversation.id;
  const replyToId = state.replyToMessageId;
  clearReplyComposer();
  return uploadMediaToConversation(file, conversationId, "", replyToId);
}

async function uploadMediaToConversation(file, conversationId, text = "", replyToId = null) {
  const clientMessageId = window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const pendingMediaId = clientMessageId;
  const isOffline = navigator.onLine === false || state.deviceOffline;
  setMediaUploadProgress(clientMessageId, {
    phase: isOffline ? "waiting" : "preparing",
    percent: 0,
    indeterminate: !isOffline,
    label: isOffline ? "Waiting for internet connection" : "Preparing..."
  });
  let record;
  try {
    record = await saveOfflineMediaRecord(pendingMediaId, file);
  } catch (error) {
    clearMediaUploadProgress(clientMessageId);
    throw error;
  }
  const pendingMedia = {
    kind: record.kind,
    originalName: record.name,
    mimeType: record.type,
    size: record.size,
    pendingMediaId,
    pendingUpload: true
  };
  queueMessageForDelivery({
    conversationId,
    pendingMediaId,
    uploadedMediaId: pendingMediaId,
    clientMessageId,
    media: pendingMedia,
    text,
    replyToId
  });
  return pendingMedia;
}

async function uploadCallRecording(file, conversationId, callType = "voice") {
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const sha256 = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  const form = new FormData();
  form.append("file", file);
  form.append("conversationId", conversationId);
  form.append("callType", callType);
  form.append("recordingForUserId", state.user?.id || "");
  const response = await fetch("/api/call-recordings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${state.token}`,
      ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {}),
      "X-Recording-Sha256": sha256
    },
    body: form
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Call recording upload failed.");
  return data.recording;
}

function formatRecordingDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function updateRecordingIndicator(type) {
  const elapsedSeconds = Math.floor((Date.now() - state.recordingStartedAt) / 1000);
  const label = type === "video" ? "Video recording" : "Voice recording";
  const audioStatus = type === "video" && state.videoAudioPaused ? " • Audio paused" : "";
  const paused = type === "voice" && state.recorder?.state === "paused";
  const pauseStatus = paused ? " • Paused" : "";
  $("recordingIndicatorText").textContent = `${label} • ${formatRecordingDuration(elapsedSeconds)}${type === "video" ? " / 01:00" : ""}${audioStatus}${pauseStatus}`;
  if (type === "video") $("videoRecordStatus").textContent = `Recording • ${formatRecordingDuration(elapsedSeconds)} / 01:00${audioStatus}`;
  if (type === "voice") $("voiceRecordStatus").textContent = `${paused ? "Paused" : "Recording"} • ${formatRecordingDuration(elapsedSeconds)}`;
}

function startRecordingIndicator(type) {
  stopRecordingIndicator();
  state.recordingStartedAt = Date.now();
  $("recordingIndicator").classList.remove("hidden");
  $("recordingIndicator").dataset.type = type;
  updateRecordingIndicator(type);
  state.recordingIndicatorTimer = setInterval(() => updateRecordingIndicator(type), 1000);
}

function stopRecordingIndicator() {
  clearInterval(state.recordingIndicatorTimer);
  state.recordingIndicatorTimer = null;
  state.recordingStartedAt = 0;
  $("recordingIndicator").classList.add("hidden");
  delete $("recordingIndicator").dataset.type;
}

function setVideoRecordingAudioPaused(paused) {
  const audioTrack = state.videoAudioStream?.getAudioTracks().find((track) => track.readyState === "live");
  if (!audioTrack) throw new Error("Microphone is not available for this recording.");
  state.videoAudioPaused = paused;
  audioTrack.enabled = !paused;
  const button = $("toggleVideoAudioBtn");
  button.textContent = paused ? "Resume audio" : "Pause audio";
  button.title = paused ? "Resume microphone audio" : "Pause microphone audio";
  button.setAttribute("aria-label", button.title);
  button.setAttribute("aria-pressed", String(paused));
  updateRecordingIndicator("video");
}

function createRecordingFile(chunks, recorder, kind) {
  const mimeType = recorder.mimeType || chunks.find((chunk) => chunk.type)?.type || "";
  const normalizedMimeType = mimeType.split(";")[0].toLowerCase();
  const extensions = kind === "video"
    ? { "video/webm": ".webm", "video/mp4": ".mp4", "video/quicktime": ".mov", "video/ogg": ".ogv" }
    : { "audio/webm": ".weba", "audio/mp4": ".m4a", "audio/ogg": ".ogg", "audio/aac": ".aac", "audio/wav": ".wav" };
  if (!extensions[normalizedMimeType]) {
    throw new Error(`This browser recorded an unsupported ${kind} format${mimeType ? ` (${mimeType})` : ""}.`);
  }
  const blob = new Blob(chunks, { type: mimeType });
  if (!blob.size) throw new Error(`No ${kind} data was captured. Please try recording again.`);
  return new File([blob], `${kind}-${Date.now()}${extensions[normalizedMimeType]}`, { type: mimeType });
}

function mediaSourceMimeType(media, kind) {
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

function openVoiceRecordingPreview() {
  if (state.recorder?.state === "recording" || state.recorder?.state === "paused") return;
  $("voiceRecordStatus").textContent = "Ready to record. Tap Start when you are ready.";
  $("startVoiceRecordBtn").classList.remove("hidden");
  $("startVoiceRecordBtn").disabled = false;
  $("toggleVoicePauseBtn").classList.add("hidden");
  $("stopVoiceRecordBtn").classList.add("hidden");
  $("voicePreviewModal").classList.remove("hidden");
}

async function startVoiceRecording() {
  if (state.recorder?.state === "recording" || state.recorder?.state === "paused") return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Voice recording is not supported in this browser.");
  $("startVoiceRecordBtn").disabled = true;
  state.audioRecordingCancelled = false;
  const requestId = ++state.audioRecordingRequestId;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (requestId !== state.audioRecordingRequestId || state.audioRecordingCancelled) {
    stream.getTracks().forEach((track) => track.stop());
    $("startVoiceRecordBtn").disabled = false;
    return;
  }
  state.audioStream = stream;
  state.audioChunks = [];
  const audioTypes = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];
  const mimeType = audioTypes.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  state.recorder = recorder;
  recorder.ondataavailable = (event) => {
    if (event.data.size) state.audioChunks.push(event.data);
  };
  recorder.onstop = async () => {
    const chunks = state.audioChunks;
    state.audioChunks = [];
    const cancelled = state.audioRecordingCancelled;
    state.audioRecordingCancelled = false;
    $("voiceBtn").classList.remove("recording");
    $("voiceBtn").setAttribute("aria-pressed", "false");
    $("voiceBtn").setAttribute("aria-label", "Record voice");
    $("voiceBtn").title = "Record voice";
    stopRecordingIndicator();
    stream.getTracks().forEach((track) => track.stop());
    state.audioStream = null;
    $("voicePreviewModal").classList.add("hidden");
    $("startVoiceRecordBtn").disabled = false;
    $("toggleVoicePauseBtn").classList.add("hidden");
    $("toggleVoicePauseBtn").textContent = "Pause";
    $("toggleVoicePauseBtn").setAttribute("aria-label", "Pause voice recording");
    $("toggleVoicePauseBtn").setAttribute("aria-pressed", "false");
    $("stopVoiceRecordBtn").classList.add("hidden");
    if (state.recorder === recorder) state.recorder = null;
    if (!state.call.active) notifyAndroidPushBridge({ type: "audio_idle" });
    if (cancelled) return;
    try {
      await sendMediaFile(createRecordingFile(chunks, recorder, "audio"));
      setUploadStatus("");
    } catch (error) {
      setUploadStatus("");
      alert(error.message);
    }
  };
  try {
    recorder.start();
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    state.recorder = null;
    throw error;
  }
  $("startVoiceRecordBtn").classList.add("hidden");
  $("toggleVoicePauseBtn").classList.remove("hidden");
  $("stopVoiceRecordBtn").classList.remove("hidden");
  $("voiceBtn").classList.add("recording");
  $("voiceBtn").setAttribute("aria-pressed", "true");
  $("voiceBtn").setAttribute("aria-label", "Stop voice recording");
  $("voiceBtn").title = "Stop voice recording";
  startRecordingIndicator("voice");
}

function toggleVoiceRecordingPause() {
  const recorder = state.recorder;
  if (!recorder || !["recording", "paused"].includes(recorder.state)) return;
  if (recorder.state === "recording") {
    recorder.pause();
    $("toggleVoicePauseBtn").textContent = "Resume";
    $("toggleVoicePauseBtn").setAttribute("aria-label", "Resume voice recording");
    $("toggleVoicePauseBtn").setAttribute("aria-pressed", "true");
  } else {
    recorder.resume();
    $("toggleVoicePauseBtn").textContent = "Pause";
    $("toggleVoicePauseBtn").setAttribute("aria-label", "Pause voice recording");
    $("toggleVoicePauseBtn").setAttribute("aria-pressed", "false");
  }
  updateRecordingIndicator("voice");
}

function cancelVoiceRecording() {
  state.audioRecordingCancelled = true;
  state.audioRecordingRequestId += 1;
  const recorder = state.recorder;
  if (recorder?.state === "recording" || recorder?.state === "paused") {
    recorder.stop();
    return;
  }
  $("startVoiceRecordBtn").disabled = false;
  $("voicePreviewModal").classList.add("hidden");
}

async function openVideoRecordingPreview() {
  if (state.videoRecorder?.state === "recording") {
    state.videoRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera recording is not supported in this browser.");
  if (!window.MediaRecorder) throw new Error("Video recording is not supported in this browser.");
  $("videoCameraSelect").value = "environment";
  state.videoCameraFacingMode = "environment";
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: state.videoCameraFacingMode } }
  });
  state.videoStream = stream;
  const actualFacingMode = stream.getVideoTracks()[0]?.getSettings().facingMode;
  if (actualFacingMode === "user" || actualFacingMode === "environment") {
    state.videoCameraFacingMode = actualFacingMode;
    $("videoCameraSelect").value = actualFacingMode;
  }
  $("videoRecordPreview").srcObject = stream;
  $("videoPreviewModal").classList.remove("hidden");
  $("videoRecordStatus").textContent = "Set your camera, then tap Start recording.";
  $("startVideoRecordBtn").classList.remove("hidden");
  $("stopVideoRecordBtn").classList.add("hidden");
  $("startVideoRecordBtn").disabled = false;
}

async function startVideoRecording() {
  if (!state.videoStream?.getVideoTracks().some((track) => track.readyState === "live")) {
    throw new Error("Camera preview is not ready. Please choose a camera again.");
  }
  $("startVideoRecordBtn").disabled = true;
  state.videoAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const audioTrack = state.videoAudioStream.getAudioTracks().find((track) => track.readyState === "live");
  if (!audioTrack) {
    state.videoAudioStream.getTracks().forEach((track) => track.stop());
    state.videoAudioStream = null;
    throw new Error("No active microphone was found. Check microphone permission and try again.");
  }
  audioTrack.enabled = true;
  state.videoAudioPaused = false;
  state.videoChunks = [];
  state.videoRecordingCancelled = false;
  const video = $("videoRecordPreview");
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Video recording is not supported in this browser.");
  state.videoCanvas = canvas;
  state.videoCanvasStream = canvas.captureStream(24);
  const recordingStream = new MediaStream([
    ...state.videoCanvasStream.getVideoTracks(),
    audioTrack
  ]);
  const drawPreviewFrame = () => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const width = video.videoWidth * scale;
      const height = video.videoHeight * scale;
      context.fillStyle = "#000";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }
    state.videoCanvasAnimation = requestAnimationFrame(drawPreviewFrame);
  };
  drawPreviewFrame();
  const supportedTypes = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4"
  ];
  const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(recordingStream, mimeType ? { mimeType } : undefined);
  if (!recordingStream.getAudioTracks().some((track) => track.enabled && track.readyState === "live")) {
    throw new Error("Microphone audio could not be added to the video recording.");
  }
  state.videoRecorder = recorder;
  recorder.ondataavailable = (event) => {
    if (event.data.size) state.videoChunks.push(event.data);
  };
  recorder.onstop = async () => {
    const chunks = state.videoChunks;
    state.videoChunks = [];
    const cancelled = state.videoRecordingCancelled;
    state.videoRecordingCancelled = false;
    clearTimeout(state.videoTimer);
    state.videoTimer = null;
    $("videoRecordBtn").classList.remove("recording");
    $("videoRecordBtn").setAttribute("aria-pressed", "false");
    $("videoRecordBtn").setAttribute("aria-label", "Record video");
    $("videoRecordBtn").title = "Record video";
    stopRecordingIndicator();
    $("recordingIndicator").classList.add("hidden");
    $("startVideoRecordBtn").disabled = false;
    $("startVideoRecordBtn").classList.remove("hidden");
    $("stopVideoRecordBtn").classList.add("hidden");
    $("toggleVideoAudioBtn").classList.add("hidden");
    $("toggleVideoAudioBtn").disabled = false;
    $("toggleVideoAudioBtn").textContent = "Pause audio";
    $("toggleVideoAudioBtn").setAttribute("aria-pressed", "false");
    state.videoAudioPaused = false;
    if (state.videoCanvasAnimation) cancelAnimationFrame(state.videoCanvasAnimation);
    state.videoCanvasAnimation = null;
    state.videoCanvasStream?.getTracks().forEach((track) => track.stop());
    state.videoCanvasStream = null;
    state.videoCanvas = null;
    state.videoAudioStream?.getTracks().forEach((track) => track.stop());
    state.videoAudioStream = null;
    state.videoStream?.getTracks().forEach((track) => track.stop());
    state.videoStream = null;
    $("videoRecordPreview").srcObject = null;
    $("videoPreviewModal").classList.add("hidden");
    if (!state.call.active) notifyAndroidPushBridge({ type: "audio_idle" });
    if (cancelled) {
      setUploadStatus("");
      return;
    }
    try {
      const file = createRecordingFile(chunks, recorder, "video");
      await sendMediaFile(file);
      setUploadStatus("");
    } catch (error) {
      setUploadStatus("");
      alert(error.message);
    }
  };
  state.videoRecorder.start();
  $("startVideoRecordBtn").classList.add("hidden");
  $("stopVideoRecordBtn").classList.remove("hidden");
  $("toggleVideoAudioBtn").classList.remove("hidden");
  $("toggleVideoAudioBtn").disabled = false;
  $("toggleVideoAudioBtn").textContent = "Pause audio";
  $("toggleVideoAudioBtn").setAttribute("aria-label", "Pause microphone audio");
  $("toggleVideoAudioBtn").title = "Pause microphone audio";
  $("toggleVideoAudioBtn").setAttribute("aria-pressed", "false");
  $("videoRecordBtn").classList.add("recording");
  $("videoRecordBtn").setAttribute("aria-pressed", "true");
  $("videoRecordBtn").setAttribute("aria-label", "Stop video recording");
  $("videoRecordBtn").title = "Stop video recording";
  startRecordingIndicator("video");
  setUploadStatus("Recording video... max 1 minute.");
  state.videoTimer = setTimeout(() => {
    if (state.videoRecorder?.state === "recording") state.videoRecorder.stop();
  }, 60 * 1000);
}

async function changeVideoRecordingCamera() {
  const facingMode = $("videoCameraSelect").value || "environment";
  if (facingMode === state.videoCameraFacingMode && state.videoStream) return;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facingMode } }
  });
  const previousStream = state.videoStream;
  state.videoStream = stream;
  const actualFacingMode = stream.getVideoTracks()[0]?.getSettings().facingMode;
  state.videoCameraFacingMode = actualFacingMode === "user" || actualFacingMode === "environment" ? actualFacingMode : facingMode;
  $("videoCameraSelect").value = state.videoCameraFacingMode;
  $("videoRecordPreview").srcObject = stream;
  previousStream?.getTracks().forEach((track) => track.stop());
}

function cancelVideoRecording() {
  if (state.videoRecorder?.state === "recording") {
    state.videoRecordingCancelled = true;
    state.videoRecorder.stop();
    return;
  }
  clearTimeout(state.videoTimer);
  state.videoTimer = null;
  state.videoChunks = [];
  if (state.videoCanvasAnimation) cancelAnimationFrame(state.videoCanvasAnimation);
  state.videoCanvasAnimation = null;
  state.videoCanvasStream?.getTracks().forEach((track) => track.stop());
  state.videoCanvasStream = null;
  state.videoAudioStream?.getTracks().forEach((track) => track.stop());
  state.videoAudioStream = null;
  state.videoStream?.getTracks().forEach((track) => track.stop());
  state.videoStream = null;
  state.videoRecordingCancelled = false;
  $("videoRecordPreview").srcObject = null;
  $("videoPreviewModal").classList.add("hidden");
  $("startVideoRecordBtn").classList.remove("hidden");
  $("startVideoRecordBtn").disabled = false;
  $("stopVideoRecordBtn").classList.add("hidden");
  $("toggleVideoAudioBtn").classList.add("hidden");
  $("toggleVideoAudioBtn").disabled = false;
  $("toggleVideoAudioBtn").textContent = "Pause audio";
  $("toggleVideoAudioBtn").setAttribute("aria-pressed", "false");
  state.videoAudioPaused = false;
  $("videoRecordStatus").textContent = "Set your camera, then tap Start recording.";
  $("videoRecordBtn").classList.remove("recording");
  $("videoRecordBtn").setAttribute("aria-pressed", "false");
  $("videoRecordBtn").setAttribute("aria-label", "Record video");
  $("videoRecordBtn").title = "Record video";
  stopRecordingIndicator();
  setUploadStatus("");
}

function directPeer(conversation = state.activeConversation) {
  if (!conversation || conversation.groupId) return null;
  return getOtherMember(conversation);
}

async function persistCallHistory(call, status, durationSeconds = 0) {
  if (!call?.conversationId || !call.peerId) return;
  call.historyState ||= { id: call.historyId || null, promise: Promise.resolve() };
  const historyState = call.historyState;
  historyState.promise = historyState.promise.then(async () => {
    const { call: savedCall } = await api("/api/calls", {
      method: "POST",
      body: JSON.stringify({
        id: historyState.id,
        conversationId: call.conversationId,
        peerId: call.peerId,
        type: call.type,
        direction: call.direction,
        status,
        durationSeconds
      })
    });
    historyState.id = savedCall.id;
    call.historyId = savedCall.id;
    if (state.mainTab === "calls") await loadCallHistory();
  }).catch((error) => {
    console.error("Could not save call history:", error);
    if (state.mainTab === "calls") $("sectionPanelSubtitle").textContent = `Call history could not be saved: ${error.message}`;
  });
  return historyState.promise;
}

function callMediaConstraints(type = state.call.type) {
  const wantsVideo = type === "video";
  return {
    audio: {
      echoCancellation: { ideal: true },
      noiseSuppression: { ideal: true },
      autoGainControl: { ideal: true },
      channelCount: 1,
      sampleRate: { ideal: 48000 },
      latency: { ideal: 0.02 }
    },
    video: wantsVideo ? {
      facingMode: $("cameraSelect")?.value || state.cameraFacingMode || "user",
      width: { ideal: 640, max: 960 },
      height: { ideal: 360, max: 540 },
      frameRate: { ideal: 24, max: 24 }
    } : false
  };
}

function getCallIceServers() {
  return Array.isArray(state.iceServers) && state.iceServers.length
    ? state.iceServers
    : [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun3.l.google.com:19302" }
      ];
}

function updateCallAudioControlsUi() {
  const muteBtn = $("toggleMuteCallBtn");
  if (muteBtn) {
    const muted = Boolean(state.call.muted);
    muteBtn.classList.toggle("active", muted);
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.title = muted ? "Unmute microphone" : "Mute microphone";
    muteBtn.setAttribute("aria-label", muted ? "Unmute microphone" : "Mute microphone");
    const label = muteBtn.querySelector(".wa-call-btn-label");
    if (label) label.textContent = muted ? "Unmute" : "Mute";
  }
  const speakerBtn = $("toggleSpeakerCallBtn");
  if (speakerBtn) {
    const speakerOn = Boolean(state.call.speakerOn);
    speakerBtn.classList.toggle("active", speakerOn);
    speakerBtn.setAttribute("aria-pressed", String(speakerOn));
    speakerBtn.title = speakerOn ? "Speakerphone on" : "Speakerphone off";
    speakerBtn.setAttribute("aria-label", speakerOn ? "Turn speakerphone off" : "Turn speakerphone on");
  }
}

function updateCallCameraControlsUi() {
  const camBtn = $("toggleCameraCallBtn");
  const cameraOff = Boolean(state.call.cameraOff);
  if (camBtn) {
    camBtn.classList.toggle("active", cameraOff);
    camBtn.setAttribute("aria-pressed", String(cameraOff));
    camBtn.title = cameraOff ? "Turn camera on" : "Turn camera off";
    camBtn.setAttribute("aria-label", cameraOff ? "Turn camera on" : "Turn camera off");
    const label = camBtn.querySelector(".wa-call-btn-label");
    if (label) label.textContent = cameraOff ? "Cam off" : "Camera";
  }
  const offBadge = $("localCameraOffBadge");
  if (offBadge) {
    offBadge.classList.toggle("hidden", !(cameraOff && state.call.type === "video"));
  }
}

function syncAndroidCallPiPState() {
  try {
    window.AndroidCallPiP?.setCallState?.(
      Boolean(state.call.active && state.call.type === "video"),
      Boolean(state.call.muted),
      Boolean(state.call.cameraOff)
    );
  } catch {}
}

function toggleCallCamera() {
  if (!state.call.active || state.call.type !== "video") return;
  const nextCameraOff = !state.call.cameraOff;
  state.call.cameraOff = nextCameraOff;
  state.call.localStream?.getVideoTracks().forEach((track) => {
    track.enabled = !nextCameraOff;
  });
  updateCallCameraControlsUi();
  syncAndroidCallPiPState();
}

function toggleCallMute() {
  const nextMuted = !state.call.muted;
  state.call.muted = nextMuted;
  state.call.localStream?.getAudioTracks().forEach((track) => {
    track.enabled = !nextMuted;
  });
  updateCallAudioControlsUi();
  syncAndroidCallPiPState();
}

function toggleCallSpeaker() {
  const nextSpeaker = !state.call.speakerOn;
  state.call.speakerOn = nextSpeaker;
  updateCallAudioControlsUi();
  if (state.call.conversationId) {
    notifyAndroidPushBridge({
      type: "call_audio_route",
      conversationId: state.call.conversationId,
      speaker: nextSpeaker
    });
  }
}

async function ensureCallMedia(type = state.call.type) {
  if (state.call.localStream) return state.call.localStream;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calling is not supported in this browser.");
  const stream = await navigator.mediaDevices.getUserMedia(callMediaConstraints(type));
  stream.getAudioTracks().forEach((track) => {
    if ("contentHint" in track) track.contentHint = "speech";
    track.enabled = !state.call.muted;
  });
  stream.getVideoTracks().forEach((track) => {
    if ("contentHint" in track) track.contentHint = "motion";
    track.enabled = !state.call.cameraOff;
  });
  state.call.localStream = stream;
  $("localVideo").srcObject = stream;
  syncCallUiState();
  return stream;
}

async function switchCallCamera(targetFacingMode = null) {
  if (!state.call.active || state.call.type !== "video" || !state.call.peerConnection) return;
  if (!navigator.mediaDevices?.getUserMedia) return;
  const nextFacingMode = targetFacingMode || ((state.cameraFacingMode || "user") === "user" ? "environment" : "user");
  const previousFacingMode = state.cameraFacingMode || "user";
  const videoSender = state.call.peerConnection.getSenders().find((sender) => sender.track?.kind === "video");
  if (!videoSender) return;
  $("switchCallCameraBtn").disabled = true;
  const currentVideoTracks = state.call.localStream?.getVideoTracks() || [];
  try {
    await videoSender.replaceTrack(null);
    currentVideoTracks.forEach((track) => track.stop());
    const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacingMode }, audio: false });
    const [newVideoTrack] = newStream.getVideoTracks();
    if (!newVideoTrack) throw new Error("Camera not available.");
    newVideoTrack.enabled = !state.call.cameraOff;
    await videoSender.replaceTrack(newVideoTrack);
    const audioTracks = state.call.localStream?.getAudioTracks() || [];
    state.call.localStream = new MediaStream([...audioTracks, newVideoTrack]);
    $("localVideo").srcObject = state.call.localStream;
    state.cameraFacingMode = nextFacingMode;
    $("cameraSelect").value = nextFacingMode;
    localStorage.setItem("cameraFacingMode", nextFacingMode);
  } catch (error) {
    console.warn("Could not switch camera:", error);
    state.cameraFacingMode = previousFacingMode;
    $("cameraSelect").value = previousFacingMode;
    localStorage.setItem("cameraFacingMode", previousFacingMode);
    try {
      const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: previousFacingMode }, audio: false });
      const [fallbackVideoTrack] = fallbackStream.getVideoTracks();
      if (fallbackVideoTrack) {
        fallbackVideoTrack.enabled = !state.call.cameraOff;
        await videoSender.replaceTrack(fallbackVideoTrack);
        const audioTracks = state.call.localStream?.getAudioTracks() || [];
        state.call.localStream = new MediaStream([...audioTracks, fallbackVideoTrack]);
        $("localVideo").srcObject = state.call.localStream;
      }
    } catch (fallbackError) {
      console.warn("Could not restore previous camera:", fallbackError);
    }
  } finally {
    $("switchCallCameraBtn").disabled = false;
    syncCallUiState();
  }
}

function supportedRecordingMime(type) {
  const choices = type === "video"
    ? ["video/webm;codecs=vp8,opus", "video/webm"]
    : ["audio/webm;codecs=opus", "audio/webm"];
  return choices.find((item) => MediaRecorder.isTypeSupported(item)) || "";
}

function mixedCallAudioStream(localStream, remoteStream) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const context = new AudioContextClass();
  state.call.recorderAudioContext = context;
  const destination = context.createMediaStreamDestination();
  [localStream, remoteStream].forEach((stream) => {
    if (!stream?.getAudioTracks().length) return;
    const source = context.createMediaStreamSource(stream);
    source.connect(destination);
  });
  destination.stream.addEventListener("inactive", () => {
    if (state.call.recorderAudioContext === context) state.call.recorderAudioContext = null;
    context.close().catch(() => {});
  }, { once: true });
  return destination.stream;
}

function startCallRecording() {
  if (state.call.recorder || !state.call.localStream || !state.call.remoteStream) return;
  if (!state.call.shouldRecord) {
    return;
  }
  if (!window.MediaRecorder) {
    return;
  }
  try {
    const mixedAudio = mixedCallAudioStream(state.call.localStream, state.call.remoteStream);
    let recordStream = mixedAudio;
    let animationId = null;
    const recorderChunks = [];
    const recordingConversationId = state.call.conversationId;
    const recordingType = state.call.type;

    if (state.call.type === "video") {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const context = canvas.getContext("2d");
      const drawParticipant = (video, x, label) => {
        const width = canvas.width / 2;
        context.fillStyle = "#101817";
        context.fillRect(x, 0, width, canvas.height);
        if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
          const scale = Math.min(width / video.videoWidth, canvas.height / video.videoHeight);
          const scaledWidth = video.videoWidth * scale;
          const scaledHeight = video.videoHeight * scale;
          context.save();
          context.beginPath();
          context.rect(x, 0, width, canvas.height);
          context.clip();
          context.drawImage(
            video,
            x + (width - scaledWidth) / 2,
            (canvas.height - scaledHeight) / 2,
            scaledWidth,
            scaledHeight
          );
          context.restore();
        }
        context.fillStyle = "rgba(10, 15, 24, 0.78)";
        context.fillRect(x + 12, canvas.height - 34, width - 24, 22);
        context.fillStyle = "#ffffff";
        context.font = "600 13px sans-serif";
        context.textBaseline = "middle";
        context.fillText(label, x + 20, canvas.height - 23, width - 40);
      };
      const draw = () => {
        drawParticipant($("localVideo"), 0, "You");
        drawParticipant($("remoteVideo"), canvas.width / 2, "Other participant");
        context.fillStyle = "rgba(255, 255, 255, 0.72)";
        context.fillRect(canvas.width / 2 - 1, 0, 2, canvas.height);
        animationId = requestAnimationFrame(draw);
        state.call.recorderAnimation = animationId;
      };
      draw();
      state.call.recorderCanvas = canvas;
      recordStream = new MediaStream([
        ...canvas.captureStream(15).getVideoTracks(),
        ...mixedAudio.getAudioTracks()
      ]);
    }

    const mimeType = supportedRecordingMime(state.call.type);
    state.call.recorderStream = recordStream;
    state.call.recorder = new MediaRecorder(recordStream, mimeType ? { mimeType } : undefined);
    state.call.recorder.ondataavailable = (event) => {
      if (event.data.size) recorderChunks.push(event.data);
    };
    state.call.recorder.onstop = async () => {
      const chunks = recorderChunks;
      const conversationId = recordingConversationId;
      const type = recordingType;
      if (animationId) cancelAnimationFrame(animationId);
      recordStream.getTracks().forEach((track) => track.stop());
      if (!chunks.length || !conversationId) return;
      const isVideo = type === "video";
      const blob = new Blob(chunks, { type: isVideo ? "video/webm" : "audio/webm" });
      const file = new File([blob], `${type}-call-${Date.now()}.webm`, { type: blob.type });
      try {
        await uploadCallRecording(file, conversationId, type);
      } catch (error) {
        alert(`Call recording upload failed: ${error.message}`);
      }
    };
    state.call.recorder.start(1000);
  } catch (error) {
    console.warn("Call recording could not start:", error);
  }
}

function tuneCallSenders(peerConnection) {
  if (!peerConnection?.getSenders) return;
  for (const sender of peerConnection.getSenders()) {
    if (sender.track?.kind !== "video" || typeof sender.getParameters !== "function") continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings?.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = 450000;
      params.encodings[0].maxFramerate = 24;
      sender.setParameters(params).catch(() => {});
    } catch {
    }
  }
}

function attachRemoteTrackToCall(track, receiver = null) {
  if (!track) return;
  if (receiver) {
    try {
      if ("playoutDelayHint" in receiver) receiver.playoutDelayHint = 0.05;
      if ("jitterBufferTarget" in receiver) receiver.jitterBufferTarget = 50;
    } catch {
    }
  }
  const remoteStream = state.call.remoteStream instanceof MediaStream ? state.call.remoteStream : new MediaStream();
  remoteStream.getTracks()
    .filter((existing) => existing.kind === track.kind && existing.id !== track.id)
    .forEach((existing) => remoteStream.removeTrack(existing));
  if (!remoteStream.getTracks().some((existing) => existing.id === track.id)) {
    remoteStream.addTrack(track);
  }
  state.call.remoteStream = remoteStream;

  const remoteAudioEl = $("remoteAudio");
  const remoteVideoEl = $("remoteVideo");
  if (remoteVideoEl) {
    remoteVideoEl.muted = true;
    remoteVideoEl.volume = 0;
    if (remoteStream.getVideoTracks().length) {
      remoteVideoEl.srcObject = remoteStream;
      remoteVideoEl.play?.().catch(() => {});
      syncCallUiState();
    }
  }
  if (remoteAudioEl) {
    const audioTracks = remoteStream.getAudioTracks();
    if (audioTracks.length) {
      remoteAudioEl.muted = false;
      remoteAudioEl.srcObject = new MediaStream(audioTracks);
      remoteAudioEl.play?.().catch(() => {});
    }
  }
}

async function flushPendingIceCandidates(peerConnection, callSessionId) {
  if (!peerConnection?.remoteDescription || !state.call.pendingIceCandidates?.length) return;
  const queued = state.call.pendingIceCandidates.splice(0, state.call.pendingIceCandidates.length);
  for (const candidate of queued) {
    if (!state.call.active || state.call.callSessionId !== callSessionId) return;
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      console.warn("Buffered ICE candidate failed:", error);
    }
  }
}

function createPeerConnection(callSessionId = state.call.callSessionId) {
  const peerConnection = new RTCPeerConnection({
    iceServers: getCallIceServers(),
    iceCandidatePoolSize: 2,
    bundlePolicy: "max-bundle",
    rtcpMuxPolicy: "require"
  });
  peerConnection.onicecandidate = (event) => {
    if (!state.call.active || state.call.callSessionId !== callSessionId) return;
    if (event.candidate) sendCallSignal({ type: "candidate", candidate: event.candidate });
  };
  peerConnection.ontrack = (event) => {
    if (!state.call.active || state.call.callSessionId !== callSessionId) return;
    attachRemoteTrackToCall(event.track, event.receiver || null);
    startCallRecording();
  };
  peerConnection.onconnectionstatechange = () => {
    if (!state.call.active || state.call.callSessionId !== callSessionId) return;
    const connectionState = peerConnection.connectionState;
    if (connectionState === "connected") {
      clearTimeout(state.call.disconnectTimer);
      state.call.disconnectTimer = null;
      $("callStatus").textContent = "Connected";
      syncCallDurationTimer();
      syncCallUiState();
      startCallRecording();
      return;
    }
    if (connectionState === "disconnected") {
      $("callStatus").textContent = "Reconnecting...";
      syncCallUiState();
      clearTimeout(state.call.disconnectTimer);
      try {
        peerConnection.restartIce?.();
      } catch {
      }
      state.call.disconnectTimer = setTimeout(() => {
        state.call.disconnectTimer = null;
        if (!state.call.active || state.call.callSessionId !== callSessionId) return;
        if (["disconnected", "failed", "closed"].includes(peerConnection.connectionState)) {
          endCall(false);
        }
      }, 4500);
      return;
    }
    if (connectionState === "failed" || connectionState === "closed") {
      clearTimeout(state.call.disconnectTimer);
      state.call.disconnectTimer = null;
      endCall(false);
    }
  };
  state.call.peerConnection = peerConnection;
  return peerConnection;
}

async function prepareCall({ conversationId, peerId, incoming = false, type = "voice", shouldRecord = false }) {
  if (state.call.preparePromise && state.call.active && state.call.conversationId === conversationId && state.call.peerId === peerId) {
    return state.call.preparePromise;
  }
  const acceptingIncomingCall = state.call.active
    && state.call.incoming
    && state.call.conversationId === conversationId
    && state.call.peerId === peerId
    && !incoming;
  if (!acceptingIncomingCall) endCall(false);
  const callSessionId = acceptingIncomingCall && state.call.callSessionId
    ? state.call.callSessionId
    : (state.call.callSessionId || 0) + 1;
  state.call.callSessionId = callSessionId;
  state.call.conversationId = conversationId;
  state.call.peerId = peerId;
  state.call.incoming = incoming;
  state.call.type = type;
  state.call.shouldRecord = shouldRecord;
  state.call.active = true;
  state.call.muted = false;
  state.call.cameraOff = false;
  state.call.speakerOn = type === "video";
  state.call.pendingIceCandidates = [];
  state.call.signalChain = Promise.resolve();
  state.call.viewMode = "default";
  const peer = resolveCallPeer(conversationId, peerId);
  syncCallPeerHeader(peer, peer?.displayName || peer?.userId || (type === "video" ? "Video call" : "Voice call"));
  $("callModal").classList.remove("hidden");
  $("callVideoGrid").classList.toggle("hidden", type !== "video");
  $("toggleCameraCallBtn")?.classList.toggle("hidden", type !== "video");
  $("switchCallCameraBtn").classList.toggle("hidden", type !== "video");
  $("toggleCallViewBtn").classList.toggle("hidden", type !== "video");
  updateCallViewMode();
  updateCallAudioControlsUi();
  updateCallCameraControlsUi();
  $("incomingCallActions").classList.toggle("hidden", !incoming);
  $("endCallBtn").classList.toggle("hidden", incoming);
  $("callBtn").classList.add("active-call");
  $("videoCallBtn").classList.add("active-call");
  syncCallDurationTimer();
  syncCallUiState();
  if (!incoming) {
    notifyAndroidPushBridge({
      type: "call_state",
      state: "connecting",
      conversationId,
      callType: type === "video" ? "video" : "voice"
    });
  }
  const preparePromise = (async () => {
    const stream = await ensureCallMedia(type);
    if (!state.call.active || state.call.callSessionId !== callSessionId) return null;
    const peerConnection = createPeerConnection(callSessionId);
    stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));
    tuneCallSenders(peerConnection);
    renderHeader();
    return peerConnection;
  })().finally(() => {
    if (state.call.preparePromise === preparePromise) state.call.preparePromise = null;
  });
  state.call.preparePromise = preparePromise;
  return preparePromise;
}

async function startCall(type = "voice") {
  const peer = directPeer();
  if (!peer || !state.activeConversation) return;
  syncCallPeerHeader(peer, peer.displayName || peer.userId || "User");
  $("callStatus").textContent = "Ringing...";
  await prepareCall({ conversationId: state.activeConversation.id, peerId: peer.id, type, shouldRecord: true });
  state.call.direction = "outgoing";
  state.call.historyId = null;
  state.call.historyState = { id: null, promise: Promise.resolve() };
  state.call.connectedAt = null;
  syncCallPeerHeader(peer, peer.displayName || peer.userId || "User");
  syncCallDurationTimer();
  syncCallUiState();
  persistCallHistory(state.call, "calling");
  startCallerRingback();
  state.socket.emit("call:invite", { conversationId: state.activeConversation.id, callType: type });
  armCallRingTimeout();
}

function armCallRingTimeout() {
  clearTimeout(state.call.ringTimeout);
  state.call.ringTimeout = setTimeout(() => {
    if (!state.call.active || state.call.connectedAt) return;
    const status = state.call.direction === "incoming" ? "missed" : "no_answer";
    $("callStatus").textContent = status === "missed" ? "Missed call" : "No answer";
    endCall(true, status);
  }, 60000);
}

function showIncomingCall({ conversationId, fromUserId, fromName, callType = "voice" }) {
  if (state.call.active) {
    state.socket.emit("call:reject", { conversationId, targetUserId: fromUserId });
    return;
  }
  state.call.callSessionId = (state.call.callSessionId || 0) + 1;
  state.call.conversationId = conversationId;
  state.call.peerId = fromUserId;
  state.call.incoming = true;
  state.call.type = callType;
  state.call.direction = "incoming";
  state.call.historyId = null;
  state.call.historyState = { id: null, promise: Promise.resolve() };
  state.call.connectedAt = null;
  state.call.pendingIceCandidates = [];
  state.call.signalChain = Promise.resolve();
  state.call.muted = false;
  state.call.cameraOff = false;
  state.call.speakerOn = callType === "video";
  state.call.active = true;
  const peer = resolveCallPeer(conversationId, fromUserId, fromName);
  syncCallPeerHeader(peer, fromName || "User");
  $("callStatus").textContent = callType === "video" ? "Incoming video call" : "Incoming voice call";
  $("callVideoGrid").classList.add("hidden");
  $("toggleCameraCallBtn")?.classList.toggle("hidden", callType !== "video");
  $("switchCallCameraBtn").classList.toggle("hidden", callType !== "video");
  $("toggleCallViewBtn").classList.toggle("hidden", callType !== "video");
  updateCallViewMode();
  updateCallAudioControlsUi();
  updateCallCameraControlsUi();
  $("incomingCallActions").classList.remove("hidden");
  $("endCallBtn").classList.add("hidden");
  $("callModal").classList.remove("hidden");
  syncCallDurationTimer();
  syncCallUiState();
  notifyAndroidPushBridge({
    type: "call_state",
    state: "ringing",
    conversationId,
    senderId: fromUserId || "",
    senderName: fromName || "User",
    senderAvatar: peer?.avatarUrl || "",
    callType: callType === "video" ? "video" : "voice",
    notificationEnabled: state.user?.notificationEnabled !== false
  });
  persistCallHistory(state.call, "calling");
  armCallRingTimeout();
}

async function waitForSocketConnected(timeoutMs = 5000) {
  if (!state.socket) connectSocket();
  else if (!state.socket.connected) state.socket.connect();
  if (state.socket?.connected) return state.socket;
  return new Promise((resolve) => {
    const socket = state.socket;
    if (!socket) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off("connect", onConnect);
      resolve(socket);
    };
    const onConnect = () => finish();
    const timer = setTimeout(finish, timeoutMs);
    socket.on("connect", onConnect);
  });
}

async function acceptIncomingCall() {
  const { conversationId, peerId, type } = state.call;
  clearTimeout(state.call.ringTimeout);
  state.call.ringTimeout = null;
  notifyAndroidPushBridge({
    type: "call_state",
    state: "accepted",
    conversationId,
    callType: type === "video" ? "video" : "voice"
  });
  syncAndroidCallPiPState();
  $("incomingCallActions").classList.add("hidden");
  $("endCallBtn").classList.remove("hidden");
  $("callStatus").textContent = "Connecting...";
  syncCallUiState();
  const socketReadyPromise = waitForSocketConnected(5000);
  await prepareCall({ conversationId, peerId, incoming: false, type, shouldRecord: false });
  const socket = await socketReadyPromise;
  state.call.connectedAt = Date.now();
  syncCallDurationTimer();
  syncCallUiState();
  persistCallHistory(state.call, "connected");
  socket?.emit("call:accept", { conversationId, targetUserId: peerId });
}

function isAndroidNativeApp() {
  return /MetagramAndroidApp/i.test(navigator.userAgent || "")
    || typeof window.AndroidNative?.postMessage === "function"
    || typeof window.AndroidPush?.postMessage === "function";
}

function notifyAndroidNativeBridge(payload) {
  try {
    const bridge = window.AndroidNative;
    if (bridge && typeof bridge.postMessage === "function") {
      bridge.postMessage(JSON.stringify(payload));
      return true;
    }
  } catch {
  }
  return false;
}

function syncAndroidSystemBars() {
  const calculatorLockedVisible = !$("calculatorPrivacyView")?.classList.contains("hidden");
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  notifyAndroidNativeBridge({
    type: "theme",
    theme: calculatorLockedVisible ? "calculator" : theme
  });
}

function notifyAndroidPushBridge(payload) {
  try {
    const bridge = window.AndroidPush;
    if (bridge && typeof bridge.postMessage === "function") {
      bridge.postMessage(JSON.stringify(payload));
    }
  } catch {
  }
}

function handleNativeCallAction({ conversationId, fromUserId, fromName = "User", callType = "voice", callAction = "" }) {
  if (!conversationId || !fromUserId || !state.user) return;
  if (!state.socket) connectSocket();
  else if (!state.socket.connected) state.socket.connect();
  if (callAction === "decline") {
    if (state.call.active && state.call.conversationId === conversationId) {
      state.socket?.emit("call:reject", { conversationId, targetUserId: fromUserId });
      endCall(false, "rejected");
    }
    return;
  }
  if (!$("calculatorPrivacyView").classList.contains("hidden") || (privacyEnabled() && !state.privacyToken && navigator.onLine)) {
    state.pendingLaunchAction = {
      type: "call",
      conversationId,
      fromUserId,
      fromName,
      callType,
      callAction
    };
    return;
  }
  if (!state.call.active || state.call.conversationId !== conversationId) {
    showIncomingCall({ conversationId, fromUserId, fromName, callType });
  }
  if (callAction === "accept") {
    acceptIncomingCall().catch((error) => {
      endCall(true);
      if (error?.message) alert(error.message);
    });
  }
}

window.__metagramHandleCallAction = handleNativeCallAction;
window.__metagramSetNativeOverlayOpen = (open) => {
  state.nativeOverlayOpen = Boolean(open);
  if (!state.nativeOverlayOpen) clearPrivacyAwayLock();
};
window.__metagramHandleNativeGoogleCredential = (payload) => {
  if (!payload || typeof payload !== "object") return false;
  const flow = payload.flow || state.googleFlow || "auth";
  state.nativeGoogleAuthActive = false;
  if (payload.cancelled) {
    if (flow === "auth") $("authSuccess")?.classList.add("hidden");
    if (flow === "pending-verification") {
      $("firstLoginEmailVerificationStatus").textContent = "Google verification was cancelled. Tap again to continue.";
    } else if (flow === "password-reset") {
      $("passwordChangeMessage").textContent = "Google verification was cancelled.";
    } else if (flow === "profile-account-change") {
      $("accountFieldMessage").textContent = "Google verification was cancelled.";
    } else {
      $("authError").textContent = "";
    }
    return true;
  }
  if (payload.error || !payload.credential) {
    if (flow === "auth") $("authSuccess")?.classList.add("hidden");
    const msg = payload.error || "Google verification failed. Please try again.";
    if (flow === "pending-verification") $("firstLoginEmailVerificationStatus").textContent = msg;
    else if (flow === "password-reset") $("passwordChangeMessage").textContent = msg;
    else if (flow === "profile-account-change") $("accountFieldMessage").textContent = msg;
    else $("authError").textContent = msg;
    return true;
  }
  const now = Date.now();
  if (
    payload.credential === state.lastNativeGoogleCredential
    && now - state.lastNativeGoogleCredentialAt < 4000
  ) {
    return true;
  }
  state.lastNativeGoogleCredential = payload.credential;
  state.lastNativeGoogleCredentialAt = now;
  state.googleFlow = flow;
  if (flow === "auth" && $("authView").classList.contains("hidden")) {
    state.nativeGoogleAuthActive = true;
    Promise.resolve(showAuth()).then(() => {
      state.nativeGoogleAuthActive = false;
      state.googleFlow = "auth";
      handleGoogleCredential({ credential: payload.credential });
    });
    return true;
  }
  handleGoogleCredential({ credential: payload.credential });
  return true;
};
window.__metagramOpenDeepLink = async (rawUrl) => {
  const action = captureLaunchActionFromUrl(rawUrl);
  if (!action) return;
  if (!$("calculatorPrivacyView").classList.contains("hidden") || (privacyEnabled() && !state.privacyToken && navigator.onLine)) {
    return;
  }
  await consumePendingLaunchAction();
};
async function processBrowserMediaSharePayload(payload) {
  if (!payload || typeof payload !== "object") return;
  try {
    clearPendingShareState();
    if (payload.mediaFetchUrl) {
      const response = await fetch(payload.mediaFetchUrl, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not read shared browser media.");
      const blob = await response.blob();
      const mimeType = payload.mimeType || blob.type || (payload.kind === "video" ? "video/mp4" : "image/jpeg");
      const fileName = payload.fileName || (payload.kind === "video" ? "shared_video.mp4" : "shared_photo.jpg");
      const file = new File([blob], fileName, { type: mimeType });
      const kind = payload.kind || (mimeType.startsWith("video/") ? "video" : "image");
      const previewUrl = URL.createObjectURL(file);
      state.pendingShare = {
        id: null,
        text: "",
        previewUrl,
        localFiles: [{
          file,
          kind,
          originalName: file.name,
          mimeType: file.type || mimeType,
          size: file.size
        }],
        media: []
      };
      showShareModal();
      return;
    }
    if (payload.text) {
      state.pendingShare = {
        id: null,
        text: String(payload.text),
        media: []
      };
      showShareModal();
    }
  } catch (error) {
    await showAppMessage("Share failed", error?.message || "Could not prepare browser media for Chat.");
  }
}
async function flushPendingBrowserShare() {
  if (!state.queuedBrowserSharePayload || !state.user || !state.token) return;
  const payload = state.queuedBrowserSharePayload;
  state.queuedBrowserSharePayload = null;
  await processBrowserMediaSharePayload(payload);
}
window.__metagramReceiveBrowserMediaShare = (payload) => {
  if (!payload || typeof payload !== "object") return false;
  if (!state.user || !state.token) {
    state.queuedBrowserSharePayload = payload;
    return true;
  }
  processBrowserMediaSharePayload(payload).catch(() => {});
  return true;
};
window.__metagramHandleAndroidBack = () => {
  if (activeCustomSelect) {
    closeCustomSelect(false);
    return "handled";
  }
  if (!$("appInputDialog")?.classList.contains("hidden")) {
    $("appInputDialogCancel")?.click();
    return "handled";
  }
  if (!$("topbarActionMenu")?.classList.contains("hidden")) {
    closeTopbarMenu();
    return "handled";
  }
  if (!$("chatOptionsMenu")?.classList.contains("hidden")) {
    closeChatOptionsMenu();
    return "handled";
  }
  if (!$("userActionMenu")?.classList.contains("hidden")) {
    closeUserActionMenu();
    return "handled";
  }
  if (!$("contactDetailsMenu")?.classList.contains("hidden")) {
    $("contactDetailsMenu").classList.add("hidden");
    $("contactDetailsMenuBtn")?.setAttribute("aria-expanded", "false");
    return "handled";
  }
  if (state.reactionPickerMessageId) {
    closeReactionPicker();
    return "handled";
  }
  if (!$("emojiPicker")?.classList.contains("hidden")) {
    $("emojiPicker").classList.add("hidden");
    return "handled";
  }
  const modalClosers = [
    ["imageViewerModal", () => closeImageViewer()],
    ["accountFieldModal", () => closeAccountFieldEditor()],
    ["passwordChangeModal", () => closePasswordChangeDialog()],
    ["profileEditModal", () => $("closeProfileEditBtn")?.click()],
    ["profileModal", () => $("closeProfileBtn")?.click()],
    ["contactDetailsModal", () => $("closeContactDetailsBtn")?.click()],
    ["groupModal", () => $("closeGroupBtn")?.click()],
    ["createGroupModal", () => $("closeCreateGroupBtn")?.click()],
    ["newChatModal", () => $("closeNewChatBtn")?.click()],
    ["shareModal", () => $("closeShareBtn")?.click()],
    ["detailsModal", () => $("closeDetailsBtn")?.click()],
    ["statusViewerModal", () => closeStatusViewer()],
    ["voicePreviewModal", () => cancelVoiceRecording()],
    ["videoPreviewModal", () => cancelVideoRecording()]
  ];
  for (const [id, closeFn] of modalClosers) {
    const el = $(id);
    if (el && !el.classList.contains("hidden")) {
      closeFn();
      return "handled";
    }
  }
  if (!$("callModal")?.classList.contains("hidden")
    || !$("firstLoginEmailVerificationOverlay")?.classList.contains("hidden")
    || !$("googleOnboardingOverlay")?.classList.contains("hidden")
    || !$("updateRequiredView")?.classList.contains("hidden")) {
    return "handled";
  }
  if (!$("calculatorPrivacyView")?.classList.contains("hidden")) {
    if (state.calculatorExpression) {
      state.calculatorExpression = "";
      state.calculatorJustEvaluated = false;
      updateCalculatorHistory("");
      updateCalculatorDisplay("0");
      return "handled";
    }
    return "exit";
  }
  if (!$("authView")?.classList.contains("hidden")) {
    if (state.authMode === "signup") {
      setAuthMode("login");
      return "handled";
    }
    return "exit";
  }
  if (!$("chatView")?.classList.contains("hidden")) {
    if (state.messageSearch?.open) {
      setMessageSearchOpen(false);
      return "handled";
    }
    if (state.selectionMode) {
      $("cancelSelectBtn")?.click();
      return "handled";
    }
    if ($("chatView").classList.contains("conversation-open")) {
      $("backBtn")?.click();
      return "handled";
    }
    if (state.mainTab !== "chats") {
      setMainTab("chats").catch(() => {});
      return "handled";
    }
    if (state.conversationView !== "active") {
      state.conversationView = "active";
      loadConversations().catch(() => {});
      return "handled";
    }
    return "exit";
  }
  return "exit";
};

function sendCallSignal(signal) {
  if (!state.call.conversationId || !state.call.peerId) return;
  state.socket.emit("call:signal", {
    conversationId: state.call.conversationId,
    targetUserId: state.call.peerId,
    signal
  });
}

async function handleCallSignal({ conversationId, fromUserId, signal }) {
  if (!state.call.active || state.call.conversationId !== conversationId || state.call.peerId !== fromUserId || !signal) {
    return;
  }
  const callSessionId = state.call.callSessionId;
  const runSignal = async () => {
    if (!state.call.active || state.call.callSessionId !== callSessionId) return;
    let peerConnection = state.call.peerConnection;
    if (!peerConnection) {
      await prepareCall({ conversationId, peerId: fromUserId, incoming: false, type: state.call.type });
      if (!state.call.active || state.call.callSessionId !== callSessionId) return;
      peerConnection = state.call.peerConnection;
    }
    if (!peerConnection) return;

    if (signal.type === "offer" && signal.sdp) {
      if (peerConnection.signalingState !== "stable") {
        if (peerConnection.signalingState === "have-local-offer") {
          await peerConnection.setLocalDescription({ type: "rollback" }).catch(() => {});
        } else {
          return;
        }
      }
      await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      await flushPendingIceCandidates(peerConnection, callSessionId);
      const answer = await peerConnection.createAnswer();
      if (!state.call.active || state.call.callSessionId !== callSessionId) return;
      await peerConnection.setLocalDescription(answer);
      sendCallSignal({ type: "answer", sdp: peerConnection.localDescription || answer });
      $("callStatus").textContent = "Connected";
      syncCallDurationTimer();
      syncCallUiState();
      return;
    }

    if (signal.type === "answer" && signal.sdp) {
      if (peerConnection.signalingState !== "have-local-offer") return;
      await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      await flushPendingIceCandidates(peerConnection, callSessionId);
      $("callStatus").textContent = "Connected";
      syncCallDurationTimer();
      syncCallUiState();
      return;
    }

    if (signal.type === "candidate" && signal.candidate) {
      if (!peerConnection.remoteDescription) {
        state.call.pendingIceCandidates.push(signal.candidate);
        return;
      }
      await peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
    }
  };
  const nextChain = (state.call.signalChain || Promise.resolve()).then(runSignal);
  state.call.signalChain = nextChain.catch(() => {});
  return nextChain;
}

let callerRingbackAudioCtx = null;
let callerRingbackInterval = null;

function startCallerRingback() {
  stopCallerRingback();
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    callerRingbackAudioCtx = new AudioContextClass();
    if (callerRingbackAudioCtx.state === "suspended") {
      callerRingbackAudioCtx.resume().catch(() => {});
    }

    const playRingbackBurst = () => {
      if (!callerRingbackAudioCtx || state.call.connectedAt || !state.call.active || state.call.direction !== "outgoing") return;
      try {
        const now = callerRingbackAudioCtx.currentTime;
        const osc1 = callerRingbackAudioCtx.createOscillator();
        const osc2 = callerRingbackAudioCtx.createOscillator();
        const gain = callerRingbackAudioCtx.createGain();

        osc1.type = "sine";
        osc1.frequency.setValueAtTime(400, now); // 400 Hz (telecom standard)
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(450, now); // 450 Hz (telecom standard)

        gain.gain.setValueAtTime(0, now);
        // First pulse: 0.4s on
        gain.gain.linearRampToValueAtTime(0.08, now + 0.04);
        gain.gain.setValueAtTime(0.08, now + 0.4);
        gain.gain.linearRampToValueAtTime(0, now + 0.45);
        // Second pulse: 0.4s on (after 0.2s off)
        gain.gain.setValueAtTime(0, now + 0.65);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.69);
        gain.gain.setValueAtTime(0.08, now + 1.09);
        gain.gain.linearRampToValueAtTime(0, now + 1.14);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(callerRingbackAudioCtx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.2);
        osc2.stop(now + 1.2);
      } catch {}
    };

    playRingbackBurst();
    callerRingbackInterval = setInterval(playRingbackBurst, 3000); // 3-second cycle matching telecom standard cadence
  } catch (e) {
    console.warn("Caller ringback start failed:", e);
  }
}

function stopCallerRingback() {
  if (callerRingbackInterval) {
    clearInterval(callerRingbackInterval);
    callerRingbackInterval = null;
  }
  if (callerRingbackAudioCtx) {
    try {
      callerRingbackAudioCtx.close();
    } catch {}
    callerRingbackAudioCtx = null;
  }
}

function endCall(notifyPeer = true, status = null) {
  stopCallerRingback();
  const call = { ...state.call };
  const { conversationId, peerId } = call;
  if (conversationId) {
    notifyAndroidPushBridge({ type: "call_state", state: "ended", conversationId });
  }
  try { window.AndroidCallPiP?.setCallState?.(false, false, false); } catch {}
  window.__metagramResetMiniCall?.();
  const finalStatus = status || (call.connectedAt
    ? "completed"
    : call.direction === "incoming" ? "missed" : "cancelled");
  if (notifyPeer && conversationId && peerId) {
    state.socket.emit("call:end", { conversationId, targetUserId: peerId, callStatus: finalStatus });
  }
  clearTimeout(call.ringTimeout);
  clearTimeout(call.disconnectTimer);
  if (conversationId && peerId && (call.historyId || call.historyState)) {
    const durationSeconds = call.connectedAt ? Math.floor((Date.now() - call.connectedAt) / 1000) : 0;
    persistCallHistory(call, finalStatus, durationSeconds);
  }
  if (state.call.recorder?.state === "recording") state.call.recorder.stop();
  state.call.recorderAudioContext?.close?.().catch(() => {});
  state.call.peerConnection?.close();
  state.call.localStream?.getTracks().forEach((track) => track.stop());
  state.call.remoteStream?.getTracks().forEach((track) => track.stop());
  if (state.call.recorderAnimation) cancelAnimationFrame(state.call.recorderAnimation);
  clearInterval(call.durationTimer);
  state.call = {
    callSessionId: (call.callSessionId || 0) + 1,
    peerConnection: null,
    localStream: null,
    remoteStream: null,
    preparePromise: null,
    signalChain: Promise.resolve(),
    pendingIceCandidates: [],
    disconnectTimer: null,
    recorder: null,
    recorderAudioContext: null,
    recorderStream: null,
    recorderChunks: [],
    recorderCanvas: null,
    recorderAnimation: null,
    conversationId: null,
    peerId: null,
    type: "voice",
    direction: "outgoing",
    historyId: null,
    historyState: null,
    connectedAt: null,
    ringTimeout: null,
    shouldRecord: false,
    incoming: false,
    active: false,
    muted: false,
    cameraOff: false,
    speakerOn: false,
    viewMode: "default",
    durationTimer: null,
    pipPosition: null
  };
  $("remoteAudio").srcObject = null;
  $("remoteVideo").srcObject = null;
  $("remoteVideo").muted = true;
  $("localVideo").srcObject = null;
  $("callVideoGrid").classList.add("hidden");
  $("toggleCameraCallBtn")?.classList.add("hidden");
  $("localCameraOffBadge")?.classList.add("hidden");
  $("switchCallCameraBtn").classList.add("hidden");
  $("toggleCallViewBtn").classList.add("hidden");
  $("callModal").classList.add("hidden");
  $("incomingCallActions").classList.add("hidden");
  $("endCallBtn").classList.remove("hidden");
  $("callBtn").classList.remove("active-call");
  $("videoCallBtn").classList.remove("active-call");
  $("callVideoGrid").classList.remove("swap-view", "has-custom-pip");
  resetCallPipPosition();
  stopCallDurationTimer();
  updateCallAudioControlsUi();
  updateCallCameraControlsUi();
  syncCallUiState();
  renderHeader();
}

function resolveCallPeer(conversationId, peerId, fallbackName = "") {
  const conv = state.activeConversation?.id === conversationId
    ? state.activeConversation
    : state.conversations.find((item) => item.id === conversationId);
  if (conv) {
    const member = conv.members?.find((item) => item.id === peerId) || getOtherMember(conv);
    if (member) return member;
  }
  if (fallbackName) return { id: peerId || "", displayName: fallbackName };
  return null;
}

function syncCallPeerHeader(peer, fallbackName = "User") {
  const resolvedName = peer ? contactDisplayName(peer) : "";
  const displayName = (resolvedName && resolvedName !== "User")
    ? resolvedName
    : (peer?.displayName || peer?.userId || fallbackName || "User");
  if ($("callTitle")) $("callTitle").textContent = displayName;
  if ($("callAvatar")) renderAvatarInto($("callAvatar"), peer, displayName);
}

function formatActiveCallTimer(elapsedMs = 0) {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function stopCallDurationTimer() {
  if (state.call.durationTimer) {
    clearInterval(state.call.durationTimer);
    state.call.durationTimer = null;
  }
  const timerEl = $("callTimer");
  if (timerEl) {
    timerEl.textContent = "00:00";
    timerEl.classList.add("hidden");
  }
}

function syncCallDurationTimer() {
  const timerEl = $("callTimer");
  if (!state.call.active || !state.call.connectedAt) {
    stopCallDurationTimer();
    return;
  }
  if (timerEl) {
    timerEl.textContent = formatActiveCallTimer(Date.now() - state.call.connectedAt);
    timerEl.classList.remove("hidden");
  }
  if (!state.call.durationTimer) {
    state.call.durationTimer = setInterval(() => {
      if (!state.call.active || !state.call.connectedAt) {
        stopCallDurationTimer();
        return;
      }
      const el = $("callTimer");
      if (el) {
        el.textContent = formatActiveCallTimer(Date.now() - state.call.connectedAt);
        el.classList.remove("hidden");
      }
    }, 1000);
  }
}

function syncCallUiState() {
  const card = $("callCard");
  if (!card) return;
  const isVideo = state.call.type === "video";
  const hasVideoGrid = isVideo && !$("callVideoGrid")?.classList.contains("hidden");
  const hasRemoteVideo = Boolean(state.call.remoteStream?.getVideoTracks()?.some((track) => track.readyState === "live"));
  const incomingVisible = Boolean($("incomingCallActions") && !$("incomingCallActions").classList.contains("hidden"));
  const statusText = $("callStatus")?.textContent || "";
  const isReconnecting = /reconnect/i.test(statusText);

  card.classList.toggle("call-mode-video", isVideo);
  card.classList.toggle("call-mode-voice", !isVideo);
  card.classList.toggle("call-has-video-stage", hasVideoGrid);
  card.classList.toggle("call-has-remote-video", hasRemoteVideo);
  card.classList.toggle("call-phase-incoming", state.call.active && incomingVisible && !state.call.connectedAt);
  card.classList.toggle("call-phase-ringing", state.call.active && !incomingVisible && !state.call.connectedAt);
  card.classList.toggle("call-phase-connected", Boolean(state.call.active && state.call.connectedAt));
  card.classList.toggle("call-state-reconnecting", isReconnecting);

  const typeLabel = $("callTypeLabel");
  if (typeLabel) {
    typeLabel.textContent = isVideo ? "Video call" : "Voice call";
  }
  const localVideo = $("localVideo");
  if (localVideo) {
    localVideo.classList.toggle("is-mirrored", (state.cameraFacingMode || "user") !== "environment");
  }
  applyCallPipPosition();
}

function getActivePipVideo() {
  const grid = $("callVideoGrid");
  if (!grid || grid.classList.contains("hidden")) return null;
  if (grid.classList.contains("swap-view")) return $("remoteVideo");
  const hasRemoteVideo = Boolean(state.call.remoteStream?.getVideoTracks()?.some((track) => track.readyState === "live"));
  return hasRemoteVideo || grid.classList.contains("has-custom-pip") ? $("localVideo") : null;
}

function resetCallPipPosition() {
  state.call.pipPosition = null;
  ["localVideo", "remoteVideo", "localCameraOffBadge"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.classList.remove("wa-pip-positioned", "is-dragging");
    el.style.left = "";
    el.style.top = "";
  });
}

function getCallPipBounds(pipEl) {
  const grid = $("callVideoGrid");
  const controls = $("callControlsBar");
  const header = document.querySelector(".wa-call-header");
  if (!grid || !pipEl) return null;
  const gridRect = grid.getBoundingClientRect();
  if (!gridRect.width || !gridRect.height) return null;
  const pipRect = pipEl.getBoundingClientRect();
  const pipW = pipRect.width || 112;
  const pipH = pipRect.height || 158;
  const margin = 12;
  const headerBottom = header ? Math.max(64, header.getBoundingClientRect().bottom - gridRect.top + 8) : 76;
  const controlsTop = controls && !controls.classList.contains("hidden")
    ? Math.min(gridRect.height - margin, controls.getBoundingClientRect().top - gridRect.top - margin)
    : gridRect.height - margin;
  const minX = margin;
  const maxX = Math.max(minX, gridRect.width - pipW - margin);
  const minY = Math.min(headerBottom, Math.max(margin, controlsTop - pipH));
  const maxY = Math.max(minY, controlsTop - pipH);
  return { gridW: gridRect.width, gridH: gridRect.height, pipW, pipH, minX, maxX, minY, maxY };
}

function applyCallPipPosition() {
  const grid = $("callVideoGrid");
  const pip = getActivePipVideo();
  const offBadge = $("localCameraOffBadge");
  ["localVideo", "remoteVideo"].forEach((id) => {
    const el = $(id);
    if (el && el !== pip) {
      el.classList.remove("wa-pip-positioned", "is-dragging");
      el.style.left = "";
      el.style.top = "";
    }
  });
  if (!grid || !pip || !state.call.pipPosition) {
    if (offBadge) {
      offBadge.classList.remove("wa-pip-positioned");
      offBadge.style.left = "";
      offBadge.style.top = "";
    }
    return;
  }
  const bounds = getCallPipBounds(pip);
  if (!bounds) return;
  const clampedX = Math.min(bounds.maxX, Math.max(bounds.minX, state.call.pipPosition.x));
  const clampedY = Math.min(bounds.maxY, Math.max(bounds.minY, state.call.pipPosition.y));
  state.call.pipPosition = { x: clampedX, y: clampedY };
  pip.classList.add("wa-pip-positioned");
  pip.style.left = `${clampedX}px`;
  pip.style.top = `${clampedY}px`;
  if (offBadge) {
    if (!grid.classList.contains("swap-view")) {
      offBadge.classList.add("wa-pip-positioned");
      offBadge.style.left = `${clampedX}px`;
      offBadge.style.top = `${clampedY}px`;
    } else {
      offBadge.classList.remove("wa-pip-positioned");
      offBadge.style.left = "";
      offBadge.style.top = "";
    }
  }
}

function initCallPipDrag() {
  const grid = $("callVideoGrid");
  if (!grid || grid.dataset.pipDragReady === "1") return;
  grid.dataset.pipDragReady = "1";
  let dragState = null;

  const onPointerDown = (event) => {
    const target = event.currentTarget;
    if (target !== getActivePipVideo()) return;
    const bounds = getCallPipBounds(target);
    if (!bounds) return;
    const gridRect = grid.getBoundingClientRect();
    const elRect = target.getBoundingClientRect();
    const startLeft = elRect.left - gridRect.left;
    const startTop = elRect.top - gridRect.top;
    dragState = {
      el: target,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startLeft,
      startTop,
      moved: false
    };
    grid.classList.add("has-custom-pip");
    state.call.pipPosition = { x: startLeft, y: startTop };
    target.classList.add("is-dragging");
    target.setPointerCapture?.(event.pointerId);
    applyCallPipPosition();
    event.preventDefault();
  };

  const onPointerMove = (event) => {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const dx = event.clientX - dragState.startClientX;
    const dy = event.clientY - dragState.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
    state.call.pipPosition = {
      x: dragState.startLeft + dx,
      y: dragState.startTop + dy
    };
    applyCallPipPosition();
  };

  const onPointerEnd = (event) => {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const target = dragState.el;
    target.classList.remove("is-dragging");
    target.releasePointerCapture?.(event.pointerId);
    const bounds = getCallPipBounds(target);
    if (bounds && state.call.pipPosition) {
      const snapX = state.call.pipPosition.x < (bounds.minX + bounds.maxX) / 2 ? bounds.minX : bounds.maxX;
      const snapY = state.call.pipPosition.y < (bounds.minY + bounds.maxY) / 2 ? bounds.minY : bounds.maxY;
      state.call.pipPosition = { x: snapX, y: snapY };
      applyCallPipPosition();
    }
    dragState = null;
  };

  [$("localVideo"), $("remoteVideo")].forEach((videoEl) => {
    if (!videoEl) return;
    videoEl.addEventListener("pointerdown", onPointerDown);
    videoEl.addEventListener("pointermove", onPointerMove);
    videoEl.addEventListener("pointerup", onPointerEnd);
    videoEl.addEventListener("pointercancel", onPointerEnd);
  });

  window.addEventListener("resize", () => {
    if (state.call.active && state.call.type === "video") {
      applyCallPipPosition();
    }
  });
}

function updateCallViewMode() {
  const grid = $("callVideoGrid");
  const isSwapped = state.call.viewMode === "swapped";
  if (grid) {
    grid.classList.toggle("swap-view", isSwapped);
  }
  const button = $("toggleCallViewBtn");
  if (button) {
    button.classList.toggle("active", isSwapped);
    button.setAttribute("aria-pressed", String(isSwapped));
    button.title = isSwapped ? "Normal video view" : "Swap video view";
    button.setAttribute("aria-label", isSwapped ? "Switch back to normal video view" : "Swap local and remote video view");
    const label = button.querySelector(".wa-call-btn-label");
    if (label) label.textContent = isSwapped ? "Normal" : "Swap";
  }
  applyCallPipPosition();
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function renderMessageText(value = "", highlight = "") {
  const text = String(value);
  const urlPattern = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
  let html = "";
  let lastIndex = 0;
  let match;

  while ((match = urlPattern.exec(text)) !== null) {
    const rawUrl = match[0];
    const trimmedUrl = rawUrl.replace(/[.,!?;:)\]}]+$/g, "");
    const trailingText = rawUrl.slice(trimmedUrl.length);

    html += escapeHtml(text.slice(lastIndex, match.index));
    if (trimmedUrl) {
      const href = trimmedUrl.startsWith("www.") ? `https://${trimmedUrl}` : trimmedUrl;
      html += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${highlightSearchText(trimmedUrl, highlight)}</a>`;
    }
    html += highlightSearchText(trailingText, highlight);
    lastIndex = match.index + rawUrl.length;
  }

  return html + highlightSearchText(text.slice(lastIndex), highlight);
}

function highlightSearchText(value = "", query = "") {
  const text = String(value);
  if (!query) return escapeHtml(text);
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escapedQuery) return escapeHtml(text);
  return escapeHtml(text).replace(new RegExp(`(${escapedQuery})`, "ig"), "<mark>$1</mark>");
}

function formatFileSize(bytes = 0) {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = Number(bytes);
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function renderEmojiPicker() {
  $("emojiPicker").innerHTML = EMOJI_OPTIONS.map((emoji) => `
    <button type="button" data-emoji="${emoji}" title="${emoji}">${emoji}</button>
  `).join("");
}

function setUploadStatus(text = "") {
  $("uploadStatus").textContent = text;
  $("uploadStatus").classList.toggle("hidden", !text);
}

function insertEmoji(emoji) {
  const input = $("messageInput");
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = `${input.value.slice(0, start)}${emoji}${input.value.slice(end)}`;
  const nextPosition = start + emoji.length;
  input.focus();
  input.setSelectionRange(nextPosition, nextPosition);
  if (state.activeConversation && state.socket?.connected) state.socket.emit("typing", { conversationId: state.activeConversation.id, typing: true });
}

$("loginTab").addEventListener("click", () => setAuthMode("login"));
$("signupTab").addEventListener("click", () => setAuthMode("signup"));
$("passwordLoginTab").addEventListener("click", () => setAuthLoginMethod("password"));
$("otpLoginTab").addEventListener("click", () => setAuthLoginMethod("otp"));
$("calculatorCodeLoginTab")?.addEventListener("click", () => setAuthLoginMethod("code"));
$("loginOtpForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = $("loginOtpSubmit");
  const isSendingCode = !state.loginOtpSent;
  submitButton.disabled = true;
  $("loginOtpMessage").textContent = "";
  try {
    if (!state.loginOtpSent) {
      await requestLoginEmailCode();
      return;
    }
    const result = await api("/api/auth/email/login/verify", {
      method: "POST",
      body: JSON.stringify({
        email: state.loginOtpEmail,
        code: $("loginOtpCode").value.trim()
      })
    });
    resetLoginEmailCode();
    await establishSession(result);
  } catch (error) {
    $("loginOtpMessage").textContent = error.message;
  } finally {
    submitButton.disabled = false;
    if (isSendingCode && !state.loginOtpSent) submitButton.textContent = "Send email code";
  }
});
$("loginOtpChangeEmail").addEventListener("click", resetLoginEmailCode);
$("loginOtpResend").addEventListener("click", async () => {
  const resendButton = $("loginOtpResend");
  resendButton.disabled = true;
  $("loginOtpMessage").textContent = "";
  try {
    await requestLoginEmailCode();
  } catch (error) {
    $("loginOtpMessage").textContent = error.message;
  } finally {
    resendButton.disabled = false;
  }
});
$("logoutBtn").addEventListener("click", () => {
  closeTopbarMenu();
  logout();
});
$("adminModeBtn").addEventListener("click", () => {
  const adminUrl = sessionStorage.getItem("adminReturnUrl");
  if (!adminUrl) return;
  const target = new URL(adminUrl, window.location.origin);
  if (target.origin !== window.location.origin) return;
  window.location.assign(target.href);
});
async function handleCalculatorButtonInput(button) {
  if (!button) return;
  const value = button.dataset.calcValue || button.getAttribute("data-calc-value");
  const action = button.dataset.calcAction || button.getAttribute("data-calc-action");
  const fn = button.dataset.calcFn || button.getAttribute("data-calc-fn");
  if (!value && !action && !fn) return;

  if (value) appendCalculatorValue(value);
  if (action === "clear") {
    state.calculatorExpression = "";
    state.calculatorJustEvaluated = false;
    updateCalculatorHistory("");
    updateCalculatorDisplay("0");
    return;
  }
  if (action === "delete") {
    state.calculatorExpression = state.calculatorExpression.slice(0, -1);
    clearCalculatorResetTimer();
    scheduleCalculatorResetTimer();
    updateCalculatorDisplay();
    updateCalculatorHistory(getCalculatorPreview(state.calculatorExpression));
    return;
  }
  if (action === "toggle-sign") {
    const val = state.calculatorExpression.trim();
    if (!val || val === "0") return;
    if (val.startsWith("-")) {
      state.calculatorExpression = val.slice(1);
    } else {
      state.calculatorExpression = `-${val}`;
    }
    updateCalculatorDisplay();
    updateCalculatorHistory(getCalculatorPreview(state.calculatorExpression));
    return;
  }
  if (action === "percent") {
    const val = Number(state.calculatorExpression) || 0;
    state.calculatorExpression = String(val / 100);
    updateCalculatorDisplay();
    updateCalculatorHistory(getCalculatorPreview(state.calculatorExpression));
    return;
  }
  if (action === "equals") {
    await handleCalculatorEquals();
    return;
  }
  if (fn) {
    const val = Number(state.calculatorExpression) || 0;
    let result = val;
    switch (fn) {
      case "sin": result = Math.sin(val); break;
      case "cos": result = Math.cos(val); break;
      case "tan": result = Math.tan(val); break;
      case "log": result = val > 0 ? Math.log10(val) : NaN; break;
      case "sqrt": result = val >= 0 ? Math.sqrt(val) : NaN; break;
      case "square": result = val * val; break;
      case "exp": result = Math.exp(val); break;
      case "pi": result = Math.PI; break;
      default: return;
    }
    state.calculatorExpression = Number.isFinite(result) ? String(Number(result.toPrecision(12))) : "Error";
    updateCalculatorDisplay();
  }
}

async function handleCalcEvent(event) {
  const button = event.target.closest("[data-calc-value], [data-calc-action], [data-calc-fn]");
  if (!button) return;
  if (event.cancelable) event.preventDefault();
  await handleCalculatorButtonInput(button);
}

document.addEventListener("click", (event) => {
  if (event.target.closest("#calculatorPrivacyView")) {
    handleCalcEvent(event);
  }
});

$("calculatorModeToggle").addEventListener("click", () => {
  state.calculatorAdvancedMode = !state.calculatorAdvancedMode;
  $("calculatorModeToggle").setAttribute("aria-pressed", String(state.calculatorAdvancedMode));
  $("calculatorModeToggle").textContent = state.calculatorAdvancedMode ? "Basic" : "Advanced";
  $("calculatorAdvancedRow").classList.toggle("hidden", !state.calculatorAdvancedMode);
  document.body.classList.toggle("calculator-advanced", state.calculatorAdvancedMode);
});
$("panicHideBtn").addEventListener("click", () => {
  closeTopbarMenu();
  if (privacyEnabled()) {
    lockToCalculator();
    return;
  }
  if (state.user) {
    $("profileBtn")?.click();
    $("profileMessage").textContent = "Enable Calculator privacy mode and set a 6-digit code first.";
    $("profileMessage").classList.remove("success-text");
    $("privacyModeToggle")?.focus();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    handleAfterViewingAppBackground();
  }
  handlePrivacyVisibilityChange();
  if (
    document.visibilityState === "visible"
    && state.mainTab === "chats"
    && state.activeConversation
    && !$("chatView").classList.contains("hidden")
    && $("chatView").classList.contains("conversation-open")
  ) {
    loadMessages(state.activeConversation.id).catch((error) => {
      console.error("Could not refresh visible conversation messages:", error);
    });
  }
});
window.addEventListener("blur", startPrivacyAwayLock);
window.addEventListener("focus", handlePrivacyReturn);
window.addEventListener("pagehide", () => {
  handleAfterViewingAppBackground();
  startPrivacyAwayLock();
});
window.addEventListener("beforeunload", () => {
  handleAfterViewingAppBackground();
});
document.addEventListener("dblclick", (event) => {
  if ($("calculatorPrivacyView").contains(event.target)) return;
  if (state.user?.privacyMode?.panicShortcut === "double-tap") lockToCalculator();
});
let lastTouchTapAt = 0;
let lastTouchTapX = 0;
let lastTouchTapY = 0;
document.addEventListener("touchend", (event) => {
  if (state.user?.privacyMode?.panicShortcut !== "double-tap") return;
  if (!$("calculatorPrivacyView").classList.contains("hidden")) return;
  if ($("chatView").classList.contains("hidden")) return;
  if (event.changedTouches.length !== 1 || event.touches.length > 0) {
    lastTouchTapAt = 0;
    return;
  }
  const target = event.target;
  if (target.closest("#calculatorPrivacyView, input, textarea, select, button, a, video, audio, label, [contenteditable]")) {
    lastTouchTapAt = 0;
    return;
  }
  const touch = event.changedTouches[0];
  const now = Date.now();
  const dt = now - lastTouchTapAt;
  const dx = Math.abs(touch.clientX - lastTouchTapX);
  const dy = Math.abs(touch.clientY - lastTouchTapY);
  if (dt > 0 && dt <= 320 && dx <= 36 && dy <= 36) {
    lastTouchTapAt = 0;
    lockToCalculator();
    return;
  }
  lastTouchTapAt = now;
  lastTouchTapX = touch.clientX;
  lastTouchTapY = touch.clientY;
}, { passive: true });
document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || !isAndroidNativeApp() || typeof window.AndroidNative?.postMessage !== "function") return;
  const href = link.getAttribute("href") || "";
  if (!href.startsWith("blob:") && !href.startsWith("data:")) return;
  event.preventDefault();
  const fileName = link.getAttribute("download") || `metagram_file_${Date.now()}`;
  fetch(link.href)
    .then((res) => res.blob())
    .then((blob) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          notifyAndroidNativeBridge({
            type: "download_blob",
            fileName,
            mimeType: blob.type || "application/octet-stream",
            dataUrl: reader.result
          });
        }
      };
      reader.readAsDataURL(blob);
    })
    .catch(() => {});
});
document.addEventListener("keydown", (event) => {
  if ($("calculatorPrivacyView").classList.contains("hidden")) return;
  if (/^\d$/.test(event.key) || ["+", "-", "*", "/", "."].includes(event.key)) {
    event.preventDefault();
    appendCalculatorValue(event.key);
    return;
  }
  if (event.key === "Enter" || event.key === "=") {
    event.preventDefault();
    handleCalculatorEquals();
    return;
  }
  if (event.key === "Backspace") {
    event.preventDefault();
    state.calculatorExpression = state.calculatorExpression.slice(0, -1);
    clearCalculatorResetTimer();
    scheduleCalculatorResetTimer();
    updateCalculatorDisplay();
    updateCalculatorHistory(getCalculatorPreview(state.calculatorExpression));
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    state.calculatorExpression = "";
    clearCalculatorResetTimer();
    updateCalculatorHistory("");
    updateCalculatorDisplay();
  }
});
$("profileBtn").addEventListener("click", () => {
  closeTopbarMenu();
  $("themePreference").value = getThemePreference();
  syncProfileIdentity();
  $("profileAvatarInput").value = "";
  $("privacyCodeInput").value = "";
  $("privacyCurrentPassword").value = "";
  syncPrivacyCodeControls();
  state.emailVerificationToken = "";
  state.emailVerificationExpiresAt = 0;
  state.emailVerificationMethod = "";
  state.profileContactChangeToken = "";
  state.profileContactChangeExpiresAt = 0;
  resetProfileEmailOtp();
  $("profileEditModal").classList.add("hidden");
  $("accountFieldModal").classList.add("hidden");
  $("passwordChangeModal").classList.add("hidden");
  syncPrivacySettings();
  syncProfileSettings();
  syncMessageAutoDeleteSettings();
  $("profileMessage").textContent = "";
  $("profileMessage").classList.remove("success-text");
  $("profileModal").classList.remove("hidden");
});
$("closeProfileBtn").addEventListener("click", () => {
  $("profileEditModal").classList.add("hidden");
  $("accountFieldModal").classList.add("hidden");
  $("passwordChangeModal").classList.add("hidden");
  $("privacyCodeInput").value = "";
  $("privacyCurrentPassword").value = "";
  syncPrivacyCodeControls();
  state.emailVerificationToken = "";
  state.emailVerificationExpiresAt = 0;
  state.emailVerificationMethod = "";
  state.profileContactChangeToken = "";
  state.profileContactChangeExpiresAt = 0;
  resetProfileEmailOtp();
  state.profileContactChallengeRequested = false;
  state.accountField = null;
  state.accountChangeOtpSent = false;
  if (["email-verify", "password-reset", "profile-account-change"].includes(state.googleFlow)) state.googleFlow = null;
  $("profileModal").classList.add("hidden");
});
$("openProfileEditBtn").addEventListener("click", () => {
  syncProfileIdentity();
  $("profileAvatarInput").value = "";
  $("profileEditMessage").textContent = "";
  state.profileContactChallengeRequested = false;
  state.profileContactChangeToken = "";
  state.profileContactChangeExpiresAt = 0;
  $("profileEditModal").classList.remove("hidden");
  $("profileName").focus();
});
$("closeProfileEditBtn").addEventListener("click", () => {
  $("profileEditModal").classList.add("hidden");
  state.profileContactChallengeRequested = false;
  state.profileContactChangeToken = "";
  $("profileName").value = state.user?.displayName || "";
  $("profileStatusInput").value = state.user?.statusText || "";
  $("profileAvatarInput").value = "";
  renderAvatarInto($("profileEditAvatarPreview"), state.user, state.user?.displayName || "");
});
$("cancelProfileEditBtn").addEventListener("click", () => $("closeProfileEditBtn").click());
$("profileEditModal").addEventListener("click", (event) => {
  if (event.target === $("profileEditModal")) $("closeProfileEditBtn").click();
});
$("profileAvatarInput").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    renderAvatarInto($("profileEditAvatarPreview"), state.user, state.user.displayName);
    return;
  }
  $("profileEditAvatarPreview").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="Profile preview">`;
});
function syncAccountChangeMethodOptions() {
  const select = $("accountChangeMethod");
  if (!select || !state.accountField) return;
  const currentMethod = select.value;
  const methods = state.accountField === "email"
    ? [
      ...(state.emailOtpEnabled ? [{ value: "otp", label: "Email verification code" }] : []),
      ...(state.googleClientId ? [{ value: "google", label: "Google account verification" }] : [])
    ]
    : [
      { value: "password", label: "Current password" },
      ...(state.emailOtpEnabled ? [{ value: "otp", label: "Email verification code" }] : []),
      ...(state.googleClientId ? [{ value: "google", label: "Google account verification" }] : [])
    ];
  if (!methods.length) methods.push({ value: "", label: "No verification method available" });
  select.replaceChildren(...methods.map(({ value, label }) => new Option(label, value)));
  const selectedIndex = methods.findIndex((method) => method.value === currentMethod);
  select.selectedIndex = selectedIndex >= 0 ? selectedIndex : 0;
  $("saveAccountFieldBtn").disabled = !select.value;
}

function syncAccountChangeMethodControls() {
  const field = state.accountField;
  const method = $("accountChangeMethod").value;
  const requiresPassword = field === "email" || method === "password";
  $("accountChangePasswordGroup").classList.toggle("hidden", !requiresPassword);
  $("accountChangePasswordHint").classList.toggle("hidden", !requiresPassword);
  $("accountChangePasswordHint").textContent = sessionStorage.getItem("adminUserMode") === "true"
    ? "This is the selected profile's password, not the administrator password. To change user sign-in details with the administrator password, use Admin → Users."
    : "Enter the current password for this account.";
  $("accountChangePassword").required = requiresPassword;
  $("accountChangeOtpPanel").classList.toggle("hidden", method !== "otp");
  const otpCodeRequired = method === "otp" && state.accountChangeOtpSent;
  $("accountChangeOtpCodeGroup").classList.toggle("hidden", !otpCodeRequired);
  $("accountChangeOtpCode").required = otpCodeRequired;
  $("accountChangeOtpCode").disabled = !otpCodeRequired;
  $("accountChangeGooglePanel").classList.toggle("hidden", method !== "google");
  $("saveAccountFieldBtn").classList.toggle("hidden", method === "google");
  $("saveAccountFieldBtn").textContent = method === "otp" && state.accountChangeOtpSent
    ? "Verify and save"
    : method === "otp"
      ? "Send email code"
      : "Save change";
  $("accountChangeOtpHint").textContent = field === "email"
    ? `A verification code will be sent to ${$("accountFieldValue").value.trim() || "the new email address"}.`
    : `A verification code will be sent to ${state.user?.email || "your verified email"}.`;
  $("accountChangeGoogleHint").textContent = field === "email"
    ? "Verify the Google account for the new email. Your current account password is also required."
    : "Verify the Google account linked to your current email.";
  if (method === "google") renderAccountChangeGoogleButton();
  else if (state.googleFlow === "profile-account-change") state.googleFlow = null;
}

function openAccountFieldEditor(field) {
  const details = {
    userId: { title: "Change user ID", label: "New user ID", type: "text", autocomplete: "username", value: state.user?.userId || "" },
    mobile: { title: "Change mobile number", label: "New mobile number", type: "tel", autocomplete: "tel", value: state.user?.mobile || "" },
    email: { title: "Change email address", label: "New email address", type: "email", autocomplete: "email", value: state.user?.email || "" }
  };
  const detail = details[field];
  if (!detail) return;
  state.accountField = field;
  state.accountChangeOtpSent = false;
  $("accountFieldForm").reset();
  $("accountFieldTitle").textContent = detail.title;
  $("accountFieldDescription").textContent = field === "email"
    ? "Enter your current password, then verify the new address with an email code or Google."
    : "Choose one verification method. Email-code verification is available when enabled by the administrator.";
  $("accountFieldLabel").textContent = detail.label;
  $("accountFieldValue").type = detail.type;
  $("accountFieldValue").autocomplete = detail.autocomplete;
  $("accountFieldValue").pattern = field === "userId"
    ? "[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])?"
    : field === "mobile"
      ? "[+0-9 ()-]{7,24}"
      : "";
  $("accountFieldValue").value = detail.value;
  $("accountFieldMessage").textContent = "";
  $("accountFieldMessage").classList.remove("success-text");
  $("accountFieldMessage").classList.add("error-text");
  $("accountChangeOtpCodeGroup").classList.add("hidden");
  $("accountChangeOtpCode").required = false;
  $("accountChangeOtpCode").disabled = true;
  $("accountChangePassword").required = false;
  syncAccountChangeMethodOptions();
  syncAccountChangeMethodControls();
  $("accountFieldModal").classList.remove("hidden");
  $("accountFieldValue").focus();
}

function closeAccountFieldEditor() {
  $("accountFieldModal").classList.add("hidden");
  $("accountFieldForm").reset();
  $("accountChangeOtpCodeGroup").classList.add("hidden");
  $("accountChangeOtpCode").required = false;
  $("accountChangeOtpCode").disabled = true;
  state.accountField = null;
  state.accountChangeOtpSent = false;
  if (state.googleFlow === "profile-account-change") state.googleFlow = null;
}

function finishAccountDetailChange(user) {
  state.user = user;
  cacheCurrentUser();
  syncProfileIdentity();
  closeAccountFieldEditor();
  $("profileEditMessage").textContent = "Account detail updated.";
  $("profileMessage").textContent = "Account detail updated.";
  $("profileMessage").classList.add("success-text");
}

$("profileEditModal").addEventListener("click", (event) => {
  const button = event.target.closest("[data-account-field]");
  if (button) {
    openAccountFieldEditor(button.dataset.accountField);
    return;
  }
  if (event.target.closest("#editChangePasswordBtn")) {
    $("closeProfileEditBtn").click();
    $("openPasswordChangeBtn").click();
    return;
  }
  if (event.target.closest("#profileAdminUsersBtn")) {
    $("adminModeBtn").click();
  }
});
$("accountChangeMethod").addEventListener("change", () => {
  state.accountChangeOtpSent = false;
  $("accountChangeOtpCode").value = "";
  syncAccountChangeMethodControls();
});
$("accountFieldValue").addEventListener("input", () => {
  if (state.accountChangeOtpSent) {
    state.accountChangeOtpSent = false;
    $("accountChangeOtpCode").value = "";
    $("accountChangeOtpCodeGroup").classList.add("hidden");
    $("accountChangeOtpCode").required = false;
    $("accountChangeOtpCode").disabled = true;
    syncAccountChangeMethodControls();
  }
  if ($("accountChangeMethod").value === "otp") {
    $("accountChangeOtpHint").textContent = state.accountField === "email"
      ? `A verification code will be sent to ${$("accountFieldValue").value.trim() || "the new email address"}.`
      : `A verification code will be sent to ${state.user?.email || "your verified email"}.`;
  }
});
$("accountFieldForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const method = $("accountChangeMethod").value;
  if (!method) {
    $("accountFieldMessage").textContent = "No verification method is available. Contact the administrator or configure Google verification.";
    return;
  }
  if (method === "google") {
    $("accountFieldMessage").textContent = "Continue with the Google verification button.";
    return;
  }
  const field = state.accountField;
  const value = $("accountFieldValue").value.trim();
  const currentPassword = $("accountChangePassword").value;
  const button = $("saveAccountFieldBtn");
  button.disabled = true;
  $("accountFieldMessage").textContent = "";
  try {
    let result;
    if (method === "password") {
      result = await api("/api/me/account-details", {
        method: "PATCH",
        body: JSON.stringify({ field, value, currentPassword })
      });
    } else if (!state.accountChangeOtpSent) {
      result = await api("/api/me/account-details/otp/request", {
        method: "POST",
        body: JSON.stringify({ field, value, currentPassword })
      });
      state.accountChangeOtpSent = true;
      syncAccountChangeMethodControls();
      $("accountChangeOtpHint").textContent = `A verification code was sent to ${result.email}. It expires in 10 minutes.`;
      $("accountChangeOtpCode").focus();
      return;
    } else {
      result = await api("/api/me/account-details/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          field,
          value,
          code: $("accountChangeOtpCode").value.trim(),
          currentPassword
        })
      });
    }
    finishAccountDetailChange(result.user);
  } catch (error) {
    $("accountFieldMessage").textContent = error.message;
    if (/expired|request new|too many/i.test(error.message)) {
      state.accountChangeOtpSent = false;
      $("accountChangeOtpCodeGroup").classList.add("hidden");
      $("accountChangeOtpCode").required = false;
      $("accountChangeOtpCode").disabled = true;
    }
  } finally {
    button.disabled = false;
  }
});
$("closeAccountFieldBtn").addEventListener("click", closeAccountFieldEditor);
$("cancelAccountFieldBtn").addEventListener("click", closeAccountFieldEditor);
$("accountFieldModal").addEventListener("click", (event) => {
  if (event.target === $("accountFieldModal")) closeAccountFieldEditor();
});
$("profileEditForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
  const button = $("saveProfileEditBtn");
  button.disabled = true;
  $("profileEditMessage").textContent = "";
  const body = {
    displayName: $("profileName").value.trim(),
    statusText: $("profileStatusInput").value.trim()
  };
  const avatarFile = $("profileAvatarInput").files?.[0];
  try {
    const result = await api("/api/me", { method: "PATCH", body: JSON.stringify(body) });
    state.user = result.user;
    if (avatarFile) {
      const avatarBody = new FormData();
      avatarBody.append("avatar", avatarFile);
      const avatarResponse = await fetch("/api/me/avatar", {
        method: "POST",
        headers: {
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
          ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {})
        },
        body: avatarBody
      });
      const avatarData = await avatarResponse.json().catch(() => ({}));
      if (!avatarResponse.ok) throw new Error(avatarData.error || "Profile photo upload failed.");
      state.user = avatarData.user;
    }
    cacheCurrentUser();
    syncProfileIdentity();
    $("profileEditModal").classList.add("hidden");
    $("profileMessage").textContent = "Profile details updated.";
    $("profileMessage").classList.add("success-text");
    $("profileAvatarInput").value = "";
  } catch (error) {
    $("profileEditMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$("profileEditForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (event.defaultPrevented) return;
  const button = $("saveProfileEditBtn");
  button.disabled = true;
  $("profileEditMessage").textContent = "";
  const body = {
    displayName: $("profileName").value.trim(),
    userId: $("profileUserId").value.trim(),
    mobile: $("profileMobile").value.trim(),
    email: $("profileEmail").value.trim(),
    statusText: $("profileStatusInput").value.trim()
  };
  const hasContactChange = profileContactChanged();
  const avatarFile = $("profileAvatarInput").files?.[0];
  try {
    if (hasContactChange) {
      if (!state.emailOtpEnabled) {
        throw new Error("Email and phone changes require email-code verification. Ask the administrator to enable OTP.");
      }
      if (!state.profileContactChallengeRequested) {
        const request = await api("/api/me/contact-otp/request", {
          method: "POST",
          body: JSON.stringify({
            currentPassword: $("profileContactPassword").value,
            email: body.email,
            mobile: body.mobile
          })
        });
        state.profileContactChallengeRequested = true;
        $("profileContactPassword").required = false;
        $("profileContactOtpFields").classList.remove("hidden");
        $("profileCurrentEmailOtp").required = true;
        $("profileNewEmailOtp").required = Boolean(request.newEmail);
        $("profileContactSecurity").querySelector("small").textContent = request.newEmail
          ? `Codes were sent to ${request.currentEmail} and ${request.newEmail}. They expire in 10 minutes.`
          : `A code was sent to ${request.currentEmail}. It expires in 10 minutes.`;
        $("saveProfileEditBtn").textContent = "Verify codes and save";
        $("profileCurrentEmailOtp").focus();
        return;
      }
      const verified = await api("/api/me/contact-otp/verify", {
        method: "POST",
        body: JSON.stringify({
          email: body.email,
          mobile: body.mobile,
          currentCode: $("profileCurrentEmailOtp").value.trim(),
          newEmailCode: $("profileNewEmailOtp").value.trim()
        })
      });
      state.profileContactChangeToken = verified.contactChangeToken;
      state.profileContactChangeExpiresAt = Date.parse(verified.expiresAt);
    }

    const emailVerificationValid = Boolean(
      state.emailVerificationToken
      && Number.isFinite(state.emailVerificationExpiresAt)
      && state.emailVerificationExpiresAt > Date.now()
    );
    const contactVerificationValid = Boolean(
      state.profileContactChangeToken
      && Number.isFinite(state.profileContactChangeExpiresAt)
      && state.profileContactChangeExpiresAt > Date.now()
    );
    if (avatarFile && !emailVerificationValid && !contactVerificationValid) {
      $("profileEmailVerification").classList.remove("hidden");
      throw new Error("Verify your email with Google or an email code before saving a new profile photo.");
    }

    const result = await api("/api/me", { method: "PATCH", body: JSON.stringify(body) });
    state.user = result.user;
    if (avatarFile) {
      const avatarBody = new FormData();
      avatarBody.append("avatar", avatarFile);
      const avatarResponse = await fetch("/api/me/avatar", {
        method: "POST",
        headers: {
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
          ...(state.privacyToken ? { "X-Privacy-Token": state.privacyToken } : {}),
          ...(state.emailVerificationToken ? { "X-Email-Verification": state.emailVerificationToken } : {}),
          ...(state.profileContactChangeToken ? { "X-Profile-Contact-Change": state.profileContactChangeToken } : {})
        },
        body: avatarBody
      });
      const avatarData = await avatarResponse.json().catch(() => ({}));
      if (!avatarResponse.ok) throw new Error(avatarData.error || "Profile photo upload failed.");
      state.user = avatarData.user;
    }
    cacheCurrentUser();
    syncProfileIdentity();
    $("profileEditModal").classList.add("hidden");
    $("profileMessage").textContent = "Profile details updated.";
    $("profileMessage").classList.add("success-text");
    $("profileContactPassword").value = "";
    $("profileAvatarInput").value = "";
    state.profileContactChallengeRequested = false;
    state.profileContactChangeToken = "";
    state.profileContactChangeExpiresAt = 0;
    state.emailVerificationToken = "";
    state.emailVerificationExpiresAt = 0;
    state.emailVerificationMethod = "";
    resetProfileEmailOtp();
    state.googleFlow = null;
  } catch (error) {
    if (error.status === 409 || (error.status === 401 && /expired|too many/i.test(error.message))) {
      state.profileContactChallengeRequested = false;
      $("profileContactOtpFields").classList.add("hidden");
      $("profileContactPassword").required = true;
      $("profileCurrentEmailOtp").required = false;
      $("profileNewEmailOtp").required = false;
      $("saveProfileEditBtn").textContent = "Save profile";
    }
    $("profileEditMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$("openPasswordChangeBtn").addEventListener("click", () => {
  $("passwordChangeForm").reset();
  $("passwordRecoveryPanel").classList.add("hidden");
  $("passwordChangeForm").classList.remove("hidden");
  $("forgotPasswordBtn").classList.remove("hidden");
  $("passwordChangeMessage").textContent = "";
  $("passwordResetOtpField").classList.add("hidden");
  $("passwordResetOtp").value = "";
  $("recoverPasswordSubmit").disabled = true;
  $("recoveryPasswordNext").value = "";
  $("recoveryPasswordConfirm").value = "";
  state.passwordResetOtpSent = false;
  $("passwordChangeModal").classList.remove("hidden");
  $("passwordCurrent").focus();
});
function closePasswordChangeDialog() {
  $("passwordChangeModal").classList.add("hidden");
  state.passwordResetOtpSent = false;
  if (state.googleFlow === "password-reset") {
    state.googleFlow = null;
  }
}
$("closePasswordChangeBtn").addEventListener("click", closePasswordChangeDialog);
$("passwordChangeModal").addEventListener("click", (event) => {
  if (event.target === $("passwordChangeModal")) closePasswordChangeDialog();
});
$("forgotPasswordBtn").addEventListener("click", () => {
  $("passwordChangeForm").classList.add("hidden");
  $("forgotPasswordBtn").classList.add("hidden");
  $("passwordRecoveryPanel").classList.remove("hidden");
  $("passwordChangeMessage").textContent = "";
  $("recoverPasswordSubmit").textContent = "Reset password with email code";
  $("recoverPasswordSubmit").disabled = true;
  renderPasswordResetGoogleButton();
});
$("sendPasswordResetOtpBtn").addEventListener("click", async () => {
  const button = $("sendPasswordResetOtpBtn");
  button.disabled = true;
  try {
    const result = await api("/api/me/password-reset/request", { method: "POST", body: "{}" });
    state.passwordResetOtpSent = true;
    $("passwordResetOtpField").classList.remove("hidden");
    $("passwordResetOtp").required = true;
    $("recoverPasswordSubmit").textContent = "Reset password with email code";
    $("recoverPasswordSubmit").disabled = false;
    $("passwordRecoveryHint").textContent = `A recovery code was sent to ${result.email}. It expires in 10 minutes.`;
    $("passwordResetOtp").focus();
  } catch (error) {
    state.profileContactChangeToken = "";
    state.profileContactChangeExpiresAt = 0;
    $("passwordChangeMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$("recoverPasswordSubmit").addEventListener("click", async () => {
  $("passwordChangeMessage").textContent = "";
  const newPassword = $("recoveryPasswordNext").value;
  if (newPassword.length < 8 || newPassword.length > 128) {
    $("passwordChangeMessage").textContent = "New password must be between 8 and 128 characters.";
    return;
  }
  if (newPassword !== $("recoveryPasswordConfirm").value) {
    $("passwordChangeMessage").textContent = "New password and confirmation do not match.";
    return;
  }
  if (!state.emailOtpEnabled || !state.passwordResetOtpSent) {
    $("passwordChangeMessage").textContent = "Request an email recovery code first, or verify your Google account.";
    return;
  }
  const button = $("recoverPasswordSubmit");
  button.disabled = true;
  try {
    const result = await api("/api/me/password-reset/verify", {
      method: "POST",
      body: JSON.stringify({ code: $("passwordResetOtp").value.trim(), newPassword })
    });
    state.user = result.user;
    cacheCurrentUser();
    closePasswordChangeDialog();
    $("profileMessage").textContent = "Password updated.";
    $("profileMessage").classList.add("success-text");
  } catch (error) {
    $("passwordChangeMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$("passwordChangeForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const newPassword = $("passwordNext").value;
  if (newPassword !== $("passwordConfirm").value) {
    $("passwordChangeMessage").textContent = "New password and confirmation do not match.";
    return;
  }
  const button = $("changePasswordSubmit");
  button.disabled = true;
  $("passwordChangeMessage").textContent = "";
  try {
    const result = await api("/api/me/password/change", {
      method: "POST",
      body: JSON.stringify({
        currentPassword: $("passwordCurrent").value,
        newPassword
      })
    });
    state.user = result.user;
    cacheCurrentUser();
    closePasswordChangeDialog();
    $("profileMessage").textContent = "Password updated.";
    $("profileMessage").classList.add("success-text");
  } catch (error) {
    $("passwordChangeMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$("themePreference").addEventListener("change", (event) => {
  saveThemePreference(event.currentTarget.value);
});
$("messageAutoDeleteToggle").addEventListener("change", () => {
  $("messageAutoDeleteTtl").disabled = !$("messageAutoDeleteToggle").checked;
  refreshCustomSelect($("messageAutoDeleteTtl"));
  updateMessageAutoDeleteHint();
});
$("messageAutoDeleteTtl").addEventListener("change", () => {
  updateMessageAutoDeleteHint();
});
document.addEventListener("pointerdown", startSidebarUserActionLongPress);
document.addEventListener("pointerup", cancelSidebarUserActionLongPress);
document.addEventListener("pointercancel", cancelSidebarUserActionLongPress);
document.addEventListener("pointermove", cancelSidebarUserActionIfMoved);
document.addEventListener("contextmenu", (event) => {
  const row = event.target.closest(".conversation[data-id], .search-result[data-search-conversation], .search-result[data-hidden-conversation]");
  const conversation = conversationForUserAction(row);
  if (!row || !conversation || conversation.groupId) return;
  event.preventDefault();
  openUserActionMenu(conversation, event.clientX, event.clientY);
});
$("menuBlockUserBtn").addEventListener("click", () => {
  runUserAction(toggleConversationBlock);
});
$("menuLockChatBtn").addEventListener("click", () => {
  runUserAction(toggleConversationLock);
});
$("menuHideChatBtn").addEventListener("click", () => {
  runUserAction(toggleConversationHidden);
});
$("menuDeleteUserBtn").addEventListener("click", () => {
  runUserAction(deleteConversationUser);
});
document.addEventListener("click", (event) => {
  if (event.target.closest("#userActionMenu")) return;
  closeUserActionMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeUserActionMenu();
});
document.querySelectorAll(".install-control").forEach((button) => {
  button.addEventListener("click", () => {
    installApp().catch((error) => alert(error.message));
  });
});
$("updateNowBtn").addEventListener("click", () => {
  performRequiredUpdate();
});
$("sidebarUpdateBtn").addEventListener("click", () => {
  openUpdateModal();
});
$("closeUpdateModalBtn")?.addEventListener("click", () => {
  closeUpdateModal();
});
$("updateCenterCheckBtn")?.addEventListener("click", () => {
  checkUpdatesInModal();
});
$("shareAppBtn").addEventListener("click", () => {
  closeTopbarMenu();
  shareApp().catch((error) => {
    if (error.name !== "AbortError") alert(error.message);
  });
});
$("topbarMenuBtn").addEventListener("click", (event) => {
  event.stopPropagation();
  toggleTopbarMenu();
});
$("forgotHiddenSecretBtn").addEventListener("click", () => {
  closeTopbarMenu();
  recoverHiddenChatSecret().catch((error) => showAppMessage("Recovery failed", error.message));
});
document.addEventListener("click", (event) => {
  if (event.target.closest(".sidebar-fixed-actions")) return;
  closeTopbarMenu();
});
$("backBtn").addEventListener("click", async () => {
  const closingConversationId = state.activeConversation?.id;
  let flushSnapshot = null;
  if (closingConversationId) {
    recordViewedAfterViewingMessages(closingConversationId);
    flushSnapshot = {
      conversation: state.activeConversation,
      messages: [...state.messages],
      viewSessionId: state.activeViewSessionId,
      messageIds: [...state.viewedAfterViewingIds],
      reloadConversations: true
    };
  }
  clearTimeout(state.messageReadTimer);
  state.messageReadTimer = null;
  state.activeConversation = null;
  state.activeViewSessionId = null;
  state.viewedAfterViewingIds.clear();
  state.lockedChatCode = "";
  state.messages = [];
  state.selectionMode = false;
  state.selectedMessageIds.clear();
  $("chatView").classList.remove("conversation-open");
  syncActiveConversationToAndroid("");
  renderHeader();
  renderMessages();
  if (closingConversationId && flushSnapshot) {
    await flushAfterViewingMessages(closingConversationId, flushSnapshot);
  }
});
$("chatView").addEventListener("click", (event) => {
  const tabButton = event.target.closest("[data-main-tab]");
  if (tabButton) setMainTab(tabButton.dataset.mainTab).catch((error) => {
    $("sectionPanelSubtitle").textContent = error.message;
  });
});
$("activeChatsBtn").addEventListener("click", async () => {
  state.conversationView = "active";
  await setMainTab("chats");
});
$("archivedChatsBtn").addEventListener("click", async () => {
  if (state.mainTab !== "chats") await setMainTab("chats");
  state.conversationView = "archived";
  await loadConversations();
});
$("starredViewBtn").addEventListener("click", async () => {
  if (state.mainTab !== "chats") await setMainTab("chats");
  state.conversationView = "starred";
  await loadStarredMessages();
});
$("messageSearchBtn").addEventListener("click", () => setMessageSearchOpen(!state.messageSearch.open));
$("messageSearchInput").addEventListener("input", () => {
  state.messageSearch.query = $("messageSearchInput").value;
  state.messageSearch.index = 0;
  renderMessages({ preserveScroll: true });
});
$("messageSearchDate").addEventListener("change", () => {
  state.messageSearch.date = $("messageSearchDate").value;
  state.messageSearch.index = 0;
  renderMessages({ preserveScroll: true });
});
$("messageSearchPrev").addEventListener("click", () => {
  if (!state.messageSearch.matches.length) return;
  state.messageSearch.index = (state.messageSearch.index - 1 + state.messageSearch.matches.length) % state.messageSearch.matches.length;
  renderMessages({ preserveScroll: true });
});
$("messageSearchNext").addEventListener("click", () => {
  if (!state.messageSearch.matches.length) return;
  state.messageSearch.index = (state.messageSearch.index + 1) % state.messageSearch.matches.length;
  renderMessages({ preserveScroll: true });
});
$("messageSearchClose").addEventListener("click", () => setMessageSearchOpen(false));
$("closeDetailsBtn").addEventListener("click", () => $("detailsModal").classList.add("hidden"));
$("closeStatusViewerBtn").addEventListener("click", closeStatusViewer);
$("statusViewerBody").addEventListener("click", async (event) => {
  const reactionButton = event.target.closest("[data-status-reaction]");
  if (reactionButton && state.activeStatusId) {
    reactionButton.disabled = true;
    try {
      const { status } = await api(`/api/statuses/${encodeURIComponent(state.activeStatusId)}/reactions`, {
        method: "POST",
        body: JSON.stringify({ emoji: reactionButton.dataset.statusReaction })
      });
      const index = state.statuses.findIndex((item) => item.id === status.id);
      if (index >= 0) state.statuses[index] = status;
      openStatusViewer(status);
      renderSectionPanel();
    } catch (error) {
      alert(error.message);
    }
    return;
  }
  const button = event.target.closest("[data-delete-status]");
  if (!button) return;
  if (!await showAppConfirm("Delete this status?", "Delete status")) return;
  button.disabled = true;
  try {
    await api(`/api/statuses/${button.dataset.deleteStatus}`, { method: "DELETE" });
    state.statuses = state.statuses.filter((status) => status.id !== button.dataset.deleteStatus);
    closeStatusViewer();
    if (state.mainTab === "updates") renderSectionPanel();
  } catch (error) {
    button.disabled = false;
    alert(error.message);
  }
});
$("statusViewerBody").addEventListener("submit", async (event) => {
  const form = event.target.closest(".status-reply-form");
  if (!form || !state.activeStatusId) return;
  event.preventDefault();
  const input = form.elements.reply;
  const text = input.value.trim();
  if (!text) {
    input.focus();
    return;
  }
  const sendButton = form.querySelector('button[type="submit"]');
  sendButton.disabled = true;
  try {
    const { status } = await api(`/api/statuses/${encodeURIComponent(state.activeStatusId)}/replies`, {
      method: "POST",
      body: JSON.stringify({ text })
    });
    const index = state.statuses.findIndex((item) => item.id === status.id);
    if (index >= 0) state.statuses[index] = status;
    openStatusViewer(status);
    renderSectionPanel();
  } catch (error) {
    alert(error.message);
    sendButton.disabled = false;
  }
});
$("statusViewerMeta").addEventListener("click", async (event) => {
  const previous = event.target.closest("[data-status-previous]");
  const next = event.target.closest("[data-status-next]");
  if (previous && state.statusViewerIndex > 0) {
    try {
      await showStatusAt(state.statusViewerIndex - 1);
    } catch (error) {
      alert(error.message);
    }
  } else if (next && state.statusViewerIndex < state.statusSequenceIds.length - 1) {
    try {
      await showStatusAt(state.statusViewerIndex + 1);
    } catch (error) {
      alert(error.message);
    }
  }
});
$("groupInfoBtn").addEventListener("click", () => {
  const group = state.activeConversation?.group;
  if (!group) return;
  $("groupNameInput").value = group.name || "";
  $("groupDescriptionInput").value = group.description || "";
  $("groupMessage").textContent = "";
  if ($("groupAfterViewingToggle")) {
    $("groupAfterViewingToggle").checked = isAfterViewingConversation(state.activeConversation);
  }
  renderGroupMembersList();
  $("groupModal").classList.remove("hidden");
});
$("groupAfterViewingToggle")?.addEventListener("change", async (event) => {
  const conversation = state.activeConversation;
  if (!conversation) return;
  try {
    await setConversationDisappearing(conversation.id, event.currentTarget.checked ? -1 : 0);
  } catch (error) {
    event.currentTarget.checked = !event.currentTarget.checked;
    alert(error.message);
  }
});
$("chatOptionsBtn")?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!state.activeConversation) return;
  const menu = $("chatOptionsMenu");
  const open = menu.classList.contains("hidden");
  syncChatOptionsMenu();
  menu.classList.toggle("hidden", !open);
  $("chatOptionsBtn").setAttribute("aria-expanded", String(open));
});
$("chatOptionsMenu")?.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button || !state.activeConversation) return;
  closeChatOptionsMenu();
  if (button.id === "chatAfterViewingMenuBtn") {
    const nextHours = isAfterViewingConversation(state.activeConversation) ? 0 : -1;
    try {
      await setConversationDisappearing(state.activeConversation.id, nextHours);
    } catch (error) {
      alert(error.message);
    }
  } else if (button.id === "chatAiToggleMenuBtn") {
    const conv = state.activeConversation;
    const nextEnabled = !Boolean(conv.aiEnabled);
    try {
      const { conversation } = await api(`/api/conversations/${encodeURIComponent(conv.id)}/preferences`, {
        method: "PATCH",
        body: JSON.stringify({ aiEnabled: nextEnabled })
      });
      Object.assign(conv, conversation);
      const idx = state.conversations.findIndex((item) => item.id === conv.id);
      if (idx >= 0) state.conversations[idx] = conversation;
      cacheConversations();
      syncChatOptionsMenu();
      window.__metagramOnChatAiChange?.(conv.id, Boolean(conversation.aiEnabled));
    } catch (error) {
      alert(error.message);
    }
  } else if (button.id === "chatDisappearingMenuBtn") {
    showContactDetails();
  } else if (button.id === "chatPinMenuBtn") {
    $("pinChatBtn")?.click();
  } else if (button.id === "chatArchiveMenuBtn") {
    $("archiveChatBtn")?.click();
  } else if (button.id === "chatSelectMenuBtn") {
    $("selectMessagesBtn")?.click();
  } else if (button.id === "chatClearMenuBtn") {
    $("clearChatBtn")?.click();
  }
});
document.addEventListener("click", (event) => {
  if (event.target.closest("#chatOptionsMenu, #chatOptionsBtn")) return;
  closeChatOptionsMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeChatOptionsMenu();
});
$("chatIdentity").addEventListener("click", showContactDetails);
$("chatAvatar").addEventListener("click", showContactDetails);
for (const element of [$("chatIdentity"), $("chatAvatar")]) {
  element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    showContactDetails();
  });
}
$("closeContactDetailsBtn").addEventListener("click", () => $("contactDetailsModal").classList.add("hidden"));
$("contactDetailsModal").addEventListener("click", (event) => {
  if (event.target === $("contactDetailsModal")) $("contactDetailsModal").classList.add("hidden");
});
$("contactLockChatBtn").addEventListener("click", async () => {
  try {
    await toggleConversationLock(state.activeConversation);
    if (state.activeConversation) showContactDetails();
    else $("contactDetailsModal").classList.add("hidden");
  } catch (error) {
    await showAppMessage("Could not update chat lock", error.message);
  }
});
$("contactHideChatBtn").addEventListener("click", async () => {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  try {
    await toggleConversationHidden(conversation);
    if (conversation.hidden) $("contactDetailsModal").classList.add("hidden");
    else showContactDetails();
  } catch (error) {
    await showAppMessage("Could not update hidden chat", error.message);
  }
});
$("contactDetailsMenuBtn").addEventListener("click", toggleContactDetailsMenu);
$("contactDetailsMenu").addEventListener("click", async (event) => {
  const action = event.target.closest("button");
  if (!action) return;
  $("contactDetailsMenu").classList.add("hidden");
  $("contactDetailsMenuBtn").setAttribute("aria-expanded", "false");
  if (action.id === "shareContactBtn") {
    openContactShare();
  } else if (action.id === "shareContactOutsideBtn") {
    try {
      await shareContactOutside();
    } catch (error) {
      if (error.name !== "AbortError") alert(error.message);
    }
  } else if (action.id === "editContactNameBtn") {
    $("contactNameForm").classList.remove("hidden");
    $("contactNameInput").focus();
    $("contactNameInput").select();
  }
});
document.addEventListener("click", (event) => {
  if (event.target.closest("#contactDetailsMenu, #contactDetailsMenuBtn")) return;
  $("contactDetailsMenu")?.classList.add("hidden");
  $("contactDetailsMenuBtn")?.setAttribute("aria-expanded", "false");
});
$("contactNameForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const saveButton = event.currentTarget.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  $("contactNameMessage").textContent = "";
  try {
    await updateContactConversationPreferences({ contactName: $("contactNameInput").value.trim() });
    $("contactNameMessage").textContent = "Contact name saved on this account.";
  } catch (error) {
    $("contactNameMessage").textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
});
$("cancelContactNameBtn").addEventListener("click", () => $("contactNameForm").classList.add("hidden"));
$("favoriteContactBtn").addEventListener("click", async () => {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  try {
    await updateContactConversationPreferences({ favorite: !conversation.favorite });
  } catch (error) {
    alert(error.message);
  }
});
$("createGroupWithContactBtn").addEventListener("click", startGroupWithContact);
$("contactMuteSelect").addEventListener("change", async (event) => {
  try {
    await setContactMute(event.currentTarget.value);
  } catch (error) {
    alert(error.message);
  }
});
$("saveContactMuteBtn").addEventListener("click", async () => {
  try {
    await saveCustomContactMute();
  } catch (error) {
    alert(error.message);
  }
});
$("contactAfterViewingToggle")?.addEventListener("change", async (event) => {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  try {
    await setConversationDisappearing(conversation.id, event.currentTarget.checked ? -1 : 0);
  } catch (error) {
    event.currentTarget.checked = !event.currentTarget.checked;
    alert(error.message);
  }
});
$("contactAiToggle")?.addEventListener("change", async (event) => {
  const conversation = currentContactDetailsConversation();
  if (!conversation) return;
  const nextEnabled = event.currentTarget.checked;
  try {
    await updateContactConversationPreferences({ aiEnabled: nextEnabled });
    window.__metagramOnChatAiChange?.(conversation.id, nextEnabled);
  } catch (error) {
    event.currentTarget.checked = !nextEnabled;
    alert(error.message);
  }
});
$("contactDisappearingSelect").addEventListener("change", async (event) => {
  try {
    await setContactDisappearing(event.currentTarget.value);
  } catch (error) {
    alert(error.message);
  }
});
$("saveContactDisappearingBtn").addEventListener("click", async () => {
  try {
    await saveContactDisappearing();
  } catch (error) {
    alert(error.message);
  }
});
$("closeGroupBtn").addEventListener("click", () => $("groupModal").classList.add("hidden"));
$("pinChatBtn").addEventListener("click", async () => {
  if (!state.activeConversation) return;
  const { conversation } = await api(`/api/conversations/${state.activeConversation.id}/preferences`, {
    method: "PATCH",
    body: JSON.stringify({ pinned: !state.activeConversation.pinned })
  });
  state.activeConversation = conversation;
  await loadConversations();
  renderHeader();
});
$("archiveChatBtn").addEventListener("click", async () => {
  if (!state.activeConversation) return;
  const archived = !state.activeConversation.archived;
  await api(`/api/conversations/${state.activeConversation.id}/preferences`, {
    method: "PATCH",
    body: JSON.stringify({ archived })
  });
  state.activeConversation.archived = archived;
  await loadConversations();
  renderHeader();
});
$("selectMessagesBtn").addEventListener("click", () => {
  if (!state.activeConversation) return;
  state.selectionMode = !state.selectionMode;
  if (!state.selectionMode) state.selectedMessageIds.clear();
  renderMessages();
});
$("cancelSelectBtn").addEventListener("click", exitSelectionMode);
$("bulkDeleteBtn").addEventListener("click", async () => {
  if (!state.selectedMessageIds.size) return;
  const result = await api("/api/messages/bulk-delete-for-me", { method: "POST", body: JSON.stringify({ ids: [...state.selectedMessageIds] }) });
  const skipped = new Set(result?.skippedProtectedIds || []);
  state.messages = state.messages.filter((message) => !state.selectedMessageIds.has(message.id) || skipped.has(message.id));
  exitSelectionMode();
  if (skipped.size) {
    alert("Unviewed screenshot alerts cannot be deleted until all participants view them.");
  }
  await loadConversations();
});
$("bulkDeleteEveryoneBtn").addEventListener("click", async () => {
  if (state.selectedMessageIds.size < 2) return;
  if (!await showAppConfirm("Delete selected messages for everyone?", "Delete messages")) return;
  const { deletedIds = [], count = 0, skippedProtectedIds = [] } = await api("/api/messages/bulk-delete-everyone", { method: "POST", body: JSON.stringify({ ids: [...state.selectedMessageIds] }) });
  if (!count) {
    alert(skippedProtectedIds.length
      ? "Unviewed screenshot alerts cannot be deleted until all participants view them."
      : "Selected messages delete from everyone ke liye available nahi hain.");
    updateBulkActions();
    return;
  }
  const deleted = new Set(deletedIds);
  state.messages = state.messages.filter((message) => !deleted.has(message.id));
  exitSelectionMode();
  if (skippedProtectedIds.length) {
    alert("Unviewed screenshot alerts were kept until all participants view them.");
  }
  await loadConversations();
});
$("clearChatBtn").addEventListener("click", async () => {
  if (!state.activeConversation || !await showAppConfirm("Clear this chat from your screen?", "Clear chat")) return;
  const result = await api(`/api/conversations/${state.activeConversation.id}/clear-for-me`, { method: "POST" });
  const skipped = new Set(result?.skippedProtectedIds || []);
  state.messages = skipped.size ? state.messages.filter((message) => skipped.has(message.id)) : [];
  renderMessages();
  if (skipped.size) {
    alert("Unviewed screenshot alerts were kept until all participants view them.");
  }
  await loadConversations();
});
$("searchInput").addEventListener("input", () => {
  const showChats = $("searchInput").value.trim() && state.mainTab !== "chats";
  const switchTab = showChats ? setMainTab("chats") : Promise.resolve();
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(() => {
    switchTab.then(() => searchUsers()).catch((error) => {
      $("searchResults").setAttribute("aria-busy", "false");
      $("searchResults").innerHTML = `<p class="search-feedback">Search failed: ${escapeHtml(error.message)}</p>`;
    });
  }, 180);
});

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(url);
    const fallbackTimer = setTimeout(() => {
      cleanup();
      resolve(0);
    }, 5000);
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      clearTimeout(fallbackTimer);
      cleanup();
      resolve(Number(video.duration || 0));
    };
    video.onerror = () => {
      clearTimeout(fallbackTimer);
      cleanup();
      resolve(0);
    };
    video.src = url;
    video.load();
  });
}

async function validateStatusFile(file) {
  if (!file) return null;
  const name = String(file.name || "").toLowerCase();
  const isImage = file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/.test(name);
  const isVideo = file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm|mkv|avi|3gp|mpeg|mpg)$/.test(name);
  if (isImage) return { kind: "image" };
  if (isVideo) {
    const duration = await getVideoDuration(file);
    return {
      kind: "video",
      duration: duration > 0 ? Math.min(duration, 60) : 60,
      originalDuration: duration > 0 ? duration : null,
      clipTo: 60
    };
  }
  throw new Error("Status me sirf image ya video upload kar sakte hain.");
}

function setStatusUploadProgress(percent = 0, text = "") {
  $("statusUploadProgress").value = Math.max(0, Math.min(100, Number(percent) || 0));
  $("statusUploadText").textContent = text || `${Math.round($("statusUploadProgress").value)}% uploaded`;
  $("statusUploadProgressWrap").classList.toggle("hidden", !text && percent <= 0);
}

function clearStatusFilePreview() {
  if (state.statusPreviewUrl) URL.revokeObjectURL(state.statusPreviewUrl);
  state.statusPreviewUrl = null;
  $("statusFilePreview").innerHTML = "";
  $("statusFilePreview").classList.add("hidden");
  setStatusUploadProgress(0, "");
}

function renderStatusFilePreview(file, meta = {}) {
  if (state.statusPreviewUrl) URL.revokeObjectURL(state.statusPreviewUrl);
  state.statusPreviewUrl = URL.createObjectURL(file);
  const mediaHtml = meta.kind === "video"
    ? `<video src="${state.statusPreviewUrl}" muted playsinline preload="metadata"></video>`
    : `<img src="${state.statusPreviewUrl}" alt="${escapeHtml(file.name)}">`;
  const duration = meta.duration ? ` · ${Math.round(meta.duration)}s` : "";
  $("statusFilePreview").innerHTML = `
    ${mediaHtml}
    <div>
      <strong>${escapeHtml(file.name)}</strong>
      <small>${escapeHtml(formatFileSize(file.size))}${duration}</small>
    </div>
    <button id="clearStatusFileBtn" type="button" title="Remove media">x</button>
  `;
  $("statusFilePreview").classList.remove("hidden");
}

function uploadStatusFile(file, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/upload");
    if (state.token) request.setRequestHeader("Authorization", `Bearer ${state.token}`);
    if (state.privacyToken) request.setRequestHeader("X-Privacy-Token", state.privacyToken);
    request.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      let data = {};
      try {
        data = JSON.parse(request.responseText || "{}");
      } catch {
        reject(new Error("Upload response invalid hai."));
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(data.error || "Upload failed."));
        return;
      }
      resolve(data.media);
    };
    request.onerror = () => reject(new Error("Upload failed. Network check karein."));
    request.send(formData);
  });
}

$("statusImageBtn").addEventListener("click", () => $("statusImageInput").click());
$("statusTextInput").addEventListener("input", () => {
  $("statusCharacterCount").textContent = `${$("statusTextInput").value.length}/500`;
});
$("statusImageInput").addEventListener("change", async () => {
  clearStatusFilePreview();
  const file = $("statusImageInput").files?.[0];
  if (!file) return;
  try {
    const meta = await validateStatusFile(file);
    renderStatusFilePreview(file, meta);
  } catch (error) {
    $("statusImageInput").value = "";
    alert(error.message);
  }
});
$("statusFilePreview").addEventListener("click", (event) => {
  if (!event.target.closest("#clearStatusFileBtn")) return;
  $("statusImageInput").value = "";
  clearStatusFilePreview();
});
$("postStatusBtn").addEventListener("click", async () => {
  const button = $("postStatusBtn");
  button.disabled = true;
  try {
    let media = null;
    const file = $("statusImageInput").files?.[0];
    if (file) {
      const statusFileMeta = await validateStatusFile(file);
      setStatusUploadProgress(0, "Uploading 0%");
      const uploadedMedia = await uploadStatusFile(file, (percent) => setStatusUploadProgress(percent, `Uploading ${percent}%`));
      media = { ...uploadedMedia, ...statusFileMeta };
      setStatusUploadProgress(100, "Upload complete");
    }
    await api("/api/statuses", {
      method: "POST",
      body: JSON.stringify({ text: $("statusTextInput").value, media })
    });
    $("statusTextInput").value = "";
    $("statusCharacterCount").textContent = "0/500";
    $("statusImageInput").value = "";
    clearStatusFilePreview();
    $("statusComposer").dataset.open = "false";
    $("statusComposer").classList.add("hidden");
    await loadStatuses();
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
});
$("attachBtn").addEventListener("click", () => $("fileInput").click());
$("fileInput").addEventListener("change", async (event) => {
  if (!state.activeConversation || !event.target.files.length) return;
  const files = Array.from(event.target.files);
  $("attachBtn").disabled = true;
  try {
    for (const file of files) {
      await sendMediaFile(file);
    }
    setUploadStatus("");
  } catch (error) {
    setUploadStatus("");
    alert(error.message);
  } finally {
    $("attachBtn").disabled = false;
    $("messageForm").classList.remove("uploading");
    event.target.value = "";
  }
});
$("emojiBtn").addEventListener("click", () => {
  $("emojiPicker").classList.toggle("hidden");
});
$("emojiPicker").addEventListener("click", (event) => {
  const button = event.target.closest("[data-emoji]");
  if (!button) return;
  insertEmoji(button.dataset.emoji);
  $("emojiPicker").classList.add("hidden");
});
$("shareSearchInput").addEventListener("input", async () => {
  const q = $("shareSearchInput").value.trim();
  if (q.length < 2) {
    renderShareRecipients();
    return;
  }
  try {
    const { users } = await api(`/api/users/search?q=${encodeURIComponent(q)}`);
    renderShareRecipients(users);
  } catch (error) {
    $("shareMessage").textContent = error.message;
  }
});
$("sendShareBtn").addEventListener("click", () => sendPendingShare());
$("closeShareBtn").addEventListener("click", () => {
  clearPendingShareState();
  $("shareModal").classList.add("hidden");
});
$("voiceBtn").addEventListener("click", () => {
  if (!state.activeConversation) return;
  if (state.recorder?.state === "recording" || state.recorder?.state === "paused") {
    state.recorder.stop();
    return;
  }
  openVoiceRecordingPreview();
});
$("startVoiceRecordBtn").addEventListener("click", () => {
  startVoiceRecording().catch((error) => {
    $("startVoiceRecordBtn").disabled = false;
    state.audioStream?.getTracks().forEach((track) => track.stop());
    state.audioStream = null;
    state.recorder = null;
    $("voiceRecordStatus").textContent = error.message;
  });
});
$("toggleVoicePauseBtn").addEventListener("click", () => {
  try {
    toggleVoiceRecordingPause();
  } catch (error) {
    $("voiceRecordStatus").textContent = error.message;
  }
});
$("stopVoiceRecordBtn").addEventListener("click", () => {
  if (state.recorder?.state === "recording" || state.recorder?.state === "paused") {
    state.audioRecordingCancelled = false;
    state.recorder.stop();
  }
});
$("cancelVoiceRecordBtn").addEventListener("click", cancelVoiceRecording);
$("closeVoicePreviewBtn").addEventListener("click", cancelVoiceRecording);
$("voicePreviewModal").addEventListener("click", (event) => {
  if (event.target === $("voicePreviewModal")) cancelVoiceRecording();
});
$("videoRecordBtn").addEventListener("click", () => {
  if (!state.activeConversation) return;
  openVideoRecordingPreview().catch((error) => {
    state.videoRecordingCancelled = false;
    state.videoStream?.getTracks().forEach((track) => track.stop());
    state.videoStream = null;
    $("videoRecordPreview").srcObject = null;
    $("videoRecordBtn").classList.remove("recording");
    $("videoRecordBtn").setAttribute("aria-pressed", "false");
    $("videoRecordBtn").setAttribute("aria-label", "Record video");
    $("videoRecordBtn").title = "Record video";
    stopRecordingIndicator();
    $("videoPreviewModal").classList.add("hidden");
    setUploadStatus("");
    alert(error.message);
  });
});
$("startVideoRecordBtn").addEventListener("click", () => {
  startVideoRecording().catch((error) => {
    state.videoAudioStream?.getTracks().forEach((track) => track.stop());
    state.videoAudioStream = null;
    if (state.videoCanvasAnimation) cancelAnimationFrame(state.videoCanvasAnimation);
    state.videoCanvasAnimation = null;
    state.videoCanvasStream?.getTracks().forEach((track) => track.stop());
    state.videoCanvasStream = null;
    state.videoCanvas = null;
    state.videoRecorder = null;
    state.videoChunks = [];
    $("startVideoRecordBtn").disabled = false;
    alert(error.message);
  });
});
$("stopVideoRecordBtn").addEventListener("click", () => {
  if (state.videoRecorder?.state === "recording") state.videoRecorder.stop();
});
$("toggleVideoAudioBtn").addEventListener("click", () => {
  if (state.videoRecorder?.state !== "recording") return;
  try {
    setVideoRecordingAudioPaused(!state.videoAudioPaused);
  } catch (error) {
    $("videoRecordStatus").textContent = error.message;
    $("toggleVideoAudioBtn").disabled = true;
  }
});
$("closeVideoPreviewBtn").addEventListener("click", () => {
  cancelVideoRecording();
});
$("cancelVideoRecordBtn").addEventListener("click", () => {
  cancelVideoRecording();
});
$("videoCameraSelect").addEventListener("change", async () => {
  const selector = $("videoCameraSelect");
  selector.disabled = true;
  try {
    await changeVideoRecordingCamera();
  } catch (error) {
    selector.value = state.videoCameraFacingMode;
    alert(error.message);
  } finally {
    selector.disabled = false;
  }
});
$("cameraSelect").addEventListener("change", () => {
  state.cameraFacingMode = $("cameraSelect").value;
  localStorage.setItem("cameraFacingMode", state.cameraFacingMode);
  if (state.call.active && state.call.type === "video") {
    switchCallCamera(state.cameraFacingMode);
  }
});
$("toggleMuteCallBtn")?.addEventListener("click", () => {
  toggleCallMute();
});
$("toggleCameraCallBtn")?.addEventListener("click", () => {
  toggleCallCamera();
});
$("toggleSpeakerCallBtn")?.addEventListener("click", () => {
  toggleCallSpeaker();
});
$("switchCallCameraBtn").addEventListener("click", () => {
  switchCallCamera();
});
$("toggleCallViewBtn").addEventListener("click", () => {
  state.call.viewMode = state.call.viewMode === "swapped" ? "default" : "swapped";
  updateCallViewMode();
});
initCallPipDrag();
$("callBtn").addEventListener("click", () => {
  if (!directPeer()) return;
  startCall("voice").catch((error) => {
    endCall(false);
    alert(error.message);
  });
});
$("videoCallBtn").addEventListener("click", () => {
  if (!directPeer()) return;
  startCall("video").catch((error) => {
    endCall(false);
    alert(error.message);
  });
});
$("acceptCallBtn").addEventListener("click", () => {
  acceptIncomingCall().catch((error) => {
    endCall(true);
    alert(error.message);
  });
});
$("declineCallBtn").addEventListener("click", () => {
  const { conversationId, peerId } = state.call;
  if (conversationId && peerId) state.socket.emit("call:reject", { conversationId, targetUserId: peerId });
  endCall(false, "declined");
});
$("endCallBtn").addEventListener("click", () => endCall(true));
function adjustMessageInputHeight() {
  const input = $("messageInput");
  if (!input || input.tagName !== "TEXTAREA") return;
  input.style.height = "auto";
  const newHeight = Math.min(Math.max(input.scrollHeight, 42), 140);
  input.style.height = `${newHeight}px`;
}

$("messageInput").addEventListener("input", () => {
  adjustMessageInputHeight();
  if (state.activeConversation?.id) {
    saveMessageDraft(state.activeConversation.id, $("messageInput").value);
  }
  if (state.activeConversation && state.socket?.connected) state.socket.emit("typing", { conversationId: state.activeConversation.id, typing: true });
});

$("messageInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("messageForm")?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  }
});

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = event.currentTarget.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  $("authError").textContent = "";
  try {
    const body = Object.fromEntries(new FormData(event.target));
    const result = await api("/api/login", { method: "POST", body: JSON.stringify(body) });
    if (result.admin === true) {
      localStorage.setItem("adminToken", result.token);
      window.location.assign("/vault-6388391842");
      return;
    }
    if (result.emailVerificationRequired) {
      beginPendingEmailVerification(result);
      return;
    }
    await establishSession(result);
  } catch (error) {
    $("authError").textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

$("signupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = $("signupSubmit");
  submitButton.disabled = true;
  $("signupMessage").textContent = "";
  try {
    if (!state.emailOtpEnabled) {
      if (state.manualSignupAvailabilityChecked !== manualSignupAvailabilityKey()
        && !await checkManualSignupAvailability()) {
        return;
      }
      const result = await api("/api/auth/manual-signup", {
        method: "POST",
        body: JSON.stringify(signupFormPayload())
      });
      form.reset();
      state.manualSignupAvailabilityChecked = "";
      $("manualSignupUserIdStatus").textContent = "";
      $("manualSignupUserIdStatus").dataset.state = "";
      resetSignupEmailCode();
      setAuthMode("login");
      $("loginForm").elements.login.value = result.email;
      $("authSuccess").textContent = "Account created. Sign in with your password to verify your email with Google before using the account.";
      $("authSuccess").classList.remove("hidden");
      return;
    }
    if (!state.signupOtpSent) {
      await requestSignupEmailCode(signupFormPayload());
      return;
    }
    const result = await api("/api/auth/email/signup/complete", {
      method: "POST",
      body: JSON.stringify({
        email: state.signupOtpEmail,
        code: $("signupOtpCode").value.trim()
      })
    });
    resetSignupEmailCode();
    await establishSession(result);
  } catch (error) {
    $("signupMessage").textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});
$("manualSignupCheckUserId").addEventListener("click", () => {
  checkManualSignupAvailability();
});
["email", "mobile", "userId"].forEach((fieldName) => {
  $("signupForm").elements[fieldName].addEventListener("input", () => {
    state.manualSignupAvailabilityChecked = "";
    state.manualSignupAvailabilityRequest += 1;
    $("manualSignupUserIdStatus").textContent = "";
    $("manualSignupUserIdStatus").dataset.state = "";
    $("manualSignupUserIdSuggestions").replaceChildren();
    $("manualSignupUserIdSuggestions").classList.add("hidden");
    $("manualSignupCheckUserId").disabled = false;
    $("manualSignupCheckUserId").textContent = "Check availability";
  });
});
$("manualSignupUserIdSuggestions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-manual-user-id-suggestion]");
  if (!button) return;
  $("manualSignupUserId").value = button.dataset.manualUserIdSuggestion;
  $("manualSignupUserId").dispatchEvent(new Event("input", { bubbles: true }));
  checkManualSignupAvailability();
});
$("signupChangeDetails").addEventListener("click", resetSignupEmailCode);
$("signupOtpResend").addEventListener("click", async () => {
  $("signupMessage").textContent = "";
  try {
    await requestSignupEmailCode();
  } catch (error) {
    $("signupMessage").textContent = error.message;
  }
});

$("googleOnboardingForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const submitButton = $("googleOnboardingSubmit");
  submitButton.disabled = true;
  $("googleOnboardingError").textContent = "";
  try {
    if (state.googleOnboardingUserIdChecked !== $("googleOnboardingUserId").value.trim().toLowerCase()
      && !await checkGoogleOnboardingUserId()) {
      return;
    }
    const body = Object.fromEntries(new FormData(form));
    const result = await api("/api/auth/google/complete-profile", {
      method: "POST",
      body: JSON.stringify({ ...body, setupToken: state.googleSetupToken })
    });
    state.googleSetupToken = "";
    $("googleOnboardingOverlay").classList.add("hidden");
    await establishSession(result);
  } catch (error) {
    $("googleOnboardingError").textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

$("googleOnboardingCheckUserId").addEventListener("click", () => {
  checkGoogleOnboardingUserId();
});
$("googleOnboardingUserId").addEventListener("input", () => {
  state.googleOnboardingUserIdChecked = "";
  state.googleOnboardingAvailabilityRequest += 1;
  $("googleOnboardingUserIdStatus").textContent = "";
  $("googleOnboardingUserIdStatus").dataset.state = "";
  $("googleOnboardingUserIdSuggestions").replaceChildren();
  $("googleOnboardingUserIdSuggestions").classList.add("hidden");
  $("googleOnboardingCheckUserId").disabled = false;
  $("googleOnboardingCheckUserId").textContent = "Check availability";
});
$("googleOnboardingUserIdSuggestions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-user-id-suggestion]");
  if (!button) return;
  $("googleOnboardingUserId").value = button.dataset.userIdSuggestion;
  $("googleOnboardingUserId").dispatchEvent(new Event("input", { bubbles: true }));
  checkGoogleOnboardingUserId();
});

$("googleOnboardingOverlay").addEventListener("click", (event) => {
  if (event.target === $("googleOnboardingOverlay")) event.preventDefault();
});
document.addEventListener("keydown", (event) => {
  if (!$("firstLoginEmailVerificationOverlay").classList.contains("hidden") && event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (!$("googleOnboardingOverlay").classList.contains("hidden") && event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

$("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const body = {
    notificationEnabled: $("notificationToggle")?.checked === true,
    messageAutoDelete: {
      enabled: $("messageAutoDeleteToggle").checked,
      ttlHours: Number($("messageAutoDeleteTtl")?.value || 24)
    }
  };
  const privacyBody = {
    enabled: $("privacyModeToggle").checked,
    code: String(form.get("privacyCode") || "").trim(),
    currentPassword: String(form.get("privacyCurrentPassword") || ""),
    autoLockMinutes: Number(form.get("privacyAutoLock") || 0),
    panicShortcut: form.get("privacyPanicShortcut") || "button"
  };
  const deferPrivacyEnable = Boolean(privacyBody.code && privacyBody.enabled && !state.privacyToken);
  try {
    if (privacyBody.enabled && !privacyBody.code && !state.user?.privacyMode?.hasCode) {
      throw new Error("Set a 6-digit calculator lock code and enter your account password first.");
    }
    if (privacyBody.code) {
      const codeSettings = deferPrivacyEnable ? { ...privacyBody, enabled: false } : privacyBody;
      const privacyResult = await api("/api/privacy/settings", { method: "PATCH", body: JSON.stringify(codeSettings) });
      state.user = privacyResult.user;
    }
    const profileResult = await api("/api/me", { method: "PATCH", body: JSON.stringify(body) });
    state.user = profileResult.user;
    const notificationsEnabled = state.user?.notificationEnabled !== false;
    syncNotificationPreferencesToNative({ requestPermission: notificationsEnabled });
    if (!isAndroidNativeApp()) {
      if (notificationsEnabled) {
        requestNotificationPermission().catch(() => {});
      } else {
        unregisterPushSubscription().catch(() => {});
      }
    }
    if (!privacyBody.code || deferPrivacyEnable) {
      const settings = deferPrivacyEnable
        ? { ...privacyBody, code: "", currentPassword: "" }
        : privacyBody;
      const privacyResult = await api("/api/privacy/settings", { method: "PATCH", body: JSON.stringify(settings) });
      state.user = privacyResult.user;
    }
    cacheCurrentUser();
    if (!privacyEnabled()) {
      clearOfflineUnlockCode();
    } else if (/^\d{6}$/.test(privacyBody.code)) {
      cacheOfflineUnlockCode(privacyBody.code);
    }
    if (privacyEnabled() && !state.privacyToken) {
      $("privacyCodeInput").value = "";
      $("profileMessage").textContent = "";
      showCalculatorPrivacy();
      return;
    }
    showChat();
    $("profileAvatarInput").value = "";
    $("privacyCodeInput").value = "";
    $("privacyCurrentPassword").value = "";
    syncPrivacySettings();
    syncMessageAutoDeleteSettings();
    await loadConversations().catch(() => {});
    if (state.activeConversation?.id) {
      const refreshed = state.conversations.find((item) => item.id === state.activeConversation.id);
      if (refreshed) state.activeConversation = refreshed;
      await loadMessages(state.activeConversation.id).catch(() => {});
    }
    $("profileMessage").textContent = "Preferences saved.";
    $("profileMessage").classList.add("success-text");
    state.emailVerificationToken = "";
    state.emailVerificationExpiresAt = 0;
    state.emailVerificationMethod = "";
    resetProfileEmailOtp();
    state.googleFlow = null;
  } catch (error) {
    $("profileMessage").textContent = error.message;
    $("profileMessage").classList.remove("success-text");
  }
});

$("conversationList").addEventListener("click", async (event) => {
  if (consumeSuppressedConversationClick(event)) return;
  const starred = event.target.closest("[data-starred-message]");
  if (starred) {
    await openConversationById(starred.dataset.conversation, starred.dataset.starredMessage);
    return;
  }
  const statusButton = event.target.closest("[data-status]");
  if (statusButton) {
    const status = state.statuses.find((item) => item.id === statusButton.dataset.status);
    if (!status) return;
    await openStatusSequence(status);
    return;
  }
  const button = event.target.closest("[data-id]");
  if (!button) return;
  await openConversationById(button.dataset.id);
});

$("sectionPanelAction").addEventListener("click", () => {
  $("createGroupMessage").textContent = "";
  $("createGroupModal").classList.remove("hidden");
  $("createGroupName").focus();
});
$("sectionPanelContent").addEventListener("click", async (event) => {
  const action = event.target.closest("[data-action]");
  if (action?.dataset.action === "add-status") {
    $("statusComposer").dataset.open = "true";
    $("statusComposer").classList.remove("hidden");
    $("statusTextInput").focus();
    return;
  }
  if (action?.dataset.action === "create-group") {
    $("createGroupMessage").textContent = "";
    $("createGroupModal").classList.remove("hidden");
    $("createGroupName").focus();
    return;
  }
  const statusButton = event.target.closest("[data-section-status]");
  if (statusButton) {
    const status = state.statuses.find((item) => item.id === statusButton.dataset.sectionStatus);
    if (!status) return;
    await openStatusSequence(status);
    return;
  }
  const community = event.target.closest("[data-community-conversation]");
  if (community) {
    await openConversationById(community.dataset.communityConversation);
    $("chatView").classList.add("conversation-open");
    return;
  }
  const callAgain = event.target.closest("[data-call-again]");
  if (callAgain) {
    const conversationId = callAgain.dataset.callAgain;
    const type = callAgain.dataset.callType === "video" ? "video" : "voice";
    await openConversationById(conversationId);
    await startCall(type);
    return;
  }
  const browserTarget = event.target.closest("[data-browser-url]");
  if (browserTarget) {
    openInAppBrowser(browserTarget.dataset.browserUrl);
    return;
  }
  const browserPlusTarget = event.target.closest("[data-browser-plus-url]");
  if (browserPlusTarget) {
    openBrowserPlus(browserPlusTarget.dataset.browserPlusUrl);
    return;
  }
  const callHistory = event.target.closest("[data-call-conversation]");
  if (callHistory) {
    await openConversationById(callHistory.dataset.callConversation);
  }
});
$("sectionPanelContent").addEventListener("submit", (event) => {
  if (event.target?.id === "browserUrlForm") {
    event.preventDefault();
    const input = $("browserUrlInput");
    openInAppBrowser(input?.value || "https://www.google.com");
  }
  if (event.target?.id === "browserPlusUrlForm") {
    event.preventDefault();
    const input = $("browserPlusUrlInput");
    openBrowserPlus(input?.value || "https://www.google.com");
  }
});

function renderCreateGroupMembers() {
  $("createGroupSelectedMembers").innerHTML = state.createGroupMembers.map((user) => `
    <button class="selected-group-member" type="button" data-remove-create-member="${user.id}">
      <span class="avatar">${avatarMarkup(user, "U")}</span>
      <span>${escapeHtml(contactDisplayName(user))}</span>
      <span aria-hidden="true">×</span>
    </button>`).join("");
}

$("createGroupMemberSearch").addEventListener("input", () => {
  clearTimeout(state.createGroupSearchTimer);
  state.createGroupSearchTimer = setTimeout(async () => {
    const query = $("createGroupMemberSearch").value.trim();
    if (query.length < 2) {
      $("createGroupSearchResults").innerHTML = "";
      return;
    }
    try {
      const { users } = await api(`/api/users/search?q=${encodeURIComponent(query)}`);
      state.createGroupSearchResults = users
        .filter((user) => user.id !== state.user.id && !state.createGroupMembers.some((member) => member.id === user.id));
      $("createGroupSearchResults").innerHTML = state.createGroupSearchResults.map((user) => `<button class="create-group-result" type="button" data-add-create-member="${user.id}">
          <span class="avatar">${avatarMarkup(user, "U")}</span>
          <span><strong>${escapeHtml(user.displayName || user.userId)}</strong><small>@${escapeHtml(user.userId)}</small></span>
          <span>+</span>
        </button>`).join("") || `<p class="section-empty">No new people found.</p>`;
    } catch (error) {
      $("createGroupMessage").textContent = error.message;
    }
  }, 220);
});
$("createGroupSearchResults").addEventListener("click", (event) => {
  const button = event.target.closest("[data-add-create-member]");
  if (!button) return;
  const user = state.createGroupSearchResults?.find((item) => item.id === button.dataset.addCreateMember);
  if (!user) return;
  state.createGroupMembers.push(user);
  $("createGroupSearchResults").innerHTML = "";
  $("createGroupMemberSearch").value = "";
  renderCreateGroupMembers();
  state.createGroupSearchResults = [];
});
$("createGroupSelectedMembers").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-create-member]");
  if (!button) return;
  state.createGroupMembers = state.createGroupMembers.filter((user) => user.id !== button.dataset.removeCreateMember);
  renderCreateGroupMembers();
});
$("closeCreateGroupBtn").addEventListener("click", () => $("createGroupModal").classList.add("hidden"));
$("createGroupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (!state.createGroupMembers.length) {
    $("createGroupMessage").textContent = "Add at least one person to create a group.";
    return;
  }
  button.disabled = true;
  try {
    const { conversation } = await api("/api/groups", {
      method: "POST",
      body: JSON.stringify({
        name: $("createGroupName").value,
        description: $("createGroupDescription").value,
        memberIds: state.createGroupMembers.map((user) => user.id)
      })
    });
    state.createGroupMembers = [];
    event.currentTarget.reset();
    renderCreateGroupMembers();
    $("createGroupSearchResults").innerHTML = "";
    $("createGroupModal").classList.add("hidden");
    await setMainTab("chats");
    await openConversationById(conversation.id);
  } catch (error) {
    $("createGroupMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$("searchResults").addEventListener("click", async (event) => {
  if (consumeSuppressedConversationClick(event)) return;
  const hiddenUserButton = event.target.closest("[data-hidden-user]");
  if (hiddenUserButton) {
    try {
      await openHiddenSearchResult(hiddenUserButton.dataset.hiddenUser);
    } catch (error) {
      await showAppMessage("Could not open hidden chat", error.message);
    }
    return;
  }
  if (event.target.closest("[data-recover-hidden-secret]")) {
    try {
      await recoverHiddenChatSecret();
    } catch (error) {
      await showAppMessage("Recovery failed", error.message);
    }
    return;
  }
  const changeCodeButton = event.target.closest("[data-change-hidden-code]");
  if (changeCodeButton) {
    const oldInput = $("oldHiddenCodeInput");
    const newInput = $("newHiddenCodeInput");
    const message = $("hiddenCodeMessage");
    const currentSecret = oldInput.value.trim();
    const newSecret = newInput.value.trim();
    message.classList.remove("success-text");
    if (!currentSecret) {
      message.textContent = "Enter your current secret code.";
      return;
    }
    if (newSecret.length < 4 || newSecret.length > 128) {
      message.textContent = "Secret code must be between 4 and 128 characters.";
      return;
    }
    changeCodeButton.disabled = true;
    try {
      const { user } = await api("/api/me/hidden-secret", {
        method: "PATCH",
        body: JSON.stringify({ currentSecret, newSecret })
      });
      state.user = user;
      oldInput.value = "";
      newInput.value = "";
      message.textContent = "Secret code updated.";
      message.classList.add("success-text");
    } catch (error) {
      message.textContent = error.message;
    } finally {
      changeCodeButton.disabled = false;
    }
    return;
  }
  const hiddenButton = event.target.closest("[data-hidden-conversation]");
  if (hiddenButton) {
    const conversation = state.hiddenConversations.find((item) => item.id === hiddenButton.dataset.hiddenConversation);
    if (conversation) {
      await openConversationById(conversation.id, null, conversation);
      clearSidebarSearch();
    }
    return;
  }
  const searchConversationButton = event.target.closest("[data-search-conversation]");
  if (searchConversationButton) {
    const conversationId = searchConversationButton.dataset.searchConversation;
    const conversation = state.searchConversationMap.get(conversationId);
    const messageId = searchConversationButton.dataset.searchMessage || null;
    if (conversation) await openConversationById(conversationId, messageId, conversation);
    clearSidebarSearch();
    return;
  }
  const button = event.target.closest("[data-user]");
  if (!button) return;
  try {
    await startConversationWithUser(button.dataset.user);
    clearSidebarSearch();
  } catch (error) {
    await showAppMessage("Could not start chat", error.message);
  }
});

$("newChatFab").addEventListener("click", () => openNewChatModal());
$("closeNewChatBtn").addEventListener("click", () => $("newChatModal").classList.add("hidden"));
$("newChatModal").addEventListener("click", (event) => {
  if (event.target === $("newChatModal")) $("newChatModal").classList.add("hidden");
});
$("newChatSearchInput").addEventListener("input", () => searchNewChatContacts());
$("deviceContactsBtn").addEventListener("click", () => matchDeviceContacts());
$("newChatContacts").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-new-chat-user]");
  if (!button) return;
  button.disabled = true;
  try {
    await startConversationWithUser(button.dataset.newChatUser);
  } catch (error) {
    $("newChatMessage").textContent = error.message;
    button.disabled = false;
  }
});

$("messages").addEventListener("click", async (event) => {
  const toggleBannerBtn = event.target.closest("[data-toggle-after-viewing]");
  if (toggleBannerBtn && state.activeConversation) {
    const nextHours = toggleBannerBtn.dataset.toggleAfterViewing === "on" ? -1 : 0;
    try {
      await setConversationDisappearing(state.activeConversation.id, nextHours);
    } catch (error) {
      alert(error.message);
    }
    return;
  }
  if (state.suppressNextMessageClick && !event.target.closest(".reaction-picker")) {
    event.preventDefault();
    event.stopPropagation();
    state.suppressNextMessageClick = false;
    return;
  }
  const replyButton = event.target.closest("[data-reply]");
  if (replyButton) {
    state.replyToMessageId = replyButton.dataset.reply;
    renderReplyComposer();
    $("messageInput").focus();
    return;
  }
  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    const message = state.messages.find((item) => item.id === editButton.dataset.edit);
    if (!message) return;
    state.editingMessageId = message.id;
    $("messageInput").value = message.text || "";
    $("messageInput").focus();
    renderEditComposer();
    return;
  }
  const detailsButton = event.target.closest("[data-details]");
  if (detailsButton) {
    showMessageDetails(detailsButton.dataset.details);
    return;
  }
  const saveMsgButton = event.target.closest("[data-save-msg]");
  if (saveMsgButton) {
    const id = saveMsgButton.dataset.saveMsg;
    const message = state.messages.find((item) => item.id === id);
    const isSaved = Boolean(message?.savedState?.saved);
    const endpoint = isSaved ? `/api/messages/${id}/unsave` : `/api/messages/${id}/save`;
    const res = await api(endpoint, { method: "POST" });
    if (res?.ok && message) {
      message.savedState = res.savedState;
      renderMessages({ preserveScroll: true });
      closeReactionPicker();
    }
    return;
  }
  const starButton = event.target.closest("[data-star]");
  if (starButton) {
    const id = starButton.dataset.star;
    const starred = !(state.user.starredMessageIds || []).includes(id);
    await api(`/api/messages/${id}/star`, { method: "POST", body: JSON.stringify({ starred }) });
    state.user.starredMessageIds = starred
      ? [...new Set([...(state.user.starredMessageIds || []), id])]
      : (state.user.starredMessageIds || []).filter((item) => item !== id);
    cacheCurrentUser();
    renderMessages({ preserveScroll: true });
    return;
  }
  const actionReplyButton = event.target.closest("[data-action-reply]");
  if (actionReplyButton) {
    state.replyToMessageId = actionReplyButton.dataset.actionReply;
    state.reactionPickerMessageId = null;
    renderMessages({ preserveScroll: true });
    $("messageInput").focus();
    return;
  }
  const shareMessageButton = event.target.closest("[data-share-message]");
  if (shareMessageButton) {
    openMessageShare(shareMessageButton.dataset.shareMessage);
    return;
  }
  const shareOutsideButton = event.target.closest("[data-share-outside]");
  if (shareOutsideButton) {
    try {
      await shareMessageOutside(shareOutsideButton.dataset.shareOutside);
    } catch (error) {
      if (error.name !== "AbortError") alert(error.message);
    }
    return;
  }
  const addReactionButton = event.target.closest("[data-add-reaction]");
  if (addReactionButton) {
    const emoji = await showAppInputDialog({
      title: "Add a reaction",
      message: "Enter an emoji to add it to your reaction options.",
      label: "Emoji",
      inputType: "text",
      submitLabel: "Add"
    });
    if (!emoji?.trim()) return;
    const nextEmojis = [...new Set([...(state.user.reactionEmojis || []), emoji.trim()])].slice(0, 12);
    const { user } = await api("/api/me", { method: "PATCH", body: JSON.stringify({ reactionEmojis: nextEmojis }) });
    state.user = user;
    state.socket.emit("message:react", {
      messageId: addReactionButton.dataset.addReaction,
      emoji: emoji.trim()
    });
    state.reactionPickerMessageId = null;
    renderMessages({ preserveScroll: true });
    return;
  }
  const reactionButton = event.target.closest("[data-react]");
  if (reactionButton) {
    state.socket.emit("message:react", {
      messageId: reactionButton.dataset.react,
      emoji: reactionButton.dataset.emoji
    });
    state.reactionPickerMessageId = null;
    renderMessages({ preserveScroll: true });
    return;
  }
  const checkbox = event.target.closest("[data-select-message]");
  if (checkbox) {
    if (checkbox.checked) state.selectedMessageIds.add(checkbox.dataset.selectMessage);
    else state.selectedMessageIds.delete(checkbox.dataset.selectMessage);
    renderMessages();
    return;
  }
  const article = event.target.closest("[data-message]");
  const imageEl = event.target.closest("img.message-image");
  if (imageEl && !state.selectionMode && !event.target.closest("button, a, .reaction-picker")) {
    const messageId = imageEl.dataset.imageViewerMessage || article?.dataset.message || "";
    const message = state.messages.find((item) => item.id === messageId);
    const src = message?.media?.url || imageEl.getAttribute("src") || "";
    if (src) {
      event.preventDefault();
      openImageViewer(messageId, src);
      return;
    }
  }
  if (state.selectionMode && article && !event.target.closest("button, a")) {
    const id = article.dataset.message;
    if (article.dataset.protected === "true") return;
    if (state.selectedMessageIds.has(id)) state.selectedMessageIds.delete(id);
    else state.selectedMessageIds.add(id);
    renderMessages();
    return;
  }
  if (article && state.reactionPickerMessageId && !event.target.closest("button, a, .reaction-picker")) {
    state.reactionPickerMessageId = null;
    state.deleteOptionsMessageId = null;
    renderMessages({ preserveScroll: true });
    return;
  }
  const deleteOptionsButton = event.target.closest("[data-delete-options]");
  if (deleteOptionsButton) {
    state.reactionPickerMessageId = deleteOptionsButton.dataset.deleteOptions;
    state.deleteOptionsMessageId = state.deleteOptionsMessageId === deleteOptionsButton.dataset.deleteOptions
      ? null
      : deleteOptionsButton.dataset.deleteOptions;
    renderMessages({ preserveScroll: true });
    return;
  }
  const retryButton = event.target.closest("[data-retry-message]");
  if (retryButton) {
    state.reactionPickerMessageId = null;
    state.deleteOptionsMessageId = null;
    retryFailedMessage(retryButton.dataset.retryMessage);
    return;
  }
  const deleteEveryoneButton = event.target.closest("[data-delete-everyone]");
  if (deleteEveryoneButton) {
    const id = deleteEveryoneButton.dataset.deleteEveryone;
    if (!await showAppConfirm("Delete this message for everyone?", "Delete message")) return;
    try {
      await api(`/api/messages/${id}/delete-everyone`, { method: "POST" });
    } catch (error) {
      alert(error.message);
      return;
    }
    state.messages = state.messages.filter((message) => message.id !== id);
    state.selectedMessageIds.delete(id);
    state.reactionPickerMessageId = null;
    state.deleteOptionsMessageId = null;
    cacheMessages(state.activeConversation?.id);
    renderMessages();
    await loadConversations();
    return;
  }
  const button = event.target.closest("[data-delete-for-me]");
  if (!button) return;
  const id = button.dataset.deleteForMe;
  const targetMessage = state.messages.find((message) => message.id === id);
  if (targetMessage?.pending || targetMessage?.deliveryFailed || String(id).startsWith("pending-")) {
    const outboxMatch = targetMessage?.clientMessageId
      ? state.offlineOutbox.find((item) => item.clientMessageId === targetMessage.clientMessageId)
      : null;
    const mediaRecordId = targetMessage?.media?.pendingMediaId || outboxMatch?.pendingMediaId || outboxMatch?.uploadedMediaId;
    if (targetMessage?.clientMessageId) {
      clearMediaUploadProgress(targetMessage.clientMessageId);
      removeFromOfflineOutbox(targetMessage.clientMessageId);
    }
    if (mediaRecordId) deleteOfflineMediaRecord(mediaRecordId).catch(() => {});
    state.messages = state.messages.filter((message) => message.id !== id);
    state.reactionPickerMessageId = null;
    state.deleteOptionsMessageId = null;
    cacheMessages(state.activeConversation?.id);
    renderMessages();
    state.conversations = mergeOutboxIntoConversations(state.conversations);
    cacheConversations();
    renderConversations();
    return;
  }
  try {
    await api(`/api/messages/${id}/delete-for-me`, { method: "POST" });
  } catch (error) {
    alert(error.message);
    return;
  }
  state.messages = state.messages.filter((message) => message.id !== id);
  state.reactionPickerMessageId = null;
  state.deleteOptionsMessageId = null;
  cacheMessages(state.activeConversation?.id);
  renderMessages();
});

$("messages").addEventListener("pointerdown", startReactionLongPress);
$("messages").addEventListener("pointerup", clearReactionLongPress);
$("messages").addEventListener("pointerleave", clearReactionLongPress);
$("messages").addEventListener("pointercancel", clearReactionLongPress);
$("messages").addEventListener("contextmenu", (event) => {
  const article = event.target.closest("[data-message]");
  if (!article || article.dataset.systemEvent === "true" || event.target.closest("button, a, input, label")) return;
  event.preventDefault();
  clearReactionLongPress();
  openReactionPicker(article.dataset.message, {
    toggle: false,
    anchorPoint: { x: event.clientX, y: event.clientY }
  });
});

document.addEventListener("click", (event) => {
  if (!state.reactionPickerMessageId) return;
  if (state.suppressNextMessageClick) return;
  if (event.target.closest(".reaction-picker")) return;
  closeReactionPicker();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.reactionPickerMessageId) {
    closeReactionPicker();
  }
});

let reactionPickerPositionRaf = 0;
function scheduleReactionPickerReposition({ closeIfOffscreen = false } = {}) {
  if (!state.reactionPickerMessageId || reactionPickerPositionRaf) return;
  reactionPickerPositionRaf = requestAnimationFrame(() => {
    reactionPickerPositionRaf = 0;
    if (!state.reactionPickerMessageId) return;
    if (closeIfOffscreen) {
      const messagesEl = $("messages");
      const article = messagesEl?.querySelector(`[data-message="${CSS.escape(state.reactionPickerMessageId)}"]`);
      if (!article || !messagesEl) {
        closeReactionPicker();
        return;
      }
      const listRect = messagesEl.getBoundingClientRect();
      const articleRect = article.getBoundingClientRect();
      if (articleRect.bottom < listRect.top || articleRect.top > listRect.bottom) {
        closeReactionPicker();
        return;
      }
    }
    positionReactionPicker();
  });
}

window.addEventListener("resize", () => scheduleReactionPickerReposition());
window.visualViewport?.addEventListener("resize", () => scheduleReactionPickerReposition());
window.visualViewport?.addEventListener("scroll", () => scheduleReactionPickerReposition());
$("messages").addEventListener("scroll", () => scheduleReactionPickerReposition({ closeIfOffscreen: true }), { passive: true });

$("messageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.activeConversation) return;
  if (state.activeConversation.blockedByMe || state.activeConversation.blockedMe) {
    alert(state.activeConversation.blockedByMe ? "Unblock this user before sending a message." : "You cannot message this user.");
    return;
  }
  const text = $("messageInput").value;
  if (!text.trim()) return;
  if (state.editingMessageId) {
    api(`/api/messages/${state.editingMessageId}`, { method: "PATCH", body: JSON.stringify({ text }) })
      .then(({ message }) => {
        const index = state.messages.findIndex((item) => item.id === message.id);
        if (index >= 0) state.messages[index] = message;
        cancelEditComposer();
        renderMessages({ preserveScroll: true });
        loadConversations();
      })
      .catch((error) => alert(error.message));
    return;
  }
  sendTextMessage(state.activeConversation.id, text, state.replyToMessageId);
  $("messageInput").value = "";
  saveMessageDraft(state.activeConversation.id, "");
  clearReplyComposer();
});

$("cancelReplyBtn").addEventListener("click", clearReplyComposer);
$("cancelEditBtn").addEventListener("click", cancelEditComposer);

$("groupMembersList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-group-member]");
  if (!button || !state.activeConversation?.groupId) return;
  await api(`/api/groups/${state.activeConversation.groupId}/members/${button.dataset.removeGroupMember}`, { method: "DELETE" });
  await loadConversations();
  state.activeConversation = state.conversations.find((item) => item.id === state.activeConversation.id);
  renderGroupMembersList();
  renderHeader();
});

$("groupMemberInput").addEventListener("change", async () => {
  const query = $("groupMemberInput").value.trim();
  if (!query || !state.activeConversation?.groupId) return;
  const { users } = await api(`/api/users/search?q=${encodeURIComponent(query)}`);
  const user = users[0];
  if (!user) {
    $("groupMessage").textContent = "User not found.";
    return;
  }
  await api(`/api/groups/${state.activeConversation.groupId}/members`, {
    method: "POST",
    body: JSON.stringify({ memberId: user.id })
  });
  $("groupMemberInput").value = "";
  await loadConversations();
  state.activeConversation = state.conversations.find((item) => item.id === state.activeConversation.id);
  renderGroupMembersList();
  renderHeader();
});

$("groupFormUser").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.activeConversation?.groupId) return;
  const { group } = await api(`/api/groups/${state.activeConversation.groupId}`, {
    method: "PATCH",
    body: JSON.stringify({
      name: $("groupNameInput").value,
      description: $("groupDescriptionInput").value
    })
  });
  state.activeConversation.group = group;
  $("groupMessage").textContent = "Group saved.";
  await loadConversations();
  renderHeader();
});

$("leaveGroupBtn").addEventListener("click", async () => {
  if (!state.activeConversation?.groupId || !await showAppConfirm("Leave this group?", "Leave group")) return;
  await api(`/api/groups/${state.activeConversation.groupId}/leave`, { method: "POST" });
  $("groupModal").classList.add("hidden");
  state.activeConversation = null;
  await loadConversations();
  renderHeader();
  renderMessages();
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.installPrompt = event;
  setInstallButtonsVisible(true);
});

window.addEventListener("appinstalled", () => {
  state.installPrompt = null;
  setInstallButtonsVisible(false);
  ensureTopbarControlsVisible();
});

async function handleNetworkOnline({ force = false } = {}) {
  state.deviceOffline = false;
  state.networkOnline = true;
  clearTimeout(state.backendProbeTimer);
  state.backendProbeTimer = null;
  const hadPendingOutbox = state.user && getPendingOutboxItemsForUser().length > 0;
  updateNetworkStatusBanner();
  if (!state.token || !state.user) return;
  if (state.needsPostOfflineProfileSync) {
    await syncPostOfflineState().catch(() => {});
  }
  if (privacyEnabled() && !state.privacyToken) {
    await refreshPrivacyTokenFromCachedPin().catch(() => false);
  }
  connectSocket();
  await flushOfflineOutbox({ force }).catch(() => {});
  await loadConversations().catch(() => {});
  if (state.activeConversation?.id) {
    await loadMessages(state.activeConversation.id, true).catch(() => {});
  }
  if (hadPendingOutbox && state.serverReachable && getPendingOutboxItemsForUser().length === 0) {
    showConnectionRestoredBannerBrief();
  }
  updateNetworkStatusBanner();
}

function handleNetworkOffline() {
  state.deviceOffline = true;
  state.networkOnline = false;
  state.serverReachable = false;
  clearTimeout(state.outboxRetryTimer);
  state.outboxRetryTimer = null;
  clearTimeout(state.backendProbeTimer);
  state.backendProbeTimer = null;
  updateNetworkStatusBanner();
}

window.__metagramNetworkConnectivityChanged = (online) => {
  if (online) handleNetworkOnline({ force: true }).catch(() => {});
  else handleNetworkOffline();
};

window.addEventListener("online", () => {
  handleNetworkOnline({ force: true }).catch(() => {});
});

window.addEventListener("offline", handleNetworkOffline);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && navigator.onLine !== false) {
    if (!state.serverReachable || state.needsPostOfflineProfileSync || getPendingOutboxItemsForUser().length) {
      handleNetworkOnline().catch(() => {});
    }
  }
});

window.addEventListener("focus", () => {
  if (navigator.onLine !== false) {
    if (!state.serverReachable || state.needsPostOfflineProfileSync || getPendingOutboxItemsForUser().length) {
      handleNetworkOnline().catch(() => {});
    }
  }
});

const imageViewerState = {
  open: false,
  items: [],
  index: 0,
  scale: 1,
  tx: 0,
  ty: 0,
  minScale: 1,
  maxScale: 5,
  pointers: new Map(),
  pinchStartDist: 0,
  pinchStartScale: 1,
  dragStartX: 0,
  dragStartY: 0,
  dragStartTx: 0,
  dragStartTy: 0,
  lastTapAt: 0,
  lastTapX: 0,
  lastTapY: 0,
  lastCaptureSentAt: 0,
  previousFocus: null
};

function getConversationImageViewerItems() {
  const items = [];
  for (const message of state.messages || []) {
    if (!message || message.media?.kind !== "image") continue;
    if ((message.deletedFor || []).includes(state.user?.id)) continue;
    const url = message.media.url
      || (message.media.pendingMediaId ? offlineMediaPreviewUrls.get(message.media.pendingMediaId) : "")
      || "";
    if (!url) continue;
    items.push({
      messageId: message.id,
      url,
      name: message.media.originalName || "Image",
      createdAt: message.createdAt
    });
  }
  return items;
}

function clampImageViewerOffsets() {
  const stage = $("imageViewerStage");
  const img = $("imageViewerImg");
  if (!stage || !img || imageViewerState.scale <= 1) {
    imageViewerState.tx = 0;
    imageViewerState.ty = 0;
    return;
  }
  const baseWidth = img.clientWidth || stage.clientWidth;
  const baseHeight = img.clientHeight || stage.clientHeight;
  const maxTx = Math.max(0, ((baseWidth * imageViewerState.scale) - stage.clientWidth) / 2);
  const maxTy = Math.max(0, ((baseHeight * imageViewerState.scale) - stage.clientHeight) / 2);
  imageViewerState.tx = Math.min(maxTx, Math.max(-maxTx, imageViewerState.tx));
  imageViewerState.ty = Math.min(maxTy, Math.max(-maxTy, imageViewerState.ty));
}

function applyImageViewerTransform({ dragging = false } = {}) {
  const img = $("imageViewerImg");
  if (!img) return;
  clampImageViewerOffsets();
  img.classList.toggle("dragging", dragging);
  img.style.transform = `translate3d(${imageViewerState.tx}px, ${imageViewerState.ty}px, 0) scale(${imageViewerState.scale})`;
  const resetBtn = $("imageViewerResetZoomBtn");
  if (resetBtn) {
    const zoomed = imageViewerState.scale > 1.02;
    resetBtn.classList.toggle("hidden", !zoomed);
    resetBtn.textContent = `${imageViewerState.scale.toFixed(1)}x`;
  }
}

function resetImageViewerZoom() {
  imageViewerState.scale = 1;
  imageViewerState.tx = 0;
  imageViewerState.ty = 0;
  applyImageViewerTransform();
}

function setImageViewerScale(nextScale, focusClientX = null, focusClientY = null, { dragging = false } = {}) {
  const clamped = Math.min(imageViewerState.maxScale, Math.max(imageViewerState.minScale, nextScale));
  const stage = $("imageViewerStage");
  if (stage && focusClientX !== null && focusClientY !== null && clamped !== imageViewerState.scale) {
    const rect = stage.getBoundingClientRect();
    const ox = focusClientX - (rect.left + rect.width / 2);
    const oy = focusClientY - (rect.top + rect.height / 2);
    const ratio = clamped / imageViewerState.scale;
    imageViewerState.tx = (imageViewerState.tx - ox) * ratio + ox;
    imageViewerState.ty = (imageViewerState.ty - oy) * ratio + oy;
  }
  imageViewerState.scale = clamped;
  applyImageViewerTransform({ dragging });
}

function renderActiveImageViewerItem() {
  const item = imageViewerState.items[imageViewerState.index];
  const img = $("imageViewerImg");
  const loading = $("imageViewerLoading");
  const errorEl = $("imageViewerError");
  const titleEl = $("imageViewerTitle");
  const counterEl = $("imageViewerCounter");
  const prevBtn = $("imageViewerPrevBtn");
  const nextBtn = $("imageViewerNextBtn");
  if (!item || !img) return;

  resetImageViewerZoom();
  if (titleEl) titleEl.textContent = item.name || "Image";
  if (counterEl) {
    counterEl.textContent = imageViewerState.items.length > 1
      ? `${imageViewerState.index + 1} / ${imageViewerState.items.length}`
      : "";
  }
  const hasMultiple = imageViewerState.items.length > 1;
  if (prevBtn) {
    prevBtn.classList.toggle("hidden", !hasMultiple);
    prevBtn.disabled = imageViewerState.index <= 0;
  }
  if (nextBtn) {
    nextBtn.classList.toggle("hidden", !hasMultiple);
    nextBtn.disabled = imageViewerState.index >= imageViewerState.items.length - 1;
  }
  if (errorEl) errorEl.classList.add("hidden");
  if (loading) loading.classList.remove("hidden");
  img.style.visibility = "hidden";
  img.alt = item.name || "Image preview";
  if (img.getAttribute("src") === item.url && img.complete) {
    if (loading) loading.classList.add("hidden");
    if (img.naturalWidth > 0) {
      img.style.visibility = "visible";
    } else if (errorEl) {
      errorEl.classList.remove("hidden");
    }
    return;
  }
  img.src = item.url;
}

function openImageViewer(messageId, fallbackUrl = "") {
  const modal = $("imageViewerModal");
  if (!modal) return;
  const items = getConversationImageViewerItems();
  let startIndex = items.findIndex((item) => item.messageId === messageId);
  if (startIndex < 0 && fallbackUrl) {
    items.push({ messageId: messageId || "preview", url: fallbackUrl, name: "Image", createdAt: new Date().toISOString() });
    startIndex = items.length - 1;
  }
  if (!items.length || startIndex < 0) return;

  imageViewerState.items = items;
  imageViewerState.index = startIndex;
  imageViewerState.open = true;
  imageViewerState.pointers.clear();
  imageViewerState.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.classList.add("image-viewer-open");
  modal.classList.remove("hidden");
  modal.classList.add("opening");
  requestAnimationFrame(() => {
    modal.classList.remove("opening");
    modal.focus({ preventScroll: true });
  });
  renderActiveImageViewerItem();
}

function closeImageViewer() {
  const modal = $("imageViewerModal");
  if (!modal || modal.classList.contains("hidden")) return;
  imageViewerState.open = false;
  imageViewerState.pointers.clear();
  modal.classList.add("hidden");
  modal.classList.remove("opening");
  document.body.classList.remove("image-viewer-open");
  resetImageViewerZoom();
  if (imageViewerState.previousFocus?.focus) {
    try { imageViewerState.previousFocus.focus({ preventScroll: true }); } catch {}
  }
  imageViewerState.previousFocus = null;
}

function stepImageViewer(delta) {
  if (!imageViewerState.open || imageViewerState.items.length < 2) return;
  const nextIndex = Math.min(imageViewerState.items.length - 1, Math.max(0, imageViewerState.index + delta));
  if (nextIndex === imageViewerState.index) return;
  imageViewerState.index = nextIndex;
  renderActiveImageViewerItem();
}

function initImageViewer() {
  const modal = $("imageViewerModal");
  const stage = $("imageViewerStage");
  const img = $("imageViewerImg");
  if (!modal || !stage || !img) return;

  img.addEventListener("load", () => {
    $("imageViewerLoading")?.classList.add("hidden");
    $("imageViewerError")?.classList.add("hidden");
    img.style.visibility = "visible";
    applyImageViewerTransform();
  });

  img.addEventListener("error", () => {
    $("imageViewerLoading")?.classList.add("hidden");
    img.style.visibility = "hidden";
    $("imageViewerError")?.classList.remove("hidden");
  });

  $("closeImageViewerBtn")?.addEventListener("click", closeImageViewer);
  $("imageViewerResetZoomBtn")?.addEventListener("click", resetImageViewerZoom);
  $("imageViewerPrevBtn")?.addEventListener("click", () => stepImageViewer(-1));
  $("imageViewerNextBtn")?.addEventListener("click", () => stepImageViewer(1));
  modal.querySelectorAll("[data-image-viewer-close]").forEach((el) => {
    el.addEventListener("click", closeImageViewer);
  });

  stage.addEventListener("wheel", (event) => {
    if (!imageViewerState.open) return;
    event.preventDefault();
    const step = event.deltaY < 0 ? 0.35 : -0.35;
    setImageViewerScale(imageViewerState.scale + step, event.clientX, event.clientY);
  }, { passive: false });

  stage.addEventListener("pointerdown", (event) => {
    if (!imageViewerState.open) return;
    try { stage.setPointerCapture?.(event.pointerId); } catch {}
    imageViewerState.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (imageViewerState.pointers.size === 2) {
      const [a, b] = [...imageViewerState.pointers.values()];
      imageViewerState.pinchStartDist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      imageViewerState.pinchStartScale = imageViewerState.scale;
    } else if (imageViewerState.pointers.size === 1) {
      imageViewerState.dragStartX = event.clientX;
      imageViewerState.dragStartY = event.clientY;
      imageViewerState.dragStartTx = imageViewerState.tx;
      imageViewerState.dragStartTy = imageViewerState.ty;
    }
  });

  stage.addEventListener("pointermove", (event) => {
    if (!imageViewerState.open || !imageViewerState.pointers.has(event.pointerId)) return;
    imageViewerState.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (imageViewerState.pointers.size === 2) {
      const [a, b] = [...imageViewerState.pointers.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const nextScale = imageViewerState.pinchStartScale * (dist / imageViewerState.pinchStartDist);
      setImageViewerScale(nextScale, midX, midY, { dragging: true });
    } else if (imageViewerState.pointers.size === 1 && imageViewerState.scale > 1.02) {
      imageViewerState.tx = imageViewerState.dragStartTx + (event.clientX - imageViewerState.dragStartX);
      imageViewerState.ty = imageViewerState.dragStartTy + (event.clientY - imageViewerState.dragStartY);
      applyImageViewerTransform({ dragging: true });
    }
  });

  const endPointer = (event) => {
    if (!imageViewerState.pointers.has(event.pointerId)) return;
    const wasSingle = imageViewerState.pointers.size === 1;
    imageViewerState.pointers.delete(event.pointerId);
    if (wasSingle && event.type === "pointerup") {
      const moveDist = Math.hypot(event.clientX - imageViewerState.dragStartX, event.clientY - imageViewerState.dragStartY);
      if (moveDist < 12) {
        const now = Date.now();
        if (now - imageViewerState.lastTapAt < 300 && Math.hypot(event.clientX - imageViewerState.lastTapX, event.clientY - imageViewerState.lastTapY) < 40) {
          if (imageViewerState.scale > 1.05) {
            resetImageViewerZoom();
          } else {
            setImageViewerScale(2.5, event.clientX, event.clientY);
          }
          imageViewerState.lastTapAt = 0;
        } else {
          imageViewerState.lastTapAt = now;
          imageViewerState.lastTapX = event.clientX;
          imageViewerState.lastTapY = event.clientY;
        }
      } else if (imageViewerState.scale <= 1.02 && Math.abs(event.clientX - imageViewerState.dragStartX) > 65 && Math.abs(event.clientY - imageViewerState.dragStartY) < 60) {
        stepImageViewer(event.clientX < imageViewerState.dragStartX ? 1 : -1);
      }
    }
    if (imageViewerState.scale < 1.02) resetImageViewerZoom();
    else applyImageViewerTransform({ dragging: false });
  };

  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);

  document.addEventListener("keydown", (event) => {
    if (!imageViewerState.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeImageViewer();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepImageViewer(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepImageViewer(1);
    }
  });
}

window.__metagramOnNativeCapture = async (eventKind = "screenshot") => {
  try {
    const normalizedKind = eventKind === "screen_recording" ? "screen_recording" : "screenshot";
    const privacyVisible = !$("calculatorPrivacyView")?.classList.contains("hidden");
    const chatVisible = !$("chatView")?.classList.contains("hidden");
    const convOpen = $("chatView")?.classList.contains("conversation-open") || imageViewerState.open;
    const conversationId = state.activeConversation?.id;
    if (privacyVisible || !chatVisible || !convOpen || !conversationId || !state.user?.id) {
      return { ok: false, skipped: true };
    }
    const now = Date.now();
    if (now - imageViewerState.lastCaptureSentAt < 1500) {
      return { ok: true, deduplicated: true };
    }
    imageViewerState.lastCaptureSentAt = now;
    const clientEventId = `native_${normalizedKind}_${now}_${Math.random().toString(36).slice(2, 8)}`;
    return await api(`/api/conversations/${conversationId}/capture-event`, {
      method: "POST",
      body: JSON.stringify({
        eventKind: normalizedKind,
        clientEventId,
        source: "android_native"
      })
    });
  } catch (error) {
    return { ok: false, error: error?.message || "Capture event failed" };
  }
};

window.__metagramApp = {
  api,
  getUser: () => state.user || null,
  setUser: (user) => {
    state.user = user;
    cacheCurrentUser();
    if ($("meHandle")) $("meHandle").textContent = user?.userId ? `@${user.userId}` : "";
    if ($("profileSummaryUserId")) $("profileSummaryUserId").textContent = user?.userId ? `@${user.userId}` : "";
  },
  getActiveConversation: () => state.activeConversation || null,
  getActiveMessages: () => state.messages || [],
  getConversations: () => state.conversations || [],
  isVelonaAiEnabled: () => Boolean(state.velonaAiEnabled),
  isCallActive: () => Boolean(state.call?.active),
  toggleMute: () => toggleCallMute(),
  toggleCamera: () => toggleCallCamera(),
  endCall: (notify = true) => endCall(notify),
  startConversationWithUser: (userId) => startConversationWithUser(userId),
  openImageViewer: (messageId, fallbackUrl = "") => openImageViewer(messageId, fallbackUrl),
  closeImageViewer: () => closeImageViewer(),
  getImageViewerState: () => ({
    open: imageViewerState.open,
    index: imageViewerState.index,
    total: imageViewerState.items.length,
    scale: imageViewerState.scale,
    tx: imageViewerState.tx,
    ty: imageViewerState.ty
  })
};

initImageViewer();
renderEmojiPicker();
if ($("cameraSelect")) $("cameraSelect").value = state.cameraFacingMode;
enhanceNativeSelects();
initAccountManagementHandlers();
state.bootstrapPromise = bootstrap();
