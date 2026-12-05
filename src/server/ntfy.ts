/**
 * قناة ntfy — تنبيه على الجوال بلا اشتراك ولا بطاقة ولا حساب.
 *
 * ليه: تليجرام صار يطلب «رسوم رسائل نصية» على بعض الدول (السودان منها) عند
 * تسجيل الدخول، والدفع غير متاح بلا فيزا/ماستركارد. وntfy لا يحتاج أي تسجيل:
 * اسم قناة فقط، وتطبيق على الجوال يشترك في الاسم، فيوصل التنبيه في ثانية.
 *
 * الضبط (اختياري — القيمة الافتراضية تعمل بلا أي إعداد):
 *   NTFY_TOPIC    اسم القناة (افتراضياً قناة سند الخاصة)
 *   NTFY_SERVER   خادم آخر عند الحاجة (افتراضياً https://ntfy.sh)
 *   NTFY_KINDS    أنواع التنبيهات المرسلة، مفصولة بفواصل (افتراضياً all)
 *
 * قاعدة أمان: القناة الداخلية مكشوفة لمن يعرف اسمها، فالرسائل هنا لا تحتوي
 * على كلمات مرور ولا بيانات دفع. مُعرّف القناة لا يُعاد للعميل إلا مقنّعاً.
 */

import { isDbEnabled, query } from './pg.ts';

/** قناة سند — منفصلة عن قناة منصة الطالب السوداني حتى لا تختلط التنبيهات */
const DEFAULT_TOPIC = 'sanad-alerts-x7k2m9';

/*
 * قرار المستخدم (2026-12-05): «الأفضل والأسرع» ⇒ تنبيهات ntfy مفعّلة
 * افتراضياً على قناة سند، لأنها لا تحتاج حساباً ولا رسوماً (تلجرام يطلب
 * رسوماً في السودان) وتصل في ثانية. NTFY_TOPIC='koff' يعطّلها عند الحاجة.
 */
const topic = () => String(process.env.NTFY_TOPIC || DEFAULT_TOPIC).trim();
const server = () => String(process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/+$/, '');
/*
 * كان ntfy **معطّلاً** (NTFY_TOPIC=koff) لأن قناة عامة أنتجت إشعارات غريبة
 * متكررة. القناة الآن **خاصة بسند** (DEFAULT_TOPIC) وكل التنبيهات تمرّ من
 * مسار واحد مع منع تكرار في قاعدة البيانات — فالإزعاج السابق لن يتكرر.
 * NTFY_KINDS='koff' ما زال يتيح إسكات قناة بعينها.
 */
const kindList = () =>
  String(process.env.NTFY_KINDS || 'all')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export interface NtfyVerdict {
  sent: number;
  skipped: string;
}

export const ntfyConfigured = (): boolean => {
  const t = topic();
  return !!t && t !== 'koff' && t !== 'off' && t !== 'none';
};

export const ntfyEnabledFor = (kind?: string): boolean => {
  if (!ntfyConfigured()) return false;
  const kinds = kindList();
  if (kinds.includes('all')) return true;
  return !!kind && kinds.includes(String(kind).toLowerCase());
};

/**
 * كاش منع التكرار داخل نفس النسخة من الخادم.
 *
 * ليه: فحص المخزون يُنادى مع كل تحميل للتطبيق، وقاعدة البيانات في هذه النسخة
 * قد تُعاد قراءتها لكل نسخة خادم جديدة، فتتكرر نفس التنبيهات (وصلت ١٤ رسالة
 * متطابقة في ثانيتين). الكاش يقلّصها إلى رسالة واحدة لكل حدث في نفس النسخة.
 * الحد الفعلي: النسخ المختلفة قد ترسل كل واحدة مرة — لذلك لا نعتمد عليه
 * لحفظ السجل، بل لمنع الإزعاج فقط.
 */
const DEDUPE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE = 500;
const recent = new Map<string, number>();

