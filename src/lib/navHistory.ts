/**
 * سجل تنقّل موحّد يقرأه زر الرجوع في التلفون.
 * ---------------------------------------------------------------------------
 * الشكوى: «زر الرجوع في التلفون يخرجك تماماً من التطبيق؛ الصحيح يرجعك للصفحة
 * السابقة ثم السابقة».
 *
 * السبب: كل التنقّل داخل التطبيق (تبديل التطبيق، التبويبات، النوافذ) كان
 * حالة React فقط، وسجل الـWebView يبقى بخطوة واحدة. فيضغط المستخدم رجوعاً
 * فلا يجد صفحة في السجل → يخرج من التطبيق.
 *
 * الحل: خطوة سجل حقيقية عند كل تنقّل. نستخدم `location.hash` لا `pushState`
 * لأن تغيير الـhash يُنشئ خطوة تنقّل في كل إصدارات WebView (كذلك كانت
 * `useAppHistory` في تطبيق الجمهور).
 *
 * الصيغة:  #n=<JSON مشفّر>  مثل  #n={"app":"merchant","tab":"pos"}
 *
 * ويبقى `?app=` في العنوان كما هو — فالـhash لا يمسّ مسار الصفحة ولا
 * يعيد تحميلها.
 */

export interface NavState {
  /** التطبيق: client | merchant | super_admin */
  app?: string;
  /** التبويب داخل تطبيق التاجر أو الإدارة */
  tab?: string;
  /** تبويب/شاشة تطبيق الجمهور */
  clientTab?: string;
  /** شاشة فرعية في تطبيق الجمهور (store / ad / browse ...) */
  page?: string;
  /** معرّف المتجر أو الإعلان */
  id?: string;
}

const HASH_PREFIX = '#n=';

export function readNavHash(hash: string = typeof window !== 'undefined' ? window.location.hash : ''): NavState | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(hash.slice(HASH_PREFIX.length)));
    return parsed && typeof parsed === 'object' ? (parsed as NavState) : null;
  } catch {
    return null;
  }
}

function encode(state: NavState): string {
  return HASH_PREFIX + encodeURIComponent(JSON.stringify(state));
}

/**
 * يضيف خطوة تنقّل جديدة. `replace` يكتب فوق الخطوة الحالية بدل إضافة واحدة
 * (نستخدمه في التهيئة الأولى فقط حتى لا يصبح «رجوع» بلا معنى).
 */
export function pushNavState(state: NavState, replace = false): void {
  if (typeof window === 'undefined') return;
  const hash = encode(state);
  if (window.location.hash === hash) return;
  const url = `${window.location.pathname}${window.location.search}${hash}`;
  try {
    if (replace) window.history.replaceState(state, '', url);
    else window.history.pushState(state, '', url);
  } catch {
    /* بعض البيئات المدمجة ترفع استثناءً على pushState — نتجاهله */
  }
}

/**
 * يعيد المستخدم خطوة للخلف. لو لم يكن في التطبيق أي خطوة سابقة، تنفّذ
 * `fallback` (مثل الانتقال للرئيسية) بدل الخروج من التطبيق.
 */
export function goBackInApp(fallback?: () => void): void {
  if (typeof window === 'undefined') return;
  if (window.history.length > 1) window.history.back();
  else fallback?.();
}
