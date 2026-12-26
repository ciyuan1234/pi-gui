import { detectLocale, createT } from "./i18n.js";

const $ = (id) => document.getElementById(id);

const els = {
  appGrid: $("app-grid"),
  toggleLeftBtn: $("toggle-left-btn"),
  toggleRightBtn: $("toggle-right-btn"),
  collapseLeftBtn: $("collapse-left-btn"),
  collapseRightBtn: $("collapse-right-btn"),
  refreshSessionsBtn: $("refresh-sessions-btn"),
  cwdBtn: $("cwd-btn"),
  cwdText: $("cwd-text"),
  sessionTitleBtn: $("session-title-btn"),
  modelSelect: $("model-select"),
  thinkingSelect: $("thinking-select"),
  leftCmdsFold: $("left-cmds-fold"),
  leftCmdsToggle: $("left-cmds-toggle"),
  newSessionBtn: $("new-session-btn"),
  langBtn: $("lang-btn"),
  themeBtn: $("theme-btn"),
  settingsBtn: $("settings-btn"),
  // Settings modal
  settingsModal: $("settings-modal"),
  settingsClose: $("settings-close"),
  setLang: $("set-lang"),
  setTheme: $("set-theme"),
  setGroup: $("set-group"),
  setScope: $("set-scope"),
  setAutoCompact: $("set-auto-compact"),
  setAutoRetry: $("set-auto-retry"),
  setPiStatus: $("set-pi-status"),
  setNpmStatus: $("set-npm-status"),
  setCwdInput: $("set-cwd-input"),
  setCwdApply: $("set-cwd-apply"),
  setOpenSetup: $("set-open-setup"),
  setRecheckBtn: $("set-recheck-btn"),
  authLoggedList: $("auth-logged-list"),
  authReloadBtn: $("auth-reload-btn"),
  authQuickPicks: $("auth-quick-picks"),
  authSec: $("settings-auth-sec"),
  authModeOauth: $("auth-mode-oauth"),
  authModeKey: $("auth-mode-key"),
  authHint: $("auth-hint"),
  authProviderInput: $("auth-provider-input"),
  authKeyInput: $("auth-key-input"),
  authLoginBtn: $("auth-login-btn"),
  pluginsRefreshBtn: $("plugins-refresh-btn"),
  gwList: $("gw-list"),
  gwNameInput: $("gw-name-input"),
  gwUrlInput: $("gw-url-input"),
  gwAddBtn: $("gw-add-btn"),
  extList: $("ext-list"),
  transcript: $("transcript"),
  messages: $("messages"),
  emptyState: $("empty-state"),
  extUiHost: $("ext-ui-host"),
  queueBar: $("queue-bar"),
  noticeBar: $("notice-bar"),
  slashMenu: $("slash-menu"),
  composer: $("composer"),
  attachments: $("attachments"),
  promptInput: $("prompt-input"),
  fileInput: $("file-input"),
  attachBtn: $("attach-btn"),
  voiceBtn: $("voice-btn"),
  abortBtn: $("abort-btn"),
  sendBtn: $("send-btn"),
  scopeAllBtn: $("scope-all-btn"),
  scopeCwdBtn: $("scope-cwd-btn"),
  groupTimeBtn: $("group-time-btn"),
  groupCwdBtn: $("group-cwd-btn"),
  connDot: $("conn-dot"),
  runStatus: $("run-status"),
  restartBtn: $("restart-btn"),
  extStatus: $("ext-status"),
  statsCtx: $("stats-ctx"),
  statsSpeed: $("stats-speed"),
  statsTokens: $("stats-tokens"),
  statsCost: $("stats-cost"),
  inspTtft: $("insp-ttft"),
  inspTps: $("insp-tps"),
  sessionsSearch: $("sessions-search"),
  sessionsList: $("sessions-list"),
  // Inspector
  inspSessionId: $("insp-session-id"),
  inspCtxBar: $("insp-ctx-bar"),
  inspTokIn: $("insp-tok-in"),
  inspTokOut: $("insp-tok-out"),
  inspTokCache: $("insp-tok-cache"),
  inspTokCost: $("insp-tok-cost"),
  inspToolCount: $("insp-tool-count"),
  inspToolsList: $("insp-tools-list"),
  inspTreeCount: $("insp-tree-count"),
  inspTreeList: $("insp-tree-list"),
  inspCmdCount: $("insp-cmd-count"),
  inspCmdsList: $("insp-cmds-list"),
  // Modal
  cwdModal: $("cwd-modal"),
  cwdForm: $("cwd-form"),
  cwdInput: $("cwd-input"),
  cwdClose: $("cwd-close"),
  // Setup modal
  setupModal: $("setup-modal"),
  setupCmd: $("setup-cmd"),
  setupCopyBtn: $("setup-copy-btn"),
  setupNoNpm: $("setup-no-npm"),
  setupLog: $("setup-log"),
  setupRecheckBtn: $("setup-recheck-btn"),
  setupInstallBtn: $("setup-install-btn"),
};

const state = {
  locale: detectLocale(),
  cwd: "",
  sessionId: "",
  sessionFile: "",
  sessionName: "",
  isStreaming: false,
  isCompacting: false,
  runStateKey: "status.idle",
  streamingMode: "steer",
  models: [],
  currentModel: null,
  thinkingLevels: ["off"],
  thinkingLevel: "off",
  lastStats: null,
  extStatuses: new Map(),
  attachments: [],
  commands: [],
  slashFiltered: [],
  slashActiveIdx: 0,
  allSessions: [],
  sessionTree: { tree: [], leafId: null },
  sessionScope: localStorage.getItem("pi-gui-session-scope") || "all",
  sessionGroup: localStorage.getItem("pi-gui-session-group") || "time",
  pinnedSessions: new Set(JSON.parse(localStorage.getItem("pi-gui-pinned") || "[]")),
  toolHistory: [], // { id, name, summary, status, durationMs }
  queueSteering: [],
  queueFollowUp: [],
  activeAssistant: null,
  toolBlocks: new Map(),
  noticeTimer: null,
  // Real-time TTFT & tok/s telemetry
  runStartedAt: 0,
  firstTokenAt: 0,
  streamChars: 0,
  streamOutTokens: 0,
  lastTtftMs: null,
  lastTps: null,
};

const t = createT(() => state.locale);

const tauriApi = window.__TAURI__ || null;
const isTauri = Boolean(tauriApi?.core?.invoke && tauriApi?.event?.listen);

const transport = {
  async rpc(payload) {
    if (isTauri) {
      const data = await tauriApi.core.invoke("rpc_send", { payload });
      if (data && data.success === false) {
        throw new Error(data.error || `RPC failed: ${payload.type}`);
      }
      return data?.data;
    }
    const res = await fetch("/api/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `RPC failed: ${payload.type}`);
    }
    return data.data;
  },
  async getMeta() {
    if (isTauri) return tauriApi.core.invoke("get_meta");
    return fetch("/api/meta").then((r) => r.json());
  },
  async checkEnv() {
    if (isTauri) return tauriApi.core.invoke("check_env");
    return { piFound: true, npmFound: false };
  },
  async installPi() {
    if (isTauri) return tauriApi.core.invoke("install_pi");
    throw new Error("Auto install is only available in desktop app");
  },
  async listLoggedInProviders() {
    if (isTauri) {
      const list = await tauriApi.core.invoke("auth_list_logged_in");
      return Array.isArray(list) ? list : [];
    }
    return [];
  },
  async authLogin(provider, apiKey) {
    if (isTauri) {
      return tauriApi.core.invoke("auth_login", {
        provider,
        apiKey: apiKey ? apiKey : null,
      });
    }
    throw new Error("Auth login is only available in desktop app");
  },
  async authLogout(provider) {
    if (isTauri) {
      return tauriApi.core.invoke("auth_logout", { provider });
    }
    throw new Error("Auth logout is only available in desktop app");
  },
  async authCheck(provider) {
    if (isTauri) {
      return tauriApi.core.invoke("auth_check", { provider });
    }
    return { provider, status: "not_ready" };
  },
  async listExtensions() {
    if (isTauri) {
      const list = await tauriApi.core.invoke("list_pi_extensions");
      return Array.isArray(list) ? list : [];
    }
    return [];
  },
  async probeGateway(baseUrl) {
    if (isTauri) {
      return tauriApi.core.invoke("probe_openai_gateway", { baseUrl });
    }
    return { ok: false, count: 0, groups: {} };
  },
  async listSessions() {
    if (isTauri) {
      const sessions = await tauriApi.core.invoke("list_sessions");
      return { sessions: Array.isArray(sessions) ? sessions : [] };
    }
    return fetch("/api/sessions").then((r) => r.json());
  },
  async deleteSession(sessionPath) {
    if (isTauri) {
      return tauriApi.core.invoke("delete_session", { sessionPath });
    }
    throw new Error("Delete is only available in desktop app");
  },
  async sendExtUi(payload) {
    if (isTauri) return tauriApi.core.invoke("extension_ui_respond", { payload });
    await fetch("/api/extension-ui", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  async restart(cwd) {
    if (isTauri) {
      const nextCwd = await tauriApi.core.invoke("restart_pi", { cwd: cwd || null });
      return { success: true, cwd: nextCwd };
    }
    const res = await fetch("/api/restart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cwd ? { cwd } : {}),
    });
    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.error || "Failed to restart");
    }
    return data;
  },
};

async function rpc(payload) {
  return transport.rpc(payload);
}

