/**
 * Notification service — one entry point used by every route.
 *
 * A notification always lands in the in-app feed (the bell) and, when the
 * receiving device has a push subscription, is also delivered as a real
 * phone notification through the service worker.
 */
import webpush from 'web-push';
import { db } from './db.ts';
import { sendTelegram, telegramEnabledFor } from './telegram.ts';
import { sendNtfy, ntfyEnabledFor } from './ntfy.ts';
import type { AppNotification, NotificationApp, NotificationKind } from '../types/index.ts';

const CONTACT = process.env.VAPID_CONTACT || 'mailto:admin@sanad.sd';

let configured = false;

/**
 * VAPID keys are read from the environment when available; otherwise a pair
 * is generated once and stored in the database so every serverless instance
 * (and every future deploy) signs with the same key.
 */
export function initPush(): { publicKey: string; privateKey: string } | null {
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
    console.warn('[push] VAPID initialisation failed:', err);
    return null;
  }
}

export function getPublicKey(): string | null {
  const keys = initPush();
  return keys ? keys.publicKey : null;
}

interface NotifyInput {
  app: NotificationApp;
  kind: NotificationKind;
  title: string;
  body: string;
  linkTab?: string;
  recipientToken?: string;
  tenantId?: string;
  /** Optional short lock-screen text; the in-app body remains complete. */
  pushBody?: string;
  /** Extra payload merged into the push message (e.g. a deep link). */
  pushData?: Record<string, any>;
  /** Skip creating a duplicate when this key was already used. */
  dedupeKey?: string;
  /** Re-attempt phone push even when the in-app notification already exists. */
  pushOnDuplicate?: boolean;
  /** Set false when the caller delivers to Telegram itself (avoids doubles). */
  telegram?: boolean;
  /**
   * Set false when the caller wants its own ntfy message (e.g. one summary
   * instead of fifteen separate pushes for a low-stock scan).
   */
  ntfy?: boolean;
}

/** Create the in-app notification and fire the push to matching devices. */
export async function notify(input: NotifyInput): Promise<AppNotification> {
  if (input.dedupeKey) {
    /* نحدّث الحالة من Postgres أولاً: النسخة الحالية من التطبيق قد تكون
       لم ترَ المفتاح الذي كتبته نسخة أخرى قبل ثوانٍ. */
    await db.reloadNotifications().catch(() => {});
    const existing = db.getNotificationByDedupeKey(input.dedupeKey);
    if (existing) {
      if (input.pushOnDuplicate) {
        await sendPush(input, existing).catch((err) => {
          console.warn('[push] duplicate re-send failed:', err?.message || err);
        });
      }
      return existing;
    }
  }
  /*
   * كل تنبيه يظهر في التطبيقات الثلاثة (قرار المستخدم 2026-12-05):
   * «أي إشعار كان يظهر لي على الإدارة وعلى تطبيق التجار والجمهور، الآن يقول
   * على تلجرام» — السبب أن بعض المستدعين يحدّدون تطبيقاً واحداً فقط.
   * صرنا نُنشئ نسخة لكل تطبيق لا تنطبق عليه (merchant عند عدم وجود متجر)،
   * مع بقاء tenantId كما هو: شاشة التاجر تُفلتر بمتجره، والإدارة والجمهور
   * يرونها عامة. تلجرام/ntfy لا تتكرر لأن الإرسال يحدث مرة واحدة أدناه.
   */
  const apps: NotificationApp[] = Array.from(
    new Set<NotificationApp>([input.app, 'admin', 'client'])
  );
  if (input.tenantId) apps.push('merchant');

  let notification: AppNotification | null = null;
  for (const app of apps) {
    const created = db.createNotification({
      dedupeKey: app === input.app ? input.dedupeKey : (input.dedupeKey ? `${input.dedupeKey}|${app}` : undefined),
      app,
      kind: input.kind,
      title: input.title,
      body: input.body,
      linkTab: input.linkTab,
      recipientToken: input.recipientToken,
      tenantId: input.tenantId,
    });
    if (!notification) notification = created;
  }

  /* النسخة الأصلية فقط تُستخدم لإرسال الدفع (بلا تكرار) */
  const primary = notification!;
  await sendPush(input, primary).catch((err) => {
    console.warn('[push] send failed:', err?.message || err);
  });

  /*
   * الحفظ الفوري في قاعدة البيانات قبل أي إرسال.
   * ---------------------------------------------------------------------
   * ليه: كل إشعار يُخزَّن في الذاكرة ويُعلَّم «متسخاً» فقط، والتفريغ إلى
   * Postgres يحدث في نهاية مسار الطلب. على Vercel كل طلب قد يعمل في نسخة
   * مختلفة بذاكرة فارغة، فتقرأ `hasNotificationKey` «لا يوجد» وتُرسل نفس
   * التنبيه مرة أخرى — وهذا سبب وصول 6 رسائل متكررة دفعة واحدة إلى تلجرام.
   * الحفظ هنا يجعل المفتاح موجوداً لكل النسخ فوراً.
   */
  await db.flush({ lock: false }).catch(() => {});

  /*
   * تليجرام — قناة واحدة، مرة واحدة.
   * kinds = 'all' تعني أن كل تنبيه يمرّ من هنا؛ ولهذا لا يجوز أن يرسل
   * المستدعي رسالة ثانية بنفسه (راكم تنبيه تليجرام سابقاً في مسارات أخرى).
   */
  if (input.telegram !== false && telegramEnabledFor(input.kind)) {
    await sendTelegram(`*${input.title}*\n\n${input.body}`).catch((err) => {
      console.warn('[telegram] send failed:', err?.message || err);
    });
  }

  /*
   * Fourth channel: ntfy — تنبيه على الجوال بلا تسجيل ولا دفع.
   * يعمل حتى لو تليجرام مقفول في الدولة (رسوم تسجيل الدخول)، ولهذا هو
   * القناة الافتراضية في سند. يُرسل نفس نص الإشعار بلا علامات تنسيق.
   */
  if (input.ntfy !== false && ntfyEnabledFor(input.kind)) {
    await sendNtfy(input.title, input.body).catch((err) => {
      console.warn('[ntfy] send failed:', err?.message || err);
    });
  }

  return primary;
}

