import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, RefreshCw, CalendarPlus } from 'lucide-react';
import { api } from '../../lib/api.ts';

/**
 * المتأخرات والتمديد — «لا إيقاف عند انتهاء الاشتراك».
 * ---------------------------------------------------------------------------
 * التاجر يبقى يعمل، فالتأخر لا يظهر كخطأ في التطبيق بل هنا: من عليه مبلغ
 * مؤجل، وكم يوماً، والمبلغ المحتسب. من هنا يمدد المدير يدوياً أو بأثر رجعي
 * (تاجر حوّل ولم يرسل إشعاراً) ويضبط أيام السماح قبل بدء التراكم.
 */
interface OverdueRow {
  tenantId: string; tradeName: string; ownerName: string; phone: string;
  planName: string; status: string; expiresAt: string | null;
  overdueDays: number; deferredAmountSdg: number; state: string; pastDue: boolean;
}

export const OverdueSubscriptionsView: React.FC = () => {
  const [rows, setRows] = useState<OverdueRow[]>([]);
  const [totals, setTotals] = useState({ overdueTenants: 0, deferredAmountSdg: 0 });
  const [graceDays, setGraceDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setErr(null);
    try {
      const res = await api.getOverdueSubscriptions();
      setRows(res.rows);
      setTotals(res.totals);
      setGraceDays(res.graceDays);
    } catch (e: any) {
      setErr(e?.message || 'تعذّر تحميل قائمة المتأخرات.');
    }
  };

  useEffect(() => { void load(); }, []);

  const extend = async (tenantId: string, backdate: boolean) => {
    const input = window.prompt(`عدد أيام التمديد${backdate ? ' (بأثر رجعي من اليوم)' : ''}:`, '30');
    if (!input) return;
    const days = Number(input);
    if (!Number.isFinite(days) || days < 1) { setErr('أدخل عدد أيام صحيحاً.'); return; }
    setBusy(true);
    try {
      await api.extendTenantSubscription(tenantId, days, backdate);
      setMsg(`تم تمديد ${days} يوماً${backdate ? ' بأثر رجعي' : ''} — بلا إيقاف.`);
      await load();
    } catch (e: any) {
      setErr(e?.message || 'تعذّر التمديد.');
    } finally {
      setBusy(false);
    }
  };

  const saveGrace = async () => {
    setBusy(true);
    try {
      const res = await api.setSubscriptionGrace(graceDays);
      setGraceDays(res.graceDays);
      setMsg(`أيام السماح الآن ${res.graceDays} يوماً — لا إيقاف للخدمة في أي حال.`);
      await load();
    } catch (e: any) {
      setErr(e?.message || 'تعذّر الحفظ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
        <p className="font-bold">الخدمة لا تتوقف عند انتهاء الاشتراك.</p>
        <p className="mt-1 leading-relaxed">
          المتجر يبقى يعمل (فواتير، كاشير، مخزون)، ويُحتسب ما بعد المدة <strong>مبلغاً مؤجلاً</strong> يُسدَّد عند التمديد.
          هذه الشاشة لمتابعة المؤجل والتمديد — لا للحظر.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500"><Clock className="h-4 w-4" /> متاجر متأخرة</div>
          <div className="mt-1 font-mono text-2xl font-black text-slate-900">{totals.overdueTenants}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500"><AlertTriangle className="h-4 w-4" /> إجمالي المؤجل</div>
          <div className="mt-1 font-mono text-2xl font-black text-amber-700">{totals.deferredAmountSdg.toLocaleString('en-US')}<span className="ml-1 text-xs text-slate-500">ج.س</span></div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-bold text-slate-500">أيام السماح قبل التراكم</div>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="number" min={0} max={90} value={graceDays}
              onChange={(e) => setGraceDays(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-300 px-2 py-1 font-mono text-sm"
            />
            <button type="button" disabled={busy} onClick={() => void saveGrace()} className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50">حفظ</button>
          </div>
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">{err}</div>}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <span className="text-sm font-bold text-slate-900">المتاجر المنتهية (تعمل حالياً)</span>
          <button type="button" onClick={() => void load()} className="flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900">
            <RefreshCw className="h-3.5 w-3.5" /> تحديث
          </button>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-500">لا متأخرات — كل المتاجر داخل مدة الاشتراك.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2">المتجر</th>
                  <th className="px-3 py-2">الباقة</th>
                  <th className="px-3 py-2">انتهى في</th>
                  <th className="px-3 py-2">أيام التأخر</th>
                  <th className="px-3 py-2">المؤجل</th>
                  <th className="px-3 py-2">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.tenantId} className="hover:bg-slate-50/60">
                    <td className="px-3 py-2">
                      <div className="font-bold text-slate-900">{r.tradeName}</div>
                      <div className="text-[10px] text-slate-500">{r.ownerName} {r.phone ? `· ${r.phone}` : ''}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{r.planName}</td>
                    <td className="px-3 py-2 font-mono text-slate-600">{r.expiresAt ? new Date(r.expiresAt).toLocaleDateString('ar-SD') : '—'}</td>
                    <td className="px-3 py-2 font-mono font-bold text-amber-700">{r.overdueDays}</td>
                    <td className="px-3 py-2 font-mono font-bold text-slate-900">{r.deferredAmountSdg.toLocaleString('en-US')}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <button type="button" disabled={busy} onClick={() => void extend(r.tenantId, false)} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-bold text-white disabled:opacity-50">
                          <CalendarPlus className="h-3 w-3" /> تمديد
                        </button>
                        <button type="button" disabled={busy} onClick={() => void extend(r.tenantId, true)} className="rounded-lg border border-slate-300 px-2 py-1 text-[10.5px] font-bold text-slate-700 disabled:opacity-50">
                          بأثر رجعي
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
