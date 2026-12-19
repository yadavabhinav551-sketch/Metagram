/* Metagram Additive Features Client Module:
 * 1. Metagram AI Assistant (Velona AI)
 * 2. Schedule Messages
 * 3. Floating Mini Call & Android PiP
 * 4. Metagram ID + QR Code & Scanner
 *
 * Strictly additive: interacts with existing app.js via window.__metagramApp bridge only.
 */
(function () {
  "use strict";

  const AI_TASKS = [
    { id: "chat", label: "Chat" },
    { id: "smart_reply", label: "Smart Reply" },
    { id: "write", label: "Write" },
    { id: "rewrite", label: "Rewrite" },
    { id: "translate", label: "Translate" },
    { id: "summarize", label: "Summarize" },
    { id: "extract", label: "Extract Info" },
    { id: "understand_chat", label: "Understand" }
  ];

  const getApp = () => window.__metagramApp || null;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const api = async (url, options = {}) => {
    const app = getApp();
    if (app?.api) return app.api(url, options);
    throw new Error("App is not ready yet.");
  };

  function showBanner(el, text, kind = "") {
    if (!el) return;
    if (!text) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.className = `mf-status-note${kind ? ` ${kind}` : ""}`;
    el.textContent = text;
    el.classList.remove("hidden");
  }

  function formatLocalDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "";
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function toLocalDatetimeInputValue(date = new Date(Date.now() + 30 * 60 * 1000)) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function shareLinkBase() {
    const origin = location.origin && location.origin.startsWith("http")
      ? location.origin
      : "https://metagram-wfbe.onrender.com";
    return origin.replace(/\/+$/, "");
  }

  function parseMetagramIdFromScanned(rawValue) {
    const raw = String(rawValue || "").trim();
    if (!raw) return "";
    const urlMatch = raw.match(/\/id\/([a-zA-Z0-9._]+)/);
    if (urlMatch) return urlMatch[1].toLowerCase();
    const cleaned = raw.replace(/^@+/, "").trim().toLowerCase();
    return /^[a-z0-9._]{3,30}$/.test(cleaned) ? cleaned : "";
  }

  // ==================================================
  // Inject Feature Modal Shells Once
  // ==================================================
  function ensureModals() {
    if ($("mfAiModal")) return;
    const container = document.createElement("div");
    container.id = "mfModalsRoot";
    container.innerHTML = `
      <!-- Feature 1: Metagram AI Assistant -->
      <section id="mfAiModal" class="mf-modal-layer hidden" role="dialog" aria-modal="true" aria-label="Metagram AI Assistant">
        <div class="mf-card mf-card-wide">
          <header class="mf-header">
            <div class="mf-header-title">
              <div>
                <strong>Metagram AI Assistant</strong>
                <small>Powered by Velona AI · Auto model routing · Hindi &amp; English</small>
              </div>
              <span id="mfAiStatusBadge" class="mf-badge muted">Checking...</span>
            </div>
            <button id="mfAiCloseBtn" class="icon-button" type="button" aria-label="Close AI Assistant">✕</button>
          </header>
          <div class="mf-ai-layout">
            <aside class="mf-ai-sidebar">
              <button id="mfAiNewSessionBtn" class="mf-btn primary sm" type="button">+ New chat</button>
              <div id="mfAiSessionList" class="mf-ai-session-list"></div>
            </aside>
            <div class="mf-ai-main">
              <div id="mfAiTaskChips" class="mf-ai-tasks"></div>
              <div id="mfAiStatusNote" class="mf-status-note hidden" style="margin:0 14px 6px"></div>
              <div id="mfAiMessages" class="mf-ai-messages"></div>
              <div id="mfAiContextBox" class="mf-ai-context-box hidden">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong id="mfAiContextLabel">Shared context</strong>
                  <button id="mfAiClearContextBtn" class="mf-btn sm" type="button">Remove</button>
                </div>
                <label class="mf-ai-consent-row">
                  <input id="mfAiConsentCheckbox" type="checkbox">
                  <span>I give permission to send only this selected chat text to Velona AI (emails, phone numbers &amp; tokens are redacted automatically).</span>
                </label>
              </div>
              <div style="padding:0 14px 6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button id="mfAiAttachChatBtn" class="mf-btn sm" type="button">Share recent chat messages</button>
                <button id="mfAiPasteContextBtn" class="mf-btn sm" type="button">Paste messages</button>
              </div>
              <form id="mfAiForm" class="mf-ai-composer">
                <textarea id="mfAiInput" class="mf-textarea" rows="1" placeholder="Ask anything in Hindi or English..."></textarea>
                <button id="mfAiSendBtn" class="mf-btn primary" type="submit">Send</button>
              </form>
            </div>
          </div>
        </div>
      </section>

      <!-- Feature 2: Schedule Messages -->
      <section id="mfScheduleModal" class="mf-modal-layer hidden" role="dialog" aria-modal="true" aria-label="Schedule message">
        <div class="mf-card">
          <header class="mf-header">
            <div class="mf-header-title">
              <div>
                <strong>Schedule Messages</strong>
                <small id="mfScheduleChatLabel">Send automatically at a future date &amp; time</small>
              </div>
            </div>
            <button id="mfScheduleCloseBtn" class="icon-button" type="button" aria-label="Close Schedule Messages">✕</button>
          </header>
          <div class="mf-body">
            <form id="mfScheduleForm" style="display:flex;flex-direction:column;gap:10px;">
              <input id="mfScheduleEditId" type="hidden">
              <div class="mf-field">
                <label for="mfScheduleText">Message</label>
                <textarea id="mfScheduleText" class="mf-textarea" maxlength="4000" placeholder="Write your message..."></textarea>
              </div>
              <div class="mf-field">
                <label for="mfScheduleDateTime">Send date &amp; time (your local timezone)</label>
                <input id="mfScheduleDateTime" class="mf-input" type="datetime-local" required>
              </div>
              <div id="mfScheduleNote" class="mf-status-note hidden"></div>
              <div style="display:flex;gap:8px;justify-content:flex-end;">
                <button id="mfScheduleCancelEditBtn" class="mf-btn hidden" type="button">Cancel edit</button>
                <button id="mfScheduleSubmitBtn" class="mf-btn primary" type="submit">Schedule message</button>
              </div>
            </form>
            <hr style="border:0;border-top:1px solid var(--wa-line,rgba(134,150,160,0.2));margin:4px 0;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13.5px;">Your Scheduled Messages</strong>
              <button id="mfScheduleRefreshBtn" class="mf-btn sm" type="button">Refresh</button>
            </div>
            <div id="mfScheduleList" class="mf-schedule-list"></div>
          </div>
        </div>
      </section>

      <!-- Feature 4: QR Code Scanner & Discovery -->
      <section id="mfQrScannerModal" class="mf-modal-layer hidden" role="dialog" aria-modal="true" aria-label="Scan QR Code">
        <div class="mf-card">
          <header class="mf-header">
            <div class="mf-header-title">
              <div>
                <strong>Find by Metagram ID / QR</strong>
                <small>Scan a QR code or enter @metagram_id</small>
              </div>
            </div>
            <button id="mfQrScannerCloseBtn" class="icon-button" type="button" aria-label="Close QR Scanner">✕</button>
          </header>
          <div class="mf-body">
            <div id="mfScannerVideoWrap" class="mf-scanner-video-wrap hidden">
              <video id="mfScannerVideo" autoplay playsinline muted></video>
              <div class="mf-scanner-frame" aria-hidden="true"></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
              <button id="mfStartCameraScanBtn" class="mf-btn primary sm" type="button">Start Camera Scanner</button>
              <label class="mf-btn sm" style="margin:0;">
                Scan QR Image
                <input id="mfQrImageInput" type="file" accept="image/*" class="hidden">
              </label>
            </div>
            <form id="mfLookupForm" style="display:flex;gap:8px;align-items:center;">
              <input id="mfLookupInput" class="mf-input" placeholder="@abhinav_551" autocapitalize="off" autocomplete="off">
              <button class="mf-btn primary" type="submit">Find</button>
            </form>
            <div id="mfScannerNote" class="mf-status-note hidden"></div>
            <div id="mfDiscoveryResult" class="hidden"></div>
          </div>
        </div>
      </section>
    `;
    document.body.appendChild(container);
  }

  // ==================================================
  // Feature 1: Metagram AI Assistant Logic
  // ==================================================
  const aiState = {
    configured: false,
    sessions: [],
    activeSessionId: null,
    activeMessages: [],
    activeTask: "chat",
    sharedConversationId: null,
    sharedMessageIds: [],
    sharedManualText: "",
    sharedLabel: ""
  };

  function renderAiTasks() {
    const host = $("mfAiTaskChips");
    if (!host) return;
    host.innerHTML = AI_TASKS.map(
      (t) => `<button class="mf-ai-chip${aiState.activeTask === t.id ? " active" : ""}" data-ai-task="${t.id}" type="button">${esc(t.label)}</button>`
    ).join("");
  }

  function renderAiSessions() {
    const host = $("mfAiSessionList");
    if (!host) return;
    if (!aiState.sessions.length) {
      host.innerHTML = `<div class="mf-empty" style="padding:10px 6px;font-size:12px;">No saved sessions yet.</div>`;
      return;
    }
    host.innerHTML = aiState.sessions.map((s) => `
      <div class="mf-ai-session-item${s.id === aiState.activeSessionId ? " active" : ""}" data-ai-session="${esc(s.id)}">
        <span title="${esc(s.title)}">${esc(s.title || "AI chat")}</span>
        <button class="icon-button" data-ai-del-session="${esc(s.id)}" type="button" title="Delete session" style="width:22px;height:22px;font-size:12px;">✕</button>
      </div>
    `).join("");
  }

  function renderAiMessages() {
    const host = $("mfAiMessages");
    if (!host) return;
    if (!aiState.activeMessages.length) {
      host.innerHTML = `<div class="mf-empty">Ask Metagram AI in <strong>English</strong> or <strong>Hindi</strong>. Choose a quick mode above for Smart Reply, Rewrite, Translate, Summarize, or Extract Info.<br><br><small>Privacy: AI never reads your private chats automatically. Only text you explicitly approve is shared.</small></div>`;
      return;
    }
    host.innerHTML = aiState.activeMessages.map((m) => `
      <div class="mf-ai-bubble ${m.role === "user" ? "user" : "assistant"}">
        ${m.sharedContextLabel ? `<small>Shared: ${esc(m.sharedContextLabel)}</small>` : ""}
        <div>${esc(m.content)}</div>
      </div>
    `).join("");
    host.scrollTop = host.scrollHeight;
  }

  function renderAiContextBox() {
    const box = $("mfAiContextBox");
    const hasCtx = (aiState.sharedConversationId && aiState.sharedMessageIds.length > 0) || Boolean(aiState.sharedManualText);
    if (!box) return;
    box.classList.toggle("hidden", !hasCtx);
    if (hasCtx) {
      $("mfAiContextLabel").textContent = aiState.sharedLabel || "Selected chat content";
    } else {
      $("mfAiConsentCheckbox").checked = false;
    }
  }

  async function refreshAiStatusAndSessions() {
    const badge = $("mfAiStatusBadge");
    try {
      const status = await api("/api/ai/status");
      aiState.configured = Boolean(status.configured);
      badge.textContent = aiState.configured ? "Velona AI Ready" : "Setup Needed";
      badge.className = `mf-badge${aiState.configured ? "" : " warn"}`;
      if (!aiState.configured) {
        showBanner($("mfAiStatusNote"), "Velona AI is ready to activate once VELONA_API_KEY and VELONA_DEFAULT_MODEL are configured on the server.", "");
      } else {
        showBanner($("mfAiStatusNote"), "");
      }
    } catch (err) {
      badge.textContent = "Offline";
      badge.className = "mf-badge danger";
      showBanner($("mfAiStatusNote"), err.message || "Could not check AI status.", "error");
    }

    try {
      const { sessions } = await api("/api/ai/sessions");
      aiState.sessions = Array.isArray(sessions) ? sessions : [];
      renderAiSessions();
    } catch {}
  }

  async function openAiAssistant() {
    ensureModals();
    renderAiTasks();
    renderAiMessages();
    renderAiContextBox();
    $("mfAiModal").classList.remove("hidden");
    await refreshAiStatusAndSessions();
  }

  async function loadAiSession(sessionId) {
    try {
      const { session } = await api(`/api/ai/sessions/${encodeURIComponent(sessionId)}`);
      aiState.activeSessionId = session.id;
      aiState.activeMessages = Array.isArray(session.messages) ? session.messages : [];
      renderAiSessions();
      renderAiMessages();
    } catch (err) {
      showBanner($("mfAiStatusNote"), err.message || "Could not open AI session.", "error");
    }
  }

  function clearAiContext() {
    aiState.sharedConversationId = null;
    aiState.sharedMessageIds = [];
    aiState.sharedManualText = "";
    aiState.sharedLabel = "";
    renderAiContextBox();
  }

  // ==================================================
  // Feature 2: Schedule Messages Logic
  // ==================================================
  const scheduleState = { items: [] };

  function renderScheduleList() {
    const host = $("mfScheduleList");
    if (!host) return;
    if (!scheduleState.items.length) {
      host.innerHTML = `<div class="mf-empty" style="padding:16px;">No scheduled messages yet.</div>`;
      return;
    }
    const badgeClass = (s) => (s === "sent" ? "" : s === "failed" ? "danger" : s === "cancelled" ? "muted" : "warn");
    host.innerHTML = scheduleState.items.map((item) => `
      <div class="mf-schedule-item" data-sched-id="${esc(item.id)}">
        <div class="mf-schedule-item-head">
          <small style="color:var(--wa-text-muted,#8696a0);">${esc(formatLocalDateTime(item.scheduledAt))}</small>
          <span class="mf-badge ${badgeClass(item.status)}">${esc(item.status.toUpperCase())}</span>
        </div>
        <div class="mf-schedule-item-text">${esc(item.text)}</div>
        ${item.lastError ? `<small style="color:#ea4335;">${esc(item.lastError)}</small>` : ""}
        <div class="mf-schedule-item-actions">
          ${["scheduled", "failed"].includes(item.status) ? `<button class="mf-btn sm" data-sched-edit="${esc(item.id)}" type="button">Edit</button>` : ""}
          ${item.status === "failed" && item.retryable ? `<button class="mf-btn primary sm" data-sched-retry="${esc(item.id)}" type="button">Retry</button>` : ""}
          ${["scheduled", "failed"].includes(item.status) ? `<button class="mf-btn sm" data-sched-cancel="${esc(item.id)}" type="button">Cancel</button>` : ""}
          ${item.status !== "sending" ? `<button class="mf-btn danger sm" data-sched-delete="${esc(item.id)}" type="button">Delete</button>` : ""}
        </div>
      </div>
    `).join("");
  }

  async function refreshScheduleList() {
    try {
      const { items } = await api("/api/scheduled-messages");
      scheduleState.items = Array.isArray(items) ? items : [];
      renderScheduleList();
    } catch (err) {
      showBanner($("mfScheduleNote"), err.message || "Could not load scheduled messages.", "error");
    }
  }

  function resetScheduleForm() {
    $("mfScheduleEditId").value = "";
    $("mfScheduleText").value = "";
    $("mfScheduleDateTime").value = toLocalDatetimeInputValue();
    $("mfScheduleSubmitBtn").textContent = "Schedule message";
    $("mfScheduleCancelEditBtn").classList.add("hidden");
  }

  async function openScheduleModal() {
    ensureModals();
    const app = getApp();
    const conv = app?.getActiveConversation?.();
    const draft = $("messageInput")?.value?.trim() || "";
    $("mfScheduleChatLabel").textContent = conv
      ? `Scheduling in: ${conv.name || conv.otherUser?.displayName || "Current chat"}`
      : "Open a chat to schedule a new message (view existing below)";
    $("mfScheduleSubmitBtn").disabled = !conv;
    resetScheduleForm();
    if (draft) $("mfScheduleText").value = draft;
    showBanner($("mfScheduleNote"), "");
    $("mfScheduleModal").classList.remove("hidden");
    await refreshScheduleList();
  }

  // ==================================================
  // Feature 3: Floating Mini Call & Android PiP
  // ==================================================
  let miniCallMinimized = false;
  let dragInitialized = false;

  function setMiniCallMinimized(minimized) {
    const modal = $("callModal");
    if (!modal) return;
    miniCallMinimized = Boolean(minimized);
    modal.classList.toggle("is-minimized", miniCallMinimized);
    const btn = $("toggleMinimizeCallBtn");
    if (btn) {
      btn.setAttribute("aria-label", miniCallMinimized ? "Expand call" : "Minimize call");
      btn.title = miniCallMinimized ? "Expand call" : "Minimize call";
    }
    if (!miniCallMinimized) {
      modal.style.left = "";
      modal.style.top = "";
      modal.style.right = "";
      modal.style.bottom = "";
    }
  }

  function setupMiniCallDrag() {
    if (dragInitialized) return;
    const modal = $("callModal");
    const card = $("callCard");
    if (!modal || !card) return;
    dragInitialized = true;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    card.addEventListener("pointerdown", (e) => {
      if (!miniCallMinimized || e.target.closest("button")) return;
      dragging = true;
      moved = false;
      const rect = modal.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      modal.style.right = "auto";
      modal.style.bottom = "auto";
      modal.style.left = `${Math.round(origLeft)}px`;
      modal.style.top = `${Math.round(origTop)}px`;
      card.setPointerCapture?.(e.pointerId);
    });

    card.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      const w = modal.offsetWidth;
      const h = modal.offsetHeight;
      const left = Math.max(8, Math.min(origLeft + dx, window.innerWidth - w - 8));
      const top = Math.max(8, Math.min(origTop + dy, window.innerHeight - h - 8));
      modal.style.left = `${Math.round(left)}px`;
      modal.style.top = `${Math.round(top)}px`;
    });

    card.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      if (!moved && miniCallMinimized) {
        setMiniCallMinimized(false);
      }
    });
  }

  async function toggleBrowserOrNativePip() {
    const app = getApp();
    if (window.AndroidCallPiP?.requestEnterPiP) {
      window.AndroidCallPiP.requestEnterPiP();
      return;
    }
    const video = $("remoteVideo");
    if (video && document.pictureInPictureEnabled && video.readyState >= 2) {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
        return;
      } catch {}
    }
    if (app?.isCallActive?.()) {
      setMiniCallMinimized(!miniCallMinimized);
    }
  }

  window.__metagramSetPiPMode = function (inPip) {
    const modal = $("callModal");
    if (!modal) return;
    document.body.classList.toggle("android-pip-active", Boolean(inPip));
    modal.classList.toggle("is-android-pip", Boolean(inPip));
    if (inPip) modal.classList.remove("is-minimized");
    else if (miniCallMinimized) modal.classList.add("is-minimized");
  };

  window.__metagramCallPiPAction = function (action) {
    const app = getApp();
    if (!app) return;
    if (action === "toggle_mute") app.toggleMute?.();
    else if (action === "end_call") app.endCall?.(true);
  };

  window.__metagramResetMiniCall = function () {
    setMiniCallMinimized(false);
    document.body.classList.remove("android-pip-active");
    $("callModal")?.classList.remove("is-android-pip");
  };

  // ==================================================
  // Feature 4: Metagram ID + QR Code & Scanner
  // ==================================================
  let scannerStream = null;
  let scannerTimer = null;

  function renderProfileMetagramIdCard() {
    const host = $("mfProfileIdCard");
    const app = getApp();
    const user = app?.getUser?.();
    if (!host || !user) return;
    const handle = String(user.userId || "").toLowerCase();
    const qrUrl = `${shareLinkBase()}/id/${encodeURIComponent(handle)}`;
    const svg = window.MetagramQR?.toSvg
      ? window.MetagramQR.toSvg(qrUrl, { size: 176, margin: 3 })
      : "";

    host.innerHTML = `
      <div class="mf-id-card">
        <div class="mf-id-row">
          <div>
            <small style="display:block;color:var(--wa-text-muted,#8696a0);font-size:11.5px;">Your unique Metagram ID</small>
            <span class="mf-id-handle">@${esc(handle)}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="mfCopyIdBtn" class="mf-btn sm" type="button">Copy ID</button>
            <button id="mfShareIdBtn" class="mf-btn sm" type="button">Share</button>
            <button id="mfOpenScannerBtn" class="mf-btn primary sm" type="button">Scan QR</button>
          </div>
        </div>
        <div id="mfProfileQrPreview" class="mf-qr-preview">${svg}</div>
        <div class="mf-qr-actions">
          <button id="mfDownloadQrBtn" class="mf-btn sm" type="button">Download QR</button>
          <button id="mfShareQrBtn" class="mf-btn sm" type="button">Share QR Link</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="mfChangeIdInput" class="mf-input" value="${esc(handle)}" placeholder="new_metagram_id" autocapitalize="off" autocomplete="off">
          <button id="mfCheckIdBtn" class="mf-btn sm" type="button">Check</button>
          <button id="mfSaveIdBtn" class="mf-btn primary sm" type="button">Save ID</button>
        </div>
        <div id="mfProfileIdNote" class="mf-status-note hidden"></div>
      </div>
    `;

    $("mfCopyIdBtn").onclick = async () => {
      try {
        await navigator.clipboard.writeText(`@${handle}`);
        showBanner($("mfProfileIdNote"), `Copied @${handle}`, "success");
      } catch {
        showBanner($("mfProfileIdNote"), `Your ID: @${handle}`, "");
      }
    };

    $("mfShareIdBtn").onclick = async () => {
      const shareData = { title: "Metagram ID", text: `Connect with me on Metagram: @${handle}`, url: qrUrl };
      if (navigator.share) {
        try { await navigator.share(shareData); return; } catch (e) { if (e?.name === "AbortError") return; }
      }
      try {
        await navigator.clipboard.writeText(`${shareData.text}\n${qrUrl}`);
        showBanner($("mfProfileIdNote"), "Metagram ID link copied!", "success");
      } catch {
        showBanner($("mfProfileIdNote"), qrUrl, "");
      }
    };

    $("mfShareQrBtn").onclick = $("mfShareIdBtn").onclick;

    $("mfDownloadQrBtn").onclick = () => {
      if (!window.MetagramQR?.toCanvas) return;
      const canvas = document.createElement("canvas");
      window.MetagramQR.toCanvas(canvas, qrUrl, { pixelSize: 10, margin: 4 });
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `metagram-${handle}-qr.png`;
      a.click();
    };

    $("mfOpenScannerBtn").onclick = () => openQrScannerModal();

    $("mfCheckIdBtn").onclick = async () => {
      const candidate = $("mfChangeIdInput").value.trim();
      try {
        const res = await api(`/api/metagram-id/check?handle=${encodeURIComponent(candidate)}`);
        if (!res.valid) {
          showBanner($("mfProfileIdNote"), res.error || "Invalid Metagram ID.", "error");
        } else if (res.available) {
          showBanner($("mfProfileIdNote"), `@${res.handle} is available!`, "success");
        } else {
          const sugg = res.suggestions?.length ? ` Try: ${res.suggestions.map((s) => `@${s}`).join(", ")}` : "";
          showBanner($("mfProfileIdNote"), `@${res.handle} is already taken.${sugg}`, "error");
        }
      } catch (err) {
        showBanner($("mfProfileIdNote"), err.message || "Availability check failed.", "error");
      }
    };

    $("mfSaveIdBtn").onclick = async () => {
      const candidate = $("mfChangeIdInput").value.trim();
      try {
        const res = await api("/api/metagram-id", {
          method: "PATCH",
          body: JSON.stringify({ handle: candidate })
        });
        if (res.user) app?.setUser?.(res.user);
        renderProfileMetagramIdCard();
        showBanner($("mfProfileIdNote"), `Metagram ID updated to @${res.handle}.`, "success");
      } catch (err) {
        showBanner($("mfProfileIdNote"), err.message || "Could not update Metagram ID.", "error");
      }
    };
  }

  function stopCameraScanner() {
    if (scannerTimer) {
      clearInterval(scannerTimer);
      scannerTimer = null;
    }
    if (scannerStream) {
      scannerStream.getTracks().forEach((t) => t.stop());
      scannerStream = null;
    }
    $("mfScannerVideoWrap")?.classList.add("hidden");
  }

  async function lookupAndRenderProfile(rawHandle) {
    const handle = parseMetagramIdFromScanned(rawHandle);
    const note = $("mfScannerNote");
    const resultHost = $("mfDiscoveryResult");
    resultHost.classList.add("hidden");
    if (!handle) {
      showBanner(note, "No valid Metagram ID found.", "error");
      return;
    }
    showBanner(note, `Looking up @${handle}...`);
    try {
      const res = await api(`/api/metagram-id/lookup/${encodeURIComponent(handle)}`);
      showBanner(note, "");
      const p = res.profile;
      const avatarInner = p.avatarUrl
        ? `<img src="${esc(p.avatarUrl)}" alt="${esc(p.displayName)}">`
        : esc((p.displayName || "U")[0].toUpperCase());
      resultHost.innerHTML = `
        <div class="mf-discovery-card">
          <div class="mf-discovery-avatar">${avatarInner}</div>
          <strong style="font-size:17px;">${esc(p.displayName)}</strong>
          <span class="mf-id-handle">${esc(p.metagramId)}</span>
          ${p.statusText ? `<small style="color:var(--wa-text-muted,#8696a0);">${esc(p.statusText)}</small>` : ""}
          <span class="mf-badge ${p.online ? "" : "muted"}">${p.online ? "Online" : "Offline"}</span>
          ${res.isSelf
            ? `<small style="color:var(--wa-text-muted,#8696a0);">This is your own profile.</small>`
            : `<button id="mfStartChatFromDiscoveryBtn" class="mf-btn primary" type="button">Start Chat</button>`}
        </div>
      `;
      resultHost.classList.remove("hidden");
      const startBtn = $("mfStartChatFromDiscoveryBtn");
      if (startBtn) {
        startBtn.onclick = async () => {
          startBtn.disabled = true;
          try {
            stopCameraScanner();
            $("mfQrScannerModal").classList.add("hidden");
            await getApp()?.startConversationWithUser?.(p.id);
          } catch (err) {
            startBtn.disabled = false;
            showBanner(note, err.message || "Could not start chat.", "error");
          }
        };
      }
    } catch (err) {
      showBanner(note, err.message || "User not found.", "error");
    }
  }

  async function openQrScannerModal(prefillHandle = "") {
    ensureModals();
    showBanner($("mfScannerNote"), "");
    $("mfDiscoveryResult").classList.add("hidden");
    $("mfLookupInput").value = prefillHandle ? `@${prefillHandle}` : "";
    $("mfQrScannerModal").classList.remove("hidden");
    if (prefillHandle) await lookupAndRenderProfile(prefillHandle);
  }

  async function startCameraQrScan() {
    const note = $("mfScannerNote");
    if (!("BarcodeDetector" in window)) {
      showBanner(note, "Live camera QR decoding isn't supported in this browser. Use 'Scan QR Image' or type @metagram_id below.", "");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showBanner(note, "Camera access is unavailable. Enter @metagram_id manually below.", "error");
      return;
    }
    stopCameraScanner();
    try {
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      scannerStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const video = $("mfScannerVideo");
      video.srcObject = scannerStream;
      $("mfScannerVideoWrap").classList.remove("hidden");
      showBanner(note, "Point your camera at a Metagram QR code.");

      scannerTimer = setInterval(async () => {
        if (!scannerStream || video.readyState < 2) return;
        try {
          const codes = await detector.detect(video);
          if (codes?.length && codes[0].rawValue) {
            stopCameraScanner();
            await lookupAndRenderProfile(codes[0].rawValue);
          }
        } catch {}
      }, 350);
    } catch (err) {
      showBanner(note, err.message || "Could not access camera.", "error");
    }
  }

  // ==================================================
  // Event Wiring
  // ==================================================
  function wireListeners() {
    ensureModals();
    setupMiniCallDrag();

    // Entry buttons
    $("openAiAssistantBtn")?.addEventListener("click", () => {
      $("topbarActionMenu")?.classList.add("hidden");
      openAiAssistant();
    });
    $("openScheduleBtn")?.addEventListener("click", () => openScheduleModal());
    $("toggleMinimizeCallBtn")?.addEventListener("click", () => setMiniCallMinimized(!miniCallMinimized));
    $("togglePipCallBtn")?.addEventListener("click", () => toggleBrowserOrNativePip());
    $("profileBtn")?.addEventListener("click", () => setTimeout(renderProfileMetagramIdCard, 80));

    // Close modal buttons
    $("mfAiCloseBtn").addEventListener("click", () => $("mfAiModal").classList.add("hidden"));
    $("mfScheduleCloseBtn").addEventListener("click", () => $("mfScheduleModal").classList.add("hidden"));
    $("mfQrScannerCloseBtn").addEventListener("click", () => {
      stopCameraScanner();
      $("mfQrScannerModal").classList.add("hidden");
    });

    // Escape closes active feature modal
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!$("mfQrScannerModal").classList.contains("hidden")) {
        stopCameraScanner();
        $("mfQrScannerModal").classList.add("hidden");
      } else if (!$("mfScheduleModal").classList.contains("hidden")) {
        $("mfScheduleModal").classList.add("hidden");
      } else if (!$("mfAiModal").classList.contains("hidden")) {
        $("mfAiModal").classList.add("hidden");
      }
    });

    // AI handlers
    $("mfAiTaskChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ai-task]");
      if (!btn) return;
      aiState.activeTask = btn.dataset.aiTask;
      renderAiTasks();
    });
    $("mfAiNewSessionBtn").addEventListener("click", () => {
      aiState.activeSessionId = null;
      aiState.activeMessages = [];
      clearAiContext();
      renderAiSessions();
      renderAiMessages();
    });
    $("mfAiSessionList").addEventListener("click", async (e) => {
      const del = e.target.closest("[data-ai-del-session]");
      if (del) {
        e.stopPropagation();
        const id = del.dataset.aiDelSession;
        try {
          await api(`/api/ai/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (aiState.activeSessionId === id) {
            aiState.activeSessionId = null;
            aiState.activeMessages = [];
            renderAiMessages();
          }
          await refreshAiStatusAndSessions();
        } catch (err) {
          showBanner($("mfAiStatusNote"), err.message || "Could not delete session.", "error");
        }
        return;
      }
      const item = e.target.closest("[data-ai-session]");
      if (item) await loadAiSession(item.dataset.aiSession);
    });
    $("mfAiClearContextBtn").addEventListener("click", () => clearAiContext());
    $("mfAiAttachChatBtn").addEventListener("click", () => {
      const app = getApp();
      const conv = app?.getActiveConversation?.();
      const msgs = (app?.getActiveMessages?.() || []).filter((m) => m.id && !m.pending && !m.deliveryFailed).slice(-20);
      if (!conv || !msgs.length) {
        showBanner($("mfAiStatusNote"), "Open a conversation with messages first, or use 'Paste messages'.", "");
        return;
      }
      aiState.sharedConversationId = conv.id;
      aiState.sharedMessageIds = msgs.map((m) => m.id);
      aiState.sharedManualText = "";
      aiState.sharedLabel = `${conv.name || "Active chat"} (${msgs.length} recent messages)`;
      $("mfAiConsentCheckbox").checked = false;
      renderAiContextBox();
      showBanner($("mfAiStatusNote"), "Tick the permission checkbox below before sending shared chat messages.", "");
    });
    $("mfAiPasteContextBtn").addEventListener("click", () => {
      const text = window.prompt("Paste the messages you want Metagram AI to analyze:");
      if (!text?.trim()) return;
      aiState.sharedConversationId = null;
      aiState.sharedMessageIds = [];
      aiState.sharedManualText = text.trim().slice(0, 12000);
      aiState.sharedLabel = `Pasted text (${aiState.sharedManualText.length} chars)`;
      $("mfAiConsentCheckbox").checked = false;
      renderAiContextBox();
    });
    $("mfAiForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const prompt = $("mfAiInput").value.trim();
      const hasCtx = (aiState.sharedConversationId && aiState.sharedMessageIds.length > 0) || Boolean(aiState.sharedManualText);
      const consentAccepted = Boolean($("mfAiConsentCheckbox").checked);
      if (hasCtx && !consentAccepted) {
        showBanner($("mfAiStatusNote"), "Please confirm permission to send the selected chat context to Velona AI.", "error");
        return;
      }
      if (!prompt && !hasCtx) return;

      const sendBtn = $("mfAiSendBtn");
      sendBtn.disabled = true;
      showBanner($("mfAiStatusNote"), "Thinking...");
      try {
        const res = await api("/api/ai/chat", {
          method: "POST",
          timeoutMs: 60000,
          body: JSON.stringify({
            sessionId: aiState.activeSessionId,
            task: aiState.activeTask,
            prompt,
            conversationId: aiState.sharedConversationId,
            messageIds: aiState.sharedMessageIds,
            manualContextText: aiState.sharedManualText,
            consentAccepted
          })
        });
        aiState.activeSessionId = res.session.id;
        aiState.activeMessages = res.session.messages || [];
        $("mfAiInput").value = "";
        clearAiContext();
        showBanner($("mfAiStatusNote"), "");
        renderAiMessages();
        await refreshAiStatusAndSessions();
      } catch (err) {
        showBanner($("mfAiStatusNote"), err.message || "AI request failed.", "error");
      } finally {
        sendBtn.disabled = false;
      }
    });

    // Schedule handlers
    $("mfScheduleRefreshBtn").addEventListener("click", () => refreshScheduleList());
    $("mfScheduleCancelEditBtn").addEventListener("click", () => resetScheduleForm());
    $("mfScheduleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = $("mfScheduleEditId").value;
      const text = $("mfScheduleText").value.trim();
      const dtLocal = $("mfScheduleDateTime").value;
      if (!text || !dtLocal) {
        showBanner($("mfScheduleNote"), "Enter both a message and a future date/time.", "error");
        return;
      }
      const parsedDate = new Date(dtLocal);
      if (Number.isNaN(parsedDate.getTime())) {
        showBanner($("mfScheduleNote"), "Invalid date/time.", "error");
        return;
      }
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      try {
        if (editId) {
          await api(`/api/scheduled-messages/${encodeURIComponent(editId)}`, {
            method: "PATCH",
            body: JSON.stringify({ text, scheduledAt: parsedDate.toISOString(), timezone })
          });
          showBanner($("mfScheduleNote"), "Scheduled message updated.", "success");
        } else {
          const conv = getApp()?.getActiveConversation?.();
          if (!conv) {
            showBanner($("mfScheduleNote"), "Open a conversation first to schedule a message.", "error");
            return;
          }
          await api("/api/scheduled-messages", {
            method: "POST",
            body: JSON.stringify({
              conversationId: conv.id,
              text,
              scheduledAt: parsedDate.toISOString(),
              timezone
            })
          });
          showBanner($("mfScheduleNote"), `Scheduled for ${formatLocalDateTime(parsedDate.toISOString())}.`, "success");
          if ($("messageInput") && $("messageInput").value.trim() === text) {
            $("messageInput").value = "";
          }
        }
        resetScheduleForm();
        await refreshScheduleList();
      } catch (err) {
        showBanner($("mfScheduleNote"), err.message || "Could not schedule message.", "error");
      }
    });
    $("mfScheduleList").addEventListener("click", async (e) => {
      const editBtn = e.target.closest("[data-sched-edit]");
      const cancelBtn = e.target.closest("[data-sched-cancel]");
      const retryBtn = e.target.closest("[data-sched-retry]");
      const delBtn = e.target.closest("[data-sched-delete]");
      try {
        if (editBtn) {
          const item = scheduleState.items.find((i) => i.id === editBtn.dataset.schedEdit);
          if (!item) return;
          $("mfScheduleEditId").value = item.id;
          $("mfScheduleText").value = item.text;
          $("mfScheduleDateTime").value = toLocalDatetimeInputValue(new Date(item.scheduledAt));
          $("mfScheduleSubmitBtn").textContent = "Save changes";
          $("mfScheduleCancelEditBtn").classList.remove("hidden");
          $("mfScheduleSubmitBtn").disabled = false;
        } else if (cancelBtn) {
          await api(`/api/scheduled-messages/${encodeURIComponent(cancelBtn.dataset.schedCancel)}/cancel`, { method: "POST" });
          await refreshScheduleList();
        } else if (retryBtn) {
          await api(`/api/scheduled-messages/${encodeURIComponent(retryBtn.dataset.schedRetry)}/retry`, { method: "POST" });
          await refreshScheduleList();
        } else if (delBtn) {
          await api(`/api/scheduled-messages/${encodeURIComponent(delBtn.dataset.schedDelete)}`, { method: "DELETE" });
          await refreshScheduleList();
        }
      } catch (err) {
        showBanner($("mfScheduleNote"), err.message || "Action failed.", "error");
      }
    });

    // QR scanner handlers
    $("mfStartCameraScanBtn").addEventListener("click", () => startCameraQrScan());
    $("mfLookupForm").addEventListener("submit", (e) => {
      e.preventDefault();
      lookupAndRenderProfile($("mfLookupInput").value);
    });
    $("mfQrImageInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (!("BarcodeDetector" in window)) {
        showBanner($("mfScannerNote"), "Image QR decoding is unavailable in this browser. Type @metagram_id directly.", "error");
        return;
      }
      try {
        const bitmap = await createImageBitmap(file);
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const codes = await detector.detect(bitmap);
        if (!codes?.length) {
          showBanner($("mfScannerNote"), "No QR code detected in the image.", "error");
          return;
        }
        await lookupAndRenderProfile(codes[0].rawValue);
      } catch (err) {
        showBanner($("mfScannerNote"), err.message || "Could not read QR image.", "error");
      }
    });

    // Live updates from Socket.IO scheduled:updated
    window.__metagramOnScheduledUpdate = () => {
      if (!$("mfScheduleModal")?.classList.contains("hidden")) {
        refreshScheduleList();
      }
    };

    // Deep link handling for /id/<handle>
    const match = location.pathname.match(/^\/id\/([a-zA-Z0-9._]+)/);
    if (match) {
      const handle = match[1].toLowerCase();
      setTimeout(() => {
        if (getApp()?.getUser?.()) openQrScannerModal(handle);
      }, 900);
    }
  }

  window.__metagramFeatures = {
    openAiAssistant,
    openScheduleModal,
    openQrScannerModal,
    renderProfileMetagramIdCard,
    setMiniCallMinimized
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireListeners);
  } else {
    wireListeners();
  }
})();
