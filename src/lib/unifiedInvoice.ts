/**
 * مستند فاتورة موحّد لكل أنواع الفواتير في المنصة.
 * ---------------------------------------------------------------------------
 * المستخدم أعجبه شكل فاتورة طلب التوريد وطلب **تعميمه على كل الفواتير**.
 * المنطق هنا نقي (بلا React) حتى يخدم:
 *   • المعاينة داخل التطبيق (نفس الترتيب الذي تراه العين)
 *   • الطباعة (نافذة مستقلة أو داخل الصفحة عندما يمنع الجوال النوافذ)
 *   • PDF (يُبنى من نفس HTML عبر html2canvas + jsPDF)
 *   • نص واتساب
 *
 * الأنواع المدعومة: بيع (POS) · مشتريات · إشعار دائن (مرتجع) · طلب توريد.
 * كل الأرقام تصل جاهزة من مستدعي الشاشة (لا حساب جديد هنا) حتى لا يختلف
 * رقم بين الشاشة والمستند.
 */

export type InvoiceKind = 'sale' | 'purchase' | 'credit_note' | 'supply_order';

export interface InvoiceLine {
  name: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  total: number;
}

export interface InvoiceDoc {
  kind: InvoiceKind;
  /** عنوان المستند: فاتورة بيع · فاتورة مشتريات · إشعار دائن · فاتورة توريد */
  title: string;
  /** رقم الفاتورة الأساسي */
  number: string;
  /** أرقام مساندة (رقم الطلب، رقم الفاتورة الأصلية…) */
  refs?: Array<{ label: string; value: string }>;
  issuedAt: string;
  status?: string;
  seller: string;
  sellerTaxNumber?: string;
  sellerPhone?: string;
  sellerAddress?: string;
  buyer: string;
  buyerPhone?: string;
  payment?: string;
  /** العملة الأساسية للمستند */
  currency: string;
  /** 1 عملة أجنبية = كم جنيه */
  exchangeRate: number;
  lines: InvoiceLine[];
  subtotal: number;
  discount?: number;
  tax?: number;
  total: number;
  /** المبلغ بالعملة الأجنبية (يُحسب من الإجمالي ÷ سعر الصرف) */
  totalForeign?: number;
  note?: string;
  /** ختم/توقيع */
  stampText?: string;
  qrSvg?: string;
}

const money = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

export const invoiceKindLabel = (k: InvoiceKind): string =>
  k === 'sale' ? 'فاتورة بيع'
    : k === 'purchase' ? 'فاتورة مشتريات'
    : k === 'credit_note' ? 'إشعار دائن (مرتجع)'
    : 'فاتورة توريد';

/** العملة كما تُعرض: «جنيه سوداني (عملة أساسية)» أو «USD (1 = 10,500 ج.س)» */
export const currencyLine = (doc: InvoiceDoc): string =>
  doc.currency === 'SDG' || doc.exchangeRate <= 1
    ? `${doc.currency} (عملة أساسية)`
    : `${doc.currency} (1 = ${money(doc.exchangeRate)} ج.س)`;