function applyI18n() {
  document.documentElement.lang = state.locale;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });

  els.sessionTitleBtn.textContent = state.sessionName || t("nav.newSessionDefault");
  els.runStatus.textContent = t(state.runStateKey);
  renderThinkingOptions();
  renderStats();
  renderQueueBar();
  renderSessionList();
  renderInspectorTree();
  renderInspectorTools();
  renderInspectorCommands();
  if (!state.models.length) renderModels();

  document.querySelectorAll("[data-role-label]").forEach((el) => {
    el.textContent = t(el.dataset.roleLabel);
  });
  document.querySelectorAll("[data-copy-btn]").forEach((el) => {
    el.textContent = t("msg.copy");
  });
  document.querySelectorAll("[data-thinking-label]").forEach((el) => {
    el.textContent = t("msg.thinking");
  });
  document.querySelectorAll("[data-tool-badge]").forEach((el) => {
    const status = el.dataset.toolBadge;
    const dur = el.dataset.dur || "";
    const label = status === "running" ? t("msg.running") : status === "error" ? t("msg.err") : t("msg.done");
    el.textContent = [label, dur].filter(Boolean).join(" · ");
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatInline(text) {
  let out = escapeHtml(text);
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codes.push(`<code>${code}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codes[Number(idx)]);
  return out;
}

function renderLatexFormula(tex, displayMode) {
  const k = window.katex;
  if (k && typeof k.renderToString === "function") {
    try {
      const rendered = k.renderToString(tex, {
        displayMode: Boolean(displayMode),
        throwOnError: false,
        strict: false,
      });
      return displayMode ? `<div class="math-display">${rendered}</div>` : rendered;
    } catch { /* fall back to escaped source */ }
  }
  const escaped = escapeHtml(tex);
  return displayMode ? `<div class="math-display"><code>$$${escaped}$$</code></div>` : `<code>$${escaped}$</code>`;
}

function renderMarkdown(raw) {
  const src = String(raw || "").replace(/\r\n/g, "\n");
  if (!src.trim()) return "";

  const fences = [];
  const mathBlocks = [];
  const mathInlines = [];

  // 1) Extract fenced code blocks first so LaTeX inside code is untouched
  let work = src.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const clean = code.replace(/\n$/, "");
    const block = `<div class="code-wrap"><button type="button" class="mini-btn code-copy" data-copy-btn="1">${escapeHtml(t("msg.copy"))}</button><pre><code${lang ? ` class="lang-${escapeHtml(lang)}"` : ""}>${escapeHtml(clean)}</code></pre></div>`;
    const idx = fences.push(block) - 1;
    return `\n\u0000FENCE${idx}\u0000\n`;
  });

  // 2) Extract display math: $$...$$ and \[...\]
  work = work.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const idx = mathBlocks.push(tex.trim()) - 1;
    return `\n\u0000MATHB${idx}\u0000\n`;
  });
  work = work.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => {
    const idx = mathBlocks.push(tex.trim()) - 1;
    return `\n\u0000MATHB${idx}\u0000\n`;
  });

  // 3) Extract inline math: \(...\) and $...$ (avoid currency like "$5 and $10")
  work = work.replace(/\\\((.+?)\\\)/g, (_, tex) => {
    const idx = mathInlines.push(tex.trim()) - 1;
    return `\u0000MATHI${idx}\u0000`;
  });
  work = work.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (_, lead, tex) => {
    const idx = mathInlines.push(tex.trim()) - 1;
    return `${lead}\u0000MATHI${idx}\u0000`;
  });

  const withPlaceholders = work;

  const lines = withPlaceholders.split("\n");
  const html = [];
  let inUl = false;
  let inOl = false;
  let para = [];

  const flushPara = () => {
    if (!para.length) return;
    html.push(`<p>${para.map(formatInline).join("<br>")}</p>`);
    para = [];
  };
  const closeLists = () => {
    if (inUl) { html.push("</ul>"); inUl = false; }
    if (inOl) { html.push("</ol>"); inOl = false; }
  };

  const splitTableRow = (line) => {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map((cell) => cell.trim());
  };
  const isTableSep = (line) => {
    const trimmed = line.trim();
    if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
    const cells = splitTableRow(trimmed);
    return cells.length >= 1 && cells.every((c) => /^:?-{3,}:?$/.test(c));
  };
  const parseAlign = (cell) => {
    if (cell.startsWith(":") && cell.endsWith(":")) return "center";
    if (cell.endsWith(":")) return "right";
    return "left";
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.trim().match(/^\u0000FENCE(\d+)\u0000$/);
    if (fenceMatch) {
      flushPara(); closeLists();
      html.push(fences[Number(fenceMatch[1])]);
      continue;
    }
    const mathBMatch = line.trim().match(/^\u0000MATHB(\d+)\u0000$/);
    if (mathBMatch) {
      flushPara(); closeLists();
      html.push(renderLatexFormula(mathBlocks[Number(mathBMatch[1])], true));
      continue;
    }
    if (!line.trim()) { flushPara(); closeLists(); continue; }

    // GFM table: header row + separator row (+ 0 or more body rows)
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSep(lines[i + 1])
    ) {
      flushPara(); closeLists();
      const headers = splitTableRow(line);
      const sepCells = splitTableRow(lines[i + 1]);
      const aligns = headers.map((_, idx) => parseAlign(sepCells[idx] || "---"));
      let tableHtml = `<div class="table-wrap"><table><thead><tr>`;
      headers.forEach((h, idx) => {
        tableHtml += `<th style="text-align:${aligns[idx]}">${formatInline(h)}</th>`;
      });
      tableHtml += `</tr></thead><tbody>`;
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        const cols = splitTableRow(lines[i]);
        tableHtml += `<tr>`;
        headers.forEach((_, idx) => {
          tableHtml += `<td style="text-align:${aligns[idx]}">${formatInline(cols[idx] || "")}</td>`;
        });
        tableHtml += `</tr>`;
        i++;
      }
      i--; // loop will increment
      tableHtml += `</tbody></table></div>`;
      html.push(tableHtml);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushPara(); closeLists();
      html.push(`<h${heading[1].length}>${formatInline(heading[2])}</h${heading[1].length}>`);
      continue;
    }
    if (/^---+$/.test(line.trim())) { flushPara(); closeLists(); html.push("<hr>"); continue; }
    if (line.startsWith("> ")) { flushPara(); closeLists(); html.push(`<blockquote>${formatInline(line.slice(2))}</blockquote>`); continue; }
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    if (ul) {
      flushPara();
      if (inOl) { html.push("</ol>"); inOl = false; }
      if (!inUl) { html.push("<ul>"); inUl = true; }
      html.push(`<li>${formatInline(ul[1])}</li>`);
      continue;
    }
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ol) {
      flushPara();
      if (inUl) { html.push("</ul>"); inUl = false; }
      if (!inOl) { html.push("<ol>"); inOl = true; }
      html.push(`<li>${formatInline(ol[1])}</li>`);
      continue;
    }
    closeLists();
    para.push(line);
  }
  flushPara();
  closeLists();
  return html.join("").replace(/\u0000MATHI(\d+)\u0000/g, (_, idx) => {
    return renderLatexFormula(mathInlines[Number(idx)], false);
  });
}

function shortPath(p) {
  if (!p) return "~";
  const m = p.match(/^\/Users\/[^/]+(.*)$/);
  return m ? `~${m[1] || ""}` : p;
}

function formatNum(n) {
  if (n == null || Number.isNaN(n)) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function showNotice(text, type = "info", ttlMs = 4500) {
  clearTimeout(state.noticeTimer);
  els.noticeBar.hidden = !text;
  els.noticeBar.className = `notice-bar ${type}`;
  els.noticeBar.textContent = text || "";
  if (text && ttlMs > 0) {
    state.noticeTimer = setTimeout(() => {
      els.noticeBar.hidden = true;
    }, ttlMs);
  }
}

function autoResizePrompt() {
  els.promptInput.style.height = "auto";
  els.promptInput.style.height = `${Math.min(els.promptInput.scrollHeight, 220)}px`;
}

function scrollToBottom(force = false) {
  const el = els.transcript;
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  if (force || nearBottom) el.scrollTop = el.scrollHeight;
}

function hideEmptyState() {
  if (els.emptyState) els.emptyState.hidden = true;
}

function syncComposerButtons() {
  const hasContent = Boolean(els.promptInput.value.trim() || state.attachments.length);
  els.sendBtn.disabled = !hasContent;
  if (state.isStreaming) {
    els.abortBtn.hidden = false;
    // Codex/ChatGPT-style: when no draft text while running, show Stop as the sole primary button
    els.sendBtn.hidden = !hasContent;
  } else {
    els.abortBtn.hidden = true;
    els.sendBtn.hidden = false;
  }
}

function setRunning(running, stateKey) {
  state.isStreaming = running;
  state.runStateKey = stateKey || (running ? "status.running" : "status.idle");
  els.runStatus.textContent = t(state.runStateKey);
  els.connDot.className = `conn-dot ${running ? "busy" : "ok"}`;
  syncComposerButtons();
}

function renderExtStatuses() {
  const text = Array.from(state.extStatuses.values()).filter(Boolean).join(" · ");
  els.extStatus.textContent = text ? `· ${text}` : "";
}

function renderQueueBar() {
  const steer = state.queueSteering;
  const follow = state.queueFollowUp;
  if (!steer.length && !follow.length) {
    els.queueBar.hidden = true;
    return;
  }
  els.queueBar.hidden = false;
  els.queueBar.textContent = [
    steer.length ? t("action.queueSteer", { n: steer.length, items: steer.join(" | ") }) : "",
    follow.length ? t("action.queueFollowUp", { n: follow.length, items: follow.join(" | ") }) : "",
  ].filter(Boolean).join(" · ");
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const prev = btn.textContent;
      btn.textContent = t("msg.copied");
      setTimeout(() => { btn.textContent = prev || t("msg.copy"); }, 1200);
    }
  } catch { /* ignore */ }
}

function addSimpleMessage(role, content, extra = {}) {
  hideEmptyState();
  const wrap = document.createElement("div");
  wrap.className = `msg msg-${role}`.trim();

  const head = document.createElement("div");
  head.className = "msg-head";
  const roleEl = document.createElement("div");
  roleEl.className = "msg-role";
  const roleKey = role === "user" ? "msg.user" : role === "assistant" ? "msg.assistant" : role === "error" ? "msg.error" : "msg.system";
  roleEl.dataset.roleLabel = roleKey;
  roleEl.textContent = t(roleKey);
  head.appendChild(roleEl);

  const actions = document.createElement("div");
  actions.className = "msg-actions";
  if (role === "user" && extra.entryId) {
    const forkBtn = document.createElement("button");
    forkBtn.type = "button";
    forkBtn.className = "mini-btn";
    forkBtn.textContent = t("msg.fork");
    forkBtn.title = t("msg.forkTitle");
    forkBtn.onclick = () => forkFrom(extra.entryId);
    actions.appendChild(forkBtn);
  }
  if (content) {
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "mini-btn";
    copyBtn.dataset.copyBtn = "1";
    copyBtn.textContent = t("msg.copy");
    copyBtn.onclick = () => copyText(content, copyBtn);
    actions.appendChild(copyBtn);
  }
  head.appendChild(actions);

  const body = document.createElement("div");
  body.className = role === "assistant" ? "msg-body md" : "msg-body";
  if (role === "assistant") body.innerHTML = renderMarkdown(content);
  else body.textContent = content;

  wrap.append(head, body);

  if (Array.isArray(extra.images) && extra.images.length) {
    const imgRow = document.createElement("div");
    imgRow.className = "msg-images";
    for (const img of extra.images) {
      const el = document.createElement("img");
      el.src = img.previewUrl || `data:${img.mimeType};base64,${img.data}`;
      el.alt = t("msg.image");
      imgRow.appendChild(el);
    }
    wrap.appendChild(imgRow);
  }

  els.messages.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function ensureAssistantContainer() {
  hideEmptyState();
  if (state.activeAssistant) return state.activeAssistant;
  const wrap = document.createElement("div");
  wrap.className = "msg msg-assistant";
  const head = document.createElement("div");
  head.className = "msg-head";
  const roleEl = document.createElement("div");
  roleEl.className = "msg-role";
  roleEl.dataset.roleLabel = "msg.assistant";
  roleEl.textContent = t("msg.assistant");
  const actions = document.createElement("div");
  actions.className = "msg-actions";
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "mini-btn";
  copyBtn.dataset.copyBtn = "1";
  copyBtn.textContent = t("msg.copy");
  actions.appendChild(copyBtn);
  head.append(roleEl, actions);
  wrap.appendChild(head);
  els.messages.appendChild(wrap);

  const container = { el: wrap, blocks: new Map(), copyBtn, toolGroup: null };
  copyBtn.onclick = () => {
    const full = Array.from(container.blocks.values())
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n\n");
    copyText(full, copyBtn);
  };
  state.activeAssistant = container;
  return container;
}

function getOrCreateAssistantBlock(contentIndex, kind) {
  const container = ensureAssistantContainer();
  if (container.blocks.has(contentIndex)) return container.blocks.get(contentIndex);

  let block;
  if (kind === "thinking") {
    const details = document.createElement("details");
    details.className = "block";
    const summary = document.createElement("summary");
    summary.innerHTML = `<span class="block-label" data-thinking-label="1">${escapeHtml(t("msg.thinking"))}</span><span class="block-meta"></span>`;
    const body = document.createElement("div");
    body.className = "block-body";
    details.append(summary, body);
    container.el.appendChild(details);
    block = { type: "thinking", text: "", el: details, bodyEl: body, metaEl: summary.querySelector(".block-meta") };
  } else {
    const body = document.createElement("div");
    body.className = "msg-body md";
    container.el.appendChild(body);
    block = { type: "text", text: "", el: body, bodyEl: body };
  }
  container.blocks.set(contentIndex, block);
  return block;
}

function summarizeArgs(toolName, args) {
  if (!args || typeof args !== "object") return "";
  if (args.command) return args.command;
  if (args.path) return args.path;
  if (args.file_path) return args.file_path;
  if (args.pattern) return args.pattern;
  const s = JSON.stringify(args);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

function extractResultText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  if (Array.isArray(result.content)) {
    return result.content
      .map((part) => (part.type === "text" ? part.text : `[${part.type}]`))
      .join("\n");
  }
  return JSON.stringify(result, null, 2);
}

function extractEntrySnippet(entry) {
  if (!entry) return "";
  if (entry.type === "compaction") return t("side.treeCompact");
  const msg = entry.message;
  if (!msg) return entry.type || "";
  if (typeof msg.content === "string") {
    return msg.content.replace(/\s+/g, " ").trim();
  }
  if (Array.isArray(msg.content)) {
    const textPart = msg.content.find((c) => c.type === "text" && c.text);
    if (textPart) return textPart.text.replace(/\s+/g, " ").trim();
    const tc = msg.content.find((c) => c.type === "toolCall");
    if (tc) return tc.name || "tool";
  }
  return msg.role || entry.type || "";
}

function renderInspectorTree() {
  const roots = state.sessionTree?.tree || [];
  const leafId = state.sessionTree?.leafId || null;
  els.inspTreeList.innerHTML = "";

  // Build parent map to compute exact active path from leafId -> root
  const parentMap = new Map();
  const indexNodes = (nodes) => {
    for (const n of nodes || []) {
      const e = n.entry;
      if (e?.id) parentMap.set(e.id, e.parentId || null);
      indexNodes(n.children);
    }
  };
  indexNodes(roots);

  const activeSet = new Set();
  let cur = leafId;
  const guard = new Set();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    activeSet.add(cur);
    cur = parentMap.get(cur) || null;
  }

  let branchLeaves = 0;
  const flatRows = [];
  const walk = (nodes, depth) => {
    for (const n of nodes || []) {
      const e = n.entry || {};
      const children = n.children || [];
      if (!children.length) branchLeaves++;
      const role = e.message?.role;
      const isInteresting =
        role === "user" ||
        role === "assistant" ||
        e.type === "compaction";
      if (isInteresting) {
        flatRows.push({ entry: e, depth });
      }
      const nextDepth = children.length > 1 ? depth + 1 : depth;
      walk(children, Math.min(nextDepth, 4));
    }
  };
  walk(roots, 0);

  if (!flatRows.length) {
    els.inspTreeCount.textContent = "0";
    els.inspTreeList.innerHTML = `<div class="insp-empty">${escapeHtml(t("side.noTree"))}</div>`;
    return;
  }

  els.inspTreeCount.textContent = String(Math.max(1, branchLeaves));
  const recent = flatRows.slice(-60);
  for (const { entry, depth } of recent) {
    const isLeaf = Boolean(leafId && entry.id === leafId);
    const onPath = Boolean(entry.id && activeSet.has(entry.id));
    const role = entry.message?.role;
    const roleLabel =
      entry.type === "compaction" ? t("side.treeCompact")
        : role === "user" ? t("msg.user")
          : t("msg.assistant");
    const snippet = extractEntrySnippet(entry) || roleLabel;

    const row = document.createElement("div");
    row.className = `tree-row${onPath ? " on-path" : ""}${isLeaf ? " is-leaf" : ""}`;
    row.title = snippet;

    for (let i = 0; i < depth; i++) {
      const g = document.createElement("span");
      g.className = `tree-guide${onPath ? " on-path" : ""}`;
      row.appendChild(g);
    }

    const dot = document.createElement("span");
    dot.className = `tree-dot${onPath ? " on-path" : ""}${isLeaf ? " is-leaf" : ""}`;
    row.appendChild(dot);

    const tag = document.createElement("span");
    tag.className = "tree-role";
    tag.textContent = roleLabel;
    row.appendChild(tag);

    const txt = document.createElement("span");
    txt.className = "tree-text";
    txt.textContent = isLeaf ? `${snippet} ●` : snippet;
    row.appendChild(txt);

    if (role === "user" && entry.id) {
      const fb = document.createElement("button");
      fb.type = "button";
      fb.className = "tree-fork-btn";
      fb.textContent = t("msg.fork");
      fb.title = t("msg.forkTitle");
      fb.onclick = (e) => {
        e.stopPropagation();
        forkFrom(entry.id);
      };
      row.appendChild(fb);
    }

    els.inspTreeList.appendChild(row);
  }
  els.inspTreeList.scrollTop = els.inspTreeList.scrollHeight;
}

async function refreshTree() {
  try {
    const data = await rpc({ type: "get_tree" });
    state.sessionTree = {
      tree: Array.isArray(data?.tree) ? data.tree : [],
      leafId: data?.leafId || null,
    };
  } catch {
    state.sessionTree = { tree: [], leafId: null };
  }
  renderInspectorTree();
}

function renderInspectorTools() {
  els.inspToolCount.textContent = String(state.toolHistory.length);
  els.inspToolsList.innerHTML = "";
  if (!state.toolHistory.length) {
    els.inspToolsList.innerHTML = `<div class="insp-empty">${escapeHtml(t("side.noTools"))}</div>`;
    return;
  }
  for (const item of state.toolHistory.slice().reverse()) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-item";
    const statusText = item.status === "running" ? t("msg.running") : item.status === "error" ? t("msg.err") : t("msg.done");
    const badgeCls = item.status === "running" ? "running" : item.status === "error" ? "err" : "ok";
    const dur = typeof item.durationMs === "number" ? ` ${item.durationMs}ms` : "";
    btn.innerHTML = `<div class="insp-item-top"><span>${escapeHtml(item.name)}</span><span class="block-badge ${badgeCls}">${escapeHtml(statusText + dur)}</span></div><div class="insp-item-sub">${escapeHtml(item.summary || "")}</div>`;
    btn.onclick = () => {
      const target = state.toolBlocks.get(item.id)?.el;
      if (target) {
        const parentGroup = target.closest("details.tools-group");
        if (parentGroup) parentGroup.open = true;
        target.open = true;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    els.inspToolsList.appendChild(btn);
  }
}

function getAllCommands() {
  const builtins = [
    { name: "settings", description: t("cmd.settings"), source: "builtin" },
    { name: "model", description: t("cmd.model"), source: "builtin" },
    { name: "thinking", description: t("cmd.thinking"), source: "builtin" },
    { name: "new", description: t("cmd.new"), source: "builtin" },
    { name: "resume", description: t("cmd.resume"), source: "builtin" },
    { name: "name", description: t("cmd.name"), source: "builtin" },
    { name: "session", description: t("cmd.session"), source: "builtin" },
    { name: "tree", description: t("cmd.tree"), source: "builtin" },
    { name: "fork", description: t("cmd.fork"), source: "builtin" },
    { name: "clone", description: t("cmd.clone"), source: "builtin" },
    { name: "compact", description: t("cmd.compact"), source: "builtin" },
    { name: "copy", description: t("cmd.copy"), source: "builtin" },
    { name: "export", description: t("cmd.export"), source: "builtin" },
    { name: "reload", description: t("cmd.reload"), source: "builtin" },
    { name: "hotkeys", description: t("cmd.hotkeys"), source: "builtin" },
    { name: "quit", description: t("cmd.quit"), source: "builtin" },
    { name: "login", description: t("cmd.login"), source: "builtin" },
    { name: "logout", description: t("cmd.logout"), source: "builtin" },
    { name: "scoped-models", description: t("cmd.scopedModels"), source: "tui" },
    { name: "import", description: t("cmd.import"), source: "tui" },
    { name: "share", description: t("cmd.share"), source: "tui" },
    { name: "trust", description: t("cmd.trust"), source: "tui" },
    { name: "changelog", description: t("cmd.changelog"), source: "tui" },
    { name: "bug", description: t("cmd.bug"), source: "tui" },
  ];
  const seen = new Set(builtins.map((c) => c.name));
  const merged = [...builtins];
  for (const cmd of state.commands) {
    if (cmd?.name && !seen.has(cmd.name)) {
      seen.add(cmd.name);
      merged.push(cmd);
    }
  }
  return merged;
}

function renderInspectorCommands() {
  const allCmds = getAllCommands();
  els.inspCmdCount.textContent = String(allCmds.length);
  els.inspCmdsList.innerHTML = "";
  if (!allCmds.length) {
    els.inspCmdsList.innerHTML = `<div class="insp-empty">${escapeHtml(t("side.noCommands"))}</div>`;
    return;
  }
  for (const cmd of allCmds) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insp-item";
    const desc = cmd.description || cmd.source || "";
    btn.title = desc ? `/${cmd.name} — ${desc}` : `/${cmd.name}`;
    btn.innerHTML = `<div class="insp-item-top"><span>/${escapeHtml(cmd.name)}</span></div><div class="insp-item-sub">${escapeHtml(desc)}</div>`;
    btn.onclick = () => {
      els.promptInput.value = `/${cmd.name} `;
      autoResizePrompt();
      els.promptInput.focus();
    };
    els.inspCmdsList.appendChild(btn);
  }
}

function ensureToolGroup(assistantEl) {
  // Always keep ONE shared tools-group per assistant turn (placed right after .msg-head)
  let group = assistantEl?.querySelector(":scope > details.tools-group");
  if (!group) {
    group = document.createElement("details");
    group.className = "tools-group";
    group.open = false;
    const summary = document.createElement("summary");
    summary.innerHTML = `<span class="block-label" data-tg-label="1"></span><span class="block-meta" data-tg-meta="1"></span><span class="block-badge" data-tg-badge="1"></span>`;
    const body = document.createElement("div");
    body.className = "tools-group-body";
    group.append(summary, body);
    group._items = [];
    const head = assistantEl?.querySelector(":scope > .msg-head");
    if (head && head.nextSibling) {
      assistantEl.insertBefore(group, head.nextSibling);
    } else if (head) {
      assistantEl.appendChild(group);
    } else {
      assistantEl.appendChild(group);
    }
  }
  return group;
}

function updateToolGroupSummary(group) {
  if (!group || !group._items) return;
  const items = group._items;
  const total = items.length;
  const running = items.filter((i) => i.status === "running").length;
  const errors = items.filter((i) => i.status === "error").length;
  const totalMs = items.reduce((acc, i) => acc + (typeof i.durationMs === "number" ? i.durationMs : 0), 0);
  const labelEl = group.querySelector("[data-tg-label]");
  const metaEl = group.querySelector("[data-tg-meta]");
  const badgeEl = group.querySelector("[data-tg-badge]");

  if (labelEl) {
    labelEl.textContent = running > 0
      ? t("msg.toolsGroupRunning", { n: total })
      : total === 1
        ? t("msg.toolsGroupOne")
        : t("msg.toolsGroup", { n: total });
  }
  if (metaEl) {
    const names = [...new Set(items.map((i) => i.name))].slice(0, 4).join(", ");
    metaEl.textContent = names;
  }
  if (badgeEl) {
    const dur = totalMs > 0 ? (totalMs >= 1000 ? `${(totalMs / 1000).toFixed(1)}s` : `${totalMs}ms`) : "";
    if (running > 0) {
      badgeEl.className = "block-badge running";
      badgeEl.textContent = t("msg.running");
    } else if (errors > 0) {
      badgeEl.className = "block-badge err";
      badgeEl.textContent = [t("msg.toolsGroupErr", { err: errors }), dur].filter(Boolean).join(" · ");
    } else {
      badgeEl.className = "block-badge ok";
      badgeEl.textContent = [t("msg.done"), dur].filter(Boolean).join(" · ");
    }
  }
}

function renderToolStart(toolCallId, toolName, args) {
  hideEmptyState();
  const details = document.createElement("details");
  details.className = "block";
  const summary = document.createElement("summary");
  const label = document.createElement("span");
  label.className = "block-label";
  label.textContent = toolName;
  const metaText = summarizeArgs(toolName, args);
  const meta = document.createElement("span");
  meta.className = "block-meta";
  meta.textContent = metaText;
  const badge = document.createElement("span");
  badge.className = "block-badge running";
  badge.dataset.toolBadge = "running";
  badge.textContent = t("msg.running");
  summary.append(label, meta, badge);

  const body = document.createElement("div");
  body.className = "block-body";
  const argsPreview = args ? `${t("msg.args")}:\n${JSON.stringify(args, null, 2)}\n\n` : "";
  body.textContent = argsPreview;

  details.append(summary, body);
  const assistantEl = state.activeAssistant ? state.activeAssistant.el : els.messages;
  const group = ensureToolGroup(assistantEl);
  const groupBody = group.querySelector(".tools-group-body");
  groupBody.appendChild(details);

  const itemMeta = { id: toolCallId, name: toolName, status: "running", durationMs: undefined };
  group._items.push(itemMeta);
  updateToolGroupSummary(group);

  state.toolBlocks.set(toolCallId, { el: details, badgeEl: badge, bodyEl: body, metaEl: meta, argsPreview, group, itemMeta });

  if (!state.toolHistory.some((h) => h.id === toolCallId)) {
    state.toolHistory.push({ id: toolCallId, name: toolName, summary: metaText, status: "running", durationMs: undefined });
    renderInspectorTools();
  }
  scrollToBottom();
}

function renderToolUpdate(toolCallId, partialResult) {
  const entry = state.toolBlocks.get(toolCallId);
  if (!entry) return;
  entry.bodyEl.textContent = `${entry.argsPreview}${extractResultText(partialResult)}`;
}

function renderToolEnd(toolCallId, result, isError, durationMs) {
  const entry = state.toolBlocks.get(toolCallId);
  if (!entry) return;
  const status = isError ? "error" : "done";
  const dur = typeof durationMs === "number" ? `${durationMs}ms` : "";
  entry.badgeEl.className = `block-badge ${isError ? "err" : "ok"}`;
  entry.badgeEl.dataset.toolBadge = status;
  entry.badgeEl.dataset.dur = dur;
  entry.badgeEl.textContent = [isError ? t("msg.err") : t("msg.done"), dur].filter(Boolean).join(" · ");
  entry.bodyEl.textContent = `${entry.argsPreview}${extractResultText(result)}`;

  if (entry.itemMeta) {
    entry.itemMeta.status = status;
    entry.itemMeta.durationMs = durationMs;
    updateToolGroupSummary(entry.group);
  }

  const h = state.toolHistory.find((item) => item.id === toolCallId);
  if (h) {
    h.status = status;
    h.durationMs = durationMs;
    renderInspectorTools();
  }
}

function renderStoredMessages(messages, forkMap = new Map()) {
  els.messages.innerHTML = "";
  state.activeAssistant = null;
  state.toolBlocks.clear();
  state.toolHistory = [];
  renderInspectorTools();

  if (!messages || !messages.length) {
    els.emptyState.hidden = false;
    els.messages.appendChild(els.emptyState);
    return;
  }

  for (const msg of messages) {
    if (msg.role === "user") {
      state.activeAssistant = null;
      const text = typeof msg.content === "string"
        ? msg.content
        : Array.isArray(msg.content)
          ? msg.content.filter((c) => c.type === "text").map((c) => c.text).join("\n")
          : "";
      const images = Array.isArray(msg.content)
        ? msg.content.filter((c) => c.type === "image" && c.data && c.mimeType)
        : [];
      const entryId = text ? forkMap.get(text) : undefined;
      if (text || images.length) addSimpleMessage("user", text, { images, entryId });
    } else if (msg.role === "assistant") {
      // Keep consecutive assistant turns (separated only by toolResult) in ONE container
      const container = ensureAssistantContainer();
      const baseIdx = container.blocks.size;
      const parts = Array.isArray(msg.content) ? msg.content : [];
      parts.forEach((part, idx) => {
        const key = baseIdx + idx;
        if (part.type === "thinking" && part.thinking) {
          const b = getOrCreateAssistantBlock(key, "thinking");
          b.text = part.thinking;
          b.bodyEl.textContent = part.thinking;
          b.metaEl.textContent = t("msg.chars", { n: b.text.length });
        } else if (part.type === "text" && part.text) {
          const b = getOrCreateAssistantBlock(key, "text");
          b.text = part.text;
          b.bodyEl.innerHTML = renderMarkdown(part.text);
        } else if (part.type === "toolCall") {
          renderToolStart(part.id, part.name, part.arguments);
        }
      });
      if (msg.errorMessage) addSimpleMessage("error", msg.errorMessage);
    } else if (msg.role === "toolResult") {
      renderToolEnd(msg.toolCallId, msg, Boolean(msg.isError), msg.durationMs);
    }
  }
  state.activeAssistant = null;
  scrollToBottom(true);
}

function renderModels() {
  els.modelSelect.innerHTML = "";
  if (!state.models.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = state.currentModel?.id || t("action.defaultModel");
    els.modelSelect.appendChild(opt);
    return;
  }
  for (const m of state.models) {
    const opt = document.createElement("option");
    opt.value = `${m.provider}::${m.id}`;
    opt.textContent = m.name || m.id;
    if (state.currentModel && state.currentModel.provider === m.provider && state.currentModel.id === m.id) {
      opt.selected = true;
    }
    els.modelSelect.appendChild(opt);
  }
}

function renderThinkingOptions() {
  els.thinkingSelect.innerHTML = "";
  for (const lvl of state.thinkingLevels) {
    const opt = document.createElement("option");
    opt.value = lvl;
    opt.textContent = t("action.thinkLabel", { level: lvl });
    if (lvl === state.thinkingLevel) opt.selected = true;
    els.thinkingSelect.appendChild(opt);
  }
}

function renderStats() {
  const s = state.lastStats;
  const ctxPct = s?.contextUsage?.percent;
  els.statsCtx.textContent = t("status.ctx", { val: ctxPct != null ? `${Math.round(ctxPct)}%` : "—" });
  els.statsTokens.textContent = t("status.tok", { val: formatNum(s?.tokens?.total || 0) });
  els.statsCost.textContent = `$${Number(s?.cost || 0).toFixed(3)}`;

  els.inspCtxBar.style.width = `${Math.max(0, Math.min(100, Number(ctxPct || 0)))}%`;
  els.inspTokIn.textContent = formatNum(s?.tokens?.input || 0);
  els.inspTokOut.textContent = formatNum(s?.tokens?.output || 0);
  els.inspTokCache.textContent = formatNum(s?.tokens?.cacheRead || 0);
  els.inspTokCost.textContent = `$${Number(s?.cost || 0).toFixed(3)}`;
}

async function refreshState() {
  const [metaRes, st] = await Promise.all([
    transport.getMeta(),
    rpc({ type: "get_state" }),
  ]);

  els.restartBtn.hidden = Boolean(metaRes.running);
  state.cwd = metaRes.cwd || "";
  els.cwdText.textContent = shortPath(state.cwd);
  els.cwdBtn.title = state.cwd;

  state.sessionId = st.sessionId || "";
  state.sessionFile = st.sessionFile || "";
  state.sessionName = st.sessionName || "";
  els.sessionTitleBtn.textContent = state.sessionName || t("nav.newSessionDefault");
  els.inspSessionId.textContent = state.sessionId ? state.sessionId.slice(0, 12) : "—";
  els.inspSessionId.title = state.sessionId || "";

  state.currentModel = st.model || null;
  state.thinkingLevel = st.thinkingLevel || "off";
  setRunning(Boolean(st.isStreaming), st.isCompacting ? "status.compacting" : undefined);

  await Promise.all([
    refreshModels(),
    refreshThinkingLevels(),
    refreshStats(),
    refreshCommands(),
    refreshSessions(),
    refreshTree(),
  ]);
}

async function refreshModels() {
  try {
    const data = await rpc({ type: "get_available_models" });
    state.models = data?.models || [];
  } catch { state.models = []; }
  renderModels();
}

async function refreshThinkingLevels() {
  try {
    const data = await rpc({ type: "get_available_thinking_levels" });
    state.thinkingLevels = data?.levels || ["off"];
  } catch { state.thinkingLevels = ["off"]; }
  renderThinkingOptions();
}

async function refreshStats() {
  try {
    state.lastStats = await rpc({ type: "get_session_stats" });
    renderStats();
  } catch { /* ignore */ }
}

async function refreshCommands() {
  try {
    const data = await rpc({ type: "get_commands" });
    state.commands = Array.isArray(data?.commands) ? data.commands : [];
  } catch { state.commands = []; }
  renderInspectorCommands();
}

async function refreshSessions() {
  try {
    const data = await transport.listSessions();
    state.allSessions = data.sessions || [];
  } catch { state.allSessions = []; }
  renderSessionList();
}

async function loadConversation() {
  try {
    const [msgData, forkData] = await Promise.all([
      rpc({ type: "get_messages" }),
      rpc({ type: "get_fork_messages" }).catch(() => ({ messages: [] })),
    ]);
    const forkMap = new Map();
    for (const f of forkData?.messages || []) {
      if (f.text && f.entryId) forkMap.set(f.text, f.entryId);
    }
    renderStoredMessages(msgData?.messages || [], forkMap);
  } catch (err) {
    showNotice(err.message, "error");
  }
}

function renderSpeedMetrics() {
  const ttftStr = state.lastTtftMs != null
    ? (state.lastTtftMs >= 1000 ? `${(state.lastTtftMs / 1000).toFixed(2)}s` : `${Math.round(state.lastTtftMs)}ms`)
    : "—";
  const tpsStr = state.lastTps != null && Number.isFinite(state.lastTps)
    ? `${state.lastTps.toFixed(1)} tok/s`
    : "—";

  if (els.inspTtft) els.inspTtft.textContent = ttftStr;
  if (els.inspTps) els.inspTps.textContent = tpsStr;

  if (els.statsSpeed) {
    const parts = [];
    if (state.lastTtftMs != null) parts.push(`TTFT ${ttftStr}`);
    if (state.lastTps != null && Number.isFinite(state.lastTps)) parts.push(tpsStr);
    els.statsSpeed.hidden = !parts.length;
    els.statsSpeed.textContent = parts.length ? `${parts.join(" · ")} ·` : "";
  }
}

function recordStreamDelta(deltaText, usage) {
  const now = performance.now();
  if (!state.runStartedAt) state.runStartedAt = now;
  if (!state.firstTokenAt) {
    state.firstTokenAt = now;
    state.lastTtftMs = Math.max(0, now - state.runStartedAt);
  }
  state.streamChars += (deltaText || "").length;
  if (usage && typeof usage.output === "number" && usage.output > 0) {
    state.streamOutTokens = usage.output;
  }
  const genMs = Math.max(100, now - state.firstTokenAt);
  const effectiveTokens = state.streamOutTokens > 0
    ? state.streamOutTokens
    : Math.max(1, state.streamChars / 3.5);
  state.lastTps = effectiveTokens / (genMs / 1000);
  renderSpeedMetrics();
}

function handlePiEvent(ev) {
  switch (ev.type) {
    case "agent_start":
      state.runStartedAt = performance.now();
      state.firstTokenAt = 0;
      state.streamChars = 0;
      state.streamOutTokens = 0;
      setRunning(true, "status.running");
      break;
    case "agent_settled":
      state.activeAssistant = null;
      setRunning(false, ev.aborted ? "status.aborted" : "status.idle");
      renderSpeedMetrics();
      refreshStats();
      refreshSessions();
      refreshTree();
      break;
    case "message_start":
      // Keep the same assistant container across multi-step tool turns until agent_settled
      if (ev.message?.role === "assistant" && !state.activeAssistant) {
        ensureAssistantContainer();
      }
      break;
    case "message_update": {
      const u = ev.assistantMessageEvent;
      if (!u) break;
      const turnOffset = state.activeAssistant ? (state.activeAssistant._turnOffset || 0) : 0;
      const blockKey = `${turnOffset}:${u.contentIndex}`;
      if (u.type === "text_delta") {
        recordStreamDelta(u.delta, ev.usage);
        const b = getOrCreateAssistantBlock(blockKey, "text");
        b.text += u.delta || "";
        b.bodyEl.innerHTML = renderMarkdown(b.text);
        scrollToBottom();
      } else if (u.type === "text_end") {
        const b = getOrCreateAssistantBlock(blockKey, "text");
        b.text = u.content ?? b.text;
        b.bodyEl.innerHTML = renderMarkdown(b.text);
        scrollToBottom();
      } else if (u.type === "thinking_delta") {
        recordStreamDelta(u.delta, ev.usage);
        const b = getOrCreateAssistantBlock(blockKey, "thinking");
        b.text += u.delta || "";
        b.bodyEl.textContent = b.text;
        b.metaEl.textContent = t("msg.chars", { n: b.text.length });
      } else if (u.type === "thinking_end") {
        const b = getOrCreateAssistantBlock(blockKey, "thinking");
        b.text = u.content ?? b.text;
        b.bodyEl.textContent = b.text;
        b.metaEl.textContent = t("msg.chars", { n: b.text.length });
      }
      break;
    }
    case "message_end":
      if (ev.message?.role === "assistant") {
        const outTok = ev.message.usage?.output;
        if (typeof outTok === "number" && outTok > 0 && state.firstTokenAt) {
          const genMs = Math.max(100, performance.now() - state.firstTokenAt);
          state.streamOutTokens = outTok;
          state.lastTps = outTok / (genMs / 1000);
          renderSpeedMetrics();
        }
        if (ev.message.errorMessage) addSimpleMessage("error", ev.message.errorMessage);
        if (state.activeAssistant) {
          state.activeAssistant._turnOffset = (state.activeAssistant._turnOffset || 0) + 1;
        }
      }
      break;
    case "tool_execution_start":
      renderToolStart(ev.toolCallId, ev.toolName, ev.args);
      break;
    case "tool_execution_update":
      renderToolUpdate(ev.toolCallId, ev.partialResult);
      break;
    case "tool_execution_end":
      renderToolEnd(ev.toolCallId, ev.result, ev.isError, ev.durationMs);
      break;
    case "queue_update":
      state.queueSteering = ev.steering || [];
      state.queueFollowUp = ev.followUp || [];
      renderQueueBar();
      break;
    case "compaction_start":
      state.isCompacting = true;
      setRunning(true, "status.compacting");
      break;
    case "compaction_end":
      state.isCompacting = false;
      if (ev.errorMessage) showNotice(t("action.compactFailed", { err: ev.errorMessage }), "error");
      else if (!ev.aborted) {
        addSimpleMessage("system", t("action.compacted", {
          before: formatNum(ev.result?.tokensBefore),
          after: formatNum(ev.result?.estimatedTokensAfter),
        }));
      }
      setRunning(false);
      refreshStats();
      break;
    case "auto_retry_start":
      showNotice(t("action.retrying", { attempt: ev.attempt, max: ev.maxAttempts, err: ev.errorMessage || "" }), "warning", 6000);
      break;
    case "auto_retry_end":
      if (!ev.success) showNotice(t("action.retryFailed", { err: ev.finalError || "" }), "error", 7000);
      break;
    case "session_info_changed":
      state.sessionName = ev.name || "";
      els.sessionTitleBtn.textContent = state.sessionName || t("nav.newSessionDefault");
      refreshSessions();
      break;
    case "thinking_level_changed":
      state.thinkingLevel = ev.level || "off";
      els.thinkingSelect.value = state.thinkingLevel;
      break;
    case "extension_error":
      showNotice(t("action.extError", { event: ev.event, err: ev.error }), "error", 7000);
      break;
    case "extension_ui_request":
      handleExtensionUiRequest(ev);
      break;
    case "response":
      if (ev.success === false && ev.error) showNotice(ev.error, "error");
      break;
  }
}

async function sendExtUiResponse(payload) {
  els.extUiHost.hidden = true;
  els.extUiHost.innerHTML = "";
  await transport.sendExtUi(payload);
}

function handleExtensionUiRequest(req) {
  switch (req.method) {
    case "notify":
      showNotice(req.message, req.notifyType || "info", 5000);
      return;
    case "setStatus":
      if (req.statusText) state.extStatuses.set(req.statusKey, req.statusText);
      else state.extStatuses.delete(req.statusKey);
      renderExtStatuses();
      return;
    case "setTitle":
      if (req.title) document.title = req.title;
      return;
    case "set_editor_text":
      els.promptInput.value = req.text || "";
      autoResizePrompt();
      els.promptInput.focus();
      return;
    case "select":
    case "confirm":
    case "input":
    case "editor":
      break;
    default:
      return;
  }

  els.extUiHost.hidden = false;
  els.extUiHost.innerHTML = "";

  const title = document.createElement("div");
  title.className = "ext-ui-title";
  title.textContent = req.title || req.method;
  els.extUiHost.appendChild(title);

  if (req.message) {
    const msg = document.createElement("div");
    msg.className = "ext-ui-msg";
    msg.textContent = req.message;
    els.extUiHost.appendChild(msg);
  }

  const actions = document.createElement("div");
  actions.className = "ext-ui-actions";

  if (req.method === "confirm") {
    const yes = document.createElement("button");
    yes.className = "send-btn";
    yes.textContent = t("ext.confirm");
    yes.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, confirmed: true });
    const no = document.createElement("button");
    no.className = "ghost-btn";
    no.textContent = t("ext.cancel");
    no.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, confirmed: false });
    actions.append(yes, no);
  } else if (req.method === "select") {
    for (const option of req.options || []) {
      const b = document.createElement("button");
      b.className = "ghost-btn";
      b.style.borderColor = "var(--border)";
      b.textContent = option;
      b.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, value: option });
      actions.appendChild(b);
    }
    const cancel = document.createElement("button");
    cancel.className = "ghost-btn";
    cancel.textContent = t("ext.cancel");
    cancel.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, cancelled: true });
    actions.appendChild(cancel);
  } else if (req.method === "input" || req.method === "editor") {
    const field = req.method === "editor" ? document.createElement("textarea") : document.createElement("input");
    field.className = "side-input mono";
    if (req.method === "editor") {
      field.rows = 5;
      field.value = req.prefill || "";
    } else {
      field.type = "text";
      field.placeholder = req.placeholder || "";
    }
    els.extUiHost.appendChild(field);
    const ok = document.createElement("button");
    ok.className = "send-btn";
    ok.textContent = t("ext.submit");
    ok.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, value: field.value });
    const cancel = document.createElement("button");
    cancel.className = "ghost-btn";
    cancel.textContent = t("ext.cancel");
    cancel.onclick = () => sendExtUiResponse({ type: "extension_ui_response", id: req.id, cancelled: true });
    actions.append(ok, cancel);
    field.focus();
  }

  els.extUiHost.appendChild(actions);
}

// Image attachments
function renderAttachments() {
  els.attachments.innerHTML = "";
  els.attachments.hidden = !state.attachments.length;
  for (const att of state.attachments) {
    const chip = document.createElement("div");
    chip.className = "att-chip";
    const img = document.createElement("img");
    img.src = att.previewUrl;
    img.alt = att.name;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "att-remove";
    rm.textContent = "×";
    rm.title = t("composer.removeImage");
    rm.onclick = () => {
      state.attachments = state.attachments.filter((a) => a.id !== att.id);
      renderAttachments();
    };
    chip.append(img, rm);
    els.attachments.appendChild(chip);
  }
  syncComposerButtons();
}

function addImageFiles(files) {
  for (const file of files) {
    if (!file.type?.startsWith("image/")) continue;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const comma = dataUrl.indexOf(",");
      if (comma === -1) return;
      state.attachments.push({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        name: file.name || "image.png",
        mimeType: file.type,
        data: dataUrl.slice(comma + 1),
        previewUrl: dataUrl,
      });
      renderAttachments();
    };
    reader.readAsDataURL(file);
  }
}

// Slash menu
function updateSlashMenu() {
  const val = els.promptInput.value;
  if (!val.startsWith("/") || val.includes(" ") || val.includes("\n")) {
    els.slashMenu.hidden = true;
    state.slashFiltered = [];
    return;
  }
  const q = val.slice(1).toLowerCase();
  const matches = getAllCommands().filter((c) => {
    const name = (c.name || "").toLowerCase();
    const desc = (c.description || "").toLowerCase();
    return name.includes(q) || desc.includes(q);
  }).slice(0, 14);
  state.slashFiltered = matches;
  state.slashActiveIdx = 0;

  if (!matches.length) {
    els.slashMenu.hidden = true;
    return;
  }
  els.slashMenu.hidden = false;
  els.slashMenu.innerHTML = "";
  matches.forEach((cmd, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slash-item${idx === state.slashActiveIdx ? " active" : ""}`;
    const desc = cmd.description || cmd.source || "";
    btn.title = desc ? `/${cmd.name} — ${desc}` : `/${cmd.name}`;
    btn.innerHTML = `<span>/${escapeHtml(cmd.name)}</span><span class="slash-desc">${escapeHtml(desc)}</span>`;
    btn.onclick = () => selectSlashCommand(idx);
    els.slashMenu.appendChild(btn);
  });
}

function selectSlashCommand(idx) {
  const cmd = state.slashFiltered[idx];
  if (!cmd) return;
  els.promptInput.value = `/${cmd.name} `;
  els.slashMenu.hidden = true;
  state.slashFiltered = [];
  autoResizePrompt();
  els.promptInput.focus();
}

function highlightSlashActive() {
  els.slashMenu.querySelectorAll(".slash-item").forEach((el, idx) => {
    el.classList.toggle("active", idx === state.slashActiveIdx);
  });
}

async function handleBuiltinCommand(text) {
  const match = text.match(/^\/([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/);
  if (!match) return false;
  const cmd = match[1].toLowerCase();
  const arg = (match[2] || "").trim();

  try {
    switch (cmd) {
      case "settings":
        openSettingsModal();
        return true;
      case "new": {
        const r = await rpc({ type: "new_session" });
        if (r?.cancelled) { showNotice(t("action.newCancelled"), "warning"); return true; }
        state.extStatuses.clear();
        renderExtStatuses();
        await Promise.all([refreshState(), loadConversation()]);
        return true;
      }
      case "name": {
        if (!arg) {
          addSimpleMessage("system", t("cmd.currentName", { name: state.sessionName || t("nav.newSessionDefault") }));
          return true;
        }
        await rpc({ type: "set_session_name", name: arg });
        state.sessionName = arg;
        els.sessionTitleBtn.textContent = arg;
        refreshSessions();
        return true;
      }
      case "session": {
        const s = await rpc({ type: "get_session_stats" });
        state.lastStats = s;
        renderStats();
        addSimpleMessage("system", t("cmd.sessionInfo", {
          id: (s?.sessionId || state.sessionId || "—").slice(0, 12),
          msgs: s?.totalMessages ?? 0,
          tok: formatNum(s?.tokens?.total || 0),
          cost: Number(s?.cost || 0).toFixed(4),
        }));
        return true;
      }
      case "model": {
        if (!arg) {
          els.modelSelect.focus();
          return true;
        }
        const q = arg.toLowerCase();
        const found = state.models.find((m) =>
          `${m.provider}/${m.id}`.toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
        );
        if (!found) {
          showNotice(t("cmd.modelNotFound", { q: arg }), "warning");
          return true;
        }
        state.currentModel = await rpc({ type: "set_model", provider: found.provider, modelId: found.id });
        renderModels();
        await refreshThinkingLevels();
        showNotice(t("cmd.modelSwitched", { name: found.name || found.id }), "info");
        return true;
      }
      case "thinking": {
        if (!arg) {
          els.thinkingSelect.focus();
          return true;
        }
        const lvl = arg.toLowerCase();
        await rpc({ type: "set_thinking_level", level: lvl });
        state.thinkingLevel = lvl;
        els.thinkingSelect.value = lvl;
        showNotice(t("cmd.thinkingSet", { level: lvl }), "info");
        return true;
      }
      case "compact": {
        const payload = { type: "compact" };
        if (arg) payload.customInstructions = arg;
        await rpc(payload);
        return true;
      }
      case "clone": {
        const r = await rpc({ type: "clone" });
        if (r?.cancelled) { showNotice(t("action.cloneCancelled"), "warning"); return true; }
        showNotice(t("action.cloned"), "info");
        await Promise.all([refreshState(), loadConversation()]);
        return true;
      }
      case "fork": {
        const data = await rpc({ type: "get_fork_messages" });
        const list = data?.messages || [];
        if (!list.length) {
          showNotice(t("cmd.noForkable"), "warning");
          return true;
        }
        els.extUiHost.hidden = false;
        els.extUiHost.innerHTML = "";
        const title = document.createElement("div");
        title.className = "ext-ui-title";
        title.textContent = t("cmd.forkPick");
        els.extUiHost.appendChild(title);
        const actions = document.createElement("div");
        actions.className = "ext-ui-actions";
        for (const item of list.slice(-8).reverse()) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "ghost-btn";
          b.style.borderColor = "var(--border)";
          b.textContent = (item.text || "").slice(0, 48) || item.entryId;
          b.onclick = () => {
            els.extUiHost.hidden = true;
            els.extUiHost.innerHTML = "";
            forkFrom(item.entryId);
          };
          actions.appendChild(b);
        }
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "ghost-btn";
        cancel.textContent = t("ext.cancel");
        cancel.onclick = () => { els.extUiHost.hidden = true; els.extUiHost.innerHTML = ""; };
        actions.appendChild(cancel);
        els.extUiHost.appendChild(actions);
        return true;
      }
      case "copy": {
        const r = await rpc({ type: "get_last_assistant_text" });
        if (!r?.text) { showNotice(t("cmd.noLastMsg"), "warning"); return true; }
        await copyText(r.text);
        showNotice(t("cmd.copiedLast"), "info");
        return true;
      }
      case "export": {
        const payload = { type: "export_html" };
        if (arg) payload.outputPath = arg;
        const r = await rpc(payload);
        if (r?.path) showNotice(t("action.exported", { path: r.path }), "info", 7000);
        return true;
      }
      case "reload": {
        await restartPi();
        await Promise.all([refreshState(), loadConversation()]);
        showNotice(t("cmd.reloaded"), "info");
        return true;
      }
      case "hotkeys": {
        addSimpleMessage("system", t("cmd.hotkeysList"));
        return true;
      }
      case "resume": {
        setLeftCollapsed(false);
        els.sessionsSearch.focus();
        els.sessionsSearch.select();
        return true;
      }
      case "tree": {
        const data = await rpc({ type: "get_tree" });
        const lines = [];
        let count = 0;
        const walk = (nodes, depth) => {
          for (const node of nodes || []) {
            count++;
            const e = node.entry || {};
            const mark = e.id && e.id === data?.leafId ? " ●" : "";
            const role = e.message?.role || e.type || "entry";
            const indent = "  ".repeat(Math.min(depth, 5));
            lines.push(`${indent}${role} (${(e.id || "").slice(0, 8)})${mark}`);
            walk(node.children, depth + 1);
          }
        };
        walk(data?.tree || [], 0);
        if (!count) {
          addSimpleMessage("system", t("cmd.treeEmpty"));
        } else {
          addSimpleMessage("system", `${t("cmd.treeTitle", { n: count })}\n${lines.slice(0, 40).join("\n")}`);
        }
        return true;
      }
      case "login": {
        if (!arg) {
          await openSettingsModal({ focusAuth: true });
          return true;
        }
        const mode = await transport.authLogin(arg, null);
        if (mode === "terminal_opened") {
          showNotice(t("settings.authTerminal", { p: arg }), "info", 7000);
        } else {
          showNotice(t("settings.authSaved", { p: arg }), "info", 5000);
        }
        return true;
      }
      case "logout": {
        if (!arg) {
          await openSettingsModal({ focusAuth: true });
          return true;
        }
        await transport.authLogout(arg);
        showNotice(t("settings.authLoggedOut", { p: arg }), "info", 5000);
        await refreshState();
        return true;
      }
      case "scoped-models":
      case "import":
      case "share":
      case "trust":
      case "changelog":
      case "bug": {
        showNotice(t("cmd.tuiOnly", { cmd }), "info", 5500);
        return true;
      }
      case "quit": {
        if (isTauri) {
          tauriApi?.window?.getCurrentWindow?.()?.close?.();
        }
        return true;
      }
      default:
        return false;
    }
  } catch (err) {
    showNotice(err.message, "error");
    return true;
  }
}

async function submitPrompt(e) {
  e?.preventDefault();
  const text = els.promptInput.value.trim();
  const pendingImages = [...state.attachments];
  if (!text && !pendingImages.length) return;

  els.promptInput.value = "";
  els.slashMenu.hidden = true;
  state.slashFiltered = [];
  state.attachments = [];
  renderAttachments();
  autoResizePrompt();

  if (!pendingImages.length && text.startsWith("/")) {
    const handled = await handleBuiltinCommand(text);
    if (handled) return;
  }

  if (!state.isStreaming || state.streamingMode === "steer") {
    addSimpleMessage("user", text, { images: pendingImages });
  }

  try {
    const payload = { type: "prompt", message: text };
    if (pendingImages.length) {
      payload.images = pendingImages.map((img) => ({ type: "image", data: img.data, mimeType: img.mimeType }));
    }
    if (state.isStreaming) payload.streamingBehavior = state.streamingMode;
    const res = await rpc(payload);
    if (res?.disposition === "handled") setRunning(false);
  } catch (err) {
    showNotice(err.message, "error");
    els.promptInput.value = text;
    state.attachments = pendingImages;
    renderAttachments();
    autoResizePrompt();
  }
}

async function abortRun() {
  try {
    const cleared = await rpc({ type: "clear_queue" });
    await rpc({ type: "abort" });
    const restored = [...(cleared?.steering || []), ...(cleared?.followUp || [])].join("\n");
    if (restored) {
      els.promptInput.value = els.promptInput.value ? `${els.promptInput.value}\n${restored}` : restored;
      autoResizePrompt();
    }
  } catch (err) {
    showNotice(err.message, "error");
  }
}

async function forkFrom(entryId) {
  try {
    const r = await rpc({ type: "fork", entryId });
    if (r?.cancelled) { showNotice(t("action.forkCancelled"), "warning"); return; }
    showNotice(t("action.forked"), "info");
    if (r?.text) { els.promptInput.value = r.text; autoResizePrompt(); }
    await Promise.all([refreshState(), loadConversation()]);
  } catch (err) {
    showNotice(err.message, "error");
  }
}

function cleanSessionTitle(s) {
  const raw = (s.name || s.preview || s.id || "").trim();
  const cleaned = raw
    .replace(/[\uE000-\uF8FF]/g, "") // strip powerline / nerd font glyphs
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || s.id || "Untitled";
}

function formatRelativeTime(ms) {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return t("sessions.justNow");
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function timeGroupKey(ms) {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const startWeek = startToday - 6 * 86_400_000;
  if (ms >= startToday) return "sessions.grpToday";
  if (ms >= startYesterday) return "sessions.grpYesterday";
  if (ms >= startWeek) return "sessions.grpWeek";
  return "sessions.grpOlder";
}

function persistPins() {
  localStorage.setItem("pi-gui-pinned", JSON.stringify(Array.from(state.pinnedSessions)));
}

function renderSessionItem(s) {
  const isPinned = state.pinnedSessions.has(s.path);
  const isActive = s.id === state.sessionId || s.path === state.sessionFile;
  const row = document.createElement("div");
  row.className = `session-item${isActive ? " active" : ""}${isPinned ? " pinned" : ""}`;
  row.setAttribute("role", "button");
  row.tabIndex = 0;

  const main = document.createElement("div");
  main.className = "session-item-main";
  const title = document.createElement("div");
  title.className = "session-item-title";
  const cleanTitle = cleanSessionTitle(s);
  title.textContent = cleanTitle;
  title.title = cleanTitle;
  const meta = document.createElement("div");
  meta.className = "session-item-meta";
  const rel = formatRelativeTime(s.mtimeMs);
  meta.textContent = state.sessionGroup === "cwd" ? rel : `${shortPath(s.cwd)} · ${rel}`;
  main.append(title, meta);

  const actions = document.createElement("div");
  actions.className = "session-item-actions";

  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = `session-act-btn${isPinned ? " pin-active" : ""}`;
  pinBtn.title = isPinned ? t("sessions.unpin") : t("sessions.pin");
  pinBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="${isPinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
  pinBtn.onclick = (e) => {
    e.stopPropagation();
    if (state.pinnedSessions.has(s.path)) state.pinnedSessions.delete(s.path);
    else state.pinnedSessions.add(s.path);
    persistPins();
    renderSessionList();
  };

  actions.appendChild(pinBtn);

  if (isTauri) {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "session-act-btn del";
    delBtn.title = t("sessions.delete");
    const trashSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;
    delBtn.innerHTML = trashSvg;
    let armedTimer = null;
    let armed = false;
    const disarm = () => {
      armed = false;
      clearTimeout(armedTimer);
      delBtn.className = "session-act-btn del";
      delBtn.innerHTML = trashSvg;
    };
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      if (!armed) {
        armed = true;
        row.classList.add("pinned"); // keep action row visible while armed
        delBtn.className = "session-act-btn del-armed";
        delBtn.textContent = t("sessions.confirmDel");
        armedTimer = setTimeout(() => {
          disarm();
          if (!state.pinnedSessions.has(s.path)) row.classList.remove("pinned");
        }, 3500);
        return;
      }
      disarm();
      try {
        await transport.deleteSession(s.path);
        state.pinnedSessions.delete(s.path);
        persistPins();
        showNotice(t("sessions.deleted"), "info");
        if (s.path === state.sessionFile) {
          await rpc({ type: "new_session" });
          await Promise.all([refreshState(), loadConversation()]);
        } else {
          await refreshSessions();
        }
      } catch (err) {
        showNotice(err.message, "error");
      }
    };
    actions.appendChild(delBtn);
  }

  const openSession = async () => {
    try {
      const r = await rpc({ type: "switch_session", sessionPath: s.path });
      if (r?.cancelled) { showNotice(t("sessions.switchCancelled"), "warning"); return; }
      await Promise.all([refreshState(), loadConversation()]);
    } catch (err) {
      showNotice(err.message, "error");
    }
  };
  row.onclick = openSession;
  row.onkeydown = (e) => { if (e.key === "Enter") openSession(); };

  row.append(main, actions);
  return row;
}

function renderSessionList() {
  els.scopeAllBtn?.classList.toggle("active", state.sessionScope === "all");
  els.scopeCwdBtn?.classList.toggle("active", state.sessionScope === "cwd");
  els.groupTimeBtn?.classList.toggle("active", state.sessionGroup === "time");
  els.groupCwdBtn?.classList.toggle("active", state.sessionGroup === "cwd");

  const q = (els.sessionsSearch.value || "").trim().toLowerCase();
  const filtered = state.allSessions.filter((s) => {
    if (state.sessionScope === "cwd" && state.cwd && s.cwd !== state.cwd) return false;
    if (!q) return true;
    return (
      (s.name || "").toLowerCase().includes(q) ||
      (s.preview || "").toLowerCase().includes(q) ||
      (s.cwd || "").toLowerCase().includes(q)
    );
  });

  els.sessionsList.innerHTML = "";
  if (!state.allSessions.length) {
    els.sessionsList.innerHTML = `<div class="session-item-meta" style="padding:10px">${escapeHtml(t("sessions.empty"))}</div>`;
    return;
  }
  if (!filtered.length) {
    els.sessionsList.innerHTML = `<div class="session-item-meta" style="padding:10px">${escapeHtml(t("sessions.noMatch"))}</div>`;
    return;
  }

  const pinned = filtered.filter((s) => state.pinnedSessions.has(s.path));
  const rest = filtered.filter((s) => !state.pinnedSessions.has(s.path));

  const appendGroup = (label, items) => {
    if (!items.length) return;
    const lbl = document.createElement("div");
    lbl.className = "session-group-label";
    lbl.textContent = label;
    els.sessionsList.appendChild(lbl);
    for (const s of items) els.sessionsList.appendChild(renderSessionItem(s));
  };

  if (pinned.length) appendGroup(t("sessions.grpPinned"), pinned);

  if (state.sessionGroup === "cwd") {
    const byCwd = new Map();
    for (const s of rest) {
      const k = s.cwd || "~";
      if (!byCwd.has(k)) byCwd.set(k, []);
      byCwd.get(k).push(s);
    }
    for (const [cwd, items] of byCwd.entries()) {
      appendGroup(shortPath(cwd), items);
    }
  } else {
    const order = ["sessions.grpToday", "sessions.grpYesterday", "sessions.grpWeek", "sessions.grpOlder"];
    const buckets = new Map(order.map((k) => [k, []]));
    for (const s of rest) {
      buckets.get(timeGroupKey(s.mtimeMs)).push(s);
    }
    for (const key of order) {
      appendGroup(t(key), buckets.get(key));
    }
  }
}

async function restartPi(cwd) {
  const data = await transport.restart(cwd);
  els.restartBtn.hidden = true;
  return data;
}

function handleStatusEvent(s) {
  if (s.type === "process_exit" && !s.expected) {
    els.connDot.className = "conn-dot err";
    state.runStateKey = "status.exited";
    els.runStatus.textContent = t("status.exited");
    els.restartBtn.hidden = false;
    showNotice(t("action.processExited", { code: s.code }), "error", 0);
  } else if (s.type === "process_start") {
    els.connDot.className = "conn-dot ok";
    els.restartBtn.hidden = true;
    refreshState().then(loadConversation).catch(() => {});
  }
}

function showSetupModal(env) {
  els.setupModal.hidden = false;
  els.setupNoNpm.hidden = Boolean(env?.npmFound);
  els.setupInstallBtn.hidden = !env?.npmFound;
  els.setupInstallBtn.disabled = false;
  els.setupInstallBtn.textContent = t("setup.install");
}

function hideSetupModal() {
  els.setupModal.hidden = true;
}

async function ensurePiAvailable() {
  if (!isTauri) return true;
  try {
    const env = await transport.checkEnv();
    if (env?.piFound) {
      hideSetupModal();
      return true;
    }
    showSetupModal(env);
    return false;
  } catch {
    return true;
  }
}

function connectEvents() {
  if (isTauri) {
    tauriApi.event.listen("pi-event", (event) => {
      if (event?.payload) handlePiEvent(event.payload);
    });
    tauriApi.event.listen("pi-status", (event) => {
      if (event?.payload) handleStatusEvent(event.payload);
    });
    tauriApi.event.listen("pi-install-log", (event) => {
      const line = event?.payload?.line;
      if (!line) return;
      els.setupLog.hidden = false;
      els.setupLog.textContent += `${line}\n`;
      els.setupLog.scrollTop = els.setupLog.scrollHeight;
    });
    els.connDot.className = "conn-dot ok";
    els.restartBtn.hidden = true;
    ensurePiAvailable().then((ok) => {
      if (ok) refreshState().then(loadConversation).catch((err) => showNotice(err.message, "error"));
    });
    return;
  }

  const es = new EventSource("/api/events");
  es.addEventListener("ready", () => {
    els.connDot.className = "conn-dot ok";
    els.restartBtn.hidden = true;
    refreshState().then(loadConversation).catch((err) => showNotice(err.message, "error"));
  });
  es.addEventListener("pi", (e) => {
    try { handlePiEvent(JSON.parse(e.data)); } catch { /* ignore */ }
  });
  es.addEventListener("status", (e) => {
    try { handleStatusEvent(JSON.parse(e.data)); } catch { /* ignore */ }
  });
  es.onerror = () => {
    els.connDot.className = "conn-dot err";
    state.runStateKey = "status.disconnected";
    els.runStatus.textContent = t("status.disconnected");
  };
}

// Sidebar collapse persistence & shortcuts
function syncSidebarToggleVisuals() {
  const leftOpen = !els.appGrid.classList.contains("left-collapsed");
  const rightOpen = !els.appGrid.classList.contains("right-collapsed");
  els.toggleLeftBtn.classList.toggle("toggle-active", leftOpen);
  els.toggleLeftBtn.setAttribute("aria-pressed", String(leftOpen));
  els.toggleRightBtn.classList.toggle("toggle-active", rightOpen);
  els.toggleRightBtn.setAttribute("aria-pressed", String(rightOpen));
}

function setLeftCollapsed(collapsed) {
  els.appGrid.classList.toggle("left-collapsed", collapsed);
  localStorage.setItem("pi-gui-left-collapsed", collapsed ? "1" : "0");
  syncSidebarToggleVisuals();
}

function setRightCollapsed(collapsed) {
  els.appGrid.classList.toggle("right-collapsed", collapsed);
  localStorage.setItem("pi-gui-right-collapsed", collapsed ? "1" : "0");
  syncSidebarToggleVisuals();
}

function toggleLeftSidebar() {
  setLeftCollapsed(!els.appGrid.classList.contains("left-collapsed"));
}

function toggleRightSidebar() {
  setRightCollapsed(!els.appGrid.classList.contains("right-collapsed"));
}

function applySidebarState() {
  const leftCollapsed = localStorage.getItem("pi-gui-left-collapsed") === "1";
  const rightCollapsed = localStorage.getItem("pi-gui-right-collapsed") === "1";
  els.appGrid.classList.toggle("left-collapsed", leftCollapsed);
  els.appGrid.classList.toggle("right-collapsed", rightCollapsed);
  syncSidebarToggleVisuals();
}

els.toggleLeftBtn.addEventListener("click", toggleLeftSidebar);
els.toggleRightBtn.addEventListener("click", toggleRightSidebar);
els.collapseLeftBtn?.addEventListener("click", () => setLeftCollapsed(true));
els.collapseRightBtn?.addEventListener("click", () => setRightCollapsed(true));

document.addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod || e.key.toLowerCase() !== "b") return;
  if (e.altKey || e.shiftKey) {
    e.preventDefault();
    toggleRightSidebar();
  } else {
    e.preventDefault();
    toggleLeftSidebar();
  }
});

