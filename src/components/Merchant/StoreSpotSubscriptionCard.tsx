import React, { useEffect, useState } from 'react';
import { Megaphone, CheckCircle2, Clock, AlertTriangle, Loader2, Crown, ImagePlus, Store, X } from 'lucide-react';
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
  /** أهلية الظهور: باقة سند نفسها يجب أن تكون سارية */
  const [eligibility, setEligibility] = useState<{ ok: boolean; expiresAt: string | null; reason?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [planId, setPlanId] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [slipUrl, setSlipUrl] = useState('');
  /**
   * شكل الظهور: الزبون يرى **اسم المتجر** وصورة في الشريط الرفيع.
   * التاجر يحدّد الاسم الظاهر (افتراضياً اسم متجره) وسطراً تعريفياً وصورة،
   * والإدارة ترى الطلب كما سيظهر وتعتمده أو ترفضه.
   */
  const [spotTitle, setSpotTitle] = useState('');
  const [spotSubtitle, setSpotSubtitle] = useState('');
  const [spotImage, setSpotImage] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getStoreSpot();
      setPlans(res.plans || []);
      setBanner(res.banner || null);
      setSub(res.banner?.subscription || null);
      setHistory(res.history || []);
      setEligibility((res as any).eligibility || null);
      const sug = (res as any).suggestion || {};
      /* نبدأ من المقترح (اسم المتجر/شعاره) — ويبقى قابلاً للتعديل */
      setSpotTitle((prev) => prev || res.banner?.title || sug.title || '');
      setSpotSubtitle((prev) => prev || res.banner?.subtitle || sug.subtitle || '');
      setSpotImage((prev) => prev || res.banner?.imageUrl || sug.imageUrl || '');
      if (!planId && res.plans?.length) setPlanId(res.plans[1]?.id || res.plans[0].id);
    } catch (err: any) {
      toastError(err?.message || 'تعذّر تحميل حالة الاشتراك.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  /** صورة غلاف الظهور — تُصغَّر في المتصفح قبل الرفع (حد 4.5MB لـVercel) */
  const pickSpotImage = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toastError('الملف ليس صورة.');
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('تعذّر قراءة الملف.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('الملف ليس صورة صحيحة.'));
          img.onload = () => {
            const scale = Math.min(1, 1280 / img.width);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
      const up = await api.uploadMedia(dataUrl, 'image');
      setSpotImage(up.url);
    } catch (err: any) {
      toastError(err?.message || 'تعذّر رفع الصورة.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!planId) return toastError('اختر باقة.');
    if (!paymentRef.trim() && !slipUrl.trim()) return toastError('أرفق رقم العملية أو صورة الإشعار.');
    setBusy(true);
    try {
      const res = await api.subscribeStoreSpot({
        planId,
        paymentRef: paymentRef.trim(),
        slipUrl: slipUrl.trim(),
        title: spotTitle.trim(),
        subtitle: spotSubtitle.trim(),
        imageUrl: spotImage.trim(),
      });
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
    <div className="spot-card rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-3.5 space-y-3" dir="rtl">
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

          {/* شكل الظهور كما سيظهر للزبون */}
          <div className="rounded-xl border border-slate-200 bg-white p-2 space-y-1.5">
            <p className="text-[10.5px] font-black text-slate-700 flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-emerald-600" /> شكل ظهورك للزبون
            </p>
            <div className="relative rounded-lg overflow-hidden h-[68px] bg-slate-900">
              {spotImage ? (
                <img src={spotImage} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80" referrerPolicy="no-referrer" />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-l from-slate-950/90 to-transparent" />
              <div className="relative h-full flex items-center justify-end px-2.5">
                <div className="text-left">
                  <p className="text-[12px] font-black text-white leading-tight line-clamp-1">{spotTitle || 'اسم متجرك'}</p>
                  {spotSubtitle ? <p className="text-[9.5px] text-slate-200 line-clamp-1">{spotSubtitle}</p> : null}
                </div>
              </div>
            </div>
            <input
              value={spotTitle}
              onChange={(e) => setSpotTitle(e.target.value)}
              maxLength={60}
              placeholder="الاسم الظاهر (اسم متجرك)"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[12px]"
            />
            <input
              value={spotSubtitle}
              onChange={(e) => setSpotSubtitle(e.target.value)}
              maxLength={80}
              placeholder="سطر تعريفي — مثلاً: إلكترونيات وأجهزة منزلية"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[11.5px]"
            />
            <div className="flex gap-1.5">
              <label className="flex-1 rounded-lg border border-dashed border-slate-300 px-2 py-2 text-[11px] font-bold text-slate-700 flex items-center justify-center gap-1 cursor-pointer">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                {spotImage ? 'تغيير الصورة' : 'صورة الغلاف (اختياري)'}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => pickSpotImage(e.target.files?.[0])} />
              </label>
              {spotImage && (
                <button
                  type="button"
                  onClick={() => setSpotImage('')}
                  className="rounded-lg border border-slate-200 px-2 text-slate-500"
                  aria-label="إزالة الصورة"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[9.5px] text-slate-500">يظهر الاسم والصورة بعد اعتماد الإدارة فقط.</p>
          </div>

          {eligibility && eligibility.ok === false && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-[11.5px] font-bold text-rose-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {eligibility.reason || 'باقة سند لمتجرك منتهية.'}
                <br />
                <span className="font-normal text-[10.5px]">جدّد باقة المنصة من شاشة الاشتراك، ثم اطلب الظهور.</span>
              </span>
            </div>
          )}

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
                <span className="block text-[9px] text-emerald-700 font-bold">
                  {(p as any).rank === 1 ? 'أعلى ترتيب' : (p as any).rank === 2 ? 'ترتيب أعلى' : 'ترتيب أساسي'}
                </span>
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
            disabled={busy || (eligibility ? eligibility.ok === false : false)}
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