/**
 * مفتاح إيقاف إشعارات المتصفح.
 * ---------------------------------------------------------------------------
 * طلب المستخدم: «الإشعارات ما مظبوطة، أريد إلغاء مولّد الإشعارات واستبداله
 * بتلجرام». لذلك صار Push **معطّلاً افتراضياً**، ولا يُشغَّل إلا إذا وضع
 * المالك PUSH_NOTIFICATIONS=enabled في بيئة الخادم صراحةً. الافتراضي هو
 * تلجرام (مجاني وبلا فيزا)، مع بقاء الإشعارات داخل التطبيق (الجرس).
 */
const pushDisabled = (): boolean =>
  String(process.env.PUSH_NOTIFICATIONS || 'disabled').trim().toLowerCase() !== 'enabled';

async function sendPush(input: NotifyInput, notification: AppNotification): Promise<void> {
  if (pushDisabled()) return;
  if (!configured && !initPush()) return;
  // Merchant push is always store-scoped. A merchant notification without a
  // tenant must not blast every registered merchant device.
  if (notification.app === 'merchant' && !notification.tenantId) return;

  const subscriptions = db.getPushSubscriptions({
    app: input.app,
    tenantId: notification.app === 'merchant' ? notification.tenantId : undefined,
  }).filter((s) => {
    // A tenant notification must never reach an unbound/legacy device or another store.
    if (notification.app === 'merchant' && notification.tenantId && s.tenantId !== notification.tenantId) return false;
    if (notification.recipientToken) return s.ownerToken === notification.recipientToken;
    return true;
  });

  if (subscriptions.length === 0) return;

  const payload = JSON.stringify({
    title: input.title,
    body: input.pushBody ?? input.body,
    icon: '/icons/sanad-icon-192.png',
    badge: '/icons/sanad-favicon-96.png',
    url: buildUrl(input.app, input.linkTab, input.pushData),
    tag: notification.id,
    kind: input.kind,
    ...(input.pushData || {}),
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          payload,
          { TTL: 3600, timeout: 5000 }
        );
      } catch (err: any) {
        // 404/410 = the device dropped the subscription
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          db.deletePushSubscription(sub.endpoint);
        } else {
          console.warn('[push] delivery error:', err?.statusCode, err?.message);
        }
      }
    })
  );
}

/** Deep link back into the right app + tab. */
function buildUrl(app: NotificationApp, linkTab?: string, extra?: Record<string, any>): string {
  if (extra?.url) return String(extra.url);
  const base = `/?app=${app}`;
  return linkTab ? `${base}&tab=${encodeURIComponent(linkTab)}` : base;
}

/* ------------------------------------------------------------------ */
/*  Automatic alerts — low stock + subscription expiry                 */
/* ------------------------------------------------------------------ */