/** نص الفاتورة لواتساب/الرسائل — نفس أرقام المستند */
export function invoiceText(doc: InvoiceDoc): string {
  const lines = doc.lines
    .map(
      (l, i) =>
        `${i + 1}) ${l.name} — ${l.quantity}${l.unit ? ` ${l.unit}` : ''} × ${money(l.unitPrice)} = ${money(l.total)} ج.س`,
    )
    .join('\n');
  const refs = (doc.refs || []).map((r) => `${r.label}: ${r.value}`).join(' • ');

  return [
    `*${doc.title}*`,
    `رقم الفاتورة: ${doc.number}`,
    refs ? refs : '',
    `التاريخ: ${doc.issuedAt}`,
    doc.status ? `الحالة: ${doc.status}` : '',
    `من: ${doc.seller}`,
    `إلى: ${doc.buyer}`,
    '',
    '*البنود:*',
    lines || '—',
    '',
    doc.discount ? `الخصم: -${money(doc.discount)} ج.س` : '',
    `*الإجمالي: ${money(doc.total)} ج.س*`,
    doc.totalForeign && doc.currency !== 'SDG'
      ? `بالعملة: ${money(doc.totalForeign)} ${doc.currency} (سعر الصرف ${money(doc.exchangeRate)})`
      : `العملة: ${currencyLine(doc)}`,
    doc.payment ? `الدفع: ${doc.payment}` : '',
    doc.note ? `ملاحظة: ${doc.note}` : '',
    '',
    doc.sellerPhone ? `${doc.seller} · ${doc.sellerPhone}` : '— منصة سند',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

/** رابط واتساب جاهز (بلا رقم ⇒ يفتح واتساب لاختيار جهة الاتصال) */
export function invoiceWhatsAppUrl(doc: InvoiceDoc): string {
  const digits = String(doc.buyerPhone || '').replace(/[^0-9]/g, '');
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(invoiceText(doc))}`;
}

/**
 * HTML المستند — هو نفسه المستخدم في الطباعة وPDF.
 * تنسيق واحد لكل الفواتير: ترويسة · طرفان · بيانات · بنود · إجمالي ·
 * ختم وتوقيع · تذييل.
 */
export function invoiceHtml(doc: InvoiceDoc): string {
  const rows = doc.lines
    .map(
      (l, i) => `<tr>
      <td>${i + 1}</td>
      <td>${l.name}</td>
      <td>${l.quantity}${l.unit ? ` ${l.unit}` : ''}</td>
      <td>${money(l.unitPrice)}</td>
      <td><b>${money(l.total)}</b></td>
    </tr>`,
    )
    .join('');

  const refsBlock = (doc.refs || [])
    .map((r) => `<div>${r.label}: <b>${r.value}</b></div>`)
    .join('');

  const fxBlock =
    doc.currency !== 'SDG' && doc.exchangeRate > 1
      ? `<div class="fx"><span>المطلوب بـ ${doc.currency}</span><span>${money(
          doc.totalForeign ?? doc.total / doc.exchangeRate,
        )} ${doc.currency}</span></div>`
      : '';

  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${doc.title} — ${doc.number}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;margin:14px;color:#0f172a;background:#fff}
  .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0ea5e9;padding-bottom:8px;gap:10px}
  h1{font-size:17px;margin:0}
  .muted{color:#64748b;font-size:11px;margin-top:2px}
  .parties{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}
  .box{flex:1;min-width:140px;border:1px solid #e2e8f0;border-radius:8px;padding:7px;font-size:11px}
  .box b{display:block;font-size:11.5px;margin-bottom:2px;color:#0369a1}
  .meta{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:11px}
  table{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px}
  th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:right}
  th{background:#f1f5f9}
  .total{margin-top:8px;display:flex;justify-content:space-between;font-size:13.5px;font-weight:900;border-top:2px solid #0f172a;padding-top:6px}
  .rowline{display:flex;justify-content:space-between;font-size:11.5px;padding:1px 0}
  .fx{display:flex;justify-content:space-between;font-size:11.5px;font-weight:900;color:#065f46;margin-top:3px}
  .qrcode{text-align:center;margin-top:8px}
  .sign{display:flex;gap:10px;margin-top:12px}
  .signbox{flex:1;border:1px dashed #94a3b8;border-radius:8px;padding:9px;min-height:58px;font-size:10.5px;color:#334155}
  .signbox .lbl{font-size:9.5px;color:#64748b;margin-bottom:18px}
  .signbox b{color:#0369a1}
  .note{margin-top:6px;font-size:10.5px;color:#475569}
  .foot{margin-top:10px;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between;gap:8px}
  @media print{ @page{size:A4;margin:8mm} body{margin:8mm} .noprint{display:none} }
</style></head><body>
<div class="head">
  <div>
    <h1>${doc.title}</h1>
    <div class="muted">${doc.seller}${doc.sellerTaxNumber ? ` · الرقم الضريبي ${doc.sellerTaxNumber}` : ''}</div>
  </div>
  <div style="text-align:left;font-size:11px">
    <div>رقم الفاتورة: <b>${doc.number}</b></div>
    ${refsBlock}
    <div>التاريخ: ${doc.issuedAt}</div>
    ${doc.status ? `<div style="margin-top:3px"><b>${doc.status}</b></div>` : ''}
  </div>
</div>

<div class="parties">
  <div class="box"><b>البائع / المورد</b>${doc.seller}${doc.sellerPhone ? `<div class="muted">${doc.sellerPhone}</div>` : ''}</div>
  <div class="box"><b>المشتري / العميل</b>${doc.buyer}${doc.buyerPhone ? `<div class="muted">${doc.buyerPhone}</div>` : ''}</div>
  <div class="box"><b>الدفع والعملة</b>${doc.payment || '—'}<div class="muted">${currencyLine(doc)}</div></div>
</div>

<table>
  <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر (ج.س)</th><th>الإجمالي (ج.س)</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="5" style="text-align:center">لا بنود</td></tr>'}</tbody>
</table>

${doc.subtotal && doc.subtotal !== doc.total ? `<div class="rowline"><span>المجموع الفرعي</span><span>${money(doc.subtotal)} ج.س</span></div>` : ''}
${doc.discount ? `<div class="rowline"><span>الخصم</span><span>-${money(doc.discount)} ج.س</span></div>` : ''}
${doc.tax ? `<div class="rowline"><span>الضريبة</span><span>${money(doc.tax)} ج.س</span></div>` : ''}
<div class="total"><span>الإجمالي</span><span>${money(doc.total)} ج.س</span></div>
${fxBlock}
${doc.note ? `<div class="note">ملاحظة: ${doc.note}</div>` : ''}

${doc.qrSvg ? `<div class="qrcode">${doc.qrSvg}<div class="muted">رمز الفاتورة الإلكترونية</div></div>` : ''}

<div class="sign">
  <div class="signbox"><div class="lbl">ختم البائع</div><b>${doc.stampText || doc.seller}</b></div>
  <div class="signbox"><div class="lbl">توقيع المستلم</div></div>
</div>

<div class="foot">
  <span>${[doc.seller, doc.sellerPhone, doc.sellerAddress].filter(Boolean).join(' · ') || 'منصة سند'}</span>
  <span>${doc.lines.length} بند · ${money(doc.total)} ج.س</span>
</div>
</body></html>`;
}
