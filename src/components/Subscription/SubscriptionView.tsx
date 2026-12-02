import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  CheckCircle,
  Clock,
  AlertCircle,
  Layers,
  Users,
  Building,
  Upload,
  Calendar,
  X,
  FileCheck,
} from 'lucide-react';
import type { SubscriptionPlan, SubscriptionPayment, Tenant } from '../../types/index.ts';
import type { SubscriptionSnapshot } from '../../lib/api.ts';
import { api } from '../../lib/api.ts';
import { uploadProductImage } from '../../lib/uploadProductMedia.ts';
import { LiveCameraSheet } from '../Common/LiveCameraSheet.tsx';

interface SubscriptionViewProps {
  tenant: Tenant | null;
  onRefresh: () => void;
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({ tenant, onRefresh }) => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [currentPlan, setCurrentPlan] = useState<SubscriptionPlan | null>(null);

  // Upgrade / Renew Modal
  const [selectedPlanToPay, setSelectedPlanToPay] = useState<SubscriptionPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'bankak' | 'syberpay'>('bankak');
  const [bankakRef, setBankakRef] = useState('');
  /*
   * إشعار التحويل: كان حقلاً نصياً بخّط رابط صورة جاهزة
   * (/assets/images/sanad_pos_hero...jpg) — أي أن كل تاجر «يرسل إشعاراً»
   * وهو في الحقيقة يرسل صورة دعائية من المشروع! الآن رفع صورة حقيقي من
   * المعرض أو الكاميرا، ويُرفض الإرسال بلا صورة.
   */
  const [slipUrl, setSlipUrl] = useState('');
  const [slipBusy, setSlipBusy] = useState(false);
  /* كاميرا حقيقية داخل التطبيق — لا نعتمد على input capture (يفتح الاستوديو
     على أندرويد/كروم في كثير من الأجهزة بدل الكاميرا). */
  const [slipCameraOpen, setSlipCameraOpen] = useState(false);
  /* بيانات حساب السداد: تُقرأ من إعدادات المنصة، لا من الكود */
  const [payAccounts, setPayAccounts] = useState<{
    accounts: { bankName: string; accountNumber: string; accountName: string }[];
    notifyPhones: string[];
    configured: boolean;
  } | null>(null);
  const [slipError, setSlipError] = useState('');
  /* حالة الاشتراك من الخادم — «تمديد بلا إيقاف» */
  const [sub, setSub] = useState<SubscriptionSnapshot | null>(null);
  const [extendDays, setExtendDays] = useState(30);
  const [extendPreview, setExtendPreview] = useState<{ amountSdg: number; deferredAmountSdg: number; totalDueSdg: number; message: string } | null>(null);

  const pickSlip = async (file: File | null) => {
    if (!file) return;
    setSlipError('');
    setSlipBusy(true);
    try {
      const url = await uploadProductImage(file);
      setSlipUrl(url);
    } catch (err: any) {
      setSlipError(err?.message || 'تعذّر رفع صورة الإشعار.');
    } finally {
      setSlipBusy(false);
    }
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const plansRes = await api.getSubscriptionPlans();
      setPlans(plansRes.plans);

      const curRes = await api.getCurrentSubscription();
      setCurrentPlan(curRes.currentPlan);
      setPayments(curRes.payments);
      setSub(curRes.subscription || null);
    } catch (err) {
      console.warn('Failed loading subscriptions:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .getSubscriptionPaymentDetails()
      .then((res) => { if (!cancelled) setPayAccounts(res); })
      .catch(() => { if (!cancelled) setPayAccounts(null); });
    return () => { cancelled = true; };
  }, []);

