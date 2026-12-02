/**
 * توحيد أرقام الهاتف السودانية — مصدر واحد للخادم والواجهة.
 * ---------------------------------------------------------------------------
 * الأرقام تُكتب بأشكال كثيرة: 0912345678 · 912345678 · +249912345678 ·
 * 00249912345678 · أرقام عربية ٠٩١٢… والنتيجة أخرى: رقم لا يصله تحويل ولا
 * تُقبله واتساب. هنا نُخرجه بصيغة موحّدة.
 */
export function normalizeSudanPhone(input: string): string | null {
  if (!input) return null;
  /* أرقام عربية/فارسية إلى لاتينية */
  const latin = String(input)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  let digits = latin.replace(/[^0-9]/g, '');

  /* 00249… أو 249… ⇒ نحذف مقدمة الدولة */
  if (digits.startsWith('00249')) digits = digits.slice(5);
  else if (digits.startsWith('249')) digits = digits.slice(3);

  /* 0 + ٩ أرقام ⇒ نحذف الصفر */
  if (digits.startsWith('0') && digits.length === 10) digits = digits.slice(1);

  /* رقم محلي سوداني صحيح = ٩ أرقام يبدأ بـ 9 */
  if (!/^9\d{8}$/.test(digits)) return null;
  return digits;
}

/** عرض مقروء: 0912345678 */
export function formatSudanPhone(input: string): string {
  const n = normalizeSudanPhone(input);
  return n ? `0${n}` : String(input || '');
}

/** صيغة دولية للواتساب: 249912345678 */
export function toWhatsAppDigits(input: string): string {
  const n = normalizeSudanPhone(input);
  return n ? `249${n}` : '';
}