// Delegated copy for code blocks
els.messages.addEventListener("click", (e) => {
  const btn = e.target.closest(".code-copy");
  if (!btn) return;
  const code = btn.parentElement?.querySelector("code");
  if (code) copyText(code.textContent || "", btn);
});

els.composer.addEventListener("submit", submitPrompt);
let imeComposing = false;
let imeEndedAt = 0;

els.promptInput.addEventListener("compositionstart", () => {
  imeComposing = true;
});
els.promptInput.addEventListener("compositionend", () => {
  imeComposing = false;
  imeEndedAt = Date.now();
});

function isImeEnter(e) {
  return Boolean(e.isComposing || imeComposing || e.keyCode === 229 || (Date.now() - imeEndedAt < 60));
}

els.promptInput.addEventListener("input", () => { autoResizePrompt(); updateSlashMenu(); syncComposerButtons(); });
els.promptInput.addEventListener("keydown", (e) => {
  if (isImeEnter(e)) return;

  if (!els.slashMenu.hidden && state.slashFiltered.length) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.slashActiveIdx = (state.slashActiveIdx + 1) % state.slashFiltered.length;
      highlightSlashActive();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      state.slashActiveIdx = (state.slashActiveIdx - 1 + state.slashFiltered.length) % state.slashFiltered.length;
      highlightSlashActive();
      return;
    }
    if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
      e.preventDefault();
      selectSlashCommand(state.slashActiveIdx);
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); els.slashMenu.hidden = true; return; }
  }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    submitPrompt();
  } else if (e.key === "Escape" && state.isStreaming) {
    e.preventDefault();
    abortRun();
  }
});

