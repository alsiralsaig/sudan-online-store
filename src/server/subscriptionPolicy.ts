/**
 * ============================================================================
 * سياسة الاشتراك: «تمديد بلا إيقاف» + مبلغ مؤجل يُخصم لاحقاً
 * ============================================================================
 * طلب المالك: لا نحظر التاجر عند انتهاء المدة — المنصة في بدايتها والناس
 * تحتاج أن تعمل. فالمتجر يبقى مفتوحاً (فاتورة/كاشير/مخزون) بعد الانتهاء،
 * ويُحتسب ما استهلكه **ديناً مؤجلاً** يُسدَّد عند التمديد، ويُعرض للتاجر
 * بوضوح ولا يفاجئه.
 *
 * قواعد الحساب:
 *   • داخل المدة أو داخل أيام السماح  ⇒ لا شيء مستحق.
 *   • بعدها ⇒ المبلغ المؤجل = أيام التأخير × (سعر الباقة ÷ 30).
 *   • التمديد يعتمد 30 يوماً افتراضياً، ويُبنى على **أبعد** تاريخ
 *     (الانتهاء الحالي أو اليوم) فلا يضيع على التاجر يوم دفعه.
 *   • الدين المؤجل يُسجَّل في سجل السداد نفسه (`deferredAmountSdg`) حتى
 *     يُخصم عند الاعتماد، ويظهر في تقرير المتأخرات للمالك.
 */
export type SubscriptionState = 'ok' | 'expiring' | 'deferred';

export interface SubscriptionComputation {
  state: SubscriptionState;
  expiresAt: string | null;
  daysRemaining: number;
  /** عدد الأيام التي عمل فيها المتجر بعد الانتهاء (+ السماح) */
  overdueDays: number;
  graceDays: number;
  /** المبلغ المؤجل المستحق الآن بالجنيه */
  deferredAmountSdg: number;
  dailyRateSdg: number;
  monthlyPriceSdg: number;
  planName: string;
  /** نص جاهز للعرض للتاجر */
  message: string;
}

export function computeSubscription(
  tenant: any,
  plan: any,
  graceDaysRaw?: number,
): SubscriptionComputation {
  const planName = plan?.name || 'باقة';
  const monthlyPriceSdg = Number(plan?.monthlyPriceSdg || 0);
  const dailyRateSdg = monthlyPriceSdg > 0 ? Math.round(monthlyPriceSdg / 30) : 0;
  const graceDays = Number.isFinite(Number(graceDaysRaw)) ? Math.max(0, Math.min(90, Number(graceDaysRaw))) : 7;

  const rawExpiry = tenant?.subscriptionExpiresAt ? new Date(tenant.subscriptionExpiresAt).getTime() : NaN;
  const expiresAt = Number.isFinite(rawExpiry) ? new Date(rawExpiry).toISOString() : null;
  if (!Number.isFinite(rawExpiry)) {
    return {
      state: 'ok', expiresAt, daysRemaining: 0, overdueDays: 0, graceDays,
      deferredAmountSdg: 0, dailyRateSdg, monthlyPriceSdg, planName,
      message: 'لا يوجد تاريخ انتهاء مسجّل — المتجر يعمل بلا قيود.',
    };
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = (rawExpiry - Date.now()) / dayMs;
  const daysRemaining = Math.ceil(diffDays);
  const overdueDays = diffDays < 0 ? Math.floor(-diffDays) : 0;
  const chargeableDays = Math.max(0, overdueDays - graceDays);
  const deferredAmountSdg = chargeableDays * dailyRateSdg;

  let state: SubscriptionState = 'ok';
  let message = `متبقٍ ${daysRemaining} يوماً على انتهاء «${planName}».`;
  if (daysRemaining < 0) {
    state = 'deferred';
    message =
      `انتهت «${planName}» منذ ${overdueDays} يوماً، وخدمتك تعمل كالمعتاد. ` +
      (chargeableDays > 0
        ? `المبلغ المؤجل حتى اليوم ${deferredAmountSdg.toLocaleString('en-US')} ج.س ويُسدد عند التمديد.`
        : `لديك ${graceDays} أيام سماح قبل بدء تراكم المبلغ المؤجل.`);
  } else if (daysRemaining <= 7) {
    state = 'expiring';
    message = `متبقٍ ${daysRemaining} يوماً — جدّد الآن لتجنّب التراكم (لن تتوقف خدمتك).`;
  }

  return { state, expiresAt, daysRemaining, overdueDays, graceDays, deferredAmountSdg, dailyRateSdg, monthlyPriceSdg, planName, message };
}

/**
 * هل يُحتسب المتجر «متأخراً»؟ (لا يُستخدم لإيقاف أي شيء — للتقارير والتنبيه)
 * الحالة 'suspended' وحدها تمنع الدخول، وهي قرار إداري صريح لا نتيجة تاريخ.
 */
export function isPastDue(tenant: any, graceDays = 7): boolean {
  const t = tenant?.subscriptionExpiresAt ? new Date(tenant.subscriptionExpiresAt).getTime() : NaN;
  if (!Number.isFinite(t)) return false;
  return Date.now() > t + graceDays * 24 * 60 * 60 * 1000;
}