/**
 * Low-stock alerts.
 *
 * Runs after every sale / inventory change. For each product that dropped to
 * or below its reorder point we create a merchant notification, but only once
 * per product per day (tracked with a `low_stock:<product>:<day>` key so a
 * busy shop does not get flooded).
 */
export async function notifyLowStock(
  tenantId: string,
  opts: { branchId?: string; push?: boolean } = {}
): Promise<number> {
  const alerts = db.syncInventoryAlerts(tenantId);
  const relevant = opts.branchId ? alerts.filter((a) => a.branchId === opts.branchId) : alerts;
  const day = new Date().toISOString().slice(0, 10);
  let sent = 0;

  /** الأصناف الجديدة فقط — ما أدخلناه في هذه الدورة */
  const fresh: string[] = [];

  for (const alert of relevant) {
    const key = `low_stock:${alert.productId}:${alert.branchId}:${day}`;
    if (db.hasNotificationKey(key)) continue;

    const title = alert.currentQuantity === 0 ? 'نفاد صنف من المخزون' : 'نقص في المخزون';
    const body = `${alert.productName} — المتبقي ${alert.currentQuantity} فقط في ${alert.branchName} (حد إعادة الطلب ${alert.reorderPoint}).`;

    /*
     * إشعار داخلي لكل صنف (يظهر في جرس التطبيق) — بلا تنبيه ntfy لكل واحد.
     * السبب: فحص المخزون قد يجد ١٥ صنفاً في نفس اللحظة، فيصل الجوال ١٥
     * تنبيهاً متتالياً في ثانية واحدة. التنبيه الخارجي يُرسل مرة واحدة
     * كملخّص بعد الحلقة.
     */
    await notify({
      app: 'merchant',
      kind: 'low_stock',
      title,
      body,
      linkTab: 'inventory',
      tenantId,
      dedupeKey: key,
      ntfy: false,
      /*
       * لا تليجرام لكل صنف: فحص واحد قد يجد عشرة أصناف فيصل عشر رسائل في
       * ثانية — وهي الشكوى نفسها. التجميع يحدث أدناه برسالة واحدة.
       */
      telegram: false,
    });
    fresh.push(body);
    sent++;
  }

  /*
   * التنبيه الخارجي (ntfy) يُرسل من الفحص المجدول فقط، لا من كل فتح للتطبيق
   * ولا من كل عملية بيع. السبب: Vercel يشغّل عدة نسخ، وكل نسخة تنفّذ الفحص
   * عند طلب العميل — فيتكرر التنبيه ٣–٤ مرات. الحساب الداخلي (الجرس) يظل
   * فورياً لكل صنف، أما الجوال فيوصله ملخّص واحد في اليوم.
   */
  /*
   * رسالة تلجرام واحدة لكل متجر في اليوم: عدد الأصناف + أهم أربعة أسماء.
   * مفتاح dedupe يومي باسم المتجر يمنع تكرارها من نسخ Vercel المتعددة حتى
   * لو نُفّذ الفحص عشر مرات في اليوم.
   */
  if (fresh.length > 0 && telegramEnabledFor('low_stock')) {
    /*
     * مرة واحدة عند النقص — لا يومياً.
     * -------------------------------------------------------------------
     * طلب المستخدم: «مرة واحدة عند النقص». المفتاح صار لكل حالة صنف
     * (نفاد/نقص) لا لكل يوم: لو الصنف نزل تحت الحد اليوم ثم عاد فوقه
     * وارتفع مخزونه الشهر القادم، يصلك تنبيه جديد عند النقص التالي —
     * لكن لا تتكرر الرسالة كل صباح لنفس الحالة.
     */
    const summaryKey = `low_stock_state:${tenantId}`;
    await db.reloadNotifications().catch(() => {});
    if (!db.hasNotificationKey(summaryKey)) {
      const outOfStock = fresh.filter((l) => l.includes('المتبقي 0 ')).length;
      const head = fresh.slice(0, 4).map((l) => `• ${l}`).join('\n');
      const rest = fresh.length > 4 ? `\n• و${fresh.length - 4} صنفاً آخر في تبويب المخزون` : '';
      await notify({
        app: 'merchant',
        kind: 'low_stock',
        title: outOfStock > 0 ? `تنبيه مخزون — ${fresh.length} صنفاً (${outOfStock} نافد)` : `تنبيه مخزون — ${fresh.length} صنفاً`,
        body: `${head}${rest}`,
        linkTab: 'inventory',
        tenantId,
        dedupeKey: summaryKey,
        ntfy: false,
      });
      await db.flush({ lock: false }).catch(() => {});
    }
  }

  if (fresh.length > 0 && opts.push === true && ntfyEnabledFor('low_stock')) {
    const head = fresh.slice(0, 4).join('\n• ');
    const rest = fresh.length > 4 ? `\n• و${fresh.length - 4} صنفاً آخر في تبويب المخزون` : '';
    await sendNtfy(
      fresh.some((l) => l.includes('المتبقي 0 ')) ? 'نفاد أصناف من المخزون' : 'نقص في المخزون',
      `• ${head}${rest}`,
      { priority: 4, tags: 'warning' }
    ).catch(() => {});
  }

  return sent;
}