els.promptInput.addEventListener("paste", (e) => {
  const files = Array.from(e.clipboardData?.files || []);
  if (files.some((f) => f.type.startsWith("image/"))) addImageFiles(files);
});
els.composer.addEventListener("dragover", (e) => { e.preventDefault(); els.composer.classList.add("dragover"); });
els.composer.addEventListener("dragleave", () => els.composer.classList.remove("dragover"));
els.composer.addEventListener("drop", (e) => {
  e.preventDefault();
  els.composer.classList.remove("dragover");
  addImageFiles(Array.from(e.dataTransfer?.files || []));
});
els.attachBtn.addEventListener("click", () => els.fileInput.click());

// Voice input: in Tauri macOS prefer native system dictation (reliable, offline-capable);
// in standard browsers use Web Speech API. Never auto-sends.
(function initVoiceInput() {
  const isMacDesktop = isTauri && /Mac/i.test(navigator.userAgent || "");
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let listening = false;
  let baseDraft = "";

  const setListening = (on) => {
    listening = on;
    els.voiceBtn?.classList.toggle("listening", on);
  };

  const triggerNativeMacDictation = async () => {
    els.promptInput?.focus();
    try {
      await tauriApi.core.invoke("trigger_dictation");
      showNotice(t("composer.voiceDictation"), "info", 4000);
    } catch {
      showNotice(t("composer.voiceUnsupported"), "info", 5500);
    }
  };

  const toggleVoice = () => {
    if (isMacDesktop) {
      triggerNativeMacDictation();
      return;
    }
    if (!SpeechRec) {
      showNotice(t("composer.voiceUnsupported"), "info", 6000);
      els.promptInput?.focus();
      return;
    }
    if (listening && rec) {
      rec.stop();
      return;
    }
    rec = new SpeechRec();
    rec.lang = state.locale === "zh" ? "zh-CN" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    baseDraft = els.promptInput.value ? `${els.promptInput.value} ` : "";

    rec.onstart = () => {
      setListening(true);
      showNotice(t("composer.voiceListening"), "info", 0);
    };
    rec.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      els.promptInput.value = baseDraft + transcript;
      autoResizePrompt();
      syncComposerButtons();
    };
    rec.onerror = (event) => {
      setListening(false);
      showNotice(t("composer.voiceError", { err: event.error || "unknown" }), "warning", 5500);
    };
    rec.onend = () => {
      setListening(false);
      if (els.noticeBar.textContent === t("composer.voiceListening")) {
        els.noticeBar.hidden = true;
      }
      els.promptInput?.focus();
    };
    try {
      rec.start();
    } catch (err) {
      setListening(false);
      showNotice(t("composer.voiceError", { err: err.message }), "warning", 5500);
    }
  };

  els.voiceBtn?.addEventListener("click", toggleVoice);
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "v") {
      e.preventDefault();
      toggleVoice();
    }
  });
})();
els.fileInput.addEventListener("change", () => { addImageFiles(Array.from(els.fileInput.files || [])); els.fileInput.value = ""; });

