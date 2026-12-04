import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Pencil, Trash2, Eye, EyeOff, RefreshCw, X, Check, Loader2, Plus } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { toastError, toastSuccess } from '../../lib/toast.ts';

/**
 * «بانرات واجهة متجري» — إدارة الشريط الدوّار الذي يظهر في أعلى تطبيق الجمهور.
 * -------------------------------------------------------------------------
 * الشكوى (2026-12-04): «في شاشة العرض الفوق ما في خيار أغيّر الشي المعروض أو
 * أحذفه». البانرات كانت تُدار من لوحة الإدارة فقط.
 * هنا يستطيع التاجر: تعديل العنوان/الصورة/الرابط، إخفاء البانر (بلا حذف)، أو
 * حذفه — والخادم يتحقق أن البانر يخص متجره فعلاً.
 */
type Banner = {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl: string;
  linkUrl?: string;
  active?: boolean;
  clicks?: number;
  impressions?: number;
};

export const MyBannersManager: React.FC = () => {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Banner | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /* إنشاء بانر جديد — طلب المستخدم: «ممكن يديرها بنفسه» */
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: '', subtitle: '', imageUrl: '', linkUrl: '' });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMyMarketBanners();
      setBanners(res.banners || []);
    } catch (err: any) {
      setError(err?.message || 'تعذّر تحميل البانرات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const toggleActive = async (b: Banner) => {
    setBusyId(b.id);
    try {
      await api.updateMyMarketBanner(b.id, { active: !b.active });
      setBanners((prev) => prev.map((x) => (x.id === b.id ? { ...x, active: !x.active } : x)));
      toastSuccess(b.active ? 'أُخفي البانر من الواجهة' : 'أصبح البانر ظاهراً في الواجهة');
    } catch (err: any) {
      toastError(err?.message || 'تعذّر التعديل.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (b: Banner) => {
    if (!window.confirm(`حذف بانر «${b.title}» نهائياً من واجهة الجمهور؟`)) return;
    setBusyId(b.id);
    try {
      await api.deleteMyMarketBanner(b.id);
      setBanners((prev) => prev.filter((x) => x.id !== b.id));
      toastSuccess('حُذف البانر');
    } catch (err: any) {
      toastError(err?.message || 'تعذّر الحذف.');
    } finally {
      setBusyId(null);
    }
  };

  const save = async () => {
    if (!editing) return;
    if (editing.title.trim().length < 3) return toastError('العنوان قصير جداً.');
    if (!editing.imageUrl.trim()) return toastError('أضف صورة للبانر.');
    setSaving(true);
    try {
      await api.updateMyMarketBanner(editing.id, {
        title: editing.title.trim(),
        subtitle: editing.subtitle?.trim() || '',
        imageUrl: editing.imageUrl.trim(),
        linkUrl: editing.linkUrl?.trim() || '',
      });
      setBanners((prev) => prev.map((x) => (x.id === editing.id ? { ...x, ...editing } : x)));
      setEditing(null);
      toastSuccess('حُفظ التعديل — سيظهر في الواجهة عند تحديثها');
    } catch (err: any) {
      toastError(err?.message || 'تعذّر الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  const create = async () => {
    if (draft.title.trim().length < 3) return toastError('العنوان قصير جداً.');
    if (!draft.imageUrl.trim()) return toastError('أضف صورة للبانر.');
    setSaving(true);
    try {
      const res = await api.createMyMarketBanner({
        title: draft.title.trim(),
        subtitle: draft.subtitle.trim() || undefined,
        imageUrl: draft.imageUrl.trim(),
        linkUrl: draft.linkUrl.trim() || undefined,
      });
      setBanners((prev) => [res.banner, ...prev]);
      setCreating(false);
      setDraft({ title: '', subtitle: '', imageUrl: '', linkUrl: '' });
      toastSuccess('أُضيف البانر — يظهر في أعلى واجهة الجمهور');
    } catch (err: any) {
      toastError(err?.message || 'تعذّر الإضافة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3" dir="rtl">
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
          <ImageIcon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-[13px] font-black text-slate-900 leading-tight">بانرات واجهة متجري</h3>
          <p className="text-[10.5px] text-slate-500 leading-snug">
            الشريط الدوّار في أعلى تطبيق الجمهور. عدّل، أخفِ، أو احذف.
          </p>
        </div>
        <button onClick={load} disabled={loading} className="rounded-xl border border-slate-200 px-2.5 py-2 text-slate-600 active:bg-slate-50" aria-label="تحديث">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button onClick={() => setCreating(true)} className="rounded-xl bg-emerald-600 text-white px-3 py-2 text-[11.5px] font-black flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> إضافة
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11.5px] font-bold p-2.5">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-slate-500 text-[12px]">
          <Loader2 className="w-4 h-4 animate-spin" /> جارٍ التحميل…
        </div>
      ) : banners.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
          <p className="text-[12px] font-bold text-slate-700">لا يوجد بانر مرتبط بمتجرك بعد</p>
          <p className="text-[10.5px] text-slate-500 mt-0.5">اضغط «إضافة» أعلاه وأنشئ بانرك الأول — يظهر مباشرة في أعلى واجهة الجمهور.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {banners.map((b) => (
            <li key={b.id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2">
              <div className="w-16 h-11 rounded-lg bg-slate-100 overflow-hidden shrink-0">
                <img src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-slate-900 truncate">{b.title}</p>
                <p className="text-[10px] text-slate-500 truncate">
                  {b.active === false ? 'مخفي من الواجهة' : 'ظاهر في الواجهة'}
                  {' · '}{Number(b.impressions || 0).toLocaleString('en-US')} ظهور
                  {' · '}{Number(b.clicks || 0).toLocaleString('en-US')} نقرة
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => setEditing({ ...b })} className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center active:bg-slate-200" aria-label="تعديل">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => toggleActive(b)} disabled={busyId === b.id} className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center active:bg-slate-200 disabled:opacity-50" aria-label={b.active === false ? 'إظهار' : 'إخفاء'}>
                  {b.active === false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button onClick={() => remove(b)} disabled={busyId === b.id} className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center active:bg-rose-100 disabled:opacity-50" aria-label="حذف">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-4 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h4 className="text-[14px] font-black text-slate-900">بانر جديد في واجهة الجمهور</h4>
              <button onClick={() => setCreating(false)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center" aria-label="إغلاق">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10.5px] text-slate-500 leading-snug">
              يظهر في الشريط الدوّار أعلى تطبيق الجمهور. استخدم رابط صورة واضحة (1600×500 مناسبة).
            </p>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">العنوان</span>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="مثال: عروض العيد على العبايات" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">سطر توضيحي (اختياري)</span>
              <input value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                placeholder="خصم يصل إلى 30%" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">رابط الصورة</span>
              <input value={draft.imageUrl} onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                inputMode="url" dir="ltr" placeholder="https://…"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[12px] font-mono" />
            </label>
            {draft.imageUrl ? (
              <img src={draft.imageUrl} alt="" className="w-full h-28 object-cover rounded-xl border border-slate-200" referrerPolicy="no-referrer" />
            ) : null}
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">رابط عند الضغط (اختياري)</span>
              <input value={draft.linkUrl} onChange={(e) => setDraft({ ...draft, linkUrl: e.target.value })}
                inputMode="url" dir="ltr" placeholder="https://…"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[12px] font-mono" />
            </label>
            <div className="flex gap-2 pt-1">
              <button onClick={create} disabled={saving} className="flex-1 rounded-xl bg-emerald-600 text-white py-2.5 text-[13px] font-black flex items-center justify-center gap-2 disabled:opacity-50">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} نشر البانر
              </button>
              <button onClick={() => setCreating(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-[13px] font-bold text-slate-700">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-4 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h4 className="text-[14px] font-black text-slate-900">تعديل البانر</h4>
              <button onClick={() => setEditing(null)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center" aria-label="إغلاق">
                <X className="w-4 h-4" />
              </button>
            </div>
            {editing.imageUrl && (
              <img src={editing.imageUrl} alt="" className="w-full h-32 object-cover rounded-xl border border-slate-200" referrerPolicy="no-referrer" />
            )}
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">العنوان</span>
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">سطر توضيحي (اختياري)</span>
              <input value={editing.subtitle || ''} onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">رابط الصورة</span>
              <input value={editing.imageUrl} onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                inputMode="url" dir="ltr"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[12px] font-mono" />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600">رابط عند الضغط (اختياري)</span>
              <input value={editing.linkUrl || ''} onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
                inputMode="url" dir="ltr" placeholder="https://…"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-[12px] font-mono" />
            </label>
            <div className="flex gap-2 pt-1">
              <button onClick={save} disabled={saving} className="flex-1 rounded-xl bg-emerald-600 text-white py-2.5 text-[13px] font-black flex items-center justify-center gap-2 disabled:opacity-50">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} حفظ
              </button>
              <button onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-[13px] font-bold text-slate-700">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyBannersManager;