/**
 * Subscription expiry warnings.
 *
 * Warns the merchant 7, 3 and 1 day before expiry (and on the expiry day),
 * once per stage. Also tells the super admin when a tenant has actually
 * expired so they can follow up.
 */
export async function notifySubscriptionExpiry(): Promise<number> {
  const tenants = db.getSchema().tenants;
  const now = Date.now();
  let sent = 0;

  for (const tenant of tenants) {
    const expires = new Date(tenant.subscriptionExpiresAt).getTime();
    if (!Number.isFinite(expires)) continue;

    const daysLeft = Math.ceil((expires - now) / (24 * 60 * 60 * 1000));

    let stage: string | null = null;
    if (daysLeft <= 0) stage = 'expired';
    else if (daysLeft === 1) stage = 'd1';
    else if (daysLeft === 3) stage = 'd3';
    else if (daysLeft === 7) stage = 'd7';

    if (!stage) continue;

    const key = `subscription:${tenant.id}:${stage}:${new Date().toISOString().slice(0, 10)}`;
    if (db.hasNotificationKey(key)) continue;

    await notify({
      app: 'merchant',
      kind: 'subscription',
      title:
        stage === 'expired'
          ? 'انتهت مدة اشتراكك — خدمتك تعمل'
          : `اشتراكك ينتهي بعد ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'}`,
      /*
       * لا نُهدد بالإيقاف: السياسة «تمديد بلا إيقاف». الرسالة تطمئن التاجر
       * أن متجره يعمل، وتذكّره أن المبلغ يتراكم كمؤجل يُسدَّد لاحقاً.
       */
      body:
        stage === 'expired'
          ? `«${tenant.tradeName || tenant.name}» — انتهت المدة ومتجرك يعمل كالمعتاد. جدّد متى استطعت، ويُسجَّل ما بعد الانتهاء كمبلغ مؤجل يُسدَّد مع التمديد.`
          : `«${tenant.tradeName || tenant.name}» — تاريخ الانتهاء ${new Date(tenant.subscriptionExpiresAt).toLocaleDateString('ar-EG')}. متجرك لن يتوقف؛ جدّد في الوقت المناسب.`,
      linkTab: 'subscription',
      tenantId: tenant.id,
      dedupeKey: key,
    });

    if (stage === 'expired') {
      const adminKey = `subscription-admin:${tenant.id}:${new Date().toISOString().slice(0, 10)}`;
      if (!db.hasNotificationKey(adminKey)) {
        await notify({
          app: 'admin',
          kind: 'subscription',
          title: 'اشتراك تاجر منتهٍ',
          body: `«${tenant.tradeName || tenant.name}» — ${tenant.city} • يحتاج متابعة تجديد.`,
          linkTab: 'payments_queue',
          tenantId: tenant.id,
          dedupeKey: adminKey,
        });
      }
    }

    sent++;
  }

  return sent;
}

/** Runs every automatic scan; safe to call often (everything is de-duplicated). */
export async function runNotificationScan(
  opts: { push?: boolean } = {}
): Promise<{ lowStock: number; subscriptions: number }> {
  let lowStock = 0;
  const seen = new Set<string>();

  for (const tenant of db.getSchema().tenants) {
    if (seen.has(tenant.id)) continue;
    seen.add(tenant.id);
    try {
      lowStock += await notifyLowStock(tenant.id, { push: opts.push === true });
    } catch (err) {
      console.warn('[notify] low stock scan failed:', err);
    }
  }

  let subscriptions = 0;
  try {
    subscriptions = await notifySubscriptionExpiry();
  } catch (err) {
    console.warn('[notify] subscription scan failed:', err);
  }

  return { lowStock, subscriptions };
}