els.abortBtn.addEventListener("click", abortRun);
els.restartBtn.addEventListener("click", async () => {
  try { await restartPi(); showNotice(t("action.restarted"), "info"); }
  catch (err) { showNotice(err.message, "error"); }
});

els.scopeAllBtn?.addEventListener("click", () => {
  state.sessionScope = "all";
  localStorage.setItem("pi-gui-session-scope", "all");
  renderSessionList();
});
els.scopeCwdBtn?.addEventListener("click", () => {
  state.sessionScope = "cwd";
  localStorage.setItem("pi-gui-session-scope", "cwd");
  renderSessionList();
});
els.groupTimeBtn?.addEventListener("click", () => {
  state.sessionGroup = "time";
  localStorage.setItem("pi-gui-session-group", "time");
  renderSessionList();
});
els.groupCwdBtn?.addEventListener("click", () => {
  state.sessionGroup = "cwd";
  localStorage.setItem("pi-gui-session-group", "cwd");
  renderSessionList();
});

els.modelSelect.addEventListener("change", async () => {
  const val = els.modelSelect.value;
  if (!val) return;
  const [provider, modelId] = val.split("::");
  try {
    state.currentModel = await rpc({ type: "set_model", provider, modelId });
    await refreshThinkingLevels();
  } catch (err) { showNotice(err.message, "error"); }
});

