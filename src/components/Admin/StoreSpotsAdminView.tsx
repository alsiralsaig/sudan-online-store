import React, { useEffect, useState } from 'react';
import { Megaphone, Check, X, RefreshCw, Loader2, CalendarClock, ExternalLink } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { toastError, toastSuccess } from '../../lib/toast.ts';

/**
 * اشتراكات ظهور المتاجر في الشريط الرفيع — كل التحكّم هنا للإدارة.
 * التاجر يطلب ويرفع إثبات الدفع؛ الإدارة تعتمد (فيمتد الظهور من آخر نهاية)
 * أو ترفض. منفصل تماماً عن إعلانات السوق وعن اشتراك المنصة.
 */
export const StoreSpotsAdminView: React.FC = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getStoreSpotRequests();
      setRows(res.requests || []);
    } catch (err: any) {
      setError(err?.message || 'تعذّر تحميل الطلبات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const review = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    try {
      await api.reviewStoreSpotRequest(id, decision);
      toastSuccess(decision === 'approve' ? 'اعتُمد الظهور' : 'رُفض الطلب');
      await load();
    } catch (err: any) {
      toastError(err?.message || 'تعذّر التنفيذ.');
    } finally {
      setBusyId(null);
    }
  };

  const visible = filter === 'pending' ? rows.filter((r) => r.status === 'pending_review') : rows;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3" dir="rtl">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
          <Megaphone className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-black text-slate-900">اشتراكات ظهور المتاجر</h2>
          <p className="text-[11px] text-slate-500">الشريط الرفيع في تطبيق الجمهور — متاجر بأسمائها، باشتراك مستقل عن الإعلانات.</p>
        </div>
        <button onClick={load} className="rounded-xl border border-slate-200 px-2.5 py-2 text-slate-600" aria-label="تحديث">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex gap-1.5">
        <button onClick={() => setFilter('pending')} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${filter === 'pending' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>
          قيد المراجعة ({rows.filter((r) => r.status === 'pending_review').length})
        </button>
        <button onClick={() => setFilter('all')} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${filter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>
          الكل ({rows.length})
        </button>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11.5px] font-bold p-2.5">{error}</div>}

      {loading ? (
        <div className="flex items-center gap-2 text-[12px] text-slate-500 py-4"><Loader2 className="w-4 h-4 animate-spin" /> جارٍ التحميل…</div>
      ) : visible.length === 0 ? (
        <div className="empty-state rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-[12px] text-slate-600">
          لا طلبات {filter === 'pending' ? 'قيد المراجعة' : ''} — المتاجر تطلب الظهور من تطبيقها.
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((r) => (
            <li key={r.id} className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-black text-slate-900 truncate">{r.tenantName}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${
                  r.status === 'approved' ? 'bg-emerald-50 text-emerald-700'
                  : r.status === 'rejected' ? 'bg-rose-50 text-rose-700'
                  : 'bg-amber-50 text-amber-800'
                }`}>
                  {r.status === 'approved' ? 'مُعتمد' : r.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                </span>
              </div>
              {/* شكل الظهور المطلوب — الإدارة تراه كما سيظهر للزبون قبل الاعتماد */}
              {(r.title || r.imageUrl) && (
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-1.5">
                  <div className="w-14 h-9 rounded-md overflow-hidden bg-slate-900 shrink-0 relative">
                    {r.imageUrl ? (
                      <img src={r.imageUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-black text-slate-900 truncate">{r.title || r.tenantName}</p>
                    {r.subtitle ? <p className="text-[10px] text-slate-500 truncate">{r.subtitle}</p> : null}
                  </div>
                </div>
              )}
              <p className="text-[10.5px] text-slate-600 flex items-center gap-1 flex-wrap">
                <CalendarClock className="w-3 h-3" />
                {r.days} يوماً · {Number(r.amountSdg || 0).toLocaleString('en-US')} ج.س · مرجع: {r.paymentRef}
              </p>
              {r.slipUrl ? (
                <a href={r.slipUrl} target="_blank" rel="noreferrer" className="text-[10.5px] text-sky-700 font-bold inline-flex items-center gap-1">
                  <ExternalLink className="w-3 h-3" /> صورة الإشعار
                </a>
              ) : null}
              {r.status === 'pending_review' && (
                <div className="flex gap-1.5 pt-1">
                  <button onClick={() => review(r.id, 'approve')} disabled={busyId === r.id}
                    className="flex-1 rounded-lg bg-emerald-600 text-white py-2 text-[11.5px] font-black flex items-center justify-center gap-1 disabled:opacity-50">
                    {busyId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} اعتماد
                  </button>
                  <button onClick={() => review(r.id, 'reject')} disabled={busyId === r.id}
                    className="rounded-lg bg-rose-50 text-rose-700 py-2 px-3 text-[11.5px] font-black flex items-center gap-1 disabled:opacity-50">
                    <X className="w-3.5 h-3.5" /> رفض
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default StoreSpotsAdminView;