const recentlySent = (key: string): boolean => {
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

/**
 * حدّ إرسال بسيط: ٦ رسائل في الدقيقة لكل نسخة خادم.
 * ليه: لو انطلق فحص كبير (أو تكرّر نداء من نسختين)، الأسوأ أن يصل تنبيه
 * ناقص بدل أن يمتلئ جوال صاحب المتجر بالرسائل.
 */
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 6;
let windowStart = 0;
let windowCount = 0;

const rateLimited = (): boolean => {
  const now = Date.now();
  if (now - windowStart > RATE_WINDOW_MS) {
    windowStart = now;
    windowCount = 0;
  }
  if (windowCount >= RATE_MAX) return true;
  windowCount += 1;
  return false;
};

/*
 * منع التكرار بين النسخ (cross-instance).
 *
 * ليه: Vercel يشغّل عدة نسخ من نفس الخادم، وكل نسخة لها ذاكرتها، فالكاش
 * المحلي لا يمنع نسختين من إرسال نفس التنبيه (وهذا سبب التكرار الذي ظهر).
 * الحل: مفتاح في Postgres نفسه — أول نسخة تُدخله «تكسب» والبقية تُسكت.
 * لو لم تكن قاعدة البيانات مفعّلة (أو تعطّلت) نرجع للكاش المحلي بهدوء.
 */
const CLAIM_TABLE = 'sanad_ntfy_claims';
let claimTableReady = false;

async function claimInDb(key: string): Promise<boolean | null> {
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
    /* تنظيف قديم خفيف حتى لا تكبر الطاولة */
    await query(`DELETE FROM ${CLAIM_TABLE} WHERE sent_at < now() - interval '7 days'`);
    const res = await query(
      `INSERT INTO ${CLAIM_TABLE} (key) VALUES ($1) ON CONFLICT (key) DO NOTHING RETURNING key`,
      [key]
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    /* أي عطل هنا لا يجوز أن يمنع التنبيه */
    return null;
  }
}

/** إرسال تنبيه واحد. لا يرمي استثناءً أبداً. */
export async function sendNtfy(
  title: string,
  body: string,
  opts: { priority?: 1 | 2 | 3 | 4 | 5; tags?: string; dedupe?: boolean } = {}
): Promise<NtfyVerdict> {
  const t = topic();
  if (!t) return { sent: 0, skipped: 'NOT_CONFIGURED' };
  /*
   * منع التكرار يُطبَّق افتراضياً، لكنه يُلغى لرسائل مثل «جرّب التنبيه»
   * ورسائل المراقبة: من يضغط الزر مرتين يجب أن يرى نتيجتين، ولا معنى
   * لإسكات تنبيه عطل لأن نصه تكرّر.
   */
  if (opts.dedupe !== false) {
    const key = `${title}|${body}`.replace(/\s+/g, ' ').trim();
    /* الأولوية للحجز في قاعدة البيانات (يمنع التكرار بين النسخ)، ثم الكاش المحلي */
    const dbClaim = await claimInDb(key);
    if (dbClaim === false) return { sent: 0, skipped: 'DUPLICATE' };
    if (dbClaim === null && recentlySent(key)) return { sent: 0, skipped: 'DUPLICATE' };
  }
  if (rateLimited()) return { sent: 0, skipped: 'RATE_LIMITED' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    /*
     * النشر عبر JSON لا عبر الترويسات: fetch في Node يرفض أي حرف عربي
     * داخل قيمة ترويسة، وتشفيره بـencodeURIComponent يجعل العنوان يظهر
     * للمستخدم رموزاً (%D8%AA…). الـJSON يقبل UTF-8 كما هو.
     */
    const res = await fetch(`${server()}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        topic: t,
        title: title.slice(0, 120),
        message: body.slice(0, 1500),
        priority: opts.priority ?? 3,
        ...(opts.tags ? { tags: opts.tags.split(',').map((s) => s.trim()).filter(Boolean) } : {}),
      }),
      signal: controller.signal,
    });
    if (res.ok) return { sent: 1, skipped: '' };
    return { sent: 0, skipped: `API_${res.status}` };
  } catch (err) {
    return { sent: 0, skipped: (err as Error).name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
  } finally {
    clearTimeout(timer);
  }
}

/** وصف مقنّع لحالة القناة — آمن لعرضه في الواجهة */
export const ntfyStatus = () => {
  const t = topic();
  const masked = t ? `${t.slice(0, 4)}…${t.slice(-3)}` : '';
  return { configured: ntfyConfigured(), topic: masked, kinds: kindList() };
};