els.thinkingSelect.addEventListener("change", async () => {
  try { await rpc({ type: "set_thinking_level", level: els.thinkingSelect.value }); }
  catch (err) { showNotice(err.message, "error"); }
});

els.newSessionBtn.addEventListener("click", async () => {
  try {
    const r = await rpc({ type: "new_session" });
    if (r?.cancelled) { showNotice(t("action.newCancelled"), "warning"); return; }
    state.extStatuses.clear();
    renderExtStatuses();
    await Promise.all([refreshState(), loadConversation()]);
  } catch (err) { showNotice(err.message, "error"); }
});

els.refreshSessionsBtn.addEventListener("click", refreshSessions);
els.sessionsSearch.addEventListener("input", renderSessionList);

els.leftCmdsToggle?.addEventListener("click", () => {
  const collapsed = els.leftCmdsFold.classList.toggle("collapsed");
  els.leftCmdsToggle.setAttribute("aria-expanded", String(!collapsed));
});

els.sessionTitleBtn.addEventListener("click", () => {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "session-title-input";
  input.value = state.sessionName || "";
  input.placeholder = t("nav.newSessionDefault");
  els.sessionTitleBtn.hidden = true;
  els.sessionTitleBtn.parentElement.insertBefore(input, els.sessionTitleBtn.nextSibling);
  input.focus();
  input.select();

  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    input.remove();
    els.sessionTitleBtn.hidden = false;
    if (!save || next === (state.sessionName || "")) return;
    try {
      await rpc({ type: "set_session_name", name: next });
      state.sessionName = next;
      els.sessionTitleBtn.textContent = state.sessionName || t("nav.newSessionDefault");
      refreshSessions();
    } catch (err) {
      showNotice(err.message, "error");
    }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    else if (e.key === "Escape") { e.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
});

els.cwdBtn.addEventListener("click", () => {
  els.cwdInput.value = state.cwd;
  els.cwdModal.hidden = false;
  els.cwdInput.focus();
});
els.cwdClose.addEventListener("click", () => { els.cwdModal.hidden = true; });
els.cwdModal.addEventListener("click", (e) => {
  if (e.target === els.cwdModal) els.cwdModal.hidden = true;
});
els.cwdForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const next = els.cwdInput.value.trim();
  if (!next) return;
  try {
    const data = await restartPi(next);
    els.cwdModal.hidden = true;
    showNotice(t("cwd.switched", { cwd: shortPath(data.cwd) }), "info");
  } catch (err) { showNotice(err.message, "error"); }
});

