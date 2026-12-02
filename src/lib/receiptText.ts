import type { Sale } from '../types/index.ts';

/**
 * نص الفاتورة لرسالة واتساب.
 * ---------------------------------------------------------------------------
 * لماذا نص لا صورة: واتساب عبر رابط `wa.me` لا يقبل إرفاق ملف، ورفع صورة
 * يحتاج WhatsApp Business API. النص يصل فوراً، ويُنسخ في محادثة الزبون أو
 * محادثة صاحب المتجر، ويحمل رقم الفاتورة والمبلغ والمتبقي — وهو ما يحتاجه
 * الطرفان فعلاً.
 */
export interface ReceiptTextInput {
  storeName: string;
  storePhone?: string;
  branchName?: string;
  sale: Sale;
  /** اسم المتجر كما يظهر: «النيل فاشون» */
  bankakAccount?: string;
  bankakAccountName?: string;
}

const money = (n: number) => Number(n || 0).toLocaleString('en-US');

export function buildReceiptWhatsAppText(input: ReceiptTextInput): string {
  const { storeName, branchName, sale } = input;
  const lines: string[] = [];
  lines.push(`*${storeName}*`);
  if (branchName) lines.push(branchName);
  lines.push('');
  lines.push(`رقم الفاتورة: ${sale.invoiceNumber}`);
  lines.push(`التاريخ: ${new Date(sale.createdAt).toLocaleString('ar-SD')}`);
  if (sale.customerName) lines.push(`العميل: ${sale.customerName}`);
  lines.push('');
  lines.push('*الأصناف:*');
  for (const it of sale.items || []) {
    lines.push(`• ${it.productName} × ${it.quantity} = ${money(it.totalSdg)} ج.س`);
  }
  lines.push('');
  if (Number(sale.discountTotalSdg) > 0) lines.push(`الخصم: -${money(sale.discountTotalSdg)} ج.س`);
  if (Number(sale.taxTotalSdg) > 0) lines.push(`الضريبة: ${money(sale.taxTotalSdg)} ج.س`);
  lines.push(`*المبلغ المستحق: ${money(sale.grandTotalSdg)} ج.س*`);
  if (sale.paymentMethod) {
    const label =
      sale.paymentMethod === 'cash'
        ? 'نقداً'
        : sale.paymentMethod === 'bankak'
          ? 'بنكك'
          : String(sale.paymentMethod);
    lines.push(`طريقة السداد: ${label}`);
  }
  if (input.bankakAccount) {
    lines.push('');
    lines.push('للتحويل عبر بنكك:');
    lines.push(`الحساب: ${input.bankakAccount}`);
    if (input.bankakAccountName) lines.push(`الاسم: ${input.bankakAccountName}`);
  }
  if (input.storePhone) {
    lines.push('');
    lines.push(`للاستفسار: ${input.storePhone}`);
  }
  lines.push('');
  lines.push('شكراً لتعاملكم معنا.');
  return lines.join('\n');
}
