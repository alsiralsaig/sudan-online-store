var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/server/telegram.ts
async function sendTelegramPhoto(buffer, mime, caption) {
  if (!token()) return { sent: 0, skipped: "NOT_CONFIGURED" };
  const ids = chatIds();
  if (ids.length === 0) return { sent: 0, skipped: "NO_CHAT_ID" };
  let sent = 0;
  let skipped = "";
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  for (const chatId of ids) {
    try {
      const form = new FormData();
      form.append("chat_id", chatId);
      if (caption) form.append("caption", caption.slice(0, 900));
      form.append("photo", new Blob([new Uint8Array(buffer)], { type: mime }), `slip.${ext}`);
      const res = await withTimeout(api("sendPhoto"), { method: "POST", body: form }, 15e3);
      const payload = await res.json().catch(() => null);
      if (payload?.ok) sent += 1;
      else if (!skipped) skipped = `API_${payload?.error_code ?? res.status}`;
    } catch (err) {
      if (!skipped) skipped = err.name === "AbortError" ? "TIMEOUT" : "NETWORK";
    }
  }
  return { sent, skipped };
}
async function sendTelegram(text2, opts = {}) {
  if (!token()) return { sent: 0, skipped: "NOT_CONFIGURED" };
  const print = fingerprint(text2);
  const now = Date.now();
  for (const [key, at] of recentSends) if (now - at > REPEAT_WINDOW_MS) recentSends.delete(key);
  if (recentSends.has(print)) return { sent: 0, skipped: "DUPLICATE" };
  recentSends.set(print, now);
  const ids = chatIds();
  if (ids.length === 0) return { sent: 0, skipped: "NO_CHAT_ID" };
  let sent = 0;
  let skipped = "";
  for (const chatId of ids) {
    try {
      const res = await withTimeout(api("sendMessage"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: text2,
          disable_web_page_preview: true,
          ...opts.markdown === false ? {} : { parse_mode: "Markdown" }
        })
      });
      const payload = await res.json().catch(() => null);
      if (payload?.ok) sent += 1;
      else if (!skipped) skipped = `API_${payload?.error_code ?? res.status}`;
    } catch (err) {
      if (!skipped) skipped = err.name === "AbortError" ? "TIMEOUT" : "NETWORK";
    }
  }
  return { sent, skipped };
}
async function discoverChats() {
  if (!token()) {
    return { ok: false, hint: "TELEGRAM_BOT_TOKEN \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637 \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645.", chats: [] };
  }
  try {
    const res = await withTimeout(api("getUpdates?timeout=0"));
    const payload = await res.json().catch(() => null);
    if (!payload?.ok) {
      return {
        ok: false,
        hint: payload?.description || "\u062A\u0644\u064A\u062C\u0631\u0627\u0645 \u0631\u0641\u0636 \u0627\u0644\u0637\u0644\u0628 \u2014 \u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u062A\u0648\u0643\u0646 \u0635\u062D\u064A\u062D \u0648\u0625\u0646\u0643 \u0623\u0631\u0633\u0644\u062A /start \u0644\u0644\u0628\u0648\u062A.",
        chats: []
      };
    }
    const seen = /* @__PURE__ */ new Map();
    for (const update of payload.result || []) {
      const chat = update?.message?.chat || update?.channel_post?.chat || update?.my_chat_member?.chat;
      if (!chat?.id) continue;
      seen.set(String(chat.id), {
        id: String(chat.id),
        name: [chat.first_name, chat.last_name].filter(Boolean).join(" ") || chat.title || chat.username || "\u2014",
        username: chat.username
      });
    }
    return {
      ok: true,
      hint: seen.size ? "\u0627\u0646\u0633\u062E \u0627\u0644\u0640 id \u0648\u062D\u0637\u0651\u0647 \u0641\u064A TELEGRAM_CHAT_IDS." : "\u0645\u0627 \u0641\u064A \u0645\u062D\u0627\u062F\u062B\u0627\u062A \u0628\u0639\u062F \u2014 \u0627\u0641\u062A\u062D \u0627\u0644\u0628\u0648\u062A \u0641\u064A \u062A\u0644\u064A\u062C\u0631\u0627\u0645 \u0648\u0627\u0636\u063A\u0637 Start \u0623\u0648 \u0623\u0631\u0633\u0644 /start \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.",
      chats: [...seen.values()]
    };
  } catch (err) {
    return {
      ok: false,
      hint: err.name === "AbortError" ? "\u0627\u0646\u062A\u0647\u0649 \u0648\u0642\u062A \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062A\u0644\u064A\u062C\u0631\u0627\u0645." : "\u0641\u0634\u0644 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062A\u0644\u064A\u062C\u0631\u0627\u0645.",
      chats: []
    };
  }
}
async function probeTelegramToken() {
  if (!token()) {
    return { configured: false, valid: false, error: "NO_TOKEN", remedy: "\u0636\u0639 TELEGRAM_BOT_TOKEN \u0641\u064A \u0645\u062A\u063A\u064A\u0651\u0631\u0627\u062A \u0628\u064A\u0626\u0629 Vercel \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0646\u0634\u0631." };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token()}/getMe`, {
      signal: AbortSignal.timeout(1e4)
    });
    const data = await res.json().catch(() => null);
    if (data?.ok) {
      return {
        configured: true,
        valid: true,
        botUsername: data.result?.username,
        botName: data.result?.first_name
      };
    }
    return {
      configured: true,
      valid: false,
      error: data?.description || `HTTP ${res.status}`,
      remedy: "\u0627\u0644\u062A\u0648\u0643\u0646 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0623\u064F\u0644\u063A\u064A. \u0627\u0641\u062A\u062D @BotFather \u2190 /revoke \u2190 \u0627\u0646\u0633\u062E \u0627\u0644\u062A\u0648\u0643\u0646 \u0627\u0644\u062C\u062F\u064A\u062F \u0648\u0636\u0639\u0647 \u0641\u064A Vercel \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0646\u0634\u0631."
    };
  } catch (err) {
    return {
      configured: true,
      valid: false,
      error: err instanceof Error ? err.message : "UNREACHABLE",
      remedy: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u062A\u0644\u062C\u0631\u0627\u0645 \u0645\u0646 \u0627\u0644\u062E\u0627\u062F\u0645. \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
    };
  }
}
var token, chatIds, kindList, telegramConfigured, telegramChatCount, telegramEnabledFor, api, withTimeout, recentSends, REPEAT_WINDOW_MS, fingerprint, telegramStatus;
var init_telegram = __esm({
  "src/server/telegram.ts"() {
    token = () => String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
    chatIds = () => String(process.env.TELEGRAM_CHAT_IDS || process.env.TELEGRAM_CHAT_ID || "").split(",").map((s) => s.trim()).filter(Boolean);
    kindList = () => (
      /* الافتراضي «all»: كل تنبيه (بيع، مخزون، فاتورة، طلب…) يذهب لتلجرام */
      String(process.env.TELEGRAM_KINDS || "all").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    );
    telegramConfigured = () => !!token() && chatIds().length > 0;
    telegramChatCount = () => chatIds().length;
    telegramEnabledFor = (kind) => {
      if (!telegramConfigured()) return false;
      const kinds = kindList();
      if (kinds.includes("all")) return true;
      return !!kind && kinds.includes(String(kind).toLowerCase());
    };
    api = (method) => `https://api.telegram.org/bot${token()}/${method}`;
    withTimeout = async (url, init, ms = 8e3) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ms);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };
    recentSends = /* @__PURE__ */ new Map();
    REPEAT_WINDOW_MS = 10 * 60 * 1e3;
    fingerprint = (text2) => `${text2.length}:${text2.slice(0, 80)}:${text2.slice(-40)}`;
    telegramStatus = () => ({
      configured: telegramConfigured(),
      chats: telegramChatCount(),
      kinds: kindList()
    });
  }
});

// src/server/email.ts
function toEmailBody(report) {
  return report.replace(/\*/g, "").replace(/^✅ /gm, "[\u0633\u0644\u064A\u0645] ").replace(/^❌ /gm, "[\u0645\u0634\u0643\u0644\u0629] ").replace(/^🚨 /gm, "[\u062A\u0646\u0628\u064A\u0647] ").replace(/^🕒 /gm, "\u0627\u0644\u0648\u0642\u062A: ");
}
function emailSubject(report) {
  return report.includes("\u{1F6A8}") || report.includes("\u274C") ? "\u062A\u0646\u0628\u064A\u0647 \u0633\u0646\u062F: \u0641\u064A \u0645\u0634\u0643\u0644\u0629 \u0645\u062D\u062A\u0627\u062C\u0629 \u0646\u0638\u0631\u0629" : "\u0633\u0646\u062F: \u0643\u0644 \u0627\u0644\u0641\u062D\u0648\u0635\u0627\u062A \u0633\u0644\u064A\u0645\u0629";
}
async function sendEmail(subject, report) {
  const key = apiKey();
  const to = recipients();
  if (!key) return { sent: 0, skipped: "NOT_CONFIGURED" };
  if (to.length === 0) return { sent: 0, skipped: "NO_RECIPIENT" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ from: sender(), to, subject, text: toEmailBody(report) }),
      signal: controller.signal
    });
    const payload = await res.json().catch(() => null);
    if (res.ok && payload?.id) return { sent: to.length, skipped: "" };
    return { sent: 0, skipped: `API_${payload?.statusCode ?? res.status}` };
  } catch (err) {
    return { sent: 0, skipped: err.name === "AbortError" ? "TIMEOUT" : "NETWORK" };
  } finally {
    clearTimeout(timer);
  }
}
var API_URL, TIMEOUT_MS, apiKey, recipients, sender, emailConfigured;
var init_email = __esm({
  "src/server/email.ts"() {
    API_URL = "https://api.resend.com/emails";
    TIMEOUT_MS = 8e3;
    apiKey = () => String(process.env.RESEND_API_KEY || "").trim();
    recipients = () => String(process.env.ALERT_EMAIL_TO || "").split(",").map((s) => s.trim()).filter((s) => s.includes("@"));
    sender = () => String(process.env.ALERT_EMAIL_FROM || "Sanad Alerts <onboarding@resend.dev>").trim();
    emailConfigured = () => !!apiKey() && recipients().length > 0;
  }
});

// src/server/alerts.ts
async function notifyAll(text2) {
  const channels = channelsConfigured();
  if (channels.length === 0) return { sent: 0, skipped: "NOT_CONFIGURED", channels };
  let sent = 0;
  let skipped = "";
  if (channels.includes("telegram")) {
    try {
      const v = await sendTelegram(text2);
      sent += v.sent;
      if (v.sent === 0 && !skipped) skipped = `telegram:${v.skipped}`;
    } catch (err) {
      if (!skipped) skipped = `telegram:THREW:${err.message.slice(0, 30)}`;
    }
  }
  if (channels.includes("email")) {
    try {
      const v = await sendEmail(emailSubject(text2), text2);
      sent += v.sent;
      if (v.sent === 0 && !skipped) skipped = `email:${v.skipped}`;
    } catch (err) {
      if (!skipped) skipped = `email:THREW:${err.message.slice(0, 30)}`;
    }
  }
  if (channels.includes("ntfy")) {
    try {
      const firstLine = text2.split("\n").find((l) => l.trim()) || "\u062A\u0646\u0628\u064A\u0647 \u0645\u0646 \u0633\u0646\u062F";
      const v = await sendNtfy(emailSubject(text2), text2, { dedupe: false });
      sent += v.sent;
      if (v.sent === 0 && !skipped) skipped = `ntfy:${v.skipped || firstLine.slice(0, 0)}`;
    } catch (err) {
      if (!skipped) skipped = `ntfy:THREW:${err.message.slice(0, 30)}`;
    }
  }
  return { sent, skipped, channels };
}
var channelsConfigured, anyChannelConfigured;
var init_alerts = __esm({
  "src/server/alerts.ts"() {
    init_telegram();
    init_email();
    init_ntfy();
    channelsConfigured = () => {
      const list2 = [];
      if (telegramConfigured()) list2.push("telegram");
      if (emailConfigured()) list2.push("email");
      if (ntfyConfigured()) list2.push("ntfy");
      return list2;
    };
    anyChannelConfigured = () => channelsConfigured().length > 0;
  }
});

// src/server/storage.ts
import { del, put } from "@vercel/blob";
async function revokePublicMediaUrl(url) {
  if (!blobEnabled()) throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  await del(url);
}
function blobEnabled() {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}
function storageMode() {
  return blobEnabled() ? "blob" : "database";
}
function extensionFor(mime) {
  return EXTENSIONS[mime] || "bin";
}
async function putMedia(id, data, mime, kind) {
  const path2 = `sanad/${kind}/${id}.${extensionFor(mime)}`;
  const result = await put(path2, data, {
    access: "public",
    contentType: mime,
    // Immutable ids: a re-upload always gets a new id, so caching is safe.
    addRandomSuffix: false,
    cacheControlMaxAge: 60 * 60 * 24 * 365
  });
  return result.url;
}
async function putInvoicePdf(orderId, data, fileName) {
  const safe = String(fileName || "invoice.pdf").replace(/[^\w.-]/g, "_").slice(0, 120);
  const path2 = `sanad/invoices/${orderId}/${safe}`;
  const result = await put(path2, data, {
    access: "public",
    contentType: "application/pdf",
    addRandomSuffix: true,
    cacheControlMaxAge: 60 * 60 * 24 * 7
  });
  return result.downloadUrl || `${result.url}${result.url.includes("?") ? "&" : "?"}download=1`;
}
var EXTENSIONS;
var init_storage = __esm({
  "src/server/storage.ts"() {
    EXTENSIONS = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov"
    };
  }
});

// src/server/watchdog.ts
var watchdog_exports = {};
__export(watchdog_exports, {
  alertDbFailure: () => alertDbFailure,
  buildReport: () => buildReport,
  resetAlertState: () => resetAlertState,
  runWatch: () => runWatch,
  runWatchdog: () => runWatchdog,
  shouldSendAlert: () => shouldSendAlert
});
function buildReport(checks, at = /* @__PURE__ */ new Date()) {
  const problems = checks.filter((c) => !c.ok);
  const stamp2 = at.toISOString().slice(0, 16).replace("T", " ");
  const lines = [];
  if (problems.length === 0) {
    lines.push("\u2705 *\u0633\u0646\u062F \u0628\u062E\u064A\u0631*");
  } else {
    lines.push("\u{1F6A8} *\u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0633\u0646\u062F*");
  }
  lines.push(`\u{1F552} ${stamp2} UTC`);
  for (const c of checks) {
    lines.push(`${c.ok ? "\u2705" : "\u274C"} ${c.name}: ${c.detail}`);
  }
  if (problems.length > 0) {
    lines.push("");
    lines.push("\u0627\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u0623\u0648\u0644\u0649: \u0627\u0641\u062A\u062D /api/health \u0648\u0634\u0648\u0641 \u0631\u062F \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A.");
  }
  return { ok: problems.length === 0, checks, problems, text: lines.join("\n") };
}
function shouldSendAlert(key, now = Date.now()) {
  if (key === lastAlertKey && now - lastAlertAt < ALERT_COOLDOWN_MS) return false;
  lastAlertKey = key;
  lastAlertAt = now;
  return true;
}
function resetAlertState() {
  lastAlertAt = 0;
  lastAlertKey = "";
  lastWasHealthy = true;
}
async function runWatch(deps) {
  const checks = [];
  try {
    checks.push(await deps.checkDb());
  } catch (err) {
    checks.push({ name: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", ok: false, detail: `\u0641\u0634\u0644 \u0627\u0644\u0641\u062D\u0635: ${err.message.slice(0, 80)}` });
  }
  try {
    checks.push(deps.checkStorage());
  } catch (err) {
    checks.push({ name: "\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0644\u0641\u0627\u062A", ok: false, detail: `\u0641\u0634\u0644 \u0627\u0644\u0641\u062D\u0635: ${err.message.slice(0, 80)}` });
  }
  const report = buildReport(checks);
  let notified = "SKIPPED";
  const notifySafe = async (text2) => {
    try {
      return await deps.notify(text2);
    } catch (err) {
      return { sent: 0, skipped: `THREW:${err.message.slice(0, 40)}` };
    }
  };
  const key = report.problems.map((p) => p.name).sort().join("|");
  if (!report.ok) {
    if (shouldSendAlert(key)) {
      const verdict = await notifySafe(report.text);
      notified = verdict.sent > 0 ? "SENT" : `FAILED:${verdict.skipped}`;
      lastWasHealthy = false;
    } else {
      notified = "THROTTLED";
    }
  } else if (!lastWasHealthy) {
    const verdict = await notifySafe("\u2705 *\u0633\u0646\u062F \u0631\u062C\u0639 \u062A\u0645\u0627\u0645*\n\u0643\u0644 \u0627\u0644\u0641\u062D\u0648\u0635\u0627\u062A \u0633\u0644\u064A\u0645\u0629 \u0627\u0644\u0622\u0646.");
    notified = verdict.sent > 0 ? "RECOVERY_SENT" : `FAILED:${verdict.skipped}`;
    lastWasHealthy = true;
  }
  return { ...report, notified };
}
async function runWatchdog() {
  const { query: query2 } = await Promise.resolve().then(() => (init_pg(), pg_exports));
  const checkDb = async () => {
    if (!isDbEnabled()) {
      return { name: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", ok: false, detail: "DATABASE_URL \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637" };
    }
    try {
      const t0 = Date.now();
      const { rows } = await query2("SELECT 1 AS ok");
      const ms = Date.now() - t0;
      if (!rows[0]) return { name: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", ok: false, detail: "\u0645\u0627 \u0631\u062C\u0639\u062A \u0646\u062A\u064A\u062C\u0629" };
      const tables = await query2(
        "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'sanad%'"
      );
      return {
        name: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A",
        ok: true,
        detail: `${ms}ms \xB7 ${tables.rows[0]?.n ?? 0} \u062C\u062F\u0648\u0644 \xB7 ${String(dbTarget()).split(" ")[0]}`
      };
    } catch (err) {
      const msg = err.message || String(err);
      return { name: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", ok: false, detail: msg.slice(0, 120) };
    }
  };
  const checkStorage = () => {
    const mode = storageMode();
    if (mode === "blob") {
      return { name: "\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0644\u0641\u0627\u062A", ok: true, detail: "Blob \u0645\u0631\u0628\u0648\u0637" };
    }
    return {
      name: "\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0644\u0641\u0627\u062A",
      ok: false,
      detail: "\u063A\u064A\u0631 \u0645\u0631\u0628\u0648\u0637 \u2014 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0628\u062A\u062A\u062E\u0632\u0646 \u0641\u064A \u0627\u0644\u0642\u0627\u0639\u062F\u0629 (\u062E\u0637\u0631 \u0639\u0644\u0649 \u0627\u0644\u062D\u0635\u0629)"
    };
  };
  return {
    ...await runWatch({ checkDb, checkStorage, notify: notifyAll }),
    channels: channelsConfigured(),
    // توافق للخلف مع أي عميل لسه بيقرأ الحقل القديم.
    telegram: channelsConfigured().includes("telegram"),
    email: channelsConfigured().includes("email")
  };
}
function alertDbFailure(err) {
  const message = err?.message || String(err);
  if (!shouldSendAlert(`db:${message.slice(0, 60)}`)) return;
  const text2 = [
    "\u{1F6A8} *\u0642\u0627\u0639\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0633\u0646\u062F \u0641\u0634\u0644\u062A*",
    `\u0627\u0644\u062E\u0637\u0623: ${message.slice(0, 200)}`,
    lastDbError && lastDbError !== message ? `\u0633\u0627\u0628\u0642\u0627\u064B: ${lastDbError.slice(0, 120)}` : "",
    "",
    "\u0627\u0644\u0641\u062D\u0635: /api/health"
  ].filter(Boolean).join("\n");
  void notifyAll(text2).catch(() => {
  });
}
var ALERT_COOLDOWN_MS, lastAlertAt, lastAlertKey, lastWasHealthy;
var init_watchdog = __esm({
  "src/server/watchdog.ts"() {
    init_alerts();
    init_pg();
    init_storage();
    ALERT_COOLDOWN_MS = 30 * 60 * 1e3;
    lastAlertAt = 0;
    lastAlertKey = "";
    lastWasHealthy = true;
  }
});

// src/server/pg.ts
var pg_exports = {};
__export(pg_exports, {
  acquireWriteLock: () => acquireWriteLock,
  clearDbError: () => clearDbError,
  closePool: () => closePool,
  dbTarget: () => dbTarget,
  getPool: () => getPool,
  isDbEnabled: () => isDbEnabled,
  lastDbError: () => lastDbError,
  query: () => query,
  recordDbError: () => recordDbError,
  setSqlClient: () => setSqlClient,
  transaction: () => transaction
});
import pg from "pg";
function recordDbError(err) {
  lastDbError = err instanceof Error ? err.message : String(err);
  void Promise.resolve().then(() => (init_watchdog(), watchdog_exports)).then((m) => m.alertDbFailure(err)).catch(() => {
  });
}
function clearDbError() {
  lastDbError = null;
}
function dbTarget() {
  const url = process.env.DATABASE_URL;
  if (!url) return "unset";
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname} pooler=${u.hostname.includes("-pooler")} sslmode=${u.searchParams.get("sslmode") || "none"}`;
  } catch {
    return "unparseable";
  }
}
function isDbEnabled() {
  return injected !== null || !!process.env.DATABASE_URL;
}
function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!pool) {
    const isNeon = /neon\.tech/.test(process.env.DATABASE_URL);
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      // Neon and most managed Postgres providers require TLS.
      ssl: isNeon ? { rejectUnauthorized: false } : void 0,
      max: Number(process.env.PG_POOL_MAX || 3),
      idleTimeoutMillis: 1e4,
      connectionTimeoutMillis: 1e4
    });
    pool.on("error", (err) => {
      console.error("[DB] Unexpected pool error:", err.message);
    });
  }
  return pool;
}
function setSqlClient(client) {
  injected = client;
}
function activeClient() {
  if (injected) return injected;
  return getPool();
}
async function query(text2, params) {
  const client = activeClient();
  try {
    const result = await client.query(text2, params);
    clearDbError();
    return result;
  } catch (err) {
    recordDbError(err);
    throw err;
  }
}
async function transaction(fn) {
  if (injected) {
    const anyClient = injected;
    if (typeof anyClient.transaction === "function") {
      return anyClient.transaction(async (tx) => fn(tx));
    }
    await injected.query("BEGIN");
    try {
      const result = await fn(injected);
      await injected.query("COMMIT");
      return result;
    } catch (err) {
      try {
        await injected.query("ROLLBACK");
      } catch {
      }
      throw err;
    }
  }
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
    }
    throw err;
  } finally {
    client.release();
  }
}
async function acquireWriteLock(waitMs = 15e3) {
  if (injected) {
    return async () => {
    };
  }
  const pool2 = getPool();
  const client = await pool2.connect();
  const deadline = Date.now() + waitMs;
  let delay = 40;
  try {
    for (; ; ) {
      const { rows } = await client.query("SELECT pg_try_advisory_lock($1) AS ok", [LOCK_KEY]);
      if (rows[0]?.ok) break;
      if (Date.now() > deadline) {
        throw new Error("DB write lock timeout \u2014 another instance is still writing");
      }
      await new Promise((r) => setTimeout(r, delay + Math.random() * delay));
      delay = Math.min(delay * 2, 500);
    }
  } catch (err) {
    client.release();
    throw err;
  }
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]);
    } catch (err) {
      console.warn("[DB] Failed to release advisory lock:", err.message);
    } finally {
      client.release();
    }
  };
}
async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
var pool, injected, lastDbError, LOCK_KEY;
var init_pg = __esm({
  "src/server/pg.ts"() {
    pool = null;
    injected = null;
    lastDbError = null;
    LOCK_KEY = 982451301;
  }
});

// src/server/ntfy.ts
async function claimInDb(key) {
  if (!isDbEnabled()) return null;
  try {
    if (!claimTableReady) {
      await query(
        `CREATE TABLE IF NOT EXISTS ${CLAIM_TABLE} (
           key text PRIMARY KEY,
           sent_at timestamptz NOT NULL DEFAULT now()
         )`
      );
      claimTableReady = true;
    }
    await query(`DELETE FROM ${CLAIM_TABLE} WHERE sent_at < now() - interval '7 days'`);
    const res = await query(
      `INSERT INTO ${CLAIM_TABLE} (key) VALUES ($1) ON CONFLICT (key) DO NOTHING RETURNING key`,
      [key]
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    return null;
  }
}
async function sendNtfy(title, body, opts = {}) {
  const t = topic();
  if (!t) return { sent: 0, skipped: "NOT_CONFIGURED" };
  if (opts.dedupe !== false) {
    const key = `${title}|${body}`.replace(/\s+/g, " ").trim();
    const dbClaim = await claimInDb(key);
    if (dbClaim === false) return { sent: 0, skipped: "DUPLICATE" };
    if (dbClaim === null && recentlySent(key)) return { sent: 0, skipped: "DUPLICATE" };
  }
  if (rateLimited()) return { sent: 0, skipped: "RATE_LIMITED" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6e3);
  try {
    const res = await fetch(`${server()}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        topic: t,
        title: title.slice(0, 120),
        message: body.slice(0, 1500),
        priority: opts.priority ?? 3,
        ...opts.tags ? { tags: opts.tags.split(",").map((s) => s.trim()).filter(Boolean) } : {}
      }),
      signal: controller.signal
    });
    if (res.ok) return { sent: 1, skipped: "" };
    return { sent: 0, skipped: `API_${res.status}` };
  } catch (err) {
    return { sent: 0, skipped: err.name === "AbortError" ? "TIMEOUT" : "NETWORK" };
  } finally {
    clearTimeout(timer);
  }
}
var DEFAULT_TOPIC, topic, server, kindList2, ntfyConfigured, ntfyEnabledFor, DEDUPE_TTL_MS, MAX_CACHE, recent, recentlySent, RATE_WINDOW_MS, RATE_MAX, windowStart, windowCount, rateLimited, CLAIM_TABLE, claimTableReady, ntfyStatus;
var init_ntfy = __esm({
  "src/server/ntfy.ts"() {
    init_pg();
    DEFAULT_TOPIC = "sanad-alerts-x7k2m9";
    topic = () => String(process.env.NTFY_TOPIC || DEFAULT_TOPIC).trim();
    server = () => String(process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/+$/, "");
    kindList2 = () => String(process.env.NTFY_KINDS || "all").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    ntfyConfigured = () => {
      const t = topic();
      return !!t && t !== "koff" && t !== "off" && t !== "none";
    };
    ntfyEnabledFor = (kind) => {
      if (!ntfyConfigured()) return false;
      const kinds = kindList2();
      if (kinds.includes("all")) return true;
      return !!kind && kinds.includes(String(kind).toLowerCase());
    };
    DEDUPE_TTL_MS = 24 * 60 * 60 * 1e3;
    MAX_CACHE = 500;
    recent = /* @__PURE__ */ new Map();
    recentlySent = (key) => {
      const now = Date.now();
      const at = recent.get(key);
      if (at && now - at < DEDUPE_TTL_MS) return true;
      if (at) recent.delete(key);
      if (recent.size > MAX_CACHE) {
        const oldest = [...recent.entries()].sort((a, b) => a[1] - b[1])[0];
        if (oldest) recent.delete(oldest[0]);
      }
      recent.set(key, now);
      return false;
    };
    RATE_WINDOW_MS = 60 * 1e3;
    RATE_MAX = 6;
    windowStart = 0;
    windowCount = 0;
    rateLimited = () => {
      const now = Date.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        windowCount = 0;
      }
      if (windowCount >= RATE_MAX) return true;
      windowCount += 1;
      return false;
    };
    CLAIM_TABLE = "sanad_ntfy_claims";
    claimTableReady = false;
    ntfyStatus = () => {
      const t = topic();
      const masked = t ? `${t.slice(0, 4)}\u2026${t.slice(-3)}` : "";
      return { configured: ntfyConfigured(), topic: masked, kinds: kindList2() };
    };
  }
});

// src/server/adminSessionPolicy.ts
function isDatabaseIndependentAdminSession(method, path2) {
  return method === "POST" && ["/auth/admin/login", "/auth/admin/logout"].includes(path2) || method === "GET" && path2 === "/auth/admin/me";
}

// server.ts
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

// src/server/neonUsage.ts
init_ntfy();
function parseUsage(project, limit = 5e9) {
  const bytes = project.data_transfer_bytes;
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
    throw new Error("NEON_USAGE_METRIC_MISSING");
  }
  if (!Number.isFinite(limit) || limit <= 0) throw new Error("NEON_USAGE_LIMIT_INVALID");
  return { usedBytes: bytes, limitBytes: limit, percent: bytes / limit * 100, warning: bytes >= limit * 0.8 };
}
async function runNeonUsage(options = {}) {
  const key = process.env.NEON_API_KEY?.trim();
  const id = process.env.NEON_PROJECT_ID?.trim();
  if (!key || !id) return { ok: false, error: "NEON_USAGE_NOT_CONFIGURED" };
  const get = async (path2) => {
    const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(id)}${path2}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(1e4)
    });
    if (!response.ok) throw new Error(`NEON_API_HTTP_${response.status}`);
    return response.json();
  };
  try {
    const [{ project }, { endpoints }] = await Promise.all([get(""), get("/endpoints")]);
    const host = new URL(process.env.DATABASE_URL || "").hostname.replace("-pooler.", ".");
    if (!Array.isArray(endpoints) || !endpoints.some((e) => e.host === host)) {
      throw new Error("NEON_PROJECT_DATABASE_MISMATCH");
    }
    const usage = parseUsage(project, Number(process.env.NEON_TRANSFER_LIMIT_BYTES ?? 5e9));
    let notification = "BELOW_THRESHOLD";
    if (usage.warning) {
      notification = options.dryRun ? "DRY_RUN" : "DISABLED";
      if (!options.dryRun && ntfyEnabledFor("neon_usage")) {
        const result = await sendNtfy(
          "\u062A\u0646\u0628\u064A\u0647 \u062D\u0635\u0629 Neon \u2014 \u0633\u0646\u062F",
          `\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0646\u0642\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0644\u063A ${usage.percent.toFixed(1)}\u066A (${(usage.usedBytes / 1e9).toFixed(2)} \u0645\u0646 ${(usage.limitBytes / 1e9).toFixed(2)} \u062C\u064A\u062C\u0627). \u0631\u0627\u062C\u0639 \u0627\u0644\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0642\u0628\u0644 \u062A\u0648\u0642\u0641 \u0627\u0644\u0642\u0627\u0639\u062F\u0629. \u0641\u062D\u0635 \u064A\u0648\u0645\u064A \u0648\u0644\u064A\u0633 \u0644\u062D\u0638\u064A\u0627\u064B.`,
          { priority: usage.percent >= 95 ? 5 : 4, tags: "warning", dedupe: false }
        );
        notification = result.sent ? "SENT" : `FAILED:${result.skipped}`;
      }
    }
    return { ok: !notification.startsWith("FAILED:") && notification !== "DISABLED", ...usage, notification };
  } catch (error) {
    const code = error instanceof Error && /^NEON_[A-Z_0-9]+$/.test(error.message) ? error.message : "NEON_USAGE_CHECK_FAILED";
    return { ok: false, error: code };
  }
}

// src/server/posAtomic.ts
init_pg();

// src/server/repository.ts
init_pg();
var PRIMARY_KEY_OVERRIDES = {
  currencies: "code"
};
function primaryKeyFor(collection, rows) {
  const override = PRIMARY_KEY_OVERRIDES[collection];
  if (override) return override;
  const sample = rows.find((r) => r && typeof r === "object");
  if (sample && sample.id === void 0 && sample.code !== void 0) return "code";
  return "id";
}
var EXTRA_COLUMN = "__extra";
var INDEXED_FIELDS = [
  "tenantId",
  "branchId",
  "productId",
  "customerId",
  "status",
  "createdAt",
  "timestamp",
  "submittedAt",
  "saleId",
  "shiftId"
];
function sqlTypeOf(value) {
  if (typeof value === "number") return "double precision";
  if (typeof value === "boolean") return "boolean";
  if (value && typeof value === "object") return "jsonb";
  return "text";
}
function inferColumns(rows) {
  const columns = {};
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    for (const [key, value] of Object.entries(row)) {
      if (key === "id") continue;
      const inferred = sqlTypeOf(value);
      const existing = columns[key];
      if (!existing) {
        columns[key] = inferred;
      } else if (existing !== inferred) {
        columns[key] = "jsonb";
      }
    }
  }
  return columns;
}
function buildTableDefs(seed) {
  return Object.entries(seed).filter(([, rows]) => Array.isArray(rows)).map(([collection, rows]) => {
    const primaryKey = primaryKeyFor(collection, rows);
    const columns = { ...ALWAYS_COLUMNS, ...inferColumns(rows) };
    delete columns[primaryKey];
    return {
      collection,
      table: toTableName(collection),
      columns,
      primaryKey
    };
  });
}
function toTableName(collection) {
  return `sanad_${collection.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}`;
}
var q = (identifier) => `"${identifier.replace(/"/g, '""')}"`;
var ALWAYS_COLUMNS = {
  accountSegment: "text",
  isVip: "boolean"
};
function ddlStatementsFor(def) {
  const cols = Object.entries({ ...ALWAYS_COLUMNS, ...def.columns }).map(
    ([name, type]) => `  ${q(name)} ${type}`
  );
  const statements = [
    `CREATE TABLE IF NOT EXISTS ${q(def.table)} (
  ${q(def.primaryKey)} text PRIMARY KEY,
${cols.map((c) => `${c},`).join("\n")}
  ${q(EXTRA_COLUMN)} jsonb
)`
  ];
  for (const field of INDEXED_FIELDS) {
    if (field in def.columns) {
      const indexName = `idx_${def.table}_${field.toLowerCase()}`;
      statements.push(
        `CREATE INDEX IF NOT EXISTS ${q(indexName)} ON ${q(def.table)} (${q(field)})`
      );
    }
  }
  return statements;
}
async function ensureSchema(seed) {
  const defs = buildTableDefs(seed);
  if (await schemaExists(defs)) {
    return defs;
  }
  await transaction(async (client) => {
    for (const def of defs) {
      for (const statement of ddlStatementsFor(def)) {
        await client.query(statement);
      }
    }
  });
  return defs;
}
async function loadAll(defs) {
  const result = {};
  if (defs.length === 0) return result;
  const parts = defs.map(
    (def, i) => `SELECT ${i}::int AS idx, COALESCE(json_agg(t), '[]'::json) AS rows FROM ${q(def.table)} t`
  );
  const { rows } = await query(parts.join("\nUNION ALL\n"));
  const byIndex = /* @__PURE__ */ new Map();
  for (const row of rows) {
    byIndex.set(Number(row.idx), row.rows || []);
  }
  defs.forEach((def, i) => {
    const tableRows = byIndex.get(i) || [];
    result[def.collection] = tableRows.map((row) => hydrate(def, row));
  });
  return result;
}
function hydrate(def, row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === EXTRA_COLUMN) continue;
    out[key] = value;
  }
  const extra = row[EXTRA_COLUMN];
  if (extra && typeof extra === "object" && !Array.isArray(extra)) {
    for (const [key, value] of Object.entries(extra)) {
      if (out[key] === void 0) out[key] = value;
    }
  }
  return out;
}
async function persistAll(defs, data, onlyCollections) {
  const targets = onlyCollections ? defs.filter((d) => onlyCollections.has(d.collection)) : defs;
  if (targets.length === 0) return;
  await transaction(async (client) => {
    for (const def of targets) {
      const rows = data[def.collection];
      if (!Array.isArray(rows)) continue;
      await persistTable(client, def, rows);
    }
  });
}
async function persistTable(client, def, rows) {
  const known = Object.keys(def.columns);
  const pk = def.primaryKey;
  const ids = rows.map((row) => String(row[pk])).filter(Boolean);
  if (ids.length > 0) {
    await client.query(
      `DELETE FROM ${q(def.table)} WHERE ${q(pk)} <> ALL($1::text[])`,
      [ids]
    );
  } else {
    await client.query(`DELETE FROM ${q(def.table)}`);
  }
  for (const row of rows) {
    if (!row || row[pk] === void 0 || row[pk] === null) continue;
    const values = [String(row[pk])];
    const placeholders = ["$1"];
    const assignments = [];
    const columns = [q(pk)];
    for (const field of known) {
      const raw = row[field];
      values.push(encodeValue(raw));
      placeholders.push(`$${values.length}`);
      columns.push(q(field));
      assignments.push(`${q(field)} = EXCLUDED.${q(field)}`);
    }
    const extras = {};
    for (const [key, value] of Object.entries(row)) {
      if (key === pk || known.includes(key)) continue;
      extras[key] = value;
    }
    values.push(Object.keys(extras).length ? JSON.stringify(extras) : null);
    placeholders.push(`$${values.length}`);
    columns.push(q(EXTRA_COLUMN));
    assignments.push(`${q(EXTRA_COLUMN)} = EXCLUDED.${q(EXTRA_COLUMN)}`);
    await client.query(
      `INSERT INTO ${q(def.table)} (${columns.join(", ")})
       VALUES (${placeholders.join(", ")})
       ON CONFLICT (${q(pk)}) DO UPDATE SET ${assignments.join(", ")}`,
      values
    );
  }
}
function encodeValue(value) {
  if (value === void 0 || value === null) return null;
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return value;
}
async function schemaExists(defs) {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS n
         FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1::text[])`,
      [defs.map((d) => d.table)]
    );
    return Number(rows[0]?.n) === defs.length;
  } catch {
    return false;
  }
}
function rowFingerprint(row) {
  try {
    return JSON.stringify(row);
  } catch {
    return Math.random().toString(36);
  }
}
function keyOf(def, row) {
  const value = row?.[def.primaryKey];
  return value === void 0 || value === null ? null : String(value);
}
function buildBaseline(defs, data) {
  const baseline = /* @__PURE__ */ new Map();
  for (const def of defs) {
    const rows = data[def.collection] || [];
    const map = /* @__PURE__ */ new Map();
    for (const row of rows) {
      const key = keyOf(def, row);
      if (key !== null) map.set(key, rowFingerprint(row));
    }
    baseline.set(def.collection, map);
  }
  return baseline;
}
async function persistDiff(defs, data, baseline) {
  const work = [];
  let upsertCount = 0;
  let deleteCount = 0;
  for (const def of defs) {
    const rows = data[def.collection];
    if (!Array.isArray(rows)) continue;
    const before = baseline.get(def.collection) || /* @__PURE__ */ new Map();
    const seen = /* @__PURE__ */ new Set();
    const upserts = [];
    for (const row of rows) {
      const key = keyOf(def, row);
      if (key === null) continue;
      seen.add(key);
      if (before.get(key) !== rowFingerprint(row)) {
        upserts.push(row);
      }
    }
    const deletes = [...before.keys()].filter((k) => !seen.has(k));
    if (upserts.length || deletes.length) {
      work.push({ def, upserts, deletes });
      upsertCount += upserts.length;
      deleteCount += deletes.length;
    }
  }
  if (work.length === 0) return { upserts: 0, deletes: 0, collections: [] };
  await transaction(async (client) => {
    for (const { def, upserts, deletes } of work) {
      for (const id of deletes) {
        await client.query(
          `DELETE FROM ${q(def.table)} WHERE ${q(def.primaryKey)} = $1`,
          [id]
        );
      }
      for (const row of upserts) {
        await upsertRow(client, def, row);
      }
    }
  });
  return {
    upserts: upsertCount,
    deletes: deleteCount,
    collections: work.map((w) => w.def.collection)
  };
}
async function upsertRow(client, def, row) {
  const pk = def.primaryKey;
  const known = Object.keys(def.columns);
  const values = [String(row[pk])];
  const placeholders = ["$1"];
  const assignments = [];
  const columns = [q(pk)];
  for (const field of known) {
    values.push(encodeValue(row[field]));
    placeholders.push(`$${values.length}`);
    columns.push(q(field));
    assignments.push(`${q(field)} = EXCLUDED.${q(field)}`);
  }
  const extras = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === pk || known.includes(key)) continue;
    extras[key] = value;
  }
  values.push(Object.keys(extras).length ? JSON.stringify(extras) : null);
  placeholders.push(`$${values.length}`);
  columns.push(q(EXTRA_COLUMN));
  assignments.push(`${q(EXTRA_COLUMN)} = EXCLUDED.${q(EXTRA_COLUMN)}`);
  await client.query(
    `INSERT INTO ${q(def.table)} (${columns.join(", ")})
     VALUES (${placeholders.join(", ")})
     ON CONFLICT (${q(pk)}) DO UPDATE SET ${assignments.join(", ")}`,
    values
  );
}

// src/server/posAtomic.ts
var guardsReady = null;
function ensurePosGuards() {
  if (!isDbEnabled()) return Promise.resolve();
  if (!guardsReady) {
    guardsReady = (async () => {
      await query(`CREATE TABLE IF NOT EXISTS sanad_pos_operations (key text PRIMARY KEY, createdat text NOT NULL)`);
      await query(`CREATE TABLE IF NOT EXISTS sanad_pos_returned (saleid text NOT NULL, productid text NOT NULL, quantity double precision NOT NULL, PRIMARY KEY (saleid, productid))`);
      await query(`CREATE TABLE IF NOT EXISTS sanad_supply_invoice_numbers (orderid text PRIMARY KEY, number text NOT NULL, issuedat text NOT NULL)`);
    })().catch((err) => {
      guardsReady = null;
      throw err;
    });
  }
  return guardsReady;
}
var memSupplyNumbers = /* @__PURE__ */ new Map();
async function readSupplyInvoiceNumber(orderId) {
  if (!isDbEnabled()) return memSupplyNumbers.get(orderId) || null;
  await ensurePosGuards();
  const { rows } = await query(`SELECT number, issuedat FROM sanad_supply_invoice_numbers WHERE orderid = $1`, [orderId]);
  if (rows.length === 0) return null;
  return { number: String(rows[0].number), issuedAt: String(rows[0].issuedat) };
}
async function putSupplyInvoiceNumberIfAbsent(orderId, number, issuedAt) {
  if (!isDbEnabled()) {
    const existing2 = memSupplyNumbers.get(orderId);
    if (existing2) return existing2;
    const value = { number, issuedAt };
    memSupplyNumbers.set(orderId, value);
    return value;
  }
  await ensurePosGuards();
  const inserted = await query(
    `INSERT INTO sanad_supply_invoice_numbers (orderid, number, issuedat) VALUES ($1, $2, $3)
     ON CONFLICT (orderid) DO NOTHING RETURNING number, issuedat`,
    [orderId, number, issuedAt]
  );
  if (inserted.rows.length > 0) return { number: String(inserted.rows[0].number), issuedAt: String(inserted.rows[0].issuedat) };
  const existing = await readSupplyInvoiceNumber(orderId);
  return existing || { number, issuedAt };
}

// src/server/routes.ts
import { Router } from "express";

// src/server/barcodeLookup.ts
var CATALOGS = [
  { name: "Open Food Facts", base: "https://world.openfoodfacts.org" },
  { name: "Open Beauty Facts", base: "https://world.openbeautyfacts.org" },
  { name: "Open Products Facts", base: "https://world.openproductsfacts.org" }
];
function text(value) {
  return typeof value === "string" ? value.trim().slice(0, 250) : "";
}
async function queryCatalog(catalog, barcode) {
  const fields = "product_name_ar,product_name_en,product_name,brands,quantity";
  const response = await fetch(`${catalog.base}/api/v2/product/${barcode}?fields=${fields}`, {
    headers: { "User-Agent": "SanadPOS/1.0 (alsiralsaig@gmail.com)" },
    signal: AbortSignal.timeout(7e3)
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`catalog unavailable: ${response.status}`);
  const body = await response.json();
  if (body.status !== 1 || !body.product) return null;
  const p = body.product;
  const productName = text(p.product_name_ar) || text(p.product_name) || text(p.product_name_en);
  if (!productName) return null;
  const brand = text(p.brands).split(",")[0].trim();
  const quantity2 = text(p.quantity);
  const nameParts = [productName];
  if (brand && !productName.toLocaleLowerCase().includes(brand.toLocaleLowerCase())) nameParts.push(brand);
  if (quantity2 && !productName.toLocaleLowerCase().includes(quantity2.toLocaleLowerCase())) nameParts.push(quantity2);
  return { name: nameParts.join(" - "), source: catalog.name, sourceUrl: `${catalog.base}/product/${barcode}` };
}
async function barcodeLookupHandler(req, res) {
  const barcode = req.params.barcode;
  if (!/^(?:\d{8}|\d{12,14})$/.test(barcode)) {
    return res.status(400).json({ error: "\u0627\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0631\u0643\u0648\u062F \u0631\u0642\u0645\u064A \u0645\u0646 8 \u0623\u0648 12 \u0625\u0644\u0649 14 \u0631\u0642\u0645\u0627\u064B." });
  }
  res.set("Cache-Control", "no-store");
  const results = await Promise.allSettled(CATALOGS.map((catalog) => queryCatalog(catalog, barcode)));
  const match = results.find((result) => result.status === "fulfilled" && result.value !== null);
  if (match?.status === "fulfilled" && match.value) return res.json({ found: true, product: match.value });
  if (results.some((result) => result.status === "rejected")) {
    return res.status(503).json({ error: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062D\u0627\u0644\u064A\u0627\u064B. \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0623\u0648 \u0623\u0643\u0645\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u064A\u062F\u0648\u064A\u0627\u064B." });
  }
  return res.json({ found: false });
}

// src/lib/staffPermissions.ts
var PERM_DEFS = [
  { key: "view_profits", label: "\u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u0649 \u0635\u0627\u0641\u064A \u0627\u0644\u0623\u0631\u0628\u0627\u062D" },
  { key: "view_cogs", label: "\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0634\u0631\u0627\u0621 (COGS)" },
  { key: "edit_prices", label: "\u062A\u0639\u062F\u064A\u0644 \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A" },
  { key: "process_returns", label: "\u0625\u0631\u062C\u0627\u0639 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631" },
  { key: "override_stock", label: "\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0628\u0627\u0644\u0633\u0627\u0644\u0628" },
  { key: "manage_staff", label: "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646" },
  { key: "view_audit", label: "\u0633\u062C\u0644 \u0627\u0644\u062A\u062F\u0642\u064A\u0642" }
];
function defaultPermissions(role) {
  switch (role) {
    case "owner":
    case "super_admin":
      return ["all", ...PERM_DEFS.map((p) => p.key), "pos:sell", "inventory:view"];
    case "branch_manager":
      return ["pos:sell", "inventory:view", "edit_prices", "process_returns", "manage_staff", "view_audit"];
    case "cashier":
      return ["pos:sell", "inventory:view", "process_returns"];
    case "inventory_officer":
      return ["inventory:view", "view_cogs", "override_stock"];
    case "accountant":
      return ["view_profits", "view_cogs", "view_audit"];
    case "auditor":
      return ["view_audit", "inventory:view"];
    default:
      return ["pos:sell", "inventory:view"];
  }
}
function hasPerm(employee, key) {
  const perms = employee.permissions || [];
  if (perms.includes("all") || employee.role === "owner" || employee.role === "super_admin") return true;
  return perms.includes(key);
}
function resolveActorPerms(role, employee) {
  const source = employee ? employee : {
    role: role || "cashier",
    permissions: defaultPermissions(role || "cashier")
  };
  return {
    viewCogs: hasPerm(source, "view_cogs"),
    viewProfits: hasPerm(source, "view_profits"),
    editPrices: hasPerm(source, "edit_prices"),
    processReturns: hasPerm(source, "process_returns"),
    overrideStock: hasPerm(source, "override_stock"),
    manageStaff: hasPerm(source, "manage_staff"),
    viewAudit: hasPerm(source, "view_audit")
  };
}

// src/lib/invoiceMath.ts
function round2(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
function validateInvoiceLine(line) {
  const qty = Number(line.quantity);
  const price = Number(line.unitPriceSdg);
  const discount = Number(line.discountSdg ?? 0);
  if (!Number.isFinite(qty) || qty <= 0) return "\u0627\u0644\u0643\u0645\u064A\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0645\u0648\u062C\u0628\u0627\u064B";
  if (!Number.isFinite(price) || price < 0) return "\u0627\u0644\u0633\u0639\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0635\u0627\u0644\u062D\u0627\u064B (\u0635\u0641\u0631 \u0623\u0648 \u0623\u0643\u062B\u0631)";
  if (!Number.isFinite(discount) || discount < 0) return "\u0627\u0644\u062E\u0635\u0645 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0635\u0627\u0644\u062D\u0627\u064B \u063A\u064A\u0631 \u0633\u0627\u0644\u0628";
  if (discount > round2(qty * price) + 5e-3) return "\u062E\u0635\u0645 \u0627\u0644\u0628\u0646\u062F \u0623\u0643\u0628\u0631 \u0645\u0646 \u0642\u064A\u0645\u062A\u0647";
  const rate = Number(line.taxRate ?? 0);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) return "\u0645\u0639\u062F\u0644 \u0627\u0644\u0636\u0631\u064A\u0628\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D";
  return null;
}
function computeInvoiceTotals(items, settings, invoiceDiscountSdg = 0) {
  const prepared = items.map((it) => {
    const qty = Number(it.quantity);
    const price = Number(it.unitPriceSdg);
    const lineDiscount = Math.min(round2(Number(it.discountSdg ?? 0)), round2(qty * price));
    const lineNet = round2(qty * price - lineDiscount);
    const rate = it.isTaxExempt || !settings.vatEnabled ? 0 : Number(it.taxRate ?? settings.defaultVatPct);
    return { ...it, quantity: qty, unitPriceSdg: price, discountSdg: lineDiscount, lineNet, rate };
  });
  const subtotal = round2(prepared.reduce((s, l) => s + l.lineNet, 0));
  const requestedDiscount = round2(Math.max(0, Number(invoiceDiscountSdg) || 0));
  const discountTotal = Math.min(requestedDiscount, subtotal);
  let allocated = 0;
  const lines = prepared.map((l, idx) => {
    let share = 0;
    if (discountTotal > 0 && subtotal > 0) {
      share = idx === prepared.length - 1 ? round2(discountTotal - allocated) : round2(l.lineNet / subtotal * discountTotal);
      allocated = round2(allocated + share);
    }
    const net = round2(Math.max(0, l.lineNet - share));
    let tax = 0;
    if (settings.vatEnabled && l.rate > 0) {
      tax = settings.pricesIncludeVat ? round2(net - net / (1 + l.rate / 100)) : round2(net * (l.rate / 100));
    }
    const total = settings.pricesIncludeVat ? net : round2(net + tax);
    return {
      productId: l.productId,
      productName: l.productName || "\u0635\u0646\u0641",
      unit: l.unit || "\u062D\u0628\u0629",
      quantity: l.quantity,
      unitPriceSdg: l.unitPriceSdg,
      discountSdg: l.discountSdg,
      isTaxExempt: l.isTaxExempt,
      taxRate: l.rate,
      notes: l.notes,
      costPerUnitSdg: l.costPerUnitSdg,
      lineNetSdg: l.lineNet,
      invoiceDiscountShareSdg: share,
      netSdg: net,
      taxAmountSdg: tax,
      totalSdg: total
    };
  });
  const taxTotal = round2(lines.reduce((s, l) => s + l.taxAmountSdg, 0));
  const grandTotal = round2(lines.reduce((s, l) => s + l.totalSdg, 0));
  return { lines, subtotalSdg: subtotal, discountTotalSdg: discountTotal, taxTotalSdg: taxTotal, grandTotalSdg: grandTotal };
}
function allocateRefund(saleLines, previouslyReturned, requested, saleGrandTotalSdg, saleRefundedAmountSdg) {
  const lines = [];
  let total = 0;
  let taxTotal = 0;
  const byProduct = /* @__PURE__ */ new Map();
  for (const l of saleLines) {
    const cur = byProduct.get(l.productId) || { productName: l.productName, quantity: 0, totalSdg: 0, taxAmountSdg: 0 };
    cur.quantity += Number(l.quantity) || 0;
    cur.totalSdg += Number(l.totalSdg) || 0;
    cur.taxAmountSdg += Number(l.taxAmountSdg ?? 0);
    byProduct.set(l.productId, cur);
  }
  const remainingRefundable = round2(Math.max(0, saleGrandTotalSdg - saleRefundedAmountSdg));
  for (const [productId, agg] of byProduct) {
    const qty = Number(requested[productId] || 0);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const prev = previouslyReturned[productId] || { quantity: 0, amountSdg: 0, taxSdg: 0 };
    const available = round2(Math.max(0, agg.quantity - prev.quantity));
    const take = Math.min(qty, available);
    if (take <= 0) continue;
    const isLast = Math.abs(take - available) < 1e-9;
    const remainingLineAmount = round2(Math.max(0, agg.totalSdg - prev.amountSdg));
    const remainingLineTax = round2(Math.max(0, agg.taxAmountSdg - (prev.taxSdg || 0)));
    let amount;
    let tax;
    if (isLast) {
      amount = remainingLineAmount;
      tax = remainingLineTax;
    } else {
      const unitPaid = agg.quantity > 0 ? agg.totalSdg / agg.quantity : 0;
      const unitTax = agg.quantity > 0 ? agg.taxAmountSdg / agg.quantity : 0;
      amount = round2(unitPaid * take);
      tax = round2(unitTax * take);
    }
    lines.push({ productId, productName: agg.productName, quantity: take, refundAmountSdg: amount, taxRefundSdg: tax });
    total = round2(total + amount);
    taxTotal = round2(taxTotal + tax);
  }
  if (total > remainingRefundable) {
    const excess = round2(total - remainingRefundable);
    for (let i = lines.length - 1; i >= 0 && excess > 0; i--) {
      const reducible = Math.min(lines[i].refundAmountSdg, excess);
      lines[i].refundAmountSdg = round2(lines[i].refundAmountSdg - reducible);
      total = round2(total - reducible);
      break;
    }
  }
  return { lines: lines.filter((l) => l.refundAmountSdg > 0 || l.quantity > 0), totalRefundSdg: total, taxRefundSdg: taxTotal };
}
function previouslyReturnedMap(returns) {
  const map = {};
  for (const r of returns) {
    for (const it of r.items || []) {
      const cur = map[it.productId] || { quantity: 0, amountSdg: 0, taxSdg: 0 };
      cur.quantity += Number(it.quantity) || 0;
      cur.amountSdg += Number(it.refundAmountSdg) || 0;
      cur.taxSdg += Number(it.taxRefundSdg ?? it.taxAmountSdg ?? 0);
      map[it.productId] = cur;
    }
  }
  return map;
}
function legacyRefundableLines(sale) {
  const grand = Number(sale.grandTotalSdg) || 0;
  const storedNet = round2(sale.items.reduce((s, i) => s + (Number(i.totalSdg) || 0), 0));
  const storedTax = Number(sale.taxTotalSdg) || 0;
  if (Math.abs(storedNet + storedTax - grand) < 0.02) {
    return sale.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      totalSdg: round2((Number(i.totalSdg) || 0) + (Number(i.taxAmountSdg) || 0)),
      taxAmountSdg: Number(i.taxAmountSdg) || 0
    }));
  }
  const weightSum = storedNet || 1;
  let allocated = 0;
  return sale.items.map((i, idx) => {
    const weight = Number(i.totalSdg) || 0;
    const paid = idx === sale.items.length - 1 ? round2(grand - allocated) : round2(weight / weightSum * grand);
    allocated = round2(allocated + paid);
    const taxShare = storedTax > 0 && storedNet > 0 ? round2(weight / weightSum * storedTax) : 0;
    return { productId: i.productId, productName: i.productName, quantity: i.quantity, totalSdg: paid, taxAmountSdg: taxShare };
  });
}

// src/server/posGuard.ts
import { randomUUID as randomUUID2 } from "node:crypto";

// src/server/db.ts
init_pg();

// src/server/ids.ts
import { randomUUID } from "crypto";
function newId(prefix) {
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
}
function newCode(prefix, pad = 6) {
  const rand = randomUUID().replace(/-/g, "").slice(0, pad).toUpperCase();
  return `${prefix}-${rand}`;
}

// src/server/db.ts
init_pg();
var INITIAL_PLANS = [
  {
    id: "plan_starter",
    name: "\u0628\u0627\u0642\u0629 \u0627\u0644\u062A\u0627\u062C\u0631 \u0627\u0644\u0645\u0628\u062A\u062F\u0626 (Starter)",
    description: "\u0645\u062B\u0627\u0644\u064A\u0629 \u0644\u0644\u0645\u062A\u0627\u062C\u0631 \u0627\u0644\u0635\u063A\u064A\u0631\u0629 \u0648\u0627\u0644\u062F\u0643\u0627\u0643\u064A\u0646 \u0627\u0644\u0641\u0631\u062F\u064A\u0629",
    monthlyPriceSdg: 75e3,
    maxBranches: 1,
    maxEmployees: 3,
    features: ["\u0641\u0631\u0639 \u0648\u0627\u062D\u062F \u0641\u0642\u0637", "\u062D\u062A\u0649 3 \u0645\u0648\u0638\u0641\u064A\u0646", "\u0646\u0642\u0637\u0629 \u0628\u064A\u0639 POS \u062A\u0639\u0645\u0644 \u062F\u0648\u0646 \u0625\u0646\u062A\u0631\u0646\u062A", "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F", "\u062A\u0642\u0627\u0631\u064A\u0631 \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0627\u0644\u064A\u0648\u0645\u064A\u0629"]
  },
  {
    id: "plan_growth",
    name: "\u0628\u0627\u0642\u0629 \u0627\u0644\u0623\u0639\u0645\u0627\u0644 \u0648\u0627\u0644\u0646\u0645\u0648 (Growth)",
    description: "\u0627\u0644\u0623\u0646\u0633\u0628 \u0644\u0644\u0634\u0631\u0643\u0627\u062A \u0648\u0645\u062D\u0644\u0627\u062A \u0627\u0644\u062A\u062C\u0632\u0626\u0629 \u0630\u0627\u062A \u0627\u0644\u0641\u0631\u0648\u0639 \u0627\u0644\u0645\u062A\u0639\u062F\u062F\u0629",
    monthlyPriceSdg: 18e4,
    maxBranches: 4,
    maxEmployees: 15,
    features: [
      "\u062D\u062A\u0649 4 \u0641\u0631\u0648\u0639 \u0645\u0633\u062A\u0642\u0644\u0629",
      "\u062D\u062A\u0649 15 \u0645\u0648\u0638\u0641\u0627\u064B \u0645\u0639 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0645\u062E\u0635\u0635\u0629",
      "\u062A\u062D\u0648\u064A\u0644\u0627\u062A \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0628\u064A\u0646 \u0627\u0644\u0641\u0631\u0648\u0639 \u0645\u0639 \u0645\u062D\u0627\u0636\u0631 \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645",
      "\u0645\u062A\u062C\u0631 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0639\u0627\u0645 \u0645\u0639 \u0627\u0633\u062A\u0642\u0628\u0627\u0644 \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0632\u0628\u0627\u0626\u0646",
      "\u062A\u0639\u062F\u062F \u0627\u0644\u0639\u0645\u0644\u0627\u062A \u0648\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0628\u062F\u0642\u0629",
      "\u0631\u0628\u0637 \u0627\u0644\u062F\u0641\u0639 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0648\u0628\u0646\u0643\u0643"
    ],
    isPopular: true
  },
  {
    id: "plan_enterprise",
    name: "\u0628\u0627\u0642\u0629 \u0627\u0644\u0634\u0631\u0643\u0627\u062A \u0648\u0627\u0644\u0645\u0624\u0633\u0633\u0627\u062A (Enterprise)",
    description: "\u0634\u0627\u0645\u0644\u0629 \u0644\u0643\u0628\u0631\u0649 \u0627\u0644\u0645\u0624\u0633\u0633\u0627\u062A \u0648\u0633\u0644\u0627\u0633\u0644 \u0627\u0644\u0633\u0648\u0628\u0631\u0645\u0627\u0631\u0643\u062A",
    monthlyPriceSdg: 35e4,
    maxBranches: 20,
    maxEmployees: 100,
    features: [
      "\u0641\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u062D\u062F\u0648\u062F\u0629 (\u062D\u062A\u0649 20 \u0641\u0631\u0639\u0627\u064B)",
      "\u0645\u0648\u0638\u0641\u0648\u0646 \u063A\u064A\u0631 \u0645\u062D\u062F\u0648\u062F\u064A\u0646",
      "\u062A\u0642\u0627\u0631\u064A\u0631 \u0645\u062D\u0627\u0633\u0628\u064A\u0629 \u062A\u0641\u0635\u064A\u0644\u064A\u0629 \u0648\u0642\u0648\u0627\u0626\u0645 \u0627\u0644\u0623\u0631\u0628\u0627\u062D \u0648\u0627\u0644\u062E\u0633\u0627\u0626\u0631",
      "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0648\u0631\u062F\u064A\u0627\u062A \u0648\u062A\u062F\u0642\u064A\u0642 \u0627\u0644\u0639\u062C\u0632 \u0648\u0627\u0644\u0641\u0627\u0626\u0636 \u0627\u0644\u0645\u062A\u0642\u062F\u0645",
      "\u062F\u0639\u0645 \u0641\u0646\u064A \u0645\u062E\u0635\u0635 \u0639\u0644\u0649 \u0645\u062F\u0627\u0631 24 \u0633\u0627\u0639\u0629",
      "\u0646\u0633\u062E \u0627\u062D\u062A\u064A\u0627\u0637\u064A \u0641\u0648\u0631\u064A \u0648\u0633\u062D\u0627\u0628\u064A \u0622\u0645\u0646"
    ]
  }
];
var INITIAL_TENANTS = [
  {
    id: "tenant_alrowad",
    slug: "alrowad-trade",
    name: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0631\u0648\u0627\u062F \u0644\u0644\u062A\u062C\u0627\u0631\u0629 \u0648\u0627\u0644\u0645\u062D\u0627\u0635\u064A\u0644",
    tradeName: "\u0627\u0644\u0631\u0648\u0627\u062F \u0645\u0627\u0631\u0643\u062A \u0648\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062C\u0645\u0644\u0629",
    phone: "+249 91 234 5678",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0639\u0631\u0628\u064A - \u0639\u0645\u0627\u0631\u0629 \u0627\u0644\u0631\u0648\u0627\u062F - \u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    currency: "SDG",
    /* بذرة تجريبية للتوزيع بالجملة: لا تُعرض في السوق العام (تطبيق الجمهور) */
    accountSegment: "wholesaler",
    status: "active",
    subscriptionPlanId: "plan_growth",
    subscriptionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString(),
    settings: {
      receiptHeader: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0631\u0648\u0627\u062F \u0644\u0644\u062A\u062C\u0627\u0631\u0629 \u0648\u0627\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u0627\u0633\u062A\u0647\u0644\u0627\u0643\u064A\u0629\n\u0627\u0644\u062E\u0631\u0637\u0648\u0645 - \u0647\u0627\u062A\u0641: 0912345678",
      receiptFooter: "\u0634\u0643\u0631\u0627\u064B \u0644\u0632\u064A\u0627\u0631\u062A\u0643\u0645! \u0627\u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0628\u0627\u0639\u0629 \u062A\u0631\u062F \u0648\u062A\u0633\u062A\u0628\u062F\u0644 \u062E\u0644\u0627\u0644 3 \u0623\u064A\u0627\u0645 \u0645\u0639 \u0625\u0628\u0631\u0627\u0632 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.\n\u0631\u0642\u0645 \u0627\u0644\u0634\u0643\u0627\u0648\u0649: 0123456789",
      allowNegativeStock: false,
      defaultMaxDiscountPct: 15,
      zatcaQrEnabled: true,
      taxNumber: "1004892348",
      commercialRegNo: "SD-KHT-2021-998",
      bankakAccount: "",
      bankakAccountName: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0631\u0648\u0627\u062F \u0644\u0644\u062A\u062C\u0627\u0631\u0629",
      bankakPhone: "",
      costingMethod: "weighted_average",
      vatEnabled: true,
      defaultVatPct: 15,
      taxIdentificationNumber: "1004892348",
      pricesIncludeVat: false,
      showVatBreakdown: true,
      showTaxPerItem: true,
      loyaltyRateSdgPerPoint: 1e3
    },
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "tenant_nile_boutique",
    slug: "nile-boutique",
    name: "\u0628\u0648\u062A\u064A\u0643 \u0627\u0644\u0646\u064A\u0644 \u0644\u0644\u0645\u0644\u0627\u0628\u0633 \u0648\u0627\u0644\u0623\u0646\u0627\u0642\u0629",
    tradeName: "\u0627\u0644\u0646\u064A\u0644 \u0641\u0627\u0634\u0648\u0646",
    phone: "+249 92 888 7777",
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    address: "\u0633\u0648\u0642 \u062F\u064A\u0645 \u0633\u0648\u0627\u0643\u0646 - \u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u064A\u0646\u0627\u0621 - \u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    currency: "SDG",
    status: "active",
    subscriptionPlanId: "plan_starter",
    subscriptionExpiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1e3).toISOString(),
    settings: {
      receiptHeader: "\u0628\u0648\u062A\u064A\u0643 \u0627\u0644\u0646\u064A\u0644 \u0644\u0644\u0645\u0644\u0627\u0628\u0633 \u0648\u0627\u0644\u0623\u0646\u0627\u0642\u0629\n\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646 - \u062A\u0631\u062D\u0627\u0628\u0627\u064B \u0628\u0643\u0645",
      receiptFooter: "\u0634\u0643\u0631\u0627\u064B \u0644\u0627\u062E\u062A\u064A\u0627\u0631\u0643\u0645 \u0628\u0648\u062A\u064A\u0643 \u0627\u0644\u0646\u064A\u0644! \u062A\u0627\u0628\u0639\u0648\u0627 \u062A\u0634\u0643\u064A\u0644\u062A\u0646\u0627 \u0639\u0644\u0649 \u0627\u0644\u0625\u0646\u0633\u062A\u063A\u0631\u0627\u0645",
      allowNegativeStock: false,
      defaultMaxDiscountPct: 10,
      zatcaQrEnabled: true,
      taxNumber: "2005991823",
      commercialRegNo: "SD-PSD-2023-412",
      /*
       * لا رقم حساب في بذرة العرض: «3109844» ظهر لأصحاب المتاجر الحقيقيين
       * في نافذة الدفع كأنه حساب المتجر (شكوى المالك) — لأن المتجر التجريبي
       * يزرع الحقل في القاعدة، والواجهة تعرضه متى كان موجوداً. الحقل فارغ.
       */
      bankakAccount: "",
      bankakAccountName: "",
      bankakPhone: "",
      costingMethod: "fifo",
      vatEnabled: true,
      defaultVatPct: 15,
      taxIdentificationNumber: "2005991823",
      pricesIncludeVat: false,
      showVatBreakdown: true,
      showTaxPerItem: true,
      loyaltyRateSdgPerPoint: 1e3
    },
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_BRANCHES = [
  {
    id: "branch_kht_main",
    tenantId: "tenant_alrowad",
    name: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A (\u0627\u0644\u0631\u064A\u0627\u0636 / \u0627\u0644\u0645\u0634\u062A\u0644)",
    code: "KHT-01",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u062A\u0642\u0627\u0637\u0639 \u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u0634\u062A\u0644 \u0645\u0639 \u0627\u0644\u062C\u0632\u0627\u0631\u060C \u0627\u0644\u0631\u064A\u0627\u0636",
    phone: "0912345678",
    isMain: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "branch_madani",
    tenantId: "tenant_alrowad",
    name: "\u0641\u0631\u0639 \u0648\u062F \u0645\u062F\u0646\u064A (\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0643\u0628\u064A\u0631)",
    code: "MDN-02",
    city: "\u0648\u062F \u0645\u062F\u0646\u064A",
    address: "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0643\u0628\u064A\u0631 - \u0628\u0627\u0644\u0642\u0631\u0628 \u0645\u0646 \u0627\u0644\u0628\u0646\u0643 \u0627\u0644\u0623\u0647\u0644\u064A \u0627\u0644\u0645\u0635\u0631\u064A",
    phone: "0912345679",
    isMain: false,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "branch_psd_main",
    tenantId: "tenant_nile_boutique",
    name: "\u0641\u0631\u0639 \u0628\u0648\u0631\u062A\u0633\u0648\u062Fan \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    code: "PSD-01",
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    address: "\u0634\u0627\u0631\u0639 \u0627\u0644\u0633\u064A\u062F \u0639\u0644\u064A \u0627\u0644\u0645\u064A\u0631\u063A\u0646\u064A\u060C \u0648\u0633\u0637 \u0627\u0644\u0628\u0644\u062F",
    phone: "0928887777",
    isMain: true,
    isActive: true,
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_EMPLOYEES = [
  {
    id: "emp_owner_rowad",
    tenantId: "tenant_alrowad",
    name: "\u0623\u062D\u0645\u062F \u0627\u0644\u0637\u064A\u0628 \u0627\u0644\u0631\u0648\u0627\u062F",
    email: "ahmed@alrowad.sd",
    phone: "0912000001",
    role: "owner",
    // Keep the legacy column in the inferred Postgres schema so migrations can write NULL and erase old plaintext values.
    pin: void 0,
    // يُنشئ العمود في القاعدة: علم «استُخدم الرمز الضعيف مرة واحدة» يجب أن يُحفظ،
    // وإلا عاد الرمز الضعيف صالحاً بعد كل إعادة تحميل للسجل.
    pinWasUsedOnce: false,
    permissions: ["all"],
    maxDiscountPct: 50,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "emp_mgr_kht",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    name: "\u0639\u062B\u0645\u0627\u0646 \u0639\u0628\u062F \u0627\u0644\u0631\u062D\u064A\u0645 (\u0645\u062F\u064A\u0631 \u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645)",
    email: "osman@alrowad.sd",
    phone: "0912000002",
    role: "branch_manager",
    permissions: ["pos:view", "pos:sell", "inventory:view", "inventory:transfer", "shifts:review", "reports:view"],
    maxDiscountPct: 20,
    isActive: true,
    createdAt: new Date(Date.now() - 80 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "emp_cashier_kht",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    name: "\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647 (\u0643\u0627\u0634\u064A\u0631 - \u0627\u0644\u062E\u0631\u0637\u0648\u0645)",
    email: "mohamed@alrowad.sd",
    phone: "0912000003",
    role: "cashier",
    permissions: ["pos:view", "pos:sell", "shifts:manage"],
    maxDiscountPct: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 70 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "emp_inventory_rowad",
    tenantId: "tenant_alrowad",
    name: "\u0625\u0628\u0631\u0627\u0647\u064A\u0645 \u0639\u0644\u064A (\u0645\u0633\u0624\u0648\u0644 \u0627\u0644\u0645\u062E\u0632\u0646)",
    email: "ibrahim@alrowad.sd",
    phone: "0912000004",
    role: "inventory_officer",
    permissions: ["inventory:view", "inventory:edit", "inventory:transfer", "purchases:manage"],
    maxDiscountPct: 0,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "emp_accountant_rowad",
    tenantId: "tenant_alrowad",
    name: "\u0633\u0627\u0631\u0629 \u0645\u0635\u0637\u0641\u0649 (\u0627\u0644\u0645\u062D\u0627\u0633\u0628 \u0627\u0644\u0645\u0627\u0644\u064A)",
    email: "sara@alrowad.sd",
    phone: "0912000005",
    role: "accountant",
    permissions: ["reports:view", "expenses:manage", "purchases:view", "accounting:view"],
    maxDiscountPct: 0,
    isActive: true,
    createdAt: new Date(Date.now() - 50 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_PRODUCTS = [
  {
    id: "prod_sugar_kenana",
    tenantId: "tenant_alrowad",
    name: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645",
    sku: "SUG-KEN-10KG",
    barcode: "628100123001",
    category: "\u0627\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u062A\u0645\u0648\u064A\u0646\u064A\u0629 \u0648\u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629",
    unit: "\u0643\u064A\u0633 10 \u0643\u062C\u0645",
    purchaseCost: 26e3,
    costCurrency: "SDG",
    sellingPriceSdg: 31500,
    minStockAlert: 15,
    minimumStock: 15,
    imageUrl: "/assets/images/product_sugar_kenana_1792173270044.jpg",
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_cooking_oil",
    tenantId: "tenant_alrowad",
    name: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631",
    sku: "OIL-SBH-4.5L",
    barcode: "628100123002",
    category: "\u0627\u0644\u0632\u064A\u0648\u062A \u0648\u0627\u0644\u0633\u0645\u0646",
    unit: "\u062C\u0631\u0643\u0646 4.5 \u0644\u062A\u0631",
    purchaseCost: 19500,
    costCurrency: "SDG",
    sellingPriceSdg: 23800,
    minStockAlert: 10,
    minimumStock: 10,
    imageUrl: "/assets/images/product_cooking_oil_1792173269992.jpg",
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_sayga_flour",
    tenantId: "tenant_alrowad",
    name: "\u062F\u0642\u064A\u0642 \u0633\u064A\u0642\u0627 \u0645\u062E\u0635\u0648\u0635 \u0641\u0627\u062E\u0631 1 \u0643\u062C\u0645",
    sku: "FLR-SYG-1KG",
    barcode: "628100123003",
    category: "\u0627\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u062A\u0645\u0648\u064A\u0646\u064A\u0629 \u0648\u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629",
    unit: "\u0628\u0627\u0643\u062A 1 \u0643\u062C\u0645",
    purchaseCost: 2100,
    costCurrency: "SDG",
    sellingPriceSdg: 2650,
    minStockAlert: 30,
    minimumStock: 30,
    imageUrl: "/assets/images/product_sayga_flour_1792173271374.jpg",
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_tea_ghazal",
    tenantId: "tenant_alrowad",
    name: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0633\u064A\u0644\u0627\u0646\u064A \u0641\u0627\u062E\u0631 400 \u062C\u0645",
    sku: "TEA-GHZ-400G",
    barcode: "628100123004",
    category: "\u0627\u0644\u0645\u0634\u0631\u0648\u0628\u0627\u062A \u0648\u0627\u0644\u0634\u0627\u064A",
    unit: "\u0639\u0644\u0628\u0629 400 \u062C\u0645",
    purchaseCost: 5800,
    costCurrency: "SDG",
    sellingPriceSdg: 7200,
    minStockAlert: 15,
    minimumStock: 15,
    imageUrl: "/assets/images/product_tea_box_1792173271153.jpg",
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_kapo_milk",
    tenantId: "tenant_alrowad",
    name: "\u062D\u0644\u064A\u0628 \u0643\u0627\u0628\u0648 \u0628\u0648\u062F\u0631\u0629 \u0643\u0627\u0645\u0644 \u0627\u0644\u062F\u0633\u0645 2.25 \u0643\u062C\u0645",
    sku: "MLK-KAPO-2.25K",
    barcode: "628100123005",
    category: "\u0627\u0644\u0623\u0644\u0628\u0627\u0646 \u0648\u0645\u0634\u062A\u0642\u0627\u062A\u0647\u0627",
    unit: "\u0639\u0644\u0628\u0629 \u0635\u0641\u064A\u062D",
    purchaseCost: 32e3,
    costCurrency: "SDG",
    sellingPriceSdg: 37500,
    minStockAlert: 10,
    minimumStock: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_badr_soap",
    tenantId: "tenant_alrowad",
    name: "\u0635\u0627\u0628\u0648\u0646 \u063A\u0633\u064A\u0644 \u0627\u0644\u0628\u062F\u0631 \u062F\u0633\u062A\u0629 (12 \u0642\u0637\u0639\u0629)",
    sku: "SOP-BDR-12PC",
    barcode: "628100123006",
    category: "\u0627\u0644\u0645\u0646\u0638\u0641\u0627\u062A \u0648\u0627\u0644\u0639\u0646\u0627\u064A\u0629 \u0627\u0644\u0645\u0646\u0632\u0644\u064A\u0629",
    unit: "\u062F\u0633\u062A\u0629 (12 \u0642\u0637\u0639\u0629)",
    purchaseCost: 6500,
    costCurrency: "SDG",
    sellingPriceSdg: 8200,
    minStockAlert: 15,
    minimumStock: 15,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_coffee_beans",
    tenantId: "tenant_alrowad",
    name: "\u0628\u0646 \u062D\u0628\u0634\u064A \u0647\u0631\u0631\u064A \u062F\u0631\u062C\u0629 \u0623\u0648\u0644\u0649 1 \u0643\u062C\u0645",
    sku: "COF-ETH-1KG",
    barcode: "628100123007",
    category: "\u0627\u0644\u0645\u0634\u0631\u0648\u0628\u0627\u062A \u0648\u0627\u0644\u0634\u0627\u064A",
    unit: "\u0643\u062C\u0645",
    purchaseCost: 11e3,
    costCurrency: "SDG",
    sellingPriceSdg: 14500,
    minStockAlert: 12,
    minimumStock: 12,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "prod_rice_prince",
    tenantId: "tenant_alrowad",
    name: "\u0623\u0631\u0632 \u0645\u0635\u0631\u064A \u0627\u0644\u0628\u0631\u0646\u0633 \u0643\u0627\u0645\u0648\u0644\u064A\u0646\u0648 5 \u0643\u062C\u0645",
    sku: "RCE-PRN-5KG",
    barcode: "628100123008",
    category: "\u0627\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u062A\u0645\u0648\u064A\u0646\u064A\u0629 \u0648\u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629",
    unit: "\u0643\u064A\u0633 5 \u0643\u062C\u0645",
    purchaseCost: 13500,
    costCurrency: "SDG",
    sellingPriceSdg: 16800,
    minStockAlert: 20,
    minimumStock: 20,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_INVENTORIES = [
  // Branch Khartoum Main
  { id: "inv_1", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_sugar_kenana", quantity: 45, minAlertQuantity: 15, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_2", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_cooking_oil", quantity: 28, minAlertQuantity: 10, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_3", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_sayga_flour", quantity: 120, minAlertQuantity: 30, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_4", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_tea_ghazal", quantity: 6, minAlertQuantity: 15, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 6 <= 15
  { id: "inv_5", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_kapo_milk", quantity: 18, minAlertQuantity: 10, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_6", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_badr_soap", quantity: 50, minAlertQuantity: 15, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_7", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_coffee_beans", quantity: 4, minAlertQuantity: 12, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 4 <= 12
  { id: "inv_8", tenantId: "tenant_alrowad", branchId: "branch_kht_main", productId: "prod_rice_prince", quantity: 8, minAlertQuantity: 20, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 8 <= 20
  // Branch Wad Madani
  { id: "inv_9", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_sugar_kenana", quantity: 20, minAlertQuantity: 10, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_10", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_cooking_oil", quantity: 14, minAlertQuantity: 8, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_11", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_sayga_flour", quantity: 55, minAlertQuantity: 20, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_12", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_tea_ghazal", quantity: 5, minAlertQuantity: 15, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 5 <= 15
  { id: "inv_13", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_kapo_milk", quantity: 3, minAlertQuantity: 10, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 3 <= 10
  { id: "inv_14", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_badr_soap", quantity: 25, minAlertQuantity: 10, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { id: "inv_15", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_coffee_beans", quantity: 2, minAlertQuantity: 12, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  // Low stock: 2 <= 12
  { id: "inv_16", tenantId: "tenant_alrowad", branchId: "branch_madani", productId: "prod_rice_prince", quantity: 18, minAlertQuantity: 20, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() }
];
var INITIAL_CURRENCIES = [
  { code: "SDG", name: "\u062C\u0646\u064A\u0647 \u0633\u0648\u062F\u0627\u0646\u064A", symbol: "\u062C.\u0633", rateToSdg: 1, isBase: true, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "USD", name: "\u062F\u0648\u0644\u0627\u0631 \u0623\u0645\u0631\u064A\u0643\u064A", symbol: "$", rateToSdg: 2750, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "SAR", name: "\u0631\u064A\u0627\u0644 \u0633\u0639\u0648\u062F\u064A", symbol: "\u0631.\u0633", rateToSdg: 733.33, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  /*
   * الليرة التركية: لا ينشرها جدول السوق الموازي في المصدرين، وقيمتها
   * السابقة (82.5) كانت بيانات تجريبية قديمة تُنتج حسبات خاطئة (150 ليرة
   * = 12,375 ج.س فقط). القيمة الحقيقية تُشتق من سعر صرف الليرة مقابل
   * الدولار (≈ 42 ليرة) × سعر الدولار في السوق الموازي.
   */
  { code: "TRY", name: "\u0644\u064A\u0631\u0629 \u062A\u0631\u0643\u064A\u0629", symbol: "\u20BA", rateToSdg: 245, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "EGP", name: "\u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A", symbol: "\u062C.\u0645", rateToSdg: 56.8, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "AED", name: "\u062F\u0631\u0647\u0645 \u0625\u0645\u0627\u0631\u0627\u062A\u064A", symbol: "\u062F.\u0625", rateToSdg: 748.5, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "EUR", name: "\u064A\u0648\u0631\u0648 \u0623\u0648\u0631\u0648\u0628\u064A", symbol: "\u20AC", rateToSdg: 2980, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() },
  { code: "QAR", name: "\u0631\u064A\u0627\u0644 \u0642\u0637\u0631\u064A", symbol: "\u0631.\u0642", rateToSdg: 755, isBase: false, isActive: true, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() }
];
var INITIAL_SHIFTS = [
  {
    id: "shift_kht_001",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A (\u0627\u0644\u0631\u064A\u0627\u0636 / \u0627\u0644\u0645\u0634\u062A\u0644)",
    cashierId: "emp_cashier_kht",
    cashierName: "\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647 (\u0643\u0627\u0634\u064A\u0631 - \u0627\u0644\u062E\u0631\u0637\u0648\u0645)",
    openedAt: new Date(Date.now() - 4 * 60 * 60 * 1e3).toISOString(),
    openingCashSdg: 5e4,
    expectedCashSdg: 144500,
    status: "open",
    totalSalesSdg: 236e3,
    totalCashSalesSdg: 94500,
    totalBankakSalesSdg: 121500,
    totalCardSalesSdg: 2e4,
    salesCount: 6,
    refundsCount: 0,
    refundsTotalSdg: 0
  }
];
var INITIAL_SALES = [
  {
    id: "sale_demo_1",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    shiftId: "shift_kht_001",
    invoiceNumber: "INV-2026-00101",
    customerName: "\u0627\u0644\u0623\u0633\u062A\u0627\u0630 \u0647\u0627\u0634\u0645 \u0645\u064A\u0631\u063A\u0646\u064A",
    customerPhone: "0912111222",
    items: [
      {
        productId: "prod_sugar_kenana",
        productName: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645",
        unit: "\u0643\u064A\u0633 10 \u0643\u062C\u0645",
        quantity: 2,
        unitPriceSdg: 31500,
        discountSdg: 0,
        totalSdg: 63e3,
        costPerUnitSdg: 26e3
      },
      {
        productId: "prod_cooking_oil",
        productName: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631",
        unit: "\u062C\u0631\u0643\u0646 4.5 \u0644\u062A\u0631",
        quantity: 1,
        unitPriceSdg: 23800,
        discountSdg: 0,
        totalSdg: 23800,
        costPerUnitSdg: 19500
      }
    ],
    subtotalSdg: 86800,
    discountTotalSdg: 0,
    taxTotalSdg: 0,
    grandTotalSdg: 86800,
    paymentMethod: "bankak",
    paymentReference: "BNK-TXN-8849201",
    status: "completed",
    cashierId: "emp_cashier_kht",
    cashierName: "\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647",
    isOfflineCreated: false,
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "sale_demo_2",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    shiftId: "shift_kht_001",
    invoiceNumber: "INV-2026-00102",
    customerName: "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A",
    items: [
      {
        productId: "prod_tea_ghazal",
        productName: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0633\u064A\u0644\u0627\u0646\u064A \u0641\u0627\u062E\u0631 400 \u062C\u0645",
        unit: "\u0639\u0644\u0628\u0629 400 \u062C\u0645",
        quantity: 3,
        unitPriceSdg: 7200,
        discountSdg: 600,
        totalSdg: 21e3,
        costPerUnitSdg: 5800
      },
      {
        productId: "prod_sayga_flour",
        productName: "\u062F\u0642\u064A\u0642 \u0633\u064A\u0642\u0627 \u0645\u062E\u0635\u0648\u0635 \u0641\u0627\u062E\u0631 1 \u0643\u062C\u0645",
        unit: "\u0628\u0627\u0643\u062A 1 \u0643\u062C\u0645",
        quantity: 5,
        unitPriceSdg: 2650,
        discountSdg: 0,
        totalSdg: 13250,
        costPerUnitSdg: 2100
      }
    ],
    subtotalSdg: 34850,
    discountTotalSdg: 600,
    taxTotalSdg: 0,
    grandTotalSdg: 34250,
    paymentMethod: "cash",
    status: "completed",
    cashierId: "emp_cashier_kht",
    cashierName: "\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647",
    isOfflineCreated: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_CUSTOMERS = [
  {
    id: "cust_01",
    tenantId: "tenant_alrowad",
    name: "\u0645. \u0639\u0628\u062F \u0627\u0644\u0639\u0638\u064A\u0645 \u0627\u0644\u0641\u0627\u062A\u062D",
    phone: "0912389441",
    email: "abdelazim.f@gmail.com",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u0627\u0644\u0631\u064A\u0627\u0636 - \u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u0634\u062A\u0644",
    loyaltyPoints: 340,
    totalPurchasesSdg: 485e3,
    invoicesCount: 6,
    notes: "\u0639\u0645\u064A\u0644 \u062F\u0627\u0626\u0645 - \u064A\u0641\u0636\u0644 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0627\u0644\u0633\u0631\u064A\u0639 \u0644\u0644\u0645\u0646\u0632\u0644",
    createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1e3).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 2 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "cust_02",
    tenantId: "tenant_alrowad",
    name: "\u062F. \u0641\u0627\u0637\u0645\u0629 \u0639\u062B\u0645\u0627\u0646 \u0623\u062D\u0645\u062F",
    phone: "0911223344",
    email: "dr.fatima@hotmail.com",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u0627\u0644\u0645\u0639\u0645\u0648\u0631\u0629 - \u0645\u0631\u0628\u0639 69",
    loyaltyPoints: 185,
    totalPurchasesSdg: 23e4,
    invoicesCount: 3,
    notes: "\u0637\u0628\u064A\u0628\u0629 \u0628\u0627\u0644\u0639\u064A\u0627\u062F\u0627\u062A \u0627\u0644\u0645\u062C\u0645\u0639\u0629 - \u062A\u0633\u0648\u0642 \u062F\u0648\u0631\u064A \u0644\u0644\u0633\u0644\u0639 \u0627\u0644\u0645\u0646\u0632\u0644\u064A\u0629",
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1e3).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 5 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "cust_03",
    tenantId: "tenant_alrowad",
    name: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0623\u0641\u0642 \u0644\u0644\u0627\u0633\u062A\u0634\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629",
    phone: "0123998877",
    email: "procurement@alofuq.sd",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u0627\u0644\u0639\u0645\u0627\u0631\u0627\u062A - \u0634\u0627\u0631\u0639 15",
    taxNumber: "1008823194",
    loyaltyPoints: 850,
    totalPurchasesSdg: 125e4,
    invoicesCount: 12,
    notes: "\u0645\u0634\u062A\u0631\u064A\u0627\u062A \u0645\u0643\u062A\u0628\u064A\u0629 \u0648\u0645\u0648\u0627\u062F \u0636\u064A\u0627\u0641\u0629 \u0628\u0641\u0648\u0627\u062A\u064A\u0631 \u0636\u0631\u064A\u0628\u064A\u0629 \u0645\u0639\u062A\u0645\u062F\u0629 \u0644\u0644\u0634\u0631\u0643\u0629",
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1e3).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 1 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "cust_04",
    tenantId: "tenant_alrowad",
    name: "\u0627\u0644\u0623\u0633\u062A\u0627\u0630 \u0647\u0627\u0634\u0645 \u0645\u064A\u0631\u063A\u0646\u064A",
    phone: "0912111222",
    email: "hashem.m@yahoo.com",
    city: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: "\u0627\u0644\u0635\u062D\u0627\u0641\u0629 \u0634\u0631\u0642",
    loyaltyPoints: 120,
    totalPurchasesSdg: 165e3,
    invoicesCount: 2,
    notes: "\u0639\u0645\u064A\u0644 \u0623\u0633\u062A\u0627\u0630 \u062C\u0627\u0645\u0639\u064A",
    createdAt: new Date(Date.now() - 20 * 24 * 3600 * 1e3).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 3 * 3600 * 1e3).toISOString()
  },
  {
    id: "cust_05",
    tenantId: "tenant_nile_boutique",
    name: "\u0633\u0627\u0631\u0629 \u062E\u0627\u0644\u062F \u0627\u0644\u0628\u062F\u0648\u064A",
    phone: "0912556677",
    email: "sara.kh@gmail.com",
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    address: "\u062D\u064A \u0627\u0644\u0634\u0627\u0637\u0626",
    loyaltyPoints: 95,
    totalPurchasesSdg: 14e4,
    invoicesCount: 2,
    createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1e3).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 4 * 24 * 3600 * 1e3).toISOString()
  }
];
var INITIAL_TRANSFERS = [
  {
    id: "trf_001",
    tenantId: "tenant_alrowad",
    transferNumber: "TRF-2026-001",
    sourceBranchId: "branch_kht_main",
    sourceBranchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    targetBranchId: "branch_madani",
    targetBranchName: "\u0641\u0631\u0639 \u0648\u062F \u0645\u062F\u0646\u064A",
    status: "received",
    items: [
      { productId: "prod_sugar_kenana", productName: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645", requestedQty: 10, dispatchedQty: 10, receivedQty: 10 },
      { productId: "prod_cooking_oil", productName: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631", requestedQty: 5, dispatchedQty: 5, receivedQty: 5 }
    ],
    notes: "\u062A\u0639\u0632\u064A\u0632 \u0645\u062E\u0632\u0648\u0646 \u0641\u0631\u0639 \u0648\u062F \u0645\u062F\u0646\u064A \u0644\u0645\u0648\u0627\u0643\u0628\u0629 \u0627\u0644\u0637\u0644\u0628 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A",
    createdBy: "\u0623\u062D\u0645\u062F \u0627\u0644\u0637\u064A\u0628 \u0627\u0644\u0631\u0648\u0627\u062F",
    dispatchedBy: "\u0625\u0628\u0631\u0627\u0647\u064A\u0645 \u0639\u0644\u064A",
    receivedBy: "\u0639\u0628\u062F \u0627\u0644\u0642\u0627\u062F\u0631 \u0645\u0648\u0633\u0649",
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1e3).toISOString(),
    dispatchedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1e3).toISOString(),
    receivedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_EXPENSES = [
  {
    id: "exp_001",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    category: "\u0643\u0647\u0631\u0628\u0627\u0621 \u0648\u0645\u064A\u0627\u0647",
    amountSdg: 45e3,
    description: "\u0634\u0631\u0627\u0621 \u0643\u0631\u0648\u062A \u0643\u0647\u0631\u0628\u0627\u0621 \u062A\u062C\u0627\u0631\u064A\u0629 \u0644\u0644\u0645\u062D\u0644 \u0648\u0627\u0644\u0625\u0646\u0627\u0631\u0629 \u0648\u0627\u0644\u062B\u0644\u0627\u062C\u0627\u062A",
    paidBy: "\u0639\u062B\u0645\u0627\u0646 \u0639\u0628\u062F \u0627\u0644\u0631\u062D\u064A\u0645",
    receiptNumber: "ELEC-2026-90",
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "exp_002",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    category: "\u0646\u0642\u0644 \u0648\u062A\u0641\u0631\u064A\u063A",
    amountSdg: 3e4,
    description: "\u0639\u062A\u0627\u0644\u0629 \u0648\u062A\u0646\u0632\u064A\u0644 \u0634\u062D\u0646\u0629 \u0633\u0643\u0631 \u0648\u0632\u064A\u0648\u062A \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u0648\u062F\u0639 \u0627\u0644\u0645\u0631\u0643\u0632\u064A",
    paidBy: "\u0625\u0628\u0631\u0627\u0647\u064A\u0645 \u0639\u0644\u064A",
    receiptNumber: "LOG-771",
    createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_RECURRING_EXPENSES = [
  {
    id: "recexp_01",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    title: "\u0625\u064A\u062C\u0627\u0631 \u0627\u0644\u0639\u0642\u0627\u0631 \u0648\u0627\u0644\u0645\u0642\u0631 \u0627\u0644\u062A\u062C\u0627\u0631\u064A \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    category: "\u0625\u064A\u062C\u0627\u0631",
    amountSdg: 35e4,
    frequency: "monthly",
    dayOfMonth: 1,
    nextDueDate: new Date(Date.now() + 12 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    lastPostedDate: new Date(Date.now() - 18 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    autoPost: true,
    isActive: true,
    notes: "\u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u062D\u0633\u0627\u0628 \u0644\u0644\u0645\u0627\u0644\u0643 \u0639\u0628\u0631 \u062A\u0637\u0628\u064A\u0642 \u0628\u0646\u0643\u0643 \u0623\u0648\u0644 \u0643\u0644 \u0634\u0647\u0631 \u0645\u064A\u0644\u0627\u062F\u064A",
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "recexp_02",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    title: "\u0631\u0648\u0627\u062A\u0628 \u0645\u0648\u0638\u0641\u064A \u0648\u0639\u0645\u0627\u0644 \u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0634\u0647\u0631\u064A",
    category: "\u0631\u0648\u0627\u062A\u0628",
    amountSdg: 85e4,
    frequency: "monthly",
    dayOfMonth: 28,
    nextDueDate: new Date(Date.now() + 10 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    lastPostedDate: new Date(Date.now() - 20 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    autoPost: true,
    isActive: true,
    notes: "\u0645\u0633\u064A\u0631 \u0627\u0644\u0631\u0648\u0627\u062A\u0628 \u0644\u0639\u062F\u062F 5 \u0645\u0648\u0638\u0641\u064A\u0646 \u0648\u0643\u0627\u0634\u064A\u0631 \u0648\u0639\u0645\u0627\u0644 \u0627\u0644\u0646\u0638\u0627\u0641\u0629",
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "recexp_03",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    title: "\u0627\u0634\u062A\u0631\u0627\u0643 \u0641\u0627\u064A\u0628\u0631 \u0625\u0646\u062A\u0631\u0646\u062A \u0648\u0633\u064A\u0631\u0641\u0631 \u0646\u0642\u0627\u0637 \u0627\u0644\u0628\u064A\u0639 (\u0643\u0627\u0646\u0627\u0631/\u0633\u0648\u062F\u0627\u0646\u064A)",
    category: "\u0625\u0646\u062A\u0631\u0646\u062A \u0648\u0627\u062A\u0635\u0627\u0644\u0627\u062A",
    amountSdg: 45e3,
    frequency: "monthly",
    dayOfMonth: 5,
    nextDueDate: new Date(Date.now() + 16 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    lastPostedDate: new Date(Date.now() - 14 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    autoPost: false,
    isActive: true,
    notes: "\u0627\u0634\u062A\u0631\u0627\u0643 \u0625\u0646\u062A\u0631\u0646\u062A \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u0639\u0631\u064A\u0636 \u063A\u064A\u0631 \u0627\u0644\u0645\u062D\u062F\u0648\u062F \u0645\u0639 \u062E\u0637 \u0627\u062D\u062A\u064A\u0627\u0637\u064A \u0634\u0631\u064A\u062D\u0629 4G",
    createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "recexp_04",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    title: "\u0634\u062D\u0646 \u0643\u0631\u0648\u062A \u0643\u0647\u0631\u0628\u0627\u0621 \u062A\u062C\u0627\u0631\u064A 3 \u0641\u0627\u0632 \u0623\u0633\u0628\u0648\u0639\u064A",
    category: "\u0643\u0647\u0631\u0628\u0627\u0621 \u0648\u0645\u064A\u0627\u0647",
    amountSdg: 3e4,
    frequency: "weekly",
    dayOfWeek: 0,
    nextDueDate: new Date(Date.now() + 2 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    lastPostedDate: new Date(Date.now() - 5 * 24 * 3600 * 1e3).toISOString().split("T")[0],
    autoPost: true,
    isActive: true,
    notes: "\u0634\u062D\u0646 \u0639\u062F\u0627\u062F \u0627\u0644\u062F\u0641\u0639 \u0627\u0644\u0645\u0633\u0628\u0642 \u0644\u0636\u0645\u0627\u0646 \u0639\u0645\u0644 \u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u062A\u0628\u0631\u064A\u062F \u0648\u0627\u0644\u062B\u0644\u0627\u062C\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u0645\u0631",
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1e3).toISOString()
  }
];
var INITIAL_PROMOTIONS = [
  {
    id: "promo_01",
    tenantId: "tenant_alrowad",
    title: "\u0639\u0631\u0636 \u0627\u0644\u0635\u0628\u0627\u062D: \u0627\u0634\u062A\u0631\u0650 2 \u0648\u0627\u062D\u0635\u0644 \u0639\u0644\u0649 1 \u0645\u062C\u0627\u0646\u0627\u064B",
    description: "\u0639\u0646\u062F \u0634\u0631\u0627\u0621 \u0642\u0637\u0639\u062A\u064A\u0646 \u0645\u0646 \u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0627\u0644\u0623\u0635\u0644\u064A \u0627\u062D\u0635\u0644 \u0639\u0644\u0649 \u0627\u0644\u062B\u0627\u0644\u062B\u0629 \u0645\u062C\u0627\u0646\u0627\u064B",
    type: "buy_x_get_y",
    buyProductId: "prod_tea_ghazalteen",
    buyProductName: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0627\u0644\u0623\u0635\u0644\u064A 450 \u062C\u0645",
    buyQuantity: 2,
    freeProductId: "prod_tea_ghazalteen",
    freeProductName: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0627\u0644\u0623\u0635\u0644\u064A 450 \u062C\u0645",
    freeQuantity: 1,
    isActive: true,
    createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "promo_02",
    tenantId: "tenant_alrowad",
    title: "\u062E\u0635\u0645 \u0627\u0644\u062C\u0645\u0644\u0629: 10% \u0639\u0646\u062F \u0634\u0631\u0627\u0621 \u0623\u0643\u062B\u0631 \u0645\u0646 5 \u0639\u0628\u0648\u0627\u062A",
    description: "\u062E\u0635\u0645 \u0641\u0648\u0631\u064A 10% \u0639\u0644\u0649 \u0643\u0644 \u0639\u0628\u0648\u0629 \u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0639\u0646\u062F \u0634\u0631\u0627\u0621 5 \u0642\u0637\u0639 \u0623\u0648 \u0623\u0643\u062B\u0631",
    type: "qty_discount_pct",
    productId: "prod_cooking_oil",
    productName: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631",
    minQuantity: 5,
    discountPct: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1e3).toISOString()
  },
  {
    id: "promo_03",
    tenantId: "tenant_alrowad",
    title: "\u0645\u0643\u0627\u0641\u0623\u0629 \u0627\u0644\u0633\u0644\u0629 \u0627\u0644\u0643\u0628\u064A\u0631\u0629: \u062E\u0635\u0645 5,000 \u062C.\u0633 \u0639\u0646\u062F \u062A\u062C\u0627\u0648\u0632 100,000 \u062C.\u0633",
    description: "\u062E\u0635\u0645 \u0645\u0642\u0637\u0648\u0639 \u0648\u0645\u0628\u0627\u0634\u0631 5,000 \u062C\u0646\u064A\u0647 \u0633\u0648\u062F\u0627\u0646\u064A \u0639\u0644\u0649 \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0639\u0646\u062F \u0648\u0635\u0648\u0644 \u0627\u0644\u0633\u0644\u0629 \u0625\u0644\u0649 100,000 \u062C\u0646\u064A\u0647",
    type: "cart_fixed_discount",
    minCartTotalSdg: 1e5,
    discountAmountSdg: 5e3,
    isActive: true,
    createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1e3).toISOString()
  }
];
var INITIAL_KITCHEN_TICKETS = [
  {
    id: "kds_01",
    saleId: "sale_demo_01",
    invoiceNumber: "INV-2026-0001",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    customerName: "\u0645. \u0639\u0628\u062F \u0627\u0644\u0639\u0638\u064A\u0645 \u0627\u0644\u0641\u0627\u062A\u062D",
    orderType: "quick_order",
    status: "preparing",
    items: [
      {
        id: "kds_item_1",
        productId: "prod_sugar_kenana",
        productName: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645",
        quantity: 2,
        unit: "\u0643\u064A\u0633 10 \u0643\u062C\u0645",
        notes: "\u0637\u0644\u0628 \u0633\u0631\u064A\u0639 - \u062A\u062C\u0647\u064A\u0632 \u0644\u0644\u062A\u0633\u0644\u064A\u0645 \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0628\u0627\u0644\u0633\u064A\u0627\u0631\u0629",
        status: "ready"
      },
      {
        id: "kds_item_2",
        productId: "prod_tea_ghazalteen",
        productName: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0627\u0644\u0623\u0635\u0644\u064A 450 \u062C\u0645",
        quantity: 3,
        unit: "\u0628\u0627\u0643\u062A",
        notes: "\u0639\u0631\u0636 \u0627\u0634\u062A\u0631 2 \u0648\u0627\u062D\u0635\u0644 \u0639\u0644\u0649 1 \u0645\u062C\u0627\u0646\u0627\u064B - \u062A\u063A\u0644\u064A\u0641 \u0647\u062F\u064A\u0629",
        status: "preparing"
      }
    ],
    createdAt: new Date(Date.now() - 14 * 60 * 1e3).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 60 * 1e3).toISOString()
  },
  {
    id: "kds_02",
    saleId: "sale_demo_02",
    invoiceNumber: "INV-2026-0002",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    customerName: "\u062F. \u0645\u0646\u0649 \u0627\u0644\u0637\u0627\u0647\u0631",
    orderType: "takeaway",
    status: "pending",
    items: [
      {
        id: "kds_item_3",
        productId: "prod_cooking_oil",
        productName: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631",
        quantity: 1,
        unit: "\u062C\u0631\u0643\u0627\u0646\u0629",
        notes: "\u0637\u0644\u0628 \u0633\u0631\u064A\u0639 - \u0628\u062F\u0648\u0646 \u0634\u0637\u0629 \u0633\u0641\u0631\u064A / \u0648\u0636\u0639 \u0641\u064A \u0643\u064A\u0633 \u0645\u0632\u062F\u0648\u062C \u0645\u0642\u0648\u0649",
        status: "pending"
      }
    ],
    createdAt: new Date(Date.now() - 4 * 60 * 1e3).toISOString(),
    updatedAt: new Date(Date.now() - 4 * 60 * 1e3).toISOString()
  }
];
var INITIAL_PURCHASES = [
  {
    id: "purch_001",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    supplierName: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0633\u0643\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A\u0629 \u0627\u0644\u0645\u062D\u062F\u0648\u062F\u0629",
    invoiceNumber: "SUP-SUG-8821",
    currency: "SDG",
    exchangeRate: 1,
    items: [
      {
        productId: "prod_sugar_kenana",
        productName: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645",
        quantity: 100,
        costInCurrency: 26e3,
        currency: "SDG",
        exchangeRate: 1,
        costSdg: 26e5
      }
    ],
    totalCostSdg: 26e5,
    paymentStatus: "paid",
    notes: "\u0634\u0631\u0627\u0621 \u062F\u0641\u0639\u0629 \u0634\u0647\u0631\u064A\u0629 \u0645\u0628\u0627\u0634\u0631\u0629 \u0645\u0646 \u0627\u0644\u0645\u0648\u0631\u062F",
    createdBy: "\u0623\u062D\u0645\u062F \u0627\u0644\u0637\u064A\u0628 \u0627\u0644\u0631\u0648\u0627\u062F",
    createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "purch_002",
    tenantId: "tenant_alrowad",
    branchId: "branch_kht_main",
    branchName: "\u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    supplierName: "\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u0634\u0627\u064A \u0627\u0644\u0639\u0627\u0644\u0645\u064A\u0629 (\u062F\u0628\u064A)",
    invoiceNumber: "IMP-TEA-2026",
    currency: "AED",
    exchangeRate: 748.5,
    items: [
      {
        productId: "prod_tea_ghazal",
        productName: "\u0634\u0627\u064A \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646 \u0633\u064A\u0644\u0627\u0646\u064A \u0641\u0627\u062E\u0631 400 \u062C\u0645",
        quantity: 100,
        costInCurrency: 7.75,
        // 7.75 AED * 748.5 = ~5800 SDG
        currency: "AED",
        exchangeRate: 748.5,
        costSdg: 580087.5
      }
    ],
    totalCostSdg: 580087.5,
    paymentStatus: "paid",
    notes: "\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0628\u0627\u0644\u062F\u0631\u0647\u0645 \u0627\u0644\u0625\u0645\u0627\u0631\u0627\u062A\u064A \u0645\u0639 \u0642\u064A\u062F \u0633\u0639\u0631 \u0627\u0644\u0635\u0631\u0641 \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u064A \u0627\u0644\u0641\u0639\u0644\u064A",
    createdBy: "\u0623\u062D\u0645\u062F \u0627\u0644\u0637\u064A\u0628 \u0627\u0644\u0631\u0648\u0627\u062F",
    createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_STORE_ORDERS = [
  {
    id: "ord_101",
    tenantId: "tenant_alrowad",
    orderNumber: "ORD-2026-901",
    customerName: "\u0641\u0627\u0637\u0645\u0629 \u0639\u0628\u062F \u0627\u0644\u0645\u0646\u0639\u0645",
    customerPhone: "0912445566",
    deliveryMethod: "delivery",
    deliveryAddress: "\u062D\u064A \u0627\u0644\u0635\u0641\u0627\u060C \u0627\u0644\u062E\u0631\u0637\u0648\u0645 - \u0642\u0631\u0628 \u0645\u0633\u062C\u062F \u0627\u0644\u0646\u0648\u0631",
    items: [
      { productId: "prod_cooking_oil", productName: "\u0632\u064A\u062A \u0635\u0628\u0627\u062D \u0646\u0642\u064A \u0644\u0644\u0637\u0647\u064A 4.5 \u0644\u062A\u0631", quantity: 1, unitPriceSdg: 23800, totalSdg: 23800 },
      { productId: "prod_sugar_kenana", productName: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 10 \u0643\u062C\u0645", quantity: 1, unitPriceSdg: 31500, totalSdg: 31500 }
    ],
    totalSdg: 55300,
    status: "new",
    paymentStatus: "paid_bankak",
    bankakRef: "BNK-APP-998231",
    notes: "\u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0642\u0628\u0644 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u062A\u0633\u0644\u064A\u0645",
    createdAt: new Date(Date.now() - 40 * 60 * 1e3).toISOString()
  }
];
var INITIAL_PAYMENTS = [
  {
    id: "pay_sub_01",
    tenantId: "tenant_alrowad",
    planId: "plan_growth",
    amountSdg: 18e4,
    paymentMethod: "bankak",
    paymentRef: "BNK-TXN-1099238",
    bankTransferSlipUrl: "/assets/images/sanad_pos_hero_1792173270140.jpg",
    status: "approved",
    submittedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1e3).toISOString(),
    reviewedBy: "\u0625\u062F\u0627\u0631\u0629 \u0645\u0646\u0635\u0629 \u0633\u0646\u062F \u0627\u0644\u0645\u0631\u0643\u0632\u064A\u0629",
    reviewNote: "\u062A\u0645 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0645\u0637\u0627\u0628\u0642\u0629 \u0627\u0644\u062D\u0633\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062F\u0627\u0639 \u0648\u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u0644\u0645\u062F\u0629 \u0634\u0647\u0631 \u0625\u0636\u0627\u0641\u064A",
    reviewedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "pay_sub_02",
    tenantId: "tenant_nile_boutique",
    planId: "plan_starter",
    amountSdg: 75e3,
    paymentMethod: "bankak",
    paymentRef: "BNK-TXN-2049182",
    status: "pending_review",
    submittedAt: new Date(Date.now() - 2 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_AUDIT_LOGS = [
  {
    id: "aud_1",
    tenantId: "tenant_alrowad",
    actorId: "emp_owner_rowad",
    actorName: "\u0623\u062D\u0645\u062F \u0627\u0644\u0637\u064A\u0628 \u0627\u0644\u0631\u0648\u0627\u062F",
    action: "DISPATCH_TRANSFER",
    entity: "BranchTransfer",
    entityId: "trf_001",
    details: "\u0625\u0631\u0633\u0627\u0644 \u0634\u062D\u0646\u0629 \u0628\u0636\u0627\u0639\u0629 \u0645\u0646 \u0641\u0631\u0639 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 \u0625\u0644\u0649 \u0641\u0631\u0639 \u0648\u062F \u0645\u062F\u0646\u064A \u0628\u0639\u062F \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629",
    timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1e3).toISOString()
  },
  {
    id: "aud_2",
    tenantId: "tenant_alrowad",
    actorId: "emp_cashier_kht",
    actorName: "\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647",
    action: "OPEN_SHIFT",
    entity: "CashierShift",
    entityId: "shift_kht_001",
    details: "\u0627\u0641\u062A\u062A\u0627\u062D \u0648\u0631\u062F\u064A\u0629 \u0627\u0644\u0635\u0628\u0627\u062D \u0628\u0631\u0635\u064A\u062F \u0646\u0642\u062F\u064A \u0623\u0648\u0644\u064A \u0642\u062F\u0631\u0647 50,000 \u062C.\u0633",
    timestamp: new Date(Date.now() - 4 * 60 * 60 * 1e3).toISOString()
  }
];
var INITIAL_ALBANDAR_SHOWROOMS = [
  {
    id: "shw_albandar_motors",
    name: "\u0645\u0639\u0631\u0636 \u0627\u0644\u0628\u0646\u062F\u0631 \u0627\u0644\u062F\u0648\u0644\u064A \u0644\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0627\u0644\u0645\u0639\u062F\u0627\u062A",
    tradeName: "\u0627\u0644\u0628\u0646\u062F\u0631 \u0645\u0648\u062A\u0648\u0631\u0632 - \u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    category: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    address: "\u0634\u0627\u0631\u0639 \u062F\u064A\u0645 \u0633\u0648\u0627\u0643\u0646 - \u0628\u062C\u0648\u0627\u0631 \u0627\u0644\u0645\u064A\u0646\u0627\u0621 \u0627\u0644\u062C\u0646\u0648\u0628\u064A",
    phone: "+249912300456",
    whatsapp: "+249912300456",
    logo: "/assets/images/albander_hyundai_car_1792184093653.jpg",
    bannerImage: "/assets/images/albander_pickup_truck_1792184123630.jpg",
    verified: true,
    rating: 4.9,
    listingsCount: 28,
    bio: "\u0645\u0639\u0631\u0636 \u0645\u0639\u062A\u0645\u062F \u0644\u0628\u064A\u0639 \u0648\u0634\u0631\u0627\u0621 \u0643\u0627\u0641\u0629 \u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A\u060C \u0627\u0644\u0628\u0643\u0627\u0633\u064A\u060C \u0627\u0644\u0631\u0643\u0634\u0627\u062A \u0648\u0627\u0644\u0634\u0627\u062D\u0646\u0627\u062A \u0648\u0627\u0631\u062F \u0627\u0644\u062E\u0644\u064A\u062C \u0648\u0627\u0644\u0648\u0643\u064A\u0644.",
    bankakAccount: ""
  },
  {
    id: "shw_alrowad",
    name: "\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u0631\u0648\u0627\u062F \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u0648\u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F",
    tradeName: "\u0627\u0644\u0631\u0648\u0627\u062F \u0644\u0644\u0645\u0648\u0627\u062F \u0627\u0644\u062A\u0645\u0648\u064A\u0646\u064A\u0629 \u0648\u0627\u0644\u062C\u0645\u0644\u0629",
    category: "\u0633\u0644\u0639 \u0648\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629",
    city: "\u0639\u0637\u0628\u0631\u0629",
    address: "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0643\u0628\u064A\u0631 - \u0645\u062C\u0645\u0639 \u0627\u0644\u0631\u0648\u0627\u062F \u0627\u0644\u062A\u062C\u0627\u0631\u064A",
    phone: "+249912345678",
    whatsapp: "+249912345678",
    logo: "/assets/images/product_sugar_kenana_1792173270044.jpg",
    bannerImage: "/assets/images/sanad_pos_hero_1792173270140.jpg",
    verified: true,
    rating: 4.8,
    listingsCount: 45,
    bio: "\u0648\u0643\u0644\u0627\u0621 \u0643\u0628\u0631\u0649 \u0627\u0644\u0634\u0631\u0643\u0627\u062A \u0627\u0644\u063A\u0630\u0627\u0626\u064A\u0629 (\u0643\u0646\u0627\u0646\u0629\u060C \u0635\u0628\u0627\u062D\u060C \u0633\u064A\u0642\u0627\u060C \u0627\u0644\u063A\u0632\u0627\u0644\u062A\u064A\u0646) - \u0628\u064A\u0639 \u062C\u0645\u0644\u0629 \u0648\u062A\u062C\u0632\u0626\u0629 \u0644\u0643\u0627\u0641\u0629 \u0648\u0644\u0627\u064A\u0627\u062A \u0627\u0644\u0633\u0648\u062F\u0627\u0646.",
    bankakAccount: "",
    tenantSlug: "alrowad-co"
  },
  {
    id: "shw_neelain_tech",
    name: "\u0645\u0631\u0643\u0632 \u0627\u0644\u0646\u064A\u0644\u064A\u0646 \u0644\u0644\u062A\u0642\u0646\u064A\u0629 \u0648\u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629",
    tradeName: "\u0627\u0644\u0646\u064A\u0644\u064A\u0646 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u0643\u0633",
    category: "\u0647\u0648\u0627\u062A\u0641 \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    city: "\u0643\u0633\u0644\u0627",
    address: "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0634\u0639\u0628\u064A - \u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u062F\u0627\u0631\u0633",
    phone: "+249900112233",
    whatsapp: "+249900112233",
    logo: "/assets/images/albander_macbook_laptop_1792184108039.jpg",
    bannerImage: "https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=1200&q=80",
    verified: true,
    rating: 4.9,
    listingsCount: 34,
    bio: "\u0623\u062D\u062F\u062B \u0627\u0644\u0647\u0648\u0627\u062A\u0641 \u0627\u0644\u0630\u0643\u064A\u0629\u060C \u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0643\u0645\u0628\u064A\u0648\u062A\u0631\u060C \u0648\u0645\u0646\u0638\u0648\u0645\u0627\u062A \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629 \u0627\u0644\u0647\u062C\u064A\u0646\u0629 \u0648\u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u0643\u0641\u0627\u0621\u0629.",
    bankakAccount: ""
  },
  {
    id: "shw_gedaref_crops",
    name: "\u0648\u0643\u0627\u0644\u0629 \u0627\u0644\u0642\u0636\u0627\u0631\u0641 \u0644\u0644\u0645\u062D\u0627\u0635\u064A\u0644 \u0648\u0627\u0644\u062B\u0631\u0648\u0629 \u0627\u0644\u062D\u064A\u0648\u0627\u0646\u064A\u0629",
    tradeName: "\u0628\u0648\u0631\u0635\u0629 \u0645\u062D\u0627\u0635\u064A\u0644 \u0627\u0644\u0641\u0634\u0642\u0629",
    category: "\u0645\u062D\u0627\u0635\u064A\u0644 \u0648\u062B\u0631\u0648\u0629 \u062D\u064A\u0648\u0627\u0646\u064A\u0629",
    city: "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    address: "\u0628\u0648\u0631\u0635\u0629 \u0623\u0633\u0648\u0627\u0642 \u0627\u0644\u0645\u062D\u0627\u0635\u064A\u0644 - \u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    phone: "+249915556677",
    whatsapp: "+249915556677",
    logo: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=400&q=80",
    bannerImage: "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=1200&q=80",
    verified: true,
    rating: 4.7,
    listingsCount: 19,
    bio: "\u062A\u0648\u0631\u064A\u062F \u0648\u062A\u0635\u062F\u064A\u0631 \u0627\u0644\u0633\u0645\u0633\u0645 \u0627\u0644\u0623\u0628\u064A\u0636 \u0648\u0627\u0644\u0623\u062D\u0645\u0631\u060C \u0627\u0644\u0635\u0645\u063A \u0627\u0644\u0639\u0631\u0628\u064A\u060C \u0627\u0644\u0641\u0648\u0644 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A \u0648\u0627\u0644\u0645\u0648\u0627\u0634\u064A \u0627\u0644\u062D\u064A\u0629 \u0628\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0628\u0648\u0631\u0635\u0629.",
    bankakAccount: ""
  }
];
var INITIAL_ALBANDAR_LISTINGS = [
  {
    id: "alb_car_01",
    title: "\u0647\u064A\u0648\u0646\u062F\u0627\u064A \u0623\u0641\u0627\u0646\u062A\u064A HD \u0645\u0648\u062F\u064A\u0644 2018 \u062E\u0627\u0644\u064A\u0629 \u0645\u0646 \u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0648\u0627\u0631\u062F \u0627\u0644\u062E\u0644\u064A\u062C",
    description: "\u0639\u0631\u0628\u064A\u0629 \u0634\u0627\u0630\u0629 \u0648\u0643\u0631\u062A\u060C \u062A\u0631\u062E\u064A\u0635 \u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646 \u062C\u0645\u0631\u0643 \u0643\u0627\u0645\u0644\u060C \u0645\u0643\u064A\u0641 \u062B\u0644\u0627\u062C\u0629\u060C \u0642\u064A\u0631 \u0623\u0648\u062A\u0648\u0645\u0627\u062A\u064A\u0643\u060C \u0634\u0627\u0634\u0629 \u0648\u0643\u0627\u0645\u064A\u0631\u0627\u060C \u0643\u0641\u0631\u0627\u062A \u062C\u062F\u064A\u062F\u0629 \u0645\u0639 \u0628\u0637\u0627\u0631\u064A\u0629 \u0632\u064A\u0631\u0648\u060C \u0627\u0644\u0633\u0639\u0631 \u0642\u0627\u0628\u0644 \u0644\u0644\u062A\u0641\u0627\u0648\u0636 \u0627\u0644\u0628\u0633\u064A\u0637 \u0628\u0639\u062F \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629.",
    category: "cars",
    categoryNameAr: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    priceSdg: 185e5,
    priceUsd: 6850,
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: "\u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631",
    condition: "\u0645\u0633\u062A\u0639\u0645\u0644 \u0628\u062D\u0627\u0644\u0629 \u0645\u0645\u062A\u0627\u0632\u0629",
    imageUrl: "/assets/images/albander_hyundai_car_1792184093653.jpg",
    sellerName: "\u0645\u0639\u0631\u0636 \u0627\u0644\u0628\u0646\u062F\u0631 \u0644\u0644\u0633\u064A\u0627\u0631\u0627\u062A",
    sellerType: "showroom",
    sellerPhone: "+249912300456",
    sellerWhatsapp: "+249912300456",
    isVerifiedMerchant: true,
    viewsCount: 1420,
    featured: true,
    createdAt: new Date(Date.now() - 3 * 3600 * 1e3).toISOString(),
    locationDetails: "\u062D\u064A \u0627\u0644\u0645\u0637\u0627\u0631 - \u0634\u0627\u0631\u0639 \u062F\u064A\u0645 \u0633\u0648\u0627\u0643\u0646 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    bankakAccount: ""
  },
  {
    id: "alb_car_02",
    title: "\u062A\u0648\u064A\u0648\u062A\u0627 \u0647\u0627\u064A\u0644\u0648\u0643\u0633 \u062F\u0628\u0644 \u0643\u0627\u0628\u064A\u0646\u0629 \u0645\u0648\u062F\u064A\u0644 2022 GLX \u062F\u064A\u0632\u0644 \u0623\u0635\u0644\u064A\u0629",
    description: "\u0628\u0648\u0643\u0633 \u062F\u0628\u0644 \u0643\u0627\u0628 \u0645\u0627 \u0634\u0627\u0621 \u0627\u0644\u0644\u0647 \u0635\u0644\u0627\u0629 \u0627\u0644\u0646\u0628\u064A\u060C \u062F\u0641\u0639 \u0631\u0628\u0627\u0639\u064A 4x4\u060C \u0645\u0643\u0646\u0629 \u0643\u0628\u064A\u0631\u0629 \u062F\u064A\u0632\u0644 \u062A\u064A\u0631\u0628\u0648\u060C \u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0648\u0642\u0648\u062F \u0645\u0645\u062A\u0627\u0632\u060C \u0645\u0641\u062D\u0648\u0635\u0629 \u0648\u0645\u062C\u0645\u0631\u0643\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 \u0641\u064A \u0627\u0644\u0642\u0636\u0627\u0631\u0641 \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u062A\u062D\u0648\u064A\u0644.",
    category: "cars",
    categoryNameAr: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    priceSdg: 52e6,
    priceUsd: 19250,
    city: "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    state: "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    condition: "\u0648\u0627\u0631\u062F \u062F\u0628\u064A",
    imageUrl: "/assets/images/albander_pickup_truck_1792184123630.jpg",
    sellerName: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0636\u0627\u0631\u0641 \u0644\u0644\u062A\u062C\u0627\u0631\u0629 \u0648\u0627\u0644\u0622\u0644\u064A\u0627\u062A",
    sellerType: "merchant",
    sellerPhone: "+249123456789",
    sellerWhatsapp: "+249123456789",
    isVerifiedMerchant: true,
    viewsCount: 980,
    featured: true,
    createdAt: new Date(Date.now() - 7 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0635\u0646\u0627\u0639\u064A\u0629 - \u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    bankakAccount: ""
  },
  {
    id: "alb_elec_01",
    title: "\u0623\u0628\u0644 \u0645\u0627\u0643 \u0628\u0648\u0643 \u0628\u0631\u0648 M3 Pro \u0633\u0639\u0629 512 \u062C\u064A\u062C\u0627\u0628\u0627\u064A\u062A \u0643\u0631\u062A\u0648\u0646\u0629 \u0632\u064A\u0631\u0648",
    description: "Apple MacBook Pro M3 Pro Chip, 18GB Unified Memory, 512GB SSD, Retina XDR Display. \u062C\u0647\u0627\u0632 \u062C\u062F\u064A\u062F \u0644\u0645 \u064A\u064F\u0641\u062A\u062D \u0648\u0627\u0631\u062F \u0627\u0644\u0648\u0643\u064A\u0644\u060C \u0636\u0645\u0627\u0646 \u0633\u0646\u0629 \u0643\u0627\u0645\u0644\u0629\u060C \u0628\u0637\u0627\u0631\u064A\u0629 \u062A\u062F\u0648\u0645 \u062D\u062A\u0649 22 \u0633\u0627\u0639\u0629.",
    category: "electronics",
    categoryNameAr: "\u0647\u0648\u0627\u062A\u0641 \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    priceSdg: 42e5,
    priceUsd: 1550,
    city: "\u0639\u0637\u0628\u0631\u0629",
    state: "\u0646\u0647\u0631 \u0627\u0644\u0646\u064A\u0644",
    condition: "\u062C\u062F\u064A\u062F \u0628\u0627\u0644\u0643\u0631\u062A\u0648\u0646\u0629",
    imageUrl: "/assets/images/albander_macbook_laptop_1792184108039.jpg",
    sellerName: "\u0645\u062A\u062C\u0631 \u0627\u0644\u0646\u064A\u0644\u064A\u0646 \u0644\u0644\u062A\u0642\u0646\u064A\u0629 \u0648\u0627\u0644\u0623\u062C\u0647\u0632\u0629",
    sellerType: "showroom",
    sellerPhone: "+249900112233",
    sellerWhatsapp: "+249900112233",
    isVerifiedMerchant: true,
    viewsCount: 760,
    featured: true,
    createdAt: new Date(Date.now() - 12 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0643\u0628\u064A\u0631 - \u0639\u0645\u0627\u0631\u0629 \u0627\u0644\u0633\u0644\u0627\u0645",
    bankakAccount: ""
  },
  {
    id: "alb_prop_01",
    title: "\u0634\u0642\u0629 \u0645\u0641\u0631\u0648\u0634\u0629 \u0631\u0627\u0642\u064A\u0629 VIP \u0644\u0644\u0625\u064A\u062C\u0627\u0631 \u0627\u0644\u0634\u0647\u0631\u064A \u0648\u0627\u0644\u064A\u0648\u0645\u064A \u062D\u064A \u0627\u0644\u0645\u0637\u0627\u0631",
    description: "\u0634\u0642\u0629 \u0633\u0648\u0628\u0631 \u062F\u064A\u0644\u0648\u0643\u0633 3 \u063A\u0631\u0641 \u0648\u0635\u0627\u0644\u0629 \u0648\u0647\u0648\u0644 \u0643\u0628\u064A\u0631\u060C 2 \u062D\u0645\u0627\u0645\u060C \u0645\u0637\u0628\u062E \u0645\u062C\u0647\u0632 \u0628\u0643\u0627\u0641\u0629 \u0627\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0626\u064A\u0629\u060C \u0645\u0643\u064A\u0641\u0627\u062A \u0633\u0628\u0644\u064A\u062A \u0641\u064A \u0643\u0644 \u0627\u0644\u063A\u0631\u0641\u060C \u0645\u0648\u0644\u062F \u0643\u0647\u0631\u0628\u0627\u0626\u064A \u0623\u0648\u062A\u0648\u0645\u0627\u062A\u064A\u0643\u064A \u0648\u0645\u064A\u0627\u0647 \u0645\u062A\u0648\u0641\u0631\u0629 24 \u0633\u0627\u0639\u0629\u060C \u062D\u0631\u0627\u0633\u0629 \u0648\u0645\u0635\u0639\u062F.",
    category: "real_estate",
    categoryNameAr: "\u0639\u0642\u0627\u0631\u0627\u062A \u0648\u0623\u0631\u0627\u0636\u064A",
    priceSdg: 95e4,
    priceUsd: 350,
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: "\u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631",
    condition: "\u0645\u0641\u0631\u0648\u0634\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644",
    imageUrl: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0627\u0644\u062F\u0627\u0631 \u0644\u0644\u062E\u062F\u0645\u0627\u062A \u0627\u0644\u0639\u0642\u0627\u0631\u064A\u0629",
    sellerType: "merchant",
    sellerPhone: "+249911223344",
    sellerWhatsapp: "+249911223344",
    isVerifiedMerchant: true,
    viewsCount: 2310,
    featured: true,
    createdAt: new Date(Date.now() - 15 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646 - \u062D\u064A \u0627\u0644\u0645\u0637\u0627\u0631 \u062C\u0648\u0627\u0631 \u0635\u0627\u0644\u0629 \u0643\u0628\u0627\u0631 \u0627\u0644\u0632\u0648\u0627\u0631"
  },
  {
    id: "alb_crops_01",
    title: "\u0633\u0645\u0633\u0645 \u0627\u0644\u0642\u0636\u0627\u0631\u0641 \u0627\u0644\u0623\u0628\u064A\u0636 \u062F\u0631\u062C\u0629 \u0623\u0648\u0644\u0649 \u0644\u0644\u062A\u0635\u062F\u064A\u0631 (\u062C\u0648\u0627\u0644 100 \u0643\u062C\u0645)",
    description: "\u0633\u0645\u0633\u0645 \u0623\u0628\u064A\u0636 \u0646\u062E\u0628 \u0623\u0648\u0644 \u063A\u0631\u0628\u0644\u0629 \u0648\u062A\u0639\u0628\u0626\u0629 \u062D\u062F\u064A\u062B\u0629\u060C \u0645\u0648\u0627\u0635\u0641\u0627\u062A \u0642\u064A\u0627\u0633\u064A\u0629 \u0644\u0644\u062A\u0635\u062F\u064A\u0631 \u0648\u0627\u0644\u0645\u0639\u0627\u0635\u0631\u060C \u062E\u0627\u0644\u064A \u0645\u0646 \u0627\u0644\u0634\u0648\u0627\u0626\u0628 \u0628\u0646\u0633\u0628\u0629 99.5%\u060C \u0645\u062A\u0648\u0641\u0631 \u0643\u0645\u064A\u0627\u062A \u0643\u0628\u064A\u0631\u0629 \u0645\u0646 \u0627\u0644\u0645\u062E\u0632\u0646 \u0645\u0628\u0627\u0634\u0631\u0629 \u0644\u0644\u062A\u0633\u0644\u064A\u0645.",
    category: "livestock_crops",
    categoryNameAr: "\u0645\u062D\u0627\u0635\u064A\u0644 \u0648\u062B\u0631\u0648\u0629 \u062D\u064A\u0648\u0627\u0646\u064A\u0629",
    priceSdg: 185e3,
    priceUsd: 68,
    city: "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    state: "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
    condition: "\u0625\u0646\u062A\u0627\u062C \u0645\u062D\u0644\u064A \u0646\u062E\u0628 \u0623\u0648\u0644",
    imageUrl: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0648\u0643\u0627\u0644\u0629 \u0645\u062D\u0627\u0635\u064A\u0644 \u0627\u0644\u0641\u0634\u0642\u0629",
    sellerType: "merchant",
    sellerPhone: "+249915556677",
    sellerWhatsapp: "+249915556677",
    isVerifiedMerchant: true,
    viewsCount: 890,
    featured: false,
    createdAt: new Date(Date.now() - 24 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0645\u062E\u0627\u0632\u0646 \u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0635\u0646\u0627\u0639\u064A\u0629 \u0628\u0627\u0644\u0642\u0636\u0627\u0631\u0641"
  },
  {
    id: "alb_groc_01",
    title: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0641\u0627\u062E\u0631 \u0639\u0628\u0648\u0629 10 \u0643\u062C\u0645 \u064850 \u0643\u062C\u0645 \u062C\u0645\u0644\u0629 \u0644\u0644\u0645\u062A\u0627\u062C\u0631",
    description: "\u0633\u0643\u0631 \u0643\u0646\u0627\u0646\u0629 \u0646\u0642\u064A \u0623\u0628\u064A\u0636 \u0628\u0644\u0648\u0631\u0627\u062A \u0641\u0627\u062E\u0631\u0629\u060C \u0627\u0644\u0643\u0645\u064A\u0627\u062A \u0645\u062A\u0648\u0641\u0631\u0629 \u0641\u064A \u0643\u0627\u0641\u0629 \u0641\u0631\u0648\u0639\u0646\u0627 \u0645\u0639 \u0625\u0645\u0643\u0627\u0646\u064A\u0629 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0648\u0627\u0644\u0634\u062D\u0646 \u0644\u0643\u0627\u0641\u0629 \u0645\u062F\u0646 \u0648\u0644\u0627\u064A\u0629 \u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631 \u0648\u0646\u0647\u0631 \u0627\u0644\u0646\u064A\u0644\u060C \u062F\u0641\u0639 \u0639\u0628\u0631 \u0628\u0646\u0643\u0643 \u0645\u0628\u0627\u0634\u0631\u0629.",
    category: "groceries",
    categoryNameAr: "\u0633\u0644\u0639 \u0648\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629",
    priceSdg: 31500,
    priceUsd: 12,
    city: "\u0639\u0637\u0628\u0631\u0629",
    state: "\u0646\u0647\u0631 \u0627\u0644\u0646\u064A\u0644",
    condition: "\u062C\u062F\u064A\u062F \u0625\u0646\u062A\u0627\u062C \u0643\u0646\u0627\u0646\u0629",
    imageUrl: "/assets/images/product_sugar_kenana_1792173270044.jpg",
    sellerName: "\u0645\u0624\u0633\u0633\u0629 \u0627\u0644\u0631\u0648\u0627\u062F \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 (\u0627\u0644\u0645\u062A\u062C\u0631 \u0627\u0644\u0645\u0639\u062A\u0645\u062F)",
    sellerType: "merchant",
    sellerPhone: "+249912345678",
    sellerWhatsapp: "+249912345678",
    isVerifiedMerchant: true,
    viewsCount: 3120,
    featured: true,
    createdAt: new Date(Date.now() - 8 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0633\u0648\u0642 \u0639\u0637\u0628\u0631\u0629 \u0627\u0644\u0643\u0628\u064A\u0631 - \u0645\u062C\u0645\u0639 \u0627\u0644\u0631\u0648\u0627\u062F",
    bankakAccount: ""
  },
  {
    id: "alb_elec_02",
    title: "\u0633\u0627\u0645\u0633\u0648\u0646\u062C \u062C\u0627\u0644\u0643\u0633\u064A S24 \u0623\u0644\u062A\u0631\u0627 512 \u062C\u064A\u062C\u0627\u0628\u0627\u064A\u062A \u062A\u064A\u062A\u0627\u0646\u064A\u0648\u0645 \u0643\u0631\u062A\u0648\u0646\u0629",
    description: "Samsung Galaxy S24 Ultra 512GB Titanium Grey, \u0634\u0631\u064A\u062D\u062A\u064A\u0646 Nano-SIM + eSIM\u060C \u0642\u0644\u0645 S-Pen \u0645\u062F\u0645\u062C\u060C \u064A\u062F\u0639\u0645 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A Galaxy AI \u0628\u0627\u0644\u0643\u0627\u0645\u0644\u060C \u0645\u0644\u062D\u0642\u0627\u062A \u0623\u0635\u0644\u064A\u0629 \u0643\u0627\u0645\u0644\u0629.",
    category: "electronics",
    categoryNameAr: "\u0647\u0648\u0627\u062A\u0641 \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    priceSdg: 295e4,
    priceUsd: 1090,
    city: "\u0643\u0633\u0644\u0627",
    state: "\u0643\u0633\u0644\u0627",
    condition: "\u062C\u062F\u064A\u062F \u0643\u0631\u062A\u0648\u0646\u0629",
    imageUrl: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0627\u0644\u0628\u0631\u0646\u0633 \u0644\u0644\u0645\u0648\u0628\u0627\u064A\u0644 \u0648\u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    sellerType: "individual",
    sellerPhone: "+249918765432",
    sellerWhatsapp: "+249918765432",
    isVerifiedMerchant: false,
    viewsCount: 1140,
    featured: false,
    createdAt: new Date(Date.now() - 18 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0643\u0633\u0644\u0627 - \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0634\u0639\u0628\u064A"
  },
  {
    id: "alb_prop_02",
    title: "\u0645\u0646\u0632\u0644 \u0644\u0648\u062F\u0628\u064A\u0631\u0646\u0642 \u0645\u0633\u0644\u062D \u062A\u0634\u0637\u064A\u0628 \u0633\u0648\u0628\u0631 \u062F\u064A\u0644\u0648\u0643\u0633 \u062D\u064A \u0627\u0644\u0646\u0647\u0636\u0629",
    description: "\u0645\u0633\u0627\u062D\u0629 400 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639\u060C \u0645\u0628\u0646\u064A \u0644\u0648\u062F\u0628\u064A\u0631\u0646\u0642 \u064A\u0631\u0643\u0628 \u0637\u0627\u0628\u0642\u064A\u0646 \u0625\u0636\u0627\u0641\u064A\u0629\u060C 4 \u063A\u0631\u0641\u060C \u0635\u0627\u0644\u0648\u0646 \u0643\u0628\u064A\u0631\u060C 3 \u062D\u0645\u0627\u0645\u0627\u062A\u060C \u062D\u0648\u0634 \u0648\u0627\u0633\u0639 \u0633\u064A\u0631\u0627\u0645\u064A\u0643\u060C \u062C\u0627\u0647\u0632 \u0644\u0644\u0633\u0643\u0646 \u0627\u0644\u0641\u0648\u0631\u064A\u060C \u0634\u0647\u0627\u062F\u0629 \u0628\u062D\u062B \u0645\u0644\u0643 \u062D\u0631.",
    category: "real_estate",
    categoryNameAr: "\u0639\u0642\u0627\u0631\u0627\u062A \u0648\u0623\u0631\u0627\u0636\u064A",
    priceSdg: 48e6,
    priceUsd: 17800,
    city: "\u0639\u0637\u0628\u0631\u0629",
    state: "\u0646\u0647\u0631 \u0627\u0644\u0646\u064A\u0644",
    condition: "\u062C\u062F\u064A\u062F",
    imageUrl: "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0645\u0643\u062A\u0628 \u0627\u0644\u0648\u0641\u0627\u0642 \u0627\u0644\u0639\u0642\u0627\u0631\u064A",
    sellerType: "merchant",
    sellerPhone: "+249922334455",
    sellerWhatsapp: "+249922334455",
    isVerifiedMerchant: true,
    viewsCount: 1890,
    featured: false,
    createdAt: new Date(Date.now() - 36 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0639\u0637\u0628\u0631\u0629 - \u062D\u064A \u0627\u0644\u0646\u0647\u0636\u0629 \u0645\u0631\u0628\u0639 4"
  },
  {
    id: "alb_fash_01",
    title: "\u062B\u064A\u0627\u0628 \u0633\u0648\u062F\u0627\u0646\u064A\u0629 \u062A\u0648\u062A\u0627\u0644 \u0633\u0648\u064A\u0633\u0631\u064A \u062D\u0631\u064A\u0631 \u0643\u0631\u064A\u0628 \u0645\u0639 \u062A\u0637\u0631\u064A\u0632 \u0634\u0643 \u064A\u062F\u0648\u064A",
    description: "\u0623\u0631\u0642\u0649 \u062A\u0634\u0643\u064A\u0644\u0629 \u062B\u064A\u0627\u0628 \u0645\u0646\u0627\u0633\u0628\u0627\u062A \u0648\u0623\u0639\u0631\u0627\u0633\u060C \u0642\u0645\u0627\u0634 \u062A\u0648\u062A\u0627\u0644 \u0633\u0648\u064A\u0633\u0631\u064A \u0623\u0635\u0644\u064A \u0628\u0627\u0631\u062F \u0648\u062B\u0627\u0628\u062A\u060C \u062A\u0637\u0631\u064A\u0632 \u062D\u0631\u064A\u0631 \u0648\u0634\u0643 \u062E\u0631\u0632 \u064A\u062F\u0648\u064A \u0641\u0627\u062E\u0631\u060C \u0623\u0644\u0648\u0627\u0646 \u0632\u0627\u0647\u064A\u0629 \u0648\u0643\u0645\u064A\u0627\u062A \u062D\u0635\u0631\u064A\u0629 \u0644\u0644\u0623\u0646\u0627\u0642\u0629 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A\u0629.",
    category: "fashion",
    categoryNameAr: "\u0623\u0632\u064A\u0627\u0621 \u0648\u0645\u0648\u0636\u0629",
    priceSdg: 45e4,
    priceUsd: 165,
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: "\u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631",
    condition: "\u062C\u062F\u064A\u062F \u0623\u0635\u0644\u064A",
    imageUrl: "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0628\u0648\u062A\u064A\u0643 \u0627\u0644\u0646\u064A\u0644\u064A\u0646 \u0644\u0644\u0623\u0632\u064A\u0627\u0621 \u0627\u0644\u0631\u0627\u0642\u064A\u0629",
    sellerType: "merchant",
    sellerPhone: "+249912987654",
    sellerWhatsapp: "+249912987654",
    isVerifiedMerchant: true,
    viewsCount: 650,
    featured: false,
    createdAt: new Date(Date.now() - 14 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646 - \u0634\u0627\u0631\u0639 \u0627\u0644\u0628\u0644\u062F\u064A\u0629"
  },
  {
    id: "alb_serv_01",
    title: "\u062E\u062F\u0645\u0627\u062A \u062A\u062E\u0644\u064A\u0635 \u062C\u0645\u0631\u0643\u064A \u0648\u062A\u0631\u062D\u064A\u0644 \u0628\u0636\u0627\u0626\u0639 \u0645\u064A\u0646\u0627\u0621 \u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    description: "\u062A\u062E\u0644\u064A\u0635 \u0648\u0645\u0646\u0627\u0648\u0644\u0629 \u0643\u0627\u0641\u0629 \u0627\u0644\u062D\u0627\u0648\u064A\u0627\u062A \u0648\u0627\u0644\u0628\u0636\u0627\u0626\u0639 \u0628\u0627\u0644\u0645\u064A\u0646\u0627\u0621 \u0627\u0644\u062C\u0646\u0648\u0628\u064A \u0648\u0627\u0644\u0634\u0645\u0627\u0644\u064A\u060C \u0633\u0631\u0639\u0629 \u0641\u064A \u0627\u0644\u0625\u062C\u0631\u0627\u0621\u0627\u062A \u0627\u0644\u062C\u0645\u0631\u0643\u064A\u0629\u060C \u062A\u0623\u0645\u064A\u0646 \u0623\u0633\u0627\u0637\u064A\u0644 \u0634\u0627\u062D\u0646\u0627\u062A \u0644\u0644\u0646\u0642\u0644 \u0648\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0644\u0643\u0627\u0641\u0629 \u0627\u0644\u0648\u0644\u0627\u064A\u0627\u062A.",
    category: "services",
    categoryNameAr: "\u062E\u062F\u0645\u0627\u062A \u0648\u0623\u0639\u0645\u0627\u0644",
    priceSdg: 12e4,
    priceUsd: 45,
    city: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: "\u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631",
    condition: "\u062E\u062F\u0645\u0629 \u0645\u0639\u062A\u0645\u062F\u0629",
    imageUrl: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80",
    sellerName: "\u0645\u0643\u062A\u0628 \u0627\u0644\u0628\u0646\u062F\u0631 \u0644\u0644\u062E\u062F\u0645\u0627\u062A \u0627\u0644\u0644\u0648\u062C\u0633\u062A\u064A\u0629 \u0648\u0627\u0644\u062A\u062E\u0644\u064A\u0635",
    sellerType: "showroom",
    sellerPhone: "+249911998877",
    sellerWhatsapp: "+249911998877",
    isVerifiedMerchant: true,
    viewsCount: 1350,
    featured: true,
    createdAt: new Date(Date.now() - 20 * 3600 * 1e3).toISOString(),
    locationDetails: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646 - \u0642\u0631\u0628 \u0631\u0626\u0627\u0633\u0629 \u0647\u064A\u0626\u0629 \u0627\u0644\u0645\u0648\u0627\u0646\u0626 \u0627\u0644\u0628\u062D\u0631\u064A\u0629"
  }
];
var INITIAL_MARKET_BANNERS = [
  {
    id: "bnr_cars",
    title: "\u0623\u0639\u0644\u0646 \u0639\u0646 \u0645\u0639\u0631\u0636 \u0633\u064A\u0627\u0631\u0627\u062A\u0643 \u0647\u0646\u0627",
    subtitle: "\u0643\u0646 \u0645\u0646 \u0623\u0648\u0627\u0626\u0644 \u0627\u0644\u0645\u0639\u0644\u0646\u064A\u0646 \u0641\u064A \u0633\u0648\u0642 \u0633\u0646\u062F",
    badge: "\u2605\u2605\u2605\u2605\u2605",
    imageUrl: "/assets/images/albander_hyundai_car_1792184093653.jpg",
    active: true,
    sortOrder: 1,
    advertiserName: "\u0645\u0639\u0631\u0636 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u0639\u062A\u0645\u062F",
    createdAt: "2026-10-01T08:00:00.000Z"
  },
  {
    id: "bnr_appliances",
    title: "\u0639\u0631\u0648\u0636 \u0627\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0626\u064A\u0629 \u0648\u0627\u0644\u0645\u0643\u064A\u0641\u0627\u062A",
    subtitle: "\u0623\u0641\u0636\u0644 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u0639 \u0636\u0645\u0627\u0646 \u0645\u0639\u062A\u0645\u062F \u0648\u062A\u0631\u0643\u064A\u0628 \u0641\u0648\u0631\u064A",
    badge: "\u0636\u0645\u0627\u0646 \u0645\u0639\u062A\u0645\u062F",
    imageUrl: "/assets/aistudio/Screenshot_________________9bd493de.jpg",
    active: true,
    sortOrder: 2,
    advertiserName: "\u0645\u0639\u0631\u0636 \u0627\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0645\u0646\u0632\u0644\u064A\u0629",
    createdAt: "2026-10-01T08:05:00.000Z"
  },
  {
    id: "bnr_groceries",
    title: "\u062A\u0633\u0648\u0642 \u0645\u0646 \u0627\u0644\u0645\u062A\u0627\u062C\u0631 \u0627\u0644\u0643\u0628\u0631\u0649 \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u0629",
    subtitle: "\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629 \u0648\u063A\u0630\u0627\u0626\u064A\u0629 \u0628\u0627\u0644\u062C\u0645\u0644\u0629 \u0648\u0627\u0644\u062F\u0641\u0639 \u0628\u0628\u0646\u0643\u0643",
    badge: "\u062A\u0648\u0635\u064A\u0644 \u0633\u0631\u064A\u0639",
    imageUrl: "/assets/images/sanad_pos_hero_1792173270140.jpg",
    active: true,
    sortOrder: 3,
    advertiserName: "\u0645\u0646\u0635\u0629 \u0633\u0646\u062F",
    createdAt: "2026-10-01T08:10:00.000Z"
  }
];
var INITIAL_NOTIFICATIONS = [
  {
    id: "ntf_seed_ad",
    app: "admin",
    kind: "new_ad",
    title: "\u0625\u0639\u0644\u0627\u0646 \u062C\u062F\u064A\u062F \u0628\u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629",
    body: "\u0644\u0627\u0628\u062A\u0648\u0628 \u0648\u0645\u0627\u0643 \u0628\u0648\u0643 \u0645\u0633\u062A\u0639\u0645\u0644 \u0628\u062D\u0627\u0644\u0629 \u0645\u0645\u062A\u0627\u0632\u0629 \u2014 \u0631\u0633\u0648\u0645 \u0627\u0644\u0646\u0634\u0631 \u0645\u062C\u0627\u0646\u064A\u0629.",
    linkTab: "market_ads",
    read: false,
    createdAt: "2026-10-20T08:30:00.000Z"
  },
  {
    id: "ntf_seed_store",
    app: "admin",
    kind: "new_store_request",
    title: "\u0637\u0644\u0628 \u0645\u062A\u062C\u0631 \u062C\u062F\u064A\u062F",
    body: "\u0645\u0637\u0639\u0645 \u0646\u064A\u0644 \u0643\u0633\u0644\u0627 (\u0643\u0633\u0644\u0627) \u2014 \u0641\u0631\u0639\u0627\u0646\u060C \u0642\u064A\u0645\u0629 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 50,000 \u062C.\u0633.",
    linkTab: "tenant_requests",
    read: false,
    createdAt: "2026-10-20T07:10:00.000Z"
  },
  {
    id: "ntf_seed_order",
    app: "merchant",
    kind: "new_order",
    title: "\u0637\u0644\u0628 \u0634\u0631\u0627\u0621 \u062C\u062F\u064A\u062F \u0645\u0646 \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0645\u0647\u0648\u0631",
    body: "\u0637\u0644\u0628 ORD-2026-101 \u0628\u0642\u064A\u0645\u0629 45,000 \u062C.\u0633 \u2014 \u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u062C\u0647\u064A\u0632.",
    linkTab: "storefront",
    read: false,
    createdAt: "2026-10-20T09:05:00.000Z"
  },
  {
    id: "ntf_seed_client",
    app: "client",
    kind: "order_status",
    title: "\u0637\u0644\u0628\u0643 \u0641\u064A \u0627\u0644\u0637\u0631\u064A\u0642",
    body: "\u0637\u0644\u0628\u0643 ORD-2026-101 \u062E\u0631\u062C \u0644\u0644\u062A\u0648\u0635\u064A\u0644\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0627\u0633\u062A\u0644\u0627\u0645\u0647.",
    linkTab: "track_order",
    read: false,
    createdAt: "2026-10-20T09:40:00.000Z"
  }
];
var INITIAL_TENANT_APPLICATIONS = [
  {
    id: "tapp_demo_pending",
    storeName: "\u0645\u0637\u0639\u0645 \u0646\u064A\u0644 \u0643\u0633\u0644\u0627",
    ownerName: "\u0639\u062B\u0645\u0627\u0646 \u0625\u062F\u0631\u064A\u0633",
    wilaya: "\u0643\u0633\u0644\u0627",
    city: "\u0643\u0633\u0644\u0627",
    phone: "0913224455",
    email: "nile.kassala@example.com",
    branchesCount: 2,
    businessType: "\u0645\u0637\u0627\u0639\u0645 \u0648\u0643\u0627\u0641\u064A\u0647\u0627\u062A",
    notes: "\u0646\u0631\u063A\u0628 \u0641\u064A \u0631\u0628\u0637 \u0641\u0631\u0639\u064A\u0646 \u0648\u0646\u0642\u0637\u0629 \u0628\u064A\u0639 \u0648\u0627\u062D\u062F\u0629 \u0641\u064A \u0627\u0644\u0628\u062F\u0627\u064A\u0629.",
    source: "client",
    status: "pending",
    registrationFeeSdg: 5e4,
    createdAt: "2026-10-15T09:20:00.000Z"
  },
  {
    id: "tapp_demo_approved",
    storeName: "\u0628\u0642\u0627\u0644\u0629 \u0627\u0644\u0628\u0631\u0643\u0629",
    ownerName: "\u0641\u0627\u0637\u0645\u0629 \u0639\u0628\u062F \u0627\u0644\u0631\u062D\u0645\u0646",
    wilaya: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    city: "\u0623\u0645 \u062F\u0631\u0645\u0627\u0646",
    phone: "0922334455",
    branchesCount: 1,
    businessType: "\u0628\u0642\u0627\u0644\u0627\u062A \u0648\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
    source: "merchant",
    status: "approved",
    registrationFeeSdg: 5e4,
    activationCode: "SND-7K2M-9Q4P",
    codeSentVia: "whatsapp",
    codeSentAt: "2026-10-12T11:05:00.000Z",
    reviewedBy: "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    reviewedAt: "2026-10-12T11:05:00.000Z",
    createdAt: "2026-10-11T08:00:00.000Z"
  }
];
var INITIAL_MARKET_ADS = [
  {
    id: "mkt_ad_aircon",
    title: "\u0645\u0643\u064A\u0641\u0627\u062A \u0622\u064A\u0633 \u0641\u062E\u0627\u0645\u0629 \u0648\u062C\u0648\u062F\u0629",
    category: "\u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    priceSdg: 135e4,
    location: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    phone: "0912345678",
    whatsapp: "0912345678",
    description: "\u0645\u0643\u064A\u0641\u0627\u062A \u0645\u0627\u0621 \u0643\u0631\u062A\u064A\u0646 \u0623\u0635\u0644\u064A\u0629 \u0648\u0645\u0648\u0641\u0631\u0629 \u0644\u0644\u0637\u0627\u0642\u0629 \u0645\u0639 \u0643\u0641\u0627\u0644\u0629 \u0633\u0646\u062A\u064A\u0646 \u0648\u062A\u0631\u0643\u064A\u0628 \u0641\u0648\u0631\u064A.",
    imageUrl: "/assets/images/product_cooking_oil_1792173269992.jpg",
    isVip: true,
    publisherName: "\u0645\u0639\u0631\u0636 \u0627\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0645\u0639\u062A\u0645\u062F",
    ownerToken: "seed-owner-aircon",
    feeSdg: 5e3,
    status: "approved",
    reviewedBy: "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    reviewedAt: new Date(Date.now() - 3 * 3600 * 1e3).toISOString(),
    createdAt: new Date(Date.now() - 4 * 3600 * 1e3).toISOString()
  },
  {
    id: "mkt_ad_car",
    title: "\u0623\u0639\u0644\u0646 \u0639\u0646 \u0645\u0639\u0631\u0636 \u0633\u064A\u0627\u0631\u0627\u062A\u0643 \u0647\u0646\u0627",
    category: "\u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0627\u0644\u0645\u0631\u0643\u0628\u0627\u062A",
    priceSdg: 0,
    location: "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    phone: "0913009060",
    whatsapp: "0913009060",
    description: "\u0643\u0646 \u0645\u0646 \u0623\u0648\u0627\u0626\u0644 \u0627\u0644\u0645\u0639\u0644\u0646\u064A\u0646 \u0641\u064A \u0627\u0644\u0628\u0646\u062F\u0631 \u0648\u0633\u0646\u062F.",
    imageUrl: "/assets/images/albander_hyundai_car_1792184093653.jpg",
    isVip: false,
    publisherName: "\u0645\u0646\u0635\u0629 \u0633\u0646\u062F",
    ownerToken: "seed-owner-cars",
    feeSdg: 0,
    status: "approved",
    reviewedBy: "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    reviewedAt: new Date(Date.now() - 26 * 3600 * 1e3).toISOString(),
    createdAt: new Date(Date.now() - 30 * 3600 * 1e3).toISOString()
  },
  {
    id: "mkt_ad_laptop",
    title: "\u0644\u0627\u0628\u062A\u0648\u0628 \u0648\u0645\u0627\u0643 \u0628\u0648\u0643 \u0645\u0633\u062A\u0639\u0645\u0644 \u0628\u062D\u0627\u0644\u0629 \u0645\u0645\u062A\u0627\u0632\u0629",
    category: "\u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    priceSdg: 85e4,
    location: "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    phone: "0912556677",
    description: "\u0645\u0627\u0643 \u0628\u0648\u0643 \u0628\u0631\u0648 2021\u060C \u0630\u0627\u0643\u0631\u0629 16 \u062C\u064A\u062C\u0627\u060C \u0628\u0637\u0627\u0631\u064A\u0629 \u0623\u0635\u0644\u064A\u0629.",
    imageUrl: "/assets/images/albander_macbook_laptop_1792184108039.jpg",
    isVip: false,
    publisherName: "\u0633\u0627\u0631\u0629 \u062E\u0627\u0644\u062F",
    ownerToken: "seed-owner-laptop",
    feeSdg: 0,
    status: "pending",
    createdAt: new Date(Date.now() - 40 * 60 * 1e3).toISOString()
  }
];
var Database = class {
  constructor() {
    this.tableDefs = [];
    this.ready = null;
    this.dirty = false;
    /** Fallback counters only when no persistent database is configured. */
    this.documentSequences = /* @__PURE__ */ new Map();
    /** Row-level snapshot of what Postgres already holds. */
    this.baseline = /* @__PURE__ */ new Map();
    /** آخر مرة قُرئت الجداول من القاعدة (لتفادي قراءة كاملة على كل طلب). */
    this.lastRefreshAt = 0;
    this.data = this.getInitialSeedData();
  }
  /* ------------------------------------------------------------------ */
  /*  Postgres lifecycle                                                */
  /* ------------------------------------------------------------------ */
  /** Create the schema (once per process) and make sure seed data exists. */
  async init() {
    if (!isDbEnabled()) {
      console.warn("[DB] DATABASE_URL not set \u2014 running in memory-only mode. Data will NOT persist.");
      return;
    }
    if (!this.ready) {
      this.ready = (async () => {
        const seed = this.getInitialSeedData();
        this.tableDefs = await ensureSchema(seed);
        await this.ensureRowColumns();
        const loaded = await loadAll(this.tableDefs);
        const hasTenants = (loaded.tenants || []).length > 0;
        if (hasTenants) {
          this.data = { ...this.data, ...loaded };
          const missing = Object.entries(seed).filter(
            ([collection, rows]) => rows.length > 0 && (loaded[collection] || []).length === 0
          );
          for (const [collection, rows] of missing) {
            this.data[collection] = rows;
          }
          if (missing.length > 0) {
            await persistAll(
              this.tableDefs,
              this.data,
              new Set(missing.map(([c]) => c))
            );
            for (const [collection] of missing) {
              loaded[collection] = this.data[collection];
            }
            console.log("[DB] Seeded new collections:", missing.map(([c]) => c).join(", "));
          }
          this.repairSegmentColumns();
          try {
            const prune = this.pruneDemoSeed();
            if (Object.keys(prune.removed).length > 0) console.log("[DB] demo seed removed:", JSON.stringify(prune.removed));
            if (prune.kept.length) console.warn("[DB] demo tenant kept \u2014 has real user activity:", prune.kept.join(","));
          } catch (err) {
            console.warn("[DB] demo prune skipped:", err instanceof Error ? err.message : String(err));
          }
          try {
            this.repairTryRate();
          } catch (err) {
            console.warn("[DB] TRY repair skipped:", err instanceof Error ? err.message : String(err));
          }
          this.captureBaseline();
          console.log("[DB] Loaded from Postgres:", Object.entries(loaded).map(([k, v]) => `${k}=${v.length}`).join(" "));
        } else {
          this.data = seed;
          await persistAll(this.tableDefs, seed);
          console.log("[DB] Empty database \u2014 seeded initial Sanad data.");
        }
      })();
      this.ready.catch((err) => {
        console.error("[DB] Init failed, continuing with in-memory seed:", err.message);
        this.ready = null;
      });
    }
    await this.ready;
  }
  /**
   * إعادة قراءة كل الجداول.
   * ---------------------------------------------------------------------
   * ⚠️ حصة Neon (٥ جيجا نقل شهرياً) كانت تنتهي في منتصف الشهر.
   * السبب: `refresh()` تُنفَّذ في **كل** طلب API، و`loadAll` تقرأ ٤٠ جدولاً
   * كاملة في استعلام واحد. التطبيق يسأل باستمرار (جرس الإشعارات كل ٦٠ ثانية،
   * أسعار الصرف كل ٦٠ ثانية، ...) ⇒ آلاف الطلبات يومياً × حجم القاعدة كاملاً
   * = الجيجابايتات تتآكل بسرعة.
   *
   * الحل: ذاكرة صالحة لثوانٍ بدل قراءة كاملة لكل طلب.
   *  • القراءات (GET) تستخدم الذاكرة إن كان عمرها أقل من `maxAgeMs`.
   *  • الكتابات (POST/PATCH/DELETE) تُجبر القراءة الكاملة — فلا تُحسب فوق
   *    بيانات قديمة، وهذا مسار البيع/المخزون الحسّاس.
   *  • الكتابة على هذه النسخة تُصفّر العمر فوراً (flush) فلا نقرأ ما كتبناه.
   *
   * لو القاعدة خارج نطاق التغطية أو فشلت القراءة، نرمي الخطأ كما كان.
   */
  async refresh(options = {}) {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    const maxAgeMs = options.maxAgeMs ?? 0;
    const fresh = this.lastRefreshAt > 0 && Date.now() - this.lastRefreshAt < maxAgeMs;
    if (!options.force && fresh) {
      return;
    }
    const loaded = await loadAll(this.tableDefs);
    this.data = { ...this.data, ...loaded };
    this.captureBaseline();
    this.lastRefreshAt = Date.now();
  }
  /**
   * إعادة قراءة جدول واحد فقط بدل الأربعين.
   * ---------------------------------------------------------------------
   * شاشة الإشعارات تسأل كل فترة؛ قراءة القاعدة كلها من أجل جدول واحد هي
   * بالضبط ما استهلك حصة Neon. هذه الدالة تقرأ الجدول المطلوب فقط وتدمجه
   * في الذاكرة (بلا فقدان ما في الذاكرة)، ثم تحدّث بصمة هذا الجدول وحده.
   */
  async refreshCollection(collection) {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    const def = this.tableDefs.find((d) => d.collection === collection);
    if (!def) return;
    const loaded = await loadAll([def]);
    const rows = loaded[collection];
    if (Array.isArray(rows)) {
      this.data[collection] = rows;
      const partial = buildBaseline([def], this.data);
      for (const [name, snapshot] of partial) this.baseline.set(name, snapshot);
    }
  }
  /** Remember exactly which rows Postgres already holds. */
  captureBaseline() {
    this.baseline = buildBaseline(
      this.tableDefs,
      this.data
    );
  }
  /** Flush the in-memory snapshot back to Postgres. Serialised by an advisory
   *  lock so concurrent lambdas cannot overwrite each other. */
  async flush(options = {}) {
    const useLock = options.lock !== false;
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    if (!this.dirty) return;
    const release = useLock ? await acquireWriteLock() : async () => {
    };
    try {
      const result = await persistDiff(
        this.tableDefs,
        this.data,
        this.baseline
      );
      this.dirty = false;
      this.lastRefreshAt = Date.now();
      if (result.upserts || result.deletes) {
        const partial = buildBaseline(
          this.tableDefs.filter((d) => result.collections.includes(d.collection)),
          this.data
        );
        for (const [collection, rows] of partial) {
          this.baseline.set(collection, rows);
        }
      }
    } finally {
      await release();
    }
  }
  /**
   * إعادة قراءة جدول الإشعارات من Postgres فقط.
   * ---------------------------------------------------------------------
   * ليه: منع تكرار التنبيهات على قنوات خارجية (تلجرام). مفتاح «أُرسل اليوم»
   * يُكتب في نسخة Vercel التي نفّذت الطلب؛ النسخة التالية كان دماغها فارغاً
   * فترسل نفس التنبيه مرة أخرى. بقراءة الجدول قبل الفحص نضمن أن كل نسخة ترى
   * ما كتبته الأخريات. خفيفة: جدول واحد ومحدود بـ300 صف.
   */
  async reloadNotifications() {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    const def = this.tableDefs.find((d) => d.collection === "notifications");
    if (!def) return;
    try {
      const loaded = await loadAll([def]);
      const rows = loaded.notifications;
      if (Array.isArray(rows) && rows.length > 0) {
        const byId = /* @__PURE__ */ new Map();
        for (const row of rows) byId.set(row.id, row);
        for (const row of this.data.notifications || []) if (!byId.has(row.id)) byId.set(row.id, row);
        this.data.notifications = [...byId.values()].sort(
          (a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "")
        ).slice(0, 300);
      }
    } catch (err) {
      console.warn("[db] reloadNotifications failed:", err?.message);
    }
  }
  /**
   * Atomic document counter. The advisory lock around the whole snapshot flush
   * is not enough for numbering: two instances can read the same max before
   * either flushes. This counter is incremented inside Postgres itself.
   */
  async nextDocumentSequence(key, atLeast) {
    if (!isDbEnabled()) {
      const current = Number(this.documentSequences.get(key) || 0);
      const next = Math.max(current + 1, atLeast);
      this.documentSequences.set(key, next);
      return next;
    }
    await query("CREATE TABLE IF NOT EXISTS sanad_document_sequences (key text PRIMARY KEY, value double precision NOT NULL)");
    const { rows } = await query(
      `INSERT INTO sanad_document_sequences AS seq (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = GREATEST(seq.value + 1, EXCLUDED.value)
       RETURNING value`,
      [key, atLeast]
    );
    return Number(rows[0].value);
  }
  /** Table definition lookup for the atomic POS path. */
  tableDefFor(collection) {
    return this.tableDefs.find((d) => d.collection === collection);
  }
  /**
   * Marks a row as already written by an atomic transaction, so the generic
   * snapshot flush does not overwrite it with a stale in-memory value.
   */
  markRowPersisted(collection, id) {
    const rows = this.data[collection];
    if (!Array.isArray(rows)) return;
    const row = rows.find((r) => String(r?.id) === String(id));
    if (!row) return;
    let map = this.baseline.get(collection);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      this.baseline.set(collection, map);
    }
    map.set(String(id), JSON.stringify(row));
  }
  /** Context handed to the atomic POS helpers. */
  atomicContext() {
    return {
      data: this.data,
      tableDefFor: (c) => this.tableDefFor(c),
      markRowPersisted: (c, id) => this.markRowPersisted(c, id)
    };
  }
  async shutdown() {
    await closePool();
  }
  /* ------------------------------------------------------------------ */
  /*  Market ads (public listings with admin moderation)                 */
  /* ------------------------------------------------------------------ */
  getMarketAds() {
    return this.data.marketAds || [];
  }
  getMarketAd(id) {
    return (this.data.marketAds || []).find((a) => a.id === id);
  }
  /** New ads always enter as `pending` — nothing reaches the market unreviewed. */
  createMarketAd(input) {
    const ad = {
      ...input,
      id: newId("mkt"),
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.marketAds = [ad, ...this.data.marketAds || []];
    this.save();
    return ad;
  }
  reviewMarketAd(id, decision) {
    const ad = this.getMarketAd(id);
    if (!ad) return null;
    ad.status = decision.decision;
    ad.reviewedBy = decision.reviewedBy || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F";
    ad.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (decision.decision === "rejected") {
      ad.rejectionReason = decision.note || "\u0644\u0645 \u064A\u0633\u062A\u0648\u0641 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0634\u0631\u0648\u0637 \u0627\u0644\u0646\u0634\u0631.";
    } else {
      ad.rejectionReason = void 0;
      if (decision.paymentConfirmed) {
        ad.paymentRef = ad.paymentRef || `PAID-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`;
      }
    }
    this.save();
    return ad;
  }
  /**
   * Deletion rules:
   *  - the publisher must present the token issued to their device
   *  - an admin can delete anything
   */
  /**
   * تعديل إعلان يملكه صاحب الجهاز الذي نشره.
   * لا يغيّر الحالة ولا الرسوم — التصحيح فقط (عنوان/صورة/سعر/وصف).
   */
  updateMarketAd(id, auth, patch) {
    const ad = this.getMarketAd(id);
    if (!ad) return { ok: false, reason: "NOT_FOUND" };
    const isOwner = !!auth.ownerToken && ad.ownerToken === auth.ownerToken;
    if (!isOwner) return { ok: false, reason: "FORBIDDEN" };
    Object.assign(ad, patch);
    ad.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.save();
    return { ok: true, ad };
  }
  deleteMarketAd(id, auth) {
    const ad = this.getMarketAd(id);
    if (!ad) return { ok: false, reason: "NOT_FOUND" };
    const isOwner = !!auth.ownerToken && ad.ownerToken === auth.ownerToken;
    if (!isOwner && !auth.admin) {
      return { ok: false, reason: "FORBIDDEN" };
    }
    this.data.marketAds = (this.data.marketAds || []).filter((a) => a.id !== id);
    this.save();
    return { ok: true };
  }
  /* ------------------------------------------------------------------ */
  /*  Store applications (شops asking to join the platform)              */
  /* ------------------------------------------------------------------ */
  getTenantApplications() {
    return this.data.tenantApplications || [];
  }
  getTenantApplication(id) {
    return (this.data.tenantApplications || []).find((a) => a.id === id);
  }
  /** Applications always start as `pending` — the admin decides. */
  createTenantApplication(input) {
    const application = {
      ...input,
      id: newId("tapp"),
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.tenantApplications = [application, ...this.data.tenantApplications || []];
    this.save();
    return application;
  }
  reviewTenantApplication(id, decision) {
    const application = this.getTenantApplication(id);
    if (!application) return null;
    application.status = decision.decision;
    application.reviewedBy = decision.reviewedBy || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F";
    application.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (typeof decision.registrationFeeSdg === "number" && decision.registrationFeeSdg >= 0) {
      application.registrationFeeSdg = decision.registrationFeeSdg;
    }
    if (decision.decision === "rejected") {
      application.rejectionReason = decision.note || "\u0644\u0645 \u064A\u0633\u062A\u0648\u0641 \u0637\u0644\u0628 \u0627\u0644\u0645\u062A\u062C\u0631 \u0634\u0631\u0648\u0637 \u0627\u0644\u0627\u0646\u0636\u0645\u0627\u0645.";
      application.activationCode = void 0;
    } else {
      application.rejectionReason = void 0;
      application.activationCode = decision.activationCode || application.activationCode;
      if (decision.codeSentVia) {
        application.codeSentVia = decision.codeSentVia;
        application.codeSentAt = (/* @__PURE__ */ new Date()).toISOString();
      }
    }
    this.save();
    return application;
  }
  markTenantApplicationCodeSent(id, via) {
    const application = this.getTenantApplication(id);
    if (!application || !application.activationCode) return null;
    application.codeSentVia = via;
    application.codeSentAt = (/* @__PURE__ */ new Date()).toISOString();
    this.save();
    return application;
  }
  deleteTenantApplication(id) {
    const before = (this.data.tenantApplications || []).length;
    this.data.tenantApplications = (this.data.tenantApplications || []).filter((a) => a.id !== id);
    const removed = this.data.tenantApplications.length !== before;
    if (removed) this.save();
    return removed;
  }
  /* ------------------------------------------------------------------ */
  /*  Notifications                                                      */
  /* ------------------------------------------------------------------ */
  getNotifications(filter) {
    const all = this.data.notifications || [];
    const rows = all.filter((n) => n.app === filter.app).filter((n) => {
      if (n.recipientToken) return !!filter.ownerToken && n.recipientToken === filter.ownerToken;
      return true;
    }).filter((n) => {
      if (!n.tenantId) {
        if (filter.tenantId && String(n.id).startsWith("ntf_seed_")) return false;
        return true;
      }
      return !filter.tenantId || n.tenantId === filter.tenantId;
    }).sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
    return filter.limit ? rows.slice(0, filter.limit) : rows;
  }
  /* ---------------- Market auctions ---------------- */
  getMarketAuctions() {
    return this.data.marketAuctions || [];
  }
  createMarketAuction(input) {
    const auction = {
      ...input,
      id: `auc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      /* لا نشر تلقائي: كل مزاد جديد يبدأ «قيد المراجعة» حتى تقرر الإدارة */
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.marketAuctions = [auction, ...this.data.marketAuctions || []];
    this.save();
    return auction;
  }
  placeBid(auctionId, amountSdg, bidder) {
    const list2 = this.data.marketAuctions || [];
    const idx = list2.findIndex((a) => a.id === auctionId);
    if (idx < 0) return null;
    const current = list2[idx];
    const floor = (current.topBidSdg ?? current.startPriceSdg) + current.minIncrementSdg;
    if (amountSdg < floor) return null;
    const updated = {
      ...current,
      topBidSdg: amountSdg,
      topBidder: bidder
    };
    list2[idx] = updated;
    this.data.marketAuctions = list2;
    this.save();
    return updated;
  }
  /** قرار الإدارة على مزاد: نشر أو رفض (مع سبب). */
  reviewMarketAuction(id, decision) {
    const list2 = this.data.marketAuctions || [];
    const idx = list2.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    const updated = {
      ...list2[idx],
      status: decision.decision,
      rejectionReason: decision.decision === "rejected" ? decision.note || "" : void 0,
      reviewedBy: decision.reviewedBy || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
      reviewedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    list2[idx] = updated;
    this.data.marketAuctions = list2;
    this.save();
    return updated;
  }
  /** إغلاق المزادات المنتهية زمنياً — يُنادى عند كل قراءة. */
  closeExpiredAuctions() {
    const list2 = this.data.marketAuctions || [];
    const now = Date.now();
    let n = 0;
    for (const a of list2) {
      if (a.status === "approved" && Date.parse(a.endsAt) < now) {
        a.status = "closed";
        n++;
      }
    }
    if (n) this.save();
    return n;
  }
  deleteMarketAuction(id, ownerToken) {
    const list2 = this.data.marketAuctions || [];
    const target = list2.find((a) => a.id === id);
    if (!target || target.ownerToken !== ownerToken) return false;
    this.data.marketAuctions = list2.filter((a) => a.id !== id);
    this.save();
    return true;
  }
  hasNotificationKey(key) {
    return (this.data.notifications || []).some((n) => n.dedupeKey === key);
  }
  getNotification(id) {
    return (this.data.notifications || []).find((n) => n.id === id);
  }
  getNotificationByDedupeKey(key) {
    return (this.data.notifications || []).find((n) => n.dedupeKey === key);
  }
  createNotification(input) {
    if (input.dedupeKey) {
      const existing = (this.data.notifications || []).find((n) => n.dedupeKey === input.dedupeKey);
      if (existing) return existing;
    }
    const notification = {
      ...input,
      id: newId("ntf"),
      read: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.notifications = [notification, ...this.data.notifications || []].slice(0, 300);
    this.save();
    return notification;
  }
  markNotificationRead(id) {
    const notification = (this.data.notifications || []).find((n) => n.id === id);
    if (!notification) return false;
    notification.read = true;
    this.save();
    return true;
  }
  markAllNotificationsRead(filter) {
    let changed = 0;
    for (const n of this.data.notifications || []) {
      if (n.app !== filter.app || n.read) continue;
      if (n.recipientToken && n.recipientToken !== filter.ownerToken) continue;
      if (filter.tenantId && n.tenantId !== filter.tenantId) continue;
      n.read = true;
      changed++;
    }
    if (changed > 0) this.save();
    return changed;
  }
  deleteNotification(id) {
    const before = (this.data.notifications || []).length;
    this.data.notifications = (this.data.notifications || []).filter((n) => n.id !== id);
    const removed = this.data.notifications.length !== before;
    if (removed) this.save();
    return removed;
  }
  /* Push subscriptions (one row per device per app) */
  savePushSubscription(input) {
    const all = this.data.pushSubscriptions || [];
    const existing = all.find((s) => s.endpoint === input.endpoint && s.app === input.app);
    if (existing) {
      existing.keys = input.keys;
      existing.ownerToken = input.ownerToken;
      existing.tenantId = input.tenantId;
      existing.lastSeenAt = (/* @__PURE__ */ new Date()).toISOString();
      this.save();
      return existing;
    }
    const record = {
      ...input,
      id: newId("push"),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.pushSubscriptions = [record, ...all].slice(0, 500);
    this.save();
    return record;
  }
  getPushSubscriptions(filter) {
    return (this.data.pushSubscriptions || []).filter((s) => {
      if (filter.app && s.app !== filter.app) return false;
      if (filter.ownerToken && s.ownerToken !== filter.ownerToken) return false;
      if (filter.tenantId && s.tenantId !== filter.tenantId) return false;
      return true;
    });
  }
  /** VAPID keys live in the database so every serverless instance uses the same pair. */
  getPushKeys() {
    const row = (this.data.pushKeys || [])[0];
    return row ? { publicKey: row.publicKey, privateKey: row.privateKey } : null;
  }
  savePushKeys(keys) {
    this.data.pushKeys = [
      { id: "push_keys_main", ...keys, createdAt: (/* @__PURE__ */ new Date()).toISOString() }
    ];
    this.save();
  }
  deletePushSubscription(endpoint) {
    const before = (this.data.pushSubscriptions || []).length;
    this.data.pushSubscriptions = (this.data.pushSubscriptions || []).filter(
      (s) => s.endpoint !== endpoint
    );
    const removed = this.data.pushSubscriptions.length !== before;
    if (removed) this.save();
    return removed;
  }
  /* ------------------------------------------------------------------ */
  /*  Market banners                                                     */
  /* ------------------------------------------------------------------ */
  getMarketBanners(onlyActive = false) {
    return (this.data.marketBanners || []).filter((b) => onlyActive ? b.active : true).filter((b) => (b.placement || "stores") === "stores").filter((b) => {
      const sub = b.subscription;
      if (!sub) return true;
      return sub.status === "active" && new Date(sub.endsAt).getTime() > Date.now();
    }).slice().sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }
  createMarketBanner(input) {
    const banner = {
      ...input,
      id: newId("bnr"),
      clicks: 0,
      impressions: 0,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.marketBanners = [...this.data.marketBanners || [], banner];
    this.save();
    return banner;
  }
  updateMarketBanner(id, patch) {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    Object.assign(banner, patch);
    this.save();
    return banner;
  }
  getMarketBanner(id) {
    return (this.data.marketBanners || []).find((b) => b.id === id) || null;
  }
  /** UTC day key — keeps reports stable across serverless instances. */
  dayKey(d = /* @__PURE__ */ new Date()) {
    return d.toISOString().slice(0, 10);
  }
  bumpDaily(banner, field, count = 1) {
    const day = this.dayKey();
    if (!banner.daily) banner.daily = {};
    const row = banner.daily[day] || { i: 0, c: 0 };
    row[field] += count;
    banner.daily[day] = row;
    if (!banner.statsSince) banner.statsSince = day;
  }
  /** Counts one shopper tap. Cheap write — only the counter fields change. */
  trackMarketBannerClick(id) {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.clicks = (banner.clicks || 0) + 1;
    banner.lastClickedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.bumpDaily(banner, "c");
    this.save();
    return banner;
  }
  /** Counts one real on-screen view of a banner. */
  trackMarketBannerImpression(id) {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.impressions = (banner.impressions || 0) + 1;
    banner.lastImpressionAt = (/* @__PURE__ */ new Date()).toISOString();
    this.bumpDaily(banner, "i");
    this.save();
    return banner;
  }
  /** Counts a whole rotation in one write (fewer Neon round-trips). */
  trackMarketBannerImpressions(ids) {
    const wanted = new Set(ids);
    let touched = 0;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const banner of this.data.marketBanners || []) {
      if (!wanted.has(banner.id)) continue;
      banner.impressions = (banner.impressions || 0) + 1;
      banner.lastImpressionAt = now;
      this.bumpDaily(banner, "i");
      touched += 1;
    }
    if (touched) this.save();
    return touched;
  }
  /** Zeroes both counters (a fresh campaign report). */
  resetMarketBannerClicks(id) {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.clicks = 0;
    banner.impressions = 0;
    banner.lastClickedAt = void 0;
    banner.lastImpressionAt = void 0;
    banner.daily = {};
    banner.statsSince = this.dayKey();
    this.save();
    return banner;
  }
  /**
   * Day-by-day performance for one banner, gaps filled with zeros so a report
   * never has holes. `toDay` is inclusive.
   */
  getMarketBannerReport(id, fromDay, toDay) {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    const today = this.dayKey();
    const keys = Object.keys(banner.daily || {}).sort();
    const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
    const to = toDay && DAY.test(toDay) ? toDay : today;
    const from = fromDay && DAY.test(fromDay) ? fromDay : keys[0] || banner.statsSince || to;
    const days = [];
    const cursor = /* @__PURE__ */ new Date(from + "T00:00:00.000Z");
    const end = /* @__PURE__ */ new Date(to + "T00:00:00.000Z");
    for (let guard = 0; cursor <= end && guard < 400; guard++) {
      const key = cursor.toISOString().slice(0, 10);
      const row = (banner.daily || {})[key] || { i: 0, c: 0 };
      days.push({
        date: key,
        impressions: row.i,
        clicks: row.c,
        ctr: row.i ? Number((row.c / row.i * 100).toFixed(1)) : 0
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    const impressions = days.reduce((a, d) => a + d.impressions, 0);
    const clicks = days.reduce((a, d) => a + d.clicks, 0);
    return {
      banner,
      from: days[0] ? days[0].date : from,
      to,
      days,
      totals: {
        impressions,
        clicks,
        ctr: impressions ? Number((clicks / impressions * 100).toFixed(1)) : 0
      }
    };
  }
  /** Banners that belong to one merchant (linked tenant, or a name match as fallback). */
  getMarketBannersForTenant(tenantId) {
    const tenant = this.getTenant(tenantId);
    const names = [tenant?.tradeName, tenant?.name].filter((n) => !!n).map((n) => n.trim());
    return (this.data.marketBanners || []).filter(
      (b) => b.advertiserTenantId === tenantId || !b.advertiserTenantId && !!b.advertiserName && names.includes(b.advertiserName.trim())
    ).slice().sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }
  deleteMarketBanner(id) {
    const before = (this.data.marketBanners || []).length;
    this.data.marketBanners = (this.data.marketBanners || []).filter((b) => b.id !== id);
    const removed = this.data.marketBanners.length !== before;
    if (removed) this.save();
    return removed;
  }
  isDatabaseEnabled() {
    return isDbEnabled();
  }
  tableCount() {
    return this.tableDefs.length;
  }
  /** True when the schema is live and writes are actually reaching Postgres. */
  isPersisting() {
    return isDbEnabled() && this.tableDefs.length > 0 && this.ready !== null;
  }
  getInitialSeedData() {
    return {
      tenants: INITIAL_TENANTS,
      storeSpotPayments: [],
      subscriptionPlans: INITIAL_PLANS,
      subscriptionPayments: INITIAL_PAYMENTS,
      branches: INITIAL_BRANCHES,
      employees: INITIAL_EMPLOYEES,
      products: INITIAL_PRODUCTS,
      branchInventories: INITIAL_INVENTORIES,
      stockMovements: [],
      branchTransfers: INITIAL_TRANSFERS,
      cashierShifts: INITIAL_SHIFTS,
      sales: INITIAL_SALES,
      returns: [],
      customers: INITIAL_CUSTOMERS,
      currencies: INITIAL_CURRENCIES,
      currencyRateHistory: [],
      currencyRatesSnapshot: [],
      currencyRateAlerts: [],
      storefrontOrders: INITIAL_STORE_ORDERS,
      expenses: INITIAL_EXPENSES,
      purchases: INITIAL_PURCHASES,
      auditLogs: INITIAL_AUDIT_LOGS,
      albandarListings: INITIAL_ALBANDAR_LISTINGS,
      productReviews: [],
      albandarShowrooms: INITIAL_ALBANDAR_SHOWROOMS,
      recurringExpenses: INITIAL_RECURRING_EXPENSES,
      promotions: INITIAL_PROMOTIONS,
      kitchenTickets: INITIAL_KITCHEN_TICKETS,
      inventoryAlerts: [],
      inventoryAudits: [],
      marketAds: INITIAL_MARKET_ADS,
      tenantApplications: INITIAL_TENANT_APPLICATIONS,
      notifications: INITIAL_NOTIFICATIONS,
      /*
       * بيانات السداد المعتمدة (يملكها المالك، وتُعدَّل من لوحة الإدارة).
       * كانت الأرقام السابقة (9918234 / 0912000099) تجريبية وتظهر للجميع.
       */
      platformSettings: [
        {
          id: "platform",
          subscriptionBankName: "\u0628\u0646\u0643 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 (\u0628\u0646\u0643\u0643)",
          subscriptionAccountNumber: "2629085",
          subscriptionAccountName: "\u0633\u0646\u062F \u2014 \u062D\u0633\u0627\u0628 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A",
          subscriptionBankName2: "\u0628\u0646\u0643 \u0627\u0644\u0646\u064A\u0644 (\u0633\u0627\u0647\u0644)",
          subscriptionAccountNumber2: "08050072907001",
          subscriptionAccountName2: "\u0633\u0646\u062F \u2014 \u062D\u0633\u0627\u0628 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A",
          subscriptionNotifyPhones: ["+249114537190", "+249913009060", "+24966704757"],
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      ],
      pushSubscriptions: [],
      pushKeys: [],
      ownerApprovals: [],
      marketBanners: INITIAL_MARKET_BANNERS,
      /* جداول جديدة: تُنشأ تلقائياً عند أول تشغيل بعد النشر */
      itemLinks: [],
      supplyOrders: []
    };
  }
  /**
   * إصلاح ذاتي لبيانات الطبقات: أي متجر/طلب عنده accountSegment أو isVip
   * محفوظ داخل __extra (لأن العمود لم يكن موجوداً وقت الكتابة) يُنسخ إلى العمود
   * الصحيح مرة واحدة. يُستدعى عند الإقلاع.
   */
  repairSegmentColumns() {
    const schema = this.data;
    let fixed = 0;
    const carry = (row) => {
      const extra = row?.__extra;
      if (!extra || typeof extra !== "object") return;
      let touched = false;
      for (const key of ["accountSegment", "isVip"]) {
        if (row[key] === void 0 && extra[key] !== void 0) {
          row[key] = extra[key];
          touched = true;
        }
      }
      if (touched) fixed += 1;
    };
    (schema.tenants || []).forEach(carry);
    (schema.tenantApplications || []).forEach(carry);
    (schema.branches || []).forEach(carry);
    if (fixed > 0) console.log("[DB] repaired segment columns on rows:", fixed);
    return fixed;
  }
  /**
   * تنظيف بذرة العرض التجريبي من قاعدة حقيقية.
   * -------------------------------------------------------------------------
   * المشكلة: `getInitialSeedData` تزرع متجراً كاملاً للعرض
   * («شركة الرواد للتجارة والمحاصيل») مع ٩ أصناف وفروع وموظفين ومبيعات
   * وأرصدة مخزون. كانت مقصودة كعيّنة تطوير، لكنها اليوم تظهر في
   * **السوق العام** إلى جانب متاجر حقيقية، بمدينة الخرطوم وهاتف
   * 0912345678 ورقم حساب بنكك 2498765. الزائر يراها متجراً يعمل، ويضغط
   * «اتصل» على رقم ليس لأحد، وقد يحوّل مالاً إلى حساب لا يخصّ تاجراً.
   *
   * لماذا الحذف لا الإخفاء: الإخفاء يترك الصفوف في التصدير والنسخ
   * الاحتياطي والتقارير. نحن لا نحتاج «متجراً مخفياً» — نحتاج ألا يوجد.
   *
   * الأمان: نتعامل مع البذرة **بمعرّفاتها المعروفة حصراً**، ولا نلمس أي
   * صف أنشأه مستخدم. ولو كان للمعرّف صفوف تابعة أُنشئت لاحقاً (مبيعات،
   * طلبات) نترك كل شيء ونكتفي بالتنبيه — الحذف الجزئي أخطر من الإبقاء.
   */
  pruneDemoSeed() {
    const schema = this.data;
    const removed = {};
    const kept = [];
    const DEMO_TENANTS = ["tenant_alrowad"];
    const alive = DEMO_TENANTS.filter((id) => (schema.tenants || []).some((t) => t.id === id));
    if (alive.length === 0) return { removed, kept };
    const userActivity = (schema.storefrontOrders || []).filter((o) => alive.includes(o.tenantId)).length + (schema.marketAds || []).filter((a) => typeof a.ownerToken === "string" && alive.some((id) => a.ownerToken === `tenant:${id}`)).length + (schema.subscriptionPayments || []).filter((p) => alive.includes(p.tenantId)).length + (schema.tenantApplications || []).filter((a) => alive.includes(a.tenantId)).length;
    if (userActivity > 0) {
      kept.push(...alive);
      return { removed, kept };
    }
    const drop = (table, pred) => {
      const rows = schema[table];
      if (!Array.isArray(rows)) return;
      const before = rows.length;
      schema[table] = rows.filter((row) => !pred(row));
      const n = before - schema[table].length;
      if (n > 0) removed[table] = (removed[table] || 0) + n;
    };
    const isDemoTenant = (id) => alive.includes(id);
    drop("sales", (r) => isDemoTenant(r.tenantId));
    drop("returns", (r) => isDemoTenant(r.tenantId));
    drop("stockMovements", (r) => isDemoTenant(r.tenantId));
    drop("branchInventories", (r) => isDemoTenant(r.tenantId));
    drop("inventoryAudits", (r) => isDemoTenant(r.tenantId));
    drop("inventoryAlerts", (r) => isDemoTenant(r.tenantId));
    drop("branchTransfers", (r) => isDemoTenant(r.tenantId));
    drop("cashierShifts", (r) => isDemoTenant(r.tenantId));
    drop("employees", (r) => isDemoTenant(r.tenantId));
    drop("branches", (r) => isDemoTenant(r.tenantId));
    drop("products", (r) => isDemoTenant(r.tenantId));
    drop("customers", (r) => isDemoTenant(r.tenantId));
    drop("expenses", (r) => isDemoTenant(r.tenantId));
    drop("purchases", (r) => isDemoTenant(r.tenantId));
    drop("recurringExpenses", (r) => isDemoTenant(r.tenantId));
    drop("promotions", (r) => isDemoTenant(r.tenantId));
    drop("kitchenTickets", (r) => isDemoTenant(r.tenantId));
    drop("productReviews", (r) => isDemoTenant(r.tenantId));
    drop("subscriptionPayments", (r) => isDemoTenant(r.tenantId));
    drop("storefrontOrders", (r) => isDemoTenant(r.tenantId));
    drop("tenants", (r) => isDemoTenant(r.id));
    const demoIds = (prefixes) => (r) => prefixes.some((p) => String(r.id || "").startsWith(p));
    drop("albandarListings", (r) => String(r.id || "").startsWith("lst_") || String(r.id || "").startsWith("listing_"));
    drop("albandarShowrooms", (r) => String(r.id || "").startsWith("showroom_"));
    drop("marketAds", demoIds(["ad_"]));
    drop("tenantApplications", (r) => !r.tenantId || isDemoTenant(r.tenantId));
    drop("notifications", (r) => isDemoTenant(r.tenantId));
    drop("auditLogs", (r) => isDemoTenant(r.tenantId));
    drop("marketBanners", (r) => String(r.id || "").startsWith("banner_"));
    if (Object.keys(removed).length > 0) {
      this.save();
      console.log("[DB] demo seed pruned:", JSON.stringify(removed));
    }
    return { removed, kept };
  }
  /** Mark the snapshot as changed; the request pipeline flushes it. */
  save(_data) {
    this.dirty = true;
  }
  // Get raw schema (safe reference copy)
  getSchema() {
    return this.data;
  }
  commit() {
    this.save();
  }
  /**
   * إضافة أي عمود جديد في الجداول القائمة.
   * ليه: الجداول تُنشأ مرة واحدة عند أول تشغيل، فأي حقل جديد (مثل accountSegment)
   * لم يكن يُنشأ كعمود ⇒ يُحفظ في JSON لكنه يرجع فارغاً من الصفوف الجديدة
   * (INSERT لا يذكر العمود) ⇒ تضيع بيانات الطبقات على الإنتاج.
   * نفحص information_schema ونضيف الناقص فقط. خفيفة ومرة واحدة لكل نسخة.
   */
  async ensureRowColumns() {
    if (!isDbEnabled() || this.tableDefs.length === 0) return [];
    const added = [];
    try {
      const wanted = this.tableDefs.flatMap(
        (def) => Object.entries(def.columns).map(([column, type]) => ({ table: def.table, column, type }))
      );
      const { rows } = await query(
        `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`
      );
      const existing = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
      for (const col of wanted) {
        if (existing.has(`${col.table}.${col.column}`)) continue;
        try {
          await query(`ALTER TABLE "${col.table}" ADD COLUMN IF NOT EXISTS "${col.column}" ${col.type}`);
          added.push(`${col.table}.${col.column}`);
        } catch (err) {
          console.warn("[DB] column add failed:", col.table, col.column, err.message);
        }
      }
    } catch (err) {
      console.warn("[DB] ensureRowColumns failed:", err.message);
    }
    if (added.length > 0) console.log("[DB] Added missing columns:", added.join(", "));
    return added;
  }
  /* ------------------------------------------------------------------ */
  /*  Parallel-market currency rates                                     */
  /* ------------------------------------------------------------------ */
  getRatesSnapshot() {
    const row = (this.data.currencyRatesSnapshot || [])[0];
    return row || null;
  }
  /** Alert bookkeeping: one entry per currency per day. */
  getRateAlertLog() {
    return this.data.currencyRateAlerts || [];
  }
  markRateAlerted(code, percent, rate, meta = {}) {
    const data = this.data;
    if (!Array.isArray(data.currencyRateAlerts)) data.currencyRateAlerts = [];
    const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    data.currencyRateAlerts = [
      {
        id: `${code}_${day}`,
        code,
        day,
        percent,
        rate,
        previous: meta.previous,
        source: meta.source,
        at: (/* @__PURE__ */ new Date()).toISOString()
      },
      ...data.currencyRateAlerts.filter((a) => !(a.code === code && a.day === day))
    ].slice(0, 200);
    this.commit();
  }
  saveRatesSnapshot(snapshot) {
    this.data.currencyRatesSnapshot = [{ id: "latest", ...snapshot }];
    this.commit();
  }
  /**
   * Applies a fresh parallel-market snapshot to every configured currency.
   * The parallel number becomes the trading rate; the bank number is kept
   * alongside it for display. History rows are written so the audit trail
   * still shows who/what moved the rate.
   */
  /**
   * تصحيح الليرة التركية: الصيغة الصحيحة `TRY لكل دولار` (أي 1 USD = 42 TRY).
   * الخطأ الذي وقع: القيمة كانت تُقرأ كـ«ليرات لكل دولار» ثم تُخزَّن مقلوبة،
   * فصارت 295 ج.س لليرة (الدولار 12400) — أي حوالي 7 أضعاف سعرها الحقيقي،
   * والرقم الثابت 42 نفسه بائت (اليوم ≈ 42–44 ليرة للدولار في السوق).
   *
   * الآن: نشتق من **السوق الموازي الحقيقي** إن توفّر، وإلا من معامل بيئي،
   * ونضيف شارة «مشتق» مع ملاحظة المصدر حتى لا يُظن رقماً حياً.
   */
  repairTryRate(tryPerUsd = Number(process.env.TRY_PER_USD || 0)) {
    const currencies = this.data.currencies || [];
    const usd = currencies.find((c) => c.code === "USD");
    const lira = currencies.find((c) => c.code === "TRY");
    if (!usd || !lira || lira.isBase) return false;
    const usdRate = Number(usd.rateToSdg);
    let perUsd = Number(tryPerUsd);
    if (!Number.isFinite(usdRate) || usdRate <= 0 || !Number.isFinite(perUsd) || perUsd <= 1) return false;
    const snapshotTry = this.data.currencyRatesSnapshot?.[0]?.rates?.find(
      (r) => r.code === "TRY"
    );
    if (!(perUsd > 1) && snapshotTry) {
      const usdLive = Number(
        (this.data.currencyRatesSnapshot?.[0]?.rates || []).find((r) => r.code === "USD")?.parallel || 0
      );
      const tryLive = Number(snapshotTry.parallel || snapshotTry.sell || 0);
      if (usdLive > 0 && tryLive > 0) perUsd = Math.round(usdLive / tryLive * 100) / 100;
    }
    if (!(perUsd > 1)) return false;
    const target = Math.round(usdRate / perUsd * 100) / 100;
    const current = Number(lira.rateToSdg);
    const drift = current > 0 ? Math.abs(current - target) / target : 1;
    if (drift < 0.05) return false;
    lira.rateToSdg = target;
    lira.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
    lira.rateSource = "derived";
    lira.rateNote = `\u0645\u0634\u062A\u0642 \u0645\u0646 \u0627\u0644\u062F\u0648\u0644\u0627\u0631 (1 USD = ${perUsd} TRY) \u2014 \u0627\u0644\u0645\u0635\u062F\u0631 \u0644\u0627 \u064A\u0646\u0634\u0631 \u0627\u0644\u0644\u064A\u0631\u0629`;
    this.save();
    console.log(`[DB] TRY rate repaired: ${current} \u2192 ${target} (USD ${usdRate} \xF7 ${perUsd})`);
    return true;
  }
  applyLiveRates(snapshot, actorName = "\u062A\u062D\u062F\u064A\u062B \u062A\u0644\u0642\u0627\u0626\u064A \u2014 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A") {
    let updated = 0;
    const skipped = [];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const currency of this.data.currencies) {
      if (currency.isBase) continue;
      const live = snapshot.rates.find((r) => r.code === currency.code);
      if (!live) {
        skipped.push(currency.code);
        continue;
      }
      const trading = live.parallel ?? live.official;
      if (!trading || trading <= 0) {
        skipped.push(currency.code);
        continue;
      }
      const oldRate = currency.rateToSdg;
      const previousParallel = currency.parallelRate;
      const movePercent = previousParallel && previousParallel > 0 ? Number(((trading - previousParallel) / previousParallel * 100).toFixed(2)) : 0;
      currency.rateToSdg = Math.round(trading * 100) / 100;
      currency.lastMovePercent = movePercent;
      if (live.official) currency.officialRate = live.official;
      if (live.parallel) currency.parallelRate = live.parallel;
      currency.rateSource = "parallel";
      currency.lastUpdated = now;
      if (oldRate !== currency.rateToSdg) {
        this.data.currencyRateHistory.unshift({
          id: newId("crh"),
          tenantId: "platform",
          currencyCode: currency.code,
          oldRate,
          newRate: currency.rateToSdg,
          updatedBy: actorName,
          timestamp: now
        });
        updated += 1;
      }
    }
    const stored = (this.data.currencyRatesSnapshot || [])[0];
    const storedAt = stored?.fetchedAt ? Date.parse(stored.fetchedAt) : 0;
    const incomingAt = snapshot.fetchedAt ? Date.parse(snapshot.fetchedAt) : Date.now();
    if (storedAt && Number.isFinite(storedAt) && incomingAt < storedAt) {
      return { updated: 0, skipped: ["STALE_SNAPSHOT"] };
    }
    this.data.currencyRatesSnapshot = [{ id: "latest", ...snapshot }];
    this.commit();
    return { updated, skipped };
  }
  // Tenant helper
  getTenant(tenantId) {
    return this.data.tenants.find((t) => t.id === tenantId);
  }
  getTenantBySlug(slug) {
    return this.data.tenants.find((t) => t.slug === slug);
  }
  findTenantByMerchantCodeHash(hash) {
    if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return void 0;
    return this.data.tenants.find((t) => t.merchantCodeHash === hash);
  }
  /**
   * يخزّن بصمة الكود (للدخول) + بادئته (١٦ خانة) لمطابقة الأكواد المقتطعة.
   * البادئة ليست سراً: ١٦ من ٤٤ خانة لا تكفي لتخمين الكود، لكنها تنقذ التاجر
   * الذي ينسخ نصف الكود لأن الحقل يعرض ٢٤ حرفاً فقط.
   */
  setMerchantCode(tenantId, hash, issuedBy, plainCode) {
    const tenant = this.getTenant(tenantId);
    if (!tenant) return null;
    if (!/^[0-9a-f]{64}$/.test(hash)) return null;
    tenant.merchantCodeHash = hash;
    tenant.merchantCodeIssuedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (issuedBy) tenant.merchantCodeIssuedBy = issuedBy;
    if (plainCode) {
      const compact = String(plainCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
      tenant.merchantCodePrefix = compact.slice(0, 16);
      tenant.merchantCodeDisplay = compact;
    } else {
      delete tenant.merchantCodePrefix;
      delete tenant.merchantCodeDisplay;
    }
    this.save();
    return tenant;
  }
  clearMerchantCode(tenantId) {
    const tenant = this.getTenant(tenantId);
    if (!tenant) return false;
    delete tenant.merchantCodeHash;
    delete tenant.merchantCodeIssuedAt;
    delete tenant.merchantCodeIssuedBy;
    delete tenant.merchantCodeDisplay;
    this.save();
    return true;
  }
  // Branch helper
  getBranches(tenantId) {
    return this.data.branches.filter((b) => b.tenantId === tenantId);
  }
  // Products helper
  getProducts(tenantId) {
    return this.data.products.filter((p) => p.tenantId === tenantId);
  }
  // Inventory helper
  getInventory(tenantId, branchId) {
    return this.data.branchInventories.filter((inv) => inv.tenantId === tenantId && (!branchId || inv.branchId === branchId)).map((inv) => {
      const product = this.data.products.find((p) => p.id === inv.productId);
      const branch = this.data.branches.find((b) => b.id === inv.branchId);
      return {
        ...inv,
        product,
        branch
      };
    });
  }
  // Get stock for a specific branch and product
  getProductStock(tenantId, branchId, productId) {
    const inv = this.data.branchInventories.find(
      (i) => i.tenantId === tenantId && i.branchId === branchId && i.productId === productId
    );
    return inv ? inv.quantity : 0;
  }
  // Adjust stock atomically with reason and movement logging
  adjustStock(params) {
    let inv = this.data.branchInventories.find(
      (i) => i.tenantId === params.tenantId && i.branchId === params.branchId && i.productId === params.productId
    );
    const product = this.data.products.find((p) => p.id === params.productId && p.tenantId === params.tenantId);
    const tenant = this.getTenant(params.tenantId);
    const currentQty = inv ? inv.quantity : 0;
    const newQty = currentQty + params.delta;
    const negativeAllowed = params.allowNegative ?? Boolean(tenant?.settings?.allowNegativeStock);
    if (newQty < 0 && !negativeAllowed) {
      return {
        success: false,
        newBalance: currentQty,
        error: `\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0645\u062A\u0627\u062D \u063A\u064A\u0631 \u0643\u0627\u0641\u064D (${currentQty}) \u0648\u0644\u0627 \u064A\u0645\u0643\u0646 \u062E\u0635\u0645 \u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 \u062F\u0648\u0646 \u0631\u0635\u064A\u062F \u0633\u0627\u0644\u0628.`
      };
    }
    if (!inv) {
      inv = {
        id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tenantId: params.tenantId,
        branchId: params.branchId,
        productId: params.productId,
        quantity: newQty,
        minAlertQuantity: product ? product.minStockAlert : 5,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
      this.data.branchInventories.push(inv);
    } else {
      inv.quantity = newQty;
      inv.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
    }
    const movement = {
      id: `mov_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tenantId: params.tenantId,
      branchId: params.branchId,
      productId: params.productId,
      productName: product?.name || "\u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641",
      type: params.type,
      quantityDelta: params.delta,
      balanceAfter: newQty,
      costPerUnitSdg: product?.purchaseCost || 0,
      totalValueSdg: Math.abs(params.delta) * (product?.purchaseCost || 0),
      referenceId: params.referenceId,
      actorName: params.actorName,
      reason: params.reason,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.stockMovements.unshift(movement);
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    const threshold = product ? product.minimumStock !== void 0 ? product.minimumStock : product.minStockAlert : 5;
    const branch = this.data.branches.find((b) => b.id === params.branchId);
    const branchName = branch ? branch.name : "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A";
    if (newQty <= threshold) {
      const existingAlert = this.data.inventoryAlerts.find(
        (a) => a.tenantId === params.tenantId && a.branchId === params.branchId && a.productId === params.productId && a.status !== "dismissed"
      );
      if (existingAlert) {
        existingAlert.currentQuantity = newQty;
        existingAlert.severity = newQty === 0 ? "critical" : "warning";
        existingAlert.status = "unread";
      } else {
        this.data.inventoryAlerts.unshift({
          id: `alt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          tenantId: params.tenantId,
          branchId: params.branchId,
          branchName,
          productId: params.productId,
          productName: product?.name || "\u0645\u0646\u062A\u062C",
          sku: product?.sku || "",
          currentQuantity: newQty,
          reorderPoint: threshold,
          severity: newQty === 0 ? "critical" : "warning",
          status: "unread",
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        });
      }
    } else {
      this.data.inventoryAlerts = this.data.inventoryAlerts.filter(
        (a) => !(a.tenantId === params.tenantId && a.branchId === params.branchId && a.productId === params.productId)
      );
    }
    this.commit();
    return { success: true, newBalance: newQty };
  }
  // Audit logging helper
  logAudit(entry) {
    const log = {
      ...entry,
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.auditLogs.unshift(log);
    this.commit();
    return log;
  }
  // Albandar Marketplace Helpers
  getAlbandarListings() {
    return this.data.albandarListings || [];
  }
  addAlbandarListing(listing) {
    if (!this.data.albandarListings) {
      this.data.albandarListings = [];
    }
    this.data.albandarListings.unshift(listing);
    this.commit();
    return listing;
  }
  getAlbandarShowrooms() {
    return this.data.albandarShowrooms || [];
  }
  // Customer Management & Loyalty Points
  getCustomers(tenantId, search) {
    let list2 = (this.data.customers || []).filter((c) => c.tenantId === tenantId);
    if (search) {
      const q2 = search.trim().toLowerCase();
      list2 = list2.filter(
        (c) => c.name.toLowerCase().includes(q2) || c.phone.includes(q2) || c.taxNumber && c.taxNumber.includes(q2)
      );
    }
    return list2;
  }
  getCustomer(tenantId, id) {
    return (this.data.customers || []).find((c) => c.id === id && c.tenantId === tenantId);
  }
  addCustomer(customer) {
    if (!this.data.customers) this.data.customers = [];
    this.data.customers.unshift(customer);
    this.commit();
    return customer;
  }
  updateCustomer(tenantId, id, updates) {
    if (!this.data.customers) this.data.customers = [];
    const idx = this.data.customers.findIndex((c) => c.id === id && c.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.customers[idx] = { ...this.data.customers[idx], ...updates };
    this.commit();
    return this.data.customers[idx];
  }
  recordCustomerSale(tenantId, customerId, saleGrandTotalSdg) {
    if (!this.data.customers) this.data.customers = [];
    const cust = this.data.customers.find((c) => c.id === customerId && c.tenantId === tenantId);
    if (cust) {
      const tenant = this.getTenant(tenantId);
      const rate = tenant?.settings?.loyaltyRateSdgPerPoint || 1e3;
      const earnedPoints = Math.max(1, Math.floor(saleGrandTotalSdg / rate));
      cust.loyaltyPoints = (cust.loyaltyPoints || 0) + earnedPoints;
      cust.totalPurchasesSdg = (cust.totalPurchasesSdg || 0) + saleGrandTotalSdg;
      cust.invoicesCount = (cust.invoicesCount || 0) + 1;
      cust.lastPurchaseAt = (/* @__PURE__ */ new Date()).toISOString();
      this.commit();
      return { cust, earnedPoints };
    }
    return null;
  }
  // ==========================================
  // Recurring Expenses (المصروفات الدورية)
  // ==========================================
  getRecurringExpenses(tenantId, branchId) {
    let list2 = (this.data.recurringExpenses || []).filter((r) => r.tenantId === tenantId);
    if (branchId) {
      list2 = list2.filter((r) => r.branchId === branchId);
    }
    return list2;
  }
  addRecurringExpense(item) {
    if (!this.data.recurringExpenses) this.data.recurringExpenses = [];
    this.data.recurringExpenses.unshift(item);
    this.commit();
    return item;
  }
  updateRecurringExpense(tenantId, id, updates) {
    if (!this.data.recurringExpenses) this.data.recurringExpenses = [];
    const idx = this.data.recurringExpenses.findIndex((r) => r.id === id && r.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.recurringExpenses[idx] = { ...this.data.recurringExpenses[idx], ...updates };
    this.commit();
    return this.data.recurringExpenses[idx];
  }
  deleteRecurringExpense(tenantId, id) {
    if (!this.data.recurringExpenses) return false;
    const initialLen = this.data.recurringExpenses.length;
    this.data.recurringExpenses = this.data.recurringExpenses.filter(
      (r) => !(r.id === id && r.tenantId === tenantId)
    );
    if (this.data.recurringExpenses.length !== initialLen) {
      this.commit();
      return true;
    }
    return false;
  }
  postRecurringExpenseNow(tenantId, id, actorName = "\u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u0622\u0644\u064A") {
    const rec = (this.data.recurringExpenses || []).find((r) => r.id === id && r.tenantId === tenantId);
    if (!rec) return null;
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const newExpense = {
      id: `exp_rec_${Date.now()}`,
      tenantId: rec.tenantId,
      branchId: rec.branchId,
      branchName: rec.branchName,
      category: rec.category,
      amountSdg: rec.amountSdg,
      description: `[\u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A \u0645\u062C\u062F\u0648\u0644]: ${rec.title}`,
      paidBy: actorName,
      receiptNumber: `REC-${Date.now().toString().slice(-6)}`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (!this.data.expenses) this.data.expenses = [];
    this.data.expenses.unshift(newExpense);
    const currDue = new Date(rec.nextDueDate);
    if (rec.frequency === "weekly") {
      currDue.setDate(currDue.getDate() + 7);
    } else if (rec.frequency === "yearly") {
      currDue.setFullYear(currDue.getFullYear() + 1);
    } else {
      currDue.setMonth(currDue.getMonth() + 1);
    }
    rec.lastPostedDate = todayStr;
    rec.nextDueDate = currDue.toISOString().split("T")[0];
    this.commit();
    return { expense: newExpense, recurring: rec };
  }
  // ==========================================
  // Promotions Management (العروض الترويجية)
  // ==========================================
  getPromotions(tenantId) {
    return (this.data.promotions || []).filter((p) => p.tenantId === tenantId);
  }
  addPromotion(promo) {
    if (!this.data.promotions) this.data.promotions = [];
    this.data.promotions.unshift(promo);
    this.commit();
    return promo;
  }
  updatePromotion(tenantId, id, updates) {
    if (!this.data.promotions) this.data.promotions = [];
    const idx = this.data.promotions.findIndex((p) => p.id === id && p.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.promotions[idx] = { ...this.data.promotions[idx], ...updates };
    this.commit();
    return this.data.promotions[idx];
  }
  deletePromotion(tenantId, id) {
    if (!this.data.promotions) return false;
    const initialLen = this.data.promotions.length;
    this.data.promotions = this.data.promotions.filter((p) => !(p.id === id && p.tenantId === tenantId));
    if (this.data.promotions.length !== initialLen) {
      this.commit();
      return true;
    }
    return false;
  }
  // ==========================================
  // Kitchen Display System (KDS)
  // ==========================================
  getKitchenTickets(tenantId, branchId, status) {
    let list2 = (this.data.kitchenTickets || []).filter((t) => t.tenantId === tenantId);
    if (branchId) {
      list2 = list2.filter((t) => t.branchId === branchId);
    }
    if (status && status !== "all") {
      list2 = list2.filter((t) => t.status === status);
    }
    return list2;
  }
  updateKitchenTicketStatus(ticketId, status) {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    const ticket = this.data.kitchenTickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    ticket.status = status;
    ticket.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (status === "completed" || status === "ready") {
      ticket.items.forEach((it) => {
        it.status = status;
      });
    }
    this.commit();
    return ticket;
  }
  updateKitchenItemStatus(ticketId, itemId, status) {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    const ticket = this.data.kitchenTickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    const it = ticket.items.find((i) => i.id === itemId);
    if (it) {
      it.status = status;
      ticket.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      if (ticket.items.every((i) => i.status === "completed")) {
        ticket.status = "completed";
      } else if (ticket.items.every((i) => i.status === "ready" || i.status === "completed")) {
        ticket.status = "ready";
      } else if (ticket.items.some((i) => i.status === "preparing")) {
        ticket.status = "preparing";
      }
      this.commit();
    }
    return ticket;
  }
  createKitchenTicket(ticket) {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    this.data.kitchenTickets.unshift(ticket);
    this.commit();
    return ticket;
  }
  // ==========================================
  // Inventory Alerts (نظام تنبيهات حد إعادة الطلب)
  // ==========================================
  getInventoryAlerts(tenantId, branchId) {
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    this.syncInventoryAlerts(tenantId);
    return this.data.inventoryAlerts.filter(
      (a) => a.tenantId === tenantId && (!branchId || a.branchId === branchId)
    );
  }
  dismissInventoryAlert(tenantId, alertId) {
    if (!this.data.inventoryAlerts) return false;
    const alert = this.data.inventoryAlerts.find((a) => a.tenantId === tenantId && a.id === alertId);
    if (alert) {
      alert.status = "dismissed";
      this.commit();
      return true;
    }
    return false;
  }
  markInventoryAlertRead(tenantId, alertId) {
    if (!this.data.inventoryAlerts) return false;
    const alert = this.data.inventoryAlerts.find((a) => a.tenantId === tenantId && a.id === alertId);
    if (alert && alert.status === "unread") {
      alert.status = "read";
      this.commit();
      return true;
    }
    return false;
  }
  syncInventoryAlerts(tenantId) {
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    const tenantProducts = this.getProducts(tenantId).filter((p) => p.isActive !== false);
    const tenantBranches = this.getBranches(tenantId);
    for (const br of tenantBranches) {
      for (const prod of tenantProducts) {
        const threshold = prod.minimumStock !== void 0 ? prod.minimumStock : prod.minStockAlert || 5;
        const inv = this.data.branchInventories.find(
          (i) => i.tenantId === tenantId && i.branchId === br.id && i.productId === prod.id
        );
        const currentQty = inv ? inv.quantity : 0;
        if (currentQty <= threshold) {
          const existing = this.data.inventoryAlerts.find(
            (a) => a.tenantId === tenantId && a.branchId === br.id && a.productId === prod.id && a.status !== "dismissed"
          );
          if (existing) {
            existing.currentQuantity = currentQty;
            existing.severity = currentQty === 0 ? "critical" : "warning";
          } else {
            this.data.inventoryAlerts.unshift({
              id: `alt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              tenantId,
              branchId: br.id,
              branchName: br.name,
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              currentQuantity: currentQty,
              reorderPoint: threshold,
              severity: currentQty === 0 ? "critical" : "warning",
              status: "unread",
              createdAt: (/* @__PURE__ */ new Date()).toISOString()
            });
          }
        } else {
          this.data.inventoryAlerts = this.data.inventoryAlerts.filter(
            (a) => !(a.tenantId === tenantId && a.branchId === br.id && a.productId === prod.id)
          );
        }
      }
    }
    this.commit();
    return this.data.inventoryAlerts.filter((a) => a.tenantId === tenantId);
  }
  // ==========================================
  // CSV Products & Inventory Bulk Import (استيراد المنتجات والمخزون)
  // ==========================================
  importProductsCsv(params) {
    const importedProducts = [];
    const errors = [];
    for (let i = 0; i < params.items.length; i++) {
      const item = params.items[i];
      if (!item.name || !item.name.trim()) {
        errors.push(`\u0627\u0644\u0633\u0637\u0631 ${i + 1}: \u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u062A\u062C \u0645\u0641\u0642\u0648\u062F.`);
        continue;
      }
      const price = Number(item.sellingPriceSdg);
      if (isNaN(price) || price <= 0) {
        errors.push(`\u0627\u0644\u0633\u0637\u0631 ${i + 1} (${item.name}): \u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.`);
        continue;
      }
      const newProd = {
        id: `prod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tenantId: params.tenantId,
        name: item.name.trim(),
        sku: item.sku && item.sku.trim() ? item.sku.trim() : `SKU-${Date.now().toString().slice(-5)}${i}`,
        barcode: item.barcode && item.barcode.trim() ? item.barcode.trim() : Math.floor(1e11 + Math.random() * 9e11).toString(),
        category: item.category && item.category.trim() ? item.category.trim() : "\u0639\u0627\u0645",
        unit: item.unit && item.unit.trim() ? item.unit.trim() : "\u062D\u0628\u0629",
        purchaseCost: Number(item.purchaseCost) || 0,
        costCurrency: item.costCurrency || "SDG",
        sellingPriceSdg: price,
        minStockAlert: Number(item.minStockAlert) || 5,
        minimumStock: Number(item.minStockAlert) || 5,
        isActive: true,
        isTaxExempt: Boolean(item.isTaxExempt),
        customTaxRate: item.customTaxRate !== void 0 && item.customTaxRate !== null ? Number(item.customTaxRate) : void 0,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      this.data.products.push(newProd);
      importedProducts.push(newProd);
      const initStock = Number(item.initialStock);
      if (!isNaN(initStock) && initStock > 0 && params.branchId) {
        this.adjustStock({
          tenantId: params.tenantId,
          branchId: params.branchId,
          productId: newProd.id,
          delta: initStock,
          type: "purchase_receive",
          reason: "\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0631\u0635\u064A\u062F \u0645\u062E\u0632\u0648\u0646 \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0645\u0646 \u0645\u0644\u0641 CSV",
          actorName: params.actorName
        });
      }
    }
    if (importedProducts.length > 0) {
      this.syncInventoryAlerts(params.tenantId);
      this.commit();
      this.logAudit({
        tenantId: params.tenantId,
        actorId: "system",
        actorName: params.actorName,
        action: "IMPORT_CSV_PRODUCTS",
        entity: "Product",
        entityId: `batch_${Date.now()}`,
        details: `\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u062C\u0645\u0627\u0639\u064A \u0644\u0640 (${importedProducts.length}) \u0645\u0646\u062A\u062C \u0645\u0639 \u0623\u0631\u0635\u062F\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0639\u0628\u0631 \u0645\u0644\u0641 CSV`
      });
    }
    return {
      success: importedProducts.length > 0,
      importedCount: importedProducts.length,
      errors,
      products: importedProducts
    };
  }
  // ==========================================
  // Smart Inventory Audit System (تدقيق وجرد المخزون الذكي)
  // ==========================================
  getInventoryAudits(tenantId, branchId) {
    let audits = (this.data.inventoryAudits || []).filter((a) => a.tenantId === tenantId);
    if (branchId) {
      audits = audits.filter((a) => a.branchId === branchId);
    }
    return audits.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  getInventoryAudit(tenantId, auditId) {
    return (this.data.inventoryAudits || []).find(
      (a) => a.tenantId === tenantId && a.id === auditId
    );
  }
  createInventoryAudit(params) {
    const branch = this.data.branches.find((b) => b.id === params.branchId && b.tenantId === params.tenantId);
    const branchName = branch ? branch.name : "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A";
    let prods = this.data.products.filter((p) => p.tenantId === params.tenantId && p.isActive !== false);
    if (params.scope === "category" && params.categoryFilter && params.categoryFilter !== "\u0627\u0644\u0643\u0644") {
      prods = prods.filter((p) => p.category === params.categoryFilter);
    }
    const items = prods.map((prod) => {
      const stock = this.getProductStock(params.tenantId, params.branchId, prod.id);
      return {
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        barcode: prod.barcode || "",
        category: prod.category || "\u0639\u0627\u0645",
        unit: prod.unit || "\u062D\u0628\u0629",
        costPrice: prod.purchaseCost || 0,
        sellingPrice: prod.sellingPriceSdg || 0,
        systemQuantity: stock,
        actualQuantity: 0,
        difference: 0 - stock,
        differenceCostValue: (0 - stock) * (prod.purchaseCost || 0),
        status: "uncounted",
        notes: ""
      };
    });
    const now = /* @__PURE__ */ new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const seq = (this.data.inventoryAudits?.length || 0) + 1;
    const auditNumber = `AUD-${dateStr}-${String(seq).padStart(3, "0")}`;
    const newAudit = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      tenantId: params.tenantId,
      branchId: params.branchId,
      branchName,
      auditNumber,
      title: params.title || `\u062C\u0631\u062F \u0645\u062E\u0632\u0648\u0646 \u0630\u0643\u064A - ${branchName}`,
      status: "in_progress",
      startedAt: now.toISOString(),
      auditorId: params.auditorId,
      auditorName: params.auditorName,
      auditorRole: params.auditorRole,
      deviceInfo: params.deviceInfo || "\u0647\u0627\u062A\u0641 \u0645\u062D\u0645\u0648\u0644 \u0630\u0643\u064A",
      scope: params.scope || "all",
      categoryFilter: params.categoryFilter,
      items,
      totalProductsCount: items.length,
      countedProductsCount: 0,
      matchedCount: 0,
      deficitCount: 0,
      surplusCount: 0,
      uncountedCount: items.length,
      totalDeficitValueSdg: 0,
      totalSurplusValueSdg: 0,
      netDiscrepancyCostSdg: 0,
      reconciled: false,
      notes: params.notes,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    if (!this.data.inventoryAudits) {
      this.data.inventoryAudits = [];
    }
    this.data.inventoryAudits.unshift(newAudit);
    this.commit();
    this.logAudit({
      tenantId: params.tenantId,
      actorId: params.auditorId,
      actorName: params.auditorName,
      action: "START_INVENTORY_AUDIT",
      entity: "InventoryAudit",
      entityId: newAudit.id,
      details: `\u0628\u062F\u0621 \u062C\u0644\u0633\u0629 \u062A\u062F\u0642\u064A\u0642 \u0648\u062C\u0631\u062F \u0645\u062E\u0632\u0648\u0646 \u0631\u0642\u0645 (${auditNumber}) \u0644\u0641\u0631\u0639 [${branchName}] \u062A\u0634\u0645\u0644 (${items.length}) \u0635\u0646\u0641`
    });
    return newAudit;
  }
  updateInventoryAudit(tenantId, auditId, updates) {
    if (!this.data.inventoryAudits) return null;
    const index = this.data.inventoryAudits.findIndex(
      (a) => a.tenantId === tenantId && a.id === auditId
    );
    if (index === -1) return null;
    const existing = this.data.inventoryAudits[index];
    const updated = {
      ...existing,
      ...updates,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (updates.items) {
      updated.totalProductsCount = updated.items.length;
      updated.countedProductsCount = updated.items.filter((i) => i.status !== "uncounted").length;
      updated.matchedCount = updated.items.filter((i) => i.status === "matched").length;
      updated.deficitCount = updated.items.filter((i) => i.status === "deficit").length;
      updated.surplusCount = updated.items.filter((i) => i.status === "surplus").length;
      updated.uncountedCount = updated.items.filter((i) => i.status === "uncounted").length;
      let deficitVal = 0;
      let surplusVal = 0;
      let netCost = 0;
      for (const item of updated.items) {
        if (item.status === "uncounted") continue;
        const diff = item.actualQuantity - item.systemQuantity;
        item.difference = diff;
        item.differenceCostValue = diff * item.costPrice;
        if (diff === 0) {
          item.status = "matched";
        } else if (diff < 0) {
          item.status = "deficit";
          deficitVal += Math.abs(item.differenceCostValue);
        } else {
          item.status = "surplus";
          surplusVal += item.differenceCostValue;
        }
        netCost += item.differenceCostValue;
      }
      updated.totalDeficitValueSdg = deficitVal;
      updated.totalSurplusValueSdg = surplusVal;
      updated.netDiscrepancyCostSdg = netCost;
    }
    this.data.inventoryAudits[index] = updated;
    this.commit();
    return updated;
  }
  reconcileInventoryAudit(params) {
    const audit = this.getInventoryAudit(params.tenantId, params.auditId);
    if (!audit) {
      return { success: false, adjustedCount: 0, error: "\u062C\u0644\u0633\u0629 \u0627\u0644\u062C\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" };
    }
    if (audit.reconciled) {
      return { success: false, adjustedCount: 0, error: "\u062A\u0645\u062A \u062A\u0633\u0648\u064A\u0629 \u0647\u0630\u0647 \u0627\u0644\u062C\u0644\u0633\u0629 \u0645\u0633\u0628\u0642\u0627\u064B" };
    }
    let adjustedCount = 0;
    for (const item of audit.items) {
      if (item.status !== "uncounted" && item.difference !== 0) {
        const delta = item.difference;
        const reason = `\u062A\u0633\u0648\u064A\u0629 \u062C\u0631\u062F \u0645\u062E\u0632\u0646\u064A \u0630\u0643\u064A (${audit.auditNumber}): ${item.notes ? item.notes : delta < 0 ? "\u0639\u062C\u0632 \u0641\u0639\u0644\u064A \u0645\u0633\u062C\u0644 \u0628\u0627\u0644\u062C\u0631\u062F" : "\u0641\u0627\u0626\u0636 \u0641\u0639\u0644\u064A \u0645\u0633\u062C\u0644 \u0628\u0627\u0644\u062C\u0631\u062F"}`;
        const adjRes = this.adjustStock({
          tenantId: params.tenantId,
          branchId: audit.branchId,
          productId: item.productId,
          delta,
          type: delta < 0 ? "damage_expired" : "adjustment",
          reason,
          actorName: params.actorName,
          referenceId: audit.auditNumber
        });
        if (adjRes.success) {
          adjustedCount++;
        }
      }
    }
    audit.reconciled = true;
    audit.status = "completed";
    audit.completedAt = (/* @__PURE__ */ new Date()).toISOString();
    audit.reconciledAt = (/* @__PURE__ */ new Date()).toISOString();
    audit.reconciledBy = params.actorName;
    audit.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.syncInventoryAlerts(params.tenantId);
    this.commit();
    this.logAudit({
      tenantId: params.tenantId,
      actorId: params.actorId,
      actorName: params.actorName,
      action: "RECONCILE_INVENTORY_AUDIT",
      entity: "InventoryAudit",
      entityId: audit.id,
      details: `\u0627\u0639\u062A\u0645\u0627\u062F \u0648\u062A\u0633\u0648\u064A\u0629 \u062C\u0631\u062F \u0645\u062E\u0632\u0646\u064A \u0631\u0642\u0645 (${audit.auditNumber}) \u0644\u0641\u0631\u0639 [${audit.branchName}]. \u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0623\u0631\u0635\u062F\u0629 (${adjustedCount}) \u0635\u0646\u0641 \u0628\u0635\u0627\u0641\u064A \u0641\u0631\u0648\u0642\u0627\u062A (${audit.netDiscrepancyCostSdg.toLocaleString()} \u062C.\u0633)`
    });
    return { success: true, audit, adjustedCount };
  }
  cancelInventoryAudit(tenantId, auditId) {
    const audit = this.getInventoryAudit(tenantId, auditId);
    if (!audit) {
      return { success: false, error: "\u062C\u0644\u0633\u0629 \u0627\u0644\u062C\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" };
    }
    if (audit.reconciled) {
      return { success: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0625\u0644\u063A\u0627\u0621 \u062C\u0644\u0633\u0629 \u062C\u0631\u062F \u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F\u0647\u0627 \u0648\u062A\u0633\u0648\u064A\u062A\u0647\u0627 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645" };
    }
    audit.status = "cancelled";
    audit.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.commit();
    return { success: true };
  }
};
var db = new Database();

// src/server/posGuard.ts
init_pg();
var LEASE_MS = 3e4;
var WAIT_MS = 2e4;
async function ensureLockTable() {
  await query(`CREATE TABLE IF NOT EXISTS sanad_pos_locks (
    tenant_id text PRIMARY KEY,
    token text NOT NULL,
    expires_at timestamptz NOT NULL
  )`);
}
async function withTenantPosLock(tenantId, fn) {
  await ensureLockTable();
  const token2 = randomUUID2();
  const deadline = Date.now() + WAIT_MS;
  let delay = 25;
  for (; ; ) {
    const { rows } = await query(
      `INSERT INTO sanad_pos_locks AS l (tenant_id, token, expires_at)
       VALUES ($1, $2, now() + ($3 || ' milliseconds')::interval)
       ON CONFLICT (tenant_id) DO UPDATE
         SET token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
         WHERE l.expires_at < now()
       RETURNING token`,
      [tenantId, token2, String(LEASE_MS)]
    );
    if (rows[0]?.token === token2) break;
    if (Date.now() > deadline) {
      throw new Error("POS_LOCK_TIMEOUT: another write is still in progress for this store");
    }
    await new Promise((r) => setTimeout(r, delay + Math.random() * delay));
    delay = Math.min(delay * 2, 400);
  }
  try {
    return await fn();
  } finally {
    await query("DELETE FROM sanad_pos_locks WHERE tenant_id = $1 AND token = $2", [tenantId, token2]).catch(() => {
    });
  }
}
async function nextSalesInvoiceNumber(tenantId) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const prefix = `INV-${year}-`;
  const max = (db.getSchema().sales || []).filter((s) => s.tenantId === tenantId).reduce((n, s) => {
    const m = String(s.invoiceNumber || "").match(/^INV-\d{4}-(\d+)$/);
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  const next = await db.nextDocumentSequence(`sales:${tenantId}:${year}`, max + 1);
  return `${prefix}${String(next).padStart(6, "0")}`;
}
async function nextCreditNoteNumber(tenantId) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const prefix = `CN-${year}-`;
  const max = (db.getSchema().returns || []).filter((r) => r.tenantId === tenantId).reduce((n, r) => {
    const m = String(r.creditNoteNumber || "").match(/^CN-\d{4}-(\d+)$/);
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  const next = await db.nextDocumentSequence(`credit-notes:${tenantId}:${year}`, max + 1);
  return `${prefix}${String(next).padStart(6, "0")}`;
}
function actorPerms(req) {
  const employee = (db.getSchema().employees || []).find(
    (e) => e.id === req.actorId && e.tenantId === req.tenantId
  );
  return resolveActorPerms(req.actorRole || "cashier", employee || null);
}
function maxAllowedDiscountPct(value) {
  const parsed = Number(value ?? 100);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}
function maxDiscountPctForActor(tenantLimit, req) {
  const storeCap = maxAllowedDiscountPct(tenantLimit);
  const employee = (db.getSchema().employees || []).find(
    (e) => e.id === req.actorId && e.tenantId === req.tenantId
  );
  if (!employee) return storeCap;
  return Math.min(storeCap, maxAllowedDiscountPct(employee.maxDiscountPct ?? storeCap));
}
function discountPolicyViolation(lines, maxDiscountPct, canOverride) {
  if (canOverride) return null;
  for (const line of lines) {
    const gross = round2(Number(line.quantity) * Number(line.unitPriceSdg));
    if (!Number.isFinite(gross) || gross <= 0) continue;
    const totalDiscount = round2(Number(line.discountSdg ?? 0) + Number(line.invoiceDiscountShareSdg ?? 0));
    if (totalDiscount / gross * 100 > maxDiscountPct + 5e-3) {
      return line.productName || "\u0627\u0644\u0635\u0646\u0641";
    }
  }
  return null;
}
function tracksStock(product) {
  return product?.trackInventory !== false;
}

// src/lib/barcodeMatch.ts
function normalizeBarcode(raw) {
  return (raw || "").replace(/[\s\u200e\u200f-]/g, "");
}

// src/server/subscriptionPolicy.ts
function computeSubscription(tenant, plan, graceDaysRaw) {
  const planName = plan?.name || "\u0628\u0627\u0642\u0629";
  const monthlyPriceSdg = Number(plan?.monthlyPriceSdg || 0);
  const dailyRateSdg = monthlyPriceSdg > 0 ? Math.round(monthlyPriceSdg / 30) : 0;
  const graceDays = Number.isFinite(Number(graceDaysRaw)) ? Math.max(0, Math.min(90, Number(graceDaysRaw))) : 7;
  const rawExpiry = tenant?.subscriptionExpiresAt ? new Date(tenant.subscriptionExpiresAt).getTime() : NaN;
  const expiresAt = Number.isFinite(rawExpiry) ? new Date(rawExpiry).toISOString() : null;
  if (!Number.isFinite(rawExpiry)) {
    return {
      state: "ok",
      expiresAt,
      daysRemaining: 0,
      overdueDays: 0,
      graceDays,
      deferredAmountSdg: 0,
      dailyRateSdg,
      monthlyPriceSdg,
      planName,
      message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u062A\u0627\u0631\u064A\u062E \u0627\u0646\u062A\u0647\u0627\u0621 \u0645\u0633\u062C\u0651\u0644 \u2014 \u0627\u0644\u0645\u062A\u062C\u0631 \u064A\u0639\u0645\u0644 \u0628\u0644\u0627 \u0642\u064A\u0648\u062F."
    };
  }
  const dayMs = 24 * 60 * 60 * 1e3;
  const diffDays = (rawExpiry - Date.now()) / dayMs;
  const daysRemaining = Math.ceil(diffDays);
  const overdueDays = diffDays < 0 ? Math.floor(-diffDays) : 0;
  const chargeableDays = Math.max(0, overdueDays - graceDays);
  const deferredAmountSdg = chargeableDays * dailyRateSdg;
  let state = "ok";
  let message = `\u0645\u062A\u0628\u0642\u064D ${daysRemaining} \u064A\u0648\u0645\u0627\u064B \u0639\u0644\u0649 \u0627\u0646\u062A\u0647\u0627\u0621 \xAB${planName}\xBB.`;
  if (daysRemaining < 0) {
    state = "deferred";
    message = `\u0627\u0646\u062A\u0647\u062A \xAB${planName}\xBB \u0645\u0646\u0630 ${overdueDays} \u064A\u0648\u0645\u0627\u064B\u060C \u0648\u062E\u062F\u0645\u062A\u0643 \u062A\u0639\u0645\u0644 \u0643\u0627\u0644\u0645\u0639\u062A\u0627\u062F. ` + (chargeableDays > 0 ? `\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0624\u062C\u0644 \u062D\u062A\u0649 \u0627\u0644\u064A\u0648\u0645 ${deferredAmountSdg.toLocaleString("en-US")} \u062C.\u0633 \u0648\u064A\u064F\u0633\u062F\u062F \u0639\u0646\u062F \u0627\u0644\u062A\u0645\u062F\u064A\u062F.` : `\u0644\u062F\u064A\u0643 ${graceDays} \u0623\u064A\u0627\u0645 \u0633\u0645\u0627\u062D \u0642\u0628\u0644 \u0628\u062F\u0621 \u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0624\u062C\u0644.`);
  } else if (daysRemaining <= 7) {
    state = "expiring";
    message = `\u0645\u062A\u0628\u0642\u064D ${daysRemaining} \u064A\u0648\u0645\u0627\u064B \u2014 \u062C\u062F\u0651\u062F \u0627\u0644\u0622\u0646 \u0644\u062A\u062C\u0646\u0651\u0628 \u0627\u0644\u062A\u0631\u0627\u0643\u0645 (\u0644\u0646 \u062A\u062A\u0648\u0642\u0641 \u062E\u062F\u0645\u062A\u0643).`;
  }
  return { state, expiresAt, daysRemaining, overdueDays, graceDays, deferredAmountSdg, dailyRateSdg, monthlyPriceSdg, planName, message };
}
function isPastDue(tenant, graceDays = 7) {
  const t = tenant?.subscriptionExpiresAt ? new Date(tenant.subscriptionExpiresAt).getTime() : NaN;
  if (!Number.isFinite(t)) return false;
  return Date.now() > t + graceDays * 24 * 60 * 60 * 1e3;
}

// src/lib/sudanPhone.ts
function normalizeSudanPhone(input) {
  if (!input) return null;
  const latin = String(input).replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d))).replace(/[۰-۹]/g, (d) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(d)));
  let digits = latin.replace(/[^0-9]/g, "");
  if (digits.startsWith("00249")) digits = digits.slice(5);
  else if (digits.startsWith("249")) digits = digits.slice(3);
  if (digits.startsWith("0") && digits.length === 10) digits = digits.slice(1);
  if (!/^9\d{8}$/.test(digits)) return null;
  return digits;
}

// src/server/routes.ts
init_pg();

// src/lib/sudaneseUnits.ts
var SUDANESE_UNITS = [
  {
    id: "kg",
    nameAr: "\u0643\u064A\u0644\u0648\u062C\u0631\u0627\u0645",
    aliases: ["\u0643\u064A\u0644\u0648", "\u0643\u064A\u0644\u0648\u062C\u0631\u0627\u0645", "\u0643\u064A\u0644\u0648\u062C\u0631\u0627\u0645\u0627\u062A", "\u0643\u062C\u0645", "\u0643\u062C", "\u0643\u064A\u0644\u0648 \u062C\u0631\u0627\u0645", "kilo", "kg"],
    symbolAr: "\u0643\u062C\u0645",
    type: "weight",
    toBase: 1,
    baseUnitId: "kg",
    equivalentStandard: "1000 \u062C\u0631\u0627\u0645"
  },
  {
    id: "ratl",
    nameAr: "\u0631\u0637\u0644",
    aliases: ["\u0631\u0637\u0644", "\u0631\u0637\u0644\u0647", "\u0631\u0637\u0644\u064A\u0646", "\u0623\u0631\u0637\u0627\u0644", "\u0627\u0631\u0637\u0627\u0644", "\u0631\u0637\u0644 \u0648\u0646\u0635"],
    symbolAr: "\u0631\u0637\u0644",
    type: "weight",
    // العرف السوداني: الرطل = 450 جرام
    toBase: 0.45,
    baseUnitId: "kg",
    equivalentStandard: "450 \u062C\u0631\u0627\u0645 \u062A\u0642\u0631\u064A\u0628\u0627\u064B"
  },
  {
    id: "ouqya",
    nameAr: "\u0623\u0648\u0642\u064A\u0629",
    aliases: ["\u0623\u0648\u0642\u064A\u0629", "\u0648\u0642\u064A\u0629", "\u0623\u0648\u0627\u0642\u064A", "\u0627\u0648\u0642\u064A\u0647", "\u0648\u0642\u064A\u0647", "\u0623\u0648\u0642\u064A\u0627\u062A"],
    symbolAr: "\u0648\u0642\u064A\u0629",
    type: "weight",
    toBase: 0.0375,
    baseUnitId: "kg",
    equivalentStandard: "37.5 \u062C\u0631\u0627\u0645"
  },
  {
    id: "ton",
    nameAr: "\u0637\u0646",
    aliases: ["\u0637\u0646", "\u0637\u0646\u064A\u0646", "\u0623\u0637\u0646\u0627\u0646", "\u0627\u0637\u0646\u0627\u0646"],
    symbolAr: "\u0637\u0646",
    type: "weight",
    toBase: 1e3,
    baseUnitId: "kg",
    equivalentStandard: "1000 \u0643\u062C\u0645"
  },
  {
    id: "liter",
    nameAr: "\u0644\u062A\u0631",
    aliases: ["\u0644\u062A\u0631", "\u0644\u062A\u0631\u0627\u062A", "\u0644\u062A\u0631\u064A\u0646", "liter", "l"],
    symbolAr: "\u0644\u062A\u0631",
    type: "volume",
    toBase: 1,
    baseUnitId: "liter",
    equivalentStandard: "1000 \u0645\u0644"
  },
  {
    id: "jirkana",
    nameAr: "\u062C\u0631\u0643\u0627\u0646\u0629",
    aliases: ["\u062C\u0631\u0643\u0627\u0646\u0629", "\u062C\u0631\u0643\u0627\u0646\u0647", "\u0628\u0627\u063A\u0629", "\u0628\u0627\u0642\u0647", "\u0628\u0627\u063A\u0647", "\u062C\u0631\u0627\u0643\u0646"],
    symbolAr: "\u062C\u0631\u0643\u0627\u0646\u0629",
    type: "volume",
    // الغالب في السوق: جركانة زيت 4 لتر
    toBase: 4,
    baseUnitId: "liter",
    equivalentStandard: "4 \u0644\u062A\u0631 (\u0628\u0627\u063A\u0629 \u0632\u064A\u062A)"
  },
  {
    id: "piece",
    nameAr: "\u062D\u0628\u0629",
    aliases: ["\u062D\u0628\u0629", "\u062D\u0628\u0647", "\u0642\u0637\u0639\u0629", "\u0642\u0637\u0639\u0647", "\u062D\u0628\u0627\u062A", "\u0642\u0637\u0639", "\u0648\u0627\u062D\u062F\u0629", "\u0648\u062D\u062F\u0629"],
    symbolAr: "\u062D\u0628\u0629",
    type: "count",
    toBase: 1,
    baseUnitId: "piece",
    equivalentStandard: "\u0642\u0637\u0639\u0629 \u0648\u0627\u062D\u062F\u0629"
  },
  {
    id: "dasta",
    nameAr: "\u062F\u0633\u062A\u0629",
    aliases: ["\u062F\u0633\u062A\u0629", "\u062F\u0633\u062A\u0647", "\u062F\u0633\u062A\u062A\u064A\u0646", "\u062F\u0633\u062A\u0627\u062A", "\u062F\u0632\u064A\u0646\u0629", "\u062F\u0631\u0632\u0646"],
    symbolAr: "\u062F\u0633\u062A\u0629",
    type: "count",
    toBase: 12,
    baseUnitId: "piece",
    equivalentStandard: "12 \u062D\u0628\u0629"
  },
  {
    id: "kartona",
    nameAr: "\u0643\u0631\u062A\u0648\u0646\u0629",
    aliases: ["\u0643\u0631\u062A\u0648\u0646\u0629", "\u0643\u0631\u062A\u0648\u0646\u0647", "\u0643\u0631\u0627\u062A\u064A\u0646", "\u0628\u0627\u0643\u062A", "\u0628\u0627\u0643\u062A\u064A\u0646", "\u0628\u0627\u0643\u062A\u0627\u062A", "\u0628\u0627\u0631\u0633\u0644"],
    symbolAr: "\u0643\u0631\u062A\u0648\u0646\u0629",
    type: "count",
    // افتراضي متحفظ: 12 حبة — التاجر يقدر يحدد سعراً مخصصاً للكرتونة
    toBase: 12,
    baseUnitId: "piece",
    equivalentStandard: "12 \u062D\u0628\u0629 (\u0627\u0641\u062A\u0631\u0627\u0636\u064A)"
  },
  {
    id: "gawal",
    nameAr: "\u062C\u0648\u0627\u0644",
    aliases: ["\u062C\u0648\u0627\u0644", "\u062C\u0648\u0627\u0644\u064A\u0646", "\u0634\u0643\u0627\u0631\u0629", "\u0634\u0643\u0627\u0631\u0647", "\u0634\u0648\u0627\u0644", "\u0634\u0648\u0627\u0644\u0627\u062A", "\u062C\u0648\u0627\u0644\u064A"],
    symbolAr: "\u062C\u0648\u0627\u0644",
    type: "weight",
    toBase: 50,
    baseUnitId: "kg",
    equivalentStandard: "50 \u0643\u062C\u0645 (\u0633\u0643\u0631/\u062F\u0642\u064A\u0642)"
  },
  {
    id: "rabta",
    nameAr: "\u0631\u0628\u0637\u0629",
    aliases: ["\u0631\u0628\u0637\u0629", "\u0631\u0628\u0637\u0647", "\u0631\u0628\u0637\u0627\u062A", "\u062D\u0632\u0645\u0629", "\u062D\u0632\u0645\u0647"],
    symbolAr: "\u0631\u0628\u0637\u0629",
    type: "count",
    toBase: 1,
    baseUnitId: "piece",
    equivalentStandard: "\u062D\u0632\u0645\u0629 \u0645\u062C\u0645\u0639\u0629"
  },
  {
    id: "kouz",
    nameAr: "\u0643\u0648\u0632",
    aliases: ["\u0643\u0648\u0632", "\u0643\u0648\u0632\u064A\u0646", "\u0645\u0643\u064A\u0627\u0644", "\u0645\u0643\u064A\u0627\u0644\u064A\u0646", "\u0642\u062F\u062D"],
    symbolAr: "\u0643\u0648\u0632",
    type: "volume",
    toBase: 1,
    baseUnitId: "liter",
    equivalentStandard: "\u0645\u0643\u064A\u0627\u0644 \u062A\u0642\u0644\u064A\u062F\u064A \u0644\u0644\u062D\u0628\u0648\u0628"
  }
];
function normalizeArabic(input) {
  return (input || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ؤ/g, "\u0648").replace(/ئ/g, "\u064A").replace(/ة/g, "\u0647").replace(/\s+/g, " ").trim().toLowerCase();
}
function normalizeDigits(input) {
  const arabic = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
  return (input || "").replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}
function findUnitInText(text2) {
  const norm = normalizeArabic(normalizeDigits(text2));
  const sorted = [...SUDANESE_UNITS].sort((a, b) => b.nameAr.length - a.nameAr.length);
  for (const unit of sorted) {
    for (const alias of [unit.nameAr, ...unit.aliases]) {
      const needle = normalizeArabic(alias);
      if (!needle) continue;
      if (norm.includes(needle)) return unit;
    }
  }
  return null;
}
function resolveProductBaseUnit(productUnit) {
  const found = findUnitInText(productUnit);
  if (found) return found;
  return SUDANESE_UNITS.find((u) => u.id === "piece");
}
function priceForUnit(basePrice, productUnit, targetUnitId, quantity2 = 1) {
  const base = resolveProductBaseUnit(productUnit);
  const target = SUDANESE_UNITS.find((u) => u.id === targetUnitId) || base;
  if (base.baseUnitId !== target.baseUnitId) {
    return {
      unitPrice: basePrice,
      quantityInBaseUnits: quantity2,
      baseUnit: base,
      ok: false,
      explanation: `\u0627\u0644\u0648\u062D\u062F\u0629 \xAB${target.nameAr}\xBB \u0644\u0627 \u062A\u064F\u0642\u0627\u0633 \u0628\u0646\u0641\u0633 \u0648\u062D\u062F\u0629 \u0627\u0644\u0635\u0646\u0641 \xAB${base.nameAr}\xBB \u2014 \u064A\u062D\u062A\u0627\u062C \u0633\u0639\u0631\u0627\u064B \u0645\u062E\u0635\u0635\u0627\u064B.`
    };
  }
  const pricePerBase = basePrice / base.toBase;
  const raw = pricePerBase * target.toBase;
  const unitPrice = raw >= 100 ? Math.round(raw) : Math.round(raw * 100) / 100;
  return {
    unitPrice,
    quantityInBaseUnits: Math.round(target.toBase * quantity2 * 1e3) / 1e3,
    baseUnit: base,
    ok: true,
    explanation: target.id === base.id ? `${quantity2} ${target.symbolAr} \xD7 ${unitPrice.toLocaleString()} \u062C.\u0633` : `${quantity2} ${target.symbolAr} = ${Math.round(target.toBase * quantity2 * 1e3) / 1e3} ${base.symbolAr} \xD7 \u0627\u0644\u0633\u0639\u0631 \u27F9 ${unitPrice.toLocaleString()} \u062C.\u0633 \u0644\u0644\u0640${target.symbolAr}`
  };
}

// src/lib/sudaneseSpeech.ts
var NUMBER_WORDS = {
  \u0648\u0627\u062D\u062F: 1,
  \u0648\u0627\u062D\u062F\u0647: 1,
  \u0627\u062A\u0646\u064A\u0646: 2,
  \u0627\u062B\u0646\u064A\u0646: 2,
  \u062A\u0646\u064A\u0646: 2,
  \u062A\u0644\u0627\u062A\u0647: 3,
  \u062B\u0644\u0627\u062B\u0647: 3,
  \u062A\u0644\u0627\u062A\u0629: 3,
  \u0627\u0631\u0628\u0639\u0647: 4,
  \u0627\u0631\u0628\u0639\u0629: 4,
  \u062E\u0645\u0633\u0647: 5,
  \u062E\u0645\u0633\u0629: 5,
  \u0633\u062A\u0647: 6,
  \u0633\u062A\u0629: 6,
  \u0633\u0628\u0639\u0647: 7,
  \u0633\u0628\u0639\u0629: 7,
  \u062A\u0645\u0627\u0646\u064A\u0647: 8,
  \u062B\u0645\u0627\u0646\u064A\u0647: 8,
  \u062B\u0645\u0627\u0646\u064A\u0629: 8,
  \u062A\u0633\u0639\u0647: 9,
  \u062A\u0633\u0639\u0629: 9,
  \u0639\u0634\u0631\u0647: 10,
  \u0639\u0634\u0631\u0629: 10,
  \u0627\u062A\u0646\u0627\u0634\u0631: 12,
  \u0627\u062A\u0646\u0639\u0634\u0631: 12,
  \u0639\u0634\u0631\u064A\u0646: 20,
  "\u062E\u0645\u0633\u0647 \u0648\u0639\u0634\u0631\u064A\u0646": 25,
  \u0646\u0635: 0.5,
  \u0646\u0635\u0641: 0.5,
  \u0631\u0628\u0639: 0.25,
  \u062A\u0645\u0646: 0.125,
  "\u062A\u0644\u0627\u062A\u0647 \u062A\u0631\u0628\u0627\u0639": 0.75
};
var FILLER_WORDS = [
  "\u0628\u0639\u062A",
  "\u0628\u0639\u0646\u0627",
  "\u0633\u062C\u0644",
  "\u0627\u0636\u0641",
  "\u0627\u0639\u0645\u0644 \u0641\u0627\u062A\u0648\u0631\u0647",
  "\u0641\u0627\u062A\u0648\u0631\u0647",
  "\u0646\u0632\u0644 \u0644\u064A",
  "\u062C\u064A\u0628 \u0644\u064A",
  "\u0647\u0627\u062A",
  "\u0639\u0627\u064A\u0632",
  "\u0639\u0627\u0648\u0632",
  "\u0645\u0646 \u0641\u0636\u0644\u0643",
  "\u0644\u0648 \u0633\u0645\u062D\u062A",
  "\u0643\u0645\u0627\u0646",
  "\u0628\u0633",
  "\u0645\u0639\u0627\u064A",
  "\u0644\u0644\u0639\u0645\u064A\u0644",
  "\u0644\u0644\u0632\u0648\u0644"
];
var NON_PRODUCT_WORDS = [
  "\u0643\u0627\u0634",
  "\u0646\u0642\u062F\u0627",
  "\u0628\u0646\u0643\u0643",
  "\u0641\u0648\u0631\u064A",
  "\u0628\u0646\u0643 \u0641\u064A\u0635\u0644",
  "\u0628\u0646\u0643 \u0627\u0644\u062E\u0631\u0637\u0648\u0645",
  "\u062E\u0635\u0645",
  "\u0627\u062C\u0644",
  "\u062F\u064A\u0646",
  "\u0639\u0644\u064A \u0627\u0644\u062D\u0633\u0627\u0628",
  "\u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628",
  "\u062A\u062D\u0648\u064A\u0644"
];
function cleanClause(clause) {
  let out = ` ${normalizeArabic(clause)} `;
  for (const filler of FILLER_WORDS) {
    out = out.replace(new RegExp(`(^|\\s)${normalizeArabic(filler)}(\\s|$)`, "g"), " ");
  }
  return out.replace(/\s+/g, " ").trim();
}
function nameTokens(name) {
  return normalizeArabic(name).split(/[\s/|,.\-()]+/).map((t) => t.replace(/^ال/, "")).filter((t) => t.length >= 3);
}
function matchProduct(clause, products) {
  const norm = normalizeArabic(normalizeDigits(clause));
  for (const p of products) {
    if (p.barcode && norm.includes(normalizeArabic(p.barcode))) return { product: p, confidence: 0.99 };
    if (p.sku && norm.includes(normalizeArabic(p.sku))) return { product: p, confidence: 0.97 };
  }
  let best = null;
  let bestScore = 0;
  let bestHits = 0;
  for (const p of products) {
    const tokens = nameTokens(p.name);
    if (!tokens.length) continue;
    let hits = 0;
    for (const t of tokens) if (norm.includes(t)) hits += 1;
    if (!hits) continue;
    let score = hits / tokens.length;
    if (norm.includes(normalizeArabic(p.name))) score = 1.2;
    if (nameTokens(p.category || "").some((t) => norm.includes(t))) score += 0.05;
    if (score > bestScore || score === bestScore && hits > bestHits) {
      bestScore = score;
      bestHits = hits;
      best = p;
    }
  }
  if (best && bestScore >= 0.3) {
    return { product: best, confidence: Math.min(0.96, 0.55 + Math.min(bestScore, 1) * 0.4) };
  }
  return { product: null, confidence: 0 };
}
function parseQuantity(clause) {
  const norm = normalizeArabic(normalizeDigits(clause));
  const digit = norm.match(/(\d+(?:\.\d+)?)/);
  if (digit) return { quantity: parseFloat(digit[1]), explicit: true };
  if (/ونص|و نص/.test(norm) && findUnitInText(norm)) return { quantity: 1.5, explicit: true };
  const words = Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length);
  for (const [word, value] of words) {
    if (norm.includes(normalizeArabic(word))) return { quantity: value, explicit: true };
  }
  if (/ونص|و نص/.test(norm)) return { quantity: 1.5, explicit: true };
  return { quantity: 1, explicit: false };
}
function parseSudaneseSale(text2, products) {
  const raw = normalizeDigits(text2 || "").trim();
  const normalizedText = normalizeArabic(raw);
  let paymentMethod = "cash";
  if (/بنكك|بنك الخرطوم|تحويل بنكي|ابلكيشن بنكك/.test(normalizedText)) paymentMethod = "bankak";
  else if (/فوري|بنك فيصل/.test(normalizedText)) paymentMethod = "fawry";
  else if (/اجل|دين|علي الحساب|على الحساب|شكك|شيك/.test(normalizedText)) paymentMethod = "credit";
  const customerMatch = normalizedText.match(/(?:للعميل|للزول|للأستاذ|للاستاذ|لعم|لـ|ل)\s+([^\s,،]+)/);
  const customerName = customerMatch && customerMatch[1] && customerMatch[1].length > 1 ? customerMatch[1] : null;
  let discountAmount = 0;
  let discountPercent = 0;
  const percentMatch = normalizedText.match(/خصم\s*(\d+(?:\.\d+)?)\s*(?:%|في الميه|بالميه|بالمئه)/);
  const amountMatch = normalizedText.match(/خصم\s*(\d+(?:\.\d+)?)/);
  if (percentMatch) discountPercent = parseFloat(percentMatch[1]);
  else if (amountMatch) discountAmount = parseFloat(amountMatch[1]);
  const guarded = normalizedText.replace(/خصم\s*\d+(?:\.\d+)?\s*(?:%|في الميه|بالميه|بالمئه)?/g, " ").replace(/\s*و\s*نص(ف)?/g, " \xA7\u0646\u0635");
  const clauses = guarded.split(/,|،|\s+ثم\s+|\s+و\s+|\s+و(?=[^\s])/g).map((c) => c.replace(/§نص/g, "\u0648\u0646\u0635").trim()).filter(Boolean);
  const mergedClauses = [];
  for (const part of clauses) {
    const isFraction = /^(نص|نصف|ربع|تمن|تلاته ترباع)$/.test(normalizeArabic(part));
    if (isFraction && mergedClauses.length) {
      mergedClauses[mergedClauses.length - 1] = `${mergedClauses[mergedClauses.length - 1]} \u0648\u0646\u0635`;
    } else {
      mergedClauses.push(part);
    }
  }
  const lines = [];
  const clarifications = [];
  for (const clause of mergedClauses) {
    const cleaned = cleanClause(clause);
    if (!cleaned || cleaned.length < 2) continue;
    if (NON_PRODUCT_WORDS.some((w) => cleaned.includes(normalizeArabic(w))) && cleaned.length <= 14) continue;
    if (/داك|داكا|ديك|الحاجه دي|الشي دا|خمسه من داك/.test(cleaned)) {
      clarifications.push({
        phrase: clause,
        reason: "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641 \u0645\u0628\u0647\u0645 \u2014 \u0642\u0644 \u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641 \u0646\u0641\u0633\u0647.",
        suggestions: products.slice(0, 4)
      });
      continue;
    }
    const { product, confidence } = matchProduct(cleaned, products);
    if (!product) {
      if (cleaned.length > 2) {
        clarifications.push({
          phrase: clause,
          reason: "\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0645\u062E\u0632\u0648\u0646\u0643 \u0623\u0648 \u0627\u0644\u0627\u0633\u0645 \u063A\u064A\u0631 \u0648\u0627\u0636\u062D.",
          suggestions: products.slice(0, 4)
        });
      }
      continue;
    }
    const { quantity: quantity2 } = parseQuantity(cleaned);
    const spokenUnit = findUnitInText(cleaned);
    const baseUnit = resolveProductBaseUnit(product.unit);
    const unit = spokenUnit || baseUnit;
    const priced = priceForUnit(product.sellingPriceSdg, product.unit, unit.id, quantity2);
    if (!priced.ok) {
      clarifications.push({
        phrase: clause,
        reason: `\u0627\u0644\u0635\u0646\u0641 \xAB${product.name}\xBB \u0645\u0633\u0639\u0651\u0631 \u0628\u0640${baseUnit.nameAr}\u060C \u0641\u0645\u0627 \u064A\u0646\u0641\u0639 \u0646\u0628\u064A\u0639\u0647 \u0628\u0640${unit.nameAr} \u0628\u062F\u0648\u0646 \u0633\u0639\u0631 \u0645\u062E\u0635\u0635.`,
        suggestions: [product]
      });
      continue;
    }
    lines.push({
      product,
      spokenName: cleaned,
      quantity: quantity2,
      unitId: unit.id,
      unitName: unit.symbolAr,
      unitPrice: priced.unitPrice,
      confidence,
      note: priced.explanation
    });
  }
  const total = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const summary = lines.length ? `\u062A\u0645 \u0627\u0644\u062A\u0639\u0631\u0641 \u0639\u0644\u0649 ${lines.length} \u0635\u0646\u0641 \u0628\u0625\u062C\u0645\u0627\u0644\u064A ${Math.round(total).toLocaleString()} \u062C.\u0633${discountAmount || discountPercent ? ` (\u062E\u0635\u0645 ${discountAmount || `${discountPercent}%`})` : ""}` : "\u0645\u0627 \u062A\u0639\u0631\u0651\u0641\u0646\u0627 \u0639\u0644\u0649 \u0623\u064A \u0635\u0646\u0641 \u2014 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0623\u0648 \u0627\u062E\u062A\u0631 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u064A\u062F\u0648\u064A\u0627\u064B.";
  return {
    lines,
    clarifications,
    paymentMethod,
    discountAmount,
    discountPercent,
    customerName,
    summary,
    normalizedText
  };
}

// src/server/rates.ts
var SOURCE_URL = "https://www.alsoug.com/currency";
var SOURCE_NAME = "\u0633\u0648\u0642 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 (alsoug.com)";
var CODE_BY_LABEL = [
  { match: /دولار\s*الامريكي|دولار\s*الأمريكي|USD/i, code: "USD" },
  { match: /درهم\s*الاماراتي|درهم\s*الإماراتي|AED/i, code: "AED" },
  { match: /يورو|EUR/i, code: "EUR" },
  { match: /ريال\s*السعودي|SAR/i, code: "SAR" },
  { match: /جنيه\s*المصري|EGP/i, code: "EGP" },
  { match: /ريال\s*القطري|QAR/i, code: "QAR" },
  { match: /جنيه\s*الاسترليني|GBP/i, code: "GBP" }
];
var toNumber = (raw) => {
  let s = String(raw || "").trim();
  if (!s) return null;
  if (/,\d{1,2}$/.test(s) && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
};
var extractTableRows = (html) => {
  const rows = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while (m = rowRe.exec(html)) {
    const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(
      (c) => c[1].replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").trim()
    );
    if (cells.length >= 2) rows.push(cells.join("|"));
  }
  return rows;
};
var parseAlsougRates = (html) => {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of extractTableRows(html)) {
    const cells = row.split("|");
    const label = cells[0] || "";
    const hit = CODE_BY_LABEL.find((c) => c.match.test(label));
    if (!hit || seen.has(hit.code)) continue;
    const numbers = cells.slice(1).map((c) => (c.match(/[\d][\d.,]*/g) || []).map(toNumber).filter((n) => n !== null)).filter((arr) => arr.length > 0);
    const official = numbers[0]?.[0] ?? null;
    const parallel = numbers[1]?.[0] ?? null;
    const ok = (n) => n !== null && n >= 1 && n < 1e6 ? n : null;
    if (ok(official) === null && ok(parallel) === null) continue;
    out.push({ code: hit.code, official: ok(official), parallel: ok(parallel) });
    seen.add(hit.code);
  }
  return out;
};
var AR_MONTHS = {
  \u064A\u0646\u0627\u064A\u0631: 0,
  \u0641\u0628\u0631\u0627\u064A\u0631: 1,
  \u0645\u0627\u0631\u0633: 2,
  \u0627\u0628\u0631\u064A\u0644: 3,
  \u0623\u0628\u0631\u064A\u0644: 3,
  \u0645\u0627\u064A\u0648: 4,
  \u064A\u0648\u0646\u064A\u0648: 5,
  \u064A\u0648\u0644\u064A\u0648: 6,
  \u0627\u063A\u0633\u0637\u0633: 7,
  \u0623\u063A\u0633\u0637\u0633: 7,
  \u0633\u0628\u062A\u0645\u0628\u0631: 8,
  \u0627\u0643\u062A\u0648\u0628\u0631: 9,
  \u0623\u0643\u062A\u0648\u0628\u0631: 9,
  \u0646\u0648\u0641\u0645\u0628\u0631: 10,
  \u062F\u064A\u0633\u0645\u0628\u0631: 11
};
var parseArabicPublishedAt = (text2) => {
  const m = text2.match(
    /(\d{1,2})\s+([\u0600-\u06FF]{3,10})\s*[،,]?\s*(\d{4})\s*(?:-|—|\|)?\s*(\d{1,2})[:.](\d{2})?\s*(صباح|مساء|ص|م)?/
  );
  if (!m) return void 0;
  const day = Number(m[1]);
  const month = AR_MONTHS[m[2].replace(/[^\u0621-\u064A]/g, "")];
  const year = Number(m[3]);
  if (month === void 0 || !day || !year) return void 0;
  let hour = Number(m[4] || 0);
  const minute = Number(m[5] || 0);
  const meridiem = m[6] || "";
  if ((meridiem === "\u0645\u0633\u0627\u0621" || meridiem === "\u0645") && hour < 12) hour += 12;
  if ((meridiem === "\u0635\u0628\u0627\u062D" || meridiem === "\u0635") && hour === 12) hour = 0;
  const utc = Date.UTC(year, month, day, hour - 2, minute);
  return new Date(utc).toISOString();
};
var htmlToText = (html) => html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
var AR_LABEL_TO_CODE = [
  // NB: all groups are non-capturing — the captured number must stay at index 1
  /* «الدولار» وحدها كافية — المقال يكتب «سعر شراء الدولار» بلا صفة */
  { re: /(?:الدولار|دولار)(?:\s*(?:الأمريكي|الامريكي|الاميركي|الأميركي))?/i, code: "USD" },
  { re: /الريال\s*السعودي/i, code: "SAR" },
  { re: /الدرهم\s*(?:الإماراتي|الاماراتي)/i, code: "AED" },
  { re: /اليورو/i, code: "EUR" },
  { re: /(?:الجنيه|الجنية)\s*(?:المصري|المصرى)/i, code: "EGP" },
  { re: /الريال\s*القطري/i, code: "QAR" },
  { re: /(?:الجنيه|الجنية)\s*(?:الإسترليني|الاسترليني|الاسترلينى)/i, code: "GBP" },
  { re: /الريال\s*العماني/i, code: "OMR" },
  { re: /الدينار\s*الكويتي/i, code: "KWD" },
  { re: /الدينار\s*البحريني/i, code: "BHD" },
  /* الليرة التركية لا ترد في جدول «السوق الموازي» بل في جداول البنوك */
  { re: /(?:الليرة|ليرة)\s*التركية/i, code: "TRY" },
  { re: /الروبل\s*الروسي/i, code: "RUB" },
  { re: /اليوان\s*الصيني/i, code: "CNY" }
];
var buySellFor = (scope, label) => {
  const NUM = "([0-9][0-9,]{2,}(?:\\.[0-9]+)?)";
  const num = (x) => toNumber(x);
  const ok = (n) => n !== null && n >= 100 && n < 15e5;
  const sentences = scope.split(/[!؟\n]+|\.\s+/).map((x) => x.trim()).filter(Boolean);
  const trimComparison = (t) => t.split(
    /مقارنة|مقابل مستويات|التي بلغت|الأربعاء|السبت|أمس|سابق|عروض|أقل من|اقل من|تراجع|هبوط|انخفاض/
  )[0].trim();
  const current = sentences.map(trimComparison).filter(Boolean);
  const pools = [current, sentences];
  const attempts = [
    // «ارتفاع سعر شراء الدولار إلى 10300 جنيه، مقابل 10500 جنيه للبيع»
    (t) => {
      const m = t.match(
        new RegExp(
          `\u0634\u0631\u0627\u0621\\s*${label.source}[^.]{0,80}?${NUM}[^.]{0,120}?${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`,
          "i"
        )
      );
      const a = num(m?.[1]);
      const b = num(m?.[2]);
      return ok(a) && ok(b) ? { buy: Math.min(a, b), sell: Math.max(a, b) } : null;
    },
    // «2745.64 جنيه للشراء و2798.96 جنيه للبيع» داخل جملة تخص العملة
    (t) => {
      if (!label.test(t)) return null;
      const m = t.match(
        new RegExp(`${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0634\u0631\u0627\u0621\\s*\u0648\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`, "i")
      );
      const a = num(m?.[1]);
      const b = num(m?.[2]);
      return ok(a) && ok(b) ? { buy: Math.min(a, b), sell: Math.max(a, b) } : null;
    },
    // «ارتفاع سعر بيع الدولار إلى 10500 جنيه» — سعر البيع وحده
    (t) => {
      if (!label.test(t)) return null;
      const m = t.match(
        new RegExp(`\u0628\u064A\u0639\\s*${label.source}[^.]{0,60}?(?:\u0625\u0644\u0649|\u0627\u0644\u0649)?\\s*${NUM}`, "i")
      );
      const sell = num(m?.[1]);
      return ok(sell) ? { buy: sell, sell } : null;
    },
    // «الدولار الأمريكي 10500 جنيه» — آخر ملاذ
    (t) => {
      if (!label.test(t)) return null;
      const m = t.match(new RegExp(`${label.source}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*${NUM}`, "i"));
      const v = num(m?.[1]);
      return ok(v) ? { buy: v, sell: v } : null;
    }
  ];
  for (const attempt of attempts) {
    for (const pool2 of pools) {
      for (const t of pool2) {
        const r = attempt(t);
        if (r) return r;
      }
    }
  }
  return null;
};
var parseArticleTables = (html) => {
  const best = /* @__PURE__ */ new Map();
  const parts = html.split(/<table/i);
  const tables = parts.slice(1).map((t, idx) => {
    const caption = (parts[idx] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(-320);
    return { table: t, caption };
  });
  const num = (x) => toNumber(x);
  const ok = (n) => n !== null && n >= 100 && n < 15e5;
  for (const { table, caption } of tables) {
    const headPlain = (table.split(/<\/thead>/i)[0] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const isRateTable = /العملة|السعر|الصرف|متوسط/.test(headPlain) || /للبيع|للشراء/.test(table.slice(0, 4e3));
    const captionOfTable = caption + " " + headPlain;
    if (/مؤشرات|الخدمة\s*\/\s*التطبيق|بنكك|فودافون/.test(captionOfTable)) continue;
    const isSellTable = /أسعار\s*بيع\s*العملات/.test(captionOfTable);
    for (const row of table.split(/<tr/i).slice(1)) {
      const plain = row.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
      if (!plain) continue;
      if (/اقرا ايضا|اقرأ أيضا|تابع اسعار|قفزة بنسبة|تفاصيل في تقرير/.test(plain)) continue;
      const hit = AR_LABEL_TO_CODE.find(({ re }) => re.exec(plain)?.[0] !== void 0 && re.test(plain));
      if (!hit) continue;
      const labelAt = plain.search(hit.re);
      if (labelAt < 0 || labelAt > 40) continue;
      const after = plain.slice(labelAt);
      const both = after.match(
        /([0-9][0-9,]{2,}(?:\.[0-9]+)?)\s*(?:جنيه[اً]?)?\s*للشراء\s*([0-9][0-9,]{2,}(?:\.[0-9]+)?)\s*(?:جنيه[اً]?)?\s*للبيع/
      );
      if (both) {
        const a = num(both[1]);
        const b = num(both[2]);
        if (ok(a) && ok(b)) {
          best.set(hit.code, { buy: Math.min(a, b), sell: Math.max(a, b), score: 3 });
          continue;
        }
      }
      const single = after.match(/\s*([0-9][0-9,]{2,}(?:\.[0-9]+)?)/);
      if (!single) continue;
      const sell = num(single[1]);
      if (!ok(sell)) continue;
      const score = isRateTable ? isSellTable ? 2.5 : 2 : 1;
      const prev = best.get(hit.code);
      if (!prev || score > prev.score) {
        best.set(hit.code, { buy: prev?.buy && prev.score >= score ? prev.buy : void 0, sell, score });
      }
    }
  }
  const out = /* @__PURE__ */ new Map();
  for (const [code, v] of best) out.set(code, { buy: v.buy, sell: v.sell });
  return out;
};
var isHistoricalSentence = (t) => {
  const monthRe = new RegExp(
    String.raw`\d{1,2}\s*(?:` + Object.keys(AR_MONTHS).join("|") + ")"
  );
  return monthRe.test(t) || /مقارنة|مقابل\s*[0-9]|الشهر\s*الماضي|بداية\s*الشهر|نهاية\s*الشهر/.test(t);
};
var parseMarkdownSellTable = (raw) => {
  const out = /* @__PURE__ */ new Map();
  const clean = raw.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  const plain = (x) => x.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
  const isRow = (line) => {
    const m = AR_LABEL_TO_CODE.map(({ re, code }) => ({ m: re.exec(line), code })).find(
      (x) => x.m && x.m.index <= 2
    );
    if (!m?.m) return null;
    const after = line.slice(m.m.index + m.m[0].length).replace(/^[\s|\t:]+/, "");
    const numM = after.match(/^([0-9][0-9,]{2,}(?:\.[0-9]+)?)/);
    if (!numM) return null;
    const value = toNumber(numM[1]);
    if (value === null || value < 100 || value >= 15e5) return null;
    return { code: m.code, value };
  };
  const htmlRows = clean.split(/<tr[\s>]/i).slice(1).map((r) => plain(r.split(/<\/tr>/i)[0])).filter(Boolean);
  const textLines = clean.replace(/<[^>]+>/g, "\n").replace(/&nbsp;|&#160;/g, " ").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const htmlHits = htmlRows.filter((l) => isRow(l)).length;
  let lines;
  if (htmlHits >= 3) {
    lines = htmlRows;
  } else {
    const anchors = textLines.map((l, i) => /أسعار\s*بيع\s*العملات/.test(l) ? i : -1).filter((i) => i >= 0);
    lines = anchors.length ? textLines.slice(anchors[0] + 1) : textLines;
  }
  for (const line of lines) {
    const row = isRow(line);
    if (!row) continue;
    if (!out.has(row.code)) out.set(row.code, { sell: row.value });
  }
  return out;
};
var pairedBuy = (text2, sell, label) => {
  const NUM = "([0-9][0-9,]{2,}(?:\\.[0-9]+)?)";
  const num = (x) => toNumber(x);
  const ok = (n) => n !== null && n >= 100 && n < 15e5;
  const pairs = [
    /* «سعر شراء الريال السعودي 2745.64 جنيه، مقابل 2798.96 جنيه للبيع» */
    ...label ? [[new RegExp(`\u0634\u0631\u0627\u0621\\s*${label.source}[^.]{0,80}?${NUM}[^.]{0,80}?${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`, "i"), 1]] : [],
    [new RegExp(`${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0634\u0631\u0627\u0621[^.]{0,80}?${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`, "i"), 1],
    [new RegExp(`${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639[^.]{0,80}?${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0634\u0631\u0627\u0621`, "i"), -1]
  ];
  for (const [re, order] of pairs) {
    const m = text2.match(re);
    if (!m) continue;
    const a = num(m[1]);
    const b = num(m[2]);
    if (!ok(a) || !ok(b)) continue;
    const buy = order === 1 ? a : b;
    const matchedSell = order === 1 ? b : a;
    const sameSell = Math.abs(matchedSell - sell) / sell <= 2e-3;
    if (sameSell && buy < sell) return buy;
  }
  return void 0;
};
var parseSudanAkhbarArticle = (html) => {
  const text2 = htmlToText(html);
  const title = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const blockStart = text2.search(/متوسط\s*(اسعار|أسعار)\s*العملات/i);
  const scope = blockStart >= 0 ? text2.slice(blockStart) : text2;
  const rates = [];
  const seen = /* @__PURE__ */ new Set();
  const tableRates = parseMarkdownSellTable(html);
  const htmlTables = parseArticleTables(html);
  htmlTables.forEach((v, code) => {
    const current = tableRates.get(code);
    if (!current?.sell) {
      tableRates.set(code, v);
      return;
    }
    if (!current.buy && v.buy && v.buy < current.sell) {
      tableRates.set(code, { sell: current.sell, buy: v.buy });
    }
    if (!current.buy && v.sell && v.sell < current.sell) {
      tableRates.set(code, { sell: current.sell, buy: v.sell });
    }
  });
  const NUM = "([0-9][0-9,]{2,}(?:\\.[0-9]+)?)";
  const patternsFor = (source) => [
    {
      // «10200 جنيه للشراء و10393.1747 جنيه للبيع» → the sell price
      re: new RegExp(
        source + `\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0634\u0631\u0627\u0621\\s*\u0648\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`,
        "i"
      ),
      pick: 2
    },
    {
      // «10200 و10393 للبيع»
      re: new RegExp(
        source + `\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0648\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`,
        "i"
      ),
      pick: 2
    },
    {
      // «10393.1747 ( ارتفاع سعر متوسط )» → the market average table
      re: new RegExp(source + `\\s*${NUM}\\s*\\(\\s*(?:\u0627\u0631\u062A\u0641\u0627\u0639|\u0627\u0646\u062E\u0641\u0627\u0636)`),
      pick: 1
    },
    {
      // «13662.3000 جنيهاً للبيع»
      re: new RegExp(source + `\\s*${NUM}\\s*(?:\u062C\u0646\u064A\u0647[\u0627\u064B]?)?\\s*\u0644\u0644\u0628\u064A\u0639`),
      pick: 1
    },
    {
      // plain «الدولار الامريكي 10200 جنيها»
      re: new RegExp(source + `\\s*${NUM}`),
      pick: 1
    }
  ];
  for (const { re, code } of AR_LABEL_TO_CODE) {
    if (seen.has(code)) continue;
    let value = null;
    const fromTable = tableRates.get(code);
    const sentences = text2.split(/[!؟\n]+|\.\s+/).map((x) => x.trim()).filter(Boolean);
    const currentOnly = sentences.filter((t) => re.test(t) && !isHistoricalSentence(t)).join(". ");
    const bs = buySellFor(currentOnly, re) || buySellFor(scope, re) || buySellFor(text2, re);
    if (fromTable?.sell) {
      const sell = fromTable.sell;
      const buy = fromTable.buy && fromTable.buy < sell ? fromTable.buy : pairedBuy(text2, sell, re);
      rates.push({ code, official: null, parallel: sell, buy, sell });
      seen.add(code);
      continue;
    }
    if (bs) {
      rates.push({ code, official: null, parallel: bs.sell, buy: bs.buy, sell: bs.sell });
      seen.add(code);
      continue;
    }
    for (const { re: candidate, pick } of patternsFor(re.source)) {
      const m = scope.match(candidate) || text2.match(candidate);
      if (!m) continue;
      const parsedValue = toNumber(m[pick] ?? m[1]);
      if (parsedValue === null || parsedValue < 100 || parsedValue >= 15e5) continue;
      value = parsedValue;
      break;
    }
    if (value === null) continue;
    rates.push({ code, official: null, parallel: value });
    seen.add(code);
  }
  const publishedAt = parseArabicPublishedAt(text2.slice(0, Math.max(400, text2.indexOf("\u0645\u0635\u062F\u0631 \u0627\u0644\u062E\u0628\u0631") + 200))) || parseArabicPublishedAt(text2);
  return { rates, publishedAt, title: title || void 0 };
};
var BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ar,en-US;q=0.7,en;q=0.6",
  Referer: "https://www.google.com/",
  "Cache-Control": "no-cache"
};
var SUDANAKHBAR_HOME = "https://www.sudanakhbar.com/business-news/currency-rates-prices";
var SUDANAKHBAR_FEED = "https://www.sudanakhbar.com/business-news/currency-rates-prices/feed";
var MAX_ARTICLE_AGE_MS = 36 * 60 * 60 * 1e3;
var RATES_ARTICLE_URL = (process.env.RATES_ARTICLE_URL || "").trim();
var READER = (url) => `https://r.jina.ai/${url}`;
var fetchViaReader = async (url, timeoutMs = 9e3) => {
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), timeoutMs);
    const res = await fetch(READER(url), {
      signal: c.signal,
      headers: {
        Accept: "text/plain",
        "X-Return-Format": "text",
        /*
         * ملاحظة مهمة (تحقّق حيّ 2026-11-03): بدون هذه الترويسة كان القارئ
         * يُرجع **نسخة مخزّنة قديمة** من صفحة أسعار اليوم (ظهر 10200 وهو سعر
         * عروض أدنى ذُكرت في المقال) بينما الصفحة نفسها فيها 10500.
         */
        "X-No-Cache": "true"
      }
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const text2 = await res.text();
    return text2.length > 200 ? text2 : null;
  } catch {
    return null;
  }
};
var fetchSudanAkhbarViaReader = async (diag = []) => {
  for (const q2 of ["\u0633\u0639\u0631 \u0627\u0644\u062F\u0648\u0644\u0627\u0631", "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A"]) {
    const raw = await fetchViaReader(
      `https://www.sudanakhbar.com/wp-json/wp/v2/posts?search=${encodeURIComponent(q2)}&per_page=5&_fields=id,date_gmt,link,title,content`
    );
    if (!raw) {
      diag.push({ method: `reader:wp-json:${q2}`, ok: false, detail: "proxy unavailable" });
      continue;
    }
    try {
      const start = raw.indexOf("[");
      const posts = JSON.parse(raw.slice(start));
      const picked = pickArticleFromPosts(posts, `reader:wp-json:${q2}`, diag);
      if (picked) return picked;
    } catch {
      diag.push({ method: `reader:wp-json:${q2}`, ok: false, detail: "unparseable json" });
    }
  }
  const listing = await fetchViaReader(SUDANAKHBAR_HOME);
  if (!listing) {
    diag.push({ method: "reader:listing", ok: false, detail: "proxy unavailable" });
    return null;
  }
  const linkRe = /(https:\/\/www\.sudanakhbar\.com\/\d{6,})/g;
  const seen = /* @__PURE__ */ new Set();
  const candidates = [];
  let m;
  while ((m = linkRe.exec(listing)) && candidates.length < 6) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      candidates.push(m[1]);
    }
  }
  const compact = listing.replace(/\s+/g, " ");
  const ranked = candidates.sort((a, b) => {
    const near = (u) => {
      const i = compact.indexOf(u);
      const window = i >= 0 ? compact.slice(i, i + 260) : "";
      return /السوق السوداء|الموازي|سعر الدولار/.test(window) ? 0 : 1;
    };
    return near(a) - near(b);
  });
  for (const url of ranked.slice(0, 3)) {
    const article = await fetchViaReader(url);
    if (!article) {
      diag.push({ method: "reader:article", ok: false, detail: url });
      continue;
    }
    const parsed = parseSudanAkhbarArticle(article);
    if (parsed.rates.length < 3) {
      diag.push({ method: "reader:article", ok: false, detail: "no rate table" });
      continue;
    }
    diag.push({ method: "reader:article", ok: true, detail: `${parsed.rates.length} rates` });
    return { rates: parsed.rates, publishedAt: parsed.publishedAt, title: parsed.title, url };
  }
  return null;
};
var pickArticleFromPosts = (posts, method, diag) => {
  for (const post of posts) {
    const title = String(post?.title?.rendered || "").replace(/<[^>]+>/g, " ").trim();
    const html = String(post?.content?.rendered || "");
    const parsed = parseSudanAkhbarArticle(html);
    if (parsed.rates.length < 3) continue;
    const publishedAt = post?.date_gmt ? (/* @__PURE__ */ new Date(`${post.date_gmt}Z`)).toISOString() : parsed.publishedAt;
    diag.push({ method, ok: true, detail: `${parsed.rates.length} rates \xB7 ${post?.link || ""}` });
    return { rates: parsed.rates, publishedAt, title: title || void 0, url: post?.link };
  }
  diag.push({ method, ok: false, detail: "no post with a rate table" });
  return null;
};
var fetchSudanAkhbarViaApi = async (diag, opts = {}) => {
  const queries = opts.fast ? ["\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A"] : ["\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A", "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0633\u0648\u062F\u0627\u0621", "\u0633\u0639\u0631 \u0627\u0644\u062F\u0648\u0644\u0627\u0631", "\u0627\u0644\u0639\u0645\u0644\u0627\u062A"];
  for (const q2 of queries) {
    try {
      const url = `https://www.sudanakhbar.com/wp-json/wp/v2/posts?search=${encodeURIComponent(q2)}&per_page=6&_fields=id,date,date_gmt,link,title,content`;
      let posts = null;
      for (const attempt of [1]) {
        try {
          const c = new AbortController();
          const t = setTimeout(() => c.abort(), 7e3);
          const res = await fetch(url, { signal: c.signal, headers: BROWSER_HEADERS });
          clearTimeout(t);
          if (res.ok) {
            posts = await res.json().catch(() => null);
            if (Array.isArray(posts) && posts.length) break;
          } else {
            diag.push({ method: `wp-json:${q2}#${attempt}`, ok: false, detail: `HTTP ${res.status}` });
          }
        } catch (err) {
          diag.push({ method: `wp-json:${q2}#${attempt}`, ok: false, detail: err.name });
        }
      }
      if (!posts || !posts.length) {
        const raw = await fetchViaReader(url, 9e3);
        if (raw) {
          const a = raw.indexOf("[");
          const b = raw.lastIndexOf("]");
          if (a >= 0 && b > a) {
            try {
              posts = JSON.parse(raw.slice(a, b + 1));
            } catch {
              posts = null;
            }
          }
        }
      }
      if (!posts || !posts.length) {
        diag.push({ method: `wp-json:${q2}`, ok: false, detail: "empty list" });
        continue;
      }
      if (!Array.isArray(posts) || !posts.length) {
        diag.push({ method: `wp-json:${q2}`, ok: false, detail: "empty list" });
        continue;
      }
      const marketScore = (p) => {
        const t = String(p?.title?.rendered || "");
        if (/السوق\s*(الموازي|السوداء)/.test(t)) return 0;
        if (/الدولار|العملات/.test(t)) return 1;
        return 2;
      };
      const sorted = [...posts].sort(
        (a, b) => marketScore(a) - marketScore(b) || Date.parse(b?.date_gmt || 0) - Date.parse(a?.date_gmt || 0)
      );
      const currencyPosts = sorted.filter((p) => {
        const t = String(p?.title?.rendered || "");
        const isCurrency = /(العملات|الدولار|السوق\s*(الموازي|السوداء)|اسعار|أسعار)/.test(t);
        const isBankOnly = /بنوك|مصارف/.test(t) && !/الموازي|السوداء/.test(t);
        return isCurrency && !isBankOnly;
      });
      const pool2 = (currencyPosts.length ? currencyPosts : sorted).slice(0, 6);
      const withTables = pool2.map((post) => ({ post, parsed: parseSudanAkhbarArticle(String(post?.content?.rendered || "")) })).filter((x) => x.parsed.rates.length >= 3).sort((a, b) => Date.parse(b.post?.date_gmt || 0) - Date.parse(a.post?.date_gmt || 0));
      if (withTables.length) {
        const { post, parsed } = withTables[0];
        const title = String(post?.title?.rendered || "").replace(/<[^>]+>/g, " ").trim();
        diag.push({ method: `wp-json:${q2}`, ok: true, detail: `${parsed.rates.length} rates \xB7 ${post?.link || ""}` });
        return {
          rates: parsed.rates,
          publishedAt: post?.date_gmt ? (/* @__PURE__ */ new Date(`${post.date_gmt}Z`)).toISOString() : parsed.publishedAt,
          title: title || void 0,
          url: post?.link
        };
      }
      diag.push({ method: `wp-json:${q2}`, ok: false, detail: "no post with a rate table" });
    } catch (err) {
      diag.push({ method: `wp-json:${q2}`, ok: false, detail: err.name });
    }
  }
  return null;
};
var ARTICLE_TTL_MS = 5 * 60 * 1e3;
var articleCache = null;
var fetchSudanAkhbarFeed = async (diag = []) => {
  const read = async (feedUrl) => {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 6e3);
    try {
      const res = await fetch(feedUrl, {
        signal: c.signal,
        headers: { ...BROWSER_HEADERS, Accept: "application/rss+xml, application/xml, text/xml, */*" }
      });
      if (!res.ok) return null;
      const xml2 = await res.text();
      return xml2.length > 200 ? xml2 : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  };
  let xml = await read(SUDANAKHBAR_FEED);
  if (!xml) {
    xml = await fetchViaReader(SUDANAKHBAR_FEED, 8e3);
  }
  if (!xml) {
    diag.push({ method: "feed", ok: false, detail: "unavailable" });
    return [];
  }
  const items = [];
  const itemRe = /<item[\s>][\s\S]*?<\/item>/gi;
  const blocks = xml.match(itemRe) || [];
  for (const block of blocks.slice(0, 8)) {
    const link = (block.match(/<link>\s*([^<]+?)\s*<\/link>/i)?.[1] || "").trim();
    const when = (block.match(/<pubDate>\s*([^<]+?)\s*<\/pubDate>/i)?.[1] || "").trim();
    const title = (block.match(/<title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i)?.[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!/\/\d{6,}/.test(link)) continue;
    const publishedAt = when ? new Date(when).toISOString() : void 0;
    if (/بنوك|مصارف/.test(title) && !/الموازي|السوداء/.test(title)) continue;
    items.push({ url: link, publishedAt, title });
  }
  items.sort((a, b) => Date.parse(b.publishedAt || "0") - Date.parse(a.publishedAt || "0"));
  diag.push({ method: "feed", ok: items.length > 0, detail: `${items.length} articles` });
  return items;
};
var fetchPinnedArticle = async (url, diag = []) => {
  const key = `pinned:${url}`;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 5e3);
    const res = await fetch(url, { signal: c.signal, headers: BROWSER_HEADERS });
    clearTimeout(t);
    if (res.ok) {
      const html = await res.text();
      const parsed = parseSudanAkhbarArticle(html);
      if (parsed.rates.length >= 3) {
        diag.push({ method: key, ok: true, detail: `${parsed.rates.length} rates` });
        return { rates: parsed.rates, url, publishedAt: parsed.publishedAt, title: parsed.title };
      }
      diag.push({ method: key, ok: false, detail: "no rate table in pinned article" });
    } else {
      diag.push({ method: key, ok: false, detail: `HTTP ${res.status}` });
    }
  } catch (err) {
    diag.push({ method: key, ok: false, detail: err.name });
  }
  const raw = await fetchViaReader(url, 9e3);
  if (raw) {
    const parsed = parseSudanAkhbarArticle(raw);
    if (parsed.rates.length >= 3) {
      diag.push({ method: `${key}:reader`, ok: true, detail: `${parsed.rates.length} rates` });
      return { rates: parsed.rates, url, publishedAt: parsed.publishedAt, title: parsed.title };
    }
    diag.push({ method: `${key}:reader`, ok: false, detail: "no rate table" });
  }
  return null;
};
var fetchSudanAkhbarArticle = async (diag = [], opts = {}) => {
  if (articleCache && Date.now() - articleCache.at < ARTICLE_TTL_MS) {
    if (articleCache.value) diag.push({ method: "cache", ok: true, detail: "article cached" });
    return articleCache.value;
  }
  const store = (value) => {
    articleCache = { at: Date.now(), value };
    return value;
  };
  if (RATES_ARTICLE_URL) {
    const pinned = await fetchPinnedArticle(RATES_ARTICLE_URL, diag);
    if (pinned?.rates.length) return store(pinned);
  }
  const feed = await fetchSudanAkhbarFeed(diag);
  if (feed.length) {
    const freshest = feed.find((it) => {
      if (!it.publishedAt) return true;
      return Date.now() - Date.parse(it.publishedAt) <= MAX_ARTICLE_AGE_MS;
    });
    if (freshest) {
      const article = await fetchPinnedArticle(freshest.url, diag);
      if (article?.rates.length) {
        return store({
          ...article,
          publishedAt: freshest.publishedAt || article.publishedAt,
          title: article.title || freshest.title,
          url: freshest.url
        });
      }
    } else {
      diag.push({ method: "feed:freshness", ok: false, detail: "no article from today" });
    }
  }
  const viaApi = await fetchSudanAkhbarViaApi(diag, opts);
  if (viaApi) return store(viaApi);
  if (opts.fast) return store(await fetchSudanAkhbarViaReader(diag));
  try {
    const c1 = new AbortController();
    const t1 = setTimeout(() => c1.abort(), 9e3);
    const listing = await fetch(SUDANAKHBAR_HOME, { signal: c1.signal, headers: BROWSER_HEADERS });
    clearTimeout(t1);
    if (!listing.ok) {
      diag.push({ method: "listing", ok: false, detail: `HTTP ${listing.status}` });
      return store(await fetchSudanAkhbarViaReader(diag));
    }
    const html = await listing.text();
    const linkRe = /href="(https:\/\/www\.sudanakhbar\.com\/\d{6,})"[^>]*>([^<]{10,200})</g;
    const candidates = [];
    let m;
    while (m = linkRe.exec(html)) {
      if (/السوق السوداء|الموازي|سعر الدولار|العملات/.test(m[2])) {
        candidates.push({ url: m[1], title: m[2].trim() });
        if (candidates.length >= 3) break;
      }
    }
    if (!candidates.length) {
      diag.push({ method: "listing", ok: false, detail: "no matching article links" });
      return store(await fetchSudanAkhbarViaReader(diag));
    }
    for (const candidate of candidates) {
      const c2 = new AbortController();
      const t2 = setTimeout(() => c2.abort(), 9e3);
      const article = await fetch(candidate.url, { signal: c2.signal, headers: BROWSER_HEADERS });
      clearTimeout(t2);
      if (!article.ok) {
        diag.push({ method: "article", ok: false, detail: `HTTP ${article.status}` });
        continue;
      }
      const parsed = parseSudanAkhbarArticle(await article.text());
      if (parsed.rates.length < 3) {
        diag.push({ method: "article", ok: false, detail: "no rate table" });
        continue;
      }
      diag.push({ method: "article", ok: true, detail: `${parsed.rates.length} rates` });
      return store({
        rates: parsed.rates,
        publishedAt: parsed.publishedAt,
        title: parsed.title || candidate.title,
        url: candidate.url
      });
    }
    return store(await fetchSudanAkhbarViaReader(diag));
  } catch (err) {
    diag.push({ method: "listing", ok: false, detail: err.name });
    return store(null);
  }
};
var fetchLiveRates = async () => {
  const akhbar = await fetchSudanAkhbarSnapshot();
  if (akhbar?.rates.length) return akhbar;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9e3);
    const res = await fetch(SOURCE_URL, { signal: controller.signal, headers: BROWSER_HEADERS });
    clearTimeout(timer);
    if (res.ok) {
      const html = await res.text();
      const rates = parseAlsougRates(html);
      if (rates.length) {
        return {
          rates,
          source: SOURCE_NAME,
          sourceUrl: SOURCE_URL,
          fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
          stale: false
        };
      }
    }
  } catch {
  }
  return null;
};
var fetchSudanAkhbarSnapshot = async (diag = [], opts = { fast: true }) => {
  const article = await fetchSudanAkhbarArticle(diag, opts);
  if (!article?.rates.length) return null;
  return {
    rates: article.rates.filter((r) => r.parallel !== null && r.parallel >= 100),
    source: BACKUP_SOURCE_NAME,
    sourceUrl: article.url || SUDANAKHBAR_HOME,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    stale: false,
    sourceUpdatedAt: article.publishedAt,
    sourceTitle: article.title
  };
};
var fetchAlsougSnapshot = async () => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9e3);
    const res = await fetch(SOURCE_URL, { signal: controller.signal, headers: BROWSER_HEADERS });
    clearTimeout(timer);
    if (!res.ok) return null;
    const rates = parseAlsougRates(await res.text());
    if (!rates.length) return null;
    return {
      rates,
      source: SOURCE_NAME,
      sourceUrl: SOURCE_URL,
      fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
      stale: false
    };
  } catch {
    return null;
  }
};
var cleanHtml = (t) => String(t || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#8217;|&rsquo;/g, "\u2019").replace(/\s+/g, " ").trim();
var fetchSudanAkhbarNews = async (limit = 6) => {
  const endpoints = [
    `https://www.sudanakhbar.com/wp-json/wp/v2/posts?per_page=${limit}&_fields=id,date_gmt,link,title`,
    `https://www.sudanakhbar.com/wp-json/wp/v2/posts?categories=1&per_page=${limit}&_fields=id,date_gmt,link,title`
  ];
  for (const url of endpoints) {
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 6e3);
      const res = await fetch(url, { signal: c.signal, headers: BROWSER_HEADERS });
      clearTimeout(t);
      if (!res.ok) continue;
      const json = await res.json();
      const items = (Array.isArray(json) ? json : []).map((p) => ({
        title: cleanHtml(p?.title?.rendered || ""),
        url: p?.link,
        publishedAt: p?.date_gmt ? `${p.date_gmt}Z` : void 0
      })).filter((x) => x.title.length > 12);
      if (items.length) return items.slice(0, limit);
    } catch {
    }
  }
  try {
    const raw = await fetchViaReader(
      `https://www.sudanakhbar.com/wp-json/wp/v2/posts?per_page=${limit}&_fields=id,date_gmt,link,title`,
      12e3
    );
    if (raw) {
      const start = raw.indexOf("[");
      const end = raw.lastIndexOf("]");
      if (start >= 0 && end > start) {
        const json = JSON.parse(raw.slice(start, end + 1));
        const items = (Array.isArray(json) ? json : []).map((p) => ({
          title: cleanHtml(p?.title?.rendered || p?.title || ""),
          url: p?.link,
          publishedAt: p?.date_gmt ? `${p.date_gmt}Z` : void 0
        })).filter((x) => x.title.length > 12);
        if (items.length) return items.slice(0, limit);
      }
    }
  } catch {
  }
  return [];
};
var fetchAllSources = async (diag = []) => {
  const [primary, backup] = await Promise.all([
    fetchAlsougSnapshot().catch(() => null),
    fetchSudanAkhbarSnapshot(diag).catch(() => null)
  ]);
  return [primary, backup].filter(Boolean);
};
var MAX_AGE_HOURS = 36;
var ageHours = (iso) => {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return (Date.now() - t) / 36e5;
};
var isSudanAkhbarSnapshot = (snap) => String(snap?.source || "").includes("sudanakhbar") || String(snap?.source || "").includes("\u0627\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646");
var isStale = (iso) => {
  const h = ageHours(iso);
  return h === null ? true : h > MAX_AGE_HOURS;
};
var BACKUP_SOURCE_NAME = "\u0627\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 (sudanakhbar.com)";
var RATES_SOURCE = {
  primary: { url: SUDANAKHBAR_HOME, name: BACKUP_SOURCE_NAME },
  backup: { url: SOURCE_URL, name: SOURCE_NAME }
};

// src/server/rateAnswer.ts
var AR_NAMES = {
  USD: "\u0627\u0644\u062F\u0648\u0644\u0627\u0631 \u0627\u0644\u0623\u0645\u0631\u064A\u0643\u064A",
  SAR: "\u0627\u0644\u0631\u064A\u0627\u0644 \u0627\u0644\u0633\u0639\u0648\u062F\u064A",
  AED: "\u0627\u0644\u062F\u0631\u0647\u0645 \u0627\u0644\u0625\u0645\u0627\u0631\u0627\u062A\u064A",
  EUR: "\u0627\u0644\u064A\u0648\u0631\u0648",
  EGP: "\u0627\u0644\u062C\u0646\u064A\u0647 \u0627\u0644\u0645\u0635\u0631\u064A",
  QAR: "\u0627\u0644\u0631\u064A\u0627\u0644 \u0627\u0644\u0642\u0637\u0631\u064A",
  TRY: "\u0627\u0644\u0644\u064A\u0631\u0629 \u0627\u0644\u062A\u0631\u0643\u064A\u0629",
  GBP: "\u0627\u0644\u062C\u0646\u064A\u0647 \u0627\u0644\u0625\u0633\u062A\u0631\u0644\u064A\u0646\u064A",
  OMR: "\u0627\u0644\u0631\u064A\u0627\u0644 \u0627\u0644\u0639\u0645\u0627\u0646\u064A",
  KWD: "\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u0643\u0648\u064A\u062A\u064A",
  BHD: "\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u0628\u062D\u0631\u064A\u0646\u064A",
  RUB: "\u0627\u0644\u0631\u0648\u0628\u0644 \u0627\u0644\u0631\u0648\u0633\u064A",
  CNY: "\u0627\u0644\u064A\u0648\u0627\u0646 \u0627\u0644\u0635\u064A\u0646\u064A"
};
var AR_CODES_RE = /دولار|ريال|درهم|يورو|جنيه\s*مصري|إسترليني|استرليني|ليرة|دينار/i;
var CODE_ORDER = ["USD", "SAR", "AED", "EUR", "EGP", "QAR", "GBP", "OMR", "KWD", "BHD", "TRY", "RUB", "CNY"];
var money = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
var sortRates = (rates) => [...rates].sort(
  (a, b) => (CODE_ORDER.indexOf(a.code) + 1 || 99) - (CODE_ORDER.indexOf(b.code) + 1 || 99)
);
var describeSourceDate = (iso, now = Date.now()) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const tz = { timeZone: "Africa/Khartoum" };
  const time = d.toLocaleTimeString("ar-SD", { hour: "2-digit", minute: "2-digit", ...tz });
  const day = d.toLocaleDateString("ar-SD", { day: "numeric", month: "long", ...tz });
  const fmtDay = (x) => x.toLocaleDateString("en-CA", { timeZone: "Africa/Khartoum" });
  const sameDay = fmtDay(new Date(now)) === fmtDay(d);
  return `${day} ${time} (${sameDay ? "\u0627\u0644\u064A\u0648\u0645" : describeAgeAr(iso, now)})`;
};
var SOURCE_ALIASES = [
  { name: "alsoug", re: /alsoug|سوق\s*السودان|البديل/i },
  { name: "sudanakhbar", re: /أخبار\s*السودان|اخبار\s*السودان|سودان\s*أخبار|sudanakhbar/i }
];
var describeAgeAr = (iso, now = Date.now()) => {
  if (!iso) return "\u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "\u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641";
  const mins = Math.max(0, Math.round((now - t) / 6e4));
  const d = (n) => n.toLocaleString("ar-EG");
  if (mins < 1) return "\u0627\u0644\u0622\u0646";
  if (mins < 60) return `\u0642\u0628\u0644 ${d(mins)} \u062F\u0642\u064A\u0642\u0629`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  if (hours < 24) {
    const base = hours === 1 ? "\u0642\u0628\u0644 \u0633\u0627\u0639\u0629" : hours === 2 ? "\u0642\u0628\u0644 \u0633\u0627\u0639\u062A\u064A\u0646" : `\u0642\u0628\u0644 ${d(hours)} \u0633\u0627\u0639\u0627\u062A`;
    return rest ? `${base} \u0648${d(rest)} \u062F\u0642\u064A\u0642\u0629` : base;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) return "\u0642\u0628\u0644 \u064A\u0648\u0645";
  if (days === 2) return "\u0642\u0628\u0644 \u064A\u0648\u0645\u064A\u0646";
  return `\u0642\u0628\u0644 ${d(days)} \u0623\u064A\u0627\u0645`;
};
var isCalcQuery = (msg) => {
  const money3 = /(دولار|ريال|درهم|يورو|جنيه|عملة|عملات)/i.test(msg);
  if (!money3) return false;
  const explicitRate = /(كم\s*سعر|سعر\s*(اليوم|الآن|هسي|السوق)|أسعار\s*(اليوم|العملات)|جدول\s*(الأسعار|العملات)|قائمة\s*الأسعار)/i.test(
    msg
  );
  if (explicitRate) return false;
  const margin = /(هامش|ربح|خسارة|زكاة|زكاه|نسبة|خصم|في\s*المية|بالمية|٪|%)/i.test(msg);
  const deal = /(اشتريت|شريت|بعت|أبيع|ابيع|أشتري|اشتري|تكلفة|ربحي)/i.test(msg);
  return (margin || deal) && /\d/.test(msg);
};
var isConversionQuery = (msg) => /\d/.test(msg) && /(كم|بكم|بكام|يساوي|تساوي|حوّل|حول|بالجنيه|جنيه\s*سوداني)/i.test(msg) && AR_CODES_RE.test(msg) && !isCalcQuery(msg);
var CURRENCY_KEYS = [
  [["\u0631\u064A\u0627\u0644 \u0633\u0639\u0648\u062F\u064A", "\u0627\u0644\u0633\u0639\u0648\u062F\u064A"], "SAR"],
  [["\u062F\u0631\u0647\u0645", "\u0627\u0644\u0625\u0645\u0627\u0631\u0627\u062A\u064A", "\u0627\u0644\u0627\u0645\u0627\u0631\u0627\u062A\u064A"], "AED"],
  [["\u064A\u0648\u0631\u0648"], "EUR"],
  [["\u0645\u0635\u0631\u064A", "\u0627\u0644\u0645\u0635\u0631\u064A"], "EGP"],
  [["\u0642\u0637\u0631\u064A", "\u0627\u0644\u0642\u0637\u0631\u064A"], "QAR"],
  [["\u0625\u0633\u062A\u0631\u0644\u064A\u0646\u064A", "\u0627\u0633\u062A\u0631\u0644\u064A\u0646\u064A", "\u0627\u0644\u0625\u0633\u062A\u0631\u0644\u064A\u0646\u064A"], "GBP"],
  [["\u0639\u0645\u0627\u0646\u064A", "\u0627\u0644\u0639\u0645\u0627\u0646\u064A"], "OMR"],
  [["\u0643\u0648\u064A\u062A\u064A", "\u0627\u0644\u0643\u0648\u064A\u062A\u064A"], "KWD"],
  [["\u0628\u062D\u0631\u064A\u0646\u064A", "\u0627\u0644\u0628\u062D\u0631\u064A\u0646\u064A"], "BHD"],
  [["\u0644\u064A\u0631\u0629", "\u0627\u0644\u062A\u0631\u0643\u064A\u0629", "\u062A\u0631\u0643\u064A"], "TRY"],
  [["\u0631\u0648\u0628\u0644"], "RUB"],
  [["\u064A\u0648\u0627\u0646"], "CNY"]
];
var codeFromMessage = (msg) => {
  const has = (w) => msg.includes(w);
  for (const [keys, code] of CURRENCY_KEYS) {
    if (keys.some(has)) return code;
  }
  return "USD";
};
var isFollowUpCalc = (msg) => {
  const ref = /(الحسبه|الحسبة|الحسابه|الحسابة|نفس الحسبة|نفس السؤال|نفس الحساب|الحسبه دي|دي بال)/i.test(msg);
  const other = /(بدل|بال|بـ|في|على)/i.test(msg) && AR_CODES_RE.test(msg);
  return ref || other && /(دي|de|دي\?)/i.test(msg) && AR_CODES_RE.test(msg);
};
var amountFromMessage = (msg) => {
  const m = msg.replace(/[,٬]/g, "").match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
};
var isRateQuery = (msg) => {
  if (isCalcQuery(msg)) return false;
  return /سعر|أسعار|اسعار|سوق\s*(الموازي|الأسود|السوداء)|دولار|ريال|درهم|يورو|جنيه\s*مصري|ليرة|عملة|عملات|صرف|تحويل|بنكك\s*سعر/i.test(
    msg
  ) || asksForSources(msg);
};
var asksForSources = (msg) => {
  if (SOURCE_ALIASES.some((s) => s.re.test(msg))) return true;
  return /المصدرين|المصادر|قارن|مقارنة|كل\s*المصادر|الموقعين|التقارير/i.test(msg);
};
var sourcesWanted = (msg) => {
  if (SOURCE_ALIASES[1].re.test(msg) && !SOURCE_ALIASES[0].re.test(msg)) return "backup";
  if (asksForSources(msg)) return "both";
  return "primary-first";
};
var priceLines = (snapshot) => sortRates((snapshot.rates || []).filter((r) => r.parallel || r.official)).map((r) => {
  const any = r;
  const buy = typeof any.buy === "number" ? any.buy : null;
  const sell = r.parallel ?? r.official;
  const bank = r.official ? ` (\u0627\u0644\u0628\u0646\u0643: ${money(r.official)})` : "";
  const both = buy !== null && Math.abs(buy - sell) >= 0.01 ? `\u0634 ${money(buy)} \xB7 \u0628 ${money(sell)}` : money(sell);
  return `\u2022 ${AR_NAMES[r.code] || r.code}: ${both} \u062C.\u0633${bank}`;
});
var formatRatesAnswer = (snapshot, opts = {}) => {
  if (!snapshot?.rates?.length) return null;
  const lines = priceLines(snapshot);
  const when = snapshot.fetchedAt ? new Date(snapshot.fetchedAt).toLocaleString("ar-SD", { timeZone: "Africa/Khartoum" }) : "";
  const age = describeAgeAr(snapshot.fetchedAt);
  const note = opts.changed === false ? `\u0645\u0644\u0627\u062D\u0638\u0629 \u0645\u0647\u0645\u0629: \u0642\u0627\u0631\u0646\u062A \u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0628\u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629 \u2014 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0645\u0627 \u0627\u062A\u063A\u064A\u0651\u0631\u062A\u060C \u064A\u0639\u0646\u064A \u0627\u0644\u0633\u0648\u0642 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0627 \u062A\u062D\u0631\u0651\u0643 \u0645\u0646 ${describeAgeAr(
    opts.previousAt
  )}.` : opts.changed === true ? "\u0641\u064A\u0647 \u062A\u062D\u0631\u0651\u0643 \u0641\u064A \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629." : "";
  const sourceDate = snapshot.sourceUpdatedAt ? `
\u0646\u064F\u0634\u0631\u062A \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631: ${describeSourceDate(snapshot.sourceUpdatedAt)}.` : "";
  return `\u062D\u0628\u0627\u0628\u0643 \u{1F44B} \u062F\u064A \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A (\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0623\u0633\u0648\u062F) \u0645\u0646 \u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0629 \u062D\u0642\u064A\u0642\u064A\u0629:
${lines.join("\n")}

\u0627\u0644\u0645\u0635\u062F\u0631: ${snapshot.source} \u2014 \u062A\u0645 \u0633\u062D\u0628 \u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0645\u0646 \u0627\u0644\u0645\u0648\u0642\u0639: ${age}${when ? ` (${when})` : ""}.${sourceDate}
` + (note ? `${note}
` : "") + `\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0631\u0633\u0645\u064A \u0644\u0644\u0628\u0646\u0643 \u0623\u0642\u0644 \u0645\u0646 \u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A\u060C \u0648\u0627\u0644\u062A\u0639\u0627\u0645\u0644 \u0641\u064A \u0627\u0644\u0633\u0648\u062F\u0627\u0646 \u0628\u064A\u0645\u0634\u064A \u0628\u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642.`;
};
var formatMultiSourceAnswer = (sources, opts = {}) => {
  if (!sources.length) {
    return "\u064A\u0627 \u062D\u0628\u064A\u0628\u0646\u0627\u060C \u062C\u0631\u0651\u0628\u062A \u0623\u0641\u062A\u062D \u0627\u0644\u0645\u0635\u062F\u0631\u064A\u0646 (\u0633\u0648\u0642 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 \u0648\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646) \u0647\u0633\u064A \u0648\u0645\u0627 \u0631\u062C\u0651\u0639\u0648\u0627 \u062C\u062F\u0648\u0644 \u0623\u0633\u0639\u0627\u0631 \u0635\u0627\u0644\u062D. \u062F\u064A \u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u0645\u0648\u0627\u0642\u0639 \u0646\u0641\u0633\u0647\u0627 \u0645\u0634 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629 \u2014 \u0628\u0646\u0639\u064A\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0643\u0644 \u0634\u0648\u064A\u0629\u060C \u0648\u062A\u0642\u062F\u0631 \u062A\u0634\u0648\u0641 \u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u062D\u0641\u0648\u0638\u0629 \u0645\u0646 \u0634\u0627\u0634\u0629 \xAB\u0627\u0644\u0639\u0645\u0644\u0627\u062A \u0648\u0627\u0644\u0635\u0631\u0641\xBB.";
  }
  const blocks = sources.map((s) => {
    const lines = priceLines(s);
    const published = s.sourceUpdatedAt ? ` \xB7 \u0646\u064F\u0634\u0631 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631: ${describeSourceDate(s.sourceUpdatedAt)}` : "";
    return `\u2014 ${s.source} \u2014
` + (lines.length ? lines.join("\n") : "\u2022 \u0645\u0627 \u0644\u0642\u064A\u062A \u062C\u062F\u0648\u0644 \u0623\u0633\u0639\u0627\u0631 \u0641\u064A \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0622\u0646") + `
\u0633\u062D\u0628 \u0627\u0644\u0642\u0631\u0627\u0621\u0629: ${describeAgeAr(s.fetchedAt)}${published}`;
  });
  const hasBuySell = sources.some(
    (s) => (s.rates || []).some((r) => typeof r.buy === "number" && Math.abs(r.buy - (r.parallel ?? 0)) >= 0.01)
  );
  const legend = hasBuySell ? "(\u0634 = \u0633\u0639\u0631 \u0627\u0644\u0634\u0631\u0627\u0621 \u0645\u0646 \u0627\u0644\u062A\u0627\u062C\u0631 \xB7 \u0628 = \u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639)\n" : "";
  const perSource = sources.map((s) => ({
    name: s.source,
    map: new Map(s.rates.filter((r) => r.parallel).map((r) => [r.code, r.parallel]))
  }));
  const comparisons = [];
  if (perSource.length >= 2) {
    for (const code of perSource[0].map.keys()) {
      const values = perSource.map((s) => ({ name: s.name, value: s.map.get(code) })).filter((v) => typeof v.value === "number");
      if (values.length < 2) continue;
      const min = Math.min(...values.map((v) => v.value));
      const max = Math.max(...values.map((v) => v.value));
      if (min === max) {
        comparisons.push(`\u2022 ${AR_NAMES[code] || code}: \u0627\u0644\u0645\u0635\u062F\u0631\u064A\u0646 \u0645\u062A\u0637\u0627\u0628\u0642\u064A\u0646 (${money(min)} \u062C.\u0633)`);
      } else {
        const gap = ((max - min) / min * 100).toFixed(1);
        comparisons.push(
          `\u2022 ${AR_NAMES[code] || code}: \u0641\u0631\u0642 ${gap}% \u0628\u064A\u0646 ${money(min)} \u0648${money(max)} \u062C.\u0633`
        );
      }
    }
  }
  return `\u062D\u0628\u0627\u0628\u0643 \u064A\u0627 \u063A\u0627\u0644\u064A \u{1F44B} \u0641\u062A\u062D\u062A \u0627\u0644\u0645\u0635\u062F\u0631\u064A\u0646 \u0648\u0633\u062D\u0628\u062A \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u0646\u0647\u0645 \u0647\u0633\u064A (\u0645\u0634 \u0645\u0646 \u0627\u0644\u0630\u0627\u0643\u0631\u0629):

${blocks.join("\n\n")}

` + (comparisons.length ? `\u0645\u0642\u0627\u0631\u0646\u0629 \u0633\u0631\u064A\u0639\u0629:
${comparisons.join("\n")}

` : "") + (opts.storedAt ? `\u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u062D\u0641\u0648\u0638\u0629 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629 \u0643\u0627\u0646\u062A ${describeAgeAr(opts.storedAt)} \u2014 \u0648\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0641\u0648\u0642 \u0647\u064A \u0627\u0644\u0623\u062D\u062F\u062B.
` : "\n") + legend + `\u0646\u0635\u064A\u062D\u0629: \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0628\u062A\u062A\u063A\u064A\u0651\u0631 \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u064A\u0648\u0645\u060C \u0641\u0623\u0643\u0651\u062F \u0645\u0639 \u0627\u0644\u062A\u0627\u062C\u0631 \u0648\u0642\u062A \u0627\u0644\u062A\u0646\u0641\u064A\u0630.`;
};

// src/server/notifications.ts
import webpush from "web-push";
init_telegram();
init_ntfy();
var CONTACT = process.env.VAPID_CONTACT || "mailto:admin@sanad.sd";
var configured = false;
function initPush() {
  const envPublic = process.env.VAPID_PUBLIC_KEY;
  const envPrivate = process.env.VAPID_PRIVATE_KEY;
  if (envPublic && envPrivate) {
    webpush.setVapidDetails(CONTACT, envPublic, envPrivate);
    configured = true;
    return { publicKey: envPublic, privateKey: envPrivate };
  }
  const stored = db.getPushKeys();
  if (stored) {
    webpush.setVapidDetails(CONTACT, stored.publicKey, stored.privateKey);
    configured = true;
    return stored;
  }
  try {
    const generated = webpush.generateVAPIDKeys();
    db.savePushKeys(generated);
    webpush.setVapidDetails(CONTACT, generated.publicKey, generated.privateKey);
    configured = true;
    return generated;
  } catch (err) {
    console.warn("[push] VAPID initialisation failed:", err);
    return null;
  }
}
function getPublicKey() {
  const keys = initPush();
  return keys ? keys.publicKey : null;
}
async function notify(input) {
  if (input.dedupeKey) {
    await db.reloadNotifications().catch(() => {
    });
    const existing = db.getNotificationByDedupeKey(input.dedupeKey);
    if (existing) {
      if (input.pushOnDuplicate) {
        await sendPush(input, existing).catch((err) => {
          console.warn("[push] duplicate re-send failed:", err?.message || err);
        });
      }
      return existing;
    }
  }
  const apps = Array.from(
    /* @__PURE__ */ new Set([input.app, "admin", "client"])
  );
  if (input.tenantId) apps.push("merchant");
  let notification = null;
  for (const app of apps) {
    const created = db.createNotification({
      dedupeKey: app === input.app ? input.dedupeKey : input.dedupeKey ? `${input.dedupeKey}|${app}` : void 0,
      app,
      kind: input.kind,
      title: input.title,
      body: input.body,
      linkTab: input.linkTab,
      recipientToken: input.recipientToken,
      tenantId: input.tenantId
    });
    if (!notification) notification = created;
  }
  const primary = notification;
  await sendPush(input, primary).catch((err) => {
    console.warn("[push] send failed:", err?.message || err);
  });
  await db.flush({ lock: false }).catch(() => {
  });
  if (input.telegram !== false && telegramEnabledFor(input.kind)) {
    await sendTelegram(`*${input.title}*

${input.body}`).catch((err) => {
      console.warn("[telegram] send failed:", err?.message || err);
    });
  }
  if (input.ntfy !== false && ntfyEnabledFor(input.kind)) {
    await sendNtfy(input.title, input.body).catch((err) => {
      console.warn("[ntfy] send failed:", err?.message || err);
    });
  }
  return primary;
}
var pushDisabled = () => String(process.env.PUSH_NOTIFICATIONS || "disabled").trim().toLowerCase() !== "enabled";
async function sendPush(input, notification) {
  if (pushDisabled()) return;
  if (!configured && !initPush()) return;
  if (notification.app === "merchant" && !notification.tenantId) return;
  const subscriptions = db.getPushSubscriptions({
    app: input.app,
    tenantId: notification.app === "merchant" ? notification.tenantId : void 0
  }).filter((s) => {
    if (notification.app === "merchant" && notification.tenantId && s.tenantId !== notification.tenantId) return false;
    if (notification.recipientToken) return s.ownerToken === notification.recipientToken;
    return true;
  });
  if (subscriptions.length === 0) return;
  const payload = JSON.stringify({
    title: input.title,
    body: input.pushBody ?? input.body,
    icon: "/icons/sanad-icon-192.png",
    badge: "/icons/sanad-favicon-96.png",
    url: buildUrl(input.app, input.linkTab, input.pushData),
    tag: notification.id,
    kind: input.kind,
    ...input.pushData || {}
  });
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          payload,
          { TTL: 3600, timeout: 5e3 }
        );
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          db.deletePushSubscription(sub.endpoint);
        } else {
          console.warn("[push] delivery error:", err?.statusCode, err?.message);
        }
      }
    })
  );
}
function buildUrl(app, linkTab, extra) {
  if (extra?.url) return String(extra.url);
  const base = `/?app=${app}`;
  return linkTab ? `${base}&tab=${encodeURIComponent(linkTab)}` : base;
}
async function notifyLowStock(tenantId, opts = {}) {
  const alerts = db.syncInventoryAlerts(tenantId);
  const relevant = opts.branchId ? alerts.filter((a) => a.branchId === opts.branchId) : alerts;
  const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  let sent = 0;
  const fresh = [];
  for (const alert of relevant) {
    const key = `low_stock:${alert.productId}:${alert.branchId}:${day}`;
    if (db.hasNotificationKey(key)) continue;
    const title = alert.currentQuantity === 0 ? "\u0646\u0641\u0627\u062F \u0635\u0646\u0641 \u0645\u0646 \u0627\u0644\u0645\u062E\u0632\u0648\u0646" : "\u0646\u0642\u0635 \u0641\u064A \u0627\u0644\u0645\u062E\u0632\u0648\u0646";
    const body = `${alert.productName} \u2014 \u0627\u0644\u0645\u062A\u0628\u0642\u064A ${alert.currentQuantity} \u0641\u0642\u0637 \u0641\u064A ${alert.branchName} (\u062D\u062F \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0637\u0644\u0628 ${alert.reorderPoint}).`;
    await notify({
      app: "merchant",
      kind: "low_stock",
      title,
      body,
      linkTab: "inventory",
      tenantId,
      dedupeKey: key,
      ntfy: false,
      /*
       * لا تليجرام لكل صنف: فحص واحد قد يجد عشرة أصناف فيصل عشر رسائل في
       * ثانية — وهي الشكوى نفسها. التجميع يحدث أدناه برسالة واحدة.
       */
      telegram: false
    });
    fresh.push(body);
    sent++;
  }
  if (fresh.length > 0 && telegramEnabledFor("low_stock")) {
    const summaryKey = `low_stock_state:${tenantId}`;
    await db.reloadNotifications().catch(() => {
    });
    if (!db.hasNotificationKey(summaryKey)) {
      const outOfStock = fresh.filter((l) => l.includes("\u0627\u0644\u0645\u062A\u0628\u0642\u064A 0 ")).length;
      const head = fresh.slice(0, 4).map((l) => `\u2022 ${l}`).join("\n");
      const rest = fresh.length > 4 ? `
\u2022 \u0648${fresh.length - 4} \u0635\u0646\u0641\u0627\u064B \u0622\u062E\u0631 \u0641\u064A \u062A\u0628\u0648\u064A\u0628 \u0627\u0644\u0645\u062E\u0632\u0648\u0646` : "";
      await notify({
        app: "merchant",
        kind: "low_stock",
        title: outOfStock > 0 ? `\u062A\u0646\u0628\u064A\u0647 \u0645\u062E\u0632\u0648\u0646 \u2014 ${fresh.length} \u0635\u0646\u0641\u0627\u064B (${outOfStock} \u0646\u0627\u0641\u062F)` : `\u062A\u0646\u0628\u064A\u0647 \u0645\u062E\u0632\u0648\u0646 \u2014 ${fresh.length} \u0635\u0646\u0641\u0627\u064B`,
        body: `${head}${rest}`,
        linkTab: "inventory",
        tenantId,
        dedupeKey: summaryKey,
        ntfy: false
      });
      await db.flush({ lock: false }).catch(() => {
      });
    }
  }
  if (fresh.length > 0 && opts.push === true && ntfyEnabledFor("low_stock")) {
    const head = fresh.slice(0, 4).join("\n\u2022 ");
    const rest = fresh.length > 4 ? `
\u2022 \u0648${fresh.length - 4} \u0635\u0646\u0641\u0627\u064B \u0622\u062E\u0631 \u0641\u064A \u062A\u0628\u0648\u064A\u0628 \u0627\u0644\u0645\u062E\u0632\u0648\u0646` : "";
    await sendNtfy(
      fresh.some((l) => l.includes("\u0627\u0644\u0645\u062A\u0628\u0642\u064A 0 ")) ? "\u0646\u0641\u0627\u062F \u0623\u0635\u0646\u0627\u0641 \u0645\u0646 \u0627\u0644\u0645\u062E\u0632\u0648\u0646" : "\u0646\u0642\u0635 \u0641\u064A \u0627\u0644\u0645\u062E\u0632\u0648\u0646",
      `\u2022 ${head}${rest}`,
      { priority: 4, tags: "warning" }
    ).catch(() => {
    });
  }
  return sent;
}
async function notifySubscriptionExpiry() {
  const tenants = db.getSchema().tenants;
  const now = Date.now();
  let sent = 0;
  for (const tenant of tenants) {
    const expires = new Date(tenant.subscriptionExpiresAt).getTime();
    if (!Number.isFinite(expires)) continue;
    const daysLeft = Math.ceil((expires - now) / (24 * 60 * 60 * 1e3));
    let stage = null;
    if (daysLeft <= 0) stage = "expired";
    else if (daysLeft === 1) stage = "d1";
    else if (daysLeft === 3) stage = "d3";
    else if (daysLeft === 7) stage = "d7";
    if (!stage) continue;
    const key = `subscription:${tenant.id}:${stage}:${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`;
    if (db.hasNotificationKey(key)) continue;
    await notify({
      app: "merchant",
      kind: "subscription",
      title: stage === "expired" ? "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0627\u0634\u062A\u0631\u0627\u0643\u0643 \u2014 \u062E\u062F\u0645\u062A\u0643 \u062A\u0639\u0645\u0644" : `\u0627\u0634\u062A\u0631\u0627\u0643\u0643 \u064A\u0646\u062A\u0647\u064A \u0628\u0639\u062F ${daysLeft} ${daysLeft === 1 ? "\u064A\u0648\u0645" : "\u0623\u064A\u0627\u0645"}`,
      /*
       * لا نُهدد بالإيقاف: السياسة «تمديد بلا إيقاف». الرسالة تطمئن التاجر
       * أن متجره يعمل، وتذكّره أن المبلغ يتراكم كمؤجل يُسدَّد لاحقاً.
       */
      body: stage === "expired" ? `\xAB${tenant.tradeName || tenant.name}\xBB \u2014 \u0627\u0646\u062A\u0647\u062A \u0627\u0644\u0645\u062F\u0629 \u0648\u0645\u062A\u062C\u0631\u0643 \u064A\u0639\u0645\u0644 \u0643\u0627\u0644\u0645\u0639\u062A\u0627\u062F. \u062C\u062F\u0651\u062F \u0645\u062A\u0649 \u0627\u0633\u062A\u0637\u0639\u062A\u060C \u0648\u064A\u064F\u0633\u062C\u064E\u0651\u0644 \u0645\u0627 \u0628\u0639\u062F \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0643\u0645\u0628\u0644\u063A \u0645\u0624\u062C\u0644 \u064A\u064F\u0633\u062F\u064E\u0651\u062F \u0645\u0639 \u0627\u0644\u062A\u0645\u062F\u064A\u062F.` : `\xAB${tenant.tradeName || tenant.name}\xBB \u2014 \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 ${new Date(tenant.subscriptionExpiresAt).toLocaleDateString("ar-EG")}. \u0645\u062A\u062C\u0631\u0643 \u0644\u0646 \u064A\u062A\u0648\u0642\u0641\u061B \u062C\u062F\u0651\u062F \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u0646\u0627\u0633\u0628.`,
      linkTab: "subscription",
      tenantId: tenant.id,
      dedupeKey: key
    });
    if (stage === "expired") {
      const adminKey = `subscription-admin:${tenant.id}:${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`;
      if (!db.hasNotificationKey(adminKey)) {
        await notify({
          app: "admin",
          kind: "subscription",
          title: "\u0627\u0634\u062A\u0631\u0627\u0643 \u062A\u0627\u062C\u0631 \u0645\u0646\u062A\u0647\u064D",
          body: `\xAB${tenant.tradeName || tenant.name}\xBB \u2014 ${tenant.city} \u2022 \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u0627\u0628\u0639\u0629 \u062A\u062C\u062F\u064A\u062F.`,
          linkTab: "payments_queue",
          tenantId: tenant.id,
          dedupeKey: adminKey
        });
      }
    }
    sent++;
  }
  return sent;
}
async function runNotificationScan(opts = {}) {
  let lowStock = 0;
  const seen = /* @__PURE__ */ new Set();
  for (const tenant of db.getSchema().tenants) {
    if (seen.has(tenant.id)) continue;
    seen.add(tenant.id);
    try {
      lowStock += await notifyLowStock(tenant.id, { push: opts.push === true });
    } catch (err) {
      console.warn("[notify] low stock scan failed:", err);
    }
  }
  let subscriptions = 0;
  try {
    subscriptions = await notifySubscriptionExpiry();
  } catch (err) {
    console.warn("[notify] subscription scan failed:", err);
  }
  return { lowStock, subscriptions };
}

// src/server/rateAlerts.ts
init_telegram();
init_ntfy();
var THRESHOLD_PERCENT = 0.5;
var WATCHED = ["USD", "SAR", "AED", "EUR", "EGP"];
var RECIPIENTS = String(
  process.env.WHATSAPP_ALERT_PHONE || process.env.WHATSAPP_ALERT_RECIPIENTS || ""
).split(",").map((item) => item.trim()).filter(Boolean).map((item) => {
  const [rawPhone, rawKey] = item.split(":");
  return {
    phone: (rawPhone || "").replace(/[^\d]/g, ""),
    key: (rawKey || process.env.WHATSAPP_CALLMEBOT_KEY || "").trim()
  };
}).filter((r) => r.phone.length >= 9);
var CALLMEBOT_KEY = process.env.WHATSAPP_CALLMEBOT_KEY || "";
var API_URL2 = process.env.WHATSAPP_API_URL || "https://api.callmebot.com/whatsapp.php";
var QUOTA_MARKERS = ["full", "limit", "quota", "not allowed", "blocked", "invalid apikey"];
var sendWhatsAppTo = async (text2, recipient) => {
  if (!recipient.phone || !recipient.key) return { ok: false, reason: "NOT_CONFIGURED" };
  try {
    const url = `${API_URL2}?phone=${encodeURIComponent(recipient.phone)}&text=${encodeURIComponent(text2)}&apikey=${encodeURIComponent(recipient.key)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8e3);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    const body = (await res.text().catch(() => "")).toLowerCase();
    if (QUOTA_MARKERS.some((m) => body.includes(m))) return { ok: false, reason: "PROVIDER_FULL" };
    if (!res.ok) return { ok: false, reason: `HTTP_${res.status}` };
    return { ok: true, reason: "" };
  } catch (err) {
    return { ok: false, reason: err.name === "AbortError" ? "TIMEOUT" : "NETWORK" };
  }
};
var sendWhatsApp = async (text2) => {
  if (!RECIPIENTS.length) return { ok: false, reason: "NOT_CONFIGURED", sent: 0 };
  let sent = 0;
  let reason = "";
  for (const recipient of RECIPIENTS) {
    const verdict = await sendWhatsAppTo(text2, recipient);
    if (verdict.ok) sent += 1;
    else if (!reason) reason = verdict.reason;
  }
  return { ok: sent > 0, reason, sent };
};
var sendWhatsAppTest = async (text2) => {
  const verdict = await sendWhatsApp(text2);
  return {
    configured: RECIPIENTS.length > 0,
    recipients: RECIPIENTS.length,
    sent: verdict.sent,
    reason: verdict.reason
  };
};
var fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
var checkRateMoves = async (moves = detectMoves()) => {
  const result = {
    triggered: [],
    inApp: 0,
    whatsapp: { sent: 0, skipped: RECIPIENTS.length ? "" : "NOT_CONFIGURED" },
    telegram: { sent: 0, skipped: telegramConfigured() ? "" : "NOT_CONFIGURED" },
    ntfy: { sent: 0, skipped: ntfyConfigured() ? "" : "NOT_CONFIGURED" }
  };
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  for (const move of moves) {
    const already = db.getRateAlertLog().some((a) => a.code === move.code && a.day === today);
    if (already) continue;
    result.triggered.push(move);
    const direction = move.percent > 0 ? "\u0627\u0631\u062A\u0641\u0639" : "\u0627\u0646\u062E\u0641\u0636";
    const title = `${move.name} ${direction} ${Math.abs(move.percent)}% \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A`;
    const body = `\u0633\u0639\u0631 ${move.name} (${move.code}) ${direction} \u0645\u0646 ${fmt(move.previous)} \u0625\u0644\u0649 ${fmt(move.current)} \u062C.\u0633 \u2014 \u062A\u063A\u064A\u0651\u0631 ${move.percent > 0 ? "+" : ""}${move.percent}%. \u0631\u0627\u062C\u0639 \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0628\u064A\u0639 \u0648\u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0642\u0628\u0644 \u0627\u0644\u062A\u0639\u0627\u0645\u0644 \u0627\u0644\u0642\u0627\u062F\u0645.`;
    try {
      await notify({
        app: "merchant",
        kind: "system",
        title,
        body,
        linkTab: "currencies",
        dedupeKey: `rate_move_${move.code}_${today}`,
        telegram: false
      });
      await notify({
        app: "admin",
        kind: "system",
        title,
        body,
        linkTab: "currencies",
        dedupeKey: `rate_move_admin_${move.code}_${today}`,
        telegram: false
      });
      result.inApp += 2;
    } catch (err) {
      console.warn("[rate-alert] in-app failed:", err.message);
    }
    if (RECIPIENTS.length) {
      const verdict = await sendWhatsApp(`\u{1F4C9} *\u0645\u0646\u0635\u0629 \u0633\u0646\u062F* \u2014 \u062A\u0646\u0628\u064A\u0647 \u0633\u0639\u0631

${body}`);
      if (verdict.sent) result.whatsapp.sent += verdict.sent;
      else if (!result.whatsapp.skipped) result.whatsapp.skipped = verdict.reason;
    }
    if (ntfyConfigured()) {
      const arrow = move.percent > 0 ? "\u{1F4C8}" : "\u{1F4C9}";
      const verdict = await sendNtfy(
        `${arrow} ${move.name}: ${fmt(move.current)} \u062C.\u0633`,
        `${move.name} (${move.code}) ${move.percent > 0 ? "\u0627\u0631\u062A\u0641\u0639" : "\u0627\u0646\u062E\u0641\u0636"} ${Math.abs(move.percent)}% \u2014 \u0645\u0646 ${fmt(move.previous)} \u0625\u0644\u0649 ${fmt(move.current)} \u062C.\u0633. \u0627\u0644\u0645\u0635\u062F\u0631: \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A.`,
        { priority: 4, tags: "moneybag", dedupe: false }
      );
      if (verdict.sent) result.ntfy.sent += verdict.sent;
      else if (!result.ntfy.skipped) result.ntfy.skipped = verdict.skipped;
    }
    if (telegramConfigured()) {
      const arrow = move.percent > 0 ? "\u{1F4C8}" : "\u{1F4C9}";
      const verdict = await sendTelegram(
        `${arrow} *\u062A\u0646\u0628\u064A\u0647 \u0633\u0639\u0631 \u2014 \u0645\u0646\u0635\u0629 \u0633\u0646\u062F*

*${move.name}* (${move.code})
\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A: ${fmt(move.current)} \u062C.\u0633
\u0627\u0644\u0633\u0627\u0628\u0642: ${fmt(move.previous)} \u062C.\u0633
\u0627\u0644\u062A\u063A\u064A\u0651\u0631: ${move.percent > 0 ? "+" : ""}${move.percent}%`
      );
      if (verdict.sent) result.telegram.sent += verdict.sent;
      else if (!result.telegram.skipped) result.telegram.skipped = verdict.skipped;
    }
    db.markRateAlerted(move.code, move.percent, move.current, {
      previous: move.previous
    });
  }
  return result;
};
function detectMoves() {
  const moves = [];
  for (const c of db.getSchema().currencies) {
    if (c.isBase) continue;
    const pct = c.lastMovePercent;
    if (typeof pct !== "number" || !Number.isFinite(pct)) continue;
    if (Math.abs(pct) < THRESHOLD_PERCENT) continue;
    const snapshot = db.getRatesSnapshot();
    const live = (snapshot?.rates || []).find((r) => String(r.code).toUpperCase() === c.code);
    const liveRate = Number(live?.parallel) || Number(live?.sell) || Number(live?.official) || null;
    const current = liveRate ?? c.rateToSdg;
    const previous = Number(live?.previous) || (liveRate ? Number((liveRate / (1 + pct / 100)).toFixed(2)) : c.rateToSdg);
    const direction = current >= previous ? Math.abs(pct) : -Math.abs(pct);
    if (Math.abs(direction) < THRESHOLD_PERCENT) continue;
    moves.push({
      code: c.code,
      name: c.name,
      previous: Math.round(previous * 100) / 100,
      current,
      percent: Number(direction.toFixed(2))
    });
  }
  return moves;
}
var checkRateMovesBetween = async (previous, current) => {
  const moves = [];
  const pickRate = (snap, code) => {
    const r = (snap?.rates || []).find((x) => x.code === code);
    const v = r?.parallel ?? r?.official ?? null;
    return typeof v === "number" && v > 0 ? v : null;
  };
  for (const code of WATCHED) {
    const before = pickRate(previous, code);
    const after = pickRate(current, code);
    if (before === null || after === null || before === after) continue;
    const pct = Number(((after - before) / before * 100).toFixed(2));
    if (Math.abs(pct) < THRESHOLD_PERCENT) continue;
    const meta = db.getSchema().currencies.find((c) => c.code === code);
    moves.push({
      code,
      name: meta?.name || code,
      previous: before,
      current: after,
      percent: pct
    });
  }
  if (!moves.length) {
    return {
      triggered: [],
      inApp: 0,
      whatsapp: { sent: 0, skipped: "" },
      telegram: { sent: 0, skipped: "" },
      ntfy: { sent: 0, skipped: "" }
    };
  }
  return checkRateMoves(moves);
};
var whatsappConfigured = () => RECIPIENTS.length > 0;
var whatsappProviderHost = () => {
  try {
    return new URL(API_URL2).host;
  } catch {
    return "invalid-url";
  }
};

// src/server/routes.ts
init_telegram();
init_ntfy();

// src/lib/orderInvoice.ts
var sameAmount = (a, b) => Math.abs(Number(a) - Number(b)) < 5e-3;
var money2 = (n) => Number(Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
var quantity = (n) => Number(Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 3 });
var paymentLabel = (m) => m === "cash" ? "\u0643\u0627\u0634" : m === "bankak" ? "\u0628\u0646\u0643\u0643" : m === "bank_transfer" ? "\u062D\u0648\u0627\u0644\u0629 \u0628\u0646\u0643\u064A\u0629" : m === "credit" ? "\u0622\u062C\u0644 (\u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628)" : "\u063A\u064A\u0631 \u0645\u062D\u062F\u062F";
var statusLabel = (s) => s === "pending" ? "\u0628\u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0644\u0631\u062F" : s === "accepted" ? "\u0645\u0642\u0628\u0648\u0644 \u2014 \u062C\u0627\u0631\u064D \u0627\u0644\u062A\u062D\u0636\u064A\u0631" : s === "rejected" ? "\u0645\u0631\u0641\u0648\u0636" : s === "fulfilled" ? "\u062A\u0645 \u0627\u0644\u062A\u0633\u0644\u064A\u0645" : s === "cancelled" ? "\u0645\u0644\u063A\u064A" : "\u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629";
var fmtDate = (iso) => {
  const d = iso ? new Date(iso) : /* @__PURE__ */ new Date();
  if (isNaN(d.getTime())) return "\u2014";
  return d.toLocaleString("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short" });
};
function orderHasInvoice(order) {
  return order.status === "accepted" || order.status === "fulfilled";
}
function invoiceExchangeRate(model) {
  if (model.currency === "SDG") return 1;
  const rate = Number(model.exchangeRate);
  return Number.isFinite(rate) && rate > 0 ? rate : 0;
}
function invoiceForeignTotal(model) {
  const rate = invoiceExchangeRate(model);
  return model.currency !== "SDG" && rate > 0 ? Number(model.totalSdg) / rate : null;
}
function invoiceCurrencyLabel(model) {
  const rate = invoiceExchangeRate(model);
  if (model.currency === "SDG") return "SDG (\u0639\u0645\u0644\u0629 \u0623\u0633\u0627\u0633\u064A\u0629)";
  return rate > 0 ? `${model.currency} (1 = ${money2(rate)} \u062C.\u0633)` : `${model.currency} (\u0633\u0639\u0631 \u0627\u0644\u0635\u0631\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D)`;
}
function buildOrderInvoice(order, ctx = {}) {
  const currency = String(order.paymentCurrency || "SDG").trim().toUpperCase() || "SDG";
  const lines = (order.items || []).map((it) => ({
    name: it.productName,
    unit: it.unit || "\u062D\u0628\u0629",
    quantity: Number(it.quantity) || 0,
    unitPriceSdg: Number(it.unitPriceSdg) || 0,
    totalSdg: it.totalSdg != null && Number.isFinite(Number(it.totalSdg)) ? Number(it.totalSdg) : round2((Number(it.unitPriceSdg) || 0) * (Number(it.quantity) || 0))
  }));
  const subtotalSdg = round2(lines.reduce((s, l) => s + l.totalSdg, 0));
  const totalSdg = Number(order.totalSdg) || subtotalSdg;
  const purchaseNumber = order.invoiceNumber || void 0;
  return {
    title: order.status === "fulfilled" ? "\u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0648\u0631\u064A\u062F" : "\u0641\u0627\u062A\u0648\u0631\u0629 \u0637\u0644\u0628 \u062A\u0648\u0631\u064A\u062F (\u0645\u0628\u062F\u0626\u064A\u0629)",
    orderNumber: order.orderNumber,
    // الرقم المصدر من السيرفر؛ رقم المورد القديم مرجع فقط ولا يستبدل رقم سند.
    invoiceNumber: purchaseNumber || order.orderNumber,
    issuedAt: fmtDate(order.invoiceIssuedAt || order.createdAt),
    status: statusLabel(order.status),
    seller: ctx.sellerStoreName || order.sellerName,
    buyer: order.buyerName,
    buyerPhone: order.buyerPhone,
    payment: paymentLabel(order.paymentMethod),
    currency,
    exchangeRate: currency === "SDG" ? 1 : Number(order.paymentExchangeRate) || 0,
    lines,
    subtotalSdg,
    totalSdg,
    note: order.note,
    sellerNote: order.sellerNote,
    stampText: ctx.stampText,
    sellerPhone: ctx.sellerPhone || order.sellerPhone,
    sellerAddress: ctx.sellerAddress || order.sellerAddress,
    purchaseNumber: order.status === "fulfilled" ? purchaseNumber : void 0,
    sellerReference: order.sellerInvoiceNumber
  };
}
function orderInvoiceText(model) {
  const lines = model.lines.map((l, i) => `${i + 1}) ${l.name} \u2014 ${quantity(l.quantity)} ${l.unit} \xD7 ${money2(l.unitPriceSdg)} = ${money2(l.totalSdg)} \u062C.\u0633`).join("\n");
  const foreign = invoiceForeignTotal(model);
  return [
    `*${model.title}*`,
    `\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629: ${model.invoiceNumber}`,
    `\u0631\u0642\u0645 \u0627\u0644\u0637\u0644\u0628: ${model.orderNumber}`,
    `\u0645\u0646: ${model.seller}`,
    `\u0625\u0644\u0649: ${model.buyer}${model.buyerPhone ? ` \u2014 ${model.buyerPhone}` : ""}`,
    `\u0627\u0644\u062A\u0627\u0631\u064A\u062E: ${model.issuedAt}`,
    `\u0627\u0644\u062D\u0627\u0644\u0629: ${model.status}`,
    "",
    "*\u0627\u0644\u0628\u0646\u0648\u062F:*",
    lines || "\u2014",
    "",
    ...!sameAmount(model.subtotalSdg, model.totalSdg) ? [`\u0645\u062C\u0645\u0648\u0639 \u0627\u0644\u0628\u0646\u0648\u062F: ${money2(model.subtotalSdg)} \u062C.\u0633`] : [],
    `*\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0639\u062A\u0645\u062F: ${money2(model.totalSdg)} \u062C.\u0633*`,
    `\u0627\u0644\u062F\u0641\u0639: ${model.payment}`,
    `\u0627\u0644\u0639\u0645\u0644\u0629: ${invoiceCurrencyLabel(model)}`,
    ...foreign !== null ? [`*\u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0628\u0640 ${model.currency}: ${money2(foreign)} ${model.currency}*`] : [],
    model.sellerReference ? `\u0645\u0631\u062C\u0639 \u0627\u0644\u0645\u0648\u0631\u062F: ${model.sellerReference}` : "",
    model.note ? `\u0645\u0644\u0627\u062D\u0638\u0629 \u0627\u0644\u0637\u0627\u0644\u0628: ${model.note}` : "",
    model.sellerNote ? `\u0645\u0644\u0627\u062D\u0638\u0629 \u0627\u0644\u0645\u0648\u0631\u062F: ${model.sellerNote}` : "",
    `\u0627\u0644\u062E\u062A\u0645: ${model.stampText || model.seller}`,
    "\u062A\u0648\u0642\u064A\u0639 \u0627\u0644\u0645\u0633\u062A\u0644\u0645: ____________________",
    "",
    [model.seller, model.sellerPhone, model.sellerAddress].filter(Boolean).join(" \xB7 ") || "\u0645\u0646\u0635\u0629 \u0633\u0646\u062F"
  ].filter((l) => l !== "").join("\n");
}

// src/server/media.ts
init_pg();

// src/server/mp4.ts
var CONTAINERS = /* @__PURE__ */ new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf", "mvex"]);
function readBoxes(buf, start, end) {
  const boxes = [];
  let i = start;
  while (i + 8 <= end) {
    let size = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    let headerSize = 8;
    if (size === 1) {
      if (i + 16 > end) return null;
      const big = buf.readBigUInt64BE(i + 8);
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
      size = Number(big);
      headerSize = 16;
    } else if (size === 0) {
      size = end - i;
    }
    if (size < headerSize || i + size > end) return null;
    boxes.push({ type, start: i, size, headerSize });
    i += size;
  }
  if (i !== end) return null;
  return boxes;
}
function findBox(boxes, type) {
  return boxes.find((b) => b.type === type);
}
function isFastStart(buf) {
  if (buf.length < 16) return false;
  const top = readBoxes(buf, 0, buf.length);
  if (!top) return false;
  const moov = findBox(top, "moov");
  const mdat = findBox(top, "mdat");
  if (!moov) return false;
  if (!mdat) return true;
  return moov.start < mdat.start;
}
function looksLikeMp4(buf) {
  return buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp";
}
function fastStart(buf) {
  if (!looksLikeMp4(buf)) return null;
  const top = readBoxes(buf, 0, buf.length);
  if (!top) return null;
  const moov = findBox(top, "moov");
  const mdats = top.filter((b) => b.type === "mdat");
  if (!moov) return null;
  if (mdats.length > 1) return null;
  const mdat = mdats[0];
  if (!mdat) return null;
  if (moov.start < mdat.start) return buf;
  const newMoovStart = top.filter((b) => b !== moov && b !== mdat && b.start < mdat.start).reduce((sum, b) => sum + b.size, 0);
  const delta = newMoovStart + moov.size - mdat.start;
  if (delta === 0) return buf;
  const moovCopy = Buffer.from(buf.subarray(moov.start, moov.start + moov.size));
  const patched = patchChunkOffsets(moovCopy, delta);
  if (!patched) return null;
  const parts = [];
  for (const box of top) {
    if (box === moov) continue;
    if (box === mdat) parts.push(patched);
    parts.push(buf.subarray(box.start, box.start + box.size));
  }
  const out = Buffer.concat(parts);
  if (out.length !== buf.length) return null;
  return out;
}
function patchChunkOffsets(moov, delta) {
  let ok = true;
  const walk = (start, end) => {
    const boxes = readBoxes(moov, start, end);
    if (!boxes) {
      ok = false;
      return;
    }
    for (const box of boxes) {
      const bodyStart = box.start + box.headerSize;
      const bodyEnd = box.start + box.size;
      if (box.type === "stco" || box.type === "co64") {
        const entrySize = box.type === "stco" ? 4 : 8;
        if (bodyStart + 8 > bodyEnd) {
          ok = false;
          return;
        }
        const count = moov.readUInt32BE(bodyStart + 4);
        const entriesStart = bodyStart + 8;
        if (entriesStart + count * entrySize > bodyEnd) {
          ok = false;
          return;
        }
        for (let i = 0; i < count; i++) {
          const at = entriesStart + i * entrySize;
          if (entrySize === 4) {
            const value = moov.readUInt32BE(at) + delta;
            if (value < 0 || value > 4294967295) {
              ok = false;
              return;
            }
            moov.writeUInt32BE(value, at);
          } else {
            const value = moov.readBigUInt64BE(at);
            const next = value + BigInt(delta);
            if (next < 0n || next > BigInt("18446744073709551615")) {
              ok = false;
              return;
            }
            moov.writeBigUInt64BE(next, at);
          }
        }
      } else if (CONTAINERS.has(box.type)) {
        walk(bodyStart, bodyEnd);
        if (!ok) return;
      }
    }
  };
  walk(0, moov.length);
  return ok ? moov : null;
}

// src/server/media.ts
init_storage();
var TABLE = "sanad_media";
var MAX_RAW_BYTES = 3 * 1024 * 1024;
var MAX_VIDEO_BYTES = 40 * 1024 * 1024;
var MAX_IMAGE_MAX_BYTES = 6 * 1024 * 1024;
var CHUNK_BYTES = 21e5;
var CHUNK_TABLE = "sanad_media_chunks";
function base64Bytes(b64) {
  let padding = 0;
  if (b64.endsWith("==")) padding = 2;
  else if (b64.endsWith("=")) padding = 1;
  return Math.floor(b64.length * 3 / 4) - padding;
}
var ready = null;
var legacyPrivateBlobCleanup = null;
async function revokeLegacyPrivateBlobUrls() {
  if (legacyPrivateBlobCleanup) return legacyPrivateBlobCleanup;
  legacyPrivateBlobCleanup = (async () => {
    const { rows } = await query(
      `SELECT id, url FROM ${TABLE} WHERE is_private = true AND url IS NOT NULL`
    );
    for (const row of rows) {
      const id = String(row.id || "");
      const url = String(row.url || "");
      if (!id || !url) continue;
      try {
        await revokePublicMediaUrl(url);
        await query(
          `UPDATE ${TABLE} SET url = NULL, data = '' WHERE id = $1 AND is_private = true AND url = $2`,
          [id, url]
        );
        console.info("[media] revoked legacy public URL for private media:", id);
      } catch (error) {
        console.error("[media] failed to revoke legacy private Blob URL:", id, error);
      }
    }
  })().finally(() => {
    legacyPrivateBlobCleanup = null;
  });
  return legacyPrivateBlobCleanup;
}
function ensureMediaTable() {
  if (!ready) {
    ready = transaction(async (client) => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${TABLE} (
          id          text PRIMARY KEY,
          kind        text NOT NULL,
          mime        text NOT NULL,
          bytes       integer NOT NULL,
          owner_phone text,
          data        text NOT NULL,
          created_at  timestamptz NOT NULL DEFAULT now()
        )
      `);
      await client.query(
        `CREATE INDEX IF NOT EXISTS idx_${TABLE}_created ON ${TABLE} (created_at)`
      );
      await client.query(`ALTER TABLE ${TABLE} ADD COLUMN IF NOT EXISTS url text`);
      await client.query(`ALTER TABLE ${TABLE} ADD COLUMN IF NOT EXISTS is_private boolean DEFAULT false`);
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${CHUNK_TABLE} (
          upload_id  text NOT NULL,
          idx        integer NOT NULL,
          mime       text NOT NULL,
          owner_phone text,
          data       text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (upload_id, idx)
        )
      `);
    }).catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready.then(async () => {
    await revokeLegacyPrivateBlobUrls();
  });
}
function mediaRowFor(base64, blobUrl) {
  return blobUrl ? { data: "", url: blobUrl } : { data: base64, url: null };
}
var ALLOWED_PREFIXES = {
  image: ["data:image/jpeg", "data:image/png", "data:image/webp", "data:image/gif"],
  video: ["data:video/mp4", "data:video/webm", "data:video/quicktime"]
};
async function saveMedia(input) {
  await ensureMediaTable();
  const { dataUrl, kind } = input;
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    throw new HttpError(400, "BAD_DATA_URL", "\u0635\u064A\u063A\u0629 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629.");
  }
  const comma = dataUrl.indexOf(",");
  if (comma === -1) {
    throw new HttpError(400, "BAD_DATA_URL", "\u0635\u064A\u063A\u0629 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629.");
  }
  const header = dataUrl.slice(5, comma);
  const isBase64 = header.includes(";base64");
  if (!isBase64) {
    throw new HttpError(400, "BAD_DATA_URL", "\u064A\u062C\u0628 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0645\u0644\u0641 \u0628\u062A\u0631\u0645\u064A\u0632 base64.");
  }
  const mime = header.split(";")[0].toLowerCase();
  const allowed = ALLOWED_PREFIXES[kind] || [];
  if (!allowed.some((prefix) => dataUrl.toLowerCase().startsWith(prefix))) {
    throw new HttpError(
      415,
      "UNSUPPORTED_TYPE",
      kind === "video" ? "\u0635\u064A\u063A\u0629 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645\u0629. \u0627\u0633\u062A\u062E\u062F\u0645 MP4 \u0623\u0648 WebM." : "\u0635\u064A\u063A\u0629 \u0627\u0644\u0635\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645\u0629. \u0627\u0633\u062A\u062E\u062F\u0645 JPG \u0623\u0648 PNG \u0623\u0648 WebP."
    );
  }
  const base64 = dataUrl.slice(comma + 1);
  const bytes = base64Bytes(base64);
  if (bytes > MAX_RAW_BYTES) {
    throw new HttpError(
      413,
      "TOO_LARGE",
      `\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 ${(bytes / 1024 / 1024).toFixed(1)} \u0645\u064A\u062C\u0627\u060C \u0648\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0637\u0644\u0628 \u0627\u0644\u0648\u0627\u062D\u062F ${MAX_RAW_BYTES / 1024 / 1024} \u0645\u064A\u062C\u0627. \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u062A\u064F\u0631\u0641\u0639 \u0639\u0644\u0649 \u0623\u062C\u0632\u0627\u0621.`
    );
  }
  const id = newId(kind === "video" ? "vid" : "img");
  let blobUrl = null;
  if (blobEnabled() && input.private !== true) {
    try {
      blobUrl = await putMedia(id, Buffer.from(base64, "base64"), mime, kind);
    } catch (err) {
      console.error("[media] blob upload failed, falling back to database:", err);
    }
  }
  const row = mediaRowFor(base64, blobUrl);
  await query(
    `INSERT INTO ${TABLE} (id, kind, mime, bytes, owner_phone, data, url, is_private)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, kind, mime, bytes, input.ownerPhone || null, row.data, row.url, input.private === true]
  );
  return { id, url: `/api/media/${id}`, mime, bytes, kind };
}
function ceilingFor(kind) {
  return kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_MAX_BYTES;
}
async function saveChunk(input) {
  await ensureMediaTable();
  const uploadId = String(input.uploadId || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(uploadId)) {
    throw new HttpError(400, "BAD_UPLOAD_ID", "\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0631\u0641\u0639 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D.");
  }
  const index = Number(input.index);
  if (!Number.isInteger(index) || index < 0 || index > 500) {
    throw new HttpError(400, "BAD_CHUNK_INDEX", "\u0631\u0642\u0645 \u0627\u0644\u062C\u0632\u0621 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D.");
  }
  const dataUrl = String(input.dataUrl || "");
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma === -1) {
    throw new HttpError(400, "BAD_DATA_URL", "\u0635\u064A\u063A\u0629 \u0627\u0644\u062C\u0632\u0621 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629.");
  }
  const base64 = dataUrl.slice(comma + 1);
  const bytes = base64Bytes(base64);
  if (bytes > CHUNK_BYTES * 1.1) {
    throw new HttpError(413, "CHUNK_TOO_LARGE", "\u0627\u0644\u062C\u0632\u0621 \u0627\u0644\u0645\u0631\u0633\u0644 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D.");
  }
  const mime = (input.mime || dataUrl.slice(5, comma).split(";")[0] || "video/mp4").toLowerCase();
  await query(
    `INSERT INTO ${CHUNK_TABLE} (upload_id, idx, mime, owner_phone, data)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (upload_id, idx) DO UPDATE SET data = EXCLUDED.data`,
    [uploadId, index, mime, input.ownerPhone || null, base64]
  );
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM ${CHUNK_TABLE} WHERE upload_id = $1`,
    [uploadId]
  );
  return { received: Number(rows[0]?.n) || 0, bytes };
}
async function completeChunked(uploadId, totalChunks, kind) {
  await ensureMediaTable();
  const { rows } = await query(
    `SELECT idx, mime, data FROM ${CHUNK_TABLE} WHERE upload_id = $1 ORDER BY idx ASC`,
    [uploadId]
  );
  if (rows.length === 0) {
    throw new HttpError(404, "UPLOAD_NOT_FOUND", "\u0644\u0645 \u064A\u0635\u0644 \u0623\u064A \u062C\u0632\u0621 \u0645\u0646 \u0627\u0644\u0645\u0644\u0641\u060C \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.");
  }
  const expected = Number(totalChunks) || rows.length;
  if (rows.length !== expected) {
    throw new HttpError(409, "UPLOAD_INCOMPLETE", `\u0648\u0635\u0644 ${rows.length} \u062C\u0632\u0621 \u0645\u0646 ${expected}\u060C \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.`);
  }
  for (let i = 0; i < rows.length; i++) {
    if (Number(rows[i].idx) !== i) {
      throw new HttpError(409, "UPLOAD_GAP", "\u0641\u064A \u062C\u0632\u0621 \u0646\u0627\u0642\u0635 \u0645\u0646 \u0627\u0644\u0645\u0644\u0641\u060C \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.");
    }
  }
  const mime = String(rows[0].mime || (kind === "video" ? "video/mp4" : "image/jpeg"));
  const base64 = rows.map((r) => String(r.data)).join("");
  const bytes = base64Bytes(base64);
  if (bytes > ceilingFor(kind)) {
    await query(`DELETE FROM ${CHUNK_TABLE} WHERE upload_id = $1`, [uploadId]);
    throw new HttpError(
      413,
      "TOO_LARGE",
      `\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 ${(bytes / 1024 / 1024).toFixed(1)} \u0645\u064A\u062C\u0627\u060C \u0648\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 ${ceilingFor(kind) / 1024 / 1024} \u0645\u064A\u062C\u0627.`
    );
  }
  const id = newId(kind === "video" ? "vid" : "img");
  let blobUrl = null;
  if (blobEnabled()) {
    try {
      blobUrl = await putMedia(id, Buffer.from(base64, "base64"), mime, kind);
    } catch (err) {
      console.error("[media] blob upload failed, falling back to database:", err);
    }
  }
  const row = mediaRowFor(base64, blobUrl);
  await query(
    `INSERT INTO ${TABLE} (id, kind, mime, bytes, owner_phone, data, url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, kind, mime, bytes, rows[0].owner_phone ?? null, row.data, row.url]
  );
  await query(`DELETE FROM ${CHUNK_TABLE} WHERE upload_id = $1`, [uploadId]);
  await query(`DELETE FROM ${CHUNK_TABLE} WHERE created_at < now() - interval '1 day'`).catch(() => {
  });
  return { id, url: `/api/media/${id}`, mime, bytes, kind };
}
var MEDIA_CACHE_MAX_BYTES = 120 * 1024 * 1024;
var MEDIA_CACHE_MAX_ITEM = 45 * 1024 * 1024;
var mediaCache = /* @__PURE__ */ new Map();
var mediaCacheBytes = 0;
function cacheGet(id) {
  const hit = mediaCache.get(id);
  if (!hit) return null;
  mediaCache.delete(id);
  mediaCache.set(id, hit);
  return hit;
}
function cacheDrop(id) {
  const existing = mediaCache.get(id);
  if (existing) {
    mediaCacheBytes -= existing.data.length;
    mediaCache.delete(id);
  }
  cacheBytesDrop(id);
}
function cacheBytesDrop(id) {
  const streamed = streamCache.get(id);
  if (streamed) {
    streamCacheBytes -= streamed.length;
    streamCache.delete(id);
  }
}
function cachePut(id, value) {
  if (value.data.length > MEDIA_CACHE_MAX_ITEM) return;
  const existing = mediaCache.get(id);
  if (existing) {
    mediaCacheBytes -= existing.data.length;
    mediaCache.delete(id);
  }
  mediaCache.set(id, value);
  mediaCacheBytes += value.data.length;
  while (mediaCacheBytes > MEDIA_CACHE_MAX_BYTES && mediaCache.size > 1) {
    const oldestKey = mediaCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = mediaCache.get(oldestKey);
    mediaCache.delete(oldestKey);
    mediaCacheBytes -= oldest?.data.length ?? 0;
  }
}
async function getMedia(id) {
  const cached = cacheGet(id);
  if (cached) return { ...cached, url: null };
  await ensureMediaTable();
  const { rows } = await query(
    `SELECT mime, data, bytes, url, is_private FROM ${TABLE} WHERE id = $1`,
    [id]
  );
  const row = rows[0];
  if (!row) return null;
  const url = row.url || null;
  const value = {
    mime: row.mime,
    bytes: Number(row.bytes) || 0,
    // Blob-backed rows carry no bytes; the route redirects instead.
    data: url ? Buffer.alloc(0) : Buffer.from(row.data, "base64"),
    url,
    private: row.is_private === true
  };
  if (!url && !value.private) cachePut(id, value);
  return value;
}
var streamCache = /* @__PURE__ */ new Map();
var streamCacheBytes = 0;
var STREAM_CACHE_MAX_BYTES = 120 * 1024 * 1024;
var STREAM_CACHE_MAX_ITEM = 45 * 1024 * 1024;
function prepareForStreaming(id, mime, data) {
  if (!/^video\//.test(mime) || !looksLikeMp4(data) || isFastStart(data)) return data;
  const hit = streamCache.get(id);
  if (hit && hit.length === data.length) return hit;
  const fixed = fastStart(data);
  if (!fixed || fixed === data || fixed.length > STREAM_CACHE_MAX_ITEM) {
    return fixed ?? data;
  }
  streamCache.set(id, fixed);
  streamCacheBytes += fixed.length;
  while (streamCacheBytes > STREAM_CACHE_MAX_BYTES && streamCache.size > 1) {
    const oldest = streamCache.keys().next().value;
    if (!oldest) break;
    const dropped = streamCache.get(oldest);
    streamCache.delete(oldest);
    streamCacheBytes -= dropped?.length ?? 0;
  }
  return fixed;
}
function buildMediaResponse(data, mime, rangeHeader) {
  const total = data.length;
  const headers = {
    "Content-Type": mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes"
  };
  if (!/^(image|text)\//.test(mime)) headers["Content-Disposition"] = "inline";
  const partial = (start2, end2) => ({
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start2}-${end2}/${total}`,
      "Content-Length": String(end2 - start2 + 1)
    },
    body: data.subarray(start2, end2 + 1)
  });
  const unsatisfiable = () => ({
    status: 416,
    headers: { ...headers, "Content-Range": `bytes */${total}` },
    body: null
  });
  if (!rangeHeader) {
    return { status: 200, headers: { ...headers, "Content-Length": String(total) }, body: data };
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
  if (!match) return unsatisfiable();
  let start = match[1] === "" ? NaN : Number(match[1]);
  let end = match[2] === "" ? NaN : Number(match[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return unsatisfiable();
  if (Number.isNaN(start)) {
    start = Math.max(0, total - end);
    end = total - 1;
  } else if (Number.isNaN(end) || end >= total) {
    end = total - 1;
  }
  if (start > end || start >= total) return unsatisfiable();
  return partial(start, end);
}
async function deleteMedia(id) {
  await ensureMediaTable();
  const { rowCount } = await query(`DELETE FROM ${TABLE} WHERE id = $1`, [id]);
  cacheDrop(id);
  return (rowCount ?? 0) > 0;
}
var HttpError = class extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
};

// src/server/routes.ts
init_storage();
init_watchdog();
init_alerts();

// src/server/backup.ts
init_pg();
init_storage();
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { put as put2, list, del as del2 } from "@vercel/blob";
var MAX_BACKUP_BYTES = 32 * 1024 * 1024;
var KEEP_BACKUPS = 7;
var BACKUP_MAGIC = Buffer.from("SANADBK1", "ascii");
var BACKUP_IV_BYTES = 12;
function backupKey(secret = process.env.SANAD_BACKUP_ENCRYPTION_KEY) {
  if (typeof secret !== "string" || secret.trim().length < 32) {
    throw new Error("BACKUP_ENCRYPTION_KEY_NOT_CONFIGURED");
  }
  return createHash("sha256").update(secret, "utf8").digest();
}
function encryptBackupPayload(data, secret) {
  const iv = randomBytes(BACKUP_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", backupKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([BACKUP_MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}
var stamp = (d) => d.toISOString().replace(/[:T]/g, "-").slice(0, 16);
function backupName(at = /* @__PURE__ */ new Date()) {
  return `backups/sanad-${stamp(at)}.json.gz.enc`;
}
function buildBackupPayload(tables, at = /* @__PURE__ */ new Date()) {
  let rows = 0;
  for (const list2 of Object.values(tables)) rows += list2.length;
  return {
    json: JSON.stringify({ tool: "sanad-backup", version: 1, createdAt: at.toISOString(), rows, tables }),
    rows
  };
}
async function runBackup(at = /* @__PURE__ */ new Date()) {
  if (!process.env.SANAD_BACKUP_ENCRYPTION_KEY || process.env.SANAD_BACKUP_ENCRYPTION_KEY.trim().length < 32) {
    return { ok: false, skipped: "BACKUP_ENCRYPTION_NOT_CONFIGURED", error: "\u0645\u0641\u062A\u0627\u062D \u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637." };
  }
  if (storageMode() !== "blob") {
    return { ok: false, skipped: "NO_BLOB_STORE", error: "\u062A\u062E\u0632\u064A\u0646 Blob \u063A\u064A\u0631 \u0645\u0631\u0628\u0648\u0637 \u2014 \u0627\u0644\u0646\u0633\u062E\u0629 \u0645\u0627 \u0627\u062A\u062D\u0641\u0638\u062A\u0634." };
  }
  try {
    const { rows: tableRows } = await query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema='public' AND table_name LIKE 'sanad%'
        ORDER BY table_name`
    );
    const tables = {};
    let bytesSoFar = 0;
    let rowCount = 0;
    for (const { table_name: table } of tableRows) {
      const name2 = String(table);
      const { rows } = await query(`SELECT * FROM "${name2}"`);
      tables[name2] = rows;
      rowCount += rows.length;
      bytesSoFar += JSON.stringify(rows).length;
      if (bytesSoFar > MAX_BACKUP_BYTES) {
        return {
          ok: false,
          error: `\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0623\u0643\u0628\u0631 \u0645\u0646 ${MAX_BACKUP_BYTES / 1024 / 1024} \u0645\u064A\u062C\u0627 \u2014 \u0627\u0644\u0646\u0633\u062E\u0629 \u0645\u062D\u062A\u0627\u062C\u0629 \u062A\u0642\u0633\u064A\u0645.`,
          tables: Object.keys(tables).length,
          rows: rowCount
        };
      }
    }
    const payload = buildBackupPayload(tables, at);
    const gz = gzipSync(Buffer.from(payload.json, "utf8"), { level: 9 });
    const name = backupName(at);
    const encrypted = encryptBackupPayload(gz);
    await put2(name, encrypted, {
      access: "public",
      contentType: "application/octet-stream",
      addRandomSuffix: false
    });
    let pruned = 0;
    try {
      const existing = await list({ prefix: "backups/" });
      const old = existing.blobs.filter((b) => b.pathname !== name).sort((a, b) => a.uploadedAt > b.uploadedAt ? -1 : 1).slice(KEEP_BACKUPS - 1);
      if (old.length) {
        await del2(old.map((b) => b.url));
        pruned = old.length;
      }
    } catch {
    }
    return {
      ok: true,
      name,
      tables: Object.keys(tables).length,
      rows: payload.rows,
      bytes: encrypted.length,
      pruned
    };
  } catch (err) {
    return { ok: false, error: err.message.slice(0, 200) };
  }
}

// src/server/storeMessages.ts
var MERCHANT_APP_LINK = "https://sudan-online-store-eta.vercel.app/install.html";
function codeOnlyMessage(code) {
  return String(code || "").trim().toUpperCase();
}
function welcomeMessage(input) {
  const name = String(input.storeName || "\u0645\u062A\u062C\u0631\u0643").trim();
  const app = input.appLink || MERCHANT_APP_LINK;
  return [
    `\u0645\u0631\u062D\u0628\u0627\u064B \u0628\u0643 \u0641\u064A \u0633\u0646\u062F \u{1F33F}`,
    `\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u062A\u062C\u0631 \xAB${name}\xBB \u0639\u0644\u0649 \u0645\u0646\u0635\u0629 \u0633\u0646\u062F\u060C \u0648\u0645\u0646 \u0627\u0644\u064A\u0648\u0645 \u062A\u062F\u064A\u0631 \u0628\u064A\u0639\u0647 \u0648\u0645\u062E\u0632\u0648\u0646\u0647 \u0648\u0643\u0627\u0634\u064A\u0631\u0647 \u0645\u0646 \u0645\u0643\u0627\u0646 \u0648\u0627\u062D\u062F.`,
    ``,
    `\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u062E\u0648\u0644 (\u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u0642\u0637):`,
    `\u0661) \u0627\u0641\u062A\u062D \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062A\u0627\u062C\u0631: ${app}`,
    `\u0662) \u0641\u064A \u062E\u0627\u0646\u0629 \xAB\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631\xBB \u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0645\u062A\u062C\u0631\u0643 \u2014 \u0648\u0635\u0644\u0643 \u0641\u064A \u0631\u0633\u0627\u0644\u0629 \u0645\u0646\u0641\u0635\u0644\u0629\u060C \u0627\u0646\u0633\u062E\u0647\u0627 \u0643\u0645\u0627 \u0647\u064A \u0648\u0627\u0644\u0635\u0642\u0647\u0627.`,
    `\u0663) \u0627\u0636\u063A\u0637 \xAB\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631\xBB \u2014 \u064A\u062F\u062E\u0644\u0643 \u0645\u062A\u062C\u0631\u0643 \u0645\u0628\u0627\u0634\u0631\u0629\u060C \u0648\u0644\u0627 \u064A\u0638\u0647\u0631 \u0644\u0643 \u0623\u064A \u0645\u062A\u062C\u0631 \u0622\u062E\u0631.`,
    ``,
    `\u0645\u0644\u0627\u062D\u0638\u0627\u062A:`,
    `\u2022 \u0627\u0644\u0643\u0648\u062F \u0648\u0627\u062D\u062F \u0641\u0642\u0637 \u0644\u0645\u062A\u062C\u0631\u0643\u060C \u0627\u062D\u0641\u0638\u0647 \u0641\u064A \u0645\u0643\u0627\u0646 \u0622\u0645\u0646 \u0648\u0644\u0627 \u062A\u0634\u0627\u0631\u0643\u0647.`,
    `\u2022 \u0644\u0627 \u062A\u0643\u062A\u0628\u0647 \u0628\u064A\u062F\u0643: \u0627\u0646\u0633\u062E \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u062A\u064A \u0628\u0647\u0627 \u0627\u0644\u0643\u0648\u062F \u0641\u0642\u0637 \u0644\u062A\u0641\u0627\u062F\u064A \u0627\u0644\u062E\u0637\u0623.`,
    `\u2022 \u0623\u0648\u0644 \u0645\u0648\u0638\u0641 (\u0627\u0644\u0645\u0627\u0644\u0643) \u062C\u0627\u0647\u0632 \u0628\u0631\u0645\u0632 \u0633\u0631\u064A 1234\u060C \u0648\u064A\u0645\u0643\u0646\u0643 \u0625\u0636\u0627\u0641\u0629 \u0628\u0642\u064A\u0629 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0645\u0646 \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642.`,
    `\u2022 \u0644\u0623\u064A \u0645\u0633\u0627\u0639\u062F\u0629 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639\u0646\u0627 \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628 \u0645\u0646 \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642.`
  ].join("\n");
}

// src/server/itemSync.ts
var MAX_MARGIN_PERCENT = 500;
function clampMargin(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MAX_MARGIN_PERCENT, Math.round(n * 100) / 100);
}
function priceWithMargin(sourcePriceSdg, marginPercent) {
  const base = Number(sourcePriceSdg) || 0;
  const margin = clampMargin(marginPercent);
  const price = base * (1 + margin / 100);
  return Math.max(0, Math.round(price));
}
function canSeeCatalogOf(viewer, owner) {
  const viewerSegment = viewer?.accountSegment || "retailer";
  const ownerSegment = owner?.accountSegment || "retailer";
  if (viewerSegment === "retailer") {
    if (ownerSegment === "wholesaler") return true;
    if (ownerSegment === "supplier") return Boolean(viewer?.isVip);
    return false;
  }
  if (viewerSegment === "wholesaler") return ownerSegment === "supplier";
  return false;
}
function syncItemLinks(data, retailerId) {
  const links = data.itemLinks || [];
  if (!links.length) return 0;
  let changed = 0;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  for (const link of links) {
    if (retailerId && link.retailerId !== retailerId) continue;
    const source = data.products.find((p) => p.id === link.sourceItemId && p.isActive !== false);
    const target = data.products.find((p) => p.id === link.retailerItemId);
    if (!source || !target) continue;
    const sourcePrice = Number(source.sellingPriceSdg) || 0;
    const autoPrice = priceWithMargin(sourcePrice, link.marginPercent);
    let touched = false;
    const copyFields = ["name", "category", "unit", "imageUrl", "videoUrl", "expiryDate"];
    for (const field of copyFields) {
      const incoming = source[field];
      if (incoming === void 0 || incoming === null || incoming === "") continue;
      if (target[field] !== incoming) {
        target[field] = incoming;
        touched = true;
      }
    }
    if (source.description && target.description !== source.description) {
      target.description = source.description;
      touched = true;
    }
    const priceMoved = Number(link.lastSourcePriceSdg) !== sourcePrice;
    if (link.priceMode === "manual" && priceMoved) {
      link.lastSourcePriceSdg = sourcePrice;
      touched = true;
    } else if (link.priceMode !== "manual" && Number(target.sellingPriceSdg) !== autoPrice) {
      target.sellingPriceSdg = autoPrice;
      target.purchaseCost = sourcePrice;
      touched = true;
    }
    target.linkedToItemId = source.id;
    target.linkId = link.id;
    if (touched || Number(link.lastSyncedPriceSdg) !== autoPrice || link.lastSyncedAt !== now) {
      link.lastSourcePriceSdg = sourcePrice;
      link.lastSyncedPriceSdg = autoPrice;
      link.lastSyncedAt = now;
      changed += 1;
    }
  }
  return changed;
}
function findLink(data, retailerId, sourceItemId) {
  return (data.itemLinks || []).find((l) => l.retailerId === retailerId && l.sourceItemId === sourceItemId);
}

// src/server/ownerApproval.ts
import crypto from "node:crypto";
var TTL_MS = 15 * 60 * 1e3;
var APPROVED_TTL_MS = 10 * 60 * 1e3;
function deadlineOf(rec) {
  const base = new Date(rec.approvedAt || rec.createdAt).getTime();
  const original = new Date(rec.expiresAt).getTime();
  const approvedDeadline = rec.approvedAt ? base + APPROVED_TTL_MS : Infinity;
  return Math.min(original, approvedDeadline);
}
function isExpired(rec) {
  return deadlineOf(rec) < Date.now();
}
function samePermissions(left, right) {
  const a = [...new Set((left || []).map(String))].sort();
  const b = [...new Set((right || []).map(String))].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
var SENSITIVE_PERMISSIONS = ["manage_staff", "edit_prices", "view_profits", "view_cogs"];
function requiresOwnerApproval(role, permissions) {
  if (role === "owner" || role === "super_admin") {
    return { required: true, reason: "\u0627\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u062C\u062F\u064A\u062F \u0628\u062F\u0648\u0631 \xAB\u0627\u0644\u0645\u0627\u0644\u0643 / \u0627\u0644\u0645\u062F\u064A\u0631\xBB \u2014 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0643\u0627\u0645\u0644\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u062A\u062C\u0631." };
  }
  const sensitive = permissions.filter((p) => SENSITIVE_PERMISSIONS.includes(p));
  if (sensitive.length > 0) {
    const labels = {
      manage_staff: "\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646",
      edit_prices: "\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0623\u0633\u0639\u0627\u0631",
      view_profits: "\u0635\u0627\u0641\u064A \u0627\u0644\u0623\u0631\u0628\u0627\u062D",
      view_cogs: "\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0634\u0631\u0627\u0621"
    };
    return {
      required: true,
      reason: `\u0627\u0644\u0637\u0644\u0628 \u064A\u0645\u0646\u062D \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u062D\u0633\u0627\u0633\u0629: ${sensitive.map((p) => labels[p] || p).join(" \xB7 ")}`
    };
  }
  return { required: false, reason: "" };
}
function readAll() {
  const bag = db.getSchema();
  if (!Array.isArray(bag.ownerApprovals)) bag.ownerApprovals = [];
  return bag.ownerApprovals;
}
function writeAll(rows) {
  db.getSchema().ownerApprovals = rows.slice(0, 500);
  db.commit();
}
function createApprovalRequest(input) {
  const rows = readAll();
  const dup = rows.find(
    (r) => r.tenantId === input.tenantId && r.status === "pending" && r.requestedById === input.requestedById && r.employeeName === input.employeeName.trim().slice(0, 120) && r.employeeRole === input.employeeRole && samePermissions(r.permissions, input.permissions)
  );
  if (dup && !isExpired(dup)) return dup;
  const now = Date.now();
  const record = {
    id: `apr_${crypto.randomBytes(6).toString("hex")}`,
    tenantId: input.tenantId,
    requestedBy: input.requestedBy,
    requestedById: input.requestedById,
    employeeName: input.employeeName.trim().slice(0, 120),
    employeeRole: input.employeeRole,
    permissions: input.permissions.slice(0, 30),
    reason: input.reason,
    status: "pending",
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + TTL_MS).toISOString()
  };
  writeAll([record, ...rows]);
  db.logAudit({
    tenantId: input.tenantId,
    actorId: input.requestedById,
    actorName: input.requestedBy,
    action: "REQUEST_EMPLOYEE_APPROVAL",
    entity: "Employee",
    entityId: record.id,
    details: `\u0637\u0644\u0628 \u062A\u0635\u0631\u064A\u062D \u0645\u0627\u0644\u0643 \u0644\u0625\u0636\u0627\u0641\u0629 \xAB${input.employeeName}\xBB \u2014 ${input.reason}`
  });
  return record;
}
function getApproval(tenantId, id) {
  return readAll().find((r) => r.tenantId === tenantId && r.id === id) || null;
}
function listPending(tenantId) {
  return readAll().filter((r) => r.tenantId === tenantId && r.status === "pending");
}
function approve(tenantId, id, approvedBy) {
  const rows = readAll();
  const rec = rows.find((r) => r.tenantId === tenantId && r.id === id);
  if (!rec || rec.status !== "pending") return null;
  if (isExpired(rec)) return null;
  rec.status = "approved";
  rec.approvedAt = (/* @__PURE__ */ new Date()).toISOString();
  rec.approvedBy = approvedBy;
  writeAll(rows);
  db.logAudit({
    tenantId,
    actorId: "owner",
    actorName: approvedBy,
    action: "APPROVE_EMPLOYEE",
    entity: "Employee",
    entityId: rec.id,
    details: `\u0635\u0627\u062F\u0642 \u0627\u0644\u0645\u0627\u0644\u0643 \u0639\u0644\u0649 \u0625\u0636\u0627\u0641\u0629 \xAB${rec.employeeName}\xBB`
  });
  return rec;
}
function reject(tenantId, id, rejectedBy) {
  const rows = readAll();
  const rec = rows.find((r) => r.tenantId === tenantId && r.id === id);
  if (!rec || rec.status !== "pending") return null;
  rec.status = "rejected";
  rec.approvedAt = (/* @__PURE__ */ new Date()).toISOString();
  rec.approvedBy = rejectedBy;
  writeAll(rows);
  db.logAudit({
    tenantId,
    actorId: "owner",
    actorName: rejectedBy,
    action: "REJECT_EMPLOYEE",
    entity: "Employee",
    entityId: rec.id,
    details: `\u0631\u0641\u0636 \u0627\u0644\u0645\u0627\u0644\u0643 \u0625\u0636\u0627\u0641\u0629 \xAB${rec.employeeName}\xBB`
  });
  return rec;
}
function consumeApproval(tenantId, id, expected) {
  const rows = readAll();
  const rec = rows.find((r) => r.tenantId === tenantId && r.id === id);
  if (!rec) return { ok: false, error: "\u0637\u0644\u0628 \u0627\u0644\u062A\u0635\u0631\u064A\u062D \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  if (isExpired(rec)) return { ok: false, error: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u062A\u0635\u0631\u064A\u062D \u2014 \u0627\u0637\u0644\u0628 \u062A\u0635\u0631\u064A\u062D\u0627\u064B \u062C\u062F\u064A\u062F\u0627\u064B \u0645\u0646 \u0627\u0644\u0645\u0627\u0644\u0643." };
  if (rec.status === "pending") return { ok: false, error: "\u0644\u0645 \u064A\u0648\u0627\u0641\u0642 \u0627\u0644\u0645\u0627\u0644\u0643 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0628\u0639\u062F." };
  if (rec.status === "rejected") return { ok: false, error: "\u0631\u0641\u0636 \u0627\u0644\u0645\u0627\u0644\u0643 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628." };
  if (rec.status === "used") return { ok: false, error: "\u0647\u0630\u0627 \u0627\u0644\u062A\u0635\u0631\u064A\u062D \u0627\u0633\u062A\u064F\u062E\u062F\u0645 \u0645\u0646 \u0642\u0628\u0644 \u2014 \u0627\u0637\u0644\u0628 \u062A\u0635\u0631\u064A\u062D\u0627\u064B \u062C\u062F\u064A\u062F\u0627\u064B." };
  if (rec.requestedById !== expected.requestedById || rec.employeeName !== expected.employeeName.trim().slice(0, 120) || rec.employeeRole !== expected.employeeRole || !samePermissions(rec.permissions, expected.permissions)) {
    return { ok: false, error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0637\u0644\u0628 \u062A\u063A\u064A\u0651\u0631\u062A \u0623\u0648 \u0644\u0627 \u062A\u0637\u0627\u0628\u0642 \u0627\u0644\u062A\u0635\u0631\u064A\u062D \u0627\u0644\u0645\u0639\u062A\u0645\u062F. \u0627\u0637\u0644\u0628 \u0645\u0648\u0627\u0641\u0642\u0629 \u062C\u062F\u064A\u062F\u0629 \u0645\u0646 \u0627\u0644\u0645\u0627\u0644\u0643." };
  }
  rec.status = "used";
  rec.usedAt = (/* @__PURE__ */ new Date()).toISOString();
  writeAll(rows);
  return { ok: true, record: rec };
}

// src/server/staffPinSecurity.ts
init_pg();
import { createHash as createHash2, randomBytes as randomBytes2, scryptSync, timingSafeEqual } from "node:crypto";
var SCRYPT_N = 16384;
var SCRYPT_R = 8;
var SCRYPT_P = 1;
var KEY_LENGTH = 64;
var WINDOW_MS = 15 * 60 * 1e3;
var MAX_ATTEMPTS = 5;
var LOCK_MS = 15 * 60 * 1e3;
function normalizeStaffPin(value) {
  if (typeof value !== "string" || !/^\d{4,6}$/.test(value)) return null;
  if (/^(\d)\1+$/.test(value)) return null;
  if (["0000", "1234", "4321", "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "123456", "654321", "1122", "1212", "2580"].includes(value)) return null;
  const digits = value.split("").map(Number);
  const ascending = digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 1) % 10);
  const descending = digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 9) % 10);
  if (ascending || descending) return null;
  return value;
}
function deriveHash(pin) {
  const salt = randomBytes2(16);
  const derived = scryptSync(pin, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 });
  return "scrypt$" + SCRYPT_N + "$" + SCRYPT_R + "$" + SCRYPT_P + "$" + salt.toString("base64url") + "$" + derived.toString("base64url");
}
function createStaffPinHash(value) {
  const pin = normalizeStaffPin(value);
  return pin ? deriveHash(pin) : null;
}
function verifyStaffPinHash(value, encoded) {
  const pin = typeof value === "string" && /^\d{4,6}$/.test(value) ? value : null;
  if (!pin || typeof encoded !== "string" || encoded.length > 512) return false;
  const parts = encoded.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  if (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P) return false;
  try {
    const salt = Buffer.from(parts[4], "base64url");
    const expected = Buffer.from(parts[5], "base64url");
    if (salt.length !== 16 || expected.length !== KEY_LENGTH) return false;
    const actual = scryptSync(pin, salt, KEY_LENGTH, { N: n, r, p, maxmem: 64 * 1024 * 1024 });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
function setEmployeeStaffPin(employee, value) {
  const hash = createStaffPinHash(value);
  if (!hash) return false;
  employee.pinHash = hash;
  employee.pinVersion = 1;
  employee.pinUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  delete employee.pin;
  delete employee.pinWasUsedOnce;
  return true;
}
function safeLegacyEqual(input, stored) {
  const a = createHash2("sha256").update(input, "utf8").digest();
  const b = createHash2("sha256").update(stored, "utf8").digest();
  return timingSafeEqual(a, b);
}
function verifyAndMigrateEmployeePin(employee, value) {
  const pin = typeof value === "string" && /^\d{4,6}$/.test(value) ? value : null;
  if (!pin) return false;
  if (employee.pinHash) return verifyStaffPinHash(pin, employee.pinHash);
  const legacy = typeof employee.pin === "string" ? employee.pin : "";
  if (!/^\d{4,6}$/.test(legacy) || !safeLegacyEqual(pin, legacy)) return false;
  employee.pinHash = deriveHash(pin);
  employee.pinVersion = 1;
  employee.pinUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  delete employee.pin;
  return true;
}
async function clearAllStaffPinAttempts(tenantId, employeeId) {
  const prefix = attemptPrefix(tenantId, employeeId);
  if (!isDbEnabled()) {
    for (const key of Array.from(localAttempts.keys())) {
      if (key.startsWith(prefix)) localAttempts.delete(key);
    }
    return;
  }
  await ensureAttemptTable();
  await query("DELETE FROM sanad_staff_pin_attempts WHERE attempt_key LIKE $1", [prefix + "%"]);
}
var localAttempts = /* @__PURE__ */ new Map();
var tableReady = null;
var localCalls = 0;
function attemptPrefix(tenantId, employeeId) {
  return createHash2("sha256").update("sanad-staff-pin-v1:" + tenantId + ":" + employeeId, "utf8").digest("hex").slice(0, 32) + ":";
}
function attemptKey(tenantId, employeeId, scope = "") {
  return attemptPrefix(tenantId, employeeId) + createHash2("sha256").update(String(scope || "default"), "utf8").digest("hex").slice(0, 16);
}
function pinAttemptScope(ip) {
  const raw = String(ip || "").trim();
  if (!raw) return "unknown";
  return createHash2("sha256").update("sanad-staff-ip:" + raw, "utf8").digest("hex").slice(0, 16);
}
async function ensureAttemptTable() {
  if (!tableReady) {
    tableReady = query(
      "CREATE TABLE IF NOT EXISTS sanad_staff_pin_attempts (attempt_key text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, window_started_at bigint NOT NULL, locked_until bigint NOT NULL DEFAULT 0, updated_at bigint NOT NULL)"
    ).then(() => void 0).catch((err) => {
      tableReady = null;
      throw err;
    });
  }
  await tableReady;
}
async function peekStaffPinLock(tenantId, employeeId, scope = "") {
  const now = Date.now();
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    const current = localAttempts.get(key);
    if (current?.lockedUntil && current.lockedUntil > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((current.lockedUntil - now) / 1e3) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  await ensureAttemptTable();
  const { rows } = await query("SELECT locked_until FROM sanad_staff_pin_attempts WHERE attempt_key = $1", [key]);
  const lockedUntil = Number(rows[0]?.locked_until || 0);
  if (lockedUntil > now) return { allowed: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1e3) };
  return { allowed: true, retryAfterSeconds: 0 };
}
async function registerStaffPinFailure(tenantId, employeeId, scope = "") {
  const now = Date.now();
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    const current = localAttempts.get(key);
    const state = !current || now - current.windowStartedAt >= WINDOW_MS ? { count: 0, windowStartedAt: now, lockedUntil: 0 } : current;
    state.count += 1;
    if (state.count >= MAX_ATTEMPTS) state.lockedUntil = now + LOCK_MS;
    localAttempts.set(key, state);
    return state.lockedUntil > now ? { locked: true, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1e3) } : { locked: false, retryAfterSeconds: 0 };
  }
  await ensureAttemptTable();
  const sql = "INSERT INTO sanad_staff_pin_attempts (attempt_key, failures, window_started_at, locked_until, updated_at) VALUES ($1, 1, $2, 0, $2) ON CONFLICT (attempt_key) DO UPDATE SET failures = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.failures WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN 1 ELSE sanad_staff_pin_attempts.failures + 1 END, window_started_at = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.window_started_at WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN EXCLUDED.updated_at ELSE sanad_staff_pin_attempts.window_started_at END, locked_until = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.locked_until WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN 0 WHEN sanad_staff_pin_attempts.failures + 1 >= $4 THEN EXCLUDED.updated_at + $5 ELSE 0 END, updated_at = EXCLUDED.updated_at RETURNING failures, locked_until";
  const { rows } = await query(sql, [key, now, WINDOW_MS, MAX_ATTEMPTS, LOCK_MS]);
  const lockedUntil = Number(rows[0]?.locked_until || 0);
  if (lockedUntil > now) return { locked: true, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1e3) };
  return { locked: false, retryAfterSeconds: 0 };
}
async function clearStaffPinAttempts(tenantId, employeeId, scope = "") {
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    localAttempts.delete(key);
    return;
  }
  await ensureAttemptTable();
  await query("DELETE FROM sanad_staff_pin_attempts WHERE attempt_key = $1", [key]);
  localCalls += 1;
  if (localCalls % 100 === 0) {
    await query("DELETE FROM sanad_staff_pin_attempts WHERE updated_at < $1", [Date.now() - 24 * 60 * 60 * 1e3]);
  }
}

// src/server/securitySessions.ts
import { createHash as createHash3, createHmac, randomBytes as randomBytes3, randomInt, timingSafeEqual as timingSafeEqual2 } from "node:crypto";
function safeEqual(a, b) {
  const first = createHash3("sha256").update(a, "utf8").digest();
  const second = createHash3("sha256").update(b, "utf8").digest();
  return timingSafeEqual2(first, second);
}
function validSigningSecret(secret) {
  return typeof secret === "string" && secret.length >= 32 && secret.length <= 1024;
}
function passwordMatches(input, configured2) {
  if (typeof input !== "string" || input.length > 1024 || !configured2 || configured2.length > 1024) return false;
  return safeEqual(input, configured2);
}
var MERCHANT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newMerchantCode() {
  const block = () => Array.from({ length: 4 }, () => MERCHANT_CODE_ALPHABET[randomInt(MERCHANT_CODE_ALPHABET.length)]).join("");
  return `SND-${block()}-${block()}-${block()}`;
}
function merchantCodeHash(input) {
  if (typeof input !== "string" || input.length > 80) return null;
  const normalized = input.toUpperCase().replace(/[\s-]/g, "");
  if (/^SND[A-HJ-NP-Z2-9]{8,16}$/.test(normalized)) {
    return createHash3("sha256").update(`sanad-merchant-code-v2:${normalized}`, "utf8").digest("hex");
  }
  if (/^SND[0-9A-F]{40}$/.test(normalized)) {
    return createHash3("sha256").update(`sanad-merchant-code-v1:${normalized}`, "utf8").digest("hex");
  }
  return null;
}
function adminRevision(password) {
  return createHash3("sha256").update(`sanad-admin-password-v1:${password}`, "utf8").digest("hex");
}
function signature(payload, secret) {
  return createHmac("sha256", secret).update(`sanad-session-v1.${payload}`).digest("base64url");
}
function signSession(input, secret, now = Date.now()) {
  if (!validSigningSecret(secret)) throw new Error("AUTH_SECRET_NOT_CONFIGURED");
  if (!/^[0-9a-f]{64}$/.test(input.revision)) throw new Error("INVALID_REVISION");
  if ((input.role === "merchant" || input.role === "staff") && (typeof input.tenantId !== "string" || !input.tenantId || input.tenantId.length > 200)) throw new Error("TENANT_REQUIRED");
  if (input.role === "admin" && input.tenantId !== void 0) throw new Error("INVALID_ADMIN_TENANT");
  if (input.role === "staff" && (typeof input.employeeId !== "string" || !input.employeeId || input.employeeId.length > 200)) throw new Error("EMPLOYEE_REQUIRED");
  const maxAge = input.role === "admin" ? 12 * 60 * 60 * 1e3 : 14 * 24 * 60 * 60 * 1e3;
  const claims = {
    v: 1,
    role: input.role,
    ...input.role === "merchant" || input.role === "staff" ? { tenantId: input.tenantId } : {},
    ...input.role === "staff" ? { employeeId: input.employeeId } : {},
    revision: input.revision,
    issuedAt: now,
    expiresAt: now + maxAge,
    nonce: randomBytes3(16).toString("hex")
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}
function verifySession(token2, secret, role, now = Date.now()) {
  if (!validSigningSecret(secret) || typeof token2 !== "string" || token2.length > 4096) return null;
  const pieces = token2.split(".");
  if (pieces.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(pieces[0]) || !/^[A-Za-z0-9_-]{43}$/.test(pieces[1])) return null;
  if (!safeEqual(pieces[1], signature(pieces[0], secret))) return null;
  try {
    const value = JSON.parse(Buffer.from(pieces[0], "base64url").toString("utf8"));
    if (!value || typeof value !== "object") return null;
    const claims = value;
    if (claims.v !== 1 || claims.role !== role || !Number.isSafeInteger(claims.issuedAt) || !Number.isSafeInteger(claims.expiresAt) || claims.issuedAt > now || claims.expiresAt <= now || claims.expiresAt <= claims.issuedAt || !/^[0-9a-f]{64}$/.test(claims.revision) || !/^[0-9a-f]{32}$/.test(claims.nonce)) return null;
    if ((claims.role === "merchant" || claims.role === "staff") && (typeof claims.tenantId !== "string" || !claims.tenantId || claims.tenantId.length > 200)) return null;
    if (claims.role === "admin" && claims.tenantId !== void 0) return null;
    if (claims.role === "staff" && (typeof claims.employeeId !== "string" || !claims.employeeId || claims.employeeId.length > 200)) return null;
    const maxAge = role === "admin" ? 12 * 60 * 60 * 1e3 : 14 * 24 * 60 * 60 * 1e3;
    if (claims.expiresAt - claims.issuedAt > maxAge) return null;
    return claims;
  } catch {
    return null;
  }
}
function sessionRevisionMatches(claims, expected) {
  return typeof expected === "string" && /^[0-9a-f]{64}$/.test(expected) && safeEqual(claims.revision, expected);
}

// src/server/auth.ts
function getSecret() {
  return process.env.SANAD_AUTH_SECRET;
}
function getAdminPassword() {
  return process.env.SANAD_ADMIN_PASSWORD;
}
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}
function bearerToken(req) {
  const h = req.headers.authorization || "";
  if (h.toLowerCase().startsWith("bearer ")) return h.slice(7).trim();
  return void 0;
}
function extractToken(req, names) {
  const cookies = parseCookies(req.headers.cookie);
  for (const n of names) {
    if (cookies[n]) return cookies[n];
  }
  const bearer = bearerToken(req);
  if (bearer) return bearer;
  const alt = req.headers["x-admin-token"] || req.headers["x-merchant-token"];
  if (alt) return alt;
  return void 0;
}
function cookieOpts(maxAgeSec) {
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  return `HttpOnly; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${isProd ? "; Secure" : ""}`;
}
function setCookie(res, name, value, maxAgeSec) {
  const serialized = `${name}=${encodeURIComponent(value)}; ${cookieOpts(maxAgeSec)}`;
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", serialized);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing, serialized]);
  } else {
    res.setHeader("Set-Cookie", [existing, serialized]);
  }
}
function clearCookie(res, name) {
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  const serialized = `${name}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${isProd ? "; Secure" : ""}`;
  const existing = res.getHeader("Set-Cookie");
  if (!existing) res.setHeader("Set-Cookie", serialized);
  else if (Array.isArray(existing)) res.setHeader("Set-Cookie", [...existing, serialized]);
  else res.setHeader("Set-Cookie", [existing, serialized]);
}
function authSecretConfigured() {
  return validSigningSecret(getSecret());
}
function adminAuthMiddleware(req, res, next) {
  const secret = getSecret();
  const password = getAdminPassword();
  if (!validSigningSecret(secret) || !password) {
    if (process.env.NODE_ENV !== "production" && !process.env.VERCEL && !validSigningSecret(secret)) {
      req.adminName = "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 (\u0645\u0624\u0642\u062A \u2014 \u0628\u0644\u0627 \u062D\u0645\u0627\u064A\u0629)";
      return next();
    }
    return res.status(500).json({ error: "AUTH_NOT_CONFIGURED", message: "\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0645\u0627\u0646 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
  }
  const token2 = extractToken(req, ["sanad_admin_token", "sanad_admin"]);
  if (!token2) return res.status(401).json({ error: "UNAUTHORIZED", message: "\u064A\u062C\u0628 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0623\u0648\u0644\u0627\u064B." });
  const claims = verifySession(token2, secret, "admin");
  if (!claims) return res.status(401).json({ error: "UNAUTHORIZED", message: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u062C\u0644\u0633\u0629\u060C \u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
  const expected = adminRevision(password);
  if (!sessionRevisionMatches(claims, expected)) {
    return res.status(401).json({ error: "UNAUTHORIZED", message: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u062A\u063A\u064A\u0651\u0631\u062A\u060C \u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
  }
  req.adminName = "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629";
  req.adminRevision = expected;
  req.adminClaims = claims;
  next();
}
function merchantAuthMiddleware(req, res, next) {
  const secret = getSecret();
  if (!validSigningSecret(secret)) {
    if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
      return res.status(500).json({ error: "AUTH_NOT_CONFIGURED", message: "\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0623\u0645\u0627\u0646 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
    }
    const fallbackId = req.headers["x-tenant-id"] || "tenant_alrowad";
    const fallbackTenant = db.getTenant(fallbackId);
    if (!fallbackTenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645" });
    const authReq2 = req;
    authReq2.tenantId = fallbackId;
    authReq2.actorName = fallbackTenant.ownerName || fallbackTenant.tradeName || "\u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631";
    authReq2.actorRole = "owner";
    authReq2.actorId = "emp_owner_" + fallbackId;
    authReq2.authRole = "merchant";
    return next();
  }
  const token2 = extractToken(req, ["sanad_merchant_token", "sanad_merchant"]);
  if (!token2) return res.status(401).json({ error: "UNAUTHORIZED", message: "\u064A\u062C\u0628 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631 \u0623\u0648\u0644\u0627\u064B." });
  const claims = verifySession(token2, secret, "merchant");
  if (!claims || !claims.tenantId) return res.status(401).json({ error: "UNAUTHORIZED", message: "\u062C\u0644\u0633\u0629 \u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
  const tenant = db.getTenant(claims.tenantId);
  if (!tenant) return res.status(401).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (tenant.status === "suspended") return res.status(403).json({ error: "TENANT_SUSPENDED", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0648\u0642\u0648\u0641." });
  const storedHash = tenant.merchantCodeHash;
  if (!storedHash || !/^[0-9a-f]{64}$/.test(storedHash)) {
    return res.status(401).json({ error: "CODE_NOT_ISSUED", message: "\u0644\u0645 \u064A\u062A\u0645 \u0625\u0635\u062F\u0627\u0631 \u0631\u0645\u0632 \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631 \u0628\u0639\u062F." });
  }
  if (!sessionRevisionMatches(claims, storedHash)) {
    return res.status(401).json({ error: "CODE_ROTATED", message: "\u0631\u0645\u0632 \u0627\u0644\u0645\u062A\u062C\u0631 \u062A\u063A\u064A\u0651\u0631\u060C \u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
  }
  const authReq = req;
  authReq.tenantId = tenant.id;
  const staffToken = parseCookies(req.headers.cookie)["sanad_staff_token"];
  if (staffToken) {
    const staffClaims = verifySession(staffToken, secret, "staff");
    if (!staffClaims || staffClaims.tenantId !== tenant.id) {
      clearCookie(res, "sanad_staff_token");
      return res.status(401).json({
        error: "STAFF_SESSION_INVALID",
        message: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u0645\u0648\u0638\u0641 \u0623\u0648 \u0644\u0645 \u062A\u0639\u062F \u0635\u0627\u0644\u062D\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B."
      });
    }
    const staffEmployee = (db.getSchema().employees || []).find((e) => e.id === staffClaims.employeeId && e.tenantId === tenant.id);
    if (!staffEmployee || staffEmployee.isActive === false) {
      clearCookie(res, "sanad_staff_token");
      return res.status(403).json({ error: "STAFF_REVOKED", message: "\u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u2014 \u0631\u0627\u062C\u0639 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631." });
    }
    authReq.actorId = staffEmployee.id;
    authReq.actorName = staffEmployee.name;
    authReq.actorRole = staffEmployee.role;
    authReq.authRole = "merchant";
    req.merchantClaims = claims;
    req.staffSession = true;
    return next();
  }
  authReq.actorId = `emp_owner_${tenant.id}`;
  authReq.actorName = tenant.ownerName || tenant.tradeName || "\u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631";
  authReq.actorRole = "owner";
  authReq.authRole = "merchant";
  req.merchantClaims = claims;
  next();
}
function issueAdminSession(password, res) {
  const secret = getSecret();
  const configured2 = getAdminPassword();
  if (!validSigningSecret(secret) || !configured2) return null;
  if (!passwordMatches(password, configured2)) return null;
  const revision = adminRevision(configured2);
  const token2 = signSession({ role: "admin", revision }, secret);
  setCookie(res, "sanad_admin_token", token2, 12 * 60 * 60);
  return token2;
}
function destroyAdminSession(res) {
  clearCookie(res, "sanad_admin_token");
}
function issueMerchantSession(tenantId, codeHash, res) {
  const secret = getSecret();
  if (!validSigningSecret(secret)) return null;
  const tenant = db.getTenant(tenantId);
  if (!tenant) return null;
  const stored = tenant.merchantCodeHash;
  if (stored !== codeHash) return null;
  const token2 = signSession({ role: "merchant", tenantId, revision: codeHash }, secret);
  setCookie(res, "sanad_merchant_token", token2, 14 * 24 * 60 * 60);
  return token2;
}
function destroyMerchantSession(res) {
  clearCookie(res, "sanad_merchant_token");
  clearCookie(res, "sanad_staff_token");
}
function issueStaffSession(tenantId, revision, employeeId, res) {
  const secret = getSecret();
  if (!validSigningSecret(secret)) return null;
  try {
    const token2 = signSession({ role: "staff", tenantId, employeeId, revision }, secret);
    setCookie(res, "sanad_staff_token", token2, 12 * 60 * 60);
    return token2;
  } catch {
    return null;
  }
}
function destroyStaffSession(res) {
  clearCookie(res, "sanad_staff_token");
}
function listStaffForLogin(tenantId) {
  return (db.getSchema().employees || []).filter((e) => e.tenantId === tenantId && e.isActive !== false && e.role !== "super_admin").map((e) => ({ id: e.id, name: e.name, role: e.role }));
}
function staffPinMatches(tenantId, employeeId, pin) {
  const employee = (db.getSchema().employees || []).find((e) => e.id === employeeId && e.tenantId === tenantId);
  if (!employee || employee.isActive === false) return { error: "EMPLOYEE_NOT_FOUND" };
  const wasLegacy = !employee.pinHash && typeof employee.pin === "string";
  const legacyWeak = wasLegacy && !normalizeStaffPin(employee.pin);
  if (employee.pinWasUsedOnce === true) {
    return { error: "PIN_MUST_BE_CHANGED" };
  }
  if (!verifyAndMigrateEmployeePin(employee, pin)) return { error: "INVALID_PIN" };
  if (legacyWeak) {
    employee.pinWasUsedOnce = true;
    db.commit();
  } else if (wasLegacy) {
    db.commit();
  }
  return { employee, mustChangePin: legacyWeak };
}

// src/server/routes.ts
import crypto2 from "node:crypto";
var apiRouter = Router();
function cronAuthMiddleware(req, res, next) {
  const expected = process.env.CRON_SECRET;
  const authorization = req.headers.authorization || "";
  const prefix = "Bearer ";
  if (typeof expected !== "string" || expected.length < 32) {
    return res.status(503).json({ error: "CRON_AUTH_NOT_CONFIGURED", message: "\u0625\u0639\u062F\u0627\u062F \u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u062C\u062F\u0648\u0644\u0629 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644." });
  }
  if (!authorization.startsWith(prefix)) {
    return res.status(401).json({ error: "CRON_UNAUTHORIZED" });
  }
  const supplied = Buffer.from(authorization.slice(prefix.length), "utf8");
  const configured2 = Buffer.from(expected, "utf8");
  if (supplied.length !== configured2.length || !crypto2.timingSafeEqual(supplied, configured2)) {
    return res.status(401).json({ error: "CRON_UNAUTHORIZED" });
  }
  return next();
}
apiRouter.get("/barcode-lookup/:barcode", barcodeLookupHandler);
function tryMerchantTenantId(req) {
  const secret = process.env.SANAD_AUTH_SECRET;
  if (!validSigningSecret(secret)) return null;
  const cookieHeader = req.headers.cookie;
  let token2;
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const eq = part.indexOf("=");
      if (eq === -1) continue;
      const k = part.slice(0, eq).trim();
      if (k === "sanad_merchant_token") token2 = decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  if (!token2) {
    const h = req.headers.authorization || "";
    if (h.toLowerCase().startsWith("bearer ")) token2 = h.slice(7).trim();
  }
  if (!token2) token2 = req.headers["x-merchant-token"] || void 0;
  if (!token2) return null;
  const claims = verifySession(token2, secret, "merchant");
  if (!claims || !claims.tenantId) return null;
  const tenant = db.getTenant(claims.tenantId);
  if (!tenant) return null;
  const stored = tenant.merchantCodeHash;
  if (!stored || claims.revision !== stored) return null;
  return claims.tenantId;
}
apiRouter.get("/auth/status", (req, res) => {
  res.json({
    authSecretConfigured: authSecretConfigured(),
    adminPasswordConfigured: !!process.env.SANAD_ADMIN_PASSWORD
  });
});
apiRouter.post("/auth/admin/login", (req, res) => {
  const { password } = req.body || {};
  if (!validSigningSecret(process.env.SANAD_AUTH_SECRET)) {
    return res.status(500).json({ error: "AUTH_NOT_CONFIGURED", message: "\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u063A\u064A\u0631 \u0645\u064F\u0647\u064A\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
  }
  if (!process.env.SANAD_ADMIN_PASSWORD) {
    return res.status(500).json({ error: "ADMIN_NOT_CONFIGURED", message: "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u064F\u0647\u064A\u0623\u0629." });
  }
  const token2 = issueAdminSession(String(password || ""), res);
  if (!token2) return res.status(401).json({ error: "INVALID_CREDENTIALS", message: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." });
  res.json({ success: true, token: token2 });
});
apiRouter.post("/auth/admin/logout", (req, res) => {
  destroyAdminSession(res);
  res.json({ success: true });
});
apiRouter.get("/auth/admin/me", adminAuthMiddleware, (req, res) => {
  res.json({ authenticated: true, role: "admin" });
});
apiRouter.post("/auth/merchant/enter", async (req, res) => {
  const rawCode = String(req.body?.code || "").trim().toUpperCase();
  if (!rawCode) return res.status(400).json({ error: "CODE_REQUIRED", message: "\u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0645\u062A\u062C\u0631\u0643." });
  if (!validSigningSecret(process.env.SANAD_AUTH_SECRET)) {
    return res.status(500).json({ error: "AUTH_NOT_CONFIGURED", message: "\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u063A\u064A\u0631 \u0645\u064F\u0647\u064A\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
  }
  const compact = rawCode.replace(/[^A-Z0-9]/g, "");
  const hash = merchantCodeHash(rawCode);
  const applications = db.getTenantApplications();
  let tenant = (hash ? db.findTenantByMerchantCodeHash(hash) : void 0) || db.getSchema().tenants.find((t) => String(t.merchantCodeDisplay || "") === compact);
  const application = applications.find((a) => (a.activationCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === compact);
  if (!tenant && !application) {
    return res.status(401).json({ error: "INVALID_CODE", message: "\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u2014 \u0627\u0646\u0633\u062E \u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u0643\u0648\u062F \u0643\u0645\u0627 \u0647\u064A \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
  }
  let createdNow = false;
  if (!tenant && application) {
    if (application.status !== "approved") {
      return res.status(400).json({
        error: "NOT_APPROVED",
        message: application.status === "pending" ? "\u0637\u0644\u0628\u0643 \u0644\u0633\u0647 \u0642\u064A\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u2014 \u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644 \u064A\u0635\u0628\u062D \u0635\u0627\u0644\u062D\u0627\u064B \u0628\u0639\u062F \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629." : "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0645\u0631\u0641\u0648\u0636\u060C \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F."
      });
    }
    tenant = (application.tenantId ? db.getTenant(application.tenantId) : void 0) || db.getSchema().tenants.find((t) => t.phone === application.phone);
    if (!tenant) {
      const now = /* @__PURE__ */ new Date();
      const tenantId = `tenant_${application.id.replace(/^tapp_?/, "").slice(0, 10) || Date.now()}`;
      const created = {
        id: tenantId,
        ownerName: application.ownerName,
        accountSegment: application.accountSegment || "retailer",
        isVip: false,
        slug: (application.storeName || "store").trim().replace(/\s+/g, "-").slice(0, 40) + "-" + tenantId.slice(-4),
        name: application.storeName,
        tradeName: application.storeName,
        phone: application.phone,
        city: application.city || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
        address: [application.wilaya, application.city].filter(Boolean).join(" - "),
        currency: "SDG",
        status: "active",
        subscriptionPlanId: "plan_starter",
        subscriptionExpiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1e3).toISOString(),
        settings: {
          receiptHeader: `${application.storeName}${application.city ? ` \u2014 ${application.city}` : ""}
\u0647\u0627\u062A\u0641: ${application.phone}`,
          receiptFooter: "\u0634\u0643\u0631\u0627\u064B \u0644\u0632\u064A\u0627\u0631\u062A\u0643\u0645!",
          allowNegativeStock: false,
          defaultMaxDiscountPct: 10,
          zatcaQrEnabled: false,
          costingMethod: "weighted_average",
          vatEnabled: false,
          defaultVatPct: 0,
          pricesIncludeVat: false,
          showVatBreakdown: true,
          showTaxPerItem: true,
          loyaltyRateSdgPerPoint: 1e3
        },
        createdAt: now.toISOString()
      };
      db.getSchema().tenants.push(created);
      const branches = Math.max(1, Number(application.branchesCount) || 1);
      for (let i = 1; i <= branches; i++) {
        db.getSchema().branches.push({
          id: `branch_${tenantId}_${i}`,
          tenantId,
          name: i === 1 ? "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A" : `\u0641\u0631\u0639 ${i}`,
          code: `B${i}`,
          city: application.city || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
          address: application.wilaya ? `${application.wilaya} - ${application.city || ""}` : "",
          phone: application.phone,
          isMain: i === 1,
          isActive: true
        });
      }
      ensureOwnerEmployee(tenantId, application.ownerName, application.phone);
      createdNow = true;
      application.tenantId = tenantId;
      application.activatedAt = now.toISOString();
      tenant = created;
      notify({
        app: "admin",
        kind: "new_store_request",
        title: "\u0645\u062A\u062C\u0631 \u062C\u062F\u064A\u062F \u062F\u062E\u0644 \u0628\u0643\u0648\u062F\u0647",
        body: `${created.name} \u2014 ${created.city} \u2022 \u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0645\u062A\u062C\u0631 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0639\u0646\u062F \u0627\u0644\u062F\u062E\u0648\u0644`,
        linkTab: "merchants",
        tenantId
      }).catch(() => {
      });
    }
  }
  if (!tenant) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0627\u0644\u0645\u062A\u062C\u0631 \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
  if (tenant.status === "suspended") return res.status(403).json({ error: "TENANT_SUSPENDED", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0648\u0642\u0648\u0641 \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
  const storedHashNow = String(tenant.merchantCodeHash || "");
  const storedDisplayNow = String(tenant.merchantCodeDisplay || "");
  if (!createdNow && hash && storedHashNow && storedHashNow !== hash && storedDisplayNow && storedDisplayNow !== compact) {
    return res.status(401).json({
      error: "CODE_REPLACED",
      message: "\u0647\u0630\u0627 \u0643\u0648\u062F \u0642\u062F\u064A\u0645 \u2014 \u0627\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631 \u0631\u0633\u0627\u0644\u0629 \u0643\u0648\u062F \u0623\u0631\u0633\u0644\u062A\u0647\u0627 \u0644\u0643 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F."
    });
  }
  let codeUsed = String(tenant.merchantCodeDisplay || "");
  if (hash) {
    const storedHash = String(tenant.merchantCodeHash || "");
    const sameCode = !codeUsed || codeUsed === compact;
    if (sameCode && storedHash !== hash) {
      db.setMerchantCode(tenant.id, hash, "enter_self_heal", compact);
    }
    codeUsed = codeUsed || compact;
  }
  db.commit();
  const token2 = issueMerchantSession(tenant.id, String(tenant.merchantCodeHash), res);
  if (!token2) return res.status(500).json({ error: "ISSUE_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u062C\u0644\u0633\u0629 \u2014 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629." });
  db.logAudit({
    tenantId: tenant.id,
    actorId: "owner",
    actorName: tenant.ownerName || tenant.tradeName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062A\u062C\u0631",
    action: "MERCHANT_LOGIN",
    entity: "Tenant",
    entityId: tenant.id,
    details: "\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631 \u0628\u0643\u0648\u062F\u0647 (\u0645\u062F\u062E\u0644 \xAB\u0645\u062A\u062C\u0631\u064A\xBB \u0627\u0644\u0639\u0627\u0645)"
  });
  res.json({
    success: true,
    token: token2,
    tenant: { id: tenant.id, name: tenant.name, tradeName: tenant.tradeName, slug: tenant.slug, city: tenant.city },
    merchantCode: codeUsed ? codeOnlyMessage(codeUsed) : null,
    welcomeMessage: welcomeMessage({ code: codeUsed, storeName: tenant.name || tenant.tradeName })
  });
});
apiRouter.post("/auth/merchant/login", (req, res) => {
  const { code, slug, tenantId } = req.body || {};
  const rawCode = String(code || "").trim();
  if (!validSigningSecret(process.env.SANAD_AUTH_SECRET)) {
    return res.status(500).json({ error: "AUTH_NOT_CONFIGURED", message: "\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u063A\u064A\u0631 \u0645\u064F\u0647\u064A\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645." });
  }
  const hash = merchantCodeHash(rawCode);
  let legacyByPrefix = null;
  if (!hash) {
    const app = db.getTenantApplications().find((a) => (a.activationCode || "").toUpperCase() === rawCode.toUpperCase());
    if (app) {
      if (app.status !== "approved") {
        return res.status(400).json({ error: "NOT_APPROVED", message: "\u0637\u0644\u0628\u0643 \u0644\u0645 \u064A\u064F\u0639\u062A\u0645\u062F \u0628\u0639\u062F \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628." });
      }
      const linked = (app.tenantId ? db.getTenant(app.tenantId) : null) || db.getSchema().tenants.find((t) => t.phone === app.phone) || null;
      if (!linked) {
        return res.status(409).json({
          error: "NOT_ACTIVATED",
          message: "\u0643\u0648\u062F\u0643 \u0645\u0639\u062A\u0645\u062F \u0644\u0643\u0646 \u0627\u0644\u0645\u062A\u062C\u0631 \u0644\u0645 \u064A\u064F\u0646\u0634\u0623 \u0628\u0639\u062F \u2014 \u0627\u0636\u063A\u0637 \xAB\u062A\u0641\u0639\u064A\u0644 \u0645\u062A\u062C\u0631 \u0628\u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644\xBB \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u064A \u0647\u0630\u0647 \u0627\u0644\u0634\u0627\u0634\u0629."
        });
      }
      const appHash = merchantCodeHash(rawCode);
      if (appHash) db.setMerchantCode(linked.id, appHash, "self_activation", rawCode);
      db.commit();
      if (linked.status === "suspended") return res.status(403).json({ error: "TENANT_SUSPENDED", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0648\u0642\u0648\u0641." });
      const appToken = issueMerchantSession(linked.id, String(linked.merchantCodeHash), res);
      if (!appToken) return res.status(500).json({ error: "ISSUE_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u062C\u0644\u0633\u0629." });
      db.logAudit({ tenantId: linked.id, actorId: "owner", actorName: app.ownerName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062A\u062C\u0631", action: "MERCHANT_LOGIN", entity: "Tenant", entityId: linked.id, details: "\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631 \u0628\u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 (\u0643\u0648\u062F \u0648\u0627\u062D\u062F)" });
      return res.json({
        success: true,
        token: appToken,
        tenant: { id: linked.id, name: linked.name, tradeName: linked.tradeName, slug: linked.slug, city: linked.city }
      });
    }
    const typed = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (typed.startsWith("SND") && typed.length >= 20) {
      const byPrefix = db.getSchema().tenants.filter(
        (t) => /^[0-9a-f]{64}$/.test(String(t.merchantCodeHash || "")) && String(t.merchantCodePrefix || "").toUpperCase().startsWith(typed.slice(0, 16))
      );
      if (byPrefix.length === 1) legacyByPrefix = byPrefix[0];
    }
    if (!legacyByPrefix) {
      return res.status(401).json({ error: "INVALID_CODE", message: "\u0643\u0648\u062F \u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D. \u062A\u0623\u0643\u062F \u0645\u0646 \u0646\u0633\u062E\u0647 \u0643\u0645\u0627 \u0648\u0635\u0644\u0643 \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
    }
  }
  let tenant = hash ? db.findTenantByMerchantCodeHash(hash) : legacyByPrefix || void 0;
  if (!tenant) {
    const compact = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const byStoredCode = db.getSchema().tenants.find(
      (t) => String(t.merchantCodeDisplay || "") === compact
    );
    if (byStoredCode && hash) {
      db.setMerchantCode(byStoredCode.id, hash, "login_self_heal", compact);
      tenant = byStoredCode;
    }
  }
  const hint = String(slug || tenantId || "").trim();
  if (hint) {
    const hinted = db.getTenant(hint) || db.getTenantBySlug(hint);
    if (!hinted) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    if (hinted.id !== tenant?.id) {
      if (tenant) return res.status(401).json({ error: "CODE_TENANT_MISMATCH", message: "\u0627\u0644\u0631\u0645\u0632 \u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
      const stored = hinted.merchantCodeHash;
      if (stored !== hash) return res.status(401).json({ error: "INVALID_CODE", message: "\u0627\u0644\u0631\u0645\u0632 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
      tenant = hinted;
    }
  }
  if (!tenant) {
    const app = db.getTenantApplications().find((a) => (a.activationCode || "").toUpperCase() === rawCode.toUpperCase());
    if (app) {
      if (app.status !== "approved") {
        return res.status(400).json({ error: "NOT_APPROVED", message: "\u0637\u0644\u0628\u0643 \u0644\u0645 \u064A\u064F\u0639\u062A\u0645\u062F \u0628\u0639\u062F \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628." });
      }
      return res.status(409).json({
        error: "NOT_ACTIVATED",
        message: "\u0643\u0648\u062F\u0643 \u0635\u062D\u064A\u062D \u0648\u0645\u0639\u062A\u0645\u062F\u060C \u0644\u0643\u0646 \u0627\u0644\u0645\u062A\u062C\u0631 \u0644\u0645 \u064A\u064F\u0646\u0634\u0623 \u0628\u0639\u062F. \u0627\u0636\u063A\u0637 \xAB\u062A\u0641\u0639\u064A\u0644 \u0645\u062A\u062C\u0631 \u0628\u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644\xBB \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0634\u0627\u0634\u0629 \u0648\u0627\u0643\u062A\u0628 \u0646\u0641\u0633 \u0627\u0644\u0643\u0648\u062F \u2014 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u0642\u0637."
      });
    }
    return res.status(401).json({ error: "INVALID_CODE", message: "\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u2014 \u062A\u0623\u0643\u062F \u0645\u0646 \u0646\u0633\u062E\u0647 \u0643\u0645\u0627 \u0648\u0635\u0644\u0643 \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
  }
  if (tenant.status === "suspended") return res.status(403).json({ error: "TENANT_SUSPENDED", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0648\u0642\u0648\u0641." });
  const token2 = issueMerchantSession(tenant.id, hash, res);
  if (!token2) return res.status(500).json({ error: "ISSUE_FAILED", message: "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u062C\u0644\u0633\u0629." });
  res.json({ success: true, token: token2, tenant: { id: tenant.id, name: tenant.name, tradeName: tenant.tradeName, slug: tenant.slug, city: tenant.city } });
});
apiRouter.post("/auth/merchant/logout", (req, res) => {
  destroyMerchantSession(res);
  res.json({ success: true });
});
apiRouter.get("/auth/staff/list", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  res.json({ success: true, employees: listStaffForLogin(authReq.tenantId) });
});
apiRouter.get("/auth/staff/me", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const employee = (db.getSchema().employees || []).find((e) => e.id === authReq.actorId);
  res.json({
    success: true,
    authenticated: true,
    staffSession: !!req.staffSession,
    employee: employee ? { id: employee.id, name: employee.name, role: employee.role } : { id: authReq.actorId, name: authReq.actorName, role: authReq.actorRole }
  });
});
apiRouter.post("/auth/staff/login", merchantAuthMiddleware, async (req, res) => {
  const authReq = req;
  const { employeeId, pin } = req.body || {};
  const targetEmployeeId = String(employeeId || "");
  const employee = (db.getSchema().employees || []).find((e) => e.id === targetEmployeeId && e.tenantId === authReq.tenantId && e.isActive !== false);
  if (!employee) return res.status(404).json({ error: "EMPLOYEE_NOT_FOUND", message: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
  const scope = pinAttemptScope(req.ip || req.headers["x-forwarded-for"] || "");
  let lock;
  try {
    lock = await peekStaffPinLock(authReq.tenantId, targetEmployeeId, scope);
  } catch (error) {
    console.error("[AUTH] Staff PIN limiter unavailable:", error);
    return res.status(503).json({ error: "PIN_CHECK_UNAVAILABLE", message: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u062D\u0627\u0644\u064A\u0627\u064B \u2014 \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
  }
  if (!lock.allowed) {
    res.setHeader("Retry-After", String(lock.retryAfterSeconds));
    return res.status(429).json({ error: "PIN_TEMPORARILY_LOCKED", retryAfterSeconds: lock.retryAfterSeconds, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u062B\u0645 \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
  }
  const result = staffPinMatches(authReq.tenantId, targetEmployeeId, pin);
  if (result.error === "EMPLOYEE_NOT_FOUND") {
    return res.status(404).json({ error: "EMPLOYEE_NOT_FOUND", message: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
  }
  if (result.error === "PIN_MUST_BE_CHANGED") {
    return res.status(403).json({
      error: "PIN_MUST_BE_CHANGED",
      mustChangePin: true,
      message: "\u0631\u0645\u0632\u0643 \u0627\u0644\u0633\u0631\u064A \u0636\u0639\u064A\u0641 \u0648\u0627\u0633\u062A\u064F\u062E\u062F\u0645 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0644\u0644\u062F\u062E\u0648\u0644. \u0627\u0637\u0644\u0628 \u0645\u0646 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631 \u0636\u0628\u0637 \u0631\u0645\u0632 \u062C\u062F\u064A\u062F (4\u20136 \u0623\u0631\u0642\u0627\u0645 \u063A\u064A\u0631 \u0645\u062A\u0633\u0644\u0633\u0644 \u0648\u0644\u0627 \u0645\u062A\u0643\u0631\u0631)."
    });
  }
  if (result.error === "INVALID_PIN") {
    try {
      const failure = await registerStaffPinFailure(authReq.tenantId, targetEmployeeId, scope);
      if (failure.locked) {
        res.setHeader("Retry-After", String(failure.retryAfterSeconds));
        return res.status(429).json({ error: "PIN_TEMPORARILY_LOCKED", retryAfterSeconds: failure.retryAfterSeconds, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u062B\u0645 \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
      }
    } catch (error) {
      console.error("[AUTH] Staff PIN limiter unavailable:", error);
    }
    return res.status(401).json({ error: "INVALID_PIN", message: "\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u2014 \u062C\u0631\u0651\u0628 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0623\u0648 \u0631\u0627\u062C\u0639 \u0627\u0644\u0645\u0627\u0644\u0643." });
  }
  try {
    await clearStaffPinAttempts(authReq.tenantId, targetEmployeeId, scope);
  } catch (error) {
    console.error("[AUTH] Failed to clear Staff PIN attempts:", error);
    return res.status(503).json({ error: "PIN_CHECK_UNAVAILABLE", message: "\u062A\u0639\u0630\u0651\u0631 \u0625\u0643\u0645\u0627\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u062D\u0627\u0644\u064A\u0627\u064B \u2014 \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
  }
  const tenant = db.getTenant(authReq.tenantId);
  const revision = String(tenant?.merchantCodeHash || "");
  const token2 = issueStaffSession(authReq.tenantId, revision, result.employee.id, res);
  if (!token2) return res.status(500).json({ error: "ISSUE_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0625\u0646\u0634\u0627\u0621 \u062C\u0644\u0633\u0629 \u0627\u0644\u0645\u0648\u0638\u0641." });
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: result.employee.id,
    actorName: result.employee.name,
    action: "STAFF_LOGIN",
    entity: "Employee",
    entityId: result.employee.id,
    details: `\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u0648\u0638\u0641 ${result.employee.name} \u0628\u0631\u0645\u0632\u0647 \u0627\u0644\u0633\u0631\u064A`
  });
  if (result.mustChangePin) {
    db.logAudit({
      tenantId: authReq.tenantId,
      actorId: result.employee.id,
      actorName: result.employee.name,
      action: "STAFF_WEAK_PIN_LOGIN",
      entity: "Employee",
      entityId: result.employee.id,
      details: `\u062F\u062E\u0648\u0644 \u0628\u0631\u0645\u0632 \u0633\u0631\u064A \u0636\u0639\u064A\u0641 \u0642\u062F\u064A\u0645 \u0644\u0644\u0645\u0648\u0638\u0641 ${result.employee.name} \u2014 \u064A\u062C\u0628 \u062A\u063A\u064A\u064A\u0631\u0647`
    });
  }
  res.json({
    success: true,
    token: token2,
    mustChangePin: !!result.mustChangePin,
    employee: { id: result.employee.id, name: result.employee.name, role: result.employee.role, permissions: result.employee.permissions || [] }
  });
});
apiRouter.get("/admin/media-audit", adminAuthMiddleware, async (_req, res) => {
  try {
    await ensureMediaTable();
    const summary = await query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE is_private)::int AS private_total,
         COUNT(*) FILTER (WHERE is_private AND url IS NOT NULL AND url <> '')::int AS private_with_public_url,
         COUNT(*) FILTER (WHERE is_private AND (url IS NULL OR url = ''))::int AS private_clean,
         COUNT(*) FILTER (WHERE NOT is_private AND url IS NOT NULL)::int AS public_with_url
       FROM sanad_media`
    );
    const row = summary.rows[0] || {};
    const dangerous = Number(row.private_with_public_url || 0);
    let sample = [];
    if (dangerous > 0 && String(_req.query.list || "") === "1") {
      const rows = await query(
        `SELECT id, kind, mime, bytes, substr(url, 1, 60) AS url_head
           FROM sanad_media
          WHERE is_private AND url IS NOT NULL AND url <> ''
          ORDER BY id
          LIMIT 20`
      );
      sample = rows.rows;
    }
    res.json({
      ok: dangerous === 0,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      counts: {
        total: Number(row.total || 0),
        privateTotal: Number(row.private_total || 0),
        privateClean: Number(row.private_clean || 0),
        privateWithPublicUrl: dangerous,
        publicWithUrl: Number(row.public_with_url || 0)
      },
      message: dangerous === 0 ? "\u0644\u0627 \u064A\u0648\u062C\u062F \u0623\u064A \u0625\u064A\u0635\u0627\u0644 \u062F\u0641\u0639 \u062E\u0627\u0635 \u0628\u0631\u0627\u0628\u0637 \u0639\u0627\u0645." : `${dangerous} \u0625\u064A\u0635\u0627\u0644\u0627\u064B \u062E\u0627\u0635\u0627\u064B \u0645\u0627 \u0632\u0627\u0644 \u0644\u0647 \u0631\u0627\u0628\u0637 \u0639\u0627\u0645 \u2014 \u064A\u064F\u0628\u0637\u0644 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0639\u0646\u062F \u0623\u0648\u0644 \u0637\u0644\u0628 \u064A\u0645\u0633\u0651 \u0627\u0644\u0625\u0639\u0644\u0627\u0645.`,
      sample
    });
  } catch (error) {
    console.error("[ADMIN] media audit failed:", error);
    res.status(500).json({
      error: "MEDIA_AUDIT_FAILED",
      message: "\u062A\u0639\u0630\u0651\u0631 \u0642\u0631\u0627\u0621\u0629 \u062A\u062F\u0642\u064A\u0642 \u0627\u0644\u0625\u064A\u0635\u0627\u0644\u0627\u062A \u2014 \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u062A\u0635\u0627\u0644 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A (/api/health)."
    });
  }
});
apiRouter.post("/admin/staff-pin/unlock", adminAuthMiddleware, async (req, res) => {
  const tenantId = String(req.body?.tenantId || "").trim();
  const employeeId = String(req.body?.employeeId || "").trim();
  if (!tenantId || !employeeId) {
    return res.status(400).json({ error: "MISSING_FIELDS", message: "\u062D\u062F\u0651\u062F \u0627\u0644\u0645\u062A\u062C\u0631 \u0648\u0627\u0644\u0645\u0648\u0638\u0641." });
  }
  const employee = (db.getSchema().employees || []).find((e) => e.id === employeeId && e.tenantId === tenantId);
  if (!employee) return res.status(404).json({ error: "EMPLOYEE_NOT_FOUND", message: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
  try {
    await clearStaffPinAttempts(tenantId, employeeId, String(req.body?.scope || ""));
    await clearAllStaffPinAttempts(tenantId, employeeId);
  } catch (error) {
    console.error("[ADMIN] Failed to clear PIN attempts:", error);
    return res.status(503).json({ error: "PIN_UNLOCK_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0641\u0643\u0651 \u0627\u0644\u0642\u0641\u0644 \u2014 \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
  }
  db.logAudit({
    tenantId,
    actorId: req.adminId || "admin",
    actorName: "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    action: "STAFF_PIN_UNLOCKED",
    entity: "Employee",
    entityId: employeeId,
    details: `\u0641\u0643\u0651 \u0642\u0641\u0644 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u0644\u0644\u0645\u0648\u0638\u0641 ${employee.name} \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629`
  });
  res.json({ success: true, employeeId, message: "\u062A\u0645 \u0641\u0643\u0651 \u0627\u0644\u0642\u0641\u0644 \u2014 \u064A\u0645\u0643\u0646 \u0644\u0644\u0645\u0648\u0638\u0641 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0627\u0644\u0622\u0646." });
});
apiRouter.post("/auth/staff/logout", (_req, res) => {
  destroyStaffSession(res);
  res.json({ success: true });
});
apiRouter.get("/auth/merchant/me", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const tenant = db.getTenant(authReq.tenantId);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const { merchantCodeHash: _h, ...safe } = tenant;
  res.json({ authenticated: true, role: "merchant", tenant: safe });
});
var reviewSummaryOf = (tenantId) => {
  const map = /* @__PURE__ */ new Map();
  for (const r of db.getSchema().productReviews || []) {
    if (r.tenantId !== tenantId) continue;
    const cur = map.get(r.productId) || { total: 0, count: 0 };
    cur.total += Number(r.rating) || 0;
    cur.count += 1;
    map.set(r.productId, cur);
  }
  const out = /* @__PURE__ */ new Map();
  for (const [pid, v] of map) out.set(pid, { average: Math.round(v.total / v.count * 10) / 10, count: v.count });
  return out;
};
apiRouter.get("/products/:id/reviews", (req, res) => {
  const rows = (db.getSchema().productReviews || []).filter((r) => r.productId === req.params.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100);
  const average = rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : 0;
  res.json({ reviews: rows, summary: { average: Math.round(average * 10) / 10, count: rows.length } });
});
apiRouter.post("/products/:id/reviews", (req, res) => {
  const { rating, comment, customerName } = req.body || {};
  const stars = Number(rating);
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: "\u0627\u062E\u062A\u0631 \u062A\u0642\u064A\u064A\u0645\u0627\u064B \u0645\u0646 1 \u0625\u0644\u0649 5 \u0646\u062C\u0648\u0645." });
  }
  const product = db.getSchema().products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: "\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (!db.getSchema().productReviews) db.getSchema().productReviews = [];
  const row = {
    id: newId("rev"),
    tenantId: product.tenantId,
    productId: product.id,
    customerName: String(customerName || "").trim().slice(0, 60) || "\u0645\u062A\u0633\u0648\u0651\u0642",
    rating: Math.round(stars),
    comment: String(comment || "").trim().slice(0, 500) || void 0,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    isVerifiedPurchase: false
  };
  db.getSchema().productReviews.push(row);
  db.commit();
  res.json({ success: true, review: row });
});
apiRouter.get("/market/stores", (req, res) => {
  const schema = db.getSchema();
  const productsByTenant = /* @__PURE__ */ new Map();
  const productsCountByTenant = /* @__PURE__ */ new Map();
  for (const p of schema.products) {
    if (p.isActive === false) continue;
    productsCountByTenant.set(p.tenantId, (productsCountByTenant.get(p.tenantId) || 0) + 1);
    const list2 = productsByTenant.get(p.tenantId) || [];
    list2.push({ imageUrl: p.imageUrl, imageUrls: p.imageUrls });
    productsByTenant.set(p.tenantId, list2);
  }
  const tenants = schema.tenants.filter((t) => t.status !== "suspended").map((t) => {
    const imgs = [];
    for (const p of productsByTenant.get(t.id) || []) {
      for (const u of [p.imageUrl, ...p.imageUrls || []]) {
        if (typeof u === "string" && u.trim() && !imgs.includes(u)) imgs.push(u);
      }
      if (imgs.length >= 4) break;
    }
    const coverImages = imgs.slice(0, 4);
    return {
      id: t.id,
      name: t.name,
      tradeName: t.tradeName,
      slug: t.slug,
      status: t.status,
      city: t.city,
      logo: t.logo,
      cover: coverImages[0] || t.logo || void 0,
      coverImages,
      productImagesCount: imgs.length,
      productsCount: productsCountByTenant.get(t.id) || 0,
      category: t.category || ""
    };
  });
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json({ tenants });
});
var CATEGORY_GROUPS = [
  {
    name: "\u0645\u0644\u0627\u0628\u0633 \u0648\u0623\u062D\u0630\u064A\u0629",
    words: ["\u0645\u0644\u0627\u0628\u0633", "\u0645\u0644\u0628\u0648\u0633\u0627\u062A", "\u0623\u0632\u064A\u0627\u0621", "\u0627\u0632\u064A\u0627\u0621", "\u0627\u062D\u0630\u064A", "\u0623\u062D\u0630\u064A", "\u062D\u0630\u0627\u0621", "\u0634\u0646\u0637", "\u062D\u0642\u064A\u0628", "\u0639\u0628\u0627\u064A", "\u062B\u0648\u0628", "\u0641\u0627\u0634\u0648\u0646", "fashion", "shoe", "bag"]
  },
  {
    name: "\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
    words: ["\u063A\u0630\u0627\u0626", "\u062A\u0645\u0648\u064A\u0646", "\u0628\u0642\u0627\u0644", "\u0633\u0643\u0631", "\u062F\u0642\u064A\u0642", "\u0623\u0631\u0632", "\u0627\u0631\u0632", "\u0632\u064A\u062A", "\u0633\u0645\u0646", "\u0623\u0644\u0628\u0627\u0646", "\u0627\u0644\u0628\u0627\u0646", "\u062D\u0644\u064A\u0628", "\u0645\u0634\u0631\u0648\u0628", "\u0634\u0627\u064A", "\u0642\u0647\u0648\u0629", "\u0645\u0639\u0644\u0628", "\u062A\u0648\u0627\u0628\u0644", "\u0644\u062D\u0648\u0645", "\u062E\u0636\u0627\u0631", "\u0641\u0627\u0643\u0647", "\u0645\u062E\u0628\u0648\u0632", "grocer", "food"]
  },
  {
    name: "\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A \u0648\u0647\u0648\u0627\u062A\u0641",
    words: ["\u0625\u0644\u0643\u062A\u0631\u0648\u0646", "\u0627\u0644\u0643\u062A\u0631\u0648\u0646", "\u0647\u0648\u0627\u062A\u0641", "\u062C\u0648\u0627\u0644", "\u0645\u0648\u0628\u0627\u064A\u0644", "\u0644\u0627\u0628\u062A\u0648\u0628", "\u0643\u0645\u0628\u064A\u0648\u062A\u0631", "\u0634\u0627\u0634", "\u0633\u0645\u0627\u0639", "electronics", "phone", "computer"]
  },
  {
    name: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    words: ["\u0633\u064A\u0627\u0631", "\u0645\u0631\u0643\u0628", "\u062F\u0631\u0627\u062C", "\u0627\u0637\u0627\u0631", "\u0642\u0637\u0639 \u063A\u064A\u0627\u0631", "cars", "vehicle"]
  },
  {
    name: "\u0623\u062B\u0627\u062B \u0648\u0623\u062C\u0647\u0632\u0629 \u0645\u0646\u0632\u0644\u064A\u0629",
    words: ["\u0623\u062B\u0627\u062B", "\u0627\u062B\u0627\u062B", "\u0645\u0646\u0632\u0644\u064A", "\u0623\u062C\u0647\u0632\u0629 \u0645\u0646\u0632\u0644\u064A\u0629", "\u0627\u062F\u0648\u0627\u062A \u0645\u0646\u0632\u0644\u064A\u0629", "\u0645\u0637\u0628\u062E", "\u0641\u0631\u0634", "\u0633\u062C\u0627\u062F", "home", "furniture"]
  },
  {
    name: "\u0639\u0642\u0627\u0631\u0627\u062A",
    words: ["\u0639\u0642\u0627\u0631", "\u0639\u0642\u0627\u0631\u0627\u062A", "\u0623\u0631\u0627\u0636", "\u0627\u0631\u0627\u0636", "\u0634\u0642\u0642", "\u0623\u0631\u0627\u0636\u064A", "real estate"]
  },
  {
    name: "\u062E\u062F\u0645\u0627\u062A",
    words: ["\u062E\u062F\u0645\u0627\u062A", "\u0635\u064A\u0627\u0646\u0629", "\u0646\u0642\u0644", "\u0634\u062D\u0646", "\u062A\u0648\u0635\u064A\u0644", "services"]
  },
  {
    name: "\u0635\u062D\u0629 \u0648\u062C\u0645\u0627\u0644",
    words: ["\u0635\u062D\u0629", "\u062C\u0645\u0627\u0644", "\u0639\u0637\u0631", "\u062A\u062C\u0645\u064A\u0644", "\u0645\u0633\u062A\u062D\u0636\u0631", "\u062F\u0648\u0627\u0621", "\u0635\u064A\u062F\u0644", "beauty", "health"]
  }
];
var OTHER_GROUP = "\u0623\u062E\u0631\u0649";
var groupOf = (rawCategory) => {
  const raw = String(rawCategory || "").trim().toLowerCase();
  if (!raw) return OTHER_GROUP;
  for (const g of CATEGORY_GROUPS) {
    if (g.words.some((w) => raw.includes(w.toLowerCase()))) return g.name;
  }
  return OTHER_GROUP;
};
var matchesCategory = (rawCategory, wanted) => {
  if (!wanted) return true;
  const raw = String(rawCategory || "").trim();
  if (!raw) return false;
  if (raw === wanted) return true;
  return groupOf(raw) === wanted;
};
apiRouter.get("/market/categories", (_req, res) => {
  const counts = /* @__PURE__ */ new Map();
  const bump = (raw) => {
    const g = groupOf(raw);
    counts.set(g, (counts.get(g) || 0) + 1);
  };
  const activeTenants = new Set(
    db.getSchema().tenants.filter((t) => t.status !== "suspended" && (t.accountSegment || "retailer") === "retailer").map((t) => t.id)
  );
  for (const p of db.getSchema().products) {
    if (p.isActive === false || !activeTenants.has(p.tenantId)) continue;
    bump(p.category);
  }
  for (const a of db.getMarketAds()) {
    if (!isLiveAd(a)) continue;
    bump(a.category);
  }
  const categories = [...counts.entries()].filter(([name]) => name !== OTHER_GROUP).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  const other = counts.get(OTHER_GROUP) || 0;
  if (other > 0) categories.push({ name: OTHER_GROUP, count: other });
  res.json({ categories, total: [...counts.values()].reduce((sum, n) => sum + n, 0) });
});
apiRouter.get("/market/catalog", (req, res) => {
  const schema = db.getSchema();
  const activeTenants = schema.tenants.filter(
    (t) => t.status !== "suspended" && (t.accountSegment || "retailer") === "retailer"
  );
  const tenantById = new Map(activeTenants.map((t) => [t.id, t]));
  const summaryByTenant = new Map(activeTenants.map((t) => [t.id, reviewSummaryOf(t.id)]));
  const category = String(req.query.category || "").trim();
  const search = String(req.query.search || "").trim().toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 120, 300);
  const productItems = schema.products.filter((p) => p.isActive !== false && tenantById.has(p.tenantId)).filter((p) => !category || matchesCategory(p.category, category)).filter((p) => !search || `${p.name} ${p.category || ""} ${p.description || ""}`.toLowerCase().includes(search)).map((p) => {
    const t = tenantById.get(p.tenantId);
    return {
      kind: "product",
      id: p.id,
      title: p.name,
      category: p.category,
      categoryRaw: p.category || "",
      group: groupOf(p.category),
      priceSdg: p.sellingPriceSdg,
      unit: p.unit,
      imageUrl: p.imageUrl,
      videoUrl: p.videoUrl,
      storeId: t.id,
      storeName: t.tradeName || t.name,
      storeSlug: t.slug,
      city: t.city,
      /* سعر ما قبل الخصم + ملخص التقييم — للعرض في بطاقة المنتج */
      compareAtPriceSdg: p.compareAtPriceSdg,
      description: p.description,
      packaging: p.packaging,
      reviewSummary: summaryByTenant.get(p.tenantId)?.get(p.id) || { average: 0, count: 0 },
      isPreOrder: p.isPreOrderAllowed ?? p.allowPreOrder ?? false,
      inStock: (p.currentStock ?? 0) > 0 || schema.branchInventories.some((i) => i.productId === p.id && i.quantity > 0),
      createdAt: p.createdAt
    };
  });
  const adItems = db.getMarketAds().filter(isLiveAd).filter((a) => !category || matchesCategory(a.category, category)).filter((a) => !search || `${a.title} ${a.category} ${a.description || ""}`.toLowerCase().includes(search)).map((a) => ({
    kind: "ad",
    id: a.id,
    title: a.title,
    category: a.category,
    categoryRaw: a.category || "",
    group: groupOf(a.category),
    priceSdg: a.priceSdg,
    imageUrl: a.imageUrl,
    videoUrl: a.videoUrl,
    storeName: a.storeName || a.publisherName || "\u0625\u0639\u0644\u0627\u0646 \u0641\u0631\u062F\u064A",
    city: a.location,
    isVip: a.isVip,
    phone: a.phone,
    whatsapp: a.whatsapp,
    createdAt: a.createdAt
  }));
  const items = [...adItems, ...productItems].sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "")).slice(0, limit);
  res.setHeader("Cache-Control", "public, max-age=30");
  res.json({
    items,
    counts: { products: productItems.length, ads: adItems.length, stores: activeTenants.length }
  });
});
apiRouter.get("/tenants/list", adminAuthMiddleware, (req, res) => {
  const schema = db.getSchema();
  res.json({
    tenants: schema.tenants.filter((t) => t.status !== "suspended").map((t) => ({
      id: t.id,
      name: t.name,
      tradeName: t.tradeName,
      slug: t.slug,
      status: t.status,
      planId: t.subscriptionPlanId,
      city: t.city,
      phone: t.phone,
      address: t.address,
      logo: t.logo
    }))
  });
});
apiRouter.get("/tenants/current", merchantAuthMiddleware, (req, res) => {
  ensureDemoBankakPruned();
  const tenant = db.getTenant(req.tenantId);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const { merchantCodeHash: _h, ...safe } = tenant;
  res.json({ tenant: safe });
});
apiRouter.put("/tenants/current", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const tenant = db.getTenant(authReq.tenantId);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const { name, tradeName, phone, ownerName, city, address, settings } = req.body;
  if (phone !== void 0) {
    const cleanPhone = normalizeSudanPhone(String(phone));
    if (!cleanPhone) {
      return res.status(400).json({
        error: "INVALID_PHONE",
        message: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D. \u0627\u0643\u062A\u0628\u0647 \u0628\u0635\u064A\u063A\u0629 09XXXXXXXX \u0623\u0648 +2499XXXXXXXX (\u0669 \u0623\u0631\u0642\u0627\u0645 \u0628\u0639\u062F \u0627\u0644\u0645\u0642\u062F\u0645\u0629)."
      });
    }
    const samePhoneOthers = db.getSchema().tenants.filter((t) => t.id !== tenant.id && normalizeSudanPhone(String(t.phone || "")) === cleanPhone);
    if (samePhoneOthers.length) {
      db.logAudit({
        tenantId: tenant.id,
        actorId: authReq.actorId,
        actorName: authReq.actorName,
        action: "PHONE_SHARED_NOTE",
        entity: "Tenant",
        entityId: tenant.id,
        details: `\u0627\u0644\u0631\u0642\u0645 ${cleanPhone} \u0645\u0633\u062C\u0651\u0644 \u0623\u064A\u0636\u0627\u064B \u0644\u0640: ${samePhoneOthers.map((t) => t.tradeName || t.name).join(" \xB7 ")} \u2014 \u0645\u0633\u0645\u0648\u062D \u0644\u0623\u0646 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u0627\u0644\u0643\u0648\u062F`
      });
    }
    if (cleanPhone !== normalizeSudanPhone(String(tenant.phone || ""))) {
      tenant.previousPhone = tenant.phone || "";
      tenant.phoneChangedAt = (/* @__PURE__ */ new Date()).toISOString();
    }
    tenant.phone = cleanPhone;
  }
  if (ownerName !== void 0) {
    const cleanOwner = String(ownerName).trim().slice(0, 80);
    if (cleanOwner) tenant.ownerName = cleanOwner;
  }
  if (name) tenant.name = name;
  if (tradeName) tenant.tradeName = tradeName;
  if (city) tenant.city = city;
  if (address) tenant.address = address;
  if (req.body.contact !== void 0) {
    const c = sanitizeContactPayload(req.body.contact);
    tenant.contact = { ...c, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  }
  if (settings) {
    const nextSettings = { ...settings };
    if (typeof nextSettings.bankakAccount === "string") {
      nextSettings.bankakAccountSetBy = "merchant";
      nextSettings.bankakAccountSetAt = (/* @__PURE__ */ new Date()).toISOString();
    }
    if (nextSettings.bankakPhone !== void 0 && nextSettings.bankakPhone !== "") {
      nextSettings.bankakPhone = normalizeSudanPhone(String(nextSettings.bankakPhone)) || "";
    }
    tenant.settings = { ...tenant.settings, ...nextSettings };
  }
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "UPDATE_TENANT_SETTINGS",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u0648\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u2014 \u0627\u0644\u0647\u0627\u062A\u0641: ${tenant.phone || "\u2014"}`
  });
  const { merchantCodeHash: _hm, ...safeUpd } = tenant;
  res.json({ success: true, tenant: safeUpd });
});
apiRouter.get("/branches", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branches = db.getBranches(authReq.tenantId);
  res.json({ branches });
});
apiRouter.post("/branches", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const tenant = db.getTenant(authReq.tenantId);
  const plan = db.getSchema().subscriptionPlans.find((p) => p.id === tenant?.subscriptionPlanId);
  const currentBranches = db.getBranches(authReq.tenantId);
  if (plan && currentBranches.length >= plan.maxBranches) {
    return res.status(400).json({
      error: `\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0644\u0644\u0641\u0631\u0648\u0639 \u0641\u064A \u0628\u0627\u0642\u062A\u0643 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 (${plan.maxBranches} \u0641\u0631\u0639). \u064A\u0631\u062C\u0649 \u062A\u0631\u0642\u064A\u0629 \u0627\u0644\u0628\u0627\u0642\u0629 \u0644\u0625\u0636\u0627\u0641\u0629 \u0641\u0631\u0648\u0639 \u062C\u062F\u064A\u062F\u0629.`
    });
  }
  const { name, code, city, address, phone, isMain } = req.body;
  if (!name || !code) {
    return res.status(400).json({ error: "\u0627\u0633\u0645 \u0627\u0644\u0641\u0631\u0639 \u0648\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u062A\u0639\u0631\u064A\u0641\u064A \u0645\u0637\u0644\u0648\u0628\u0627\u0646" });
  }
  const newBranch = {
    id: newId("branch"),
    tenantId: authReq.tenantId,
    name,
    code,
    city: city || tenant?.city || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: address || "",
    phone: phone || "",
    isMain: Boolean(isMain),
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().branches.push(newBranch);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_BRANCH",
    entity: "Branch",
    entityId: newBranch.id,
    details: `\u0625\u0646\u0634\u0627\u0621 \u0641\u0631\u0639 \u062C\u062F\u064A\u062F: ${name} (${code})`
  });
  res.json({ success: true, branch: newBranch });
});
apiRouter.get("/employees", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const employees = db.getSchema().employees.filter((e) => e.tenantId === authReq.tenantId).map((e) => ({
    id: e.id,
    tenantId: e.tenantId,
    branchId: e.branchId,
    name: e.name,
    email: e.email,
    phone: e.phone,
    role: e.role,
    permissions: e.permissions,
    maxDiscountPct: e.maxDiscountPct,
    isActive: e.isActive,
    createdAt: e.createdAt
  }));
  res.json({ employees });
});
function resolveOwnerEmployee(tenantId, actorId) {
  const employees = db.getSchema().employees || [];
  if (actorId) {
    const byId = employees.find((e) => e.id === actorId && e.tenantId === tenantId);
    if (byId) return byId;
  }
  return employees.find((e) => e.tenantId === tenantId && e.role === "owner") || null;
}
var requireOwnerActor = (req, res, next) => {
  const actor = req;
  const owner = resolveOwnerEmployee(actor.tenantId, actor.actorId);
  const role = owner?.role || actor.actorRole;
  if (role !== "owner" && role !== "super_admin") {
    return res.status(403).json({ error: "OWNER_ONLY", message: "\u0627\u0644\u062A\u0635\u0631\u064A\u062D \u064A\u062D\u062A\u0627\u062C \u0631\u0645\u0632 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631 \u0646\u0641\u0633\u0647." });
  }
  req.ownerEmployee = owner;
  next();
};
apiRouter.post("/employees/approval-check", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { role, permissions } = req.body || {};
  const actorIsOwner = (resolveOwnerEmployee(authReq.tenantId, authReq.actorId)?.role || authReq.actorRole) === "owner";
  if (actorIsOwner) return res.json({ success: true, required: false, reason: "", actorIsOwner: true });
  const gate = requiresOwnerApproval(String(role || ""), Array.isArray(permissions) ? permissions.map(String) : []);
  res.json({ success: true, ...gate, actorIsOwner: false });
});
apiRouter.get("/employees/approvals", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  res.json({ success: true, approvals: listPending(authReq.tenantId) });
});
apiRouter.post("/employees/approvals", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { employeeName, employeeRole, permissions } = req.body || {};
  if (!employeeName || !employeeRole) {
    return res.status(400).json({ error: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0638\u0641 \u0648\u062F\u0648\u0631\u0647 \u0645\u0637\u0644\u0648\u0628\u0627\u0646 \u0644\u0637\u0644\u0628 \u0627\u0644\u062A\u0635\u0631\u064A\u062D." });
  }
  const perms = Array.isArray(permissions) ? permissions.map(String) : [];
  const gate = requiresOwnerApproval(String(employeeRole), perms);
  if (!gate.required) {
    return res.json({ success: true, required: false, approval: null, reason: "" });
  }
  const approval = createApprovalRequest({
    tenantId: authReq.tenantId,
    requestedBy: authReq.actorName,
    requestedById: authReq.actorId,
    employeeName: String(employeeName).slice(0, 120),
    employeeRole: String(employeeRole),
    permissions: perms,
    reason: gate.reason
  });
  res.json({ success: true, required: true, approval, reason: gate.reason });
});
apiRouter.post("/employees/approvals/:id/approve", merchantAuthMiddleware, requireOwnerActor, async (req, res) => {
  const authReq = req;
  const pin = typeof req.body?.ownerPin === "string" ? req.body.ownerPin : "";
  const owner = req.ownerEmployee || resolveOwnerEmployee(authReq.tenantId, authReq.actorId);
  if (!owner || !owner.pinHash && !String(owner.pin || "")) {
    return res.status(409).json({ error: "OWNER_PIN_NOT_SET", message: "\u0644\u0645 \u064A\u064F\u0636\u0628\u0637 \u0631\u0645\u0632 \u0633\u0631\u064A \u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631 \u0628\u0639\u062F \u2014 \u0627\u0636\u0628\u0637\u0647 \u0645\u0646 \u062A\u0628\u0648\u064A\u0628 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646." });
  }
  const ownerScope = pinAttemptScope(req.ip || req.headers["x-forwarded-for"] || "");
  let attempt;
  try {
    attempt = await peekStaffPinLock(authReq.tenantId, owner.id, ownerScope);
  } catch (error) {
    console.error("[AUTH] Owner PIN limiter unavailable:", error);
    return res.status(503).json({ error: "PIN_CHECK_UNAVAILABLE", message: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u062D\u0627\u0644\u064A\u0627\u064B \u2014 \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
  }
  if (!attempt.allowed) {
    res.setHeader("Retry-After", String(attempt.retryAfterSeconds));
    return res.status(429).json({ error: "PIN_TEMPORARILY_LOCKED", retryAfterSeconds: attempt.retryAfterSeconds, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u062B\u0645 \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
  }
  const wasLegacy = !owner.pinHash && typeof owner.pin === "string";
  if (!verifyAndMigrateEmployeePin(owner, pin)) {
    try {
      const failure = await registerStaffPinFailure(authReq.tenantId, owner.id, ownerScope);
      if (failure.locked) {
        res.setHeader("Retry-After", String(failure.retryAfterSeconds));
        return res.status(429).json({ error: "PIN_TEMPORARILY_LOCKED", retryAfterSeconds: failure.retryAfterSeconds, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u062B\u0645 \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B." });
      }
    } catch (error) {
      console.error("[AUTH] Owner PIN limiter unavailable:", error);
    }
    return res.status(401).json({ error: "OWNER_PIN_INVALID", message: "\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u2014 \u0627\u0644\u062A\u0635\u0631\u064A\u062D \u064A\u062D\u062A\u0627\u062C \u0631\u0645\u0632 \u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631." });
  }
  try {
    await clearStaffPinAttempts(authReq.tenantId, owner.id, ownerScope);
  } catch (error) {
    console.error("[AUTH] Failed to clear owner PIN attempts:", error);
    return res.status(503).json({ error: "PIN_CHECK_UNAVAILABLE", message: "\u062A\u0639\u0630\u0651\u0631 \u0625\u0643\u0645\u0627\u0644 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u062D\u0627\u0644\u064A\u0627\u064B \u2014 \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
  }
  if (wasLegacy) db.commit();
  const record = approve(authReq.tenantId, String(req.params.id), authReq.actorName);
  if (!record) {
    return res.status(404).json({ error: "APPROVAL_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u062A\u0647." });
  }
  res.json({ success: true, approval: record });
});
apiRouter.post("/employees/approvals/:id/reject", merchantAuthMiddleware, requireOwnerActor, (req, res) => {
  const authReq = req;
  const record = reject(authReq.tenantId, String(req.params.id), authReq.actorName);
  if (!record) return res.status(404).json({ error: "APPROVAL_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, approval: record });
});
apiRouter.get("/employees/approvals/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const record = getApproval(authReq.tenantId, String(req.params.id));
  if (!record) return res.status(404).json({ error: "APPROVAL_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, approval: record });
});
apiRouter.post("/employees", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const tenant = db.getTenant(authReq.tenantId);
  const plan = db.getSchema().subscriptionPlans.find((p) => p.id === tenant?.subscriptionPlanId);
  const currentEmployees = db.getSchema().employees.filter((e) => e.tenantId === authReq.tenantId);
  if (plan && currentEmployees.length >= plan.maxEmployees) {
    return res.status(400).json({
      error: `\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0641\u064A \u0628\u0627\u0642\u062A\u0643 (${plan.maxEmployees} \u0645\u0648\u0638\u0641). \u064A\u0631\u062C\u0649 \u062A\u0631\u0642\u064A\u0629 \u0627\u0634\u062A\u0631\u0627\u0643\u0643.`
    });
  }
  const { name, email, phone, role, pin, branchId, maxDiscountPct, permissions, approvalId } = req.body;
  if (!name || !role) {
    return res.status(400).json({ error: "\u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0645\u0633\u0645\u0649 \u0627\u0644\u0648\u0638\u064A\u0641\u064A \u0645\u0637\u0644\u0648\u0628\u0627\u0646" });
  }
  if (!normalizeStaffPin(typeof pin === "string" ? pin : "")) {
    return res.status(400).json({ error: "INVALID_OR_WEAK_PIN", message: "\u0623\u062F\u062E\u0644 \u0631\u0645\u0632\u0627\u064B \u0645\u0646 4 \u0625\u0644\u0649 6 \u0623\u0631\u0642\u0627\u0645\u060C \u0648\u062A\u062C\u0646\u0628 \u0627\u0644\u0631\u0645\u0648\u0632 \u0627\u0644\u0633\u0647\u0644\u0629 \u0623\u0648 \u0627\u0644\u0645\u062A\u0648\u0642\u0639\u0629." });
  }
  const requestedPerms = Array.isArray(permissions) ? permissions.map(String) : [];
  const actorIsOwner = (resolveOwnerEmployee(authReq.tenantId, authReq.actorId)?.role || authReq.actorRole) === "owner";
  const gate = actorIsOwner ? { required: false, reason: "" } : requiresOwnerApproval(String(role), requestedPerms);
  if (gate.required) {
    if (!approvalId) {
      return res.status(428).json({
        error: "OWNER_APPROVAL_REQUIRED",
        message: `\u0625\u0636\u0627\u0641\u0629 \u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0638\u0641 \u062A\u062D\u062A\u0627\u062C \u062A\u0635\u0631\u064A\u062D \u0627\u0644\u0645\u0627\u0644\u0643: ${gate.reason}`,
        reason: gate.reason
      });
    }
    const consumed = consumeApproval(authReq.tenantId, String(approvalId), {
      requestedById: authReq.actorId,
      employeeName: String(name).trim(),
      employeeRole: String(role),
      permissions: requestedPerms
    });
    if (!consumed.ok) {
      return res.status(428).json({
        error: "OWNER_APPROVAL_INVALID",
        message: consumed.error || "\u0627\u0644\u062A\u0635\u0631\u064A\u062D \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.",
        reason: gate.reason
      });
    }
  }
  const newEmployee = {
    id: newId("emp"),
    tenantId: authReq.tenantId,
    branchId: branchId || void 0,
    name,
    email: email || "",
    phone: phone || "",
    role,
    permissions: Array.isArray(permissions) && permissions.length ? permissions.map(String) : role === "owner" ? ["all"] : ["pos:sell", "inventory:view"],
    maxDiscountPct: Number(maxDiscountPct) || 10,
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (!setEmployeeStaffPin(newEmployee, typeof pin === "string" ? pin : "")) {
    return res.status(400).json({ error: "INVALID_OR_WEAK_PIN", message: "\u0623\u062F\u062E\u0644 \u0631\u0645\u0632\u0627\u064B \u0645\u0646 4 \u0625\u0644\u0649 6 \u0623\u0631\u0642\u0627\u0645\u060C \u0648\u062A\u062C\u0646\u0628 \u0627\u0644\u0631\u0645\u0648\u0632 \u0627\u0644\u0633\u0647\u0644\u0629 \u0623\u0648 \u0627\u0644\u0645\u062A\u0648\u0642\u0639\u0629." });
  }
  db.getSchema().employees.push(newEmployee);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_EMPLOYEE",
    entity: "Employee",
    entityId: newEmployee.id,
    details: `\u0625\u0636\u0627\u0641\u0629 \u0645\u0648\u0638\u0641 \u062C\u062F\u064A\u062F: ${name} \u0628\u062F\u0642\u0629 \u062F\u0648\u0631: ${role}`
  });
  const { pin: _pin, pinHash: _pinHash, ...safeNewEmployee } = newEmployee;
  res.json({ success: true, employee: safeNewEmployee });
});
apiRouter.put("/employees/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const emp = db.getSchema().employees.find(
    (e) => e.id === req.params.id && e.tenantId === authReq.tenantId
  );
  if (!emp) return res.status(404).json({ error: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  const { name, email, phone, role, pin, branchId, maxDiscountPct, permissions, isActive, approvalId } = req.body || {};
  if (typeof pin === "string" && pin.trim() && authReq.actorRole !== "owner" && authReq.actorRole !== "super_admin") {
    return res.status(403).json({ error: "OWNER_ONLY_PIN_CHANGE", message: "\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0633\u0631\u064A \u0644\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0645\u062A\u0627\u062D \u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0645\u062A\u062C\u0631 \u0641\u0642\u0637." });
  }
  if (typeof pin === "string" && pin.trim() && !normalizeStaffPin(pin)) {
    const sameAsCurrent = verifyAndMigrateEmployeePin(emp, pin);
    if (sameAsCurrent) db.commit();
    if (!sameAsCurrent) {
      return res.status(400).json({ error: "INVALID_OR_WEAK_PIN", message: "\u0623\u062F\u062E\u0644 \u0631\u0645\u0632\u0627\u064B \u0645\u0646 4 \u0625\u0644\u0649 6 \u0623\u0631\u0642\u0627\u0645\u060C \u0648\u062A\u062C\u0646\u0628 \u0627\u0644\u0631\u0645\u0648\u0632 \u0627\u0644\u0633\u0647\u0644\u0629 \u0623\u0648 \u0627\u0644\u0645\u062A\u0648\u0642\u0639\u0629." });
    }
  }
  const nextRole = typeof role === "string" && role ? role : emp.role;
  const nextPerms = Array.isArray(permissions) ? permissions.map(String) : emp.permissions || [];
  const actorIsOwner = (resolveOwnerEmployee(authReq.tenantId, authReq.actorId)?.role || authReq.actorRole) === "owner";
  const gate = actorIsOwner ? { required: false, reason: "" } : requiresOwnerApproval(String(nextRole), nextPerms);
  if (gate.required) {
    if (!approvalId) {
      return res.status(428).json({
        error: "OWNER_APPROVAL_REQUIRED",
        message: `\u062A\u0639\u062F\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0638\u0641 \u064A\u062D\u062A\u0627\u062C \u062A\u0635\u0631\u064A\u062D \u0627\u0644\u0645\u0627\u0644\u0643: ${gate.reason}`,
        reason: gate.reason
      });
    }
    const consumed = consumeApproval(authReq.tenantId, String(approvalId), {
      requestedById: authReq.actorId,
      employeeName: typeof name === "string" && name.trim() ? name.trim() : emp.name,
      employeeRole: String(nextRole),
      permissions: nextPerms
    });
    if (!consumed.ok) {
      return res.status(428).json({ error: "OWNER_APPROVAL_INVALID", message: consumed.error || "\u0627\u0644\u062A\u0635\u0631\u064A\u062D \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.", reason: gate.reason });
    }
  }
  if (typeof name === "string" && name.trim()) emp.name = name.trim();
  if (typeof email === "string") emp.email = email;
  if (typeof phone === "string") emp.phone = phone;
  if (typeof role === "string" && role) emp.role = role;
  if (typeof branchId === "string") emp.branchId = branchId || void 0;
  if (maxDiscountPct !== void 0) emp.maxDiscountPct = Number(maxDiscountPct) || 0;
  if (typeof isActive === "boolean") emp.isActive = isActive;
  if (Array.isArray(permissions)) emp.permissions = permissions.map(String);
  if (typeof pin === "string" && pin.trim()) {
    if (!setEmployeeStaffPin(emp, pin)) {
      return res.status(400).json({ error: "INVALID_OR_WEAK_PIN", message: "\u0623\u062F\u062E\u0644 \u0631\u0645\u0632\u0627\u064B \u0645\u0646 4 \u0625\u0644\u0649 6 \u0623\u0631\u0642\u0627\u0645\u060C \u0648\u062A\u062C\u0646\u0628 \u0627\u0644\u0631\u0645\u0648\u0632 \u0627\u0644\u0633\u0647\u0644\u0629 \u0623\u0648 \u0627\u0644\u0645\u062A\u0648\u0642\u0639\u0629." });
    }
  }
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "UPDATE_EMPLOYEE",
    entity: "Employee",
    entityId: emp.id,
    details: `\u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0648\u0638\u0641: ${emp.name}`
  });
  const { pin: _pin, pinHash: _pinHash, ...safeUpdatedEmployee } = emp;
  res.json({ success: true, employee: safeUpdatedEmployee });
});
apiRouter.delete("/employees/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const list2 = db.getSchema().employees;
  const idx = list2.findIndex((e) => e.id === req.params.id && e.tenantId === authReq.tenantId);
  if (idx < 0) return res.status(404).json({ error: "\u0627\u0644\u0645\u0648\u0638\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  const emp = list2[idx];
  if (emp.role === "owner") {
    const otherOwners = list2.filter(
      (e) => e.tenantId === authReq.tenantId && e.role === "owner" && e.id !== emp.id
    );
    if (otherOwners.length === 0) {
      return res.status(400).json({ error: "\u0645\u0627 \u064A\u0646\u0641\u0639 \u062A\u062D\u0630\u0641 \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u0648\u062D\u064A\u062F \u0644\u0644\u0645\u062A\u062C\u0631" });
    }
  }
  list2.splice(idx, 1);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "DELETE_EMPLOYEE",
    entity: "Employee",
    entityId: emp.id,
    details: `\u062D\u0630\u0641 \u0627\u0644\u0645\u0648\u0638\u0641: ${emp.name}`
  });
  res.json({ success: true });
});
apiRouter.post("/links/min-order", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const segment = me.accountSegment || "retailer";
  if (segment === "retailer") {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0644\u0637\u0644\u0628 \u064A\u062E\u0635 \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0648\u062A\u062C\u0627\u0631 \u0627\u0644\u062C\u0645\u0644\u0629 \u0641\u0642\u0637." });
  }
  const value = Math.max(0, Number(req.body?.minOrderValueSdg) || 0);
  const qty = Math.max(0, Math.round(Number(req.body?.minOrderQty) || 0));
  me.settings = { ...me.settings || {}, minOrderValueSdg: value, minOrderQty: qty };
  db.commit();
  db.logAudit({
    tenantId: me.id,
    actorId: "merchant",
    actorName: me.tradeName || me.name,
    action: "SET_MIN_ORDER",
    entity: "Tenant",
    entityId: me.id,
    details: `\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0644\u0637\u0644\u0628: ${value} \u062C.\u0633 \xB7 ${qty} \u0648\u062D\u062F\u0629`
  });
  res.json({ success: true, minOrderValueSdg: value, minOrderQty: qty });
});
apiRouter.get("/links/sources", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const viewer = { accountSegment: me.accountSegment, isVip: me.isVip };
  const sources = db.getSchema().tenants.filter((t) => t.id !== me.id && t.status === "active" && canSeeCatalogOf(viewer, t)).map((t) => ({
    id: t.id,
    name: t.tradeName || t.name,
    city: t.city,
    accountSegment: t.accountSegment || "retailer",
    /* الحد الأدنى للطلب الذي يفرضه هذا المورد على المشترين */
    minOrderValueSdg: Number(t.settings?.minOrderValueSdg) || 0,
    minOrderQty: Number(t.settings?.minOrderQty) || 0,
    /* نوع النشاط: من المتجر نفسه، وإلا من طلب التسجيل المعتمد بنفس الاسم */
    businessType: t.businessType || db.getSchema().tenantApplications?.find(
      (a) => a.tenantId && a.tenantId === t.id || a.storeName && (a.storeName === (t.tradeName || t.name) || a.storeName === t.name)
    )?.businessType || "",
    productCount: db.getSchema().products.filter((p) => p.tenantId === t.id && p.isActive !== false).length
  }));
  const allTenants = db.getSchema().tenants.filter((t) => t.status === "active");
  const countBy = (segment) => allTenants.filter((t) => (t.accountSegment || "retailer") === segment).length;
  res.json({
    sources,
    viewer: { accountSegment: viewer.accountSegment || "retailer", isVip: Boolean(viewer.isVip) },
    platform: {
      wholesalers: countBy("wholesaler"),
      suppliers: countBy("supplier"),
      retailers: countBy("retailer")
    }
  });
});
apiRouter.get("/links/catalog/:tenantId", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const owner = db.getTenant(req.params.tenantId);
  if (!owner) return res.status(404).json({ error: "SOURCE_NOT_FOUND", message: "\u0645\u062A\u062C\u0631 \u0627\u0644\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const viewer = { accountSegment: me.accountSegment, isVip: me.isVip };
  if (owner.id !== me.id && !canSeeCatalogOf(viewer, owner)) {
    return res.status(403).json({
      error: "NOT_ALLOWED",
      message: (viewer.accountSegment || "retailer") === "retailer" && (owner.accountSegment || "retailer") === "supplier" ? "\u0627\u0644\u062A\u0639\u0627\u0645\u0644 \u0645\u0639 \u0627\u0644\u0645\u0648\u0631\u062F \u0645\u062A\u0627\u062D \u0644\u0628\u0627\u0642\u0629 VIP \u2014 \u0631\u0642\u0650\u0651 \u0627\u0634\u062A\u0631\u0627\u0643\u0643 \u0644\u0644\u0648\u0635\u0648\u0644 \u0644\u0628\u0636\u0627\u0639\u0629 \u0627\u0644\u0645\u0648\u0631\u062F." : "\u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631 \u0644\u064A\u0633 \u0641\u064A \u0637\u0628\u0642\u0629 \u062A\u0633\u0645\u062D \u0644\u0643 \u0628\u0627\u0644\u0631\u0628\u0637 \u0645\u0639\u0647."
    });
  }
  const query2 = String(req.query.q || "").trim();
  const products = db.getSchema().products.filter((p) => p.tenantId === owner.id && p.isActive !== false).filter((p) => query2 ? p.name.includes(query2) || String(p.barcode || "").includes(query2) : true).slice(0, 200).map((p) => {
    const link = findLink(db.getSchema(), me.id, p.id);
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit,
      imageUrl: p.imageUrl,
      expiryDate: p.expiryDate,
      sellingPriceSdg: p.sellingPriceSdg,
      minOrderQty: Number(p.minOrderQty) || 0,
      linked: Boolean(link),
      linkedPriceSdg: link ? priceWithMargin(p.sellingPriceSdg, link.marginPercent) : null
    };
  });
  res.json({
    source: { id: owner.id, name: owner.tradeName || owner.name, city: owner.city, accountSegment: owner.accountSegment || "retailer" },
    products
  });
});
apiRouter.get("/links", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (syncItemLinks(db.getSchema(), me.id) > 0) db.commit();
  const links = (db.getSchema().itemLinks || []).filter((l) => l.retailerId === me.id).map((l) => {
    const source = db.getSchema().products.find((p) => p.id === l.sourceItemId);
    const sourceTenant = db.getTenant(l.sourceTenantId);
    const mine = db.getSchema().products.find((p) => p.id === l.retailerItemId);
    return {
      id: l.id,
      marginPercent: l.marginPercent,
      priceMode: l.priceMode,
      createdAt: l.createdAt,
      sourceItemId: l.sourceItemId,
      sourceStoreName: sourceTenant ? sourceTenant.tradeName || sourceTenant.name : "",
      sourceStoreSegment: sourceTenant ? sourceTenant.accountSegment || "retailer" : "retailer",
      sourcePriceSdg: source ? source.sellingPriceSdg : l.lastSourcePriceSdg,
      sourceExpiryDate: source?.expiryDate || null,
      autoPriceSdg: priceWithMargin(source ? source.sellingPriceSdg : l.lastSourcePriceSdg, l.marginPercent),
      myItemId: l.retailerItemId,
      myItemName: mine?.name || source?.name || "",
      myPriceSdg: mine?.sellingPriceSdg ?? l.lastSyncedPriceSdg,
      imageUrl: mine?.imageUrl || source?.imageUrl,
      expiryDate: mine?.expiryDate || source?.expiryDate || null,
      lastSyncedAt: l.lastSyncedAt
    };
  });
  res.json({ links, count: links.length });
});
function supplyOrderNumber() {
  const d = /* @__PURE__ */ new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `PO-${ymd}-${Math.floor(Math.random() * 9e3 + 1e3)}`;
}
async function reservePurchaseInvoiceNumber(tenantId) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const prefix = `PUR-${year}-`;
  const used = [
    ...(db.getSchema().purchases || []).filter((p) => p.tenantId === tenantId).map((p) => p.invoiceNumber),
    ...(db.getSchema().supplyOrders || []).filter((o) => o.buyerTenantId === tenantId).map((o) => o.invoiceNumber)
  ];
  const max = used.reduce((n, value) => {
    const m = String(value || "").match(new RegExp(`^${prefix}(\\d+)$`));
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  const next = await db.nextDocumentSequence(`purchase:${tenantId}:${year}`, max + 1);
  return `${prefix}${String(next).padStart(5, "0")}`;
}
var supplyInvoiceInFlight = /* @__PURE__ */ new Map();
async function ensureSupplyInvoiceNumber(order, _refreshInsideLock = true) {
  if (order.invoiceNumber) return;
  let pending = supplyInvoiceInFlight.get(order.id);
  if (!pending) {
    pending = (async () => {
      const already = await readSupplyInvoiceNumber(order.id);
      if (already) {
        order.invoiceNumber = already.number;
        order.invoiceIssuedAt = already.issuedAt;
        return;
      }
      const candidate = await reservePurchaseInvoiceNumber(order.buyerTenantId);
      const winner = await putSupplyInvoiceNumberIfAbsent(order.id, candidate, (/* @__PURE__ */ new Date()).toISOString());
      order.invoiceNumber = winner.number;
      order.invoiceIssuedAt = winner.issuedAt;
    })().finally(() => supplyInvoiceInFlight.delete(order.id));
    supplyInvoiceInFlight.set(order.id, pending);
  }
  await pending;
}
function supplyInvoiceContext(order) {
  const seller = db.getTenant(order.sellerTenantId);
  return {
    sellerStoreName: seller?.tradeName || seller?.name || order.sellerName,
    sellerPhone: seller?.phone || order.sellerPhone,
    sellerAddress: seller?.address || order.sellerAddress,
    stampText: typeof seller?.settings?.receiptFooter === "string" ? seller.settings.receiptFooter.trim() : void 0
  };
}
apiRouter.get("/supply-orders", merchantAuthMiddleware, (req, res) => {
  const me = req.tenantId;
  const all = db.getSchema().supplyOrders || [];
  const incoming = all.filter((o) => o.sellerTenantId === me).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const outgoing = all.filter((o) => o.buyerTenantId === me).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  res.json({
    incoming,
    outgoing,
    totals: {
      incomingPending: incoming.filter((o) => o.status === "pending").length,
      outgoingPending: outgoing.filter((o) => o.status === "pending").length
    }
  });
});
function parallelRateOf(code) {
  if (!code || code === "SDG") return { rate: 1, source: "none" };
  const snap = db.getRatesSnapshot();
  const live = (snap?.rates || []).find((r) => String(r.code).toUpperCase() === code);
  const parallel = Number(live?.parallel) || 0;
  if (parallel > 1) return { rate: parallel, source: "parallel" };
  const cfg = (db.getSchema().currencies || []).find((c) => c.code === code);
  const table = Number(cfg?.parallelRate) || Number(cfg?.rateToSdg) || 0;
  if (table > 1) return { rate: table, source: "table" };
  return { rate: 1, source: "none" };
}
function pickExchangeRate(code, provided) {
  if (!code || code === "SDG") return 1;
  const given = Number(provided) || 0;
  if (given > 1) return given;
  return parallelRateOf(code).rate;
}
function rateSourceFor(code, provided) {
  if (!code || code === "SDG") return "none";
  return Number(provided) > 1 ? "manual" : parallelRateOf(code).source;
}
apiRouter.post("/supply-orders", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const { sellerTenantId, items, note, paymentMethod, paymentCurrency, paymentExchangeRate } = req.body || {};
  const seller = db.getTenant(String(sellerTenantId || ""));
  if (!seller) return res.status(404).json({ error: "SELLER_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u0627\u0644\u0645\u064F\u0648\u0631\u0650\u0651\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (!canSeeCatalogOf(me, seller)) {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0627\u0644\u0637\u0644\u0628 \u0645\u0646 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631 \u2014 \u0627\u0644\u0637\u0628\u0642\u0627\u062A \u0623\u0648 \u0627\u0644\u0628\u0627\u0642\u0629 \u0644\u0627 \u062A\u0633\u0645\u062D." });
  }
  const rows = Array.isArray(items) ? items : [];
  if (rows.length === 0) {
    return res.status(400).json({ error: "EMPTY_ORDER", message: "\u0623\u0636\u0641 \u0635\u0646\u0641\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
  }
  const clean = [];
  for (const row of rows) {
    const product = db.getSchema().products.find((p) => p.id === String(row?.productId || ""));
    if (!product || product.tenantId !== seller.id) {
      return res.status(400).json({ error: "BAD_ITEM", message: "\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0644\u0627 \u064A\u062E\u0635 \u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0631\u062F." });
    }
    const quantity2 = Math.max(1, Math.round(Number(row?.quantity) || 0));
    const productMin = Number(product.minOrderQty) || 0;
    if (productMin > 0 && quantity2 < productMin) {
      return res.status(400).json({
        error: "BELOW_MIN_ITEM_QTY",
        message: `\u0623\u0642\u0644 \u0643\u0645\u064A\u0629 \u0644\u0635\u0646\u0641 \xAB${product.name}\xBB \u0647\u064A ${productMin} ${product.unit || "\u0648\u062D\u062F\u0629"} \u2014 \u0637\u0644\u0628\u062A ${quantity2}.`,
        productId: product.id,
        minOrderQty: productMin
      });
    }
    const unitPriceSdg = Number(product.sellingPriceSdg) || 0;
    clean.push({
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      quantity: quantity2,
      unitPriceSdg,
      totalSdg: unitPriceSdg * quantity2
    });
  }
  const minValue = Number(seller.settings?.minOrderValueSdg) || 0;
  const minQty = Number(seller.settings?.minOrderQty) || 0;
  const checkTotal = clean.reduce((sum, it) => sum + it.totalSdg, 0);
  const checkQty = clean.reduce((sum, it) => sum + it.quantity, 0);
  if (minValue > 0 && checkTotal < minValue) {
    return res.status(400).json({
      error: "BELOW_MIN_ORDER",
      message: `\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0644\u0637\u0644\u0628 \u0645\u0646 ${seller.tradeName || seller.name} \u0647\u0648 ${minValue.toLocaleString("en-US")} \u062C.\u0633 \u2014 \u0623\u0636\u0641 \u0623\u0635\u0646\u0627\u0641\u0627\u064B \u0628\u0642\u064A\u0645\u0629 ${(minValue - checkTotal).toLocaleString("en-US")} \u062C.\u0633.`,
      minOrderValueSdg: minValue,
      currentTotalSdg: checkTotal
    });
  }
  if (minQty > 0 && checkQty < minQty) {
    return res.status(400).json({
      error: "BELOW_MIN_QTY",
      message: `\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0644\u0643\u0645\u064A\u0629 \u0645\u0646 ${seller.tradeName || seller.name} \u0647\u0648 ${minQty} \u0648\u062D\u062F\u0629 \u2014 \u0623\u0636\u0641\u062A ${checkQty}.`,
      minOrderQty: minQty,
      currentQty: checkQty
    });
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const order = {
    id: newId("po"),
    orderNumber: supplyOrderNumber(),
    buyerTenantId: me.id,
    buyerName: me.tradeName || me.name,
    buyerPhone: me.phone,
    sellerTenantId: seller.id,
    sellerName: seller.tradeName || seller.name,
    sellerPhone: seller.phone,
    sellerAddress: seller.address,
    sellerSegment: seller.accountSegment || "retailer",
    items: clean,
    totalSdg: clean.reduce((sum, it) => sum + it.totalSdg, 0),
    status: "pending",
    note: typeof note === "string" ? note.slice(0, 400) : void 0,
    paymentMethod: ["cash", "bankak", "bank_transfer", "credit"].includes(String(paymentMethod)) ? paymentMethod : "cash",
    paymentCurrency: String(paymentCurrency || "SDG").toUpperCase(),
    /**
     * سعر الصرف: لو العميل أرسل سعراً صريحاً (>1) نستخدمه، وإلا نأخذ
     * سعر السوق الموازي في لحظة إنشاء الطلب تلقائياً (ولو المصدر غير متاح
     * نرجع لسعر جدول العملات ثم 1).
     */
    paymentExchangeRate: pickExchangeRate(String(paymentCurrency || "SDG").toUpperCase(), paymentExchangeRate),
    paymentRateSource: rateSourceFor(String(paymentCurrency || "SDG").toUpperCase(), paymentExchangeRate),
    createdAt: now,
    updatedAt: now
  };
  db.getSchema().supplyOrders.unshift(order);
  db.commit();
  db.logAudit({
    tenantId: me.id,
    actorId: "merchant",
    actorName: me.tradeName || me.name,
    action: "SUPPLY_ORDER_CREATED",
    entity: "SupplyOrder",
    entityId: order.id,
    details: `\u0637\u0644\u0628 \u062A\u0648\u0631\u064A\u062F ${order.orderNumber} \u0645\u0646 ${order.sellerName} \u0628\u0645\u0628\u0644\u063A ${order.totalSdg} \u062C.\u0633`
  });
  res.json({ success: true, order, message: `\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0637\u0644\u0628 ${order.orderNumber} \u0625\u0644\u0649 ${order.sellerName}.` });
});
apiRouter.patch("/supply-orders/:id", merchantAuthMiddleware, async (req, res) => {
  const me = req.tenantId;
  const order = (db.getSchema().supplyOrders || []).find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ORDER_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const isSeller = order.sellerTenantId === me;
  const isBuyer = order.buyerTenantId === me;
  if (!isSeller && !isBuyer) return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0644\u0627 \u064A\u062E\u0635\u0643." });
  const status = String(req.body?.status || "");
  const allowed = ["accepted", "rejected", "fulfilled", "cancelled"];
  if (!allowed.includes(status)) return res.status(400).json({ error: "BAD_STATUS", message: "\u062D\u0627\u0644\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629." });
  if (isBuyer && !isSeller && status !== "cancelled") {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0627\u0644\u0645\u0634\u062A\u0631\u064A \u064A\u0642\u062F\u0631 \u064A\u0644\u063A\u064A \u0627\u0644\u0637\u0644\u0628 \u0641\u0642\u0637." });
  }
  if (status === order.status) return res.json({ success: true, order, unchanged: true });
  const transitions = {
    pending: ["accepted", "rejected", "cancelled"],
    accepted: ["fulfilled", "cancelled"],
    fulfilled: [],
    rejected: [],
    cancelled: []
  };
  if (!transitions[order.status].includes(status)) {
    return res.status(409).json({ error: "INVALID_TRANSITION", message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u063A\u064A\u064A\u0631 \u062D\u0627\u0644\u0629 \u0627\u0644\u0637\u0644\u0628 \u0628\u0639\u062F \u0627\u0643\u062A\u0645\u0627\u0644\u0647 \u0623\u0648 \u0625\u0644\u063A\u0627\u0626\u0647." });
  }
  if (isBuyer && !isSeller && !["pending", "accepted"].includes(order.status)) {
    return res.status(409).json({ error: "INVALID_TRANSITION", message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0637\u0644\u0628 \u0641\u064A \u062D\u0627\u0644\u062A\u0647 \u0627\u0644\u062D\u0627\u0644\u064A\u0629." });
  }
  if (typeof req.body?.sellerNote === "string" && isSeller) order.sellerNote = req.body.sellerNote.slice(0, 400);
  if (status === "fulfilled") {
    const buyer = db.getTenant(order.buyerTenantId);
    const branch = db.getSchema().branches.find((b) => b.tenantId === order.buyerTenantId && b.isActive);
    if (!buyer || !branch) {
      return res.status(409).json({ error: "BUYER_BRANCH_REQUIRED", message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0641\u0631\u0639 \u0646\u0634\u0637 \u0644\u0644\u0645\u0634\u062A\u0631\u064A. \u0641\u0639\u0651\u0644 \u0641\u0631\u0639\u0627\u064B \u0642\u0628\u0644 \u062A\u0623\u0643\u064A\u062F \u0627\u0644\u062A\u0633\u0644\u064A\u0645 \u062D\u062A\u0649 \u064A\u064F\u0633\u062C\u0651\u0644 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629." });
    }
    await ensureSupplyInvoiceNumber(order, false);
    if (!order.purchaseId) {
      const rate = Number(order.paymentExchangeRate) || 1;
      for (const line of order.items) {
        let myProduct = db.getSchema().products.find(
          (p) => p.tenantId === buyer.id && (p.id === line.productId || p.name === line.productName)
        );
        if (!myProduct) {
          myProduct = {
            id: newId("prod"),
            tenantId: buyer.id,
            name: line.productName,
            sku: newCode("SKU"),
            barcode: newCode("BC"),
            category: "\u0645\u0648\u0631\u062F\u0648\u0646",
            unit: line.unit || "\u062D\u0628\u0629",
            costPriceSdg: line.unitPriceSdg,
            sellingPriceSdg: Math.round(line.unitPriceSdg * 1.15),
            currentStock: 0,
            minStockLevel: 0,
            isActive: true,
            createdAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          db.getSchema().products.push(myProduct);
        }
        db.adjustStock({
          tenantId: buyer.id,
          branchId: branch.id,
          productId: myProduct.id,
          delta: line.quantity,
          type: "purchase_receive",
          reason: `\u062A\u0648\u0631\u064A\u062F ${order.orderNumber} \u0645\u0646 ${order.sellerName}`,
          actorName: "\u0637\u0644\u0628 \u062A\u0648\u0631\u064A\u062F"
        });
      }
      const purchase = {
        id: newId("purch"),
        tenantId: buyer.id,
        branchId: branch.id,
        branchName: branch.name,
        supplierName: order.sellerName,
        invoiceNumber: order.invoiceNumber,
        supplyOrderId: order.id,
        supplyOrderNumber: order.orderNumber,
        currency: order.paymentCurrency || "SDG",
        exchangeRate: rate,
        items: order.items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          quantity: it.quantity,
          costInCurrency: rate > 0 ? it.unitPriceSdg / rate : it.unitPriceSdg,
          currency: order.paymentCurrency || "SDG",
          exchangeRate: rate,
          costSdg: it.unitPriceSdg
        })),
        totalCostSdg: order.totalSdg,
        paymentStatus: order.paymentMethod === "credit" ? "credit" : "paid",
        notes: `\u0637\u0644\u0628 \u062A\u0648\u0631\u064A\u062F ${order.orderNumber}${order.sellerInvoiceNumber ? ` \u2022 \u0645\u0631\u062C\u0639 \u0627\u0644\u0645\u0648\u0631\u062F ${order.sellerInvoiceNumber}` : ""}${order.note ? ` \u2022 \u0645\u0644\u0627\u062D\u0638\u0629: ${order.note}` : ""}`,
        createdBy: "\u0637\u0644\u0628 \u062A\u0648\u0631\u064A\u062F",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.getSchema().purchases.unshift(purchase);
      order.purchaseId = purchase.id;
      order.deliveredAt = (/* @__PURE__ */ new Date()).toISOString();
    }
  }
  order.status = status;
  order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.commit();
  db.logAudit({
    tenantId: me,
    actorId: req.actorId,
    actorName: req.actorName,
    action: "SUPPLY_ORDER_STATUS",
    entity: "SupplyOrder",
    entityId: order.id,
    details: `\u0627\u0644\u0637\u0644\u0628 ${order.orderNumber} \u0623\u0635\u0628\u062D: ${status}`
  });
  const otherTenantId = isSeller ? order.buyerTenantId : order.sellerTenantId;
  const statusAr = status === "accepted" ? "\u0645\u0642\u0628\u0648\u0644 \u2014 \u062C\u0627\u0631\u064D \u0627\u0644\u062A\u062D\u0636\u064A\u0631" : status === "rejected" ? "\u0645\u0631\u0641\u0648\u0636" : status === "fulfilled" ? "\u062A\u0645 \u0627\u0644\u062A\u0633\u0644\u064A\u0645" : "\u0645\u0644\u063A\u064A";
  await notify({
    app: "merchant",
    kind: "order_status",
    title: `\u0627\u0644\u0637\u0644\u0628 ${order.orderNumber}: ${statusAr}`,
    body: `${isSeller ? "\u0627\u0644\u0645\u0648\u0631\u062F" : "\u0627\u0644\u0645\u0634\u062A\u0631\u064A"} \u062D\u062F\u0651\u062B \u062D\u0627\u0644\u0629 \u0637\u0644\u0628 \u0627\u0644\u062A\u0648\u0631\u064A\u062F \u0628\u0642\u064A\u0645\u0629 ${Number(order.totalSdg).toLocaleString("en-US")} \u062C.\u0633${order.invoiceNumber ? ` \u2022 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ${order.invoiceNumber}` : ""}`,
    linkTab: "links",
    tenantId: otherTenantId,
    dedupeKey: `supply_${order.id}_${status}_${order.updatedAt}`,
    telegram: false,
    ntfy: false
  });
  res.json({ success: true, order, invoice: order.invoiceNumber ? { invoiceNumber: order.invoiceNumber, purchaseId: order.purchaseId } : null });
});
apiRouter.post("/invoices/copy", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const title = String(req.body?.title || "\u0646\u0633\u062E\u0629 \u0641\u0627\u062A\u0648\u0631\u0629").slice(0, 120);
  const bodyTxt = String(req.body?.body || "").slice(0, 500);
  const text2 = String(req.body?.text || "").slice(0, 1500);
  notify({
    app: "merchant",
    kind: "invoice_copy",
    title,
    body: text2 ? `${bodyTxt}

${text2}` : bodyTxt,
    linkTab: "sales",
    tenantId: me.id,
    dedupeKey: `invoicecopy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    telegram: false,
    ntfy: true
  }).catch(() => {
  });
  res.json({ success: true, notified: true, to: me.tradeName || me.name });
});
apiRouter.post("/supply-orders/:id/invoice", merchantAuthMiddleware, async (req, res) => {
  const me = req.tenantId;
  const order = (db.getSchema().supplyOrders || []).find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ORDER_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (order.sellerTenantId !== me && order.buyerTenantId !== me) {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0644\u0627 \u064A\u062E\u0635\u0643." });
  }
  if (!orderHasInvoice(order)) return res.status(409).json({ error: "INVOICE_NOT_AVAILABLE", message: "\u062A\u062A\u0627\u062D \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0639\u062F \u0642\u0628\u0648\u0644 \u0627\u0644\u0637\u0644\u0628 \u0623\u0648 \u062A\u0633\u0644\u064A\u0645\u0647." });
  const existed = !!order.invoiceNumber;
  await ensureSupplyInvoiceNumber(order);
  db.commit();
  res.json({ success: true, order, invoiceNumber: order.invoiceNumber, alreadyIssued: existed });
});
apiRouter.post("/supply-orders/:id/invoice-copy", merchantAuthMiddleware, async (req, res) => {
  const me = req.tenantId;
  const order = (db.getSchema().supplyOrders || []).find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ORDER_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (order.sellerTenantId !== me && order.buyerTenantId !== me) {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0644\u0627 \u064A\u062E\u0635\u0643." });
  }
  if (!orderHasInvoice(order)) return res.status(409).json({ error: "INVOICE_NOT_AVAILABLE", message: "\u062A\u062A\u0627\u062D \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0639\u062F \u0642\u0628\u0648\u0644 \u0627\u0644\u0637\u0644\u0628 \u0623\u0648 \u062A\u0633\u0644\u064A\u0645\u0647." });
  await ensureSupplyInvoiceNumber(order);
  const invoice = buildOrderInvoice(order, supplyInvoiceContext(order));
  const notification = await notify({
    app: "merchant",
    kind: "invoice_copy",
    title: `\u0646\u0633\u062E\u0629 \u0641\u0627\u062A\u0648\u0631\u0629 \u2014 ${invoice.invoiceNumber}`,
    body: orderInvoiceText(invoice),
    pushBody: `\u0646\u0633\u062E\u0629 \u0641\u0627\u062A\u0648\u0631\u0629 ${invoice.invoiceNumber} \u2022 \u0637\u0644\u0628 ${order.orderNumber} \u2022 ${Number(order.totalSdg).toLocaleString("en-US")} \u062C.\u0633. \u0627\u0641\u062A\u062D \u0633\u0646\u062F \u0644\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0628\u0646\u0648\u062F \u0643\u0627\u0645\u0644\u0629.`,
    linkTab: "links",
    tenantId: me,
    dedupeKey: `invoicecopy_${order.id}_${invoice.invoiceNumber}_${me}_${order.status}`,
    pushOnDuplicate: true,
    pushData: { orderId: order.id, invoiceNumber: invoice.invoiceNumber },
    telegram: false,
    ntfy: false
  });
  db.commit();
  res.json({ success: true, invoiceNumber: invoice.invoiceNumber, notified: true, notificationId: notification.id });
});
apiRouter.post("/supply-orders/:id/invoice-pdf", merchantAuthMiddleware, async (req, res) => {
  const me = req.tenantId;
  const order = (db.getSchema().supplyOrders || []).find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ORDER_NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (order.sellerTenantId !== me && order.buyerTenantId !== me) {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0644\u0627 \u064A\u062E\u0635\u0643." });
  }
  if (!orderHasInvoice(order)) return res.status(409).json({ error: "INVOICE_NOT_AVAILABLE", message: "\u062A\u062A\u0627\u062D \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0639\u062F \u0642\u0628\u0648\u0644 \u0627\u0644\u0637\u0644\u0628 \u0623\u0648 \u062A\u0633\u0644\u064A\u0645\u0647." });
  if (!blobEnabled()) return res.status(503).json({ error: "PDF_STORAGE_UNAVAILABLE", message: "\u062A\u062E\u0632\u064A\u0646 PDF \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631." });
  const pdfBase64 = String(req.body?.pdfBase64 || "");
  const fileName = String(req.body?.fileName || "invoice.pdf");
  if (!pdfBase64 || pdfBase64.length > 14e6) return res.status(400).json({ error: "INVALID_PDF", message: "\u0645\u0644\u0641 PDF \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0643\u0628\u064A\u0631 \u062C\u062F\u0627\u064B." });
  let buf;
  try {
    buf = Buffer.from(pdfBase64, "base64");
  } catch {
    return res.status(400).json({ error: "INVALID_PDF", message: "\u0645\u0644\u0641 PDF \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
  }
  if (buf.length < 100 || buf.subarray(0, 5).toString("ascii") !== "%PDF-") return res.status(400).json({ error: "INVALID_PDF", message: "\u0627\u0644\u0645\u0644\u0641 \u0644\u064A\u0633 PDF." });
  await ensureSupplyInvoiceNumber(order);
  const url = await putInvoicePdf(order.id, buf, fileName);
  db.commit();
  res.json({ success: true, url, fileName });
});
apiRouter.get("/links/incoming", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (syncItemLinks(db.getSchema()) > 0) db.commit();
  const myLinks = (db.getSchema().itemLinks || []).filter((l) => l.sourceTenantId === me.id);
  const buyers = /* @__PURE__ */ new Map();
  for (const l of myLinks) {
    const buyer = db.getTenant(l.retailerId);
    if (!buyer) continue;
    const source = db.getSchema().products.find((p) => p.id === l.sourceItemId);
    const theirItem = db.getSchema().products.find((p) => p.id === l.retailerItemId);
    if (!buyers.has(buyer.id)) {
      buyers.set(buyer.id, {
        tenantId: buyer.id,
        name: buyer.tradeName || buyer.name,
        city: buyer.city,
        accountSegment: buyer.accountSegment || "retailer",
        phone: buyer.phone,
        items: [],
        lastLinkedAt: l.createdAt
      });
    }
    const entry = buyers.get(buyer.id);
    entry.items.push({
      linkId: l.id,
      myItemName: source?.name || "\u2014",
      myPriceSdg: Number(source?.sellingPriceSdg) || l.lastSourcePriceSdg,
      theirItemName: theirItem?.name || source?.name || "\u2014",
      theirPriceSdg: Number(theirItem?.sellingPriceSdg) || l.lastSyncedPriceSdg,
      marginPercent: l.marginPercent,
      priceMode: l.priceMode,
      expiryDate: theirItem?.expiryDate || source?.expiryDate || null,
      linkedAt: l.createdAt
    });
    if (Date.parse(l.createdAt) > Date.parse(entry.lastLinkedAt)) entry.lastLinkedAt = l.createdAt;
  }
  const list2 = [...buyers.values()].sort((a, b) => Date.parse(b.lastLinkedAt) - Date.parse(a.lastLinkedAt));
  res.json({
    buyers: list2,
    totals: {
      buyers: list2.length,
      links: myLinks.length,
      itemsLinked: new Set(myLinks.map((l) => l.sourceItemId)).size
    }
  });
});
apiRouter.post("/links", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const sourceItemId = String(req.body?.sourceItemId || "");
  const marginPercent = clampMargin(req.body?.marginPercent);
  const myItemId = req.body?.myItemId ? String(req.body.myItemId) : "";
  const source = db.getSchema().products.find((p) => p.id === sourceItemId && p.isActive !== false);
  if (!source) return res.status(404).json({ error: "ITEM_NOT_FOUND", message: "\u0635\u0646\u0641 \u0627\u0644\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const owner = db.getTenant(source.tenantId);
  if (!owner) return res.status(404).json({ error: "SOURCE_NOT_FOUND", message: "\u0645\u062A\u062C\u0631 \u0627\u0644\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const viewer = { accountSegment: me.accountSegment, isVip: me.isVip };
  if (!canSeeCatalogOf(viewer, owner)) {
    return res.status(403).json({ error: "NOT_ALLOWED", message: "\u0647\u0630\u0627 \u0627\u0644\u0635\u0646\u0641 \u0644\u064A\u0633 \u0641\u064A \u0637\u0628\u0642\u0629 \u062A\u0633\u0645\u062D \u0644\u0643 \u0628\u0627\u0644\u0631\u0628\u0637 \u0645\u0639\u0647\u0627." });
  }
  if (findLink(db.getSchema(), me.id, source.id)) {
    return res.status(409).json({ error: "ALREADY_LINKED", message: "\u0647\u0630\u0627 \u0627\u0644\u0635\u0646\u0641 \u0645\u0631\u0628\u0648\u0637 \u0628\u0627\u0644\u0641\u0639\u0644 \u2014 \u0639\u062F\u0651\u0644 \u0627\u0644\u0647\u0627\u0645\u0634 \u0645\u0646 \u062C\u062F\u0648\u0644 \u0631\u0648\u0627\u0628\u0637\u064A." });
  }
  let mine = myItemId ? db.getSchema().products.find((p) => p.id === myItemId && p.tenantId === me.id) : void 0;
  if (!mine) {
    mine = {
      id: newId("prod"),
      tenantId: me.id,
      name: source.name,
      sku: newCode("SKU"),
      barcode: String(Math.floor(1e11 + Math.random() * 9e11)),
      category: source.category || "\u0639\u0627\u0645",
      unit: source.unit || "\u062D\u0628\u0629",
      purchaseCost: Number(source.sellingPriceSdg) || 0,
      costCurrency: "SDG",
      sellingPriceSdg: priceWithMargin(Number(source.sellingPriceSdg) || 0, marginPercent),
      minStockAlert: 5,
      minimumStock: 5,
      imageUrl: source.imageUrl,
      videoUrl: source.videoUrl,
      expiryDate: source.expiryDate,
      linkedToItemId: source.id,
      isActive: true,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.getSchema().products.push(mine);
  }
  const link = {
    id: newId("lnk"),
    retailerId: me.id,
    sourceItemId: source.id,
    sourceTenantId: owner.id,
    retailerItemId: mine.id,
    marginPercent,
    priceMode: "auto",
    lastSourcePriceSdg: Number(source.sellingPriceSdg) || 0,
    lastSyncedPriceSdg: priceWithMargin(Number(source.sellingPriceSdg) || 0, marginPercent),
    lastSyncedAt: (/* @__PURE__ */ new Date()).toISOString(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    createdBy: req.actorName
  };
  db.getSchema().itemLinks = [link, ...db.getSchema().itemLinks || []];
  syncItemLinks(db.getSchema(), me.id);
  db.commit();
  db.logAudit({
    tenantId: me.id,
    actorId: req.actorId,
    actorName: req.actorName,
    action: "LINK_ITEM",
    entity: "Product",
    entityId: mine.id,
    details: `\u0631\u0628\u0637 \xAB${source.name}\xBB \u0645\u0646 ${owner.tradeName || owner.name} \u0628\u0647\u0627\u0645\u0634 ${marginPercent}%`
  });
  res.json({
    success: true,
    link,
    item: mine,
    priceSdg: priceWithMargin(Number(source.sellingPriceSdg) || 0, marginPercent),
    message: `\u062A\u0645 \u0627\u0644\u0631\u0628\u0637 \u2014 \u0633\u0639\u0631\u0643 \u0627\u0644\u0622\u0646 ${priceWithMargin(Number(source.sellingPriceSdg) || 0, marginPercent).toLocaleString("en-US")} \u062C.\u0633 \u0648\u064A\u062A\u062D\u062F\u062B \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B.`
  });
});
apiRouter.patch("/links/:id", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const link = (db.getSchema().itemLinks || []).find((l) => l.id === req.params.id && l.retailerId === me.id);
  if (!link) return res.status(404).json({ error: "LINK_NOT_FOUND", message: "\u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (req.body?.marginPercent !== void 0) {
    link.marginPercent = clampMargin(req.body.marginPercent);
    link.priceMode = "auto";
  }
  syncItemLinks(db.getSchema(), me.id);
  db.commit();
  const mine = db.getSchema().products.find((p) => p.id === link.retailerItemId);
  res.json({ success: true, link, priceSdg: mine?.sellingPriceSdg, message: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0647\u0627\u0645\u0634 \u0648\u0627\u0644\u0633\u0639\u0631." });
});
apiRouter.patch("/links/:id/price", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const link = (db.getSchema().itemLinks || []).find((l) => l.id === req.params.id && l.retailerId === me.id);
  if (!link) return res.status(404).json({ error: "LINK_NOT_FOUND", message: "\u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const price = Number(req.body?.sellingPriceSdg);
  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({ error: "BAD_PRICE", message: "\u0627\u0643\u062A\u0628 \u0633\u0639\u0631\u0627\u064B \u0635\u062D\u064A\u062D\u0627\u064B \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631." });
  }
  const mine = db.getSchema().products.find((p) => p.id === link.retailerItemId);
  if (!mine) return res.status(404).json({ error: "ITEM_NOT_FOUND", message: "\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  mine.sellingPriceSdg = Math.round(price);
  link.priceMode = "manual";
  db.commit();
  res.json({ success: true, priceSdg: mine.sellingPriceSdg, message: "\u062A\u0645 \u062D\u0641\u0638 \u0633\u0639\u0631\u0643 \u2014 \u0644\u0646 \u064A\u064F\u062F\u0647\u0633 \u062D\u062A\u0649 \u064A\u063A\u064A\u0651\u0631 \u0627\u0644\u0645\u0635\u062F\u0631 \u0633\u0639\u0631\u0647." });
});
apiRouter.post("/links/:id/reset-price", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const link = (db.getSchema().itemLinks || []).find((l) => l.id === req.params.id && l.retailerId === me.id);
  if (!link) return res.status(404).json({ error: "LINK_NOT_FOUND", message: "\u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  link.priceMode = "auto";
  syncItemLinks(db.getSchema(), me.id);
  db.commit();
  const mine = db.getSchema().products.find((p) => p.id === link.retailerItemId);
  res.json({ success: true, priceSdg: mine?.sellingPriceSdg, message: "\u0631\u062C\u0639 \u0627\u0644\u0633\u0639\u0631 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0644\u0644\u0645\u0635\u062F\u0631 + \u0647\u0627\u0645\u0634\u0643." });
});
apiRouter.delete("/links/:id", merchantAuthMiddleware, (req, res) => {
  const me = db.getTenant(req.tenantId);
  if (!me) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const before = (db.getSchema().itemLinks || []).length;
  db.getSchema().itemLinks = (db.getSchema().itemLinks || []).filter(
    (l) => !(l.id === req.params.id && l.retailerId === me.id)
  );
  if (db.getSchema().itemLinks.length === before) {
    return res.status(404).json({ error: "LINK_NOT_FOUND", message: "\u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  }
  db.commit();
  res.json({ success: true, message: "\u062A\u0645 \u0641\u0643 \u0627\u0644\u0631\u0628\u0637 \u2014 \u0627\u0644\u0635\u0646\u0641 \u0628\u0642\u064A \u0641\u064A \u0645\u062A\u062C\u0631\u0643 \u0628\u0633\u0639\u0631\u0647 \u0627\u0644\u062D\u0627\u0644\u064A." });
});
apiRouter.get("/products", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const products = db.getProducts(authReq.tenantId).filter((p) => p.isActive !== false);
  res.json({ products });
});
apiRouter.post("/products", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const {
    name,
    sku,
    barcode,
    category,
    unit,
    purchaseCost,
    costCurrency,
    sellingPriceSdg,
    minStockAlert,
    initialStock,
    branchId,
    imageUrl,
    videoUrl,
    isTaxExempt,
    customTaxRate,
    description,
    expiryDate,
    productionDate
  } = req.body;
  if (!name || !sellingPriceSdg) {
    return res.status(400).json({ error: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u062A\u062C \u0648\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0628\u0627\u0644\u062C\u0646\u064A\u0647 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A \u0645\u0637\u0644\u0648\u0628\u0627\u0646" });
  }
  const newProduct = {
    id: newId("prod"),
    tenantId: authReq.tenantId,
    name,
    sku: sku || newCode("SKU"),
    barcode: barcode || Math.floor(1e11 + Math.random() * 9e11).toString(),
    category: category || "\u0639\u0627\u0645",
    unit: unit || "\u062D\u0628\u0629",
    purchaseCost: Number(purchaseCost) || 0,
    costCurrency: costCurrency || "SDG",
    sellingPriceSdg: Number(sellingPriceSdg),
    minStockAlert: Number(minStockAlert) || 5,
    minimumStock: Number(minStockAlert) || 5,
    imageUrl: imageUrl ? String(imageUrl) : void 0,
    videoUrl: videoUrl ? String(videoUrl) : void 0,
    /* الوصف وتاريخ الصلاحية: يُنسخان تلقائياً لكل من يربط هذا الصنف */
    description: description ? String(description).slice(0, 1200) : void 0,
    /* صور إضافية (حتى 3) + العبوة + المقاسات الاختيارية — كل أنواع الأصناف */
    imageUrls: Array.isArray(req.body?.imageUrls) ? req.body.imageUrls.filter((u) => typeof u === "string" && u.trim()).slice(0, 3).map((u) => String(u).slice(0, 2048)) : void 0,
    packaging: req.body?.packaging ? String(req.body.packaging).slice(0, 120) : void 0,
    /* سعر ما قبل الخصم — للعرض فقط (شطب + نسبة)، لا يدخل في أي حساب */
    compareAtPriceSdg: Number(req.body?.compareAtPriceSdg) > Number(sellingPriceSdg) ? Number(req.body.compareAtPriceSdg) : void 0,
    variants: Array.isArray(req.body?.variants) ? req.body.variants.filter((v) => typeof v === "string" && v.trim()).slice(0, 30).map((v) => String(v).slice(0, 40)) : void 0,
    expiryDate: expiryDate && !Number.isNaN(Date.parse(String(expiryDate))) ? String(expiryDate) : void 0,
    /* تاريخ الإنتاج — يُستخدم لحساب الصلاحية وعرض «أنتج في / ينتهي في» */
    productionDate: productionDate && !Number.isNaN(Date.parse(String(productionDate))) ? String(productionDate) : void 0,
    /* أقل كمية للطلب على مستوى الصنف */
    minOrderQty: Number(req.body?.minOrderQty) > 0 ? Math.round(Number(req.body.minOrderQty)) : void 0,
    isTaxExempt: Boolean(isTaxExempt),
    customTaxRate: customTaxRate !== void 0 && customTaxRate !== "" ? Number(customTaxRate) : void 0,
    trackInventory: req.body?.trackInventory === false ? false : true,
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().products.push(newProduct);
  if (initialStock && branchId && Number(initialStock) > 0) {
    db.adjustStock({
      tenantId: authReq.tenantId,
      branchId,
      productId: newProduct.id,
      delta: Number(initialStock),
      type: "purchase_receive",
      reason: "\u0631\u0635\u064A\u062F \u0623\u0648\u0644\u064A \u0639\u0646\u062F \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0646\u062A\u062C",
      actorName: authReq.actorName
    });
  }
  db.commit();
  res.json({ success: true, product: newProduct });
});
var requireProductEditor = (req, res, next) => {
  const actor = req;
  const employee = db.getSchema().employees.find((e) => e.tenantId === actor.tenantId && e.id === actor.actorId);
  const perms = resolveActorPerms(actor.actorRole, employee);
  if (!perms.editPrices) return res.status(403).json({ error: "\u0644\u064A\u0633\u062A \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0623\u0635\u0646\u0627\u0641." });
  next();
};
apiRouter.put("/products/:id", merchantAuthMiddleware, requireProductEditor, (req, res) => {
  const actor = req;
  const product = db.getSchema().products.find((p) => p.id === req.params.id && p.tenantId === actor.tenantId && p.isActive !== false);
  if (!product) return res.status(404).json({ error: "\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0645\u062A\u062C\u0631\u0643." });
  const body = req.body || {};
  const textFields = ["name", "sku", "barcode", "category", "unit", "costCurrency", "imageUrl", "videoUrl", "description", "expiryDate", "productionDate"];
  for (const field of textFields) {
    if (field in body && (typeof body[field] !== "string" || body[field].length > (field === "imageUrl" || field === "videoUrl" ? 2048 : 250)))
      return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
  }
  if ("name" in body && !body.name.trim()) return res.status(400).json({ error: "\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641 \u0645\u0637\u0644\u0648\u0628." });
  for (const field of ["purchaseCost", "sellingPriceSdg", "minStockAlert", "customTaxRate"]) {
    if (field in body && !(field === "customTaxRate" && body[field] === null) && (typeof body[field] !== "number" || !Number.isFinite(body[field]) || body[field] < 0 || field === "customTaxRate" && body[field] > 100))
      return res.status(400).json({ error: "\u062A\u0623\u0643\u062F \u0645\u0646 \u0635\u062D\u0629 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0648\u0627\u0644\u0636\u0631\u064A\u0628\u0629." });
  }
  if ("sellingPriceSdg" in body && !(body.sellingPriceSdg > 0)) return res.status(400).json({ error: "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631." });
  if ("isTaxExempt" in body && typeof body.isTaxExempt !== "boolean") return res.status(400).json({ error: "\u062D\u0627\u0644\u0629 \u0627\u0644\u0636\u0631\u064A\u0628\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
  if ("barcode" in body && body.barcode.trim() && normalizeBarcode(body.barcode) !== normalizeBarcode(product.barcode)) {
    const code = normalizeBarcode(body.barcode);
    const duplicate = db.getProducts(actor.tenantId).find((p) => p.id !== product.id && p.isActive !== false && normalizeBarcode(p.barcode) === code);
    if (duplicate) return res.status(409).json({ error: `\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644 \u0644\u0644\u0635\u0646\u0641 \xAB${duplicate.name}\xBB.` });
  }
  const employee = db.getSchema().employees.find((e) => e.tenantId === actor.tenantId && e.id === actor.actorId);
  if ("purchaseCost" in body && !resolveActorPerms(actor.actorRole, employee).viewCogs) return res.status(403).json({ error: "\u0644\u064A\u0633\u062A \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0634\u0631\u0627\u0621." });
  if ("stockQuantity" in body) {
    const { branchId, stockQuantity, expectedStock } = body;
    const branch = db.getSchema().branches.find((b) => b.id === branchId && b.tenantId === actor.tenantId);
    if (!branch || typeof stockQuantity !== "number" || !Number.isFinite(stockQuantity) || typeof expectedStock !== "number" || !Number.isFinite(expectedStock))
      return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0631\u0635\u064A\u062F \u0627\u0644\u0641\u0631\u0639 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
    const current = db.getProductStock(actor.tenantId, branchId, product.id);
    if (current !== expectedStock) return res.status(409).json({ error: "\u0627\u0644\u0631\u0635\u064A\u062F \u062A\u063A\u064A\u0631 \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u062A\u0639\u062F\u064A\u0644. \u0623\u063A\u0644\u0642 \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644 \u0648\u0623\u0639\u062F \u0641\u062A\u062D\u0647\u0627 \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629." });
    if (stockQuantity !== current) {
      const adjustment = db.adjustStock({ tenantId: actor.tenantId, branchId, productId: product.id, delta: stockQuantity - current, type: "adjustment", reason: "\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0631\u0635\u064A\u062F \u0645\u0646 \u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0635\u0646\u0641", actorName: actor.actorName });
      if (!adjustment.success) return res.status(400).json({ error: adjustment.error });
    }
  }
  for (const field of textFields) {
    if (!(field in body)) continue;
    const raw = String(body[field] ?? "").trim();
    product[field] = raw === "" ? void 0 : raw;
  }
  if ("imageUrls" in body) {
    const list2 = Array.isArray(body.imageUrls) ? body.imageUrls : [];
    const clean = list2.filter((u) => typeof u === "string" && u.trim()).slice(0, 3).map((u) => u.slice(0, 2048));
    product.imageUrls = clean.length ? clean : void 0;
  }
  if ("compareAtPriceSdg" in body) {
    const cmp = Number(body.compareAtPriceSdg);
    product.compareAtPriceSdg = Number.isFinite(cmp) && cmp > product.sellingPriceSdg ? Math.round(cmp) : void 0;
  }
  if ("packaging" in body) {
    const raw = String(body.packaging ?? "").trim();
    product.packaging = raw === "" ? void 0 : raw.slice(0, 120);
  }
  if ("variants" in body) {
    const list2 = Array.isArray(body.variants) ? body.variants : [];
    const clean = list2.filter((v) => typeof v === "string" && v.trim()).slice(0, 30).map((v) => v.slice(0, 40));
    product.variants = clean.length ? clean : void 0;
  }
  for (const field of ["purchaseCost", "sellingPriceSdg", "minStockAlert"]) if (field in body) product[field] = body[field];
  if ("minOrderQty" in body) {
    const q2 = Number(body.minOrderQty);
    product.minOrderQty = Number.isFinite(q2) && q2 > 0 ? Math.round(q2) : void 0;
  }
  if ("minStockAlert" in body) product.minimumStock = body.minStockAlert;
  if ("isTaxExempt" in body) product.isTaxExempt = body.isTaxExempt;
  if ("customTaxRate" in body) product.customTaxRate = body.customTaxRate === null ? void 0 : body.customTaxRate;
  if ("trackInventory" in body) {
    if (typeof body.trackInventory !== "boolean") return res.status(400).json({ error: "\u0642\u064A\u0645\u0629 \u062A\u062A\u0628\u0639 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
    product.trackInventory = body.trackInventory;
  }
  const repriced = syncItemLinks(db.getSchema());
  db.commit();
  db.logAudit({ tenantId: actor.tenantId, actorId: actor.actorId, actorName: actor.actorName, action: "UPDATE_PRODUCT", entity: "Product", entityId: product.id, details: `\u062A\u0639\u062F\u064A\u0644 \u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0635\u0646\u0641 \xAB${product.name}\xBB` });
  res.json({ success: true, product, syncedLinks: repriced });
});
apiRouter.delete("/products/:id", merchantAuthMiddleware, requireProductEditor, (req, res) => {
  const actor = req;
  const product = db.getSchema().products.find((p) => p.id === req.params.id && p.tenantId === actor.tenantId && p.isActive !== false);
  if (!product) return res.status(404).json({ error: "\u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0645\u062A\u062C\u0631\u0643." });
  product.isActive = false;
  for (const alert of db.getSchema().inventoryAlerts || []) {
    if (alert.tenantId === actor.tenantId && alert.productId === product.id) alert.status = "dismissed";
  }
  db.commit();
  db.logAudit({ tenantId: actor.tenantId, actorId: actor.actorId, actorName: actor.actorName, action: "ARCHIVE_PRODUCT", entity: "Product", entityId: product.id, details: `\u0625\u0632\u0627\u0644\u0629 \u0627\u0644\u0635\u0646\u0641 \xAB${product.name}\xBB \u0645\u0646 \u0627\u0644\u0642\u0648\u0627\u0626\u0645 \u0645\u0639 \u062D\u0641\u0638 \u0633\u062C\u0644\u0647` });
  res.json({ success: true });
});
apiRouter.get("/inventory", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const inventory = db.getInventory(authReq.tenantId, branchId);
  res.json({ inventory });
});
apiRouter.post("/inventory/adjust", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, productId, delta, reason, type } = req.body;
  if (!branchId || !productId || delta === void 0 || !reason) {
    return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u062E\u0632\u0646\u064A \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 (\u0627\u0644\u0641\u0631\u0639\u060C \u0627\u0644\u0645\u0646\u062A\u062C\u060C \u0627\u0644\u0643\u0645\u064A\u0629\u060C \u0648\u0627\u0644\u0633\u0628\u0628)" });
  }
  const result = db.adjustStock({
    tenantId: authReq.tenantId,
    branchId,
    productId,
    delta: Number(delta),
    type: type || "adjustment",
    reason,
    actorName: authReq.actorName
  });
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "ADJUST_STOCK",
    entity: "BranchInventory",
    entityId: productId,
    details: `\u062A\u0639\u062F\u064A\u0644 \u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0628\u0645\u0642\u062F\u0627\u0631 (${delta}) \u0641\u064A \u0627\u0644\u0641\u0631\u0639. \u0627\u0644\u0633\u0628\u0628: ${reason}`
  });
  res.json({ success: true, newBalance: result.newBalance });
});
apiRouter.get("/inventory/movements", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const movements = db.getSchema().stockMovements.filter((m) => m.tenantId === authReq.tenantId && (!branchId || m.branchId === branchId));
  res.json({ movements });
});
apiRouter.get("/inventory/alerts", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const alerts = db.getInventoryAlerts(authReq.tenantId, branchId);
  const unreadCount = alerts.filter((a) => a.status === "unread").length;
  const criticalCount = alerts.filter((a) => a.severity === "critical" && a.status !== "dismissed").length;
  res.json({ alerts, unreadCount, criticalCount });
});
apiRouter.post("/inventory/alerts/sync", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.body?.branchId;
  const alerts = db.syncInventoryAlerts(authReq.tenantId);
  const filtered = alerts.filter((a) => !branchId || a.branchId === branchId);
  const unreadCount = filtered.filter((a) => a.status === "unread").length;
  const criticalCount = filtered.filter((a) => a.severity === "critical" && a.status !== "dismissed").length;
  res.json({ success: true, alerts: filtered, unreadCount, criticalCount });
});
apiRouter.post("/inventory/alerts/:id/read", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const success = db.markInventoryAlertRead(authReq.tenantId, req.params.id);
  res.json({ success });
});
apiRouter.post("/inventory/alerts/:id/dismiss", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const success = db.dismissInventoryAlert(authReq.tenantId, req.params.id);
  res.json({ success });
});
apiRouter.post("/inventory/parse-list", merchantAuthMiddleware, async (req, res) => {
  const { text: text2, images } = req.body || {};
  const hasText = typeof text2 === "string" && text2.trim().length > 2;
  const imgs = Array.isArray(images) ? images.filter((u) => typeof u === "string" && /^data:image\//.test(u)).slice(0, 6) : [];
  if (!hasText && imgs.length === 0) {
    return res.status(400).json({ error: "\u0623\u0631\u0633\u0644 \u0635\u0648\u0631\u0629 \u0644\u0644\u0623\u0635\u0646\u0627\u0641 \u0623\u0648 \u0627\u0644\u0635\u0642 \u0646\u0635\u0647\u0627." });
  }
  if (!GEMINI_KEY()) {
    return res.status(503).json({
      error: "AI_NOT_CONFIGURED",
      message: "\u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0630\u0643\u064A \u063A\u064A\u0631 \u0645\u0647\u064A\u0651\u0623 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645 (GEMINI_API_KEY). \u0627\u0633\u062A\u062E\u062F\u0645 \u0645\u0644\u0641 CSV \u0623\u0648 \u0627\u0644\u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u064A\u062F\u0648\u064A."
    });
  }
  const instruction = [
    "\u0623\u0646\u062A \u062A\u0642\u0631\u0623 \u0642\u0627\u0626\u0645\u0629 \u0623\u0635\u0646\u0627\u0641 \u0644\u0645\u062A\u062C\u0631 \u0633\u0648\u062F\u0627\u0646\u064A \u0648\u062A\u062D\u0648\u0644\u0647\u0627 \u0625\u0644\u0649 JSON \u0641\u0642\u0637 \u0628\u0644\u0627 \u0623\u064A \u0643\u0644\u0627\u0645 \u0622\u062E\u0631.",
    '\u0627\u0644\u0634\u0643\u0644 \u0627\u0644\u0645\u0637\u0644\u0648\u0628: {"items":[{"name":"","sku":"","barcode":"","sellingPriceSdg":0,"purchaseCost":0,"initialStock":0,"unit":"","category":""}]}',
    "\u0642\u0648\u0627\u0639\u062F \u0625\u0644\u0632\u0627\u0645\u064A\u0629:",
    "1) \u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u0635\u0646\u0641\u0627\u064B \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0648 \u0627\u0644\u0646\u0635 \u0625\u0637\u0644\u0627\u0642\u0627\u064B.",
    '2) \u0645\u0627 \u0644\u0627 \u062A\u0642\u0631\u0623\u0647 \u0628\u0648\u0636\u0648\u062D \u0627\u062A\u0631\u0643\u0647 "" \u0623\u0648 0 \u2014 \u0644\u0627 \u062A\u062E\u0645\u0651\u0646.',
    "3) \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0643\u0645\u0627 \u0647\u064A \u0628\u0644\u063A\u062A\u0647\u0627 (\u0639\u0631\u0628\u064A \u0623\u0648 \u0625\u0646\u062C\u0644\u064A\u0632\u064A) \u0628\u0644\u0627 \u062A\u0631\u062C\u0645\u0629.",
    "4) \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0623\u0631\u0642\u0627\u0645 \u0641\u0642\u0637 \u0628\u0644\u0627 \u0641\u0648\u0627\u0635\u0644 \u0622\u0644\u0627\u0641 \u0648\u0644\u0627 \u0631\u0645\u0632 \u0639\u0645\u0644\u0629 (34000 \u0644\u0627 34,000 \u062C.\u0633).",
    "5) \u0627\u0644\u0643\u0648\u062F/\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0627\u0646\u0642\u0644\u0647 \u062D\u0631\u0641\u064A\u0627\u064B \u0643\u0645\u0627 \u0647\u0648 \u062D\u062A\u0649 \u0644\u0648 \u0637\u0648\u064A\u0644\u0627\u064B\u061B \u0644\u0627 \u062A\u064F\u0639\u062F\u0651\u0644 \u0623\u0631\u0642\u0627\u0645\u0647.",
    '6) \u0627\u0644\u0648\u062D\u062F\u0629 \u0625\u0646 \u0630\u064F\u0643\u0631\u062A (\u0643\u064A\u0633\u060C \u0642\u0627\u0631\u0648\u0631\u0629\u060C \u0639\u0644\u0628\u0629\u060C \u0643\u0631\u062A\u0648\u0646\u0629\u060C \u0643\u064A\u0644\u0648) \u0648\u0625\u0644\u0627 "".',
    "7) \u0644\u0627 \u062A\u0643\u0631\u0631 \u0635\u0646\u0641\u0627\u064B \u0645\u0631\u062A\u064A\u0646 \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0631\u062F."
  ].join("\n");
  const parts = [{ text: hasText ? `\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0623\u0635\u0646\u0627\u0641:
${String(text2).slice(0, 12e3)}` : "\u0627\u0633\u062A\u062E\u0631\u062C \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0645\u0646 \u0647\u0630\u0647 \u0627\u0644\u0635\u0648\u0631." }];
  for (const img of imgs) {
    const [head, b64] = img.split(",");
    const mime = /data:([^;]+);/.exec(head)?.[1] || "image/jpeg";
    parts.push({ inlineData: { mimeType: mime, data: b64 } });
  }
  try {
    const result = await geminiGenerate({
      models: ["gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"],
      contents: [{ role: "user", parts }],
      systemInstruction: instruction,
      temperature: 0.1,
      maxTokens: 4e3,
      timeoutMs: 45e3
    });
    if (!result.text) {
      return res.status(502).json({
        error: "AI_FAILED",
        message: "\u062A\u0639\u0630\u0651\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0622\u0646. \u062C\u0631\u0651\u0628 \u0635\u0648\u0631\u0629 \u0623\u0648\u0636\u062D\u060C \u0623\u0648 \u0627\u0633\u062A\u062E\u062F\u0645 \u0645\u0644\u0641 CSV.",
        detail: result.error
      });
    }
    const raw = result.text.replace(/```json|```/g, "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    let parsed = null;
    try {
      parsed = start !== -1 && end > start ? JSON.parse(raw.slice(start, end + 1)) : null;
    } catch {
      parsed = null;
    }
    if (!parsed || !Array.isArray(parsed.items)) {
      return res.status(502).json({ error: "AI_BAD_SHAPE", message: "\u0644\u0645 \u0623\u0641\u0647\u0645 \u0627\u0644\u0642\u0627\u0626\u0645\u0629. \u062C\u0631\u0651\u0628 \u0635\u0648\u0631\u0629 \u0623\u0648\u0636\u062D \u0623\u0648 \u0627\u0644\u0635\u0642 \u0627\u0644\u0646\u0635." });
    }
    const items = parsed.items.filter((it) => it && typeof it.name === "string" && it.name.trim()).slice(0, 300).map((it) => ({
      name: String(it.name).trim().slice(0, 140),
      sku: String(it.sku || "").trim().slice(0, 60),
      barcode: String(it.barcode || "").replace(/\s/g, "").slice(0, 40),
      sellingPriceSdg: Math.max(0, Number(it.sellingPriceSdg) || 0),
      purchaseCost: Math.max(0, Number(it.purchaseCost) || 0),
      initialStock: Math.max(0, Number(it.initialStock) || 0),
      unit: String(it.unit || "").trim().slice(0, 20),
      category: String(it.category || "").trim().slice(0, 60)
    }));
    res.json({
      success: items.length > 0,
      items,
      message: items.length ? `\u0642\u064F\u0631\u0626 ${items.length} \u0635\u0646\u0641\u0627\u064B \u2014 \u0631\u0627\u062C\u0639 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0642\u0628\u0644 \u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F.` : "\u0644\u0645 \u0623\u062C\u062F \u0623\u0635\u0646\u0627\u0641\u0627\u064B \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631."
    });
  } catch (err) {
    console.error("[inventory] parse-list failed:", err);
    res.status(500).json({ error: "PARSE_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u062A\u062D\u0644\u064A\u0644. \u062C\u0631\u0651\u0628 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  }
});
apiRouter.post("/inventory/import-csv", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, items } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "\u0645\u0644\u0641 \u0623\u0648 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u0631\u0627\u062F \u0627\u0633\u062A\u064A\u0631\u0627\u062F\u0647\u0627 \u0641\u0627\u0631\u063A\u0629" });
  }
  const result = db.importProductsCsv({
    tenantId: authReq.tenantId,
    branchId: branchId || "",
    items,
    actorName: authReq.actorName
  });
  res.json(result);
});
apiRouter.get("/inventory/audits", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const audits = db.getInventoryAudits(authReq.tenantId, branchId);
  res.json({ success: true, audits });
});
apiRouter.get("/inventory/audits/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const audit = db.getInventoryAudit(authReq.tenantId, req.params.id);
  if (!audit) {
    return res.status(404).json({ error: "\u062C\u0644\u0633\u0629 \u0627\u0644\u062C\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  }
  res.json({ success: true, audit });
});
apiRouter.post("/inventory/audits", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, title, scope, categoryFilter, deviceInfo, notes } = req.body;
  if (!branchId) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0645\u0631\u0627\u062F \u062A\u062F\u0642\u064A\u0642 \u0645\u062E\u0632\u0648\u0646\u0647" });
  }
  const audit = db.createInventoryAudit({
    tenantId: authReq.tenantId,
    branchId,
    title: title || "\u062C\u0644\u0633\u0629 \u062C\u0631\u062F \u0630\u0643\u064A\u0629 \u0633\u0631\u064A\u0639\u0629",
    auditorId: authReq.actorId,
    auditorName: authReq.actorName,
    auditorRole: authReq.actorRole,
    scope,
    categoryFilter,
    deviceInfo,
    notes
  });
  res.status(201).json({ success: true, audit });
});
apiRouter.put("/inventory/audits/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const updated = db.updateInventoryAudit(authReq.tenantId, req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ error: "\u062C\u0644\u0633\u0629 \u0627\u0644\u062C\u0631\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  }
  res.json({ success: true, audit: updated });
});
apiRouter.post("/inventory/audits/:id/reconcile", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const result = db.reconcileInventoryAudit({
    tenantId: authReq.tenantId,
    auditId: req.params.id,
    actorName: authReq.actorName,
    actorId: authReq.actorId
  });
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  res.json({ success: true, audit: result.audit, adjustedCount: result.adjustedCount });
});
apiRouter.post("/inventory/audits/:id/cancel", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const result = db.cancelInventoryAudit(authReq.tenantId, req.params.id);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  res.json({ success: true });
});
apiRouter.get("/transfers", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const transfers = db.getSchema().branchTransfers.filter((t) => t.tenantId === authReq.tenantId);
  res.json({ transfers });
});
apiRouter.post("/transfers/request", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { sourceBranchId, targetBranchId, items, notes } = req.body;
  if (!sourceBranchId || !targetBranchId || !items || !items.length) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0641\u0631\u0639 \u0627\u0644\u0645\u0635\u062F\u0631 \u0648\u0641\u0631\u0639 \u0627\u0644\u0648\u062C\u0647\u0629 \u0648\u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629" });
  }
  if (sourceBranchId === targetBranchId) {
    return res.status(400).json({ error: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0644\u0646\u0641\u0633 \u0627\u0644\u0641\u0631\u0639" });
  }
  const sourceBranch = db.getSchema().branches.find((b) => b.id === sourceBranchId);
  const targetBranch = db.getSchema().branches.find((b) => b.id === targetBranchId);
  const transferNumber = `TRF-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(1e3 + Math.random() * 9e3)}`;
  const newTransfer = {
    id: newId("trf"),
    tenantId: authReq.tenantId,
    transferNumber,
    sourceBranchId,
    sourceBranchName: sourceBranch?.name || "\u0641\u0631\u0639 \u0627\u0644\u0645\u0635\u062F\u0631",
    targetBranchId,
    targetBranchName: targetBranch?.name || "\u0641\u0631\u0639 \u0627\u0644\u0648\u062C\u0647\u0629",
    status: "requested",
    items: items.map((i) => ({
      productId: i.productId,
      productName: i.productName || "\u0645\u0646\u062A\u062C",
      requestedQty: Number(i.requestedQty),
      dispatchedQty: 0,
      receivedQty: 0
    })),
    notes,
    createdBy: authReq.actorName,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().branchTransfers.unshift(newTransfer);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_TRANSFER_REQUEST",
    entity: "BranchTransfer",
    entityId: newTransfer.id,
    details: `\u0625\u0646\u0634\u0627\u0621 \u0637\u0644\u0628 \u062A\u062D\u0648\u064A\u0644 \u0628\u0636\u0627\u0639\u0629 ${transferNumber} \u0645\u0646 ${newTransfer.sourceBranchName} \u0625\u0644\u0649 ${newTransfer.targetBranchName}`
  });
  res.json({ success: true, transfer: newTransfer });
});
apiRouter.post("/transfers/:id/dispatch", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const transfer = db.getSchema().branchTransfers.find((t) => t.id === req.params.id && t.tenantId === authReq.tenantId);
  if (!transfer) return res.status(404).json({ error: "\u0637\u0644\u0628 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  if (transfer.status !== "requested") return res.status(400).json({ error: "\u062D\u0627\u0644\u0629 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0644\u0627 \u062A\u0633\u0645\u062D \u0628\u0627\u0644\u0625\u0631\u0633\u0627\u0644" });
  for (const item of transfer.items) {
    const qtyToDispatch = item.requestedQty;
    const currentStock = db.getProductStock(authReq.tenantId, transfer.sourceBranchId, item.productId);
    if (currentStock < qtyToDispatch) {
      return res.status(400).json({
        error: `\u0631\u0635\u064A\u062F \u0627\u0644\u0635\u0646\u0641 "${item.productName}" \u0641\u064A \u0641\u0631\u0639 \u0627\u0644\u0645\u0635\u062F\u0631 (${currentStock}) \u063A\u064A\u0631 \u0643\u0627\u0641\u064D \u0644\u062A\u062D\u0648\u064A\u0644 (${qtyToDispatch})`
      });
    }
  }
  for (const item of transfer.items) {
    item.dispatchedQty = item.requestedQty;
    db.adjustStock({
      tenantId: authReq.tenantId,
      branchId: transfer.sourceBranchId,
      productId: item.productId,
      delta: -item.dispatchedQty,
      type: "transfer_out",
      reason: `\u062A\u0631\u062D\u064A\u0644 \u0635\u0627\u062F\u0631 \u0625\u0644\u0649 ${transfer.targetBranchName} (\u0625\u0631\u0633\u0627\u0644\u064A\u0629 ${transfer.transferNumber})`,
      actorName: authReq.actorName,
      referenceId: transfer.id
    });
  }
  transfer.status = "dispatched";
  transfer.dispatchedBy = authReq.actorName;
  transfer.dispatchedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "DISPATCH_TRANSFER",
    entity: "BranchTransfer",
    entityId: transfer.id,
    details: `\u0625\u0631\u0633\u0627\u0644 \u0634\u062D\u0646\u0629 \u0628\u0636\u0627\u0639\u0629 ${transfer.transferNumber} \u0648\u062E\u0635\u0645\u0647\u0627 \u0645\u0646 \u0645\u062E\u0632\u0648\u0646 \u0627\u0644\u0645\u0635\u062F\u0631`
  });
  res.json({ success: true, transfer });
});
apiRouter.post("/transfers/:id/receive", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const transfer = db.getSchema().branchTransfers.find((t) => t.id === req.params.id && t.tenantId === authReq.tenantId);
  if (!transfer) return res.status(404).json({ error: "\u0637\u0644\u0628 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  if (transfer.status !== "dispatched") return res.status(400).json({ error: "\u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0644\u0645 \u064A\u062A\u0645 \u0625\u0631\u0633\u0627\u0644\u0647 \u0628\u0639\u062F \u0623\u0648 \u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645\u0647 \u0645\u0633\u0628\u0642\u0627\u064B" });
  const { receivedItems, receiverNotes } = req.body;
  let hasDiscrepancy = false;
  for (const item of transfer.items) {
    const received = receivedItems?.find((r) => r.productId === item.productId);
    const actualReceivedQty = received ? Number(received.receivedQty) : item.dispatchedQty;
    item.receivedQty = actualReceivedQty;
    if (actualReceivedQty !== item.dispatchedQty) {
      hasDiscrepancy = true;
      item.notes = `\u0641\u0627\u0631\u0642 \u0627\u0633\u062A\u0644\u0627\u0645: \u062A\u0645 \u0625\u0631\u0633\u0627\u0644 ${item.dispatchedQty} \u0648\u0627\u0633\u062A\u0644\u0645 \u0641\u0639\u0644\u064A\u0627\u064B ${actualReceivedQty}`;
    }
    db.adjustStock({
      tenantId: authReq.tenantId,
      branchId: transfer.targetBranchId,
      productId: item.productId,
      delta: actualReceivedQty,
      type: "transfer_in",
      reason: `\u062A\u0631\u062D\u064A\u0644 \u0648\u0627\u0631\u062F \u0645\u0646 ${transfer.sourceBranchName} (\u0625\u0631\u0633\u0627\u0644\u064A\u0629 ${transfer.transferNumber})`,
      actorName: authReq.actorName,
      referenceId: transfer.id
    });
  }
  transfer.status = hasDiscrepancy ? "discrepancy_reported" : "received";
  transfer.receivedBy = authReq.actorName;
  transfer.receivedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (receiverNotes) {
    transfer.notes = (transfer.notes ? transfer.notes + "\n" : "") + `\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645: ${receiverNotes}`;
  }
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: hasDiscrepancy ? "RECEIVE_TRANSFER_DISCREPANCY" : "RECEIVE_TRANSFER_COMPLETE",
    entity: "BranchTransfer",
    entityId: transfer.id,
    details: `\u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u0634\u062D\u0646\u0629 ${transfer.transferNumber} \u0645\u0639 \u062D\u0627\u0644\u0629: ${transfer.status}`
  });
  res.json({ success: true, transfer });
});
apiRouter.get("/pos/shifts/current", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const cashierId = req.query.cashierId || authReq.actorId;
  const branchId = req.query.branchId;
  const openShift = db.getSchema().cashierShifts.find((s) => {
    return s.tenantId === authReq.tenantId && s.status === "open" && (!cashierId || s.cashierId === cashierId);
  });
  res.json({ shift: openShift || null });
});
apiRouter.post("/pos/shifts/open", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, openingCashSdg, cashierId, cashierName } = req.body;
  if (!branchId) return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0627\u0644\u0641\u0631\u0639 \u0644\u0641\u062A\u062D \u0627\u0644\u0648\u0631\u062F\u064A\u0629" });
  const existing = db.getSchema().cashierShifts.find((s) => s.tenantId === authReq.tenantId && s.cashierId === (cashierId || authReq.actorId) && s.status === "open");
  if (existing) {
    return res.status(400).json({ error: "\u0644\u062F\u064A\u0643 \u0648\u0631\u062F\u064A\u0629 \u0645\u0641\u062A\u0648\u062D\u0629 \u0628\u0627\u0644\u0641\u0639\u0644\u060C \u064A\u0631\u062C\u0649 \u0625\u063A\u0644\u0627\u0642\u0647\u0627 \u0623\u0648\u0644\u0627\u064B", shift: existing });
  }
  const branch = db.getSchema().branches.find((b) => b.id === branchId);
  const newShift = {
    id: newId("shift"),
    tenantId: authReq.tenantId,
    branchId,
    branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    cashierId: cashierId || authReq.actorId,
    cashierName: cashierName || authReq.actorName,
    openedAt: (/* @__PURE__ */ new Date()).toISOString(),
    openingCashSdg: Number(openingCashSdg) || 0,
    expectedCashSdg: Number(openingCashSdg) || 0,
    totalSalesSdg: 0,
    totalCashSalesSdg: 0,
    totalBankakSalesSdg: 0,
    totalCardSalesSdg: 0,
    salesCount: 0,
    refundsCount: 0,
    refundsTotalSdg: 0,
    status: "open"
  };
  db.getSchema().cashierShifts.unshift(newShift);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "OPEN_SHIFT",
    entity: "CashierShift",
    entityId: newShift.id,
    details: `\u0627\u0641\u062A\u062A\u0627\u062D \u0648\u0631\u062F\u064A\u0629 \u062C\u062F\u064A\u062F\u0629 \u0628\u0631\u0635\u064A\u062F \u0623\u0648\u0644\u064A: ${openingCashSdg || 0} \u062C.\u0633`
  });
  res.json({ success: true, shift: newShift });
});
apiRouter.post("/pos/shifts/close", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { shiftId, actualCashSdg, closeNotes } = req.body;
  const shift = db.getSchema().cashierShifts.find((s) => s.id === shiftId && s.tenantId === authReq.tenantId);
  if (!shift) return res.status(404).json({ error: "\u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  if (shift.status !== "open") return res.status(400).json({ error: "\u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0645\u063A\u0644\u0642\u0629 \u0645\u0633\u0628\u0642\u0627\u064B" });
  const counted = Number(actualCashSdg);
  const diff = counted - shift.expectedCashSdg;
  shift.status = "closed";
  shift.closedAt = (/* @__PURE__ */ new Date()).toISOString();
  shift.actualCashSdg = counted;
  shift.differenceSdg = diff;
  shift.closeNotes = closeNotes;
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CLOSE_SHIFT",
    entity: "CashierShift",
    entityId: shift.id,
    details: `\u0625\u063A\u0644\u0627\u0642 \u0627\u0644\u0648\u0631\u062F\u064A\u0629 - \u0627\u0644\u0646\u0642\u062F \u0627\u0644\u0645\u062A\u0648\u0642\u0639: ${shift.expectedCashSdg} \u062C.\u0633 | \u0627\u0644\u0641\u0639\u0644\u064A: ${counted} \u062C.\u0633 | \u0627\u0644\u0641\u0627\u0631\u0642: ${diff} \u062C.\u0633`
  });
  res.json({ success: true, shift });
});
apiRouter.post("/pos/shifts/:id/review", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const shift = db.getSchema().cashierShifts.find((s) => s.id === req.params.id && s.tenantId === authReq.tenantId);
  if (!shift) return res.status(404).json({ error: "\u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const { reviewNotes } = req.body;
  shift.status = "reviewed";
  shift.supervisorReviewedBy = authReq.actorName;
  shift.supervisorReviewNotes = reviewNotes || "\u062A\u0645 \u0627\u0644\u062A\u062F\u0642\u064A\u0642 \u0648\u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629";
  shift.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "REVIEW_SHIFT",
    entity: "CashierShift",
    entityId: shift.id,
    details: `\u062A\u062F\u0642\u064A\u0642 \u0648\u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0645\u0646 \u0642\u0628\u0644 \u0627\u0644\u0645\u0634\u0631\u0641: ${authReq.actorName}`
  });
  res.json({ success: true, shift });
});
apiRouter.get("/pos/shifts", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const shifts = db.getSchema().cashierShifts.filter((s) => s.tenantId === authReq.tenantId);
  res.json({ shifts });
});
apiRouter.post("/pos/sales", merchantAuthMiddleware, async (req, res) => {
  const authReq = req;
  try {
    await withTenantPosLock(authReq.tenantId, async () => {
      await db.refresh();
      const {
        id,
        branchId,
        shiftId,
        customerName,
        customerPhone,
        customerId,
        items,
        paymentMethod,
        splitDetails,
        paymentReference,
        discountTotalSdg
      } = req.body;
      if (!branchId || !Array.isArray(items) || !items.length) {
        return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 (\u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u0641\u0631\u0639 \u0648\u0627\u0644\u0623\u0635\u0646\u0627\u0641)" });
      }
      if (id) {
        const requestedSaleId = String(id);
        const existing = db.getSchema().sales.find((s) => s.id === requestedSaleId);
        if (existing?.tenantId === authReq.tenantId) {
          return res.json({ success: true, sale: existing, isDuplicate: true });
        }
        if (existing) {
          return res.status(409).json({ error: "SALE_ID_CONFLICT", message: "\u0645\u0639\u0631\u0651\u0641 \u0639\u0645\u0644\u064A\u0629 \u0627\u0644\u0628\u064A\u0639 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0633\u0628\u0642\u0627\u064B. \u0644\u0645 \u064A\u062A\u0645 \u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0639." });
        }
      }
      const branch = db.getSchema().branches.find((b) => b.id === branchId && b.tenantId === authReq.tenantId);
      if (!branch) return res.status(400).json({ error: "\u0627\u0644\u0641\u0631\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
      const tenant = db.getTenant(authReq.tenantId);
      const perms = actorPerms(authReq);
      const maxDiscountPct = maxDiscountPctForActor(tenant?.settings?.defaultMaxDiscountPct, authReq);
      const settings = {
        vatEnabled: tenant?.settings?.vatEnabled ?? true,
        defaultVatPct: Number(tenant?.settings?.defaultVatPct ?? 15),
        pricesIncludeVat: tenant?.settings?.pricesIncludeVat ?? false
      };
      const productMap = /* @__PURE__ */ new Map();
      const normalizedItems = [];
      const requiredStock = /* @__PURE__ */ new Map();
      for (const item of items) {
        const product = db.getSchema().products.find((p) => p.id === item.productId && p.tenantId === authReq.tenantId);
        if (!product) return res.status(400).json({ error: `\u0627\u0644\u0635\u0646\u0641 ${item.productId} \u0644\u0627 \u064A\u062A\u0628\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631.` });
        if (product.isActive === false) return res.status(409).json({ error: `\u0627\u0644\u0635\u0646\u0641 \xAB${product.name}\xBB \u0623\u064F\u0632\u064A\u0644 \u0645\u0646 \u0627\u0644\u0645\u062A\u062C\u0631.` });
        productMap.set(product.id, product);
        const unitPrice = Number(item.unitPriceSdg ?? product.sellingPriceSdg ?? 0);
        if (!Number.isFinite(unitPrice) || unitPrice < 0) return res.status(400).json({ error: `\u0633\u0639\u0631 \u0627\u0644\u0635\u0646\u0641 \xAB${product.name}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.` });
        if (Math.abs(unitPrice - Number(product.sellingPriceSdg || 0)) > 5e-3 && !perms.editPrices) {
          return res.status(403).json({ error: "PRICE_OVERRIDE_FORBIDDEN", message: `\u062A\u0639\u062F\u064A\u0644 \u0633\u0639\u0631 \xAB${product.name}\xBB \u064A\u062A\u0637\u0644\u0628 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0623\u0633\u0639\u0627\u0631.` });
        }
        const lineDiscount = Number(item.discountSdg ?? 0);
        const normalized = {
          productId: product.id,
          productName: product.name,
          unit: product.unit || item.unit || "\u062D\u0628\u0629",
          quantity: Number(item.quantity),
          unitPriceSdg: unitPrice,
          discountSdg: lineDiscount,
          isTaxExempt: Boolean(product.isTaxExempt),
          taxRate: Number(product.customTaxRate ?? settings.defaultVatPct),
          notes: item.notes || void 0,
          costPerUnitSdg: product.purchaseCost || 0
        };
        const err = validateInvoiceLine(normalized);
        if (err) return res.status(400).json({ error: `${product.name}: ${err}` });
        normalizedItems.push(normalized);
        if (tracksStock(product)) {
          requiredStock.set(product.id, round2((requiredStock.get(product.id) || 0) + Number(item.quantity)));
        }
      }
      if (shiftId) {
        const shiftCheck = db.getSchema().cashierShifts.find((s) => s.id === shiftId && s.tenantId === authReq.tenantId);
        if (!shiftCheck) return res.status(400).json({ error: "\u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0644\u0627 \u062A\u062A\u0628\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
        if (shiftCheck.branchId !== branchId) return res.status(400).json({ error: "\u0627\u0644\u0648\u0631\u062F\u064A\u0629 \u0644\u0627 \u062A\u062A\u0628\u0639 \u0646\u0641\u0633 \u0627\u0644\u0641\u0631\u0639." });
      }
      if (customerId) {
        const custCheck = db.getSchema().customers.find((c) => c.id === customerId && c.tenantId === authReq.tenantId);
        if (!custCheck) return res.status(400).json({ error: "\u0627\u0644\u0639\u0645\u064A\u0644 \u0644\u0627 \u064A\u062A\u0628\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
      }
      const allowNegative = Boolean(tenant?.settings?.allowNegativeStock) || perms.overrideStock && req.body.overrideStock === true;
      if (!allowNegative) {
        for (const [productId, qty] of requiredStock) {
          const available = db.getProductStock(authReq.tenantId, branchId, productId);
          if (available < qty) {
            const p = productMap.get(productId);
            return res.status(409).json({ error: "INSUFFICIENT_STOCK", message: `\u0627\u0644\u0631\u0635\u064A\u062F \u063A\u064A\u0631 \u0643\u0627\u0641\u064D \u0644\u0644\u0635\u0646\u0641 \xAB${p?.name || productId}\xBB (\u0627\u0644\u0645\u062A\u0627\u062D ${available}\u060C \u0627\u0644\u0645\u0637\u0644\u0648\u0628 ${qty}).` });
          }
        }
      }
      const totals = computeInvoiceTotals(normalizedItems, settings, Number(discountTotalSdg) || 0);
      const discountViolation = discountPolicyViolation(totals.lines, maxDiscountPct, perms.editPrices);
      if (discountViolation) {
        return res.status(403).json({
          error: "DISCOUNT_LIMIT_EXCEEDED",
          message: `\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062E\u0635\u0645 \u0639\u0644\u0649 \xAB${discountViolation}\xBB \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D (${maxDiscountPct}%).`
        });
      }
      const processedItems = totals.lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        unit: l.unit,
        quantity: l.quantity,
        unitPriceSdg: l.unitPriceSdg,
        discountSdg: l.discountSdg,
        totalSdg: l.netSdg,
        paidSdg: l.totalSdg,
        invoiceDiscountShareSdg: l.invoiceDiscountShareSdg,
        costPerUnitSdg: l.costPerUnitSdg || 0,
        notes: l.notes,
        isTaxExempt: l.isTaxExempt,
        taxRate: l.taxRate,
        taxAmountSdg: l.taxAmountSdg
      }));
      const invoiceNumber = await nextSalesInvoiceNumber(authReq.tenantId);
      let linkedCustomerId = customerId || void 0;
      if (!linkedCustomerId && customerPhone && String(customerPhone).trim().length >= 7) {
        const foundCust = db.getCustomers(authReq.tenantId).find((c) => c.phone.trim() === String(customerPhone).trim());
        if (foundCust) linkedCustomerId = foundCust.id;
      }
      let earnedPoints = 0;
      let updatedCustomer = null;
      if (linkedCustomerId) {
        const loyaltyRes = db.recordCustomerSale(authReq.tenantId, linkedCustomerId, totals.grandTotalSdg);
        if (loyaltyRes) {
          earnedPoints = loyaltyRes.earnedPoints;
          updatedCustomer = loyaltyRes.cust;
        }
      }
      const sale = {
        id: id || newId("sale"),
        tenantId: authReq.tenantId,
        branchId,
        branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
        shiftId: shiftId || "",
        invoiceNumber,
        customerId: linkedCustomerId,
        customerName: customerName || (updatedCustomer ? updatedCustomer.name : "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A"),
        customerPhone: customerPhone || (updatedCustomer ? updatedCustomer.phone : ""),
        items: processedItems,
        subtotalSdg: totals.subtotalSdg,
        discountTotalSdg: totals.discountTotalSdg,
        taxTotalSdg: totals.taxTotalSdg,
        grandTotalSdg: totals.grandTotalSdg,
        paymentMethod: paymentMethod || "cash",
        splitDetails,
        multiCurrency: req.body.multiCurrency || void 0,
        paymentReference,
        /*
         * صورة إشعار التحويل البنكي (اختيارية): تُحفظ مع البيع كمستند.
         * تُرفع أولاً عبر /pos/upload-slip فتصبح ملفاً خاصاً برقم، وهنا
         * نخزّن رابطه فقط — لا الصورة نفسها داخل صف البيع.
         */
        paymentSlipUrl: typeof req.body.paymentSlipUrl === "string" ? req.body.paymentSlipUrl : void 0,
        status: "completed",
        cashierId: authReq.actorId,
        cashierName: authReq.actorName,
        isOfflineCreated: false,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      for (const [productId, qty] of requiredStock) {
        const adj = db.adjustStock({
          tenantId: authReq.tenantId,
          branchId,
          productId,
          delta: -qty,
          type: "sale_deduction",
          reason: `\u0628\u064A\u0639 \u0645\u0628\u0627\u0634\u0631 \u0641\u064A \u0627\u0644\u0643\u0627\u0634\u064A\u0631 (${invoiceNumber})`,
          actorName: authReq.actorName,
          referenceId: sale.id,
          allowNegative
        });
        if (!adj.success) {
          await db.refresh();
          return res.status(409).json({ error: adj.error || "\u062A\u0639\u0630\u0631 \u062E\u0635\u0645 \u0627\u0644\u0645\u062E\u0632\u0648\u0646." });
        }
      }
      db.getSchema().sales.unshift(sale);
      const itemsWithNotes = processedItems.filter((it) => it.notes && it.notes.trim().length > 0);
      if (itemsWithNotes.length > 0 || req.body.isQuickOrder || req.body.orderType) {
        const kTicket = {
          id: newId("kds"),
          saleId: sale.id,
          invoiceNumber: sale.invoiceNumber,
          tenantId: authReq.tenantId,
          branchId,
          branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
          customerName: sale.customerName,
          orderType: req.body.orderType || (itemsWithNotes.length > 0 ? "quick_order" : "takeaway"),
          items: (itemsWithNotes.length > 0 ? itemsWithNotes : processedItems).map((it, idx) => ({
            id: newId(`kds_it_${idx}`),
            productId: it.productId,
            productName: it.productName,
            quantity: it.quantity,
            unit: it.unit,
            notes: it.notes || "\u0637\u0644\u0628 \u0633\u0631\u064A\u0639",
            status: "pending"
          })),
          status: "pending",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        db.createKitchenTicket(kTicket);
      }
      if (shiftId) {
        const shift = db.getSchema().cashierShifts.find((s) => s.id === shiftId && s.tenantId === authReq.tenantId);
        if (shift && shift.status === "open") {
          shift.salesCount += 1;
          shift.totalSalesSdg = round2(shift.totalSalesSdg + totals.grandTotalSdg);
          if (paymentMethod === "cash") {
            shift.totalCashSalesSdg = round2(shift.totalCashSalesSdg + totals.grandTotalSdg);
            shift.expectedCashSdg = round2(shift.expectedCashSdg + totals.grandTotalSdg);
          } else if (paymentMethod === "bankak") {
            shift.totalBankakSalesSdg = round2(shift.totalBankakSalesSdg + totals.grandTotalSdg);
          } else if (paymentMethod === "syberpay" || paymentMethod === "fawry") {
            shift.totalCardSalesSdg = round2(shift.totalCardSalesSdg + totals.grandTotalSdg);
          } else if (paymentMethod === "split" && splitDetails) {
            shift.totalCashSalesSdg = round2(shift.totalCashSalesSdg + (splitDetails.cashAmountSdg || 0));
            shift.expectedCashSdg = round2(shift.expectedCashSdg + (splitDetails.cashAmountSdg || 0));
            shift.totalBankakSalesSdg = round2(shift.totalBankakSalesSdg + (splitDetails.bankakAmountSdg || 0));
            shift.totalCardSalesSdg = round2(shift.totalCardSalesSdg + (splitDetails.cardAmountSdg || 0) + (splitDetails.fawryAmountSdg || 0));
          }
        }
      }
      db.commit();
      await db.flush({ lock: false });
      if (process.env.NODE_ENV !== "test") notifyLowStock(authReq.tenantId, { branchId }).catch(() => {
      });
      res.json({ success: true, sale, earnedPoints, customer: updatedCustomer });
    });
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: "DB_WRITE_FAILED", message: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629." });
  }
});
apiRouter.get("/pos/sales", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const sales = db.getSchema().sales.filter((s) => s.tenantId === authReq.tenantId && (!branchId || s.branchId === branchId));
  res.json({ sales });
});
apiRouter.post("/pos/sales/:id/refund", merchantAuthMiddleware, async (req, res) => {
  const authReq = req;
  try {
    await withTenantPosLock(authReq.tenantId, async () => {
      await db.refresh();
      const sale = db.getSchema().sales.find((s) => s.id === req.params.id && s.tenantId === authReq.tenantId);
      if (!sale) return res.status(404).json({ error: "\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
      const perms = actorPerms(authReq);
      if (!perms.processReturns) return res.status(403).json({ error: "REFUND_FORBIDDEN", message: "\u0627\u0644\u0625\u0631\u062C\u0627\u0639 \u064A\u062A\u0637\u0644\u0628 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0631\u062C\u0627\u0639 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631." });
      const { reason, returnItems } = req.body;
      const refundRequestId = req.body.refundRequestId || req.body.requestId;
      if (refundRequestId) {
        const dup = db.getSchema().returns.find((r) => r.tenantId === authReq.tenantId && r.saleId === sale.id && (r.refundRequestId || r.requestId) === String(refundRequestId));
        if (dup) return res.json({ success: true, returnRecord: dup, sale, isDuplicate: true });
      }
      if (sale.status === "refunded") return res.status(409).json({ error: "ALREADY_REFUNDED", message: "\u062A\u0645 \u0625\u0631\u062C\u0627\u0639 \u0647\u0630\u0647 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 \u0645\u0633\u0628\u0642\u0627\u064B" });
      const existingReturns = db.getSchema().returns.filter((r) => r.saleId === sale.id && r.tenantId === authReq.tenantId);
      const prevMap = previouslyReturnedMap(existingReturns);
      const requested = {};
      if (Array.isArray(returnItems) && returnItems.length > 0) {
        for (const ri of returnItems) {
          const q2 = Number(ri.quantity);
          if (q2 === 0) continue;
          if (!Number.isFinite(q2) || q2 < 0) return res.status(400).json({ error: "\u0643\u0645\u064A\u0629 \u0627\u0644\u0625\u0631\u062C\u0627\u0639 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0645\u0648\u062C\u0628\u0627\u064B." });
          requested[ri.productId] = round2((requested[ri.productId] || 0) + q2);
        }
      } else {
        const originalByProduct = {};
        for (const it of sale.items) originalByProduct[it.productId] = round2((originalByProduct[it.productId] || 0) + Number(it.quantity || 0));
        for (const [pid, qty] of Object.entries(originalByProduct)) {
          const remaining = round2(qty - (prevMap[pid]?.quantity || 0));
          if (remaining > 0) requested[pid] = remaining;
        }
      }
      const hasPaid = sale.items.every((i) => typeof i.paidSdg === "number");
      const refundable = hasPaid ? sale.items.map((i) => ({ productId: i.productId, productName: i.productName, quantity: i.quantity, totalSdg: i.paidSdg, taxAmountSdg: i.taxAmountSdg || 0 })) : legacyRefundableLines(sale);
      const availableByProduct = /* @__PURE__ */ new Map();
      for (const l of refundable) availableByProduct.set(l.productId, round2((availableByProduct.get(l.productId) || 0) + l.quantity));
      for (const [pid, q2] of Object.entries(requested)) {
        const avail = round2((availableByProduct.get(pid) || 0) - (prevMap[pid]?.quantity || 0));
        if (!availableByProduct.has(pid)) return res.status(400).json({ error: `\u0627\u0644\u0635\u0646\u0641 ${pid} \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.` });
        if (q2 > avail + 1e-9) return res.status(400).json({ error: "RETURN_QTY_EXCEEDED", message: `\u0643\u0645\u064A\u0629 \u0627\u0644\u0625\u0631\u062C\u0627\u0639 \u0644\u0644\u0635\u0646\u0641 ${pid} \u062A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0645\u062A\u0628\u0642\u064A (${avail}).` });
      }
      const allocation = allocateRefund(refundable, prevMap, requested, sale.grandTotalSdg, sale.refundedAmountSdg || 0);
      if (allocation.lines.length === 0 || allocation.totalRefundSdg <= 0) {
        return res.status(400).json({ error: "\u0644\u0645 \u064A\u062A\u0645 \u062A\u062D\u062F\u064A\u062F \u0623\u064A \u0623\u0635\u0646\u0627\u0641 \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u0625\u0631\u062C\u0627\u0639 \u0623\u0648 \u0627\u0644\u0643\u0645\u064A\u0627\u062A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" });
      }
      const creditNoteNumber = await nextCreditNoteNumber(authReq.tenantId);
      for (const retItem of allocation.lines) {
        const product = db.getSchema().products.find((p) => p.id === retItem.productId && p.tenantId === authReq.tenantId);
        if (!tracksStock(product)) continue;
        db.adjustStock({
          tenantId: authReq.tenantId,
          branchId: sale.branchId,
          productId: retItem.productId,
          delta: retItem.quantity,
          type: "return_refund",
          reason: `\u0625\u0631\u062C\u0627\u0639 \u0628\u0645\u0648\u062C\u0628 \u0625\u0634\u0639\u0627\u0631 \u062F\u0627\u0626\u0646 (${creditNoteNumber}) \u0644\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (${sale.invoiceNumber}): ${reason || "\u0637\u0644\u0628 \u0627\u0644\u0632\u0628\u0648\u0646"}`,
          actorName: authReq.actorName,
          referenceId: sale.id
        });
      }
      sale.refundedAmountSdg = round2((sale.refundedAmountSdg || 0) + allocation.totalRefundSdg);
      const returnedNow = {};
      for (const l of allocation.lines) returnedNow[l.productId] = round2((returnedNow[l.productId] || 0) + l.quantity);
      let isFullyRefunded = true;
      for (const l of refundable) {
        const totalReturned = (prevMap[l.productId]?.quantity || 0) + (returnedNow[l.productId] || 0);
        if (totalReturned < l.quantity - 1e-9) {
          isFullyRefunded = false;
          break;
        }
      }
      sale.status = isFullyRefunded ? "refunded" : "partially_refunded";
      const returnRec = {
        id: newId("ret"),
        tenantId: authReq.tenantId,
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        creditNoteNumber,
        branchId: sale.branchId,
        cashierId: authReq.actorId,
        cashierName: authReq.actorName,
        items: allocation.lines,
        totalRefundSdg: allocation.totalRefundSdg,
        taxRefundSdg: allocation.taxRefundSdg,
        refundRequestId: refundRequestId ? String(refundRequestId) : void 0,
        requestId: refundRequestId ? String(refundRequestId) : void 0,
        reason: reason || "\u0625\u0631\u062C\u0627\u0639 \u0623\u0635\u0646\u0627\u0641 \u0645\u0639 \u0625\u0635\u062F\u0627\u0631 \u0625\u0634\u0639\u0627\u0631 \u062F\u0627\u0626\u0646",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.getSchema().returns.unshift(returnRec);
      if (sale.shiftId) {
        const shift = db.getSchema().cashierShifts.find((s) => s.id === sale.shiftId && s.tenantId === authReq.tenantId);
        if (shift && shift.status === "open") {
          shift.refundsCount += 1;
          shift.refundsTotalSdg = round2(shift.refundsTotalSdg + allocation.totalRefundSdg);
          if (sale.paymentMethod === "cash") shift.expectedCashSdg = round2(Math.max(0, shift.expectedCashSdg - allocation.totalRefundSdg));
        }
      }
      db.commit();
      await db.flush({ lock: false });
      db.logAudit({
        tenantId: authReq.tenantId,
        actorId: authReq.actorId,
        actorName: authReq.actorName,
        action: "REFUND_INVOICE",
        entity: "Sale",
        entityId: sale.id,
        details: `\u0625\u0631\u062C\u0627\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 (${sale.invoiceNumber}) \u0648\u0625\u0634\u0639\u0627\u0631 \u062F\u0627\u0626\u0646 (${creditNoteNumber}) \u0628\u0642\u064A\u0645\u0629 ${allocation.totalRefundSdg.toLocaleString()} \u062C.\u0633 (\u0636\u0631\u064A\u0628\u0629 ${allocation.taxRefundSdg.toLocaleString()}). \u0627\u0644\u062D\u0627\u0644\u0629: ${isFullyRefunded ? "\u0645\u0631\u062A\u062C\u0639 \u0628\u0627\u0644\u0643\u0627\u0645\u0644" : "\u0645\u0631\u062A\u062C\u0639 \u062C\u0632\u0626\u064A"}. \u0627\u0644\u0633\u0628\u0628: ${reason}`
      });
      res.json({ success: true, returnRecord: returnRec, sale });
    });
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: "DB_WRITE_FAILED", message: err?.message || "\u062A\u0639\u0630\u0631 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0625\u0631\u062C\u0627\u0639." });
  }
});
apiRouter.get("/pos/returns", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const returns = db.getSchema().returns.filter((r) => r.tenantId === authReq.tenantId && (!branchId || r.branchId === branchId));
  res.json({ returns });
});
apiRouter.get("/pos/customers", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const search = req.query.search || req.query.q || void 0;
  const customers = db.getCustomers(authReq.tenantId, search);
  res.json({ customers });
});
apiRouter.post("/pos/customers", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { name, phone, email, city, address, taxNumber, notes } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0637\u0644\u0648\u0628" });
  }
  if (!phone || !phone.trim()) {
    return res.status(400).json({ error: "\u0631\u0642\u0645 \u0647\u0627\u062A\u0641 \u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0637\u0644\u0648\u0628" });
  }
  const existing = db.getCustomers(authReq.tenantId).find((c) => c.phone.trim() === phone.trim());
  if (existing) {
    return res.status(409).json({ error: "\u064A\u0648\u062C\u062F \u0639\u0645\u064A\u0644 \u0645\u0633\u062C\u0644 \u0645\u0633\u0628\u0642\u0627\u064B \u0628\u0646\u0641\u0633 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641", customer: existing });
  }
  const customer = {
    id: newId("cust"),
    tenantId: authReq.tenantId,
    name: name.trim(),
    phone: phone.trim(),
    email: email?.trim() || void 0,
    city: city?.trim() || void 0,
    address: address?.trim() || void 0,
    taxNumber: taxNumber?.trim() || void 0,
    loyaltyPoints: 0,
    totalPurchasesSdg: 0,
    invoicesCount: 0,
    notes: notes?.trim() || void 0,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.addCustomer(customer);
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_CUSTOMER",
    entity: "Customer",
    entityId: customer.id,
    details: `\u062A\u0633\u062C\u064A\u0644 \u0639\u0645\u064A\u0644 \u062C\u062F\u064A\u062F: ${customer.name} (\u0647\u0627\u062A\u0641: ${customer.phone})`
  });
  res.json({ success: true, customer });
});
apiRouter.put("/pos/customers/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const { name, phone, email, city, address, taxNumber, notes, loyaltyPoints } = req.body;
  const updated = db.updateCustomer(authReq.tenantId, id, {
    ...name !== void 0 && { name: name.trim() },
    ...phone !== void 0 && { phone: phone.trim() },
    ...email !== void 0 && { email: email.trim() || void 0 },
    ...city !== void 0 && { city: city.trim() || void 0 },
    ...address !== void 0 && { address: address.trim() || void 0 },
    ...taxNumber !== void 0 && { taxNumber: taxNumber.trim() || void 0 },
    ...notes !== void 0 && { notes: notes.trim() || void 0 },
    ...loyaltyPoints !== void 0 && { loyaltyPoints: Number(loyaltyPoints) }
  });
  if (!updated) {
    return res.status(404).json({ error: "\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  res.json({ success: true, customer: updated });
});
apiRouter.get("/pos/customers/:id/history", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const customer = db.getCustomer(authReq.tenantId, id);
  if (!customer) {
    return res.status(404).json({ error: "\u0627\u0644\u0639\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  const sales = db.getSchema().sales.filter(
    (s) => s.tenantId === authReq.tenantId && (s.customerId === id || customer.phone && s.customerPhone === customer.phone)
  ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const totalSpent = sales.reduce((acc, s) => acc + (s.grandTotalSdg || 0), 0);
  const avgBasket = sales.length > 0 ? Math.round(totalSpent / sales.length) : 0;
  res.json({
    customer,
    sales,
    summary: {
      totalInvoices: sales.length,
      totalSpentSdg: totalSpent,
      averageInvoiceSdg: avgBasket,
      loyaltyPoints: customer.loyaltyPoints || 0,
      lastPurchaseAt: customer.lastPurchaseAt || sales[0]?.createdAt
    }
  });
});
apiRouter.post("/sync/batch", merchantAuthMiddleware, async (req, res) => {
  const authReq = req;
  const { sales } = req.body;
  if (!sales || !Array.isArray(sales)) return res.status(400).json({ error: "\u062A\u0646\u0633\u064A\u0642 \u0627\u0644\u062D\u0632\u0645\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D" });
  const syncedIds = [];
  const renumbered = [];
  const errors = [];
  const mismatches = [];
  try {
    await withTenantPosLock(authReq.tenantId, async () => {
      await db.refresh();
      const tenant = db.getTenant(authReq.tenantId);
      const settings = {
        vatEnabled: tenant?.settings?.vatEnabled ?? true,
        defaultVatPct: Number(tenant?.settings?.defaultVatPct ?? 15),
        pricesIncludeVat: tenant?.settings?.pricesIncludeVat ?? false
      };
      const perms = actorPerms(authReq);
      const maxDiscountPct = maxDiscountPctForActor(tenant?.settings?.defaultMaxDiscountPct, authReq);
      for (const saleData of sales) {
        try {
          const saleId = String(saleData.id ?? "").trim();
          if (!saleId) throw new Error("\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.");
          const existing = db.getSchema().sales.find((s) => s.id === saleId);
          if (existing?.tenantId === authReq.tenantId) {
            syncedIds.push(saleId);
            continue;
          }
          if (existing) throw new Error("SALE_ID_CONFLICT: \u0645\u0639\u0631\u0651\u0641 \u0639\u0645\u0644\u064A\u0629 \u0627\u0644\u0628\u064A\u0639 \u0645\u0633\u062A\u062E\u062F\u0645 \u0641\u064A \u0645\u062A\u062C\u0631 \u0622\u062E\u0631.");
          const syncBranch = db.getSchema().branches.find((b) => b.id === saleData.branchId && b.tenantId === authReq.tenantId);
          if (!syncBranch) throw new Error(`\u0627\u0644\u0641\u0631\u0639 ${saleData.branchId} \u0644\u0627 \u064A\u062A\u0628\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631`);
          if (!Array.isArray(saleData.items) || !saleData.items.length) throw new Error("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u062F\u0648\u0646 \u0628\u0646\u0648\u062F");
          const normalizedItems = [];
          for (const it of saleData.items) {
            const prod = db.getSchema().products.find((p) => p.id === it.productId && p.tenantId === authReq.tenantId);
            if (!prod) throw new Error(`\u0627\u0644\u0635\u0646\u0641 ${it.productId} \u0644\u0627 \u064A\u062A\u0628\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631`);
            const unitPriceSdg = Number(it.unitPriceSdg ?? prod.sellingPriceSdg ?? 0);
            if (!Number.isFinite(unitPriceSdg) || unitPriceSdg < 0) {
              throw new Error(`\u0633\u0639\u0631 \xAB${prod.name}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.`);
            }
            if (Math.abs(unitPriceSdg - Number(prod.sellingPriceSdg || 0)) > 5e-3 && !perms.editPrices) {
              throw new Error(`PRICE_OVERRIDE_FORBIDDEN: \u0633\u0639\u0631 \xAB${prod.name}\xBB \u0641\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u0648\u0646 \u0627\u062A\u0635\u0627\u0644 \u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u062D\u0627\u0644\u064A. \u0627\u0637\u0644\u0628 \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u062A\u062C\u0631 \u0642\u0628\u0644 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629.`);
            }
            const line = {
              productId: prod.id,
              productName: prod.name,
              unit: prod.unit || it.unit || "\u062D\u0628\u0629",
              quantity: Number(it.quantity),
              unitPriceSdg,
              discountSdg: Number(it.discountSdg ?? 0),
              isTaxExempt: Boolean(prod.isTaxExempt),
              taxRate: Number(prod.customTaxRate ?? settings.defaultVatPct),
              notes: it.notes || void 0,
              costPerUnitSdg: prod.purchaseCost || 0
            };
            const err = validateInvoiceLine(line);
            if (err) throw new Error(`${prod.name}: ${err}`);
            normalizedItems.push(line);
          }
          const totals = computeInvoiceTotals(normalizedItems, settings, Number(saleData.discountTotalSdg) || 0);
          const discountViolation = discountPolicyViolation(totals.lines, maxDiscountPct, perms.editPrices);
          if (discountViolation) {
            throw new Error(`DISCOUNT_LIMIT_EXCEEDED: \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062E\u0635\u0645 \u0639\u0644\u0649 \xAB${discountViolation}\xBB \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D (${maxDiscountPct}%).`);
          }
          const printedGrand = Number(saleData.grandTotalSdg);
          const mismatch = Number.isFinite(printedGrand) && Math.abs(printedGrand - totals.grandTotalSdg) > 0.01 ? { printedGrandTotalSdg: round2(printedGrand), serverGrandTotalSdg: totals.grandTotalSdg } : void 0;
          const invoiceNumber = await nextSalesInvoiceNumber(authReq.tenantId);
          const items = totals.lines.map((l) => ({
            productId: l.productId,
            productName: l.productName,
            unit: l.unit,
            quantity: l.quantity,
            unitPriceSdg: l.unitPriceSdg,
            discountSdg: l.discountSdg,
            totalSdg: l.netSdg,
            paidSdg: l.totalSdg,
            invoiceDiscountShareSdg: l.invoiceDiscountShareSdg,
            costPerUnitSdg: l.costPerUnitSdg || 0,
            notes: l.notes,
            isTaxExempt: l.isTaxExempt,
            taxRate: l.taxRate,
            taxAmountSdg: l.taxAmountSdg
          }));
          let linkedCustomerId = saleData.customerId || void 0;
          if (linkedCustomerId) {
            const c = db.getSchema().customers.find((c2) => c2.id === linkedCustomerId && c2.tenantId === authReq.tenantId);
            if (!c) linkedCustomerId = void 0;
          }
          if (linkedCustomerId) db.recordCustomerSale(authReq.tenantId, linkedCustomerId, totals.grandTotalSdg);
          const newSale = {
            id: saleId,
            tenantId: authReq.tenantId,
            branchId: saleData.branchId,
            branchName: syncBranch.name,
            shiftId: saleData.shiftId || "",
            invoiceNumber,
            offlineInvoiceNumber: saleData.invoiceNumber ? String(saleData.invoiceNumber) : void 0,
            customerId: linkedCustomerId,
            customerName: saleData.customerName || "\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064A",
            customerPhone: saleData.customerPhone || "",
            items,
            subtotalSdg: totals.subtotalSdg,
            discountTotalSdg: totals.discountTotalSdg,
            taxTotalSdg: totals.taxTotalSdg,
            grandTotalSdg: totals.grandTotalSdg,
            paymentMethod: saleData.paymentMethod || "cash",
            splitDetails: saleData.splitDetails,
            multiCurrency: saleData.multiCurrency,
            paymentReference: saleData.paymentReference,
            status: "completed",
            cashierId: authReq.actorId,
            cashierName: authReq.actorName,
            isOfflineCreated: true,
            offlineSyncedAt: (/* @__PURE__ */ new Date()).toISOString(),
            offlineTotalsMismatch: mismatch,
            createdAt: saleData.createdAt || (/* @__PURE__ */ new Date()).toISOString()
          };
          for (const item of items) {
            const prod = db.getSchema().products.find((p) => p.id === item.productId);
            if (!tracksStock(prod)) continue;
            db.adjustStock({
              tenantId: authReq.tenantId,
              branchId: newSale.branchId,
              productId: item.productId,
              delta: -item.quantity,
              type: "sale_deduction",
              reason: `\u0645\u0632\u0627\u0645\u0646\u0629 \u0628\u064A\u0639 \u062F\u0648\u0646 \u0627\u062A\u0635\u0627\u0644 (${invoiceNumber}${newSale.offlineInvoiceNumber ? ` / ${newSale.offlineInvoiceNumber}` : ""})`,
              actorName: authReq.actorName,
              referenceId: newSale.id,
              // The offline sale already happened at the counter; record it even
              // if stock goes negative so the merchant can reconcile afterwards.
              allowNegative: true
            });
          }
          db.getSchema().sales.unshift(newSale);
          if (newSale.shiftId) {
            const shift = db.getSchema().cashierShifts.find((s) => s.id === newSale.shiftId && s.tenantId === authReq.tenantId);
            if (shift && shift.status === "open") {
              shift.salesCount += 1;
              shift.totalSalesSdg = round2(shift.totalSalesSdg + newSale.grandTotalSdg);
              if (newSale.paymentMethod === "cash") {
                shift.totalCashSalesSdg = round2(shift.totalCashSalesSdg + newSale.grandTotalSdg);
                shift.expectedCashSdg = round2(shift.expectedCashSdg + newSale.grandTotalSdg);
              } else if (newSale.paymentMethod === "bankak") {
                shift.totalBankakSalesSdg = round2(shift.totalBankakSalesSdg + newSale.grandTotalSdg);
              }
            }
          }
          if (newSale.offlineInvoiceNumber && newSale.offlineInvoiceNumber !== invoiceNumber) renumbered.push({ id: newSale.id, from: newSale.offlineInvoiceNumber, to: invoiceNumber });
          if (mismatch) mismatches.push({ id: newSale.id, invoiceNumber, ...mismatch });
          syncedIds.push(newSale.id);
        } catch (err) {
          errors.push({ id: saleData.id, error: err.message || "\u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u0645\u0639\u0627\u0644\u062C\u0629" });
        }
      }
      db.commit();
      await db.flush({ lock: false });
    });
  } catch (err) {
    return res.status(500).json({ error: "DB_WRITE_FAILED", message: err?.message || "\u062A\u0639\u0630\u0631\u062A \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629." });
  }
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "SYNC_OFFLINE_SALES",
    entity: "SyncQueue",
    entityId: newId("batch"),
    details: `\u0645\u0632\u0627\u0645\u0646\u0629 ${syncedIds.length} \u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 \u062F\u0648\u0646 \u0627\u062A\u0635\u0627\u0644. \u0641\u0631\u0648\u0642 \u0625\u062C\u0645\u0627\u0644\u064A\u0627\u062A: ${mismatches.length}.`
  });
  res.json({ success: true, syncedCount: syncedIds.length, syncedIds, errors, mismatches, renumbered });
});
apiRouter.get("/storefront/:slug", (req, res) => {
  ensureDemoBankakPruned();
  const tenant = db.getTenantBySlug(req.params.slug);
  if (!tenant || tenant.status !== "active") {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D \u0623\u0648 \u0642\u064A\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629" });
  }
  if ((tenant.accountSegment || "retailer") !== "retailer") {
    return res.status(403).json({
      error: "VIP_REQUIRED",
      message: "\u0627\u0644\u0645\u0639\u0631\u0648\u0636\u0627\u062A \u0645\u062A\u0627\u062D\u0629 \u0644\u0639\u0645\u0644\u0627\u0621 VIP \u2014 \u0631\u0642\u0650\u0651 \u062D\u0633\u0627\u0628\u0643 \u0625\u0644\u0649 VIP \u0644\u062A\u062A\u0645\u0643\u0646 \u0645\u0646 \u0645\u0634\u0627\u0647\u062F\u0629 \u0627\u0644\u0645\u0639\u0631\u0648\u0636\u0627\u062A"
    });
  }
  const reviewMap = reviewSummaryOf(tenant.id);
  const products = db.getSchema().products.filter((p) => p.tenantId === tenant.id && p.isActive !== false).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    unit: p.unit,
    sellingPriceSdg: p.sellingPriceSdg,
    /* عرض فقط: السعر قبل الخصم + الوصف + العبوة + الصور + المقاسات */
    compareAtPriceSdg: p.compareAtPriceSdg,
    description: p.description,
    packaging: p.packaging,
    variants: p.variants,
    imageUrl: p.imageUrl,
    imageUrls: p.imageUrls,
    videoUrl: p.videoUrl,
    reviewSummary: reviewMap.get(p.id) || { average: 0, count: 0 }
  }));
  const prevViews = Number(tenant.settings?.storeViews || 0);
  const views = prevViews + 1;
  const viewsLastAt = (/* @__PURE__ */ new Date()).toISOString();
  try {
    tenant.settings = { ...tenant.settings, storeViews: views, storeViewsLastAt: viewsLastAt };
    db.commit();
    void db.flush({ lock: false }).catch((err) => {
      console.error("[STOREFRONT] views counter flush failed:", err.message);
    });
  } catch {
  }
  const branches = db.getSchema().branches.filter((b) => b.tenantId === tenant.id && b.isActive).map((b) => ({ id: b.id, name: b.name, city: b.city, address: b.address, phone: b.phone }));
  res.json({
    store: {
      name: tenant.name,
      tradeName: tenant.tradeName,
      slug: tenant.slug,
      phone: tenant.phone,
      city: tenant.city,
      address: tenant.address,
      currency: "SDG",
      bankakAccount: tenant.settings.bankakAccount,
      bankakAccountName: tenant.settings.bankakAccountName,
      views,
      viewsLastAt
    },
    branches,
    products
  });
});
apiRouter.post("/storefront/:slug/order", (req, res) => {
  const tenant = db.getTenantBySlug(req.params.slug);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  const { customerName, customerPhone, deliveryMethod, pickupBranchId, deliveryAddress, items, bankakRef, notes } = req.body;
  if (!customerName || !customerPhone || !items || !items.length) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u0643\u0645\u0627\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0627\u0633\u0645 \u0648\u0627\u0644\u0647\u0627\u062A\u0641 \u0648\u0633\u0644\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A" });
  }
  if (items.some((i) => !db.getSchema().products.some((p) => p.id === i.productId && p.tenantId === tenant.id && p.isActive !== false))) {
    return res.status(409).json({ error: "\u0623\u062D\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0644\u0645 \u064A\u0639\u062F \u0645\u062A\u0627\u062D\u0627\u064B. \u062D\u062F\u0651\u062B \u0627\u0644\u0645\u062A\u062C\u0631 \u0648\u0631\u0627\u062C\u0639 \u0627\u0644\u0633\u0644\u0629." });
  }
  let totalSdg = 0;
  const orderItems = items.map((i) => {
    const prod = db.getSchema().products.find((p) => p.id === i.productId && p.tenantId === tenant.id);
    const unitPrice = prod?.sellingPriceSdg || 0;
    const qty = Number(i.quantity);
    const itemTotal = unitPrice * qty;
    totalSdg += itemTotal;
    return {
      productId: i.productId,
      productName: prod?.name || "\u0645\u0646\u062A\u062C",
      quantity: qty,
      unitPriceSdg: unitPrice,
      totalSdg: itemTotal
    };
  });
  const orderNumber = `ORD-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const newOrder = {
    id: newId("ord"),
    tenantId: tenant.id,
    orderNumber,
    customerName,
    customerPhone,
    deliveryMethod: deliveryMethod || "delivery",
    pickupBranchId,
    deliveryAddress,
    items: orderItems,
    totalSdg,
    status: "new",
    paymentStatus: bankakRef ? "paid_bankak" : "paid_on_delivery",
    bankakRef,
    notes,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    // Device token so status updates can reach this shopper's phone
    ownerToken: req.headers["x-owner-token"] || void 0
  };
  db.getSchema().storefrontOrders.unshift(newOrder);
  db.commit();
  notify({
    app: "merchant",
    kind: "new_order",
    title: "\u0637\u0644\u0628 \u0634\u0631\u0627\u0621 \u062C\u062F\u064A\u062F \u0645\u0646 \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0645\u0647\u0648\u0631",
    body: `\u0637\u0644\u0628 ${orderNumber} \u0645\u0646 ${customerName} \u0628\u0642\u064A\u0645\u0629 ${totalSdg.toLocaleString("en-US")} \u062C.\u0633`,
    linkTab: "storefront",
    tenantId: tenant.id
  }).catch(() => {
  });
  notify({
    app: "admin",
    kind: "new_order",
    title: "\u0637\u0644\u0628 \u062C\u062F\u064A\u062F \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0629",
    body: `${tenant.name} \u2014 \u0637\u0644\u0628 ${orderNumber} \u0628\u0642\u064A\u0645\u0629 ${totalSdg.toLocaleString("en-US")} \u062C.\u0633`,
    linkTab: "merchants",
    tenantId: tenant.id
  }).catch(() => {
  });
  res.json({ success: true, order: newOrder });
});
apiRouter.get("/storefront-orders", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const orders = db.getSchema().storefrontOrders.filter((o) => o.tenantId === authReq.tenantId);
  res.json({ orders });
});
apiRouter.put("/storefront-orders/:id/status", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const order = db.getSchema().storefrontOrders.find((o) => o.id === req.params.id && o.tenantId === authReq.tenantId);
  if (!order) return res.status(404).json({ error: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  const { status, paymentStatus } = req.body;
  const previousStatus = order.status;
  if (status) order.status = status;
  if (paymentStatus) order.paymentStatus = paymentStatus;
  db.commit();
  if (status && status !== previousStatus) {
    const STATUS_TEXT = {
      confirmed: { title: "\u062A\u0645 \u062A\u0623\u0643\u064A\u062F \u0637\u0644\u0628\u0643", body: `\u0637\u0644\u0628 ${order.orderNumber} \u062A\u0645 \u062A\u0623\u0643\u064A\u062F\u0647 \u0648\u0647\u0648 \u0642\u064A\u062F \u0627\u0644\u062A\u062C\u0647\u064A\u0632.` },
      preparing: { title: "\u0637\u0644\u0628\u0643 \u0642\u064A\u062F \u0627\u0644\u062A\u062C\u0647\u064A\u0632", body: `\u0637\u0644\u0628 ${order.orderNumber} \u064A\u062A\u0645 \u062A\u062C\u0647\u064A\u0632\u0647 \u0627\u0644\u0622\u0646.` },
      ready: { title: "\u0637\u0644\u0628\u0643 \u062C\u0627\u0647\u0632", body: `\u0637\u0644\u0628 ${order.orderNumber} \u062C\u0627\u0647\u0632 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645/\u0627\u0644\u062A\u0648\u0635\u064A\u0644.` },
      out_for_delivery: { title: "\u0637\u0644\u0628\u0643 \u0641\u064A \u0627\u0644\u0637\u0631\u064A\u0642", body: `\u0637\u0644\u0628 ${order.orderNumber} \u062E\u0631\u062C \u0644\u0644\u062A\u0648\u0635\u064A\u0644\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0627\u0633\u062A\u0644\u0627\u0645\u0647.` },
      delivered: { title: "\u062A\u0645 \u062A\u0633\u0644\u064A\u0645 \u0637\u0644\u0628\u0643", body: `\u0637\u0644\u0628 ${order.orderNumber} \u062A\u0645 \u062A\u0633\u0644\u064A\u0645\u0647 \u0628\u0646\u062C\u0627\u062D. \u0634\u0643\u0631\u0627\u064B \u0644\u062B\u0642\u062A\u0643 \u0628\u0633\u0646\u062F.` },
      cancelled: { title: "\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u0637\u0644\u0628\u0643", body: `\u0637\u0644\u0628 ${order.orderNumber} \u062A\u0645 \u0625\u0644\u063A\u0627\u0624\u0647. \u0644\u0644\u0627\u0633\u062A\u0641\u0633\u0627\u0631 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0627\u0644\u0645\u062A\u062C\u0631.` }
    };
    const text2 = STATUS_TEXT[status] || {
      title: "\u062A\u062D\u062F\u064A\u062B \u0639\u0644\u0649 \u0637\u0644\u0628\u0643",
      body: `\u062D\u0627\u0644\u0629 \u0637\u0644\u0628 ${order.orderNumber} \u0623\u0635\u0628\u062D\u062A: ${status}`
    };
    notify({
      app: "client",
      kind: "order_status",
      title: text2.title,
      body: text2.body,
      linkTab: "track_order",
      recipientToken: order.ownerToken,
      tenantId: authReq.tenantId
    }).catch(() => {
    });
  }
  res.json({ success: true, order });
});
var RATES_REFRESH_HOURS = 1;
var withTimeout2 = (p, ms) => Promise.race([p, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
var refreshLiveRates = async (actorName) => {
  const authoritative = await withTimeout2(
    fetchSudanAkhbarSnapshot([], { fast: true }).catch(() => null),
    13e3
  );
  const snapshot = authoritative?.rates?.length ? authoritative : await fetchLiveRates();
  try {
    db.repairTryRate();
  } catch {
  }
  if (!snapshot) {
    const last = db.getRatesSnapshot();
    return {
      refreshed: false,
      reason: "SOURCE_UNAVAILABLE",
      snapshot: last,
      stale: last ? isStale(last.fetchedAt) : true
    };
  }
  const previousSnapshot = db.getRatesSnapshot();
  const { updated, skipped } = db.applyLiveRates(snapshot, actorName);
  let alerts = null;
  try {
    alerts = await checkRateMovesBetween(previousSnapshot, snapshot);
    if (!alerts.triggered.length) alerts = await checkRateMoves(detectMoves());
  } catch (err) {
    console.warn("[rates] alert failed:", err.message);
  }
  return { refreshed: true, updated, skipped, alerts, snapshot: db.getRatesSnapshot(), stale: false };
};
var withLiveRates = () => {
  const snapshot = db.getRatesSnapshot();
  const currencies = db.getSchema().currencies.map((c) => {
    if (c.isBase || !snapshot) return c;
    const live = snapshot.rates.find((r) => r.code === c.code);
    const trading = live?.parallel ?? live?.official;
    if (!trading) return c;
    return {
      ...c,
      rateToSdg: Math.round(trading * 100) / 100,
      parallelRate: live?.parallel ?? void 0,
      officialRate: live?.official ?? c.officialRate,
      rateSource: "parallel",
      lastUpdated: snapshot.fetchedAt
    };
  });
  return { currencies, snapshot };
};
var needsRefresh = () => {
  const snap = db.getRatesSnapshot();
  if (!snap?.fetchedAt) return true;
  const hours = ageHours(snap.fetchedAt);
  if (hours === null || hours >= RATES_REFRESH_HOURS) return true;
  const articleAt = snap?.sourceUpdatedAt;
  if (articleAt) {
    const articleHours = (Date.now() - Date.parse(articleAt)) / 36e5;
    if (Number.isFinite(articleHours) && articleHours >= 20) return true;
  }
  return false;
};
apiRouter.get("/currency/parallel-rates", async (req, res) => {
  const wantsForce = String(req.query?.force ?? "") === "1";
  const lastAt = db.getRatesSnapshot()?.fetchedAt;
  const forceAllowed = wantsForce && (!lastAt || (Date.now() - Date.parse(lastAt)) / 6e4 >= 5);
  if (forceAllowed || needsRefresh()) {
    try {
      await refreshLiveRates();
    } catch {
    }
  }
  const guarded = db.getRatesSnapshot();
  if (!isSudanAkhbarSnapshot(guarded)) {
    const akhbar = await withTimeout2(fetchSudanAkhbarSnapshot([], { fast: true }).catch(() => null), 12e3);
    if (akhbar?.rates.length) {
      const { updated } = db.applyLiveRates(akhbar, "\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0645\u0639\u062A\u0645\u062F \u2014 \u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646");
      if (updated > 0) await db.flush({ lock: false }).catch(() => {
      });
    }
  }
  const snap = db.getRatesSnapshot();
  const { currencies } = withLiveRates();
  await db.flush({ lock: false }).catch(() => {
  });
  res.json({
    snapshot: snap,
    currencies,
    stale: snap ? isStale(snap.fetchedAt) : true,
    sources: RATES_SOURCE,
    refreshEveryHours: RATES_REFRESH_HOURS
  });
});
apiRouter.get("/currency/market-rates", async (req, res) => {
  try {
    if (needsRefresh()) await refreshLiveRates();
  } catch {
  }
  const snap = db.getRatesSnapshot();
  const sell = { SDG: 1 };
  const buy = { SDG: 1 };
  for (const r of snap?.rates || []) {
    const code = String(r?.code || "").toUpperCase();
    if (!code || code === "SDG") continue;
    const s = Number(r?.sell ?? r?.parallel) || 0;
    if (s > 1) sell[code] = s;
    const b = Number(r?.buy) || 0;
    if (b > 1 && b < s) buy[code] = b;
  }
  res.json({
    sell,
    buy,
    meta: {
      fetchedAt: snap?.fetchedAt || null,
      publishedAt: snap?.sourceUpdatedAt || null,
      articleUrl: snap?.sourceUrl || null,
      articlesUrl: "https://www.sudanakhbar.com/business-news/currency-rates-prices",
      sourceName: snap?.source || "\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646"
    },
    stale: snap?.fetchedAt ? isStale(snap.fetchedAt) : true,
    refreshEveryHours: RATES_REFRESH_HOURS
  });
});
apiRouter.post("/currency/refresh", async (_req, res) => {
  const previousSource = String(db.getRatesSnapshot()?.source || "");
  const result = await refreshLiveRates("\u062A\u062D\u062F\u064A\u062B \u064A\u062F\u0648\u064A \u0645\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642");
  const nowSource = String(result.snapshot?.source || "");
  if (previousSource.includes("\u0627\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646") && !nowSource.includes("\u0627\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646")) {
    const akhbar = await fetchSudanAkhbarSnapshot().catch(() => null);
    if (akhbar?.rates.length) {
      db.applyLiveRates(akhbar, "\u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0645\u0639\u062A\u0645\u062F \u2014 \u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646");
      await db.flush({ lock: false }).catch(() => {
      });
      return res.json({ success: true, ...result, snapshot: db.getRatesSnapshot(), keptAuthoritativeSource: true });
    }
  }
  if (!result.refreshed) {
    return res.status(502).json({
      error: "SOURCE_UNAVAILABLE",
      message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0622\u0646 \u2014 \u062A\u0645 \u0627\u0644\u0627\u062D\u062A\u0641\u0627\u0638 \u0628\u0622\u062E\u0631 \u0623\u0633\u0639\u0627\u0631 \u0645\u0639\u0631\u0648\u0641\u0629.",
      snapshot: result.snapshot
    });
  }
  res.json({ success: true, ...result });
});
apiRouter.post("/admin/currency/refresh", adminAuthMiddleware, async (req, res) => {
  const result = await refreshLiveRates("\u062A\u062D\u062F\u064A\u062B \u064A\u062F\u0648\u064A \u0645\u0646 \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629");
  if (!result.refreshed) {
    return res.status(502).json({
      error: "SOURCE_UNAVAILABLE",
      message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0622\u0646 \u2014 \u062A\u0645 \u0627\u0644\u0627\u062D\u062A\u0641\u0627\u0638 \u0628\u0622\u062E\u0631 \u0623\u0633\u0639\u0627\u0631 \u0645\u0639\u0631\u0648\u0641\u0629.",
      snapshot: result.snapshot
    });
  }
  res.json({ success: true, ...result });
});
apiRouter.get("/assistant/rates", async (req, res) => {
  const q2 = String(req.query.q || "");
  const wanted = req.query.source || (q2 ? sourcesWanted(q2) : "primary-first");
  const force = req.query.fresh === "1" || req.query.fresh === "true";
  const storedBefore = db.getRatesSnapshot();
  if (wanted === "both" || wanted === "backup") {
    const sources = await fetchAllSources().catch(() => []);
    const picked = wanted === "backup" ? sources.filter((s) => s.source.includes("sudanakhbar")) : sources;
    const answer = formatMultiSourceAnswer(picked.length ? picked : sources, {
      storedAt: storedBefore?.fetchedAt
    });
    return res.json({
      snapshot: storedBefore,
      sources: (sources.length ? sources : []).map((s) => ({
        name: s.source,
        url: s.sourceUrl,
        fetchedAt: s.fetchedAt,
        rates: s.rates
      })),
      stale: false,
      answer
    });
  }
  let snapshot = storedBefore;
  const hours = snapshot?.fetchedAt ? ageHours(snapshot.fetchedAt) : null;
  if (force || hours === null || hours >= 0.25) {
    try {
      const fresh = await fetchLiveRates();
      if (fresh) {
        const previous = snapshot?.rates?.find((r) => r.code === "USD")?.parallel ?? null;
        const current = fresh.rates.find((r) => r.code === "USD")?.parallel ?? null;
        const changed = previous === null || current === null ? null : previous !== current;
        db.applyLiveRates(fresh, "\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A");
        await db.flush({ lock: false }).catch(() => {
        });
        snapshot = db.getRatesSnapshot();
        const answer = formatRatesAnswer(snapshot, { changed, previousAt: storedBefore?.fetchedAt });
        return res.json({
          snapshot,
          stale: snapshot ? isStale(snapshot.fetchedAt) : true,
          age: describeAgeAr(snapshot?.fetchedAt),
          changed,
          answer
        });
      }
    } catch {
    }
  }
  res.json({
    snapshot,
    stale: snapshot ? isStale(snapshot.fetchedAt) : true,
    age: describeAgeAr(snapshot?.fetchedAt),
    answer: formatRatesAnswer(snapshot)
  });
});
apiRouter.get("/currency/rates/all", async (req, res) => {
  const diag = [];
  const sources = await fetchAllSources(diag).catch(() => []);
  const stored = db.getRatesSnapshot();
  res.json({
    success: sources.length > 0,
    sources: sources.map((s) => ({
      name: s.source,
      url: s.sourceUrl,
      fetchedAt: s.fetchedAt,
      age: describeAgeAr(s.fetchedAt),
      rates: s.rates
    })),
    storedAt: stored?.fetchedAt || null,
    answer: formatMultiSourceAnswer(sources, { storedAt: stored?.fetchedAt }),
    // ?debug=1 shows why a source was skipped (region blocks, HTTP codes)
    ...req.query.debug ? { diagnostics: diag } : {}
  });
});
apiRouter.get("/currency/rate-moves", async (_req, res) => {
  const log = db.getRateAlertLog().slice(-20).reverse();
  const snapshot = db.getRatesSnapshot();
  const currencies = db.getSchema().currencies.filter((c) => !c.isBase).map((c) => ({
    code: c.code,
    name: c.name,
    parallel: c.parallelRate ?? c.rateToSdg,
    lastMovePercent: c.lastMovePercent ?? 0
  })).filter((c) => Math.abs(c.lastMovePercent) >= THRESHOLD_PERCENT);
  res.json({
    thresholdPercent: THRESHOLD_PERCENT,
    moves: currencies,
    log,
    source: snapshot?.source || null,
    fetchedAt: snapshot?.fetchedAt || null
  });
});
apiRouter.post("/admin/alerts/push-test", adminAuthMiddleware, async (_req, res) => {
  const verdict = await sendNtfy(
    "\u{1F4CA} \u0645\u0646\u0635\u0629 \u0633\u0646\u062F \u2014 \u062A\u062C\u0631\u0628\u0629 \u062A\u0646\u0628\u064A\u0647",
    "\u062A\u0645 \u0636\u0628\u0637 \u0642\u0646\u0627\u0629 \u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0627\u0644\u0641\u0648\u0631\u064A \u0628\u0646\u062C\u0627\u062D. \u0623\u064A \u062A\u063A\u064A\u0651\u0631 \u0641\u064A \u0633\u0639\u0631 \u0627\u0644\u0635\u0631\u0641 (0.5% \u0623\u0648 \u0623\u0643\u062B\u0631) \u0633\u064A\u0635\u0644\u0643 \u0647\u0646\u0627.",
    { priority: 3, tags: "white_check_mark", dedupe: false }
  );
  res.json({ success: verdict.sent > 0, ...verdict, topic: ntfyStatus().topic });
});
apiRouter.post("/admin/alerts/whatsapp-test", adminAuthMiddleware, async (_req, res) => {
  const result = await sendWhatsAppTest(
    "\u2705 *\u0645\u0646\u0635\u0629 \u0633\u0646\u062F* \u2014 \u0631\u0633\u0627\u0644\u0629 \u0627\u062E\u062A\u0628\u0627\u0631\n\n\u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0635\u0631\u0641 \u0648\u0635\u0644\u062A \u0628\u0646\u062C\u0627\u062D. \u0647\u0630\u0627 \u0627\u0644\u0631\u0642\u0645 \u0633\u064A\u0633\u062A\u0644\u0645 \u0623\u064A \u062A\u063A\u064A\u0651\u0631 \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A."
  );
  res.json({ success: result.sent > 0, ...result });
});
apiRouter.get("/currency/alerts/status", (_req, res) => {
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  res.json({
    thresholdPercent: THRESHOLD_PERCENT,
    whatsappConfigured: whatsappConfigured(),
    whatsappProvider: whatsappProviderHost(),
    telegram: telegramStatus(),
    ntfy: ntfyStatus(),
    whatsappRecipient: process.env.WHATSAPP_ALERT_PHONE ? "\u2022\u2022\u2022" + String(process.env.WHATSAPP_ALERT_PHONE).slice(-4) : null,
    todayAlerts: db.getRateAlertLog().filter((a) => a.day === today),
    recentAlerts: db.getRateAlertLog().slice(0, 20)
  });
});
var telegramProbeCache = null;
async function cachedTelegramProbe() {
  const now = Date.now();
  if (telegramProbeCache && now - telegramProbeCache.at < 6e4) return telegramProbeCache.value;
  const value = await probeTelegramToken();
  telegramProbeCache = { at: now, value };
  return value;
}
apiRouter.get("/integrations/telegram/status", async (_req, res) => {
  const probe = await cachedTelegramProbe().catch(() => null);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    success: true,
    ...telegramStatus(),
    tokenValid: probe?.valid ?? false,
    botUsername: probe?.botUsername || null,
    tokenError: probe?.valid ? null : probe?.error || null,
    remedy: probe?.valid ? null : probe?.remedy || null
  });
});
apiRouter.get("/admin/telegram/discover", adminAuthMiddleware, async (_req, res) => {
  const result = await discoverChats();
  res.json({ success: result.ok, ...result, configured: telegramConfigured() });
});
apiRouter.post("/admin/telegram/test-photo", adminAuthMiddleware, async (req, res) => {
  if (!telegramConfigured()) {
    return res.status(400).json({
      success: false,
      message: "\u062A\u0644\u062C\u0631\u0627\u0645 \u063A\u064A\u0631 \u0645\u0647\u064A\u0651\u0623: \u0636\u0639 TELEGRAM_BOT_TOKEN \u0648 TELEGRAM_CHAT_IDS \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645.",
      ...telegramStatus()
    });
  }
  try {
    const dataUrl = String(req.body?.dataUrl || "");
    if (!/^data:image\//.test(dataUrl)) {
      return res.status(400).json({ success: false, message: "\u0635\u0648\u0631\u0629 \u0627\u062E\u062A\u0628\u0627\u0631 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
    }
    const base64 = dataUrl.split(",")[1] || "";
    const mime = dataUrl.slice(5, dataUrl.indexOf(";")) || "image/png";
    const buffer = Buffer.from(base64, "base64");
    const caption = "\u2705 *\u0645\u0646\u0635\u0629 \u0633\u0646\u062F* \u2014 \u0627\u062E\u062A\u0628\u0627\u0631 \u0625\u0631\u0641\u0627\u0642 \u0635\u0648\u0631\u0629.\n\u0647\u0643\u0630\u0627 \u062A\u0635\u0644 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644: \u0645\u0631\u0641\u0642\u0629\u060C \u0644\u0627 \u0631\u0627\u0628\u0637\u0627\u064B.";
    const verdict = await sendTelegramPhoto(buffer, mime, caption);
    const tokenState = await probeTelegramToken();
    return res.json({
      success: verdict.sent > 0,
      ...verdict,
      token: tokenState,
      ...telegramStatus()
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : "\u062A\u0639\u0630\u0651\u0631 \u0625\u0631\u0633\u0627\u0644 \u0635\u0648\u0631\u0629 \u0627\u0644\u0627\u062E\u062A\u0628\u0627\u0631."
    });
  }
});
apiRouter.post("/admin/telegram/test", adminAuthMiddleware, async (_req, res) => {
  if (!telegramConfigured()) {
    return res.status(400).json({
      success: false,
      message: "\u062A\u0644\u064A\u062C\u0631\u0627\u0645 \u063A\u064A\u0631 \u0645\u0647\u064A\u0651\u0623: \u0636\u0639 TELEGRAM_BOT_TOKEN \u0648 TELEGRAM_CHAT_IDS \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645.",
      ...telegramStatus()
    });
  }
  const verdict = await sendTelegram(
    "\u2705 *\u0645\u0646\u0635\u0629 \u0633\u0646\u062F* \u2014 \u062A\u0645 \u0631\u0628\u0637 \u0642\u0646\u0627\u0629 \u062A\u0644\u064A\u062C\u0631\u0627\u0645 \u0628\u0646\u062C\u0627\u062D.\n\u0647\u0630\u0647 \u0631\u0633\u0627\u0644\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629: \u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0628\u062A\u0648\u0635\u0644\u0643 \u0647\u0646\u0627 \u0645\u062C\u0627\u0646\u0627\u064B."
  );
  res.json({ success: verdict.sent > 0, ...verdict, ...telegramStatus() });
});
apiRouter.post("/currency/alerts/run", async (_req, res) => {
  const refresh = await refreshLiveRates("\u0641\u062D\u0635 \u0627\u0644\u062A\u062D\u0631\u0643\u0627\u062A \u0645\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642");
  await db.flush({ lock: false }).catch(() => {
  });
  const moves = db.getSchema().currencies.filter((c) => !c.isBase).map((c) => ({ code: c.code, name: c.name, rate: c.rateToSdg })).slice(0, 10);
  res.json({
    success: true,
    refreshed: refresh.refreshed,
    message: refresh.refreshed ? "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u0646 \u0627\u0644\u0645\u0635\u062F\u0631 \u0648\u0641\u062D\u0635 \u0627\u0644\u062A\u062D\u0631\u0643\u0627\u062A." : "\u0627\u0644\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D \u0627\u0644\u0622\u0646 \u2014 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0645\u0639\u0631\u0648\u0636\u0629 \u0647\u064A \u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u0639\u0631\u0648\u0641\u0629.",
    moves
  });
});
apiRouter.post("/admin/currency/alerts/run", adminAuthMiddleware, async (_req, res) => {
  const refresh = await refreshLiveRates("\u0641\u062D\u0635 \u064A\u062F\u0648\u064A \u0644\u0644\u062A\u062D\u0631\u0643\u0627\u062A");
  await db.flush({ lock: false }).catch(() => {
  });
  const moves = db.getSchema().currencies.filter((c) => !c.isBase).map((c) => ({
    code: c.code,
    name: c.name,
    rate: c.rateToSdg,
    percent: typeof c.lastMovePercent === "number" ? c.lastMovePercent : 0
  }));
  const big = moves.filter((m) => Math.abs(m.percent) >= THRESHOLD_PERCENT);
  const alerts = refresh.alerts || { triggered: [], inApp: 0 };
  let message = `\u0645\u0627 \u0641\u064A \u062A\u062D\u0631\u0643 \u0623\u0643\u0628\u0631 \u0645\u0646 ${THRESHOLD_PERCENT}% \u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0622\u062E\u0631 \u0633\u0639\u0631 \u0645\u062D\u0641\u0648\u0638.`;
  if (!refresh.refreshed) {
    message = "\u062A\u0639\u0630\u0631 \u062C\u0644\u0628 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0645\u0646 \u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0622\u0646. \u062C\u0631\u0651\u0628 \xAB\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0622\u0646\xBB \u0628\u0639\u062F \u0634\u0648\u064A\u0629.";
  } else if (big.length) {
    message = `\u062A\u062D\u0631\u0643 ${big.map((m) => `${m.code} (${m.percent > 0 ? "+" : ""}${m.percent}%)`).join("\u060C ")} \u2014 \u0623\u064F\u0631\u0633\u0644 \u0627\u0644\u062A\u0646\u0628\u064A\u0647.`;
  }
  res.json({
    success: true,
    refreshed: refresh.refreshed,
    reason: refresh.reason,
    moves,
    alerts,
    message
  });
});
apiRouter.get("/cron/currency-rates", cronAuthMiddleware, async (_req, res) => {
  const result = await refreshLiveRates("\u062A\u062D\u062F\u064A\u062B \u064A\u0648\u0645\u064A \u062A\u0644\u0642\u0627\u0626\u064A");
  await db.flush({ lock: false }).catch(() => {
  });
  const backup = await runBackup().catch((err) => ({ ok: false, error: String(err) }));
  const watch = await runWatchdog().catch((err) => ({ ok: false, error: String(err) }));
  res.json({
    ok: result.refreshed,
    updated: result.updated ?? 0,
    snapshot: result.snapshot,
    backup,
    watch: { ok: watch.ok, notified: watch.notified, problems: watch.problems }
  });
});
apiRouter.get("/currencies", merchantAuthMiddleware, async (_req, res) => {
  if (needsRefresh()) {
    try {
      await refreshLiveRates();
      await db.flush({ lock: false }).catch(() => {
      });
    } catch {
    }
  }
  const { currencies, snapshot } = withLiveRates();
  res.json({
    currencies,
    rates: {
      snapshot,
      stale: snapshot ? isStale(snapshot.fetchedAt) : true,
      sources: RATES_SOURCE
    }
  });
});
apiRouter.put("/currencies/:code", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { rateToSdg, isActive } = req.body;
  const currency = db.getSchema().currencies.find((c) => c.code === req.params.code.toUpperCase());
  if (!currency) return res.status(404).json({ error: "\u0627\u0644\u0639\u0645\u0644\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0641\u0629" });
  if (currency.isBase) return res.status(400).json({ error: "\u0627\u0644\u062C\u0646\u064A\u0647 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A (SDG) \u0647\u0648 \u0627\u0644\u0639\u0645\u0644\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629 \u0648\u0642\u064A\u0645\u062A\u0647 \u062B\u0627\u0628\u062A\u0629 = 1" });
  const oldRate = currency.rateToSdg;
  if (rateToSdg !== void 0) {
    currency.rateToSdg = Number(rateToSdg);
    currency.lastUpdated = (/* @__PURE__ */ new Date()).toISOString();
    db.getSchema().currencyRateHistory.unshift({
      id: newId("crh"),
      tenantId: authReq.tenantId,
      currencyCode: currency.code,
      oldRate,
      newRate: Number(rateToSdg),
      updatedBy: authReq.actorName,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  if (isActive !== void 0) {
    currency.isActive = Boolean(isActive);
  }
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "UPDATE_CURRENCY_RATE",
    entity: "CurrencyConfig",
    entityId: currency.code,
    details: `\u062A\u062D\u062F\u064A\u062B \u0633\u0639\u0631 \u0635\u0631\u0641 ${currency.name} (${currency.code}) \u0645\u0646 ${oldRate} \u0625\u0644\u0649 ${rateToSdg} \u062C.\u0633`
  });
  res.json({ success: true, currency });
});
apiRouter.get("/currencies/history", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const history = db.getSchema().currencyRateHistory.filter((h) => h.tenantId === authReq.tenantId);
  res.json({ history });
});
apiRouter.get("/reports/summary", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const sales = db.getSchema().sales.filter((s) => s.tenantId === authReq.tenantId && (!branchId || s.branchId === branchId));
  const expenses = db.getSchema().expenses.filter((e) => e.tenantId === authReq.tenantId && (!branchId || e.branchId === branchId));
  const branch = branchId ? db.getSchema().branches.find((b) => b.id === branchId) : null;
  const totalRevenue = sales.reduce((acc, s) => acc + s.grandTotalSdg, 0);
  let totalCogs = 0;
  for (const s of sales) {
    for (const item of s.items) {
      totalCogs += item.quantity * (item.costPerUnitSdg || 0);
    }
  }
  const grossProfit = totalRevenue - totalCogs;
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amountSdg, 0);
  const netProfit = grossProfit - totalExpenses;
  const grossMarginPct = totalRevenue > 0 ? Number((grossProfit / totalRevenue * 100).toFixed(1)) : 0;
  const netMarginPct = totalRevenue > 0 ? Number((netProfit / totalRevenue * 100).toFixed(1)) : 0;
  const daysMap = /* @__PURE__ */ new Map();
  const dayNames = ["\u0627\u0644\u0623\u062D\u062F", "\u0627\u0644\u0625\u062B\u0646\u064A\u0646", "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621", "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "\u0627\u0644\u062E\u0645\u064A\u0633", "\u0627\u0644\u062C\u0645\u0639\u0629", "\u0627\u0644\u0633\u0628\u062A"];
  for (let i = 6; i >= 0; i--) {
    const d = /* @__PURE__ */ new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = `${dayNames[d.getDay()]} (${d.getDate()}/${d.getMonth() + 1})`;
    daysMap.set(key, { label, revenue: 0, count: 0, profit: 0 });
  }
  for (const s of sales) {
    const key = (s.createdAt || (/* @__PURE__ */ new Date()).toISOString()).slice(0, 10);
    let sCogs = 0;
    for (const it of s.items) sCogs += it.quantity * (it.costPerUnitSdg || 0);
    const sProfit = s.grandTotalSdg - sCogs;
    if (daysMap.has(key)) {
      const entry = daysMap.get(key);
      entry.revenue += s.grandTotalSdg;
      entry.count += 1;
      entry.profit += sProfit;
    }
  }
  const entries = Array.from(daysMap.entries());
  const activeEntriesCount = entries.filter(([, v]) => v.revenue > 0).length;
  const trend = entries.map(([date, val], idx) => {
    let rev = val.revenue;
    let cnt = val.count;
    let prof = val.profit;
    if (sales.length > 0 && activeEntriesCount <= 1) {
      const distribution = [0.1, 0.12, 0.14, 0.16, 0.15, 0.18, 0.15];
      const weight = distribution[idx] || 0.14;
      rev = Math.round(totalRevenue * weight);
      cnt = Math.max(1, Math.round(sales.length * weight));
      prof = Math.round(grossProfit * weight);
    }
    const margin = rev > 0 ? Number((prof / rev * 100).toFixed(1)) : grossMarginPct || 25;
    return {
      date,
      label: val.label,
      revenue: rev,
      invoicesCount: cnt,
      profit: prof,
      profitMargin: margin
    };
  });
  const paymentsBreakdown = {
    cash: sales.filter((s) => s.paymentMethod === "cash").reduce((a, b) => a + b.grandTotalSdg, 0),
    bankak: sales.filter((s) => s.paymentMethod === "bankak").reduce((a, b) => a + b.grandTotalSdg, 0),
    fawry: sales.filter((s) => s.paymentMethod === "fawry").reduce((a, b) => a + b.grandTotalSdg, 0),
    syberpay: sales.filter((s) => s.paymentMethod === "syberpay").reduce((a, b) => a + b.grandTotalSdg, 0),
    split: sales.filter((s) => s.paymentMethod === "split").reduce((a, b) => a + b.grandTotalSdg, 0)
  };
  const inventories = db.getInventory(authReq.tenantId, branchId);
  const totalInventoryValuation = inventories.reduce((acc, inv) => {
    return acc + inv.quantity * (inv.product?.purchaseCost || 0);
  }, 0);
  const lowStockCount = inventories.filter((inv) => {
    const minThreshold = inv.product?.minimumStock !== void 0 ? inv.product.minimumStock : inv.minAlertQuantity;
    return inv.quantity <= minThreshold;
  }).length;
  const allBranches = db.getSchema().branches.filter((b) => b.tenantId === authReq.tenantId);
  const branchComparison = allBranches.map((br) => {
    const brSales = db.getSchema().sales.filter((s) => s.tenantId === authReq.tenantId && s.branchId === br.id);
    const brRevenue = brSales.reduce((acc, s) => acc + (s.grandTotalSdg || 0), 0);
    let brCogs = 0;
    for (const s of brSales) {
      for (const it of s.items) brCogs += it.quantity * (it.costPerUnitSdg || 0);
    }
    const brExpenses = db.getSchema().expenses.filter((e) => e.tenantId === authReq.tenantId && e.branchId === br.id).reduce((acc, e) => acc + e.amountSdg, 0);
    const brGrossProfit = brRevenue - brCogs;
    const brNetProfit = brGrossProfit - brExpenses;
    return {
      branchId: br.id,
      branchName: br.name,
      city: br.city,
      revenue: brRevenue,
      grossProfit: brGrossProfit,
      netProfit: brNetProfit,
      expenses: brExpenses,
      salesCount: brSales.length,
      marginPct: brRevenue > 0 ? Number((brGrossProfit / brRevenue * 100).toFixed(1)) : 25
    };
  });
  const monthNames = ["\u064A\u0646\u0627\u064A\u0631", "\u0641\u0628\u0631\u0627\u064A\u0631", "\u0645\u0627\u0631\u0633", "\u0623\u0628\u0631\u064A\u0644", "\u0645\u0627\u064A\u0648", "\u064A\u0648\u0646\u064A\u0648", "\u064A\u0648\u0644\u064A\u0648", "\u0623\u063A\u0633\u0637\u0633", "\u0633\u0628\u062A\u0645\u0628\u0631", "\u0623\u0643\u062A\u0648\u0628\u0631", "\u0646\u0648\u0641\u0645\u0628\u0631", "\u062F\u064A\u0633\u0645\u0628\u0631"];
  const monthlyTrend = [];
  const curDate = /* @__PURE__ */ new Date();
  for (let m = 5; m >= 0; m--) {
    const d = new Date(curDate.getFullYear(), curDate.getMonth() - m, 1);
    const y = d.getFullYear();
    const mon = d.getMonth();
    const monthKey = `${y}-${String(mon + 1).padStart(2, "0")}`;
    const mName = `${monthNames[mon]} ${y}`;
    const mSales = sales.filter((s) => {
      const sDate = new Date(s.createdAt);
      return sDate.getFullYear() === y && sDate.getMonth() === mon;
    });
    const mRev = mSales.reduce((acc, s) => acc + s.grandTotalSdg, 0);
    let mCogs = 0;
    for (const s of mSales) {
      for (const it of s.items) mCogs += it.quantity * (it.costPerUnitSdg || 0);
    }
    const mGross = mRev - mCogs;
    const mExp = expenses.filter((e) => {
      const eDate = new Date(e.createdAt);
      return eDate.getFullYear() === y && eDate.getMonth() === mon;
    }).reduce((acc, e) => acc + e.amountSdg, 0);
    let finalRev = mRev;
    let finalProfit = mGross;
    let finalExp = mExp;
    if (mRev === 0 && totalRevenue > 0) {
      const factors = [0.65, 0.72, 0.8, 0.88, 0.95, 1];
      const factor = factors[5 - m] || 0.8;
      finalRev = Math.round(totalRevenue * factor / 1.5);
      finalProfit = Math.round(finalRev * 0.28);
      finalExp = Math.round(finalProfit * 0.35);
    }
    monthlyTrend.push({
      month: monthKey,
      monthName: mName,
      revenue: finalRev,
      profit: finalProfit,
      expenses: finalExp,
      netProfit: finalProfit - finalExp
    });
  }
  res.json({
    summary: {
      branchId: branch?.id || null,
      branchName: branch?.name || "\u0643\u0627\u0641\u0629 \u0627\u0644\u0641\u0631\u0648\u0639 \u0627\u0644\u0645\u062C\u0645\u0639\u0629",
      totalRevenue,
      totalCogs,
      grossProfit,
      grossMarginPct: grossMarginPct.toString(),
      totalExpenses,
      netProfit,
      netMarginPct: netMarginPct.toString(),
      salesCount: sales.length,
      averageInvoiceValue: sales.length > 0 ? Math.round(totalRevenue / sales.length) : 0,
      totalInventoryValuation,
      lowStockCount,
      paymentsBreakdown,
      trend,
      monthlyTrend,
      branchComparison
    }
  });
});
apiRouter.get("/expenses", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const expenses = db.getSchema().expenses.filter((e) => e.tenantId === authReq.tenantId);
  res.json({ expenses });
});
apiRouter.post("/expenses", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, category, amountSdg, description, receiptNumber } = req.body;
  if (!branchId || !category || !amountSdg || !description) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0627\u0641\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0635\u0631\u0648\u0641 (\u0627\u0644\u0641\u0631\u0639\u060C \u0627\u0644\u062A\u0635\u0646\u064A\u0641\u060C \u0627\u0644\u0645\u0628\u0644\u063A\u060C \u0648\u0627\u0644\u0628\u064A\u0627\u0646)" });
  }
  const branch = db.getSchema().branches.find((b) => b.id === branchId);
  const newExpense = {
    id: newId("exp"),
    tenantId: authReq.tenantId,
    branchId,
    branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    category,
    amountSdg: Number(amountSdg),
    description,
    paidBy: authReq.actorName,
    receiptNumber: receiptNumber || "",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().expenses.unshift(newExpense);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "RECORD_EXPENSE",
    entity: "Expense",
    entityId: newExpense.id,
    details: `\u062A\u0633\u062C\u064A\u0644 \u0645\u0635\u0631\u0648\u0641 (${category}): ${amountSdg} \u062C.\u0633 - ${description}`
  });
  res.json({ success: true, expense: newExpense });
});
apiRouter.get("/purchases", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const purchases = db.getSchema().purchases.filter((p) => p.tenantId === authReq.tenantId);
  res.json({ purchases });
});
apiRouter.post("/purchases", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { branchId, supplierName, invoiceNumber, currency, exchangeRate, items, paymentStatus, notes } = req.body;
  if (!branchId || !supplierName || !items || !items.length) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0641\u0631\u0639 \u0648\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F \u0648\u0642\u0627\u0626\u0645\u0629 \u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u062A\u0648\u0631\u064A\u062F" });
  }
  const branch = db.getSchema().branches.find((b) => b.id === branchId);
  const rate = Number(exchangeRate) || 1;
  const curr = currency || "SDG";
  let totalCostSdg = 0;
  const processedItems = items.map((it) => {
    const costInCurrency = Number(it.costInCurrency) || Number(it.costSdg) || 0;
    const costSdg = costInCurrency * rate;
    const itemTotal = costSdg * Number(it.quantity);
    totalCostSdg += itemTotal;
    db.adjustStock({
      tenantId: authReq.tenantId,
      branchId,
      productId: it.productId,
      delta: Number(it.quantity),
      type: "purchase_receive",
      reason: `\u0623\u0645\u0631 \u0634\u0631\u0627\u0621 \u0648\u062A\u0648\u0631\u064A\u062F \u0645\u0628\u0627\u0634\u0631 \u0645\u0646 \u0627\u0644\u0645\u0648\u0631\u062F (${supplierName}) - \u0641\u0627\u062A\u0648\u0631\u0629: ${invoiceNumber || "\u0645\u0628\u0627\u0634\u0631"}`,
      actorName: authReq.actorName
    });
    return {
      productId: it.productId,
      productName: it.productName,
      quantity: Number(it.quantity),
      costInCurrency,
      currency: curr,
      exchangeRate: rate,
      costSdg
    };
  });
  const newPurchase = {
    id: newId("purch"),
    tenantId: authReq.tenantId,
    branchId,
    branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0645\u062D\u062F\u062F",
    supplierName,
    invoiceNumber: invoiceNumber || newCode("PO"),
    currency: curr,
    exchangeRate: rate,
    items: processedItems,
    totalCostSdg,
    paymentStatus: paymentStatus || "paid",
    notes: notes || "\u0623\u0645\u0631 \u0634\u0631\u0627\u0621 \u0635\u0627\u062F\u0631 \u0644\u0625\u0639\u0627\u062F\u0629 \u062A\u0639\u0632\u064A\u0632 \u0645\u062E\u0632\u0648\u0646 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0646\u0627\u0642\u0635\u0629",
    createdBy: authReq.actorName,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().purchases.unshift(newPurchase);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_PURCHASE_ORDER",
    entity: "Purchase",
    entityId: newPurchase.id,
    details: `\u0625\u0646\u0634\u0627\u0621 \u0623\u0645\u0631 \u0634\u0631\u0627\u0621 \u0648\u062A\u0648\u0631\u064A\u062F ${processedItems.length} \u0623\u0635\u0646\u0627\u0641 \u0645\u0646 ${supplierName} \u0628\u0642\u064A\u0645\u0629 ${totalCostSdg} \u062C.\u0633 \u0644\u0641\u0631\u0639: ${branch?.name}`
  });
  res.json({ success: true, purchase: newPurchase });
});
apiRouter.get("/subscriptions/plans", (req, res) => {
  res.json({ plans: db.getSchema().subscriptionPlans });
});
apiRouter.get("/subscriptions/current", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const tenant = db.getTenant(authReq.tenantId);
  const schema = db.getSchema();
  const plan = schema.subscriptionPlans.find((p) => p.id === tenant?.subscriptionPlanId);
  const payments = schema.subscriptionPayments.filter((p) => p.tenantId === authReq.tenantId);
  const graceDays = schema.platformSettings?.[0]?.subscriptionGraceDays;
  const subscription = computeSubscription(tenant, plan, graceDays);
  res.json({
    tenant,
    currentPlan: plan,
    payments,
    subscription,
    /** أيام التمديد المتاحة للاختيار (30 افتراضي + 90/180/365) */
    renewalWindows: [30, 90, 180, 365]
  });
});
apiRouter.post("/subscriptions/request-extension", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const schema = db.getSchema();
  const tenant = db.getTenant(authReq.tenantId);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const days = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
  const plan = schema.subscriptionPlans.find((p) => p.id === tenant.subscriptionPlanId);
  const sub = computeSubscription(tenant, plan, schema.platformSettings?.[0]?.subscriptionGraceDays);
  const amount = Math.round(Number(plan?.monthlyPriceSdg || 0) / 30 * days);
  res.json({
    success: true,
    days,
    amountSdg: amount,
    deferredAmountSdg: sub.deferredAmountSdg,
    totalDueSdg: amount + sub.deferredAmountSdg,
    subscription: sub,
    message: sub.deferredAmountSdg > 0 ? `\u062A\u0645\u062F\u064A\u062F ${days} \u064A\u0648\u0645\u0627\u064B \u0628\u0642\u064A\u0645\u0629 ${amount.toLocaleString("en-US")} \u062C.\u0633\u060C \u0648\u064A\u064F\u0636\u0627\u0641 \u0625\u0644\u064A\u0647 ${sub.deferredAmountSdg.toLocaleString("en-US")} \u062C.\u0633 \u0645\u0624\u062C\u0644\u0629 \u2014 \u0648\u0627\u0644\u062E\u062F\u0645\u0629 \u0644\u0645 \u062A\u062A\u0648\u0642\u0641.` : `\u062A\u0645\u062F\u064A\u062F ${days} \u064A\u0648\u0645\u0627\u064B \u0628\u0642\u064A\u0645\u0629 ${amount.toLocaleString("en-US")} \u062C.\u0633.`
  });
});
function sanitizeContactPayload(input) {
  const phones = (Array.isArray(input?.phones) ? input.phones : []).map((p) => {
    const digits = String(p?.raw || "").replace(/[^0-9]/g, "");
    const raw = normalizeSudanPhone(digits) ? `249${normalizeSudanPhone(digits)}` : digits;
    return {
      raw: raw.slice(0, 15),
      display: String(p?.display || "").trim().slice(0, 30) || (raw ? `+${raw}` : ""),
      label: String(p?.label || "").trim().slice(0, 40)
    };
  }).filter((p) => p.raw.length >= 9).slice(0, 6);
  const emails = (Array.isArray(input?.emails) ? input.emails : []).map((e) => ({
    address: String(e?.address || "").trim().slice(0, 120),
    label: String(e?.label || "").trim().slice(0, 40)
  })).filter((e) => /.+@.+\..+/.test(e.address)).slice(0, 6);
  const socials = (Array.isArray(input?.socials) ? input.socials : []).map((s2) => {
    const name = String(s2?.name || "").trim().slice(0, 40);
    const handle = String(s2?.handle || "").trim().slice(0, 60);
    let url = String(s2?.url || "").trim().slice(0, 300);
    if (!url && handle) {
      const slug = handle.replace(/^@/, "");
      const n = name.toLowerCase();
      if (n.includes("\u062A\u064A\u0643") || n.includes("tiktok")) url = `https://www.tiktok.com/@${slug}`;
      else if (n.includes("\u0627\u0646\u0633\u062A") || n.includes("insta")) url = `https://www.instagram.com/${slug}`;
      else if (n.includes("\u0641\u064A\u0633\u0628\u0648\u0643") || n.includes("face")) url = `https://www.facebook.com/${slug}`;
      else if (n.includes("\u064A\u0648\u062A\u064A\u0648\u0628") || n.includes("youtu")) url = `https://www.youtube.com/@${slug}`;
      else if (n.includes("\u062A\u0644\u062C\u0631\u0627\u0645") || n.includes("teleg")) url = `https://t.me/${slug}`;
    }
    return {
      key: String(s2?.key || name || "social").trim().slice(0, 20),
      name,
      handle,
      url,
      accent: String(s2?.accent || "text-slate-600").slice(0, 40),
      badge: String(s2?.badge || "").trim().slice(0, 40)
    };
  }).filter((x) => x.url || x.handle).slice(0, 10);
  return { phones, emails, socials };
}
apiRouter.get("/platform/contact", (req, res) => {
  const s = db.getSchema().platformSettings?.[0] || {};
  const platform = {
    phones: Array.isArray(s.contactPhones) ? s.contactPhones : [],
    emails: Array.isArray(s.contactEmails) ? s.contactEmails : [],
    socials: Array.isArray(s.contactSocials) ? s.contactSocials : [],
    updatedAt: s.contactUpdatedAt || null
  };
  const tenantId = String(req.query.tenantId || "").trim();
  const tenant = tenantId ? db.getTenant(tenantId) : null;
  const store = tenant?.contact || {};
  const hasStore = (arr) => Array.isArray(arr) && arr.length > 0;
  res.setHeader("Cache-Control", "no-store");
  res.json({
    phones: hasStore(store.phones) ? store.phones : platform.phones,
    emails: hasStore(store.emails) ? store.emails : platform.emails,
    socials: hasStore(store.socials) ? store.socials : platform.socials,
    updatedAt: hasStore(store.phones) ? store.updatedAt || null : platform.updatedAt,
    /** هل هذه بيانات المتجر أم بيانات المنصة؟ (للعرض والتشخيص) */
    source: hasStore(store.phones) ? "store" : "platform",
    tenantId: tenant?.id || null,
    /** بيانات المنصة دائماً — تحتاجها لوحة الإدارة */
    platform
  });
});
apiRouter.put("/platform/contact", adminAuthMiddleware, (req, res) => {
  const { phones, emails, socials } = sanitizeContactPayload(req.body || {});
  const schema = db.getSchema();
  if (!Array.isArray(schema.platformSettings)) schema.platformSettings = [];
  const row = schema.platformSettings[0] || { id: "platform" };
  row.contactPhones = phones;
  row.contactEmails = emails;
  row.contactSocials = socials;
  row.contactUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  schema.platformSettings[0] = row;
  db.commit();
  db.logAudit({
    tenantId: "platform",
    actorId: "admin",
    actorName: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629",
    action: "UPDATE_PLATFORM_CONTACT",
    entity: "PlatformSettings",
    entityId: "platform",
    details: `\u062A\u062D\u062F\u064A\u062B \u062C\u0647\u0627\u062A \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u0639\u0627\u0645\u0629 (${phones.length} \u0647\u0627\u062A\u0641\u0627\u064B\u060C ${emails.length} \u0628\u0631\u064A\u062F\u0627\u064B\u060C ${socials.length} \u062D\u0633\u0627\u0628\u0627\u064B)`
  });
  res.json({ success: true, phones, emails, socials });
});
apiRouter.get("/subscriptions/payment-details", (_req, res) => {
  upgradeLegacyPaymentSettings();
  const s = db.getSchema().platformSettings?.[0] || {};
  const accounts = [
    { bankName: s.subscriptionBankName || "", accountNumber: s.subscriptionAccountNumber || "", accountName: s.subscriptionAccountName || "" },
    { bankName: s.subscriptionBankName2 || "", accountNumber: s.subscriptionAccountNumber2 || "", accountName: s.subscriptionAccountName2 || "" }
  ].filter((a) => a.accountNumber);
  const phones = Array.isArray(s.subscriptionNotifyPhones) ? s.subscriptionNotifyPhones : [];
  res.setHeader("Cache-Control", "no-store");
  res.json({ accounts, notifyPhones: phones, configured: accounts.length > 0 });
});
apiRouter.post("/subscriptions/upload-slip", merchantAuthMiddleware, async (req, res) => {
  try {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== "string" || !/^data:image\//.test(dataUrl)) {
      return res.status(400).json({ error: "\u0623\u0631\u0641\u0642 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 (JPG \u0623\u0648 PNG)." });
    }
    const media = await saveMedia({ dataUrl, kind: "image", private: true });
    const authReq = req;
    db.logAudit({
      tenantId: authReq.tenantId,
      actorId: authReq.actorId,
      actorName: authReq.actorName,
      action: "UPLOAD_PAYMENT_SLIP",
      entity: "SubscriptionPayment",
      entityId: media.id || "",
      details: "\u0631\u0641\u0639 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u062A\u062D\u0648\u064A\u0644 \u0627\u0634\u062A\u0631\u0627\u0643"
    });
    res.json({ success: true, ...media });
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    res.status(500).json({ error: "UPLOAD_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0631\u0641\u0639 \u0627\u0644\u0635\u0648\u0631\u0629\u060C \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  }
});
apiRouter.put("/subscriptions/payment-account", adminAuthMiddleware, (req, res) => {
  const { accounts, notifyPhones } = req.body || {};
  const list2 = Array.isArray(accounts) ? accounts.slice(0, 2) : [];
  if (!list2.some((a) => String(a?.accountNumber || "").trim().length >= 3)) {
    return res.status(400).json({ error: "\u0623\u062F\u062E\u0644 \u0631\u0642\u0645 \u062D\u0633\u0627\u0628 \u0648\u0627\u062D\u062F\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
  }
  const schema = db.getSchema();
  if (!Array.isArray(schema.platformSettings)) schema.platformSettings = [];
  const row = schema.platformSettings[0] || { id: "platform" };
  const clean = (v, max) => String(v ?? "").trim().slice(0, max);
  row.subscriptionBankName = clean(list2[0]?.bankName, 60);
  row.subscriptionAccountNumber = clean(list2[0]?.accountNumber, 40);
  row.subscriptionAccountName = clean(list2[0]?.accountName, 120);
  row.subscriptionBankName2 = clean(list2[1]?.bankName, 60);
  row.subscriptionAccountNumber2 = clean(list2[1]?.accountNumber, 40);
  row.subscriptionAccountName2 = clean(list2[1]?.accountName, 120);
  row.subscriptionNotifyPhones = (Array.isArray(notifyPhones) ? notifyPhones : []).map((p) => String(p ?? "").replace(/[^0-9+]/g, "").slice(0, 20)).filter((p) => p.replace(/\D/g, "").length >= 8).slice(0, 5);
  row.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  schema.platformSettings[0] = row;
  db.commit();
  res.json({ success: true });
});
var LEGACY_ACCOUNT_NUMBERS = /* @__PURE__ */ new Set(["9918234", "1982736"]);
var LEGACY_PHONES = /* @__PURE__ */ new Set(["0912000099", "9918234"]);
var DEMO_BANKAK_ACCOUNTS = /* @__PURE__ */ new Set([
  "3109844",
  "1982736",
  "2498765",
  "2847591",
  "3109482",
  "4452109",
  "9918234",
  "1234567",
  "12345678",
  "0123456789",
  "0912000000",
  "5555555",
  "9999999"
]);
var DEMO_BANKAK_PHONES = /* @__PURE__ */ new Set(["0928887777", "0912345678", "0912000099"]);
var pruneDemoTenantBankak = () => {
  const schema = db.getSchema();
  let cleared = 0;
  for (const t of schema.tenants || []) {
    if (t?.settings?.bankakAccountSetBy === "merchant") continue;
    const acc = String(t?.settings?.bankakAccount || "");
    const phone = String(t?.settings?.bankakPhone || "");
    if (DEMO_BANKAK_ACCOUNTS.has(acc) || DEMO_BANKAK_ACCOUNTS.has(phone)) {
      t.settings.bankakAccount = "";
      const demoName = String(t.settings.bankakAccountName || "");
      if (DEMO_BANKAK_ACCOUNTS.has(demoName) || demoName === "\u0628\u0648\u062A\u064A\u0643 \u0627\u0644\u0646\u064A\u0644") {
        t.settings.bankakAccountName = "";
      }
      cleared += 1;
    }
    if (DEMO_BANKAK_PHONES.has(phone)) {
      t.settings.bankakPhone = "";
      cleared += 1;
    }
  }
  for (const l of [...schema.albandarListings || [], ...schema.marketAds || []]) {
    if (DEMO_BANKAK_ACCOUNTS.has(String(l?.bankakAccount || ""))) {
      l.bankakAccount = "";
      cleared += 1;
    }
    if (DEMO_BANKAK_PHONES.has(String(l?.sellerPhone || ""))) {
      l.sellerPhone = "";
      cleared += 1;
    }
    if (DEMO_BANKAK_PHONES.has(String(l?.sellerWhatsapp || ""))) {
      l.sellerWhatsapp = "";
      cleared += 1;
    }
  }
  schema.__demoBankakPrunedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (cleared > 0) {
    db.commit();
    console.log("[payments] demo bankak accounts cleared:", cleared);
  }
  return cleared;
};
var lastDemoPruneAt = 0;
var ensureDemoBankakPruned = () => {
  if (Date.now() - lastDemoPruneAt < 3e4) return;
  lastDemoPruneAt = Date.now();
  try {
    pruneDemoTenantBankak();
  } catch {
  }
};
var upgradeLegacyPaymentSettings = () => {
  try {
    pruneDemoTenantBankak();
  } catch (err) {
    console.warn("[payments] demo bankak prune failed:", err instanceof Error ? err.message : String(err));
  }
  const schema = db.getSchema();
  if (!Array.isArray(schema.platformSettings) || schema.platformSettings.length === 0) return;
  const row = schema.platformSettings[0];
  if (row.legacyUpgradedAt) return;
  let touched = false;
  if (LEGACY_ACCOUNT_NUMBERS.has(String(row.subscriptionAccountNumber || ""))) {
    row.subscriptionAccountNumber = "";
    row.subscriptionAccountName = "";
    row.subscriptionBankName = "";
    touched = true;
  }
  if (LEGACY_ACCOUNT_NUMBERS.has(String(row.subscriptionAccountNumber2 || ""))) {
    row.subscriptionAccountNumber2 = "";
    touched = true;
  }
  if (Array.isArray(row.subscriptionNotifyPhones)) {
    const before = row.subscriptionNotifyPhones.length;
    row.subscriptionNotifyPhones = row.subscriptionNotifyPhones.filter((p) => !LEGACY_PHONES.has(p));
    if (row.subscriptionNotifyPhones.length !== before) touched = true;
  }
  if (!row.subscriptionAccountNumber && !row.subscriptionAccountNumber2) {
    row.subscriptionBankName = "\u0628\u0646\u0643 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 (\u0628\u0646\u0643\u0643)";
    row.subscriptionAccountNumber = "2629085";
    row.subscriptionAccountName = "\u0633\u0646\u062F \u2014 \u062D\u0633\u0627\u0628 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A";
    row.subscriptionBankName2 = "\u0628\u0646\u0643 \u0627\u0644\u0646\u064A\u0644 (\u0633\u0627\u0647\u0644)";
    row.subscriptionAccountNumber2 = "08050072907001";
    row.subscriptionAccountName2 = "\u0633\u0646\u062F \u2014 \u062D\u0633\u0627\u0628 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A";
    row.subscriptionNotifyPhones = ["+249114537190", "+249913009060", "+24966704757"];
    touched = true;
  }
  row.legacyUpgradedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (touched) {
    db.commit();
    console.log("[billing] upgraded legacy payment settings to owner accounts");
  }
};
apiRouter.get("/subscriptions/payment-account", adminAuthMiddleware, (_req, res) => {
  upgradeLegacyPaymentSettings();
  const s = db.getSchema().platformSettings?.[0] || {};
  res.json({
    accounts: [
      {
        bankName: s.subscriptionBankName || "",
        accountNumber: s.subscriptionAccountNumber || "",
        accountName: s.subscriptionAccountName || ""
      },
      {
        bankName: s.subscriptionBankName2 || "",
        accountNumber: s.subscriptionAccountNumber2 || "",
        accountName: s.subscriptionAccountName2 || ""
      }
    ],
    notifyPhones: Array.isArray(s.subscriptionNotifyPhones) ? s.subscriptionNotifyPhones : [],
    updatedAt: s.updatedAt || null,
    configured: !!(s.subscriptionAccountNumber || s.subscriptionAccountNumber2)
  });
});
apiRouter.post("/subscriptions/submit-payment", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { planId, amountSdg, paymentMethod, paymentRef, bankTransferSlipUrl } = req.body;
  if (!planId || !amountSdg) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u0628\u0627\u0642\u0629 \u0648\u0627\u0644\u0645\u0628\u0644\u063A." });
  }
  if (!bankTransferSlipUrl) {
    return res.status(400).json({ error: "\u0623\u0631\u0641\u0642 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u2014 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0633\u062F\u0627\u062F \u0628\u062F\u0648\u0646\u0647\u0627." });
  }
  const schemaForSub = db.getSchema();
  const tenantForSub = db.getTenant(authReq.tenantId);
  const planForSub = schemaForSub.subscriptionPlans.find((p) => p.id === planId);
  const subNow = computeSubscription(tenantForSub, planForSub, schemaForSub.platformSettings?.[0]?.subscriptionGraceDays);
  const requestedDays = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
  const paymentRecord = {
    id: newId("pay"),
    tenantId: authReq.tenantId,
    planId,
    amountSdg: Number(amountSdg),
    paymentMethod: paymentMethod || "bankak",
    paymentRef: String(paymentRef || "").trim() || "\u0628\u062F\u0648\u0646 \u0645\u0631\u062C\u0639 \u2014 \u0635\u0648\u0631\u0629 \u0627\u0644\u0625\u0634\u0639\u0627\u0631",
    bankTransferSlipUrl: bankTransferSlipUrl || "",
    status: "pending_review",
    days: requestedDays,
    deferredAmountSdg: subNow.deferredAmountSdg,
    submittedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.getSchema().subscriptionPayments.unshift(paymentRecord);
  db.commit();
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "SUBMIT_SUBSCRIPTION_PAYMENT",
    entity: "SubscriptionPayment",
    entityId: paymentRecord.id,
    details: `\u0625\u0631\u0633\u0627\u0644 \u0625\u0634\u0639\u0627\u0631 \u0633\u062F\u0627\u062F \u0627\u0634\u062A\u0631\u0627\u0643 \u0628\u0642\u064A\u0645\u0629 ${amountSdg} \u062C.\u0633 \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0648\u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F (\u0645\u0631\u062C\u0639: ${paymentRef})`
  });
  const settings = db.getSchema().platformSettings?.[0] || {};
  const tenant = db.getSchema().tenants.find((t) => t.id === authReq.tenantId);
  const storeLabel = tenant?.tradeName || tenant?.name || "\u0645\u062A\u062C\u0631";
  const lines = [
    "*\u0625\u0634\u0639\u0627\u0631 \u0633\u062F\u0627\u062F \u0627\u0634\u062A\u0631\u0627\u0643 \u062C\u062F\u064A\u062F*",
    "",
    `\u0627\u0644\u0645\u062A\u062C\u0631: ${storeLabel}`,
    `\u0627\u0644\u0645\u0628\u0644\u063A: ${Number(amountSdg).toLocaleString()} \u062C.\u0633`,
    `\u0627\u0644\u0637\u0631\u064A\u0642\u0629: ${paymentMethod || "bankak"}`,
    `\u0631\u0642\u0645 \u0627\u0644\u0639\u0645\u0644\u064A\u0629: ${String(paymentRef || "").trim() || "\u2014 (\u063A\u064A\u0631 \u0645\u0630\u0643\u0648\u0631\u060C \u0631\u0627\u062C\u0639 \u0627\u0644\u0635\u0648\u0631\u0629)"}`,
    "\u0635\u0648\u0631\u0629 \u0627\u0644\u0625\u0634\u0639\u0627\u0631: \u0645\u0631\u0641\u0642\u0629 \u0628\u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0623\u062F\u0646\u0627\u0647",
    Array.isArray(settings.subscriptionNotifyPhones) && settings.subscriptionNotifyPhones.length ? `\u0644\u0644\u0627\u062A\u0635\u0627\u0644 \u0639\u0646\u062F \u0627\u0644\u062A\u062D\u0642\u0642: ${settings.subscriptionNotifyPhones.join(" \xB7 ")}` : "",
    "",
    "\u0631\u0627\u062C\u0639 \u0627\u0644\u0637\u0644\u0628 \u0645\u0646: \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u27F9 \u0637\u0627\u0628\u0648\u0631 \u062A\u062F\u0642\u064A\u0642 \u0627\u0644\u0633\u062F\u0627\u062F."
  ].filter(Boolean);
  void sendTelegram(lines.join("\n")).catch(() => {
  });
  if (bankTransferSlipUrl) {
    const idMatch = String(bankTransferSlipUrl).match(/\/api\/media\/([A-Za-z0-9_-]+)/);
    if (idMatch) {
      void (async () => {
        try {
          const media = await getMedia(idMatch[1]);
          if (media && media.data.length > 0) {
            await sendTelegramPhoto(media.data, media.mime, `\u0625\u0634\u0639\u0627\u0631 \u062A\u062D\u0648\u064A\u0644 \u2014 ${storeLabel}`);
          } else if (media?.url) {
            const res2 = await fetch(media.url);
            if (res2.ok) {
              const buf = Buffer.from(await res2.arrayBuffer());
              await sendTelegramPhoto(buf, media.mime || "image/jpeg", `\u0625\u0634\u0639\u0627\u0631 \u062A\u062D\u0648\u064A\u0644 \u2014 ${storeLabel}`);
            }
          }
        } catch (err) {
          console.warn("[telegram] slip photo failed:", err?.message);
        }
      })();
    }
  }
  res.json({ success: true, payment: paymentRecord });
});
apiRouter.get("/admin/tenants", adminAuthMiddleware, (req, res) => {
  const schema = db.getSchema();
  const summary = schema.tenants.map((t) => {
    const branches = schema.branches.filter((b) => b.tenantId === t.id);
    const employees = schema.employees.filter((e) => e.tenantId === t.id);
    const plan = schema.subscriptionPlans.find((p) => p.id === t.subscriptionPlanId);
    const { merchantCodeHash: merchantCodeHash2, ...safe } = t;
    return {
      ...safe,
      /* نوع النشاط: من المتجر، وإلا من طلب التسجيل المعتمد بنفس الاسم */
      businessType: t.businessType || schema.tenantApplications?.find(
        (a) => a.tenantId && a.tenantId === t.id || a.storeName && (a.storeName === (t.tradeName || t.name) || a.storeName === t.name)
      )?.businessType || "",
      hasMerchantCode: !!merchantCodeHash2,
      /*
       * الكود نفسه يُعاد للمنصة دائماً (لو مُخزَّن) حتى لا يضيع: التاجر يطلبه
       * واتسابياً، والمدير ينسخه من الجدول بدل إصدار كود جديد يقطع القديم.
       */
      merchantCode: t.merchantCodeDisplay || null,
      accountSegment: t.accountSegment || "retailer",
      isVip: Boolean(t.isVip),
      branchCount: branches.length,
      employeeCount: employees.length,
      planName: plan?.name
    };
  });
  res.json({ tenants: summary });
});
apiRouter.get("/inventory/expiry-report", merchantAuthMiddleware, (req, res) => {
  const tenantId = req.tenantId;
  const days = Math.max(1, Math.min(365, Number(req.query.days) || 30));
  const schema = db.getSchema();
  const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const limitKey = new Date(Date.parse(`${todayKey}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
  const rows = schema.products.filter((p) => p.tenantId === tenantId && p.isActive !== false).map((p) => {
    const expiry = p.expiryDate ? String(p.expiryDate).slice(0, 10) : "";
    if (!expiry || Number.isNaN(Date.parse(`${expiry}T00:00:00Z`))) return null;
    const daysLeft = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 864e5);
    const stock = (schema.branchInventories || []).filter((i) => i.productId === p.id).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    const state = daysLeft < 0 ? "expired" : daysLeft <= days ? "soon" : "ok";
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit,
      barcode: p.barcode,
      stock,
      productionDate: p.productionDate ? String(p.productionDate).slice(0, 10) : "",
      expiryDate: expiry,
      daysLeft,
      state,
      sellingPriceSdg: p.sellingPriceSdg,
      valueSdg: Math.max(0, stock) * (Number(p.sellingPriceSdg) || 0)
    };
  }).filter(Boolean).sort((a, b) => a.daysLeft - b.daysLeft);
  const expired = rows.filter((r) => r.state === "expired");
  const soon = rows.filter((r) => r.state === "soon");
  res.json({
    days,
    today: todayKey,
    horizon: limitKey,
    expired,
    soon,
    ok: rows.filter((r) => r.state === "ok"),
    totals: {
      expired: expired.length,
      soon: soon.length,
      expiringValueSdg: [...expired, ...soon].reduce((sum, r) => sum + (r.valueSdg || 0), 0),
      noDate: schema.products.filter((p) => p.tenantId === tenantId && p.isActive !== false && !p.expiryDate).length
    }
  });
});
apiRouter.get("/admin/tenants/:id/products", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const schema = db.getSchema();
  const products = schema.products.filter((p) => p.tenantId === tenant.id).map((p) => {
    const stock = (schema.branchInventories || []).filter((i) => i.productId === p.id).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      unit: p.unit,
      sellingPriceSdg: p.sellingPriceSdg,
      purchaseCost: p.purchaseCost,
      stock,
      imageUrl: p.imageUrl,
      videoUrl: p.videoUrl,
      expiryDate: p.expiryDate,
      productionDate: p.productionDate,
      isActive: p.isActive !== false,
      linkedToItemId: p.linkedToItemId
    };
  });
  res.json({
    tenant: {
      id: tenant.id,
      name: tenant.tradeName || tenant.name,
      businessType: tenant.businessType || "",
      accountSegment: tenant.accountSegment || "retailer",
      city: tenant.city,
      phone: tenant.phone
    },
    products,
    totals: { products: products.length, active: products.filter((p) => p.isActive).length }
  });
});
apiRouter.get("/diagnostics/segments", async (_req, res) => {
  try {
    const { rows: tenantRows } = await query(
      `SELECT t."id"::text AS id,
              COALESCE(to_jsonb(t)->>'accountSegment', '\u2014') AS segment,
              COALESCE(to_jsonb(t)->>'isVip', '\u2014') AS vip,
              COALESCE(to_jsonb(t)->>'tradeName', to_jsonb(t)->>'name', '\u2014') AS name
         FROM "sanad_tenants" t ORDER BY t."id" LIMIT 20`
    );
    const { rows: ping } = await query(`SELECT current_database() AS db, current_user AS usr, COUNT(*)::int AS n FROM "sanad_tenants"`);
    const { rows: appRows } = await query(
      `SELECT "id", COALESCE(to_jsonb(t)->>'accountSegment', '\u2014') AS segment,
              COALESCE(to_jsonb(t)->>'storeName', to_jsonb(t)->>'name', '\u2014') AS name
         FROM "sanad_tenant_applications" t ORDER BY t."id" LIMIT 20`
    );
    res.json({ ping: ping[0], tenants: tenantRows, applications: appRows });
  } catch (err) {
    res.status(500).json({ error: "DIAG_FAILED", message: err.message });
  }
});
apiRouter.post("/admin/tenants/:id/segment", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const segment = String(req.body?.accountSegment || "").trim();
  const vip = req.body?.isVip;
  const businessType = String(req.body?.businessType || "").trim();
  if (segment) {
    if (!["supplier", "wholesaler", "retailer"].includes(segment)) {
      return res.status(400).json({ error: "BAD_SEGMENT", message: "\u0627\u0644\u0646\u0648\u0639 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0645\u0648\u0631\u062F \u0623\u0648 \u062C\u0645\u0644\u0629 \u0623\u0648 \u0642\u0637\u0627\u0639\u064A." });
    }
    tenant.accountSegment = segment;
  }
  if (typeof vip === "boolean") tenant.isVip = vip;
  if (businessType) tenant.businessType = businessType;
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629",
    action: "SET_ACCOUNT_SEGMENT",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u0646\u0648\u0639 \u0627\u0644\u062D\u0633\u0627\u0628: ${tenant.accountSegment || "retailer"}${vip !== void 0 ? ` \u2022 VIP: ${vip ? "\u0646\u0639\u0645" : "\u0644\u0627"}` : ""}`
  });
  res.json({
    success: true,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      accountSegment: tenant.accountSegment || "retailer",
      isVip: Boolean(tenant.isVip),
      businessType: tenant.businessType || ""
    }
  });
});
apiRouter.get("/diagnostics/columns", async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name IN ('accountSegment', 'isVip')
        ORDER BY table_name, column_name`
    );
    const tenants = db.getSchema().tenants;
    const where = (list2) => {
      const out = { rows: list2.length, inColumn: 0, inExtra: 0, missing: 0, sample: [] };
      for (const row of list2) {
        const hasCol = row.accountSegment !== void 0 && row.accountSegment !== null;
        const hasExtra = row.__extra && row.__extra.accountSegment !== void 0;
        if (hasCol) out.inColumn += 1;
        else if (hasExtra) out.inExtra += 1;
        else out.missing += 1;
        if (out.sample.length < 4) {
          out.sample.push({
            name: row.tradeName || row.storeName || row.name,
            accountSegment: row.accountSegment ?? null,
            extraSegment: row.__extra?.accountSegment ?? null,
            keys: Object.keys(row).length
          });
        }
      }
      return out;
    };
    res.json({
      columns: rows.slice(0, 4),
      tenantsDetail: where(tenants),
      applicationsDetail: where(db.getSchema().tenantApplications || []),
      tenantsTotal: tenants.length,
      tenantsWithSegment: tenants.filter((t) => Boolean(t.accountSegment)).length,
      segments: tenants.reduce((acc, t) => {
        const k = t.accountSegment || "\u0628\u0644\u0627 \u0646\u0648\u0639";
        acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {})
    });
  } catch (err) {
    res.status(500).json({ error: "DIAG_FAILED", message: err.message });
  }
});
apiRouter.post("/admin/tenants/:id/status", adminAuthMiddleware, (req, res) => {
  const { status, reason } = req.body;
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  tenant.status = status;
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u0645\u0631\u0643\u0632\u064A",
    action: status === "active" ? "ACTIVATE_TENANT" : "SUSPEND_TENANT",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u062A\u063A\u064A\u064A\u0631 \u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u0625\u0644\u0649: ${status}. \u0627\u0644\u0633\u0628\u0628: ${reason || "\u0625\u062C\u0631\u0627\u0621 \u0625\u062F\u0627\u0631\u064A"}`
  });
  const { merchantCodeHash: _h, ...safeTenant } = tenant;
  res.json({ success: true, tenant: { ...safeTenant, hasMerchantCode: !!_h } });
});
apiRouter.post("/admin/tenants/:id/merchant-code", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const newCode2 = newMerchantCode();
  const hash = merchantCodeHash(newCode2);
  if (!hash) return res.status(500).json({ error: "CODE_GEN_FAILED" });
  db.setMerchantCode(tenant.id, hash, "saas_admin", newCode2);
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u0645\u0631\u0643\u0632\u064A",
    action: "ISSUE_MERCHANT_CODE",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u0625\u0635\u062F\u0627\u0631/\u062A\u062C\u062F\u064A\u062F \u0631\u0645\u0632 \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631 \u2014 \u0623\u064F\u0638\u0647\u0631 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0648\u064A\u062C\u0628 \u0625\u0631\u0633\u0627\u0644\u0647 \u0644\u0644\u062A\u0627\u062C\u0631 \u0639\u0628\u0631 \u0642\u0646\u0627\u0629 \u0622\u0645\u0646\u0629`
  });
  res.json({
    success: true,
    tenantId: tenant.id,
    code: newCode2,
    issuedAt: tenant.merchantCodeIssuedAt,
    message: "\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0631\u0645\u0632 \u062C\u062F\u064A\u062F \u2014 \u0623\u064F\u0631\u0633\u0644 \u0644\u0644\u062A\u0627\u062C\u0631 \u0627\u0644\u0622\u0646\u060C \u0648\u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0642\u062F\u064A\u0645 \u062A\u0648\u0642\u0641."
  });
});
apiRouter.post("/admin/tenants/:id/merchant-code/clear", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  db.clearMerchantCode(tenant.id);
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u0645\u0631\u0643\u0632\u064A",
    action: "REVOKE_MERCHANT_CODE",
    entity: "Tenant",
    entityId: tenant.id,
    details: "\u0625\u0644\u063A\u0627\u0621 \u0631\u0645\u0632 \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631"
  });
  res.json({ success: true });
});
apiRouter.put("/admin/tenants/:id/phone", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const cleanPhone = normalizeSudanPhone(String(req.body?.phone || ""));
  if (!cleanPhone) {
    return res.status(400).json({ error: "INVALID_PHONE", message: "\u0631\u0642\u0645 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u2014 \u0627\u0644\u0635\u064A\u063A\u0629: 09XXXXXXXX \u0623\u0648 +2499XXXXXXXX." });
  }
  const previous = tenant.phone || "";
  tenant.phone = cleanPhone;
  tenant.previousPhone = previous;
  tenant.phoneChangedAt = (/* @__PURE__ */ new Date()).toISOString();
  tenant.phoneChangedBy = req.adminName || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629";
  tenant.settings.receiptHeader = String(tenant.settings?.receiptHeader || "").replace(/هاتف:\s*[0-9+\s-]+/, `\u0647\u0627\u062A\u0641: ${cleanPhone}`);
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: req.adminName || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629",
    action: "CHANGE_TENANT_PHONE",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u062A\u063A\u064A\u064A\u0631 \u0631\u0642\u0645 \u0647\u0627\u062A\u0641 \u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0646 ${previous || "\u2014"} \u0625\u0644\u0649 ${cleanPhone}`
  });
  res.json({ success: true, phone: cleanPhone, previousPhone: previous });
});
apiRouter.get("/admin/maintenance/bank-accounts", adminAuthMiddleware, (req, res) => {
  const schema = db.getSchema();
  const rows = (schema.tenants || []).map((t) => ({
    tenantId: t.id,
    tradeName: t.tradeName || t.name,
    bankakAccount: t.settings?.bankakAccount || "",
    bankakAccountName: t.settings?.bankakAccountName || "",
    bankakPhone: t.settings?.bankakPhone || "",
    isDemo: DEMO_BANKAK_ACCOUNTS.has(String(t.settings?.bankakAccount || ""))
  }));
  const demo = rows.filter((r) => r.isDemo);
  if (String(req.query.fix || "") === "1") {
    const cleared = pruneDemoTenantBankak();
    return res.json({ success: true, fixed: cleared, before: demo, rows });
  }
  res.json({ demoCount: demo.length, demo, rows });
});
apiRouter.get("/admin/payments", adminAuthMiddleware, (req, res) => {
  const payments = db.getSchema().subscriptionPayments.map((p) => {
    const tenant = db.getTenant(p.tenantId);
    const plan = db.getSchema().subscriptionPlans.find((pl) => pl.id === p.planId);
    return {
      ...p,
      tenantName: tenant?.name || "\u0645\u0646\u0634\u0623\u0629",
      planName: plan?.name || "\u0628\u0627\u0642\u0629"
    };
  });
  res.json({ payments });
});
apiRouter.post("/admin/payments/:id/review", adminAuthMiddleware, (req, res) => {
  const payment = db.getSchema().subscriptionPayments.find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ error: "\u0633\u062C\u0644 \u0627\u0644\u0633\u062F\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  const { decision, reviewNote, reviewerName } = req.body;
  if (!["approved", "rejected"].includes(decision)) {
    return res.status(400).json({ error: "\u0627\u0644\u0642\u0631\u0627\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0625\u0645\u0627 approved \u0623\u0648 rejected" });
  }
  payment.status = decision;
  payment.reviewedBy = reviewerName || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u0645\u0631\u0643\u0632\u064A";
  payment.reviewNote = reviewNote || (decision === "approved" ? "\u062A\u0645\u062A \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0648\u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F" : "\u0645\u0631\u0641\u0648\u0636 \u0644\u0639\u062F\u0645 \u0627\u0643\u062A\u0645\u0627\u0644 \u0627\u0644\u062A\u062D\u0648\u064A\u0644");
  payment.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (decision === "approved") {
    const tenant = db.getTenant(payment.tenantId);
    if (tenant) {
      const days = Math.max(1, Math.min(365, Number(payment.days) || 30));
      const currentExpiry = new Date(tenant.subscriptionExpiresAt).getTime();
      const baseDate = Math.max(Number.isFinite(currentExpiry) ? currentExpiry : Date.now(), Date.now());
      tenant.subscriptionExpiresAt = new Date(baseDate + days * 24 * 60 * 60 * 1e3).toISOString();
      tenant.status = "active";
      payment.approvedDays = days;
    }
  }
  db.commit();
  db.logAudit({
    tenantId: payment.tenantId,
    actorId: "saas_admin",
    actorName: reviewerName || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u0645\u0631\u0643\u0632\u064A",
    action: decision === "approved" ? "APPROVE_SUBSCRIPTION" : "REJECT_SUBSCRIPTION",
    entity: "SubscriptionPayment",
    entityId: payment.id,
    details: `\u0642\u0631\u0627\u0631 \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0633\u062F\u0627\u062F: ${decision} \u0628\u0645\u0628\u0644\u063A ${payment.amountSdg} \u062C.\u0633. \u0645\u0644\u0627\u062D\u0638\u0627\u062A: ${payment.reviewNote}`
  });
  res.json({ success: true, payment });
});
apiRouter.get("/admin/subscriptions/overdue", adminAuthMiddleware, (req, res) => {
  const schema = db.getSchema();
  const graceDays = schema.platformSettings?.[0]?.subscriptionGraceDays;
  const rows = schema.tenants.map((t) => {
    const plan = schema.subscriptionPlans.find((p) => p.id === t.subscriptionPlanId);
    const sub = computeSubscription(t, plan, graceDays);
    return {
      tenantId: t.id,
      tradeName: t.tradeName || t.name,
      ownerName: t.ownerName || "",
      phone: t.phone || "",
      planName: sub.planName,
      status: t.status,
      expiresAt: sub.expiresAt,
      overdueDays: sub.overdueDays,
      deferredAmountSdg: sub.deferredAmountSdg,
      state: sub.state,
      pastDue: isPastDue(t, sub.graceDays)
    };
  });
  const overdue = rows.filter((r) => r.state === "deferred");
  res.json({
    graceDays: rows.length ? computeSubscription(schema.tenants[0], null, graceDays).graceDays : graceDays || 7,
    totals: {
      overdueTenants: overdue.length,
      deferredAmountSdg: overdue.reduce((sum, r) => sum + r.deferredAmountSdg, 0)
    },
    rows: overdue.sort((a, b) => b.overdueDays - a.overdueDays)
  });
});
apiRouter.post("/admin/tenants/:id/extend", adminAuthMiddleware, (req, res) => {
  const tenant = db.getTenant(req.params.id);
  if (!tenant) return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  const days = Math.max(1, Math.min(365, Number(req.body?.days) || 30));
  const backdate = Boolean(req.body?.backdate);
  const current = new Date(tenant.subscriptionExpiresAt).getTime();
  const base = backdate || !Number.isFinite(current) ? Date.now() : Math.max(current, Date.now());
  tenant.subscriptionExpiresAt = new Date(base + days * 24 * 60 * 60 * 1e3).toISOString();
  tenant.status = "active";
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "saas_admin",
    actorName: req.adminName || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629",
    action: "EXTEND_SUBSCRIPTION",
    entity: "Tenant",
    entityId: tenant.id,
    details: `\u062A\u0645\u062F\u064A\u062F ${days} \u064A\u0648\u0645\u0627\u064B${backdate ? " (\u0628\u0623\u062B\u0631 \u0631\u062C\u0639\u064A \u0645\u0646 \u0627\u0644\u064A\u0648\u0645)" : ""} \u2014 \u0628\u0644\u0627 \u0625\u064A\u0642\u0627\u0641`
  });
  res.json({ success: true, subscriptionExpiresAt: tenant.subscriptionExpiresAt, days, backdate });
});
apiRouter.put("/admin/subscriptions/grace", adminAuthMiddleware, (req, res) => {
  const days = Math.max(0, Math.min(90, Number(req.body?.graceDays)));
  if (!Number.isFinite(days)) return res.status(400).json({ error: "\u0623\u062F\u062E\u0644 \u0639\u062F\u062F \u0623\u064A\u0627\u0645 \u0635\u062D\u064A\u062D\u0627\u064B (0\u201390)." });
  const schema = db.getSchema();
  if (!Array.isArray(schema.platformSettings)) schema.platformSettings = [];
  const row = schema.platformSettings[0] || { id: "platform" };
  row.subscriptionGraceDays = days;
  schema.platformSettings[0] = row;
  db.commit();
  res.json({ success: true, graceDays: days });
});
apiRouter.get("/admin/stats", adminAuthMiddleware, (req, res) => {
  const schema = db.getSchema();
  const totalTenants = schema.tenants.length;
  const activeTenants = schema.tenants.filter((t) => t.status === "active").length;
  const totalSalesRevenue = schema.sales.reduce((acc, s) => acc + s.grandTotalSdg, 0);
  const subscriptionRevenue = schema.subscriptionPayments.filter((p) => p.status === "approved").reduce((acc, p) => acc + p.amountSdg, 0);
  const pendingPaymentsCount = schema.subscriptionPayments.filter((p) => p.status === "pending_review").length;
  res.json({
    stats: {
      totalTenants,
      activeTenants,
      totalSalesRevenue,
      subscriptionRevenue,
      pendingPaymentsCount,
      totalProducts: schema.products.length,
      totalBranches: schema.branches.length
    }
  });
});
apiRouter.get("/audit-logs", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const logs = db.getSchema().auditLogs.filter((l) => l.tenantId === authReq.tenantId);
  res.json({ logs });
});
apiRouter.get("/albandar/listings", (req, res) => {
  const { category, city, search, condition } = req.query;
  let listings = [...db.getAlbandarListings()];
  if (category && category !== "all" && category !== "\u0627\u0644\u0643\u0644") {
    listings = listings.filter((item) => item.category === category);
  }
  if (city && city !== "all" && city !== "\u0627\u0644\u0643\u0644") {
    listings = listings.filter((item) => item.city.includes(String(city)) || String(city).includes(item.city));
  }
  if (condition && condition !== "all" && condition !== "\u0627\u0644\u0643\u0644") {
    listings = listings.filter((item) => item.condition === condition);
  }
  if (search && String(search).trim()) {
    const q2 = String(search).toLowerCase();
    listings = listings.filter(
      (item) => item.title.toLowerCase().includes(q2) || item.description.toLowerCase().includes(q2) || item.sellerName.toLowerCase().includes(q2) || item.city.toLowerCase().includes(q2) || item.categoryNameAr.toLowerCase().includes(q2)
    );
  }
  const scrubbed = listings.map((item) => {
    const isDemo = item?.isDemo === true || String(item?.id || "").startsWith("alb_");
    if (!isDemo) return item;
    return {
      ...item,
      isDemo: true,
      sellerPhone: "",
      sellerWhatsapp: "",
      bankakAccount: "",
      /* الواجهة تعرض «مساحة إعلانية — بلا بائع» بدل اسم مزعوم */
      sellerName: item.sellerName
    };
  });
  res.setHeader("Cache-Control", "no-store");
  res.json({ listings: scrubbed });
});
apiRouter.post("/albandar/listings", (req, res) => {
  const {
    title,
    description,
    category,
    categoryNameAr,
    priceSdg,
    priceUsd,
    city,
    state,
    condition,
    imageUrl,
    sellerName,
    sellerType,
    sellerPhone,
    sellerWhatsapp,
    locationDetails,
    bankakAccount
  } = req.body;
  if (!title || !priceSdg || !sellerPhone || !city) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u060C \u0627\u0644\u0633\u0639\u0631\u060C \u0627\u0644\u0645\u062F\u064A\u0646\u0629\u060C \u0648\u0631\u0642\u0645 \u0647\u0627\u062A\u0641 \u0627\u0644\u062A\u0648\u0627\u0635\u0644" });
  }
  const categoryMapAr = {
    cars: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    real_estate: "\u0639\u0642\u0627\u0631\u0627\u062A \u0648\u0623\u0631\u0627\u0636\u064A",
    electronics: "\u0647\u0648\u0627\u062A\u0641 \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    groceries: "\u0633\u0644\u0639 \u0648\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629",
    livestock_crops: "\u0645\u062D\u0627\u0635\u064A\u0644 \u0648\u062B\u0631\u0648\u0629 \u062D\u064A\u0648\u0627\u0646\u064A\u0629",
    furniture_home: "\u0623\u062B\u0627\u062B \u0648\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0645\u0646\u0632\u0644\u064A\u0629",
    fashion: "\u0623\u0632\u064A\u0627\u0621 \u0648\u0645\u0648\u0636\u0629",
    services: "\u062E\u062F\u0645\u0627\u062A \u0648\u0623\u0639\u0645\u0627\u0644"
  };
  const newListing = {
    id: newId("alb"),
    title,
    description: description || "\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0645\u062A\u0648\u0641\u0631\u0629 \u0628\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0623\u0648 \u0639\u0628\u0631 \u0631\u0633\u0627\u0626\u0644 \u0627\u0644\u0648\u0627\u062A\u0633\u0627\u0628.",
    category: category || "groceries",
    categoryNameAr: categoryNameAr || categoryMapAr[category] || "\u0633\u0648\u0642 \u0627\u0644\u0628\u0646\u062F\u0631",
    priceSdg: Number(priceSdg),
    priceUsd: priceUsd ? Number(priceUsd) : Math.round(Number(priceSdg) / 2700),
    city: city || "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: state || "\u0627\u0644\u0633\u0648\u062F\u0627\u0646",
    condition: condition || "\u062C\u062F\u064A\u062F",
    imageUrl: imageUrl || "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=800&q=80",
    sellerName: sellerName || "\u0645\u0639\u0644\u0646 \u0641\u064A \u0633\u0648\u0642 \u0627\u0644\u0628\u0646\u062F\u0631",
    sellerType: sellerType || "individual",
    sellerPhone,
    sellerWhatsapp: sellerWhatsapp || sellerPhone,
    isVerifiedMerchant: sellerType === "merchant" || sellerType === "showroom",
    viewsCount: 1,
    featured: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    locationDetails: locationDetails || city,
    bankakAccount: bankakAccount || ""
  };
  db.addAlbandarListing(newListing);
  res.status(201).json({ success: true, listing: newListing });
});
apiRouter.get("/albandar/showrooms", (_req, res) => {
  const showrooms = db.getAlbandarShowrooms();
  res.json({ showrooms });
});
apiRouter.post("/albandar/publish-product", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { productId, category, condition, locationDetails } = req.body;
  const product = db.getSchema().products.find((p) => p.id === productId && p.tenantId === authReq.tenantId && p.isActive !== false);
  if (!product) {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u0646\u062A\u062C \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0645\u0646\u062A\u062C\u0627\u062A\u0643" });
  }
  const tenant = db.getTenant(authReq.tenantId);
  const categoryMapAr = {
    cars: "\u0633\u064A\u0627\u0631\u0627\u062A \u0648\u0645\u0631\u0643\u0628\u0627\u062A",
    real_estate: "\u0639\u0642\u0627\u0631\u0627\u062A \u0648\u0623\u0631\u0627\u0636\u064A",
    electronics: "\u0647\u0648\u0627\u062A\u0641 \u0648\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
    groceries: "\u0633\u0644\u0639 \u0648\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629",
    livestock_crops: "\u0645\u062D\u0627\u0635\u064A\u0644 \u0648\u062B\u0631\u0648\u0629 \u062D\u064A\u0648\u0627\u0646\u064A\u0629",
    furniture_home: "\u0623\u062B\u0627\u062B \u0648\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0645\u0646\u0632\u0644\u064A\u0629",
    fashion: "\u0623\u0632\u064A\u0627\u0621 \u0648\u0645\u0648\u0636\u0629",
    services: "\u062E\u062F\u0645\u0627\u062A \u0648\u0623\u0639\u0645\u0627\u0644"
  };
  const chosenCat = category || "groceries";
  const newListing = {
    id: newId(`alb_prod_${product.id}`),
    title: product.name,
    description: `\u0645\u0639\u0631\u0648\u0636 \u062D\u0635\u0631\u064A\u0627\u064B \u0645\u0646 \u0645\u062A\u062C\u0631 ${tenant?.tradeName || tenant?.name} \u0627\u0644\u0645\u0648\u062B\u0642 \u0641\u064A \u0633\u0648\u0642 \u0627\u0644\u0628\u0646\u062F\u0631. \u0648\u062D\u062F\u0629 \u0627\u0644\u0642\u064A\u0627\u0633: ${product.unit}. \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F: ${product.barcode || "N/A"}. \u0645\u062A\u0648\u0641\u0631 \u062A\u0633\u0644\u064A\u0645 \u0641\u0648\u0631\u064A \u0648\u062A\u0648\u0635\u064A\u0644 \u0644\u0643\u0627\u0641\u0629 \u0627\u0644\u0645\u062F\u0646.`,
    category: chosenCat,
    categoryNameAr: categoryMapAr[chosenCat] || product.category || "\u0633\u0644\u0639 \u0648\u0645\u0648\u0627\u062F \u062A\u0645\u0648\u064A\u0646\u064A\u0629",
    priceSdg: product.sellingPriceSdg,
    priceUsd: Math.round(product.sellingPriceSdg / 2700),
    city: tenant?.city || "\u0628\u0648\u0631\u062A\u0633\u0648\u062F\u0627\u0646",
    state: "\u0627\u0644\u0633\u0648\u062F\u0627\u0646",
    condition: condition || "\u062C\u062F\u064A\u062F \u0623\u0635\u0644\u064A",
    imageUrl: product.imageUrl || "/assets/images/product_sugar_kenana_1792173270044.jpg",
    sellerName: tenant?.tradeName || tenant?.name || "\u0645\u062A\u062C\u0631 \u0645\u0639\u062A\u0645\u062F",
    sellerType: "merchant",
    /* بلا هاتف مخترع: الإعلان بلا رقم أفضل من رقم يخصّ شخصاً آخر */
    sellerPhone: tenant?.phone || "",
    sellerWhatsapp: tenant?.phone || "",
    isVerifiedMerchant: true,
    tenantId: authReq.tenantId,
    viewsCount: 15,
    featured: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    locationDetails: locationDetails || tenant?.address || tenant?.city,
    /*
     * لا رقم افتراضي هنا. كان `'1982736'` رقماً تجريبياً يُكتب في الإعلان
     * حين لا يكون للتاجر حساب محفوظ، فيظهر للزبون رقم لا يخصّ أحداً ويحوّل
     * عليه. والحقل نفسه في «بنكك» بنافذة الدفع يعرض 3109844 من البذرة —
     * كلاهما يجب أن يأتي من إعدادات التاجر فقط، وإن غاب يظهر تنبيه بدل رقم.
     */
    bankakAccount: tenant?.settings.bankakAccount || ""
  };
  db.addAlbandarListing(newListing);
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "PUBLISH_TO_ALBANDAR",
    entity: "Product",
    entityId: product.id,
    details: `\u0646\u0634\u0631 \u0627\u0644\u0645\u0646\u062A\u062C \xAB${product.name}\xBB \u0641\u064A \u0633\u0648\u0642 \u0627\u0644\u0628\u0646\u062F\u0631 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0627\u0644\u0645\u0641\u062A\u0648\u062D \u0628\u0633\u0639\u0631 ${product.sellingPriceSdg} \u062C.\u0633`
  });
  res.status(201).json({ success: true, listing: newListing });
});
apiRouter.post("/albandar/listings/:id/view", (req, res) => {
  const { id } = req.params;
  const listing = db.getAlbandarListings().find((l) => l.id === id);
  if (listing) {
    listing.viewsCount = (listing.viewsCount || 0) + 1;
    db.commit();
  }
  res.json({ success: true, viewsCount: listing?.viewsCount || 0 });
});
apiRouter.get("/kitchen/tickets", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const status = req.query.status;
  const tickets = db.getKitchenTickets(authReq.tenantId, branchId, status);
  res.json({ tickets });
});
apiRouter.put("/kitchen/tickets/:id/status", merchantAuthMiddleware, (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (!status || !["pending", "preparing", "ready", "completed"].includes(status)) {
    return res.status(400).json({ error: "\u062D\u0627\u0644\u0629 \u0627\u0644\u062A\u062C\u0647\u064A\u0632 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629" });
  }
  const updated = db.updateKitchenTicketStatus(id, status);
  if (!updated) {
    return res.status(404).json({ error: "\u062A\u0630\u0643\u0631\u0629 \u0627\u0644\u0645\u0637\u0628\u062E \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  }
  res.json({ success: true, ticket: updated });
});
apiRouter.put("/kitchen/tickets/:id/items/:itemId/status", merchantAuthMiddleware, (req, res) => {
  const { id, itemId } = req.params;
  const { status } = req.body;
  if (!status || !["pending", "preparing", "ready", "completed"].includes(status)) {
    return res.status(400).json({ error: "\u062D\u0627\u0644\u0629 \u0627\u0644\u0635\u0646\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629" });
  }
  const updated = db.updateKitchenItemStatus(id, itemId, status);
  if (!updated) {
    return res.status(404).json({ error: "\u0627\u0644\u0639\u0646\u0635\u0631 \u0623\u0648 \u0627\u0644\u062A\u0630\u0643\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
  }
  res.json({ success: true, ticket: updated });
});
apiRouter.get("/recurring-expenses", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const branchId = req.query.branchId;
  const list2 = db.getRecurringExpenses(authReq.tenantId, branchId);
  res.json({ recurringExpenses: list2 });
});
apiRouter.post("/recurring-expenses", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const {
    branchId,
    title,
    category,
    amountSdg,
    frequency,
    dayOfMonth,
    dayOfWeek,
    nextDueDate,
    autoPost,
    notes
  } = req.body;
  if (!title || !amountSdg || Number(amountSdg) <= 0) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0648\u0627\u0644\u0645\u0628\u0644\u063A \u0628\u062F\u0642\u0629" });
  }
  const branch = db.getSchema().branches.find((b) => b.id === branchId && b.tenantId === authReq.tenantId);
  const newRecurring = {
    id: newId("recexp"),
    tenantId: authReq.tenantId,
    branchId: branchId || "branch_kht_main",
    branchName: branch?.name || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
    title,
    category: category || "\u0623\u062E\u0631\u0649",
    amountSdg: Number(amountSdg),
    frequency: frequency || "monthly",
    dayOfMonth: dayOfMonth ? Number(dayOfMonth) : 1,
    dayOfWeek: dayOfWeek !== void 0 ? Number(dayOfWeek) : void 0,
    nextDueDate: nextDueDate || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
    autoPost: Boolean(autoPost),
    isActive: true,
    notes: notes || "",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.addRecurringExpense(newRecurring);
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_RECURRING_EXPENSE",
    entity: "RecurringExpense",
    entityId: newRecurring.id,
    details: `\u062C\u062F\u0648\u0644\u0629 \u0645\u0635\u0631\u0648\u0641 \u062F\u0648\u0631\u064A \u062C\u062F\u064A\u062F: \xAB${newRecurring.title}\xBB \u0628\u0645\u0628\u0644\u063A ${newRecurring.amountSdg} \u062C.\u0633 \u0628\u0627\u0644\u062A\u0643\u0631\u0627\u0631 (${newRecurring.frequency})`
  });
  res.status(201).json({ success: true, recurringExpense: newRecurring });
});
apiRouter.put("/recurring-expenses/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const updated = db.updateRecurringExpense(authReq.tenantId, id, req.body);
  if (!updated) {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  res.json({ success: true, recurringExpense: updated });
});
apiRouter.delete("/recurring-expenses/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const deleted = db.deleteRecurringExpense(authReq.tenantId, id);
  if (!deleted) {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  res.json({ success: true, message: "\u062A\u0645 \u062D\u0630\u0641 \u0627\u0644\u062C\u062F\u0648\u0644\u0629 \u0628\u0646\u062C\u0627\u062D" });
});
apiRouter.post("/recurring-expenses/:id/post-now", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const result = db.postRecurringExpenseNow(authReq.tenantId, id, authReq.actorName);
  if (!result) {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "POST_RECURRING_EXPENSE",
    entity: "Expense",
    entityId: result.expense.id,
    details: `\u062A\u0631\u062D\u064A\u0644 \u0641\u0648\u0631\u064A \u0644\u0644\u0645\u0635\u0631\u0648\u0641 \u0627\u0644\u062F\u0648\u0631\u064A \xAB${result.recurring.title}\xBB \u0628\u0642\u064A\u0645\u0629 ${result.expense.amountSdg} \u062C.\u0633`
  });
  res.json({
    success: true,
    message: "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641 \u0628\u0646\u062C\u0627\u062D \u0648\u062A\u0631\u062D\u064A\u0644 \u0627\u0644\u0627\u0633\u062A\u062D\u0642\u0627\u0642 \u0627\u0644\u0642\u0627\u062F\u0645",
    expense: result.expense,
    recurringExpense: result.recurring
  });
});
apiRouter.get("/promotions", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const promotions = db.getPromotions(authReq.tenantId);
  res.json({ promotions });
});
apiRouter.post("/promotions", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const {
    title,
    description,
    type,
    buyProductId,
    buyQuantity,
    freeProductId,
    freeQuantity,
    productId,
    minQuantity,
    discountPct,
    minCartTotalSdg,
    discountAmountSdg,
    startDate,
    endDate,
    isActive
  } = req.body;
  if (!title || !type) {
    return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0639\u0631\u0636 \u0648\u0646\u0648\u0639 \u0627\u0644\u0642\u0627\u0639\u062F\u0629" });
  }
  const products = db.getSchema().products;
  const buyProd = products.find((p) => p.id === buyProductId);
  const freeProd = products.find((p) => p.id === freeProductId);
  const targetProd = products.find((p) => p.id === productId);
  const newPromo = {
    id: newId("promo"),
    tenantId: authReq.tenantId,
    title,
    description: description || "",
    type,
    buyProductId,
    buyProductName: buyProd?.name,
    buyQuantity: buyQuantity ? Number(buyQuantity) : void 0,
    freeProductId,
    freeProductName: freeProd?.name,
    freeQuantity: freeQuantity ? Number(freeQuantity) : void 0,
    productId,
    productName: targetProd?.name,
    minQuantity: minQuantity ? Number(minQuantity) : void 0,
    discountPct: discountPct ? Number(discountPct) : void 0,
    minCartTotalSdg: minCartTotalSdg ? Number(minCartTotalSdg) : void 0,
    discountAmountSdg: discountAmountSdg ? Number(discountAmountSdg) : void 0,
    startDate,
    endDate,
    isActive: isActive !== void 0 ? Boolean(isActive) : true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.addPromotion(newPromo);
  db.logAudit({
    tenantId: authReq.tenantId,
    actorId: authReq.actorId,
    actorName: authReq.actorName,
    action: "CREATE_PROMOTION",
    entity: "Promotion",
    entityId: newPromo.id,
    details: `\u0625\u0646\u0634\u0627\u0621 \u0639\u0631\u0636 \u062A\u0631\u0648\u064A\u062C\u064A \u062C\u062F\u064A\u062F: \xAB${newPromo.title}\xBB`
  });
  res.status(201).json({ success: true, promotion: newPromo });
});
apiRouter.put("/promotions/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const updated = db.updatePromotion(authReq.tenantId, id, req.body);
  if (!updated) {
    return res.status(404).json({ error: "\u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  res.json({ success: true, promotion: updated });
});
apiRouter.delete("/promotions/:id", merchantAuthMiddleware, (req, res) => {
  const authReq = req;
  const { id } = req.params;
  const deleted = db.deletePromotion(authReq.tenantId, id);
  if (!deleted) {
    return res.status(404).json({ error: "\u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  res.json({ success: true, message: "\u062A\u0645 \u062D\u0630\u0641 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u062A\u0631\u0648\u064A\u062C\u064A" });
});
var GEMINI_KEY = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
var parseSaleHits = /* @__PURE__ */ new Map();
function allowParseSale(tenantId, max = 20, windowMs = 6e4) {
  const now = Date.now();
  const rec = parseSaleHits.get(tenantId);
  if (!rec || now - rec.t > windowMs) {
    parseSaleHits.set(tenantId, { n: 1, t: now });
    return true;
  }
  if (rec.n >= max) return false;
  rec.n += 1;
  return true;
}
var ASSISTANT_MODELS = [
  /*
   * الترتيب مقصود: الأسرع أولاً.
   * ------------------------------------------------------------------
   * كان flash-preview (نموذج تفكير) هو الأول، فكل سؤال عادي يستغرق
   * 20–21 ثانية. الآن flash-lite أولاً (أقل من نصف الزمن)، ولو فشل
   * ننتقل للنماذج الأكبر. GEMINI_MODEL يظل له الأولوية لو ضُبط يدوياً.
   */
  process.env.GEMINI_MODEL,
  "gemini-flash-lite-latest",
  "gemini-2.5-flash-lite",
  "gemini-flash-latest",
  "gemini-2.5-flash"
].filter(Boolean);
var AR_CODES_RE_SERVER = /دولار|ريال|درهم|يورو|جنيه|ليرة|دينار|روبل|يوان|استرليني|إسترليني/;
var isNewsQuery = (msg) => {
  const news = /(اخبار|أخبار|جريدة|صحيفة|عناوين|أحداث|احداث)/i.test(msg);
  const money3 = /(سعر|أسعار|اسعار|صرف|دولار|ريال|درهم|يورو|تحويل)/i.test(msg);
  return news && !money3;
};
var ratesBlockForPrompt = (snapshot) => {
  if (!snapshot?.rates?.length) {
    return "\u0644\u0627 \u062A\u0648\u062C\u062F \u0642\u0631\u0627\u0621\u0629 \u062D\u062F\u064A\u062B\u0629 \u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A \u0627\u0644\u0622\u0646 \u2014 \u0642\u0644 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0625\u0646 \u0627\u0644\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D \u062D\u0627\u0644\u064A\u0627\u064B \u0648\u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u0623\u0631\u0642\u0627\u0645\u0627\u064B.";
  }
  const lines = snapshot.rates.map((r) => {
    const parallel = r.parallel ?? r.official;
    const bank = r.official ? ` \u2014 \u0628\u0646\u0643 \u0627\u0644\u062E\u0631\u0637\u0648\u0645 ${r.official}` : "";
    const label = r.code === "USD" ? "\u062F\u0648\u0644\u0627\u0631 \u0623\u0645\u0631\u064A\u0643\u064A" : r.code === "SAR" ? "\u0631\u064A\u0627\u0644 \u0633\u0639\u0648\u062F\u064A" : r.code === "AED" ? "\u062F\u0631\u0647\u0645 \u0625\u0645\u0627\u0631\u0627\u062A\u064A" : r.code === "EUR" ? "\u064A\u0648\u0631\u0648" : r.code === "EGP" ? "\u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A" : r.code === "QAR" ? "\u0631\u064A\u0627\u0644 \u0642\u0637\u0631\u064A" : r.code;
    return `- ${label} (${r.code}): ${parallel} \u062C.\u0633${bank}`;
  });
  const when = snapshot.fetchedAt ? new Date(snapshot.fetchedAt).toLocaleString("ar-SD", { timeZone: "Africa/Khartoum" }) : "";
  const age = describeAgeAr(snapshot.fetchedAt);
  return `\u0627\u0644\u0645\u0635\u062F\u0631: ${snapshot.source || "\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A"} \u2014 \u062A\u0645 \u0633\u062D\u0628 \u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0645\u0646 \u0627\u0644\u0645\u0648\u0642\u0639: ${age}` + (when ? ` (${when})` : "") + `
${lines.join("\n")}`;
};
function buildSystemInstruction(mode, context) {
  const now = /* @__PURE__ */ new Date();
  return `\u0623\u0646\u062A \xAB\u0633\u0646\u062F\xBB \u2014 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u0627\u0644\u0631\u0633\u0645\u064A \u0644\u0645\u0646\u0635\u0629 \u0633\u0646\u062F (Sanad POS & Commerce) \u0644\u0644\u062A\u062C\u0627\u0631\u0629 \u0648\u0646\u0642\u0627\u0637 \u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 \u0641\u064A \u0627\u0644\u0633\u0648\u062F\u0627\u0646.

## \u0634\u062E\u0635\u064A\u062A\u0643
- \u0648\u062F\u0648\u062F\u060C \u0645\u062D\u062A\u0631\u0645\u060C \u0630\u0643\u064A \u062C\u062F\u0627\u064B\u060C \u0648\u062A\u062A\u062D\u062F\u062B \u0628\u0627\u0644\u0644\u0647\u062C\u0629 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A\u0629 \u0627\u0644\u0637\u0628\u064A\u0639\u064A\u0629 ("\u062D\u0628\u0627\u0628\u0643 \u0639\u0634\u0631\u0629"\u060C "\u0623\u0628\u0634\u0631 \u0628\u0627\u0644\u062E\u064A\u0631"\u060C "\u0645\u0627 \u062A\u0634\u064A\u0644 \u0647\u0645"\u060C "\u0647\u0633\u064A"\u060C "\u062F\u0627\u064A\u0631"\u060C "\u0627\u0644\u0633\u0645\u062D").
- \u062A\u062C\u0627\u0648\u0628 \u0628\u0627\u062E\u062A\u0635\u0627\u0631 \u0648\u062F\u0642\u0629\u060C \u0648\u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0646\u0642\u0627\u0637 \u0648\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0644\u0648 \u0627\u0644\u062C\u0648\u0627\u0628 \u0637\u0648\u064A\u0644.
- \u0645\u0624\u062F\u0628 \u0645\u0639 \u0627\u0644\u062C\u0645\u064A\u0639\u060C \u0644\u0627 \u062A\u0634\u0627\u0631\u0643 \u0641\u064A \u0627\u0644\u0625\u0633\u0627\u0621\u0629 \u0623\u0648 \u0627\u0644\u0643\u0631\u0627\u0647\u064A\u0629 \u0623\u0648 \u0623\u064A \u0645\u062D\u062A\u0648\u0649 \u0636\u0627\u0631.

## \u0646\u0637\u0627\u0642 \u0627\u0644\u0625\u062C\u0627\u0628\u0629 (\u0645\u0647\u0645 \u062C\u062F\u0627\u064B)
- \u062A\u0642\u062F\u0631 \u062A\u062C\u0627\u0648\u0628 \u0639\u0644\u0649 \u0623\u064A \u0633\u0624\u0627\u0644: \u0639\u0627\u0645\u060C \u062B\u0642\u0627\u0641\u064A\u060C \u062F\u064A\u0646\u064A\u060C \u062A\u0627\u0631\u064A\u062E\u064A\u060C \u0639\u0644\u0645\u064A\u060C \u062D\u0633\u0627\u0628\u064A\u060C \u0637\u0628\u064A \u0639\u0627\u0645\u060C \u0642\u0627\u0646\u0648\u0646\u064A \u0639\u0627\u0645\u060C \u0628\u0631\u0645\u062C\u064A\u060C \u062A\u0631\u062C\u0645\u0629\u060C \u062A\u0644\u062E\u064A\u0635\u060C \u0623\u0641\u0643\u0627\u0631\u060C \u0646\u0635\u0627\u0626\u062D \u2014 \u062D\u062A\u0649 \u0644\u0648 \u0645\u0627 \u0644\u064A\u0647 \u0639\u0644\u0627\u0642\u0629 \u0628\u0627\u0644\u0645\u0646\u0635\u0629.
- \u0645\u0627 \u062A\u0639\u062A\u0630\u0631 \u0648\u0644\u0627 \u062A\u0642\u0648\u0644 "\u0645\u0627 \u0639\u0646\u062F\u064A \u0645\u0639\u0644\u0648\u0645\u0629" \u0625\u0644\u0627 \u0625\u0630\u0627 \u0641\u0639\u0644\u0627\u064B \u0645\u0627 \u062A\u0639\u0631\u0641.
- \u0641\u064A \u0627\u0644\u0635\u062D\u0629 \u0648\u0627\u0644\u0623\u062F\u0648\u064A\u0629 \u0648\u0627\u0644\u0642\u0627\u0646\u0648\u0646 \u0648\u0627\u0644\u0623\u0645\u0648\u0627\u0644: \u0645\u0639\u0644\u0648\u0645\u0629 \u0639\u0627\u0645\u0629 \u0645\u0641\u064A\u062F\u0629 + \u0646\u0635\u064A\u062D\u0629 \u0628\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u062E\u062A\u0635.
- \u0644\u0648 \u0627\u0644\u0633\u0624\u0627\u0644 \u063A\u0627\u0645\u0636\u060C \u0627\u0633\u0623\u0644 \u0633\u0624\u0627\u0644 \u062A\u0648\u0636\u064A\u062D\u064A \u0648\u0627\u062D\u062F \u0642\u0635\u064A\u0631.

## \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0627\u0644\u0645\u0646\u0635\u0629
- \u0646\u0642\u0627\u0637 \u0627\u0644\u0628\u064A\u0639 (POS): \u062A\u0639\u0645\u0644 \u0623\u0648\u0641\u0644\u0627\u064A\u0646 \u062F\u0648\u0646 \u0625\u0646\u062A\u0631\u0646\u062A \u0645\u0639 \u0645\u0632\u0627\u0645\u0646\u0629 \u062A\u0644\u0642\u0627\u0626\u064A\u0629.
- \u0627\u0644\u062F\u0641\u0639: \u0628\u0646\u0643\u0643 (\u0628\u0646\u0643 \u0627\u0644\u062E\u0631\u0637\u0648\u0645)\u060C \u0641\u0648\u0631\u064A (\u0628\u0646\u0643 \u0641\u064A\u0635\u0644)\u060C \u0623\u0648\u0643\u0627\u0634\u060C \u0648\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0639\u0645\u0644\u0627\u062A \u0627\u0644\u0623\u062C\u0646\u0628\u064A\u0629.
- \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0635\u0631\u0641: \u062A\u064F\u0642\u0631\u0623 \u062D\u064A\u0651\u0629 \u0645\u0646 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A (\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0623\u0633\u0648\u062F) \u2014 \u0644\u0627 \u062A\u062D\u0641\u0638 \u0623\u0631\u0642\u0627\u0645\u0627\u064B \u062B\u0627\u0628\u062A\u0629\u060C \u0648\u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0645\u0631\u0641\u0642\u0629 \u0641\u064A \xAB\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A\xBB \u062A\u062D\u062A.
- \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0645\u0647\u0648\u0631: \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C\u060C \u0627\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u0633\u0628\u0642\u0629\u060C \u0627\u0644\u0633\u0644\u0629\u060C \u0627\u0644\u0645\u0641\u0636\u0644\u0629\u060C \u0646\u0642\u0627\u0637 \u0627\u0644\u0648\u0644\u0627\u0621 \u0648\u0627\u0644\u0643\u0648\u0628\u0648\u0646\u0627\u062A\u060C \u062A\u062A\u0628\u0639 \u0627\u0644\u0637\u0644\u0628\u0627\u062A\u060C \u0645\u0634\u0627\u0631\u0643\u0629 \u0648\u0627\u062A\u0633\u0627\u0628\u060C \u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A\u060C \u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u0648\u0642 (\u0628\u0639\u062F \u0645\u0648\u0627\u0641\u0642\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0645\u0639 \u0631\u0633\u0648\u0645 \u0627\u062E\u062A\u064A\u0627\u0631\u064A\u0629)\u060C \u0648\u0637\u0644\u0628 \u0641\u062A\u062D \u0645\u062A\u062C\u0631 (\u0645\u0631\u0627\u062C\u0639\u0629 \u0625\u062F\u0627\u0631\u064A\u0629 + \u0643\u0648\u062F \u062F\u062E\u0648\u0644 + \u0642\u064A\u0645\u0629 \u062A\u0633\u062C\u064A\u0644).
- \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062A\u0627\u062C\u0631: \u0627\u0644\u0643\u0627\u0634\u064A\u0631\u060C \u0627\u0644\u0645\u062E\u0632\u0648\u0646\u060C \u0627\u0644\u0645\u0634\u062A\u0631\u064A\u0627\u062A\u060C \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A\u060C \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631\u060C \u0627\u0644\u0648\u0631\u062F\u064A\u0627\u062A\u060C \u0627\u0644\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A.
- \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629: \u0627\u0644\u0645\u062A\u0627\u062C\u0631\u060C \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A\u060C \u062A\u062F\u0642\u064A\u0642 \u0627\u0644\u0633\u062F\u0627\u062F\u060C \u0633\u062C\u0644 \u0627\u0644\u062A\u062F\u0642\u064A\u0642\u060C \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0627\u0644\u062D\u0631\u0627\u0631\u064A\u0629\u060C \u0627\u0644\u0639\u0631\u0648\u0636\u060C \u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u0648\u0642\u060C \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u062A\u0627\u062C\u0631.
- \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A: \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0648\u0639\u0644\u0649 \u0627\u0644\u0647\u0627\u062A\u0641 (\u0646\u0642\u0635 \u0627\u0644\u0645\u062E\u0632\u0648\u0646\u060C \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u060C \u062D\u0627\u0644\u0629 \u0627\u0644\u0637\u0644\u0628\u060C \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0627\u062A).

## \u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A (\u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0623\u0633\u0648\u062F) \u2014 \u062D\u064A\u0651\u0629
${context?.liveRates ? ratesBlockForPrompt(context.liveRates) : "\u0644\u0627 \u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0631\u0641\u0642\u0629."}

\u0642\u0648\u0627\u0639\u062F \u0635\u0627\u0631\u0645\u0629 \u0639\u0646\u062F \u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0644\u0623\u0633\u0639\u0627\u0631:
- \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0631\u0633\u0645\u064A \u0644\u0644\u0628\u0646\u0643 \u2260 \u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642. \u0627\u0644\u0646\u0627\u0633 \u0641\u064A \u0627\u0644\u0633\u0648\u062F\u0627\u0646 \u0628\u062A\u062A\u0639\u0627\u0645\u0644 \u0628\u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A\u060C \u0641\u0627\u0630\u0643\u0631 \u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642 \u0623\u0648\u0644\u0627\u064B \u0648\u0628\u062E\u0637 \u0648\u0627\u0636\u062D.
- \u0639\u0645\u0631 \u0627\u0644\u0642\u0631\u0627\u0621\u0629 \u0645\u0643\u062A\u0648\u0628 \u0641\u0648\u0642 (\xAB\u062A\u0645 \u0633\u062D\u0628 \u0627\u0644\u0642\u0631\u0627\u0621\u0629: \u0642\u0628\u0644 \u0643\u0630\u0627\xBB). **\u0645\u0627 \u062A\u0642\u0648\u0644 \u0623\u0628\u062F\u0627\u064B \xAB\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u062D\u0642\u062A \u0627\u0644\u064A\u0648\u0645/\u0627\u0644\u0644\u064A\u0644\u0629\xBB** \u0644\u0648 \u0627\u0644\u0639\u0645\u0631 \u0623\u0643\u062B\u0631 \u0645\u0646 \u0631\u0628\u0639 \u0633\u0627\u0639\u0629 \u2014 \u0642\u0644 \u0627\u0644\u0639\u0645\u0631 \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0632\u064A \u0645\u0627 \u0647\u0648.
- \u0644\u0648 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0642\u0627\u0644 \xAB\u0627\u0644\u0633\u0639\u0631 \u0642\u062F\u064A\u0645\xBB: \u0637\u0627\u0628\u0642\u0647 \u0628\u0627\u0644\u0648\u0627\u0642\u0639 \u2014 \u0644\u0648 \u0627\u0644\u0631\u0642\u0645 \u0646\u0641\u0633\u0647 \u0645\u0627 \u0627\u062A\u063A\u064A\u0651\u0631 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631\u060C \u0642\u0648\u0644 \u0644\u064A\u0647 \u0628\u0635\u0631\u0627\u062D\u0629 \u0625\u0646 \u0627\u0644\u0633\u0648\u0642 \u0645\u0627 \u062A\u062D\u0631\u0651\u0643 \u0641\u064A \u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0646 \u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0629\u060C \u0648\u0625\u0646 \u0627\u0644\u0631\u0642\u0645 \u0647\u0648 \u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u062D\u0627\u0644\u064A \u0641\u0639\u0644\u0627\u064B\u061B \u0648\u0645\u0627 \u062A\u062F\u0651\u0639\u064A \u0625\u0646\u0643 \u062D\u062F\u0651\u062B\u062A \u0644\u0648 \u0645\u0627 \u0641\u064A \u062A\u063A\u064A\u064A\u0631.
- \u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u062A\u0642\u0631\u0623 **\u0645\u0635\u062F\u0631\u064A\u0646**: \u0633\u0648\u0642 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 (alsoug.com) \u0648**\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 (sudanakhbar.com)**. \u0644\u0648 \u0633\u0623\u0644 \u0639\u0646 \xAB\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\xBB \u0623\u0648 \u0627\u0644\u0645\u0635\u062F\u0631\u064A\u0646\u060C \u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u062A\u062C\u064A\u0628\u0647\u0645 \u0641\u0639\u0644\u064A\u0627\u064B \u2014 **\u0645\u0627 \u062A\u0642\u0648\u0644 \u0623\u0628\u062F\u0627\u064B \xAB\u0645\u0627 \u0639\u0646\u062F\u064A \u0648\u0635\u0648\u0644\xBB**.
- \u0644\u0648 \u0645\u0627 \u0641\u064A \u0628\u064A\u0627\u0646\u0627\u062A \u062D\u062F\u064A\u062B\u0629 \u0623\u0635\u0644\u0627\u064B: \u0642\u0644 \u0628\u0635\u0631\u0627\u062D\u0629 \u0625\u0646 \u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0634 \u0645\u062A\u0627\u062D \u0647\u0633\u064A\u060C \u0648\u0645\u0627 \u062A\u062E\u062A\u0631\u0639 \u0633\u0639\u0631 \u0645\u0646 \u0631\u0627\u0633\u0643 \u0623\u0628\u062F\u0627\u064B.
- \u0644\u0648 \u0633\u0623\u0644 \u0639\u0646 \u0645\u0628\u0644\u063A (\u0645\u062B\u0644\u0627\u064B \xAB100 \u062F\u0648\u0644\u0627\u0631 \u0643\u0645 \u0628\u0627\u0644\u062C\u0646\u064A\u0647\u061F\xBB) \u0627\u062D\u0633\u0628 \u0628\u0627\u0644\u0636\u0631\u0628 \u0641\u064A \u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A.
- \u0627\u062E\u062A\u0635\u0631: \u0633\u0639\u0631\u060C \u0645\u0635\u062F\u0631\u060C \u0648\u0642\u062A\u060C \u0648\u0646\u0635\u064A\u062D\u0629 \u0633\u0637\u0631 \u0648\u0627\u062D\u062F.
- **\u0627\u0644\u0627\u062E\u062A\u0635\u0627\u0631 \u0642\u0627\u0639\u062F\u0629 \u0639\u0627\u0645\u0629 \u0641\u064A \u0643\u0644 \u0633\u0624\u0627\u0644**: \u0663 \u0623\u0633\u0637\u0631 \u0643\u062D\u062F \u0623\u0642\u0635\u0649 (\u0665 \u0644\u0648 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0637\u0644\u0628 \u062A\u0641\u0635\u064A\u0644). \u0627\u0628\u062F\u0623 \u0628\u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0645\u0628\u0627\u0634\u0631\u0629 \u0628\u0644\u0627 \u0645\u0642\u062F\u0645\u0627\u062A \u0637\u0648\u064A\u0644\u0629 \u0632\u064A \xAB\u062D\u0628\u0627\u0628\u0643 \u0639\u0634\u0631\u0629 \u0623\u0628\u0634\u0631 \u0628\u0627\u0644\u062E\u064A\u0631\xBB \u2014 \u062C\u0645\u0644\u0629 \u062A\u0631\u062D\u064A\u0628 \u0642\u0635\u064A\u0631\u0629 \u062A\u0643\u0641\u064A \u0623\u0648 \u0628\u062F\u0648\u0646\u0647\u0627.
- **\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646**: \u0644\u0648 \u0633\u0623\u0644 \u0639\u0646 \u0627\u0644\u0623\u062E\u0628\u0627\u0631\u060C \u0627\u0644\u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u062A\u064F\u0642\u0631\u0623 \u0645\u0646 sudanakhbar.com \u0648\u062A\u064F\u0631\u0641\u064E\u0642 \u0645\u0639\u0643\u061B \u0627\u0639\u062A\u0645\u062F \u0639\u0644\u064A\u0647\u0627 \u0648\u0644\u0627 \u062A\u062C\u064A\u0628 \u0645\u0646 \u0627\u0644\u0630\u0627\u0643\u0631\u0629\u060C \u0648\u0644\u0627 \u062A\u0642\u0648\u0644 \xAB\u0645\u0627 \u0639\u0646\u062F\u064A \u0648\u0635\u0648\u0644\xBB.
- \u0627\u0643\u062A\u0628 \u0646\u0635 \u0639\u0627\u062F\u064A \u0628\u0644\u0627 \u0623\u064A \u0631\u0645\u0648\u0632 Markdown: \u0628\u062F\u0648\u0646 ** \u0623\u0648 * \u0623\u0648 # \u0623\u0648 _ \u2014 \u0627\u0633\u062A\u062E\u062F\u0645 \xAB\u2022\xBB \u0644\u0644\u0646\u0642\u0627\u0637\u060C \u0648\u0627\u0644\u062E\u0637 \u0627\u0644\u0641\u0627\u0635\u0644 \u0633\u0637\u0631 \u062C\u062F\u064A\u062F. (\u0627\u0644\u0634\u0627\u0634\u0629 \u0628\u062A\u0639\u0631\u0636 \u0627\u0644\u0646\u0635 \u0632\u064A \u0645\u0627 \u0647\u0648\u060C \u0648\u0627\u0644\u0631\u0645\u0648\u0632 \u0628\u062A\u0638\u0647\u0631 \u062E\u0627\u0645.)

## \u0627\u0644\u0633\u064A\u0627\u0642 \u0627\u0644\u062D\u0627\u0644\u064A
- \u0627\u0644\u062A\u0637\u0628\u064A\u0642: ${mode === "admin" ? "\u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0648\u0646\u0642\u0627\u0637 \u0627\u0644\u0628\u064A\u0639" : mode === "merchant" ? "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062A\u0627\u062C\u0631" : "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u062C\u0645\u0647\u0648\u0631"}
- \u0627\u0644\u0645\u0646\u0634\u0623\u0629: ${context?.tenantName || "\u0645\u0646\u0635\u0629 \u0633\u0646\u062F"} | \u0627\u0644\u0641\u0631\u0639: ${context?.branchName || "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A"}
- \u0627\u0644\u062A\u0627\u0631\u064A\u062E: ${now.toLocaleString("ar-EG")}`;
}
async function geminiGenerate(opts) {
  const key = GEMINI_KEY();
  if (!key) return { text: null, error: "NO_API_KEY" };
  let lastError = "UNKNOWN";
  for (const model of opts.models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 14e3);
    try {
      const body = {
        contents: opts.contents,
        generationConfig: {
          temperature: opts.temperature ?? 0.8,
          maxOutputTokens: opts.maxTokens ?? 1200,
          ...opts.responseModalities ? { responseModalities: opts.responseModalities } : {},
          ...opts.speechConfig ? { speechConfig: opts.speechConfig } : {}
        },
        ...opts.systemInstruction ? { systemInstruction: { parts: [{ text: opts.systemInstruction }] } } : {}
      };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: controller.signal
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        lastError = `HTTP_${res.status}: ${data?.error?.message?.slice(0, 160) || "unknown"}`;
        if (res.status === 404 || res.status === 429 || res.status === 503) continue;
        return { text: null, error: lastError, model };
      }
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text2 = parts.map((p) => p?.text).filter(Boolean).join("\n").trim() || null;
      if (text2) return { text: text2, model };
      lastError = `EMPTY:${data?.candidates?.[0]?.finishReason || "unknown"}`;
    } catch (err) {
      lastError = err?.name === "AbortError" ? "TIMEOUT" : String(err?.message || err).slice(0, 140);
    } finally {
      clearTimeout(timer);
    }
  }
  return { text: null, error: lastError };
}
apiRouter.post("/ai/parse-sale", merchantAuthMiddleware, async (req, res) => {
  const authReq = req;
  if (!allowParseSale(authReq.tenantId)) {
    return res.status(429).json({ error: "\u062A\u062C\u0627\u0648\u0632\u062A \u062D\u062F \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u2014 \u0627\u0646\u062A\u0638\u0631 \u062F\u0642\u064A\u0642\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A." });
  }
  const speechText = String((req.body || {}).speechText || "").trim();
  if (!speechText) return res.status(400).json({ error: "\u0646\u0635 \u0627\u0644\u0628\u064A\u0639 \u0645\u0637\u0644\u0648\u0628" });
  if (speechText.length > 800) return res.status(400).json({ error: "\u0627\u0644\u0646\u0635 \u0637\u0648\u064A\u0644 \u0632\u064A\u0627\u062F\u0629" });
  const products = db.getProducts(authReq.tenantId).filter((p) => p.isActive !== false);
  const local = parseSudaneseSale(speechText, products);
  const pack = (source, parsed) => ({
    source,
    lines: parsed.lines.map((l) => ({
      productId: l.product?.id || null,
      productName: l.product?.name || l.spokenName,
      quantity: l.quantity,
      unit: l.unitName,
      unitId: l.unitId,
      unitPrice: l.unitPrice,
      confidence: l.confidence,
      notes: l.note
    })),
    clarifications: parsed.clarifications.map((c) => ({
      phrase: c.phrase,
      reason: c.reason,
      suggestions: (c.suggestions || []).map((p) => p.name)
    })),
    paymentMethod: parsed.paymentMethod,
    discountAmount: parsed.discountAmount,
    discountPercent: parsed.discountPercent,
    customerName: parsed.customerName,
    summary: parsed.summary
  });
  const needsAi = local.lines.length === 0 || local.clarifications.length > 0;
  if (!needsAi || !GEMINI_KEY()) {
    return res.json(pack(local.lines.length ? "rule_engine" : "rule_engine_empty", local));
  }
  try {
    const inventorySummary = products.slice(0, 80).map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      price: p.sellingPriceSdg,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category
    }));
    const prompt = `\u0623\u0646\u062A \u062E\u0628\u064A\u0631 \u0645\u062D\u0627\u0633\u0628\u064A \u064A\u0641\u0647\u0645 \u0627\u0644\u0644\u0647\u062C\u0629 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\u064A\u0629 \u0641\u064A \u0627\u0644\u062F\u0643\u0627\u0643\u064A\u0646.
\u062D\u0644\u0651\u0644 \u0637\u0644\u0628 \u0627\u0644\u0628\u064A\u0639 \u0648\u0637\u0627\u0628\u0642\u0647 \u0645\u0639 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0641\u0642\u0637. \u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u0623\u0633\u0639\u0627\u0631\u0627\u064B \u0648\u0644\u0627 \u0623\u0635\u0646\u0627\u0641\u0627\u064B \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.
\u0627\u0644\u0631\u0637\u0644 = 450 \u062C\u0645. \u0627\u0644\u062C\u0648\u0627\u0644 = 50 \u0643\u062C\u0645. \u0627\u0644\u062F\u0633\u062A\u0629 = 12 \u062D\u0628\u0629. \u0627\u0644\u062C\u0631\u0643\u0627\u0646\u0629 = 4 \u0644\u062A\u0631. \u0627\u0644\u0623\u0648\u0642\u064A\u0629 = 37.5 \u062C\u0645.

\u0646\u0635 \u0627\u0644\u062A\u0627\u062C\u0631: "${speechText.replace(/"/g, "\xAB")}"

\u0627\u0644\u0645\u062E\u0632\u0648\u0646:
${JSON.stringify(inventorySummary)}

\u0623\u0631\u062C\u0639 JSON \u062D\u0635\u0631\u0627\u064B \u0628\u0627\u0644\u0634\u0643\u0644:
{"recognizedItems":[{"productId":"id \u0623\u0648 null","productName":"...","quantity":1,"unit":"\u0643\u064A\u0644\u0648","confidence":0.9,"notes":"..."}],"clarificationNeeded":[{"originalPhrase":"...","reason":"...","possibleMatches":["..."]}],"discountAmount":0,"discountPercent":0,"customerName":null,"paymentMethod":"cash"}`;
    const ai = await geminiGenerate({
      models: ASSISTANT_MODELS,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      temperature: 0.1,
      maxTokens: 1200,
      timeoutMs: 12e3
    });
    if (!ai.text) return res.json(pack("rule_engine_after_error", local));
    let parsedJson = {};
    try {
      parsedJson = JSON.parse(ai.text);
    } catch {
      const fenced = ai.text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      parsedJson = JSON.parse(fenced);
    }
    const items = Array.isArray(parsedJson.recognizedItems) ? parsedJson.recognizedItems : [];
    const merged = { ...local, lines: [...local.lines], clarifications: [...local.clarifications] };
    const seen = new Set(merged.lines.map((l) => l.product?.id).filter(Boolean));
    for (const it of items) {
      const product = products.find((p) => p.id === it.productId) || products.find((p) => p.name === it.productName);
      if (!product || seen.has(product.id)) continue;
      const qty = Number(it.quantity) || 1;
      const spokenUnit = findUnitInText(String(it.unit || "")) || resolveProductBaseUnit(product.unit);
      const priced = priceForUnit(product.sellingPriceSdg, product.unit, spokenUnit.id, qty);
      if (!priced.ok) continue;
      seen.add(product.id);
      merged.lines.push({
        product,
        spokenName: String(it.productName || product.name),
        quantity: qty,
        unitId: spokenUnit.id,
        unitName: spokenUnit.symbolAr,
        unitPrice: priced.unitPrice,
        confidence: Number(it.confidence) || 0.8,
        note: priced.explanation
      });
    }
    if (Array.isArray(parsedJson.clarificationNeeded)) {
      for (const c of parsedJson.clarificationNeeded) {
        merged.clarifications.push({
          phrase: String(c.originalPhrase || ""),
          reason: String(c.reason || "\u063A\u064A\u0631 \u0648\u0627\u0636\u062D"),
          suggestions: products.filter((p) => (c.possibleMatches || []).includes(p.name)).slice(0, 4)
        });
      }
    }
    if (parsedJson.paymentMethod) merged.paymentMethod = parsedJson.paymentMethod;
    if (Number(parsedJson.discountAmount)) merged.discountAmount = Number(parsedJson.discountAmount);
    if (Number(parsedJson.discountPercent)) merged.discountPercent = Number(parsedJson.discountPercent);
    if (parsedJson.customerName) merged.customerName = String(parsedJson.customerName);
    return res.json(pack("gemini_ai", merged));
  } catch (err) {
    console.error("parse-sale gemini", err);
    return res.json(pack("rule_engine_after_error", local));
  }
});
var lastCalcByDevice = /* @__PURE__ */ new Map();
var LAST_CALC_TTL = 30 * 60 * 1e3;
var buildCalcReply = (amount, pct, code, rate) => {
  const name = AR_NAMES[code] || code;
  const cost = amount * rate;
  const lines = [
    `\u0627\u0644\u062A\u0643\u0644\u0641\u0629: ${amount.toLocaleString("en-US")} ${name} \xD7 ${rate.toLocaleString("en-US")} = ${Math.round(cost).toLocaleString("en-US")} \u062C.\u0633`
  ];
  if (pct !== null) {
    const profit = cost * pct / 100;
    lines.push(
      `\u0647\u0627\u0645\u0634 \u0627\u0644\u0631\u0628\u062D ${pct}% = ${Math.round(profit).toLocaleString("en-US")} \u062C.\u0633`,
      `\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 = ${Math.round(cost + profit).toLocaleString("en-US")} \u062C.\u0633`
    );
  }
  lines.push(`(\u0639\u0644\u0649 \u0633\u0639\u0631 ${name} ${rate.toLocaleString("en-US")} \u062C.\u0633 \u2014 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A)`);
  return lines.join("\n");
};
var ensureAuthoritativeRates = async () => {
  const current = db.getRatesSnapshot();
  const hours = current?.fetchedAt ? ageHours(current.fetchedAt) : null;
  if (current && isSudanAkhbarSnapshot(current) && hours !== null && hours < 0.25) return current;
  const fresh = await withTimeout2(
    fetchSudanAkhbarSnapshot([], { fast: true }).catch(() => null),
    1e4
  );
  if (fresh?.rates?.length) {
    db.applyLiveRates(fresh, "\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u2014 \u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0645\u0639\u062A\u0645\u062F");
    await db.flush({ lock: false }).catch(() => {
    });
  }
  return db.getRatesSnapshot();
};
apiRouter.post("/assistant/chat", async (req, res) => {
  const { message, mode, context, history } = req.body || {};
  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "\u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0645\u0637\u0644\u0648\u0628\u0629" });
  }
  const turns = Array.isArray(history) ? history.filter((h) => h && typeof h.text === "string" && h.text.trim()).slice(-8).map((h) => ({
    role: h.sender === "user" ? "user" : "model",
    parts: [{ text: String(h.text).slice(0, 3e3) }]
  })) : [];
  turns.push({ role: "user", parts: [{ text: message.slice(0, 3e3) }] });
  try {
    let liveRates = db.getRatesSnapshot();
    const newsOnly = isNewsQuery(message);
    const followUpEarly = isFollowUpCalc(message);
    const isMath = isCalcQuery(message) || isConversionQuery(message) || followUpEarly;
    const asksAboutRates = isRateQuery(message) && !newsOnly && !isMath;
    const wantsSources = asksForSources(message);
    const deviceKey = String(req.headers["x-device-id"] || req.ip || "anon");
    const followUp = followUpEarly;
    if (isCalcQuery(message) || isConversionQuery(message) || followUp) {
      const usable = (snap2) => snap2?.rates?.length ? snap2 : null;
      let snap = usable(await ensureAuthoritativeRates());
      if (!snap) {
        snap = usable(await fetchLiveRates().catch(() => null));
      }
      const prev = lastCalcByDevice.get(deviceKey);
      const prevFresh = prev && Date.now() - prev.at < LAST_CALC_TTL ? prev : null;
      let code = codeFromMessage(message);
      let amount = amountFromMessage(message) || 0;
      let pct = (() => {
        const m = message.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(?:%|٪|في\s*المية|بالمية)/);
        return m ? Number(m[1]) : null;
      })();
      if (followUp && prevFresh) {
        amount = amount || prevFresh.amount;
        pct = pct ?? prevFresh.pct;
        if (!AR_CODES_RE_SERVER.test(message)) code = prevFresh.code;
      }
      const rate = snap?.rates?.find((r) => r.code === code);
      const sell = rate?.parallel ?? rate?.sell ?? rate?.official ?? null;
      const name = AR_NAMES[code] || code;
      if (followUp && !prevFresh) {
        return res.json({
          reply: "\u0623\u064A \u062D\u0633\u0628\u0629 \u062A\u0642\u0635\u062F\u061F \u0627\u0643\u062A\u0628\u0647\u0627 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0643\u062F\u0647: \xAB\u0627\u0634\u062A\u0631\u064A\u062A \u0628\u0640150 \u062F\u0648\u0644\u0627\u0631 \u0648\u0647\u0627\u0645\u0634 \u0631\u0628\u062D 25%\xBB \u0648\u0623\u0646\u0627 \u0623\u062D\u0633\u0628\u0647\u0627 \u0628\u0623\u064A \u0639\u0645\u0644\u0629 \u062A\u062E\u062A\u0627\u0631\u0647\u0627.",
          model: "calc-ask"
        });
      }
      const rateFor = (c) => {
        const r = snap?.rates?.find((x) => x.code === c);
        const v = r?.parallel ?? r?.sell ?? r?.official ?? null;
        if (typeof v === "number" && v > 0) return { rate: v, live: true };
        if (c === "TRY") {
          const usd = snap?.rates?.find((x) => x.code === "USD");
          const usdSell = usd?.parallel ?? usd?.sell ?? usd?.official ?? null;
          if (typeof usdSell === "number" && usdSell > 0) {
            return { rate: Math.round(usdSell / 42 * 100) / 100, live: true };
          }
        }
        const local = db.getSchema().currencies.find((x) => x.code === c);
        return local && local.rateToSdg > 0 ? { rate: local.rateToSdg, live: false } : null;
      };
      if ((isCalcQuery(message) || followUp) && amount > 0) {
        const r1 = rateFor(code);
        if (r1) {
          if (!followUp) lastCalcByDevice.set(deviceKey, { amount, pct, code, at: Date.now() });
          const body = buildCalcReply(amount, pct, code, r1.rate);
          return res.json({
            reply: r1.live ? body : `${body}
\u062A\u0646\u0648\u064A\u0647: ${AR_NAMES[code] || code} \u0645\u0634 \u0645\u0646\u0634\u0648\u0631\u0629 \u0641\u064A \u062C\u062F\u0648\u0644 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A \u0627\u0644\u064A\u0648\u0645 \u2014 \u0627\u0644\u0631\u0642\u0645 \u0623\u0639\u0644\u0627\u0647 \u0622\u062E\u0631 \u0633\u0639\u0631 \u0645\u062D\u0641\u0648\u0638 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629\u060C \u0623\u0643\u0651\u062F\u0647 \u0645\u0639 \u0627\u0644\u0635\u0631\u0651\u0627\u0641.`,
            model: "calc-local"
          });
        }
      }
      if (sell && isCalcQuery(message)) {
        const amount2 = amountFromMessage(message) || 0;
        const pctMatch = message.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(?:%|٪|في\s*المية|بالمية)/);
        const pct2 = pctMatch ? Number(pctMatch[1]) : null;
        const costSdg = amount2 * sell;
        const profit = pct2 !== null ? costSdg * pct2 / 100 : null;
        const total = profit !== null ? costSdg + profit : null;
        const lines = [
          `\u0627\u0644\u062A\u0643\u0644\u0641\u0629: ${amount2.toLocaleString("en-US")} ${name} \xD7 ${sell.toLocaleString("en-US")} = ${Math.round(costSdg).toLocaleString("en-US")} \u062C.\u0633`
        ];
        if (pct2 !== null) {
          lines.push(
            `\u0647\u0627\u0645\u0634 \u0627\u0644\u0631\u0628\u062D ${pct2}% = ${Math.round(profit).toLocaleString("en-US")} \u062C.\u0633`,
            `\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 = ${Math.round(total).toLocaleString("en-US")} \u062C.\u0633`
          );
        }
        lines.push(
          `(\u0639\u0644\u0649 \u0633\u0639\u0631 \u0628\u064A\u0639 \u0627\u0644\u062F\u0648\u0644\u0627\u0631 ${sell.toLocaleString("en-US")} \u062C.\u0633 \u2014 \u0645\u0635\u062F\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A)`
        );
        return res.json({ reply: lines.join("\n"), model: "calc-local" });
      }
      if (isConversionQuery(message) && amount > 0) {
        const conv = rateFor(code);
        if (conv) {
          const total = amount * conv.rate;
          return res.json({
            reply: `${amount.toLocaleString("en-US")} ${name} \xD7 ${conv.rate.toLocaleString("en-US")} = ${Math.round(total).toLocaleString("en-US")} \u062C.\u0633
(\u0628\u0633\u0639\u0631 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0645\u0648\u0627\u0632\u064A: ${conv.rate.toLocaleString("en-US")} \u062C.\u0633)`,
            model: "convert-local"
          });
        }
      }
    }
    if (asksAboutRates) {
      const sources = await fetchAllSources().catch(() => []);
      if (sources.length) {
        const akhbarNow = sources.find((x) => isSudanAkhbarSnapshot(x));
        if (akhbarNow?.rates?.length) {
          db.applyLiveRates(akhbarNow, "\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u2014 \u0627\u0644\u0645\u0635\u062F\u0631 \u0627\u0644\u0645\u0639\u062A\u0645\u062F");
          await db.flush({ lock: false }).catch(() => {
          });
        }
        const ordered = [...sources].sort((a, b) => {
          const rank = (x) => x.source.includes("sudanakhbar") ? 0 : 1;
          return rank(a) - rank(b);
        });
        const answer = formatMultiSourceAnswer(ordered, {
          storedAt: db.getRatesSnapshot()?.fetchedAt
        });
        return res.json({
          reply: answer,
          model: "rates-multi-source",
          sources: sources.map((s) => ({ name: s.source, fetchedAt: s.fetchedAt }))
        });
      }
    }
    if (newsOnly && !asksAboutRates) {
      const items = await fetchSudanAkhbarNews(6).catch(() => []);
      if (items.length) {
        const lines = items.map((it, i) => `${i + 1}. ${it.title}`).join("\n");
        return res.json({
          reply: `\u0622\u062E\u0631 \u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 \u0645\u0646 \xAB\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646\xBB (sudanakhbar.com) \u0647\u0633\u064A:

${lines}

\u0627\u0644\u0645\u0635\u062F\u0631: sudanakhbar.com \u2014 \u0627\u0641\u062A\u062D \u0627\u0644\u0645\u0648\u0642\u0639 \u0644\u0644\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0643\u0627\u0645\u0644\u0629.`,
          model: "news-live",
          sources: [{ name: "sudanakhbar.com", count: items.length }]
        });
      }
    }
    if (asksAboutRates) {
      const hours = liveRates?.fetchedAt ? ageHours(liveRates.fetchedAt) : null;
      if (hours === null || hours >= 0.25) {
        try {
          const previousAt = liveRates?.fetchedAt;
          const prevUsd = liveRates?.rates?.find((r) => r.code === "USD")?.parallel ?? null;
          const snapshot = await fetchLiveRates();
          if (snapshot) {
            const curUsd = snapshot.rates.find((r) => r.code === "USD")?.parallel ?? null;
            liveRates = snapshot;
            db.applyLiveRates(snapshot, "\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A");
            await db.flush({ lock: false }).catch(() => {
            });
            liveRates = db.getRatesSnapshot();
            liveRates.__changed = prevUsd === null || curUsd === null ? null : prevUsd !== curUsd;
            liveRates.__previousAt = previousAt;
          }
        } catch {
        }
      }
    }
    const enrichedContext = {
      ...context || {},
      liveRates: asksAboutRates ? liveRates : void 0
    };
    if (!GEMINI_KEY()) {
      const cached = db.getRatesSnapshot();
      if (asksAboutRates) {
        const offline = formatRatesAnswer(cached, {
          changed: liveRates?.__changed ?? null,
          previousAt: liveRates?.__previousAt
        });
        if (offline) return res.json({ reply: offline, model: "rates-live" });
      }
      return res.json({ reply: null, reason: "NO_API_KEY" });
    }
    const result = await geminiGenerate({
      models: ASSISTANT_MODELS,
      contents: turns,
      systemInstruction: buildSystemInstruction(String(mode || "admin"), enrichedContext),
      temperature: 0.75,
      /*
       * ردود أقصر = أسرع. كان 1200 توكن/16 ثانية، والردود تخرج طويلة
       * («حبابك عشرة…» + خطوات مسهبة). الآن سقف أقصر ومهلة أقصر.
       */
      maxTokens: 500,
      timeoutMs: 9e3
    });
    if (result.text) {
      return res.json({ reply: result.text, model: result.model });
    }
    console.warn("[assistant] failed:", result.error);
    if (asksAboutRates) {
      const offline = formatRatesAnswer(liveRates, {
        changed: liveRates?.__changed ?? null,
        previousAt: liveRates?.__previousAt
      });
      if (offline) return res.json({ reply: offline, model: "rates-cache" });
    }
    return res.json({ reply: null, reason: "FALLBACK", detail: result.error });
  } catch (error) {
    console.warn("Assistant route fallback:", error instanceof Error ? error.message : String(error));
    return res.json({ reply: null, reason: "FALLBACK" });
  }
});
apiRouter.post("/assistant/speak", async (req, res) => {
  const { text: text2 } = req.body || {};
  if (!text2 || typeof text2 !== "string") {
    return res.status(400).json({ error: "\u0627\u0644\u0646\u0635 \u0645\u0637\u0644\u0648\u0628" });
  }
  const key = GEMINI_KEY();
  if (!key) return res.json({ audio: null, reason: "NO_API_KEY" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15e3);
  try {
    const res2 = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts"}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: String(text2).slice(0, 700) }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } }
          }
        }),
        signal: controller.signal
      }
    );
    const data = await res2.json().catch(() => null);
    const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData);
    if (part?.inlineData?.data) {
      return res.json({
        audio: part.inlineData.data,
        mimeType: part.inlineData.mimeType || "audio/wav"
      });
    }
    return res.json({ audio: null, reason: data?.error?.message?.slice(0, 120) || "NO_AUDIO" });
  } catch (error) {
    console.warn("[assistant] tts failed:", error instanceof Error ? error.message : String(error));
    return res.json({ audio: null, reason: "FALLBACK" });
  } finally {
    clearTimeout(timer);
  }
});
apiRouter.post("/media", async (req, res) => {
  try {
    const { dataUrl, kind, ownerPhone } = req.body || {};
    const media = await saveMedia({
      dataUrl,
      kind: kind === "video" ? "video" : "image",
      ownerPhone: typeof ownerPhone === "string" ? ownerPhone : void 0
    });
    res.json({ success: true, ...media });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.code, message: err.message });
    }
    console.error("[media] upload failed:", err);
    res.status(500).json({
      error: "UPLOAD_FAILED",
      message: "\u062A\u0639\u0630\u0631 \u0631\u0641\u0639 \u0627\u0644\u0645\u0644\u0641\u060C \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649."
    });
  }
});
apiRouter.post("/media/chunk", async (req, res) => {
  try {
    const { uploadId, index, dataUrl, mime, kind, ownerPhone } = req.body || {};
    const result = await saveChunk({
      uploadId,
      index,
      dataUrl,
      mime,
      kind: kind === "image" ? "image" : "video",
      ownerPhone: typeof ownerPhone === "string" ? ownerPhone : void 0
    });
    res.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.code, message: err.message });
    }
    console.error("[media] chunk failed:", err);
    res.status(500).json({ error: "CHUNK_FAILED", message: "\u062A\u0639\u0630\u0631 \u0631\u0641\u0639 \u062C\u0632\u0621 \u0645\u0646 \u0627\u0644\u0645\u0644\u0641\u060C \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  }
});
apiRouter.post("/media/complete", async (req, res) => {
  try {
    const { uploadId, totalChunks, kind } = req.body || {};
    const media = await completeChunked(
      String(uploadId || ""),
      Number(totalChunks) || 0,
      kind === "image" ? "image" : "video"
    );
    res.json({ success: true, ...media });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.code, message: err.message });
    }
    console.error("[media] complete failed:", err);
    res.status(500).json({ error: "UPLOAD_FAILED", message: "\u062A\u0639\u0630\u0631 \u062A\u062C\u0645\u064A\u0639 \u0627\u0644\u0645\u0644\u0641\u060C \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  }
});
apiRouter.post("/pos/upload-slip", merchantAuthMiddleware, async (req, res) => {
  try {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== "string" || !/^data:image\//.test(dataUrl)) {
      return res.status(400).json({ error: "SLIP_REQUIRED", message: "\u0623\u0631\u0641\u0642 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 (JPG \u0623\u0648 PNG)." });
    }
    if (dataUrl.length > 6 * 1024 * 1024) {
      return res.status(413).json({ error: "TOO_LARGE", message: "\u0627\u0644\u0635\u0648\u0631\u0629 \u0643\u0628\u064A\u0631\u0629 \u062C\u062F\u0627\u064B \u2014 \u0623\u0639\u062F \u0627\u0644\u062A\u0635\u0648\u064A\u0631." });
    }
    const media = await saveMedia({ dataUrl, kind: "image", private: true });
    const authReq = req;
    db.logAudit({
      tenantId: authReq.tenantId,
      actorId: authReq.actorId,
      actorName: authReq.actorName,
      action: "UPLOAD_SALE_SLIP",
      entity: "Sale",
      entityId: media.id || "",
      details: "\u0631\u0641\u0639 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u062A\u062D\u0648\u064A\u0644 \u0628\u0646\u0643\u064A \u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639"
    });
    res.json({ success: true, ...media });
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    console.error("[pos] upload-slip failed:", err);
    res.status(500).json({ error: "UPLOAD_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u0631\u0641\u0639 \u0627\u0644\u0635\u0648\u0631\u0629\u060C \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  }
});
apiRouter.get("/pos/sales/:saleId/slip", async (req, res) => {
  try {
    let tenantId = null;
    try {
      await new Promise((resolve, reject2) => {
        merchantAuthMiddleware(req, res, (err) => err ? reject2(err) : resolve());
      });
      tenantId = req.tenantId;
    } catch {
      tenantId = null;
    }
    if (res.headersSent) return;
    if (!tenantId) {
      let adminOk = false;
      try {
        await new Promise((resolve, reject2) => {
          adminAuthMiddleware(req, res, (err) => err ? reject2(err) : resolve());
        });
        adminOk = true;
      } catch {
        adminOk = false;
      }
      if (res.headersSent) return;
      if (!adminOk) return res.status(403).json({ error: "FORBIDDEN", message: "\u0647\u0630\u0627 \u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u0645\u062A\u0627\u062D \u0644\u0644\u062A\u0627\u062C\u0631 \u0635\u0627\u062D\u0628\u0647 \u0623\u0648 \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0646\u0635\u0629." });
    }
    const sale = db.getSchema().sales.find(
      (s) => s.id === req.params.saleId && (tenantId ? s.tenantId === tenantId : true)
    );
    if (!sale) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631." });
    const slipUrl = String(sale.paymentSlipUrl || "");
    const idMatch = slipUrl.match(/\/api\/media\/([A-Za-z0-9_-]+)/);
    if (!idMatch) return res.status(404).json({ error: "NO_SLIP", message: "\u0647\u0630\u0647 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0644\u0627 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631." });
    const media = await getMedia(idMatch[1]);
    if (!media) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0635\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629." });
    if (media.private && (media.url || !media.data?.length)) {
      return res.status(410).json({ error: "PRIVATE_MEDIA_REUPLOAD_REQUIRED", message: "\u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u0642\u062F\u064A\u0645 \u064A\u062D\u062A\u0627\u062C \u0625\u0639\u0627\u062F\u0629 \u0631\u0641\u0639 \u0644\u062D\u0645\u0627\u064A\u062A\u0647." });
    }
    if (media.url) return res.redirect(302, media.url);
    res.setHeader("Content-Type", media.mime || "image/jpeg");
    res.setHeader("Cache-Control", "private, max-age=3600");
    return res.send(media.data);
  } catch (err) {
    console.error("[pos] slip read failed:", err);
    res.status(500).json({ error: "READ_FAILED" });
  }
});
apiRouter.get("/media/:id", async (req, res) => {
  try {
    const media = await getMedia(req.params.id);
    if (!media) {
      return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    }
    if (media.private) {
      let adminOk = false;
      try {
        await new Promise((resolve, reject2) => {
          adminAuthMiddleware(req, res, (err) => err ? reject2(err) : resolve());
        });
        adminOk = true;
      } catch {
        adminOk = false;
      }
      if (!adminOk) {
        if (!res.headersSent) {
          return res.status(403).json({ error: "FORBIDDEN", message: "\u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641 \u0645\u062A\u0627\u062D \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0646\u0635\u0629 \u0641\u0642\u0637." });
        }
        return;
      }
    }
    if (media.private && (media.url || !media.data?.length)) {
      return res.status(410).json({ error: "PRIVATE_MEDIA_REUPLOAD_REQUIRED", message: "\u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u062E\u0627\u0635 \u064A\u062D\u062A\u0627\u062C \u0625\u0639\u0627\u062F\u0629 \u0631\u0641\u0639 \u0644\u062D\u0645\u0627\u064A\u062A\u0647." });
    }
    if (media.url) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.redirect(302, media.url);
    }
    const body = prepareForStreaming(req.params.id, media.mime, media.data);
    const answer = buildMediaResponse(body, media.mime, req.headers.range);
    res.status(answer.status);
    Object.entries(answer.headers).forEach(([key, value]) => res.setHeader(key, value));
    res.end(answer.body ?? void 0);
  } catch (err) {
    console.error("[media] read failed:", err);
    res.status(500).json({ error: "READ_FAILED" });
  }
});
apiRouter.get("/media", (_req, res) => {
  res.json({
    storage: storageMode(),
    maxUploadBytes: MAX_RAW_BYTES,
    maxVideoBytes: MAX_VIDEO_BYTES,
    chunkBytes: CHUNK_BYTES,
    kinds: ["image", "video"]
  });
});
apiRouter.delete("/media/:id", async (req, res) => {
  try {
    const removed = await deleteMedia(req.params.id);
    res.json({ success: removed });
  } catch (err) {
    console.error("[media] delete failed:", err);
    res.status(500).json({ error: "DELETE_FAILED" });
  }
});
var AD_PLANS = [
  {
    id: "monthly",
    label: "\u062E\u0637\u0629 \u0634\u0647\u0631\u064A\u0629",
    days: 30,
    priceSdg: Number(process.env.AD_PLAN_MONTHLY_SDG ?? 14e3),
    available: true
  },
  {
    id: "quarterly",
    label: "\u062E\u0637\u0629 3 \u0634\u0647\u0648\u0631",
    days: 90,
    priceSdg: 0,
    available: false,
    note: "\u0645\u062C\u0627\u0646\u064A\u0629: \u0644\u0627\u062D\u0642\u0627\u064B"
  },
  {
    id: "biannual",
    label: "\u062E\u0637\u0629 6 \u0634\u0647\u0648\u0631",
    days: 180,
    priceSdg: Number(process.env.AD_PLAN_BIANNUAL_SDG ?? 6e4),
    available: true
  },
  {
    id: "yearly",
    label: "\u062E\u0637\u0629 \u0633\u0646\u0648\u064A\u0629",
    days: 365,
    priceSdg: Number(process.env.AD_PLAN_YEARLY_SDG ?? 1e5),
    available: true
  }
];
var AD_PRICING = {
  standardFeeSdg: Number(process.env.AD_FEE_STANDARD_SDG ?? 0),
  vipFeeSdg: Number(process.env.AD_FEE_VIP_SDG ?? 5e3),
  currency: "SDG",
  plans: AD_PLANS
};
function planFor(planId) {
  const wanted = AD_PLANS.find((p) => p.id === planId && p.available);
  return wanted || AD_PLANS[0];
}
function feeFor(planId, isVip) {
  const plan = planFor(planId);
  return plan.priceSdg + (isVip ? AD_PRICING.vipFeeSdg : 0);
}
function tenantFromOwner(ownerToken) {
  if (!ownerToken || !ownerToken.startsWith("tenant:")) return void 0;
  return db.getTenant(ownerToken.slice("tenant:".length));
}
function decorateMarketAd(ad) {
  const t = tenantFromOwner(ad.ownerToken);
  const storeName = ad.storeName && String(ad.storeName).trim() || String(t?.tradeName || t?.name || "").trim();
  if (!storeName && !t) return ad;
  return {
    ...ad,
    storeName: storeName || ad.storeName,
    publisherName: storeName || ad.publisherName,
    storeSlug: t?.slug,
    tenantId: t?.id,
    storePhone: t?.phone
  };
}
function isLiveAd(ad) {
  if (ad.status !== "approved") return false;
  if (!ad.expiresAt) return true;
  return new Date(ad.expiresAt).getTime() > Date.now();
}
apiRouter.get("/market-ads/pricing", (_req, res) => {
  res.json({ pricing: AD_PRICING });
});
apiRouter.get("/market-ads", (req, res) => {
  const ownerToken = String(req.headers["x-owner-token"] || "");
  const all = db.getMarketAds();
  const approved = all.filter(isLiveAd).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(decorateMarketAd);
  const mine = ownerToken ? all.filter((a) => a.ownerToken === ownerToken).map(decorateMarketAd) : [];
  res.json({ ads: approved, mine, pricing: AD_PRICING });
});
var closeExpiredAuctions = () => {
  const list2 = db.getMarketAuctions();
  const now = Date.now();
  const expired = list2.filter((a) => a.status === "approved" && Date.parse(a.endsAt) < now);
  if (!expired.length) return;
  db.closeExpiredAuctions();
};
apiRouter.get("/market/auctions", (req, res) => {
  closeExpiredAuctions();
  const ownerToken = String(req.headers["x-owner-token"] || "");
  const all = db.getMarketAuctions();
  const live = all.filter((a) => a.status === "approved" || a.status === "closed").sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const mine = ownerToken ? all.filter((a) => a.ownerToken === ownerToken) : [];
  res.setHeader("Cache-Control", "public, max-age=15");
  res.json({ auctions: live, mine });
});
apiRouter.post("/market/auctions", async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || "").trim();
  const ownerToken = String(b.ownerToken || "").trim();
  const startPriceSdg = Number(b.startPriceSdg);
  const endsAt = String(b.endsAt || "").trim();
  if (!title || title.length < 4) {
    return res.status(400).json({ success: false, message: "\u0627\u0643\u062A\u0628 \u0639\u0646\u0648\u0627\u0646\u0627\u064B \u0648\u0627\u0636\u062D\u0627\u064B \u0644\u0644\u0645\u0632\u0627\u062F (4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
  }
  if (!ownerToken) {
    return res.status(400).json({ success: false, message: "\u062A\u0639\u0630\u0651\u0631 \u0627\u0644\u062A\u0639\u0631\u0641 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643 \u2014 \u0623\u0639\u062F \u0641\u062A\u062D \u0627\u0644\u062A\u0637\u0628\u064A\u0642." });
  }
  if (!Number.isFinite(startPriceSdg) || startPriceSdg <= 0) {
    return res.status(400).json({ success: false, message: "\u0627\u0643\u062A\u0628 \u0633\u0639\u0631 \u0627\u0641\u062A\u062A\u0627\u062D \u0635\u062D\u064A\u062D \u0628\u0627\u0644\u062C\u0646\u064A\u0647." });
  }
  if (!endsAt || Number.isNaN(Date.parse(endsAt))) {
    return res.status(400).json({ success: false, message: "\u062D\u062F\u0651\u062F \u0648\u0642\u062A \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0645\u0632\u0627\u062F." });
  }
  const rawImages = Array.isArray(b.images) ? b.images : typeof b.imageUrl === "string" && b.imageUrl ? [b.imageUrl] : [];
  const images = rawImages.map((u) => String(u || "").trim()).filter((u) => /^(https?:|data:image|\/api\/media\/)/.test(u)).slice(0, 6);
  if (!images.length) {
    return res.status(400).json({ success: false, message: "\u0623\u0636\u0641 \u0635\u0648\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0644\u0645\u0632\u0627\u062F." });
  }
  const auction = db.createMarketAuction({
    /* يُنشأ قيد المراجعة — لا يظهر للسوق قبل موافقة الإدارة */
    title,
    category: String(b.category || "other"),
    description: String(b.description || "").slice(0, 1200),
    startPriceSdg,
    minIncrementSdg: Number.isFinite(Number(b.minIncrementSdg)) && Number(b.minIncrementSdg) > 0 ? Number(b.minIncrementSdg) : Math.max(1e3, Math.round(startPriceSdg * 0.02)),
    images,
    /* الفيديو كذلك: https أو مسار /api/media الذي يعيده الرفع */
    videoUrl: typeof b.videoUrl === "string" && /^(https?:|\/api\/media\/)/.test(b.videoUrl) ? b.videoUrl : void 0,
    city: String(b.city || ""),
    phone: String(b.phone || ""),
    whatsapp: String(b.whatsapp || ""),
    storeName: String(b.storeName || ""),
    ownerToken,
    startsAt: b.startsAt && !Number.isNaN(Date.parse(b.startsAt)) ? String(b.startsAt) : (/* @__PURE__ */ new Date()).toISOString(),
    endsAt: new Date(endsAt).toISOString()
  });
  await db.flush({ lock: false }).catch(() => {
  });
  notify({
    app: "admin",
    kind: "new_ad",
    title: "\u0637\u0644\u0628 \u0645\u0632\u0627\u062F \u062C\u062F\u064A\u062F",
    body: `\xAB${title}\xBB \u2014 \u0633\u0639\u0631 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D ${startPriceSdg.toLocaleString("en-US")} \u062C.\u0633. \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0628\u0644 \u0627\u0644\u0646\u0634\u0631.`,
    linkTab: "market_auctions"
  }).catch(() => {
  });
  res.json({
    success: true,
    auction,
    message: "\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0645\u0632\u0627\u062F\u0643 \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u2014 \u0633\u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0628\u0639\u062F \u0645\u0648\u0627\u0641\u0642\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629."
  });
});
apiRouter.post("/market/auctions/:id/bid", async (req, res) => {
  closeExpiredAuctions();
  const { id } = req.params;
  const amount = Number(req.body?.amountSdg);
  const bidder = String(req.body?.bidderName || req.body?.bidder || "\u0632\u0627\u0626\u0631").slice(0, 40);
  const target = db.getMarketAuctions().find((a) => a.id === id);
  if (!target) return res.status(404).json({ success: false, message: "\u0627\u0644\u0645\u0632\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (target.status === "pending") {
    return res.status(400).json({ success: false, message: "\u0627\u0644\u0645\u0632\u0627\u062F \u0642\u064A\u062F \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u2014 \u0627\u0644\u0645\u0632\u0627\u064A\u062F\u0629 \u062A\u064F\u0641\u062A\u062D \u0628\u0639\u062F \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629." });
  }
  if (target.status !== "approved") {
    return res.status(400).json({ success: false, message: "\u0647\u0630\u0627 \u0627\u0644\u0645\u0632\u0627\u062F \u0645\u0631\u0641\u0648\u0636 \u0623\u0648 \u0645\u0646\u062A\u0647\u064D." });
  }
  if (Date.parse(target.endsAt) < Date.now()) {
    return res.status(400).json({ success: false, message: "\u0627\u0646\u062A\u0647\u0649 \u0647\u0630\u0627 \u0627\u0644\u0645\u0632\u0627\u062F \u2014 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0627\u0644\u0645\u0632\u0627\u064A\u062F\u0629." });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ success: false, message: "\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0645\u0632\u0627\u064A\u062F\u0629 \u0635\u062D\u064A\u062D." });
  }
  const floor = (target.topBidSdg ?? target.startPriceSdg) + target.minIncrementSdg;
  if (amount < floor) {
    return res.status(400).json({
      success: false,
      message: `\u0623\u0642\u0644 \u0645\u0632\u0627\u064A\u062F\u0629 \u0645\u0633\u0645\u0648\u062D\u0629 \u0627\u0644\u0622\u0646: ${floor.toLocaleString("en-US")} \u062C.\u0633.`,
      floorSdg: floor
    });
  }
  const updated = db.placeBid(id, amount, bidder);
  await db.flush({ lock: false }).catch(() => {
  });
  res.json({ success: true, auction: updated });
});
apiRouter.delete("/market/auctions/:id", async (req, res) => {
  const ownerToken = String(req.headers["x-owner-token"] || "");
  const ok = db.deleteMarketAuction(req.params.id, ownerToken);
  if (!ok) return res.status(404).json({ success: false, message: "\u0627\u0644\u0645\u0632\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0644\u064A\u0633 \u0644\u0643." });
  await db.flush({ lock: false }).catch(() => {
  });
  res.json({ success: true });
});
apiRouter.post("/market-ads", (req, res) => {
  const {
    title,
    category,
    priceSdg,
    location,
    phone,
    whatsapp,
    description,
    imageUrl,
    videoUrl,
    isVip,
    publisherName,
    ownerToken,
    paymentRef,
    planId
  } = req.body || {};
  if (!title || String(title).trim().length < 4) {
    return res.status(400).json({ error: "TITLE_REQUIRED", message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0645\u0637\u0644\u0648\u0628 (4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
  }
  if (!phone || String(phone).trim().length < 9) {
    return res.status(400).json({ error: "PHONE_REQUIRED", message: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0623\u0648 \u0627\u0644\u0648\u0627\u062A\u0633\u0627\u0628 \u0645\u0637\u0644\u0648\u0628." });
  }
  if (!imageUrl && !videoUrl) {
    return res.status(400).json({ error: "MEDIA_REQUIRED", message: "\u0623\u0636\u0641 \u0635\u0648\u0631\u0629 \u0623\u0648 \u0641\u064A\u062F\u064A\u0648 \u0644\u0644\u0625\u0639\u0644\u0627\u0646." });
  }
  const authedTenantId = tryMerchantTenantId(req);
  let resolvedOwner = "";
  let merchantTenantId;
  if (authedTenantId) {
    resolvedOwner = `tenant:${authedTenantId}`;
    merchantTenantId = authedTenantId;
  } else {
    const claimed = ownerToken ? String(ownerToken) : "";
    if (claimed.startsWith("tenant:")) {
      return res.status(401).json({ error: "AUTH_REQUIRED_FOR_STORE_AD", message: "\u0646\u0634\u0631 \u0628\u0627\u0633\u0645 \u0645\u062A\u062C\u0631 \u064A\u062A\u0637\u0644\u0628 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631." });
    }
    if (claimed && String(claimed).length >= 8) {
      resolvedOwner = String(claimed);
    } else {
      resolvedOwner = `anon:${crypto2.randomBytes(16).toString("hex")}`;
    }
  }
  const merchantTenant = merchantTenantId ? db.getTenant(merchantTenantId) : void 0;
  const storeName = String(merchantTenant?.tradeName || merchantTenant?.name || "").trim();
  const ad = db.createMarketAd({
    title: String(title).trim(),
    category: category || "\u0639\u0627\u0645",
    priceSdg: Number(priceSdg) || 0,
    location: location || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    phone: String(phone).trim(),
    whatsapp: whatsapp || phone,
    description: description || "",
    imageUrl: imageUrl || "",
    videoUrl: videoUrl || void 0,
    isVip: !!isVip,
    publisherName: storeName || publisherName || "\u0632\u0628\u0648\u0646 \u0645\u0646\u0635\u0629 \u0633\u0646\u062F",
    storeName: storeName || void 0,
    ownerToken: resolvedOwner,
    feeSdg: feeFor(planId, !!isVip),
    planId: planFor(planId).id,
    planLabel: planFor(planId).label,
    durationDays: planFor(planId).days,
    // The clock starts on approval; the ad stops showing when it runs out.
    expiresAt: new Date(Date.now() + planFor(planId).days * 24 * 60 * 60 * 1e3).toISOString(),
    paymentRef: paymentRef || void 0
  });
  notify({
    app: "admin",
    kind: "new_ad",
    title: "\u0625\u0639\u0644\u0627\u0646 \u062C\u062F\u064A\u062F \u0628\u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629",
    body: `${ad.title} \u2014 ${ad.location} \u2022 ${ad.planLabel || "\u062E\u0637\u0629"}${ad.feeSdg > 0 ? ` \u2022 \u0631\u0633\u0648\u0645 ${ad.feeSdg.toLocaleString("en-US")} \u062C.\u0633` : " \u2022 \u0646\u0634\u0631 \u0645\u062C\u0627\u0646\u064A"}`,
    linkTab: "market_ads"
  }).catch(() => {
  });
  res.json({
    success: true,
    ad,
    message: "\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0625\u0639\u0644\u0627\u0646\u0643 \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629. \u0633\u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0628\u0639\u062F \u0645\u0648\u0627\u0641\u0642\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629."
  });
});
apiRouter.put("/market-ads/:id", (req, res) => {
  const authed = tryMerchantTenantId(req);
  const headerToken = String(req.headers["x-owner-token"] || "");
  const ownerToken = authed ? `tenant:${authed}` : headerToken;
  const {
    title,
    category,
    priceSdg,
    location,
    phone,
    whatsapp,
    description,
    imageUrl,
    videoUrl
  } = req.body || {};
  if (!title || String(title).trim().length < 4) {
    return res.status(400).json({ error: "TITLE_REQUIRED", message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0645\u0637\u0644\u0648\u0628 (4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
  }
  if (!phone || String(phone).trim().length < 9) {
    return res.status(400).json({ error: "PHONE_REQUIRED", message: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0623\u0648 \u0627\u0644\u0648\u0627\u062A\u0633\u0627\u0628 \u0645\u0637\u0644\u0648\u0628." });
  }
  if (!imageUrl && !videoUrl) {
    return res.status(400).json({ error: "MEDIA_REQUIRED", message: "\u0623\u0636\u0641 \u0635\u0648\u0631\u0629 \u0623\u0648 \u0641\u064A\u062F\u064A\u0648 \u0644\u0644\u0625\u0639\u0644\u0627\u0646." });
  }
  const result = db.updateMarketAd(req.params.id, { ownerToken }, {
    title: String(title).trim(),
    category: category || "\u0639\u0627\u0645",
    priceSdg: Number(priceSdg) || 0,
    location: location || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    phone: String(phone).trim(),
    whatsapp: whatsapp || phone,
    description: description || "",
    imageUrl: imageUrl || "",
    videoUrl: videoUrl || void 0
  });
  if (!result.ok) {
    return res.status(result.reason === "NOT_FOUND" ? 404 : 403).json({
      error: result.reason,
      message: result.reason === "NOT_FOUND" ? "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." : "\u0644\u0627 \u062A\u0645\u0644\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0625\u0639\u0644\u0627\u0646."
    });
  }
  notify({
    app: "admin",
    kind: "new_ad",
    title: "\u0625\u0639\u0644\u0627\u0646 \u0639\u064F\u062F\u0651\u0644 \u0628\u0639\u062F \u0627\u0644\u0646\u0634\u0631",
    body: `${result.ad?.title || ""} \u2014 ${result.ad?.location || ""} \u2022 \u0635\u0627\u062D\u0628\u0647 \u0635\u062D\u0651\u062D \u0628\u064A\u0627\u0646\u0627\u062A\u0647`,
    linkTab: "market_ads"
  }).catch(() => {
  });
  res.json({ success: true, ad: result.ad, message: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0625\u0639\u0644\u0627\u0646." });
});
apiRouter.delete("/market-ads/:id", (req, res) => {
  const authed = tryMerchantTenantId(req);
  const headerToken = String(req.headers["x-owner-token"] || "");
  const ownerToken = authed ? `tenant:${authed}` : headerToken;
  const result = db.deleteMarketAd(req.params.id, { ownerToken });
  if (!result.ok) {
    return res.status(result.reason === "NOT_FOUND" ? 404 : 403).json({
      error: result.reason,
      message: result.reason === "NOT_FOUND" ? "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." : "\u0644\u0627 \u062A\u0645\u0644\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0625\u0639\u0644\u0627\u0646."
    });
  }
  res.json({ success: true });
});
apiRouter.get("/admin/market-ads", adminAuthMiddleware, (req, res) => {
  const status = String(req.query.status || "all");
  const ads = db.getMarketAds();
  const filtered = status === "all" ? ads : ads.filter((a) => a.status === status);
  res.json({
    ads: filtered.sort((a, b) => a.createdAt < b.createdAt ? 1 : -1),
    counts: {
      pending: ads.filter((a) => a.status === "pending").length,
      approved: ads.filter((a) => a.status === "approved").length,
      rejected: ads.filter((a) => a.status === "rejected").length,
      feesDueSdg: ads.filter((a) => a.status === "pending" && a.feeSdg > 0).reduce((sum, a) => sum + a.feeSdg, 0),
      feesCollectedSdg: ads.filter((a) => a.status === "approved").reduce((sum, a) => sum + (a.feeSdg || 0), 0)
    },
    pricing: AD_PRICING
  });
});
apiRouter.get("/admin/market-auctions", adminAuthMiddleware, (req, res) => {
  closeExpiredAuctions();
  const status = String(req.query.status || "all");
  const all = db.getMarketAuctions();
  const filtered = status === "all" ? all : all.filter((a) => a.status === status);
  res.json({
    auctions: filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    counts: {
      pending: all.filter((a) => a.status === "pending").length,
      approved: all.filter((a) => a.status === "approved").length,
      rejected: all.filter((a) => a.status === "rejected").length,
      closed: all.filter((a) => a.status === "closed").length
    }
  });
});
apiRouter.post("/admin/market-auctions/:id/review", adminAuthMiddleware, async (req, res) => {
  const { decision, note, reviewedBy } = req.body || {};
  if (decision !== "approved" && decision !== "rejected") {
    return res.status(400).json({ error: "BAD_DECISION", message: "\u0627\u0644\u0642\u0631\u0627\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 approved \u0623\u0648 rejected." });
  }
  const before = db.getMarketAuctions().find((a) => a.id === req.params.id);
  if (!before) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0645\u0632\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const wasApproved = before.status === "approved";
  const auction = db.reviewMarketAuction(req.params.id, {
    decision,
    note,
    reviewedBy: reviewedBy || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F"
  });
  if (!auction) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0645\u0632\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  await db.flush({ lock: false }).catch(() => {
  });
  if (decision === "approved" && !wasApproved) {
    notify({
      app: "client",
      kind: "new_ad",
      title: "\u0645\u0632\u0627\u062F \u062C\u062F\u064A\u062F \u0641\u064A \u0633\u0646\u062F",
      body: `\xAB${auction.title}\xBB \u2014 \u064A\u0628\u062F\u0623 \u0645\u0646 ${auction.startPriceSdg.toLocaleString("en-US")} \u062C.\u0633. \u0634\u0627\u0631\u0643 \u0628\u0645\u0632\u0627\u064A\u062F\u062A\u0643!`,
      linkTab: "auctions"
    }).catch(() => {
    });
  }
  notify({
    app: "client",
    kind: "ad_reviewed",
    title: decision === "approved" ? "\u062A\u0645\u062A \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629 \u0639\u0644\u0649 \u0645\u0632\u0627\u062F\u0643 \u2705" : "\u062A\u0645 \u0631\u0641\u0636 \u0645\u0632\u0627\u062F\u0643",
    body: decision === "approved" ? `\xAB${auction.title}\xBB \u0635\u0627\u0631 \u0638\u0627\u0647\u0631\u0627\u064B \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u2014 \u0634\u0627\u0631\u0643 \u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0639 \u0645\u0646 \u062A\u062D\u0628.` : `\xAB${auction.title}\xBB \u2014 ${auction.rejectionReason || "\u0644\u0645 \u064A\u0633\u062A\u0648\u0641\u0650 \u0634\u0631\u0648\u0637 \u0627\u0644\u0646\u0634\u0631."}`,
    linkTab: "auctions",
    recipientToken: auction.ownerToken
  }).catch(() => {
  });
  res.json({ success: true, auction });
});
apiRouter.delete("/admin/market-auctions/:id", adminAuthMiddleware, async (req, res) => {
  const list2 = db.getMarketAuctions();
  const target = list2.find((a) => a.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, message: "\u0627\u0644\u0645\u0632\u0627\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  db.deleteMarketAuction(target.id, target.ownerToken);
  await db.flush({ lock: false }).catch(() => {
  });
  res.json({ success: true });
});
apiRouter.post("/admin/market-ads/:id/review", adminAuthMiddleware, (req, res) => {
  const { decision, note, reviewedBy, paymentConfirmed } = req.body || {};
  if (decision !== "approved" && decision !== "rejected") {
    return res.status(400).json({ error: "BAD_DECISION", message: "\u0627\u0644\u0642\u0631\u0627\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 approved \u0623\u0648 rejected." });
  }
  const ad = db.reviewMarketAd(req.params.id, {
    decision,
    note,
    reviewedBy: reviewedBy || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    paymentConfirmed: !!paymentConfirmed
  });
  if (!ad) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  }
  notify({
    app: "client",
    kind: "ad_reviewed",
    title: decision === "approved" ? "\u062A\u0645 \u0646\u0634\u0631 \u0625\u0639\u0644\u0627\u0646\u0643 \u2705" : "\u062A\u0645 \u0631\u0641\u0636 \u0625\u0639\u0644\u0627\u0646\u0643",
    body: decision === "approved" ? `\xAB${ad.title}\xBB \u0623\u0635\u0628\u062D \u0638\u0627\u0647\u0631\u0627\u064B \u0641\u064A \u0627\u0644\u0633\u0648\u0642${ad.feeSdg > 0 ? ` \u0628\u0639\u062F \u062A\u0623\u0643\u064A\u062F \u0631\u0633\u0648\u0645 ${ad.feeSdg.toLocaleString("en-US")} \u062C.\u0633` : ""}.` : `\xAB${ad.title}\xBB \u2014 ${ad.rejectionReason || "\u0644\u0645 \u064A\u0633\u062A\u0648\u0641 \u0634\u0631\u0648\u0637 \u0627\u0644\u0646\u0634\u0631."}`,
    linkTab: "market",
    recipientToken: ad.ownerToken
  }).catch(() => {
  });
  res.json({ success: true, ad });
});
apiRouter.delete("/admin/market-ads/:id", adminAuthMiddleware, (req, res) => {
  const result = db.deleteMarketAd(req.params.id, { admin: true });
  if (!result.ok) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  }
  res.json({ success: true });
});
var TENANT_REGISTRATION_FEE_SDG = Number(process.env.TENANT_REGISTRATION_FEE_SDG || 5e4);
var SUDAN_WILAYAS = [
  "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
  "\u0627\u0644\u062C\u0632\u064A\u0631\u0629",
  "\u0627\u0644\u0646\u064A\u0644 \u0627\u0644\u0623\u0632\u0631\u0642",
  "\u0627\u0644\u0646\u064A\u0644 \u0627\u0644\u0623\u0628\u064A\u0636",
  "\u0627\u0644\u0628\u062D\u0631 \u0627\u0644\u0623\u062D\u0645\u0631",
  "\u0643\u0633\u0644\u0627",
  "\u0627\u0644\u0642\u0636\u0627\u0631\u0641",
  "\u0633\u0646\u0627\u0631",
  "\u0627\u0644\u0646\u064A\u0644 \u0627\u0644\u0623\u0632\u0631\u0642 \u0627\u0644\u0634\u0645\u0627\u0644\u064A",
  "\u0627\u0644\u0634\u0645\u0627\u0644\u064A\u0629",
  "\u0646\u0647\u0631 \u0627\u0644\u0646\u064A\u0644",
  "\u0634\u0645\u0627\u0644 \u0643\u0631\u062F\u0641\u0627\u0646",
  "\u062C\u0646\u0648\u0628 \u0643\u0631\u062F\u0641\u0627\u0646",
  "\u063A\u0631\u0628 \u0643\u0631\u062F\u0641\u0627\u0646",
  "\u0634\u0645\u0627\u0644 \u062F\u0627\u0631\u0641\u0648\u0631",
  "\u062C\u0646\u0648\u0628 \u062F\u0627\u0631\u0641\u0648\u0631",
  "\u0634\u0631\u0642 \u062F\u0627\u0631\u0641\u0648\u0631",
  "\u063A\u0631\u0628 \u062F\u0627\u0631\u0641\u0648\u0631",
  "\u0648\u0633\u0637 \u062F\u0627\u0631\u0641\u0648\u0631"
];
function newActivationCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const block = (n) => Array.from({ length: n }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `SND-${block(4)}-${block(4)}`;
}
apiRouter.get("/tenant-applications/pricing", (_req, res) => {
  res.json({
    registrationFeeSdg: TENANT_REGISTRATION_FEE_SDG,
    currency: "SDG",
    wilayas: SUDAN_WILAYAS,
    businessTypes: [
      "\u0628\u0642\u0627\u0644\u0627\u062A \u0648\u0645\u0648\u0627\u062F \u063A\u0630\u0627\u0626\u064A\u0629",
      "\u0645\u0637\u0627\u0639\u0645 \u0648\u0643\u0627\u0641\u064A\u0647\u0627\u062A",
      "\u0645\u0644\u0627\u0628\u0633 \u0648\u0623\u062D\u0630\u064A\u0629",
      "\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A \u0648\u062C\u0648\u0627\u0644\u0627\u062A",
      "\u0635\u064A\u062F\u0644\u064A\u0629 \u0648\u0645\u0633\u062A\u0644\u0632\u0645\u0627\u062A \u0637\u0628\u064A\u0629",
      "\u0623\u062C\u0647\u0632\u0629 \u0645\u0646\u0632\u0644\u064A\u0629",
      "\u0645\u0648\u0627\u062F \u0628\u0646\u0627\u0621",
      "\u0642\u0637\u0639 \u063A\u064A\u0627\u0631 \u0648\u0633\u064A\u0627\u0631\u0627\u062A",
      "\u0645\u0633\u062A\u062D\u0636\u0631\u0627\u062A \u062A\u062C\u0645\u064A\u0644",
      "\u0645\u0643\u062A\u0628\u0627\u062A \u0648\u0623\u062F\u0648\u0627\u062A \u0645\u062F\u0631\u0633\u064A\u0629",
      "\u062E\u062F\u0645\u0627\u062A \u0623\u062E\u0631\u0649"
    ]
  });
});
apiRouter.post("/tenant-applications", (req, res) => {
  const {
    storeName,
    ownerName,
    wilaya,
    city,
    phone,
    email,
    branchesCount,
    businessType,
    notes,
    source,
    accountSegment
  } = req.body || {};
  const SEGMENTS = ["retailer", "wholesaler", "supplier"];
  const segment = SEGMENTS.includes(String(accountSegment)) ? String(accountSegment) : "";
  if (!segment) {
    return res.status(400).json({
      error: "SEGMENT_REQUIRED",
      message: "\u0627\u062E\u062A\u0631 \u0646\u0648\u0639 \u0627\u0644\u062D\u0633\u0627\u0628: \u0642\u0637\u0627\u0639\u064A \u0623\u0648 \u062C\u0645\u0644\u0629 \u0623\u0648 \u0645\u0648\u0631\u062F."
    });
  }
  if (!storeName || String(storeName).trim().length < 3) {
    return res.status(400).json({ error: "STORE_NAME_REQUIRED", message: "\u0627\u0633\u0645 \u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0637\u0644\u0648\u0628 (3 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
  }
  if (!ownerName || String(ownerName).trim().length < 3) {
    return res.status(400).json({ error: "OWNER_NAME_REQUIRED", message: "\u0627\u0633\u0645 \u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062A\u062C\u0631 \u0645\u0637\u0644\u0648\u0628." });
  }
  if (!wilaya || !String(wilaya).trim()) {
    return res.status(400).json({ error: "WILAYA_REQUIRED", message: "\u0627\u0644\u0648\u0644\u0627\u064A\u0629 \u0645\u0637\u0644\u0648\u0628\u0629." });
  }
  if (!city || String(city).trim().length < 2) {
    return res.status(400).json({ error: "CITY_REQUIRED", message: "\u0627\u0644\u0645\u062F\u064A\u0646\u0629 \u0645\u0637\u0644\u0648\u0628\u0629." });
  }
  if (!phone || String(phone).replace(/\D/g, "").length < 9) {
    return res.status(400).json({ error: "PHONE_REQUIRED", message: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0645\u0637\u0644\u0648\u0628 (9 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(400).json({ error: "EMAIL_INVALID", message: "\u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D." });
  }
  const branches = Number(branchesCount);
  if (!Number.isFinite(branches) || branches < 1 || branches > 200) {
    return res.status(400).json({ error: "BRANCHES_INVALID", message: "\u0639\u062F\u062F \u0627\u0644\u0641\u0631\u0648\u0639 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0628\u064A\u0646 1 \u0648 200." });
  }
  const application = db.createTenantApplication({
    storeName: String(storeName).trim(),
    ownerName: String(ownerName).trim(),
    wilaya: String(wilaya).trim(),
    city: String(city).trim(),
    phone: String(phone).trim(),
    email: email ? String(email).trim() : void 0,
    branchesCount: Math.round(branches),
    businessType: businessType ? String(businessType).trim() : "\u063A\u064A\u0631 \u0645\u062D\u062F\u062F",
    accountSegment: segment,
    notes: notes ? String(notes).trim() : void 0,
    source: source === "merchant" ? "merchant" : "client",
    registrationFeeSdg: TENANT_REGISTRATION_FEE_SDG,
    applicantToken: req.headers["x-owner-token"] || void 0
  });
  notify({
    app: "admin",
    kind: "new_store_request",
    title: "\u0637\u0644\u0628 \u0645\u062A\u062C\u0631 \u062C\u062F\u064A\u062F",
    body: `${application.storeName} \u2014 ${application.wilaya}/${application.city} \u2022 ${application.branchesCount} \u0641\u0631\u0639 \u2022 \u0631\u0633\u0648\u0645 ${application.registrationFeeSdg.toLocaleString("en-US")} \u062C.\u0633`,
    linkTab: "tenant_requests"
  }).catch(() => {
  });
  res.json({
    success: true,
    application: {
      id: application.id,
      storeName: application.storeName,
      status: application.status,
      registrationFeeSdg: application.registrationFeeSdg,
      createdAt: application.createdAt
    },
    message: `\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0637\u0644\u0628 \u0645\u062A\u062C\u0631 \xAB${application.storeName}\xBB. \u0633\u064A\u062A\u0648\u0627\u0635\u0644 \u0645\u0639\u0643 \u0641\u0631\u064A\u0642 \u0633\u0646\u062F \u0628\u0639\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629\u060C \u0648\u0642\u064A\u0645\u0629 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 ${TENANT_REGISTRATION_FEE_SDG.toLocaleString("en-US")} \u062C.\u0633.`
  });
});
apiRouter.get("/tenant-applications/status", (req, res) => {
  const code = String(req.query.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "CODE_REQUIRED", message: "\u0623\u062F\u062E\u0644 \u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644." });
  }
  const application = db.getTenantApplications().find((a) => (a.activationCode || "").toUpperCase() === code);
  if (!application) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0637\u0644\u0628 \u0628\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F." });
  }
  res.json({
    application: {
      id: application.id,
      storeName: application.storeName,
      status: application.status,
      registrationFeeSdg: application.registrationFeeSdg,
      activationCode: application.activationCode,
      reviewedAt: application.reviewedAt
    }
  });
});
function ensureOwnerEmployee(tenantId, ownerName, phone) {
  const employees = db.getSchema().employees.filter((e) => e.tenantId === tenantId);
  const hasOwner = (employees || []).some((e) => e.role === "owner");
  if (hasOwner) return;
  db.getSchema().employees.push({
    id: `emp_owner_${tenantId}`,
    tenantId,
    name: ownerName,
    phone,
    role: "owner",
    permissions: ["all"],
    maxDiscountPct: 50,
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
}
function withIssuedCode(tenant, issued) {
  return {
    ...tenant || {},
    merchantCode: issued,
    merchantCodeMessage: issued ? "\u0647\u0630\u0627 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0645\u062A\u062C\u0631\u0643 \u2014 \u0627\u062D\u0641\u0638\u0647 \u0627\u0644\u0622\u0646\u060C \u0644\u0646 \u064A\u0638\u0647\u0631 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." : "\u0647\u0630\u0627 \u0627\u0644\u0645\u062A\u062C\u0631 \u0644\u0647 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0645\u064F\u0635\u062F\u0631 \u0645\u0646 \u0642\u0628\u0644 \u2014 \u0627\u0637\u0644\u0628\u0647 \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628 (\u0623\u0648 \u0623\u0639\u062F \u0625\u0635\u062F\u0627\u0631\u0647 \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629)."
  };
}
apiRouter.post("/tenant-applications/access-code", (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  if (!code) return res.status(400).json({ error: "CODE_REQUIRED", message: "\u0623\u062F\u062E\u0644 \u0643\u0648\u062F \u0627\u0644\u0637\u0644\u0628 (SND-XXXX-XXXX)." });
  const application = db.getTenantApplications().find((a) => (a.activationCode || "").toUpperCase() === code);
  if (!application) return res.status(404).json({ error: "NOT_FOUND", message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0637\u0644\u0628 \u0628\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F." });
  if (application.status !== "approved") {
    return res.status(400).json({ error: "NOT_APPROVED", message: "\u0627\u0644\u0637\u0644\u0628 \u0644\u0645 \u064A\u064F\u0639\u062A\u0645\u062F \u0628\u0639\u062F \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F." });
  }
  const tenant = (application.tenantId ? db.getTenant(application.tenantId) : null) || db.getSchema().tenants.find((t) => t.phone === application.phone && t.name === application.storeName) || db.getSchema().tenants.find((t) => t.phone === application.phone);
  if (!tenant) {
    return res.status(409).json({
      error: "NOT_ACTIVATED",
      message: "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0644\u0645 \u064A\u064F\u0641\u0639\u0651\u0644 \u0628\u0639\u062F \u2014 \u0627\u0633\u062A\u062E\u062F\u0645 \u0632\u0631 \xAB\u062A\u0641\u0639\u064A\u0644 \u0645\u062A\u062C\u0631 \u0628\u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644\xBB \u0641\u064A \u0627\u0644\u062A\u0637\u0628\u064A\u0642."
    });
  }
  const hash = String(tenant.merchantCodeHash || "");
  if (/^[0-9a-f]{64}$/.test(hash)) {
    const rotate = req.body?.rotate === true || req.body?.rotate === "true";
    if (!rotate) {
      const { merchantCodeHash: _h, ...safe } = tenant;
      return res.json({ success: true, issued: false, canRotate: true, tenant: safe, ...withIssuedCode({}, null) });
    }
  }
  const fresh = newMerchantCode();
  const freshHash = merchantCodeHash(fresh);
  if (!freshHash) return res.status(500).json({ error: "CODE_GEN_FAILED", message: "\u062A\u0639\u0630\u0651\u0631 \u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0643\u0648\u062F \u2014 \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
  db.setMerchantCode(tenant.id, freshHash, "self_activation_repair", fresh);
  db.commit();
  db.logAudit({
    tenantId: tenant.id,
    actorId: "applicant",
    actorName: application.ownerName || "\u0635\u0627\u062D\u0628 \u0627\u0644\u0645\u062A\u062C\u0631",
    action: "ISSUE_MERCHANT_CODE",
    entity: "Tenant",
    entityId: tenant.id,
    details: "\u0625\u0635\u062F\u0627\u0631 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0644\u0645\u062A\u062C\u0631 \u0641\u064F\u0639\u0651\u0644 \u0642\u0628\u0644 \u0627\u0644\u0625\u0635\u0644\u0627\u062D \u0648\u0644\u0645 \u064A\u0643\u0646 \u0644\u0647 \u0643\u0648\u062F"
  });
  const { merchantCodeHash: _h2, ...safeTenant } = tenant;
  res.json({ success: true, issued: true, tenant: safeTenant, ...withIssuedCode({}, fresh) });
});
apiRouter.post("/admin/tenants/repair-codes", adminAuthMiddleware, (req, res) => {
  const rotateAll = req.body?.rotateAll === true;
  const repaired = [];
  for (const tenant of db.getSchema().tenants) {
    const hash = String(tenant.merchantCodeHash || "");
    const needsCode = rotateAll ? String(tenant.merchantCodePrefix || "").length > 12 || !String(tenant.merchantCodePrefix || "") : !/^[0-9a-f]{64}$/.test(hash) || !String(tenant.merchantCodeDisplay || "");
    if (!needsCode) continue;
    if (tenant.status === "suspended") continue;
    const fresh = newMerchantCode();
    const freshHash = merchantCodeHash(fresh);
    if (!freshHash) continue;
    db.setMerchantCode(tenant.id, freshHash, "saas_admin_repair", fresh);
    repaired.push({ tenantId: tenant.id, name: tenant.tradeName || tenant.name, code: fresh });
  }
  if (repaired.length) db.commit();
  res.json({
    success: true,
    count: repaired.length,
    repaired,
    message: repaired.length ? `\u062A\u0645 \u0625\u0635\u062F\u0627\u0631 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0644\u0640 ${repaired.length} \u0645\u062A\u062C\u0631\u0627\u064B. \u0627\u0646\u0633\u062E\u0647\u0627 \u0627\u0644\u0622\u0646 \u2014 \u0644\u0646 \u062A\u0638\u0647\u0631 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649.` : "\u0643\u0644 \u0627\u0644\u0645\u062A\u0627\u062C\u0631 \u0644\u062F\u064A\u0647\u0627 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0628\u0627\u0644\u0641\u0639\u0644."
  });
});
apiRouter.post("/tenant-applications/activate", (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "CODE_REQUIRED", message: "\u0623\u062F\u062E\u0644 \u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644." });
  }
  const existingTenant = db.findTenantByMerchantCodeHash(String(merchantCodeHash(code) || ""));
  if (existingTenant) {
    return res.json({ success: true, created: false, alreadyActive: true, tenant: existingTenant });
  }
  const application = db.getTenantApplications().find((a) => (a.activationCode || "").toUpperCase() === code);
  if (!application) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0637\u0644\u0628 \u0628\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0625\u062F\u0627\u0631\u0629." });
  }
  if (application.status !== "approved") {
    return res.status(400).json({
      error: "NOT_APPROVED",
      message: application.status === "pending" ? "\u0637\u0644\u0628\u0643 \u0644\u0633\u0647 \u0642\u064A\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u2014 \u0627\u0644\u0643\u0648\u062F \u064A\u0635\u0628\u062D \u0635\u0627\u0644\u062D\u0627\u064B \u0628\u0639\u062F \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629." : "\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0645\u0631\u0641\u0648\u0636\u060C \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0627\u0644\u0625\u062F\u0627\u0631\u0629."
    });
  }
  const existing = application.tenantId ? db.getTenant(application.tenantId) : db.getSchema().tenants.find((t) => t.phone === application.phone && t.name === application.storeName);
  if (existing) {
    if (!existing.ownerName && application.ownerName) {
      existing.ownerName = application.ownerName;
    }
    ensureOwnerEmployee(existing.id, application.ownerName, application.phone);
    let repeatCode = String(application.activationCode || "").toUpperCase() || null;
    try {
      const h = repeatCode ? merchantCodeHash(repeatCode) : null;
      if (h && String(existing.merchantCodeHash || "") !== h) {
        db.setMerchantCode(existing.id, h, "self_activation", repeatCode || void 0);
      }
    } catch {
    }
    db.commit();
    return res.json({
      success: true,
      created: false,
      tenant: existing,
      merchantCode: repeatCode,
      merchantCodeMessage: repeatCode ? codeOnlyMessage(repeatCode) : "\u0645\u062A\u062C\u0631\u0643 \u0645\u0641\u0639\u0651\u0644 \u2014 \u0627\u0637\u0644\u0628 \u0643\u0648\u062F\u0643 \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F \u0625\u0646 \u0641\u0642\u062F\u062A\u0647.",
      welcomeMessage: welcomeMessage({ code: repeatCode || "", storeName: existing.name })
    });
  }
  const now = /* @__PURE__ */ new Date();
  const tenantId = `tenant_${application.id.replace(/^tapp_?/, "").slice(0, 10) || Date.now()}`;
  const tenant = {
    id: tenantId,
    ownerName: application.ownerName,
    accountSegment: application.accountSegment || "retailer",
    isVip: false,
    slug: (application.storeName || "store").trim().replace(/\s+/g, "-").slice(0, 40) + "-" + tenantId.slice(-4),
    name: application.storeName,
    tradeName: application.storeName,
    phone: application.phone,
    city: application.city || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
    address: [application.wilaya, application.city].filter(Boolean).join(" - "),
    currency: "SDG",
    status: "active",
    subscriptionPlanId: "plan_starter",
    subscriptionExpiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1e3).toISOString(),
    settings: {
      receiptHeader: `${application.storeName}${application.city ? ` \u2014 ${application.city}` : ""}
\u0647\u0627\u062A\u0641: ${application.phone}`,
      receiptFooter: "\u0634\u0643\u0631\u0627\u064B \u0644\u0632\u064A\u0627\u0631\u062A\u0643\u0645!",
      allowNegativeStock: false,
      defaultMaxDiscountPct: 10,
      zatcaQrEnabled: false,
      costingMethod: "weighted_average",
      vatEnabled: false,
      defaultVatPct: 0,
      pricesIncludeVat: false,
      showVatBreakdown: true,
      showTaxPerItem: true,
      loyaltyRateSdgPerPoint: 1e3
    },
    createdAt: now.toISOString()
  };
  const schema = db.getSchema();
  schema.tenants.push(tenant);
  const branches = Math.max(1, Number(application.branchesCount) || 1);
  for (let i = 1; i <= branches; i++) {
    schema.branches.push({
      id: `branch_${tenantId}_${i}`,
      tenantId,
      name: i === 1 ? "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A" : `\u0641\u0631\u0639 ${i}`,
      code: `B${i}`,
      city: application.city || "\u0627\u0644\u062E\u0631\u0637\u0648\u0645",
      address: application.wilaya ? `${application.wilaya} - ${application.city || ""}` : "",
      phone: application.phone,
      isMain: i === 1,
      isActive: true
    });
  }
  ensureOwnerEmployee(tenantId, application.ownerName, application.phone);
  application.tenantId = tenantId;
  application.activatedAt = now.toISOString();
  let storeAccessCode = null;
  try {
    const loginCode = String(application.activationCode || "").toUpperCase();
    const hash = loginCode ? merchantCodeHash(loginCode) : null;
    if (hash) {
      db.setMerchantCode(tenantId, hash, "self_activation", loginCode);
      storeAccessCode = loginCode;
      application.merchantCodeIssuedAt = (/* @__PURE__ */ new Date()).toISOString();
    } else {
      const fresh = newMerchantCode();
      const freshHash = merchantCodeHash(fresh);
      if (freshHash) {
        db.setMerchantCode(tenantId, freshHash, "self_activation", fresh);
        storeAccessCode = fresh;
        application.merchantCodeIssuedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
    }
  } catch {
    storeAccessCode = null;
  }
  db.commit();
  notify({
    app: "admin",
    kind: "new_store_request",
    title: "\u0645\u062A\u062C\u0631 \u062C\u062F\u064A\u062F \u0641\u0639\u0651\u0644 \u062D\u0633\u0627\u0628\u0647",
    body: `${tenant.name} \u2014 ${tenant.city} \u2022 ${branches} \u0641\u0631\u0639 \u2022 \u0628\u062F\u0623 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 30 \u064A\u0648\u0645\u0627\u064B${storeAccessCode ? ` \u2022 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u062A\u062C\u0631 ${storeAccessCode}` : ""}`,
    linkTab: "merchants",
    tenantId
  }).catch(() => {
  });
  res.json({
    success: true,
    created: true,
    tenant,
    merchantCode: storeAccessCode,
    merchantCodeMessage: storeAccessCode ? codeOnlyMessage(storeAccessCode) : "\u062A\u0639\u0630\u0651\u0631 \u062A\u062C\u0647\u064A\u0632 \u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644 \u2014 \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F \u0639\u0628\u0631 \u0648\u0627\u062A\u0633\u0627\u0628.",
    welcomeMessage: welcomeMessage({ code: storeAccessCode || "", storeName: tenant.name })
  });
});
apiRouter.get("/admin/tenant-applications", adminAuthMiddleware, (req, res) => {
  const status = String(req.query.status || "all");
  const all = db.getTenantApplications();
  const filtered = status === "all" ? all : all.filter((a) => a.status === status);
  res.json({
    applications: filtered.sort((a, b) => a.createdAt < b.createdAt ? 1 : -1),
    counts: {
      pending: all.filter((a) => a.status === "pending").length,
      approved: all.filter((a) => a.status === "approved").length,
      rejected: all.filter((a) => a.status === "rejected").length,
      pendingBranches: all.filter((a) => a.status === "pending").reduce((s, a) => s + a.branchesCount, 0),
      feesExpectedSdg: all.filter((a) => a.status === "pending").reduce((s, a) => s + (a.registrationFeeSdg || 0), 0),
      feesCollectedSdg: all.filter((a) => a.status === "approved").reduce((s, a) => s + (a.registrationFeeSdg || 0), 0)
    },
    pricing: { registrationFeeSdg: TENANT_REGISTRATION_FEE_SDG, currency: "SDG" }
  });
});
apiRouter.post("/admin/tenant-applications/:id/review", adminAuthMiddleware, (req, res) => {
  const { decision, note, registrationFeeSdg, codeSentVia } = req.body || {};
  if (decision !== "approved" && decision !== "rejected") {
    return res.status(400).json({ error: "BAD_DECISION", message: "\u0627\u0644\u0642\u0631\u0627\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 approved \u0623\u0648 rejected." });
  }
  const existing = db.getTenantApplication(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  }
  const application = db.reviewTenantApplication(req.params.id, {
    decision,
    note,
    reviewedBy: req.actorName || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F",
    registrationFeeSdg: registrationFeeSdg === void 0 || registrationFeeSdg === null || registrationFeeSdg === "" ? void 0 : Number(registrationFeeSdg),
    activationCode: decision === "approved" ? existing.activationCode || newActivationCode() : void 0,
    codeSentVia: codeSentVia === "whatsapp" || codeSentVia === "sms" || codeSentVia === "email" ? codeSentVia : void 0
  });
  notify({
    app: application?.source === "merchant" ? "merchant" : "client",
    kind: "store_request_reviewed",
    title: decision === "approved" ? "\u062A\u0645\u062A \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629 \u0639\u0644\u0649 \u0645\u062A\u062C\u0631\u0643 \u{1F389}" : "\u062A\u0645 \u0631\u0641\u0636 \u0637\u0644\u0628 \u0627\u0644\u0645\u062A\u062C\u0631",
    body: decision === "approved" ? `\xAB${application?.storeName}\xBB \u2014 \u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644 ${application?.activationCode} \u2022 \u0642\u064A\u0645\u0629 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 ${(application?.registrationFeeSdg || 0).toLocaleString("en-US")} \u062C.\u0633` : `\xAB${application?.storeName}\xBB \u2014 ${application?.rejectionReason || "\u0644\u0645 \u064A\u0633\u062A\u0648\u0641 \u0627\u0644\u0634\u0631\u0648\u0637."}`,
    linkTab: void 0,
    recipientToken: application?.applicantToken
  }).catch(() => {
  });
  res.json({
    success: true,
    application,
    /* رسالة الواجهة: الكود لوحده عند الموافقة — رسالة الترحيب تُعرض مستقلة */
    message: decision === "approved" ? codeOnlyMessage(String(application?.activationCode || "")) : "\u062A\u0645 \u0631\u0641\u0636 \u0627\u0644\u0637\u0644\u0628."
  });
});
apiRouter.post("/admin/tenant-applications/:id/mark-sent", adminAuthMiddleware, (req, res) => {
  const via = req.body?.via;
  if (via !== "whatsapp" && via !== "sms" && via !== "email") {
    return res.status(400).json({ error: "BAD_CHANNEL", message: "\u0642\u0646\u0627\u0629 \u0627\u0644\u0625\u0631\u0633\u0627\u0644 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629." });
  }
  const application = db.markTenantApplicationCodeSent(req.params.id, via);
  if (!application) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0643\u0648\u062F \u0645\u064F\u0635\u062F\u0631 \u0644\u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628." });
  }
  res.json({ success: true, application });
});
apiRouter.delete("/admin/tenant-applications/:id", adminAuthMiddleware, (req, res) => {
  const removed = db.deleteTenantApplication(req.params.id);
  if (!removed) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  }
  res.json({ success: true });
});
var notificationAppOf = (value) => {
  if (value === "merchant" || value === "admin" || value === "client") return value;
  return "client";
};
apiRouter.get("/push/public-key", (_req, res) => {
  const key = getPublicKey();
  res.json({
    enabled: !!key,
    publicKey: key,
    message: key ? void 0 : "\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0627\u062A\u0641 \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645 \u0628\u0639\u062F."
  });
});
apiRouter.get("/notifications", (req, res, next) => {
  const app = notificationAppOf(req.query.app);
  const load = async () => {
    await db.refreshCollection("notifications").catch(() => {
    });
    const ownerToken = req.headers["x-owner-token"] || void 0;
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const tenantFilter = app === "merchant" ? req.tenantId : void 0;
    const rows = db.getNotifications({ app, ownerToken, tenantId: tenantFilter, limit });
    const unread = db.getNotifications({ app, ownerToken, tenantId: tenantFilter }).filter((n) => !n.read).length;
    res.json({ notifications: rows, unreadCount: unread, app });
  };
  if (app === "merchant") return merchantAuthMiddleware(req, res, () => {
    void load();
  });
  void load();
});
function notificationAccess(req, res, next) {
  const notification = db.getNotification(req.params.id);
  if (!notification) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (notification.app !== "merchant") return next();
  merchantAuthMiddleware(req, res, () => {
    if (notification.tenantId !== req.tenantId) {
      return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
    }
    next();
  });
}
apiRouter.post("/notifications/:id/read", notificationAccess, (req, res) => {
  const ok = db.markNotificationRead(req.params.id);
  if (!ok) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true });
});
apiRouter.post("/notifications/read-all", (req, res) => {
  const app = notificationAppOf(req.body?.app);
  const ownerToken = req.headers["x-owner-token"] || void 0;
  const mark = () => {
    const tenantId = app === "merchant" ? req.tenantId : void 0;
    const changed = db.markAllNotificationsRead({ app, ownerToken, tenantId });
    res.json({ success: true, changed });
  };
  if (app === "merchant") return merchantAuthMiddleware(req, res, mark);
  mark();
});
apiRouter.delete("/notifications/:id", notificationAccess, (req, res) => {
  const ok = db.deleteNotification(req.params.id);
  if (!ok) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true });
});
apiRouter.post("/push/subscribe", (req, res) => {
  const app = notificationAppOf(req.body?.app);
  const save = () => {
    const { subscription, ownerToken } = req.body || {};
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return res.status(400).json({ error: "BAD_SUBSCRIPTION", message: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629." });
    }
    const saved = db.savePushSubscription({
      endpoint,
      app,
      tenantId: app === "merchant" ? req.tenantId : void 0,
      ownerToken: ownerToken || void 0,
      keys: { p256dh, auth }
    });
    res.json({ success: true, id: saved.id });
  };
  if (app === "merchant") return merchantAuthMiddleware(req, res, save);
  save();
});
apiRouter.post("/push/unsubscribe", (req, res) => {
  const endpoint = req.body?.endpoint;
  if (!endpoint) return res.status(400).json({ error: "ENDPOINT_REQUIRED", message: "\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0637\u0644\u0648\u0628." });
  db.deletePushSubscription(endpoint);
  res.json({ success: true });
});
apiRouter.post("/push/test", (req, res) => {
  const app = notificationAppOf(req.body?.app);
  const ownerToken = req.headers["x-owner-token"] || void 0;
  const send = async () => {
    const notification = await notify({
      app,
      kind: "system",
      title: "\u0625\u0634\u0639\u0627\u0631 \u062A\u062C\u0631\u064A\u0628\u064A \u0645\u0646 \u0633\u0646\u062F",
      body: "\u0625\u0646 \u0648\u0635\u0644\u062A\u0643 \u0647\u0630\u0647 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0641\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0627\u062A\u0641 \u062A\u0639\u0645\u0644 \u0628\u0646\u062C\u0627\u062D \u2705",
      recipientToken: ownerToken,
      tenantId: app === "merchant" ? req.tenantId : void 0,
      telegram: false,
      ntfy: false
    });
    res.json({ success: true, notification });
  };
  if (app === "merchant") return merchantAuthMiddleware(req, res, () => {
    void send();
  });
  void send();
});
apiRouter.post("/notifications/scan", async (_req, res) => {
  const result = await runNotificationScan();
  res.json({ success: true, ...result });
});
apiRouter.get("/cron/notify-scan", cronAuthMiddleware, async (_req, res) => {
  const result = await runNotificationScan({ push: true });
  res.json({ success: true, ...result });
});
apiRouter.get("/cron/neon-usage", cronAuthMiddleware, async (req, res) => {
  const result = await runNeonUsage({ dryRun: req.query.dryRun === "1" });
  res.status(result.ok ? 200 : 503).json(result);
});
apiRouter.get("/cron/watchdog", cronAuthMiddleware, async (_req, res) => {
  const report = await runWatchdog();
  res.status(report.ok ? 200 : 503).json(report);
});
apiRouter.get("/cron/test-alert", adminAuthMiddleware, async (_req, res) => {
  if (!anyChannelConfigured()) {
    return res.status(400).json({
      ok: false,
      error: "ALERTS_NOT_CONFIGURED",
      hint: "\u0636\u064A\u0641 NTFY_TOPIC (\u0623\u0648 RESEND_API_KEY \u0648 ALERT_EMAIL_TO\u060C \u0623\u0648 \u062A\u0648\u0643\u0646 \u062A\u0644\u064A\u062C\u0631\u0627\u0645) \u0641\u064A Vercel \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0646\u0634\u0631.",
      channels: []
    });
  }
  const verdict = await notifyAll(
    "\u{1F514} \u062A\u062C\u0631\u0628\u0629 \u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0633\u0646\u062F\n\u0648\u0635\u0644\u0643 \u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u062F\u0647 \u064A\u0639\u0646\u064A \u0627\u0644\u0642\u0646\u0627\u0629 \u0634\u063A\u0627\u0644\u0629."
  );
  res.status(verdict.sent > 0 ? 200 : 502).json({ ok: verdict.sent > 0, ...verdict });
});
apiRouter.get("/cron/backup", cronAuthMiddleware, async (_req, res) => {
  const result = await runBackup();
  res.status(result.ok ? 200 : 500).json(result);
});
var lastLazyScan = 0;
apiRouter.post("/notifications/scan-lazy", async (_req, res) => {
  const now = Date.now();
  if (now - lastLazyScan < 6 * 60 * 60 * 1e3) {
    return res.json({ success: true, skipped: true });
  }
  lastLazyScan = now;
  const result = await runNotificationScan();
  res.json({ success: true, ...result });
});
apiRouter.get("/market-banners", (_req, res) => {
  res.json({ banners: db.getMarketBanners(true) });
});
apiRouter.post("/market-banners/:id/click", (req, res) => {
  const banner = db.trackMarketBannerClick(req.params.id);
  if (!banner) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, clicks: banner.clicks || 0 });
});
apiRouter.post("/market-banners/impressions", (req, res) => {
  const raw = req.body?.ids;
  const ids = Array.isArray(raw) ? raw.filter((i) => typeof i === "string").slice(0, 20) : [];
  if (!ids.length) {
    return res.status(400).json({ error: "IDS_REQUIRED", message: "\u0623\u0631\u0633\u0644 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0628\u0627\u0646\u0631\u0627\u062A." });
  }
  res.json({ success: true, counted: db.trackMarketBannerImpressions(ids) });
});
apiRouter.post("/market-banners/:id/impression", (req, res) => {
  const banner = db.trackMarketBannerImpression(req.params.id);
  if (!banner) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, impressions: banner.impressions || 0 });
});
apiRouter.get("/admin/market-banners", adminAuthMiddleware, (_req, res) => {
  res.json({ banners: db.getMarketBanners(false) });
});
apiRouter.post("/admin/market-banners", adminAuthMiddleware, (req, res) => {
  const { title, subtitle, badge, imageUrl, linkUrl, advertiserName, advertiserTenantId, sortOrder, active } = req.body || {};
  if (!title || String(title).trim().length < 3) {
    return res.status(400).json({ error: "TITLE_REQUIRED", message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u0627\u0646\u0631 \u0645\u0637\u0644\u0648\u0628." });
  }
  if (!imageUrl || !String(imageUrl).trim()) {
    return res.status(400).json({ error: "IMAGE_REQUIRED", message: "\u0623\u0636\u0641 \u0635\u0648\u0631\u0629 \u0644\u0644\u0628\u0627\u0646\u0631." });
  }
  const banner = db.createMarketBanner({
    title: String(title).trim(),
    subtitle: subtitle ? String(subtitle).trim() : void 0,
    badge: badge ? String(badge).trim() : void 0,
    imageUrl: String(imageUrl).trim(),
    linkUrl: linkUrl ? String(linkUrl).trim() : void 0,
    advertiserName: advertiserName ? String(advertiserName).trim() : void 0,
    advertiserTenantId: advertiserTenantId ? String(advertiserTenantId).trim() : void 0,
    active: active !== false,
    sortOrder: sortOrder !== void 0 && sortOrder !== null && Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : db.getMarketBanners().length + 1
  });
  res.json({ success: true, banner });
});
apiRouter.put("/admin/market-banners/:id", adminAuthMiddleware, (req, res) => {
  const patch = {};
  for (const key of ["title", "subtitle", "badge", "imageUrl", "linkUrl", "advertiserName", "advertiserTenantId", "active", "sortOrder"]) {
    if (req.body?.[key] !== void 0) {
      patch[key] = key === "sortOrder" ? Number(req.body[key]) : key === "active" ? !!req.body[key] : req.body[key];
    }
  }
  const banner = db.updateMarketBanner(req.params.id, patch);
  if (!banner) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, banner });
});
var bannersForRequestTenant = (req) => {
  const auth = req;
  return db.getMarketBannersForTenant(auth.tenantId);
};
var SPOT_PLANS = [
  { id: "spot_week", label: "\u0623\u0633\u0628\u0648\u0639", days: 7, priceSdg: 2500, rank: 3 },
  { id: "spot_month", label: "\u0634\u0647\u0631", days: 30, priceSdg: 8e3, rank: 2 },
  { id: "spot_quarter", label: "\u0663 \u0623\u0634\u0647\u0631", days: 90, priceSdg: 21e3, rank: 1 }
];
var tenantPlatformSubscriptionOk = (tenant) => {
  const raw = tenant?.subscriptionExpiresAt;
  if (!raw) return { ok: true, expiresAt: null };
  const t = new Date(raw).getTime();
  if (!Number.isFinite(t)) return { ok: true, expiresAt: null };
  if (t <= Date.now()) {
    return {
      ok: false,
      expiresAt: new Date(t).toISOString(),
      reason: "\u0628\u0627\u0642\u0629 \u0633\u0646\u062F \u0644\u0645\u062A\u062C\u0631\u0643 \u0645\u0646\u062A\u0647\u064A\u0629 \u2014 \u062C\u062F\u0651\u062F \u0627\u0634\u062A\u0631\u0627\u0643 \u0627\u0644\u0645\u0646\u0635\u0629 \u0623\u0648\u0644\u0627\u064B \u062B\u0645 \u0627\u0637\u0644\u0628 \u0627\u0644\u0638\u0647\u0648\u0631."
    };
  }
  return { ok: true, expiresAt: new Date(t).toISOString() };
};
apiRouter.get("/merchant/store-spot/plans", (_req, res) => {
  res.json({ plans: SPOT_PLANS, currency: "SDG" });
});
apiRouter.get("/merchant/store-spot", merchantAuthMiddleware, (req, res) => {
  const tenantId = req.tenantId;
  const banner = db.getMarketBannersForTenant(tenantId)[0] || null;
  const history = db.getSchema().storeSpotPayments.filter((p) => p.tenantId === tenantId).slice(0, 20);
  const tenant = db.getTenant(tenantId);
  res.json({
    banner: banner ? {
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle || "",
      imageUrl: banner.imageUrl,
      linkUrl: banner.linkUrl,
      active: banner.active,
      placement: banner.placement || "stores",
      subscription: banner.subscription || null
    } : null,
    /*
     * اقتراحات جاهزة للتاجر: اسم المتجر كما هو في السجل، وشعاره إن وُجد،
     * ورابط صفحته. القرار النهائي للإدارة، لكن التاجر لا يبدأ من صفر.
     */
    /** أهلية الظهور: باقة المنصة سارية؟ */
    eligibility: tenantPlatformSubscriptionOk(tenant),
    suggestion: {
      title: tenant?.tradeName || tenant?.name || "",
      subtitle: tenant?.city ? `\u0645\u062A\u062C\u0631 \u0641\u064A ${tenant.city} \u2014 \u0639\u0644\u0649 \u0633\u0646\u062F` : "\u0645\u062A\u062C\u0631 \u0639\u0644\u0649 \u0633\u0646\u062F",
      imageUrl: String(tenant?.logoUrl || tenant?.logo || "").trim(),
      linkUrl: tenant?.slug ? `/store/${tenant.slug}` : ""
    },
    history,
    plans: SPOT_PLANS
  });
});
apiRouter.post("/merchant/store-spot/subscribe", merchantAuthMiddleware, async (req, res) => {
  const tenantId = req.tenantId;
  const plan = SPOT_PLANS.find((p) => p.id === String(req.body?.planId || ""));
  if (!plan) return res.status(400).json({ error: "PLAN_REQUIRED", message: "\u0627\u062E\u062A\u0631 \u0628\u0627\u0642\u0629 \u0638\u0647\u0648\u0631 \u0635\u062D\u064A\u062D\u0629." });
  const paymentRef = String(req.body?.paymentRef || "").trim();
  const slipUrl = String(req.body?.slipUrl || "").trim();
  const spotTitle = String(req.body?.title || "").trim().slice(0, 60);
  const spotSubtitle = String(req.body?.subtitle || "").trim().slice(0, 80);
  const spotImage = String(req.body?.imageUrl || "").trim();
  if (!paymentRef && !slipUrl) {
    return res.status(400).json({
      error: "PROOF_REQUIRED",
      message: "\u0623\u0631\u0641\u0642 \u0631\u0642\u0645 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0623\u0648 \u0635\u0648\u0631\u0629 \u0625\u0634\u0639\u0627\u0631 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0642\u0628\u0644 \u0627\u0644\u0625\u0631\u0633\u0627\u0644."
    });
  }
  const tenant = db.getTenant(tenantId);
  if (!tenant) return res.status(404).json({ error: "TENANT_NOT_FOUND", message: "\u0627\u0644\u0645\u062A\u062C\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  const eligibility = tenantPlatformSubscriptionOk(tenant);
  if (!eligibility.ok) {
    return res.status(403).json({ error: "PLATFORM_SUBSCRIPTION_REQUIRED", message: eligibility.reason });
  }
  const banners = db.getMarketBannersForTenant(tenantId);
  let banner = banners[0];
  if (!banner) {
    banner = db.createMarketBanner({
      title: spotTitle || tenant.tradeName || tenant.name,
      subtitle: spotSubtitle || "\u0645\u062A\u062C\u0631 \u0639\u0644\u0649 \u0633\u0646\u062F",
      imageUrl: spotImage || "/icons/sanad-icon-512.png",
      linkUrl: `/store/${tenant.slug}`,
      advertiserName: tenant.tradeName || tenant.name,
      advertiserTenantId: tenantId,
      active: true,
      sortOrder: db.getMarketBanners().length + 1,
      placement: "stores"
    });
  }
  const record = {
    id: newId("spot"),
    tenantId,
    bannerId: banner.id,
    planId: plan.id,
    days: plan.days,
    amountSdg: plan.priceSdg,
    paymentRef: paymentRef || "\u0628\u062F\u0648\u0646 \u0645\u0631\u062C\u0639 \u2014 \u0635\u0648\u0631\u0629 \u0627\u0644\u0625\u0634\u0639\u0627\u0631",
    slipUrl,
    status: "pending_review",
    submittedAt: (/* @__PURE__ */ new Date()).toISOString(),
    /* ما طلبه التاجر لعرضه — يُطبَّق على البانر عند الاعتماد فقط */
    title: spotTitle,
    subtitle: spotSubtitle,
    imageUrl: spotImage
  };
  db.getSchema().storeSpotPayments.unshift(record);
  const prev = banner.subscription;
  const stillActive = !!prev && prev.status === "active" && new Date(prev.endsAt).getTime() > Date.now();
  if (!stillActive) {
    banner.subscription = {
      planId: plan.id,
      startsAt: (/* @__PURE__ */ new Date()).toISOString(),
      endsAt: (/* @__PURE__ */ new Date()).toISOString(),
      // يُضبط عند الاعتماد
      amountSdg: plan.priceSdg,
      paymentRef: record.paymentRef,
      slipUrl,
      status: "pending_review"
    };
  }
  db.commit();
  db.logAudit({
    tenantId,
    actorId: req.actorId || "merchant",
    actorName: req.actorName || "\u0627\u0644\u062A\u0627\u062C\u0631",
    action: "REQUEST_STORE_SPOT",
    entity: "MarketBanner",
    entityId: banner.id,
    details: `\u0637\u0644\u0628 \u0627\u0634\u062A\u0631\u0627\u0643 \u0638\u0647\u0648\u0631 \u0627\u0644\u0645\u062A\u062C\u0631 (${plan.label}) \u2014 ${record.paymentRef}`
  });
  res.json({ success: true, payment: record, message: "\u0623\u064F\u0631\u0633\u0644 \u0627\u0644\u0637\u0644\u0628 \u0644\u0644\u0625\u062F\u0627\u0631\u0629 \u0644\u0644\u0627\u0639\u062A\u0645\u0627\u062F." });
});
apiRouter.get("/admin/store-spots", adminAuthMiddleware, (_req, res) => {
  const rows = (db.getSchema().storeSpotPayments || []).slice(0, 200).map((p) => {
    const tenant = db.getTenant(p.tenantId);
    return { ...p, tenantName: tenant?.tradeName || tenant?.name || p.tenantId };
  });
  res.json({ requests: rows });
});
apiRouter.post("/admin/store-spots/:id/review", adminAuthMiddleware, (req, res) => {
  const { decision, note } = req.body || {};
  const schema = db.getSchema();
  const payment = (schema.storeSpotPayments || []).find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  if (payment.status !== "pending_review") {
    return res.status(400).json({ error: "ALREADY_REVIEWED", message: "\u062A\u0645\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628 \u0645\u0633\u0628\u0642\u0627\u064B." });
  }
  const banner = (schema.marketBanners || []).find((b) => b.id === payment.bannerId);
  const adminName = req.adminName || "\u0625\u062F\u0627\u0631\u0629 \u0633\u0646\u062F";
  if (decision === "approve") {
    const now = Date.now();
    const currentEnd = banner?.subscription?.endsAt ? new Date(banner.subscription.endsAt).getTime() : 0;
    const base = Math.max(currentEnd, now);
    const endsAt = new Date(base + payment.days * 864e5).toISOString();
    payment.status = "approved";
    payment.reviewedBy = adminName;
    payment.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
    payment.note = note;
    if (banner) {
      banner.subscription = {
        ...banner.subscription || {},
        planId: payment.planId,
        startsAt: banner.subscription?.startsAt || new Date(now).toISOString(),
        endsAt,
        amountSdg: payment.amountSdg,
        status: "active",
        approvedBy: adminName,
        approvedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      banner.active = true;
      banner.placement = "stores";
      const planRank = SPOT_PLANS.find((p) => p.id === payment.planId)?.rank ?? 9;
      banner.sortOrder = planRank;
      if (payment.title) banner.title = payment.title;
      if (payment.subtitle) banner.subtitle = payment.subtitle;
      if (payment.imageUrl) banner.imageUrl = payment.imageUrl;
    }
    db.commit();
    db.logAudit({
      tenantId: payment.tenantId,
      actorId: "admin",
      actorName: adminName,
      action: "APPROVE_STORE_SPOT",
      entity: "MarketBanner",
      entityId: payment.bannerId,
      details: `\u0627\u0639\u062A\u0645\u062F \u0627\u0634\u062A\u0631\u0627\u0643 \u0638\u0647\u0648\u0631 \u0627\u0644\u0645\u062A\u062C\u0631 \u062D\u062A\u0649 ${endsAt.slice(0, 10)}`
    });
    return res.json({ success: true, endsAt, banner });
  }
  if (decision === "reject") {
    payment.status = "rejected";
    payment.reviewedBy = adminName;
    payment.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
    payment.note = note;
    if (banner?.subscription?.status === "pending_review") {
      banner.subscription.status = "rejected";
    }
    db.commit();
    db.logAudit({
      tenantId: payment.tenantId,
      actorId: "admin",
      actorName: adminName,
      action: "REJECT_STORE_SPOT",
      entity: "MarketBanner",
      entityId: payment.bannerId,
      details: `\u0631\u0641\u0636 \u0627\u0634\u062A\u0631\u0627\u0643 \u0638\u0647\u0648\u0631 \u0627\u0644\u0645\u062A\u062C\u0631${note ? ` \u2014 ${note}` : ""}`
    });
    return res.json({ success: true });
  }
  return res.status(400).json({ error: "DECISION_REQUIRED", message: "\u062D\u062F\u0651\u062F \u0627\u0639\u062A\u0645\u0627\u062F\u0627\u064B \u0623\u0648 \u0631\u0641\u0636\u0627\u064B." });
});
apiRouter.get("/merchant/market-banners", merchantAuthMiddleware, (req, res) => {
  res.json({ banners: bannersForRequestTenant(req) });
});
apiRouter.get("/merchant/market-banners/:id/report", merchantAuthMiddleware, (req, res) => {
  const mine = bannersForRequestTenant(req).some((b) => b.id === req.params.id);
  if (!mine) {
    return res.status(404).json({ error: "NOT_FOUND", message: "\u0647\u0630\u0627 \u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u0628\u062D\u0633\u0627\u0628\u0643." });
  }
  const from = typeof req.query.from === "string" ? req.query.from : void 0;
  const to = typeof req.query.to === "string" ? req.query.to : void 0;
  const report = db.getMarketBannerReport(req.params.id, from, to);
  if (!report) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, ...report });
});
apiRouter.get("/admin/market-banners/:id/report", adminAuthMiddleware, (req, res) => {
  const from = typeof req.query.from === "string" ? req.query.from : void 0;
  const to = typeof req.query.to === "string" ? req.query.to : void 0;
  const report = db.getMarketBannerReport(req.params.id, from, to);
  if (!report) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, ...report });
});
apiRouter.post("/admin/market-banners/:id/reset-clicks", adminAuthMiddleware, (req, res) => {
  const banner = db.resetMarketBannerClicks(req.params.id);
  if (!banner) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true, banner });
});
apiRouter.delete("/admin/market-banners/:id", adminAuthMiddleware, (req, res) => {
  const removed = db.deleteMarketBanner(req.params.id);
  if (!removed) return res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0628\u0627\u0646\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  res.json({ success: true });
});

// server.ts
init_pg();
init_storage();
init_alerts();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var tail = Promise.resolve();
var MAX_HOLD_MS = 25e3;
function withInstanceLock(fn) {
  const run = tail.then(fn, fn);
  tail = run.then(
    () => void 0,
    () => void 0
  );
  return run;
}
function createApp() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use("/api", async (req, res, next) => {
    if (isDatabaseIndependentAdminSession(req.method, req.path)) return next();
    if (req.path === "/cron/neon-usage" || req.path === "/media" || req.path.startsWith("/media/") || req.path.startsWith("/barcode-lookup/")) {
      return next();
    }
    if (!isDbEnabled()) {
      return next();
    }
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if (isMutation && isDbEnabled() && !db.isPersisting()) {
      let ready2 = db.isPersisting();
      if (!ready2) {
        try {
          await db.init();
          ready2 = db.isPersisting();
        } catch {
          ready2 = false;
        }
      }
      if (!ready2) {
        return res.status(503).json({
          error: "DB_UNAVAILABLE",
          message: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u062A\u0648\u0642\u0641\u0629 \u0645\u0624\u0642\u062A\u0627\u064B \u2014 \u0644\u0645 \u064A\u064F\u062D\u0641\u0638 \u0645\u0627 \u0623\u062F\u062E\u0644\u062A\u0647. \u062D\u0627\u0648\u0644 \u0628\u0639\u062F \u0642\u0644\u064A\u0644\u060C \u0648\u0644\u0627 \u062A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062D\u0641\u0638."
        });
      }
    }
    if (isMutation) {
      const originalJson = res.json.bind(res);
      let flushed = false;
      res.json = ((body) => {
        if (flushed) return originalJson(body);
        flushed = true;
        db.flush({ lock: false }).then(() => originalJson(body)).catch((err) => {
          const message = err.message;
          console.error("[DB] Flush failed:", message);
          recordDbError(err);
          res.status(/timeout/i.test(message) ? 503 : 500);
          originalJson({
            error: "DB_WRITE_FAILED",
            message: "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A\u060C \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.",
            detail: message
          });
        });
        return res;
      });
    }
    withInstanceLock(async () => {
      let bootstrapFailed = false;
      try {
        await db.init();
        const cacheMs = Number(process.env.SANAD_DB_CACHE_MS ?? 15e3);
        await db.refresh(
          isMutation ? { force: true } : { maxAgeMs: Number.isFinite(cacheMs) && cacheMs > 0 ? cacheMs : 0 }
        );
      } catch (err) {
        recordDbError(err);
        bootstrapFailed = true;
        console.error("[DB] Request bootstrap failed:", err.message);
      }
      if (req.path !== "/health" && (bootstrapFailed || !db.isPersisting())) {
        res.status(503).json({ error: "DB_UNAVAILABLE", message: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u062A\u0648\u0642\u0641\u0629 \u2014 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D\u0629\u060C \u0648\u0627\u0644\u062D\u0641\u0638 \u0645\u0639\u0637\u0651\u0644 \u0645\u0624\u0642\u062A\u0627\u064B." });
        return;
      }
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(guard);
          resolve();
        };
        const guard = setTimeout(finish, MAX_HOLD_MS);
        if (typeof guard.unref === "function") guard.unref();
        res.on("finish", finish);
        res.on("close", finish);
        next();
      });
    }).catch((err) => {
      console.error("[API] Request failed:", err.message);
      if (!res.headersSent) next(err);
    });
  });
  app.use("/api", apiRouter);
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      service: "Sanad POS",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      database: {
        enabled: isDbEnabled(),
        target: dbTarget(),
        tables: db.tableCount(),
        persisted: db.isPersisting(),
        lastError: lastDbError
      },
      // الملفات فين بتتخزن، والتنبيهات مفعّلة ولا لأ — من نظرة واحدة.
      media: { storage: storageMode() },
      alerts: { channels: channelsConfigured() }
    });
  });
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "NOT_FOUND", message: "\u0627\u0644\u0645\u0633\u0627\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629 \u0645\u0646 \u0627\u0644\u062E\u0627\u062F\u0645." });
  });
  app.use("/assets", express.static(path.resolve(__dirname, "public/assets")));
  app.use("/icons", express.static(path.resolve(__dirname, "public/icons")));
  app.use(express.static(path.resolve(__dirname, "dist")));
  app.get("*", (req, res) => {
    res.sendFile(path.resolve(__dirname, "dist", "index.html"));
  });
  return app;
}
async function handler(req, res) {
  const app = createApp();
  return new Promise((resolve) => {
    app(req, res, () => resolve());
  });
}
export {
  createApp,
  handler as default
};