function syncSettingsUi(env) {
  els.setLang.value = state.locale;
  els.setTheme.value = document.documentElement.dataset.theme || "dark";
  els.setGroup.value = state.sessionGroup;
  els.setScope.value = state.sessionScope;
  els.setCwdInput.value = state.cwd || "";
  if (env) {
    els.setPiStatus.textContent = env.piFound ? (env.piBin || t("settings.detected")) : t("settings.missing");
    els.setPiStatus.title = env.piBin || "";
    els.setNpmStatus.textContent = env.npmFound ? (env.npmBin || t("settings.detected")) : t("settings.missing");
    els.setNpmStatus.title = env.npmBin || "";
    els.setOpenSetup.hidden = Boolean(env.piFound);
  }
}

let authMode = "oauth";

function applyAuthMode(nextMode) {
  authMode = nextMode === "key" ? "key" : "oauth";
  els.authModeOauth?.classList.toggle("active", authMode === "oauth");
  els.authModeKey?.classList.toggle("active", authMode === "key");
  if (els.authKeyInput) els.authKeyInput.hidden = authMode !== "key";
  if (els.authLoginBtn) {
    els.authLoginBtn.textContent = authMode === "key" ? t("settings.authKeyBtn") : t("settings.authOauthBtn");
  }
  if (els.authHint) {
    els.authHint.textContent = authMode === "key" ? t("settings.authKeyHint") : t("settings.authOauthHint");
  }
  // Only show providers that belong to the selected sign-in mode
  els.authQuickPicks?.querySelectorAll(".quick-pill").forEach((pill) => {
    pill.hidden = (pill.dataset.mode || "key") !== authMode;
  });
}

els.authModeOauth?.addEventListener("click", () => applyAuthMode("oauth"));
els.authModeKey?.addEventListener("click", () => {
  applyAuthMode("key");
  els.authKeyInput?.focus();
});

// Settings center tab switcher
function setSettingsTab(tab) {
  document.querySelectorAll(".settings-nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.stab === tab);
  });
  document.querySelectorAll(".settings-pane").forEach((pane) => {
    pane.hidden = pane.dataset.spane !== tab;
  });
}

document.querySelectorAll(".settings-nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => setSettingsTab(btn.dataset.stab));
});

// Quick provider pills auto-switch OAuth vs API Key mode
els.authQuickPicks?.querySelectorAll(".quick-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    const p = pill.dataset.provider || "";
    const mode = pill.dataset.mode || "key";
    els.authQuickPicks.querySelectorAll(".quick-pill").forEach((el) => el.classList.toggle("active", el === pill));
    els.authProviderInput.value = p;
    applyAuthMode(mode);
    if (mode === "key") els.authKeyInput?.focus();
    else els.authLoginBtn?.focus();
  });
});

els.authReloadBtn?.addEventListener("click", async () => {
  try {
    await restartPi();
    await Promise.all([refreshAuthList(), refreshState()]);
    showNotice(t("cmd.reloaded"), "info", 3500);
  } catch (err) {
    showNotice(err.message, "error");
  }
});

async function refreshAuthList() {
  if (!els.authLoggedList) return;
  try {
    const list = await transport.listLoggedInProviders();
    els.authLoggedList.innerHTML = "";
    if (!list.length) {
      els.authLoggedList.innerHTML = `<div class="insp-empty">${escapeHtml(t("settings.authNone"))}</div>`;
      return;
    }
    for (const p of list) {
      const row = document.createElement("div");
      row.className = "auth-account-row";

      const left = document.createElement("div");
      left.className = "auth-account-left";
      const name = document.createElement("span");
      name.textContent = p;
      const badge = document.createElement("span");
      badge.className = "auth-status-badge";
      badge.textContent = "—";
      badge.hidden = true;
      left.append(name, badge);

      const actions = document.createElement("div");
      actions.className = "auth-account-actions";

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "mini-btn";
      checkBtn.textContent = t("settings.authCheck");
      checkBtn.onclick = async () => {
        checkBtn.disabled = true;
        try {
          const res = await transport.authCheck(p);
          const st = res?.status || "not_ready";
          badge.hidden = false;
          badge.className = `auth-status-badge ${st === "ready" ? "ready" : st === "invalid" ? "invalid" : ""}`;
          badge.textContent = st === "ready" ? t("settings.authReady") : st === "invalid" ? t("settings.authInvalid") : t("settings.authNotReady");
        } catch {
          badge.hidden = false;
          badge.className = "auth-status-badge invalid";
          badge.textContent = t("settings.authInvalid");
        } finally {
          checkBtn.disabled = false;
        }
      };

      const out = document.createElement("button");
      out.type = "button";
      out.className = "auth-chip-out";
      out.textContent = t("settings.authLogout");
      let armed = false;
      let timer = null;
      const disarm = () => {
        armed = false;
        clearTimeout(timer);
        out.classList.remove("armed");
        out.textContent = t("settings.authLogout");
      };
      out.onclick = async () => {
        if (!armed) {
          armed = true;
          out.classList.add("armed");
          out.textContent = t("settings.authConfirmOut");
          timer = setTimeout(disarm, 3500);
          return;
        }
        disarm();
        try {
          await transport.authLogout(p);
          showNotice(t("settings.authLoggedOut", { p }), "info", 4500);
          await refreshAuthList();
          await refreshState();
        } catch (err) {
          showNotice(err.message, "error");
        }
      };

      actions.append(checkBtn, out);
      row.append(left, actions);
      els.authLoggedList.appendChild(row);
    }
  } catch { /* ignore */ }
}

// Plugins & OpenAI-compatible provider gateways (neutral, decoupled)
const DEFAULT_GATEWAYS = [
  { id: "magpie", name: "magpie", url: "http://127.0.0.1:3425/v1" },
];

