import React, { useState } from 'react';
import { ShieldCheck, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';

/**
 * تدقيق إيصالات الدفع (صور الحوالات).
 * -------------------------------------------------------------------------
 * قبل إضافة is_private كانت الإيصالات تُرفع إلى تخزين عام، فبقي بعضها برابط
 * يمكن لأي شخص فتحه. الخادم يُبطل هذه الروابط تلقائياً، وهذه الشاشة تُظهر إن
 * كان قد بقي منها شيء — من داخل الخادم نفسه، فلا حاجة لنسخ أي سرّ أو فتح
 * رابط/كوكي يدوياً.
 */
type AuditCounts = {
  total: number;
  privateTotal: number;
  privateClean: number;
  privateWithPublicUrl: number;
  publicWithUrl: number;
};

export const MediaAuditView: React.FC = () => {
  const [data, setData] = useState<{ ok: boolean; counts: AuditCounts; message: string; sample?: any[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const token = (() => { try { return localStorage.getItem('sanad_admin_token') || ''; } catch { return ''; } })();
      const res = await fetch('/api/admin/media-audit?list=1', {
        credentials: 'include',
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message || `تعذّر الفحص (${res.status}).`);
        setData(null);
        return;
      }
      setData(body);
    } catch (e: any) {
      setError(e?.message || 'تعذّر الاتصال بالخادم.');
    } finally {
      setBusy(false);
    }
  };

  const box = (label: string, value: number | string, tone: 'ok' | 'warn' | 'muted' = 'muted') => (
    <div
      className={`rounded-2xl border p-4 ${
        tone === 'ok' ? 'border-emerald-300 bg-emerald-50' : tone === 'warn' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="text-[11px] font-bold text-slate-500">{label}</div>
      <div className={`text-2xl font-black ${tone === 'ok' ? 'text-emerald-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}`}>{value}</div>
    </div>
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4" dir="rtl">
      {/*
        * على الجوال: الأيقونة والعنوان في صف، والزر تحتهما بعرض كامل.
        * كان الثلاثة في صف واحد فيبقى للنص عمود بعرض حرف واحد، فيُكسر
        * العنوان كلمة فوق كلمة ويتحول الوصف إلى خيط طويل (شاشة ٣٦٠px).
        */}
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-black text-slate-900 leading-tight">تدقيق إيصالات الدفع</h2>
            <p className="text-[12px] text-slate-500 leading-relaxed">
              يكشف أي إيصال دفع خاص ما زال له رابط عام. قراءة فقط — لا يحذف ولا يعدّل شيئاً.
            </p>
          </div>
        </div>
        <button
          onClick={run}
          disabled={busy}
          className="w-full sm:w-auto sm:ms-auto rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[13px] font-bold px-4 py-2.5 flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
          {busy ? 'جارٍ الفحص…' : 'افحص الآن'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-[12px] font-bold p-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {data && (
        <>
          <div className={`rounded-xl p-3 text-[13px] font-bold flex items-start gap-2 leading-relaxed ${
            data.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-amber-50 text-amber-900 border border-amber-300'
          }`}>
            {data.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {data.message}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {box('إجمالي الملفات', data.counts.total)}
            {box('إيصالات خاصة', data.counts.privateTotal)}
            {box('خاصة نظيفة', data.counts.privateClean, 'ok')}
            {box('خاصة برابط عام', data.counts.privateWithPublicUrl, data.counts.privateWithPublicUrl > 0 ? 'warn' : 'ok')}
          </div>

          {!!data.sample?.length && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
              <div className="bg-slate-50 px-3 py-2 text-[12px] font-bold text-slate-700">أول {data.sample.length} إيصالاً يحتاج إبطالاً</div>
              <table className="w-full text-[11px]">
                <thead className="bg-white text-slate-500">
                  <tr><th className="text-right p-2">المعرّف</th><th className="text-right p-2">النوع</th><th className="text-right p-2">الحجم</th><th className="text-right p-2">الرابط</th></tr>
                </thead>
                <tbody>
                  {data.sample.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="p-2 font-mono">{r.id}</td>
                      <td className="p-2">{r.mime}</td>
                      <td className="p-2">{r.bytes}</td>
                      <td className="p-2 font-mono text-slate-400 truncate max-w-[220px]">{r.url_head}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
