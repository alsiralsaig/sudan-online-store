import React, { useEffect, useState } from 'react';
import { Megaphone, CheckCircle2, Clock, AlertTriangle, Loader2, Crown } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { toastError, toastSuccess } from '../../lib/toast.ts';

/**
 * اشتراك ظهور المتجر في الشريط الرفيع
 * -------------------------------------------------------------------------
 * المستخدم (2026-12-04): الشريط الرفيع يعرض **متاجر بأسمائها** لا منتجات،
 * وتحكّمه في الإدارة، وله **نظام اشتراك مختلف عن إعلانات السوق**.
 * هنا: التاجر يرى حالة اشتراكه، يطلب باقة، ويرفع رقم العملية/صورة الإشعار؛
 * ولا يُعتمد الظهور إلا بموافقة الإدارة.
 */
type Plan = { id: string; label: string; days: number; priceSdg: number };

export const StoreSpotSubscriptionCard: React.FC = () => {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sub, setSub] = useState<any>(null);
  const [banner, setBanner] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [planId, setPlanId] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [slipUrl, setSlipUrl] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getStoreSpot();
      setPlans(res.plans || []);
      setBanner(res.banner || null);
      setSub(res.banner?.subscription || null);
      setHistory(res.history || []);
      if (!planId && res.plans?.length) setPlanId(res.plans[1]?.id || res.plans[0].id);
    } catch (err: any) {
      toastError(err?.message || 'تعذّر تحميل حالة الاشتراك.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!planId) return toastError('اختر باقة.');
    if (!paymentRef.trim() && !slipUrl.trim()) return toastError('أرفق رقم العملية أو صورة الإشعار.');
    setBusy(true);
    try {
      const res = await api.subscribeStoreSpot({ planId, paymentRef: paymentRef.trim(), slipUrl: slipUrl.trim() });
      toastSuccess(res.message || 'أُرسل الطلب للإدارة');
      setPaymentRef('');
      setSlipUrl('');
      await load();
    } catch (err: any) {
      toastError(err?.message || 'تعذّر الإرسال.');
    } finally {
      setBusy(false);
    }
  };

  const endsAt = sub?.endsAt ? new Date(sub.endsAt) : null;
  const daysLeft = endsAt ? Math.ceil((endsAt.getTime() - Date.now()) / 86400000) : 0;
  const isActive = sub?.status === 'active' && endsAt && endsAt.getTime() > Date.now();
  const pending = sub?.status === 'pending_review';

  return (
    <div className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-3.5 space-y-3" dir="rtl">
      <div className="flex items-start gap-2">
        <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
          <Megaphone className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-[13px] font-black text-slate-900 leading-tight">ظهور متجرك في الشريط العلوي</h3>
          <p className="text-[10.5px] text-slate-600 leading-snug">
            الشريط الرفيع في تطبيق الجمهور يعرض <b>المتاجر بأسمائها</b> (لا منتجات). الظهور باشتراك مستقل عن إعلانات السوق، والاعتماد من الإدارة.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-[12px] text-slate-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> جارٍ التحميل…
        </div>
      ) : (
        <>
          {/* الحالة */}
          <div className={`rounded-xl border p-2.5 text-[11.5px] font-bold flex items-center gap-2 ${
            isActive ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : pending ? 'bg-amber-50 border-amber-300 text-amber-900'
            : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}>
            {isActive ? <CheckCircle2 className="w-4 h-4" />
              : pending ? <Clock className="w-4 h-4" />
              : <AlertTriangle className="w-4 h-4" />}
            {isActive
              ? `ظهورك ساري — باقٍ ${daysLeft} يوماً (حتى ${endsAt!.toLocaleDateString('ar-EG')})`
              : pending
                ? 'طلبك قيد مراجعة الإدارة'
                : sub?.status === 'rejected'
                  ? 'رُفض آخر طلب — تواصل مع الإدارة'
                  : 'لا يوجد اشتراك ظهور — متجرك لا يظهر في الشريط الرفيع'}
          </div>

          {/* اختيار باقة */}
          <div className="grid grid-cols-3 gap-1.5">
            {plans.map((p) => (
              <button
                key={p.id}
                onClick={() => setPlanId(p.id)}
                className={`rounded-xl border p-2 text-center transition-colors ${
                  planId === p.id ? 'border-amber-500 bg-amber-100' : 'border-slate-200 bg-white'
                }`}
              >
                <span className="block text-[11px] font-black text-slate-900">{p.label}</span>
                <span className="block text-[10px] text-slate-600">{p.priceSdg.toLocaleString('en-US')} ج.س</span>
              </button>
            ))}
          </div>

          <input
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
            placeholder="رقم عملية التحويل (بنكك/ساهل)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[12.5px]"
          />
          <input
            value={slipUrl}
            onChange={(e) => setSlipUrl(e.target.value)}
            placeholder="رابط صورة إشعار التحويل (اختياري)"
            dir="ltr"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[11.5px] font-mono"
          />
          <button
            onClick={submit}
            disabled={busy}
            className="w-full rounded-xl bg-amber-600 text-white py-2.5 text-[12.5px] font-black flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />}
            {isActive ? 'تجديد الظهور' : 'طلب الاشتراك'}
          </button>

          {history.length > 0 && (
            <div className="pt-1">
              <p className="text-[10.5px] font-bold text-slate-500 mb-1">سجل الطلبات</p>
              <ul className="space-y-1">
                {history.slice(0, 4).map((h) => (
                  <li key={h.id} className="flex items-center justify-between text-[10.5px] text-slate-600 border-b border-slate-100 pb-1">
                    <span>{h.planId} · {Number(h.amountSdg || 0).toLocaleString('en-US')} ج.س</span>
                    <span className={`font-bold ${
                      h.status === 'approved' ? 'text-emerald-700' : h.status === 'rejected' ? 'text-rose-700' : 'text-amber-700'
                    }`}>
                      {h.status === 'approved' ? 'مُعتمد' : h.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {banner?.id && null}
    </div>
  );
};

export default StoreSpotSubscriptionCard;