function loadGateways() {
  try {
    const raw = localStorage.getItem("pi-gui-gateways");
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch { /* ignore */ }
  return DEFAULT_GATEWAYS;
}

function saveGateways(list) {
  localStorage.setItem("pi-gui-gateways", JSON.stringify(list));
}

async function refreshPluginsPanel() {
  if (!els.gwList || !els.extList) return;
  const gateways = loadGateways();
  els.gwList.innerHTML = "";

  for (const gw of gateways) {
    const row = document.createElement("div");
    row.className = "auth-account-row";
    const col = document.createElement("div");
    col.className = "gw-item-col";
    const top = document.createElement("div");
    top.className = "auth-account-left";
    const nm = document.createElement("span");
    nm.textContent = gw.name;
    const badge = document.createElement("span");
    badge.className = "auth-status-badge";
    badge.textContent = "…";
    top.append(nm, badge);
    const sub = document.createElement("div");
    sub.className = "gw-groups";
    sub.textContent = gw.url;
    col.append(top, sub);

    const actions = document.createElement("div");
    actions.className = "auth-account-actions";
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "auth-chip-out";
    rm.textContent = t("settings.gwRemove");
    rm.onclick = () => {
      const next = loadGateways().filter((item) => item.id !== gw.id);
      saveGateways(next);
      refreshPluginsPanel();
    };
    actions.appendChild(rm);
    row.append(col, actions);
    els.gwList.appendChild(row);

    transport.probeGateway(gw.url).then((res) => {
      if (res?.ok) {
        badge.className = "auth-status-badge ready";
        badge.textContent = t("settings.gwOnline", { n: res.count || 0 });
        const grpSummary = Object.entries(res.groups || {})
          .map(([k, v]) => `${k}:${v}`)
          .join(" · ");
        sub.textContent = grpSummary ? `${gw.url} · ${grpSummary}` : gw.url;
      } else {
        badge.className = "auth-status-badge";
        badge.textContent = t("settings.gwOffline");
      }
    }).catch(() => {
      badge.className = "auth-status-badge";
      badge.textContent = t("settings.gwOffline");
    });
  }

  try {
    const exts = await transport.listExtensions();
    els.extList.innerHTML = "";
    if (!exts.length) {
      els.extList.innerHTML = `<div class="insp-empty">${escapeHtml(t("settings.noExtensions"))}</div>`;
      return;
    }
    for (const ext of exts) {
      const row = document.createElement("div");
      row.className = "auth-account-row";
      const left = document.createElement("div");
      left.className = "auth-account-left";
      const nm = document.createElement("span");
      nm.textContent = ext.name;
      const badge = document.createElement("span");
      badge.className = "auth-status-badge ready";
      badge.textContent = `${Math.max(1, Math.round((ext.size || 0) / 1024))} KB`;
      left.append(nm, badge);
      row.appendChild(left);
      els.extList.appendChild(row);
    }
  } catch { /* ignore */ }
}

els.pluginsRefreshBtn?.addEventListener("click", refreshPluginsPanel);
els.gwAddBtn?.addEventListener("click", () => {
  const name = (els.gwNameInput.value || "").trim();
  const url = (els.gwUrlInput.value || "").trim();
  if (!name || !url) return;
  const list = loadGateways();
  list.push({ id: `${name}-${Date.now()}`, name, url });
  saveGateways(list);
  els.gwNameInput.value = "";
  els.gwUrlInput.value = "";
  refreshPluginsPanel();
});

async function openSettingsModal(opts = {}) {
  els.settingsModal.hidden = false;
  setSettingsTab(opts.focusAuth ? "auth" : "appearance");
  syncSettingsUi();
  applyAuthMode(authMode);
  if (opts.focusAuth) {
    setTimeout(() => els.authProviderInput?.focus(), 40);
  }
  try {
    const [env, st] = await Promise.all([
      transport.checkEnv(),
      rpc({ type: "get_state" }).catch(() => null),
      refreshAuthList(),
      refreshPluginsPanel(),
    ]);
    syncSettingsUi(env);
    if (st && typeof st.autoCompactionEnabled === "boolean") {
      els.setAutoCompact.checked = st.autoCompactionEnabled;
    }
  } catch { /* ignore */ }
}

els.authLoginBtn?.addEventListener("click", async () => {
  const provider = (els.authProviderInput.value || "").trim();
  const key = (els.authKeyInput.value || "").trim();
  if (!provider) {
    showNotice(t("settings.authNeedProvider"), "warning");
    els.authProviderInput.focus();
    return;
  }
  if (authMode === "key" && !key) {
    showNotice(t("settings.authNeedKey"), "warning");
    els.authKeyInput.focus();
    return;
  }
  els.authLoginBtn.disabled = true;
  els.authLoginBtn.textContent = t("settings.authWorking");
  try {
    const mode = await transport.authLogin(provider, authMode === "key" ? key : null);
    els.authKeyInput.value = "";
    if (mode === "api_key_saved") {
      showNotice(t("settings.authSaved", { p: provider }), "info", 5000);
      await Promise.all([refreshAuthList(), refreshState()]);
    } else {
      showNotice(t("settings.authTerminal", { p: provider }), "info", 7000);
    }
  } catch (err) {
    showNotice(err.message, "error", 7000);
  } finally {
    els.authLoginBtn.disabled = false;
    applyAuthMode(authMode);
  }
});

els.settingsBtn?.addEventListener("click", openSettingsModal);
els.settingsClose?.addEventListener("click", () => { els.settingsModal.hidden = true; });
els.settingsModal?.addEventListener("click", (e) => {
  if (e.target === els.settingsModal) els.settingsModal.hidden = true;
});
els.setLang?.addEventListener("change", () => {
  state.locale = els.setLang.value === "zh" ? "zh" : "en";
  localStorage.setItem("pi-gui-lang", state.locale);
  applyI18n();
  syncSettingsUi();
});
els.setTheme?.addEventListener("change", () => {
  const next = els.setTheme.value === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("pi-gui-theme", next);
  syncThemeIcon();
});
els.setGroup?.addEventListener("change", () => {
  state.sessionGroup = els.setGroup.value === "cwd" ? "cwd" : "time";
  localStorage.setItem("pi-gui-session-group", state.sessionGroup);
  renderSessionList();
});
els.setScope?.addEventListener("change", () => {
  state.sessionScope = els.setScope.value === "cwd" ? "cwd" : "all";
  localStorage.setItem("pi-gui-session-scope", state.sessionScope);
  renderSessionList();
});
els.setAutoCompact?.addEventListener("change", async () => {
  try {
    await rpc({ type: "set_auto_compaction", enabled: els.setAutoCompact.checked });
    showNotice(t("settings.saved"), "info", 2000);
  } catch (err) { showNotice(err.message, "error"); }
});
els.setAutoRetry?.addEventListener("change", async () => {
  try {
    await rpc({ type: "set_auto_retry", enabled: els.setAutoRetry.checked });
    showNotice(t("settings.saved"), "info", 2000);
  } catch (err) { showNotice(err.message, "error"); }
});
els.setCwdApply?.addEventListener("click", async () => {
  const next = els.setCwdInput.value.trim();
  if (!next) return;
  try {
    const data = await restartPi(next);
    showNotice(t("cwd.switched", { cwd: shortPath(data.cwd) }), "info");
    syncSettingsUi();
  } catch (err) { showNotice(err.message, "error"); }
});
els.setRecheckBtn?.addEventListener("click", async () => {
  const env = await transport.checkEnv().catch(() => null);
  syncSettingsUi(env);
});
els.setOpenSetup?.addEventListener("click", async () => {
  els.settingsModal.hidden = true;
  const env = await transport.checkEnv().catch(() => ({ piFound: false, npmFound: false }));
  showSetupModal(env);
});

// Setup modal bindings
els.setupCopyBtn?.addEventListener("click", () => {
  copyText(els.setupCmd.textContent || "", els.setupCopyBtn);
});
els.setupRecheckBtn?.addEventListener("click", async () => {
  const ok = await ensurePiAvailable();
  if (ok) {
    try {
      await restartPi();
      await Promise.all([refreshState(), loadConversation()]);
      showNotice(t("setup.installed"), "info");
    } catch (err) {
      showNotice(err.message, "error");
    }
  }
});
els.setupInstallBtn?.addEventListener("click", async () => {
  els.setupInstallBtn.disabled = true;
  els.setupInstallBtn.textContent = t("setup.installing");
  els.setupLog.hidden = false;
  els.setupLog.textContent = "";
  try {
    await transport.installPi();
    hideSetupModal();
    showNotice(t("setup.installed"), "info");
    await Promise.all([refreshState(), loadConversation()]);
  } catch (err) {
    els.setupInstallBtn.disabled = false;
    els.setupInstallBtn.textContent = t("setup.install");
    showNotice(t("setup.failed", { err: err.message }), "error", 8000);
  }
});

els.langBtn.addEventListener("click", () => {
  state.locale = state.locale === "zh" ? "en" : "zh";
  localStorage.setItem("pi-gui-lang", state.locale);
  applyI18n();
});

const SUN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
const MOON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;

function syncThemeIcon() {
  els.themeBtn.innerHTML = document.documentElement.dataset.theme === "dark" ? SUN_SVG : MOON_SVG;
}

const savedTheme = localStorage.getItem("pi-gui-theme");
if (savedTheme === "light" || savedTheme === "dark") {
  document.documentElement.dataset.theme = savedTheme;
}
syncThemeIcon();
els.themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("pi-gui-theme", next);
  syncThemeIcon();
});

// Platform-specific frameless / overlay titlebar + reliable window dragging
(function initPlatformWindowChrome() {
  if (!isTauri) return;
  const ua = navigator.userAgent || "";
  const isMac = /Mac/i.test(ua);
  const isWin = /Win/i.test(ua);
  const appWindow = tauriApi?.window?.getCurrentWindow?.();
  if (isMac) {
    document.documentElement.classList.add("platform-macos");
  }
  if (isWin) {
    document.documentElement.classList.add("platform-windows");
    const winControls = $("win-controls");
    if (winControls) winControls.hidden = false;
    $("win-min-btn")?.addEventListener("click", () => appWindow?.minimize?.());
    $("win-max-btn")?.addEventListener("click", () => appWindow?.toggleMaximize?.());
    $("win-close-btn")?.addEventListener("click", () => appWindow?.close?.());
  }

  // Fallback drag handler for any non-interactive topbar / header blank area
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.detail === 2) return;
    const inDragArea = e.target.closest("[data-tauri-drag-region], .topbar, .sidebar-head, .mac-titlebar-spacer");
    if (!inDragArea) return;
    if (e.target.closest("button, input, select, textarea, a, [role='button']")) return;
    appWindow?.startDragging?.();
  });

  // Double-click blank topbar to maximize/restore
  document.addEventListener("dblclick", (e) => {
    const inDragArea = e.target.closest(".topbar, .sidebar-head, .mac-titlebar-spacer");
    if (!inDragArea) return;
    if (e.target.closest("button, input, select, textarea, a")) return;
    appWindow?.toggleMaximize?.();
  });
})();

// Draggable left/right sidebar width splitters + left commands vertical splitter + right section collapses
(function initLayoutControls() {
  const root = document.documentElement;
  const savedLeft = Number(localStorage.getItem("pi-gui-left-w") || 0);
  const savedRight = Number(localStorage.getItem("pi-gui-right-w") || 0);
  const savedCmdsH = Number(localStorage.getItem("pi-gui-cmds-h") || 0);
  if (savedLeft >= 180 && savedLeft <= 460) root.style.setProperty("--left-w", `${savedLeft}px`);
  if (savedRight >= 200 && savedRight <= 520) root.style.setProperty("--right-w", `${savedRight}px`);
  if (savedCmdsH >= 90 && savedCmdsH <= 460) root.style.setProperty("--cmds-h", `${savedCmdsH}px`);

  const bindColResizer = (handleId, side) => {
    const handle = $(handleId);
    if (!handle) return;
    handle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = side === "left"
        ? $("left-sidebar").getBoundingClientRect().width
        : $("right-sidebar").getBoundingClientRect().width;
      els.appGrid.classList.add("resizing", "resizing-col");
      handle.classList.add("active");

      const onMove = (mv) => {
        const dx = mv.clientX - startX;
        if (side === "left") {
          const next = Math.max(180, Math.min(460, Math.round(startWidth + dx)));
          root.style.setProperty("--left-w", `${next}px`);
          localStorage.setItem("pi-gui-left-w", String(next));
        } else {
          const next = Math.max(200, Math.min(520, Math.round(startWidth - dx)));
          root.style.setProperty("--right-w", `${next}px`);
          localStorage.setItem("pi-gui-right-w", String(next));
        }
      };

      const onUp = () => {
        els.appGrid.classList.remove("resizing", "resizing-col");
        handle.classList.remove("active");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  };

  bindColResizer("resize-left", "left");
  bindColResizer("resize-right", "right");

  // Vertical resizer between sessions list and available commands
  const rowHandle = $("resize-left-cmds");
  const cmdsList = $("insp-cmds-list");
  if (rowHandle && cmdsList) {
    rowHandle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (els.leftCmdsFold?.classList.contains("collapsed")) {
        els.leftCmdsFold.classList.remove("collapsed");
        els.leftCmdsToggle?.setAttribute("aria-expanded", "true");
      }
      const startY = e.clientY;
      const startH = cmdsList.getBoundingClientRect().height;
      els.appGrid.classList.add("resizing", "resizing-row");
      rowHandle.classList.add("active");

      const onMove = (mv) => {
        const dy = startY - mv.clientY;
        const maxH = Math.max(180, window.innerHeight - 260);
        const next = Math.max(90, Math.min(maxH, Math.round(startH + dy)));
        root.style.setProperty("--cmds-h", `${next}px`);
        localStorage.setItem("pi-gui-cmds-h", String(next));
      };

      const onUp = () => {
        els.appGrid.classList.remove("resizing", "resizing-row");
        rowHandle.classList.remove("active");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  // Collapsible right inspector sections with persistence
  document.querySelectorAll(".insp-collapse-btn").forEach((btn) => {
    const key = btn.dataset.collapse;
    const sec = btn.closest(".insp-section");
    if (!key || !sec) return;
    const storeKey = `pi-gui-sec-${key}-collapsed`;
    if (localStorage.getItem(storeKey) === "1") {
      sec.classList.add("collapsed");
      btn.setAttribute("aria-expanded", "false");
    }
    btn.addEventListener("click", () => {
      const collapsed = sec.classList.toggle("collapsed");
      btn.setAttribute("aria-expanded", String(!collapsed));
      localStorage.setItem(storeKey, collapsed ? "1" : "0");
    });
  });
})();

// Image lightbox preview (click any message image or composer thumbnail)
(function initImageLightbox() {
  const backdrop = $("image-lightbox");
  const imgEl = $("lightbox-img");
  const closeBtn = $("lightbox-close");
  if (!backdrop || !imgEl) return;

  const open = (src, alt) => {
    imgEl.src = src;
    imgEl.alt = alt || "image";
    backdrop.hidden = false;
  };
  const close = () => {
    backdrop.hidden = true;
    imgEl.src = "";
  };

  document.addEventListener("click", (e) => {
    const target = e.target;
    if (target instanceof HTMLImageElement && (target.closest(".msg-images") || target.closest(".att-chip"))) {
      e.preventDefault();
      e.stopPropagation();
      open(target.src, target.alt);
    }
  });
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  closeBtn?.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !backdrop.hidden) {
      e.preventDefault();
      close();
    }
  });
})();

applySidebarState();
applyI18n();
syncComposerButtons();
connectEvents();
