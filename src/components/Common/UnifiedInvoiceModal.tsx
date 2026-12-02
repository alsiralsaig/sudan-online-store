import React, { useMemo, useState } from 'react';
import {
  X,
  Printer,
  FileText,
  Download,
  MessageCircle,
  Store,
  Check,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import type { InvoiceDoc } from '../../lib/unifiedInvoice.ts';
import {
  invoiceHtml,
  invoiceText,
  invoiceWhatsAppUrl,
  currencyLine,
} from '../../lib/unifiedInvoice.ts';

interface Props {
  doc: InvoiceDoc;
  onClose: () => void;
  /** إرسال نسخة لصاحب المتجر (اختياري — حسب الشاشة) */
  onSendToStoreOwner?: () => Promise<void> | void;
  /** إرسال للمشتري/العميل */
  onSendToBuyer?: () => void;
}

const money = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/**
 * نافذة الفاتورة الموحّدة — نفس التصميم لكل الفواتير في المنصة.
 * ---------------------------------------------------------------------------
 * فاتورة بيع · مشتريات · إشعار دائن · طلب توريد: نفس الترتيب ونفس الخيارات
 * (طباعة · PDF · إرسال للمشتري · نسخة لصاحب المتجر · نسخ النص) تحت الفاتورة.
 *
 * الطباعة: نحاول نافذة مستقلة؛ لو منعها المتصفح (شائع على الجوال) نطبع من
 * داخل الصفحة نفسها بتنسيق A4 — فلا يوجد زر «لا يعمل» بصمت.
 */
export const UnifiedInvoiceModal: React.FC<Props> = ({
  doc,
  onClose,
  onSendToStoreOwner,
  onSendToBuyer,
}) => {
  const [busy, setBusy] = useState<'pdf' | 'owner' | null>(null);
  const [done, setDone] = useState('');
  const [err, setErr] = useState('');

  const waUrl = useMemo(() => invoiceWhatsAppUrl(doc), [doc]);

  /** طباعة داخل الصفحة (بديل النوافذ المنبثقة على الجوال) */
  const printInline = () => {
    const html = invoiceHtml(doc);
    const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
    const styles = html.slice(html.indexOf('<style>'), html.indexOf('</style>') + 8);
    document.getElementById('sanad-inline-print')?.remove();
    const host = document.createElement('div');
    host.id = 'sanad-inline-print';
    host.innerHTML = styles + body;
    document.body.appendChild(host);
    setTimeout(() => {
      window.print();
      setTimeout(() => host.remove(), 1200);
    }, 150);
  };

  const doPrint = () => {
    setErr('');
    setDone('');
    const w = window.open('', '_blank');
    if (!w) {
      setErr('المتصفح منع نافذة الطباعة — نطبع الآن من هذه الصفحة.');
      printInline();
      return;
    }
    w.document.open();
    w.document.write(invoiceHtml(doc));
    w.document.close();
    w.focus();
    setTimeout(() => {
      try {
        w.print();
      } catch {
        /* المستخدم يطبع من النافذة */
      }
    }, 350);
  };

  const doPdf = async () => {
    setBusy('pdf');
    setErr('');
    try {
      /* html2canvas + jsPDF: يُبني من نفس HTML المستند ⇒ نفس الشكل والأرقام */
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const host = document.createElement('div');
      host.style.cssText =
        'position:fixed;top:0;right:-10000px;width:794px;background:#fff;padding:0;';
      host.innerHTML = invoiceHtml(doc)
        .replace(/^[\s\S]*<body>/, '')
        .replace(/<\/body>[\s\S]*$/, '');
      document.body.appendChild(host);
      try {
        const canvas = await html2canvas(host as HTMLElement, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
        });
        const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const imgH = (canvas.height * pw) / canvas.width;
        const img = canvas.toDataURL('image/jpeg', 0.95);
        let y = 0;
        let remaining = imgH;
        while (remaining > 0) {
          pdf.addImage(img, 'JPEG', 0, -y, pw, imgH);
          remaining -= ph;
          if (remaining > 0) {
            y += ph;
            pdf.addPage();
          }
        }
        pdf.save(`${doc.title.replace(/\s+/g, '-')}-${doc.number}.pdf`);
        setDone('تم تنزيل ملف PDF.');
      } finally {
        host.remove();
      }
    } catch (e: any) {
      setErr(e?.message || 'تعذّر توليد PDF. جرّب «طباعة» ثم «حفظ كـPDF».');
    } finally {
      setBusy(null);
    }
  };

  const doOwner = async () => {
    if (!onSendToStoreOwner) return;
    setBusy('owner');
    setErr('');
    try {
      await onSendToStoreOwner();
      setDone('تم إرسال نسخة إلى صاحب المتجر.');
    } catch (e: any) {
      setErr(e?.message || 'تعذّر إرسال النسخة لصاحب المتجر');
    } finally {
      setBusy(null);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(invoiceText(doc));
      setDone('تم نسخ نص الفاتورة.');
    } catch {
      setErr('المتصفح منع النسخ — حدّد النص وانسخه يدوياً.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overflow-x-hidden"
      dir="rtl"
    >
      <div className="w-full max-w-md sm:max-w-lg bg-white rounded-2xl shadow-2xl my-2 sm:my-0 max-h-[96dvh] flex flex-col overflow-hidden">
        <div className="bg-slate-900 text-white px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[13px] font-black truncate flex items-center gap-1.5">
              <FileText className="w-4 h-4" /> {doc.title}
            </h3>
            <p className="text-[10px] text-slate-300 font-mono truncate">
              {doc.number}
              {doc.refs?.length ? ` • ${doc.refs.map((r) => `${r.label} ${r.value}`).join(' • ')}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white shrink-0" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 space-y-2.5 overflow-y-auto text-slate-800">
          <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
            <div className="rounded-lg border border-slate-200 p-1.5">
              <span className="block text-[9px] font-black text-sky-700">البائع / المورد</span>
              <span className="font-bold">{doc.seller}</span>
              {doc.sellerPhone ? (
                <span className="block font-mono text-[9.5px] text-slate-500">{doc.sellerPhone}</span>
              ) : null}
            </div>
            <div className="rounded-lg border border-slate-200 p-1.5">
              <span className="block text-[9px] font-black text-sky-700">المشتري / العميل</span>
              <span className="font-bold">{doc.buyer}</span>
              {doc.buyerPhone ? (
                <span className="block font-mono text-[9.5px] text-slate-500">{doc.buyerPhone}</span>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[10.5px]">
            <div>
              رقم الفاتورة: <b className="font-mono">{doc.number}</b>
            </div>
            {(doc.refs || []).map((r) => (
              <div key={r.label}>
                {r.label}: <b className="font-mono">{r.value}</b>
              </div>
            ))}
            <div>التاريخ: {doc.issuedAt}</div>
            {doc.status ? (
              <div>
                الحالة: <b>{doc.status}</b>
              </div>
            ) : null}
            <div>الدفع: {doc.payment || '—'}</div>
            <div>
              العملة: <b>{currencyLine(doc)}</b>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-right text-[10.5px]">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-1.5 py-1">#</th>
                  <th className="px-1.5 py-1">الصنف</th>
                  <th className="px-1.5 py-1">الكمية</th>
                  <th className="px-1.5 py-1 whitespace-nowrap">السعر</th>
                  <th className="px-1.5 py-1 whitespace-nowrap">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doc.lines.map((l, i) => (
                  <tr key={`${l.name}-${i}`}>
                    <td className="px-1.5 py-1 text-slate-400">{i + 1}</td>
                    <td className="px-1.5 py-1 font-bold">{l.name}</td>
                    <td className="px-1.5 py-1 font-mono whitespace-nowrap">
                      {l.quantity}
                      {l.unit ? ` ${l.unit}` : ''}
                    </td>
                    <td className="px-1.5 py-1 font-mono whitespace-nowrap">{money(l.unitPrice)}</td>
                    <td className="px-1.5 py-1 font-mono font-bold whitespace-nowrap">{money(l.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border-2 border-slate-900 p-2 space-y-1">
            {doc.subtotal && doc.subtotal !== doc.total ? (
              <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                <span>المجموع الفرعي</span>
                <span className="font-mono">{money(doc.subtotal)} ج.س</span>
              </div>
            ) : null}
            {doc.discount ? (
              <div className="flex items-center justify-between text-[10.5px] text-rose-700">
                <span>الخصم</span>
                <span className="font-mono">-{money(doc.discount)} ج.س</span>
              </div>
            ) : null}
            {doc.tax ? (
              <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                <span>الضريبة</span>
                <span className="font-mono">{money(doc.tax)} ج.س</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-[13px] font-black">
              <span>الإجمالي</span>
              <span className="font-mono">{money(doc.total)} ج.س</span>
            </div>
            {doc.currency !== 'SDG' && doc.exchangeRate > 1 && (
              <div className="flex items-center justify-between text-[11px] text-emerald-800 font-black">
                <span>المطلوب بـ {doc.currency}</span>
                <span className="font-mono">
                  {money(doc.totalForeign ?? doc.total / doc.exchangeRate)} {doc.currency}
                </span>
              </div>
            )}
          </div>

          {doc.note ? <p className="text-[10px] text-slate-600">ملاحظة: {doc.note}</p> : null}

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-dashed border-slate-400 p-2 min-h-[58px]">
              <span className="block text-[9px] text-slate-500 mb-3">ختم البائع</span>
              <b className="text-[11px] text-sky-800">{doc.stampText || doc.seller}</b>
            </div>
            <div className="rounded-lg border border-dashed border-slate-400 p-2 min-h-[58px]">
              <span className="block text-[9px] text-slate-500 mb-3">توقيع المستلم</span>
            </div>
          </div>

          {doc.qrSvg ? (
            <div
              className="flex flex-col items-center"
              dangerouslySetInnerHTML={{ __html: doc.qrSvg }}
            />
          ) : null}

          {done ? (
            <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[10.5px] font-bold text-emerald-800 flex items-center gap-1">
              <Check className="w-3 h-3" /> {done}
            </p>
          ) : null}
          {err ? (
            <p className="rounded-lg bg-rose-50 border border-rose-200 px-2 py-1 text-[10.5px] font-bold text-rose-800 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> {err}
            </p>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 p-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={doPrint}
              className="rounded-lg bg-white border border-slate-300 text-slate-800 py-2 text-[11.5px] font-black flex items-center justify-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" /> طباعة
            </button>
            <button
              onClick={doPdf}
              disabled={busy === 'pdf'}
              className="rounded-lg bg-sky-700 text-white py-2 text-[11.5px] font-black flex items-center justify-center gap-1 disabled:opacity-60"
            >
              {busy === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              PDF
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                onSendToBuyer?.();
                if (!doc.buyerPhone) {
                  setDone('لا يوجد رقم للعميل — اختر جهة الاتصال في واتساب وأرسل النص.');
                }
              }}
              className="rounded-lg bg-emerald-600 text-white py-2 text-[11.5px] font-black flex items-center justify-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" /> إرسال للمشتري
            </a>
            <button
              onClick={doOwner}
              disabled={!onSendToStoreOwner || busy === 'owner'}
              title={onSendToStoreOwner ? 'إرسال نسخة إلى صاحب المتجر' : 'غير متاح في هذه الشاشة'}
              className="rounded-lg bg-slate-900 text-white py-2 text-[11.5px] font-black flex items-center justify-center gap-1 disabled:opacity-40"
            >
              {busy === 'owner' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Store className="w-3.5 h-3.5" />
              )}
              نسخة لصاحب المتجر
            </button>
          </div>
          <button
            onClick={copyText}
            className="w-full rounded-lg bg-white border border-slate-300 text-slate-700 py-1.5 text-[10.5px] font-bold flex items-center justify-center gap-1"
          >
            <FileText className="w-3 h-3" /> نسخ نص الفاتورة
          </button>
          <p className="text-center text-[9px] text-slate-400 leading-relaxed">
            كل الخيارات تُخرج نفس الأرقام: {doc.number} · {money(doc.total)} ج.س
          </p>
        </div>
      </div>
    </div>
  );
};