  /* تقدير التمديد (المبلغ + المؤجل) كلما تغيّرت المدة المختارة */
  useEffect(() => {
    if (!selectedPlanToPay) return;
    let cancelled = false;
    api
      .requestSubscriptionExtension(extendDays)
      .then((res) => { if (!cancelled) setExtendPreview(res); })
      .catch(() => { if (!cancelled) setExtendPreview(null); });
    return () => { cancelled = true; };
  }, [extendDays, selectedPlanToPay]);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanToPay) return;
    if (!slipUrl) {
      setSlipError('أرفق صورة إشعار التحويل أولاً — بدونها لا يمكن اعتماد السداد.');
      return;
    }
    setIsSubmitting(true);

    try {
      const res = await api.submitSubscriptionPayment({
        planId: selectedPlanToPay.id,
        amountSdg: extendPreview?.totalDueSdg ?? selectedPlanToPay.monthlyPriceSdg,
        paymentMethod,
        paymentRef: bankakRef,
        bankTransferSlipUrl: slipUrl,
        days: extendDays,
      });

      if (res.success) {
        setSelectedPlanToPay(null);
        setBankakRef('');
        setSlipUrl('');
        setSlipError('');
        setSuccessMsg(
          'تم إرسال إشعار السداد بنجاح! سيتم التحقق من الإيداع البنكي من قبل الإدارة المركزية وتجديد باقتك فوراً.'
        );
        loadData();
        onRefresh();
      }
    } catch (err: any) {
      alert(err.message || 'فشل إرسال إشعار السداد');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Expiration calculation
  const expiresAt = tenant ? new Date(tenant.subscriptionExpiresAt) : new Date();
  const daysRemaining = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">إدارة الاشتراكات الشهرية والباقات</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            التحكم في خطة الاشتراك، حدود الفروع والموظفين، وتوثيق سداد الرسوم عبر بنكك
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-50 text-emerald-800 p-4 rounded-xl border border-emerald-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-slate-500 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Current Subscription Status Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">الباقة النشطة الحالية:</span>
            <span className="text-base font-bold text-emerald-800">{currentPlan?.name}</span>
          </div>
          <p className="text-xs text-slate-600">{currentPlan?.description}</p>
          <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 font-mono">
            <span>تاريخ انتهاء الصلاحية: {expiresAt.toLocaleDateString('ar-SD')}</span>
            <span className="text-emerald-700 font-bold font-sans">
              (متبقي {daysRemaining} يوم)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-center">
            <span className="text-xs text-slate-500 block">حد الفروع</span>
            <span className="text-lg font-bold text-slate-900 font-mono">
              {currentPlan?.maxBranches} فروع
            </span>
          </div>
          <div className="text-center">
            <span className="text-xs text-slate-500 block">حد الموظفين</span>
            <span className="text-lg font-bold text-slate-900 font-mono">
              {currentPlan?.maxEmployees} موظف
            </span>
          </div>
        </div>
      </div>

      {/*
        لا إيقاف عند انتهاء الاشتراك (طلب المالك): نطمئن التاجر أن متجره
        يعمل، ونُظهر المبلغ المؤجل إن وُجد بلغة واضحة — بلا حظر ولا نوافذ.
      */}
      {sub && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 text-xs ${
            sub.state === 'deferred'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : sub.state === 'expiring'
                ? 'bg-sky-50 border-sky-200 text-sky-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">{sub.message}</p>
            {sub.state === 'deferred' && (
              <p className="text-[11px] leading-relaxed">
                خدمتك تعمل كالمعتاد بلا توقف. المبلغ المؤجل يُسدَّد عند التمديد ولا يمنع إصدار الفواتير.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Available Plans Grid */}
      <div className="space-y-3">
        <h3 className="font-bold text-sm text-slate-900">باقات الاشتراك الشهرية المتاحة:</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const isCurrent = plan.id === tenant?.subscriptionPlanId;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-2xl border p-6 flex flex-col justify-between transition-all ${
                  plan.isPopular
                    ? 'border-emerald-500 shadow-md ring-1 ring-emerald-500/20'
                    : 'border-slate-200 shadow-xs'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-bold text-base text-slate-900">{plan.name}</h4>
                    {plan.isPopular && (
                      <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-full">
                        الأكثر طلباً
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mb-4">{plan.description}</p>

                  <div className="mb-4">
                    <span className="text-2xl font-bold font-mono text-slate-900">
                      {plan.monthlyPriceSdg.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-500 mr-1">ج.س / شهرياً</span>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
                    {plan.features.map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  {isCurrent ? (
                    <button
                      onClick={() => setSelectedPlanToPay(plan)}
                      className="w-full py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-colors"
                    >
                      تجديد الباقة الحالية (تمديد 30 يوماً)
                    </button>
                  ) : (
                    <button
                      onClick={() => setSelectedPlanToPay(plan)}
                      className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors"
                    >
                      ترقية / تغيير إلى هذه الباقة
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subscription Payments History */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-900">سجل عمليات وسندات سداد الاشتراك</span>
          <span className="text-xs text-slate-500 font-mono">{payments.length} عمليات مسجلة</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">تاريخ الإرسال</th>
                <th className="py-3 px-4">الباقة المطلوبة</th>
                <th className="py-3 px-4">المبلغ</th>
                <th className="py-3 px-4">طريقة السداد</th>
                <th className="py-3 px-4">رقم إشعار التحويل</th>
                <th className="py-3 px-4">حالة التدقيق والاعتماد</th>
                <th className="py-3 px-4">ملاحظات الإدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.map((p) => {
                const planObj = plans.find((pl) => pl.id === p.planId);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {new Date(p.submittedAt).toLocaleDateString('ar-SD')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{planObj?.name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {p.amountSdg.toLocaleString()} ج.س
                    </td>
                    <td className="py-3 px-4">
                      {p.paymentMethod === 'bankak' ? 'تحويل بنكك (Bankak)' : p.paymentMethod}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">{p.paymentRef}</td>
                    <td className="py-3 px-4 font-semibold">
                      {p.status === 'approved' && (
                        <span className="text-emerald-700 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>معتمد ومُفعل</span>
                        </span>
                      )}
                      {p.status === 'pending_review' && (
                        <span className="text-amber-700 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>قيد مراجعة الإدارة</span>
                        </span>
                      )}
                      {p.status === 'rejected' && (
                        <span className="text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>مرفوض</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{p.reviewNote || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* =========================================================================
          SUBMIT PAYMENT MODAL
          ========================================================================= */}
      {selectedPlanToPay && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPayment}
            /* الوضع الرأسي: ترويسة ثابتة + جسم قابل للتمرير + أزرار ثابتة.
               قبل ذلك كانت overflow-hidden بلا تمرير، فعندما تُرفع صورة الإشعار
               يكبر المحتوى ويُدفع زر «تأكيد وإرسال الإشعار» خارج الشاشة. */
            className="bg-white rounded-2xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-sm">سداد اشتراك {selectedPlanToPay.name}</h3>
                <p className="text-[11px] text-slate-400">
                  المبلغ المطلوب: {selectedPlanToPay.monthlyPriceSdg.toLocaleString()} ج.س
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlanToPay(null)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto overflow-x-hidden flex-1 min-h-0">
              {/* Bankak Instruction Box */}
              <div className="p-4 bg-red-50 rounded-xl border border-red-200 space-y-2">
                <span className="font-bold text-red-900 block">
                  بيانات حساب سداد الاشتراك المعتمد لمنصة سند (بنكك):
                </span>
                {payAccounts?.configured ? (
                  <div className="space-y-2">
                    {payAccounts.accounts.map((acc, i) => (
                      <div key={`${acc.accountNumber}-${i}`} className="rounded-lg bg-white/70 p-2">
                        <div className="text-[10.5px] font-black text-red-900">{acc.bankName || `حساب ${i + 1}`}</div>
                        <div className="flex items-center gap-2 font-mono text-xs text-red-800">
                          <strong className="text-[13px]">{acc.accountNumber}</strong>
                          <button
                            type="button"
                            onClick={() => void navigator.clipboard?.writeText(acc.accountNumber)}
                            className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-900"
                          >
                            نسخ
                          </button>
                        </div>
                        {acc.accountName ? <div className="font-mono text-[10.5px] text-red-800">الاسم: {acc.accountName}</div> : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg bg-white/70 p-2 text-[11px] font-bold text-red-900">
                    بيانات الحساب لم تُضبط بعد من إدارة المنصة — تواصل مع الدعم قبل التحويل.
                  </p>
                )}
                {payAccounts?.notifyPhones?.length ? (
                  <div className="rounded-lg bg-white/70 p-2">
                    <div className="text-[10.5px] font-black text-red-900">أرقام تُرسل إليها إشعارات التحويل:</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {payAccounts.notifyPhones.map((ph) => (
                        <a
                          key={ph}
                          href={`tel:${ph.replace(/\s/g, '')}`}
                          dir="ltr"
                          className="rounded-lg border border-red-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-red-800"
                        >
                          {ph}
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}
                <p className="text-[10px] text-slate-600 pt-1 border-t border-red-100">
                  يرجى إجراء التحويل من تطبيق بنكك وإدخال الرقم المرجعي لإشعار التحويل أدناه لتأكيد تجديد باقتك.
                </p>
              </div>

              {/* مدة التمديد — التاجر يختار، والخادم يحسب المؤجل تلقائياً */}
              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">مدة التمديد</span>
                  {sub && sub.deferredAmountSdg > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      مؤجل: {sub.deferredAmountSdg.toLocaleString('en-US')} ج.س
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[30, 90, 180, 365].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExtendDays(d)}
                      className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold transition-colors ${
                        extendDays === d
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {d} يوم
                    </button>
                  ))}
                </div>
                {extendPreview && (
                  <div className="space-y-0.5 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-700">
                    <div className="flex items-center justify-between">
                      <span>قيمة التمديد</span>
                      <strong className="font-mono">{extendPreview.amountSdg.toLocaleString('en-US')} ج.س</strong>
                    </div>
                    {extendPreview.deferredAmountSdg > 0 && (
                      <div className="flex items-center justify-between text-amber-800">
                        <span>مبلغ مؤجل سابق</span>
                        <strong className="font-mono">{extendPreview.deferredAmountSdg.toLocaleString('en-US')} ج.س</strong>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                      <span>الإجمالي المطلوب</span>
                      <strong className="font-mono">{extendPreview.totalDueSdg.toLocaleString('en-US')} ج.س</strong>
                    </div>
                    <p className="pt-1 text-[10px] text-emerald-800">خدمتك تعمل الآن بلا توقف — التمديد يُضاف فوق المدة الحالية.</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  رقم العملية / مرجع إشعار بنكك (Transaction Reference) — <span className="font-normal text-slate-500">اختياري</span>
                </label>
                <input
                  type="text"
                  value={bankakRef}
                  onChange={(e) => setBankakRef(e.target.value)}
                  placeholder="مثال: BNK-TXN-9021884 (يمكن تركه فارغاً)"
                  className="w-full px-3 py-2 font-mono font-bold text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
                <p className="mt-1 text-[10px] text-slate-500">لو ما عندك مرجع، اتركه فارغاً — صورة الإشعار كافية للاعتماد.</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  صورة إشعار التحويل / الإيصال: <span className="text-rose-600">*</span>
                </label>
                {slipUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-emerald-300 bg-emerald-50">
                    <img src={slipUrl} alt="إشعار التحويل" referrerPolicy="no-referrer" className="max-h-32 w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setSlipUrl('')}
                      className="absolute top-1 left-1 rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                    >
                      حذف الصورة
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex min-h-[4.5rem] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 px-2 py-2">
                      <span className="text-[11px] font-bold text-emerald-900">🖼️ من المعرض</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => { void pickSlip(e.target.files?.[0] || null); e.target.value = ''; }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSlipCameraOpen(true)}
                      className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-2 py-2"
                    >
                      <span className="text-[11px] font-bold text-slate-800">📷 تصوير الإشعار</span>
                      <span className="text-[9.5px] text-slate-500">كاميرا مباشرة</span>
                    </button>
                  </div>
                )}
                {slipBusy && <p className="mt-1 text-[10.5px] text-slate-500">جارٍ رفع الصورة…</p>}
                {slipError && <p className="mt-1 text-[10.5px] font-bold text-rose-700">{slipError}</p>}
                <p className="mt-1 text-[10px] text-slate-500">صوّر إشعار التحويل من تطبيق بنكك — الصورة هي مستند الاعتماد.</p>
              </div>
            </div>

            {slipCameraOpen && (
              <LiveCameraSheet
                title="تصوير إشعار التحويل"
                onClose={() => setSlipCameraOpen(false)}
                onCapture={(file) => {
                  setSlipCameraOpen(false);
                  void pickSlip(file);
                }}
              />
            )}

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedPlanToPay(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm"
              >
                {isSubmitting ? 'جاري الإرسال...' : 'تأكيد وإرسال الإشعار'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
