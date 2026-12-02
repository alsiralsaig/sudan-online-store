/**
 * بناء أوامر ESC/POS من نص الفاتورة.
 * ---------------------------------------------------------------------------
 * الطابعات الحرارية لا تفهم HTML؛ تفهم بايتات أوامر. الويب كان يطبع عبر
 * window.print() فقط (معاينة/PDF) — وليس طباعة حرارية. هنا نبني البايتات
 * الحقيقية لطابعة 58mm/80mm، ويُرسلها الغلاف الأصلي عبر البلوتوث أو الشبكة.
 *
 * ملاحظة العربية: طابعات ESC/POS الرخيصة لا تدعم تشكيل الحروف العربية
 * (تحتاج جدول صفحات ترميز تدعمه الشركة المصنّعة). لذلك نبني النص كما هو،
 * فإن ظهرت العربية مشوّشة فالسبب هو الطابعة لا التطبيق — والحل المؤقت هو
 * الطباعة عبر أندرويد (PDF) للفاتورة العربية.
 */
export interface EscPosLine {
  text: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  size?: 'normal' | 'double';
  divider?: boolean;
}

const CMD = {
  init: [0x1b, 0x40],
  alignLeft: [0x1b, 0x61, 0x00],
  alignCenter: [0x1b, 0x61, 0x01],
  alignRight: [0x1b, 0x61, 0x02],
  boldOn: [0x1b, 0x45, 0x01],
  boldOff: [0x1b, 0x45, 0x00],
  sizeDouble: [0x1d, 0x21, 0x11],
  sizeNormal: [0x1d, 0x21, 0x00],
  feed: [0x0a],
  cut: [0x1d, 0x56, 0x42, 0x00],
  beep: [0x1b, 0x42, 0x03, 0x02],
};

/** ترميز نص إلى بايتات: UTF-8 قد لا تفهمه الطابعة، لكنه الأفضل المتاح للنص العربي. */
function encode(text: string): number[] {
  const out: number[] = [];
  const bytes = new TextEncoder().encode(text);
  for (const b of bytes) out.push(b);
  return out;
}

const DIVIDER = '-'.repeat(32);

export interface BuildEscPosOptions {
  /** 58mm = 32 حرفاً · 80mm = 48 حرفاً */
  paper?: '58' | '80';
  cut?: boolean;
  beep?: boolean;
  /** سطر إضافي للتذييل (شكراً…) */
  footer?: string;
}

export function buildEscPos(lines: EscPosLine[], opts: BuildEscPosOptions = {}): Uint8Array {
  const paper = opts.paper || '58';
  const width = paper === '80' ? 48 : 32;
  const out: number[] = [];

  out.push(...CMD.init);

  for (const line of lines) {
    if (line.divider) {
      out.push(...encode('-'.repeat(width)));
      out.push(...CMD.feed);
      continue;
    }
    if (line.align === 'center') out.push(...CMD.alignCenter);
    else if (line.align === 'right') out.push(...CMD.alignRight);
    else out.push(...CMD.alignLeft);
    if (line.bold) out.push(...CMD.boldOn);
    if (line.size === 'double') out.push(...CMD.sizeDouble);

    /* تقسيم الأسطر الطويلة بدل قصّها */
    const text = String(line.text ?? '');
    /* حساب الطول بعدّ المحارف لا البايتات (العربية بايتان في UTF-8) */
    const chars = Array.from(text);
    const chunks: string[] = [];
    for (let i = 0; i < chars.length; i += width) chunks.push(chars.slice(i, i + width).join(''));
    for (const chunk of chunks.length ? chunks : ['']) {
      out.push(...encode(chunk));
      out.push(...CMD.feed);
    }

    if (line.size === 'double') out.push(...CMD.sizeNormal);
    if (line.bold) out.push(...CMD.boldOff);
  }

  if (opts.footer) {
    out.push(...CMD.alignCenter);
    out.push(...encode(opts.footer));
    out.push(...CMD.feed);
  }

  out.push(...CMD.feed, ...CMD.feed, ...CMD.feed);
  if (opts.beep) out.push(...CMD.beep);
  if (opts.cut !== false) out.push(...CMD.cut);

  return Uint8Array.from(out);
}

/** بايتات → Base64 (لتمريرها إلى جسر أندرويد). */
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as any);
  }
  return btoa(binary);
}
