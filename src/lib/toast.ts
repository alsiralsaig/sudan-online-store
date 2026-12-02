/**
 * تنبيهات التطبيق الموحّدة — بديل `alert()` النظامي.
 * ---------------------------------------------------------------------------
 * لماذا: كان في ١٧ موضعاً `alert('...')`. مشاكله على الجوال، وخصوصاً داخل
 * غلاف الأندرويد (WebView):
 *   • يوقف كل شيء حتى تضغط «حسناً» — يظهر فوق النموذج ويغطي الأزرار.
 *   • شكله نظامي لا يشبه التطبيق، ويظهر بعنوان «localhost» أو «sanad».
 *   • داخل بعض أغلفة WebView لا يظهر إطلاقاً، فيفشل الزر بلا أي إشارة.
 *   • لا يمكن نسخ نص الخطأ منه (رقم فاتورة مثلاً).
 *
 * وهذا تنبيه خفيف فوق الشاشة، يختفي وحده، يمكن إغلاقه، ويُقرأ بلغة التطبيق.
 * يعمل بلا Provider: يُنشئ حاوية في body عند أول استخدام، فيمكن استدعاؤه
 * من أي ملف دون تمرير props.
 */

export type ToastKind = 'success' | 'error' | 'info' | 'warn';

const CONTAINER_ID = 'sanad-toast-host';

const PALETTE: Record<ToastKind, { bg: string; border: string; text: string; icon: string }> = {
  success: { bg: '#ecfdf5', border: '#6ee7b7', text: '#065f46', icon: '✓' },
  error: { bg: '#fef2f2', border: '#fca5a5', text: '#991b1b', icon: '✕' },
  warn: { bg: '#fffbeb', border: '#fcd34d', text: '#92400e', icon: '!' },
  info: { bg: '#eff6ff', border: '#93c5fd', text: '#1e40af', icon: 'i' },
};

function host(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(CONTAINER_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = CONTAINER_ID;
    /*
     * موضع الحاوية: أعلى الشاشة تحت الشريط، فوق كل شيء (z-index عالٍ)،
     * بلا التقاط لمس (pointer-events: none) حتى لا يحجب أزرار التطبيق —
     * والتنبيه نفسه يعيد تفعيل اللمس.
     */
    el.setAttribute(
      'style',
      [
        'position:fixed',
        'top:12px',
        'left:0',
        'right:0',
        'display:flex',
        'flex-direction:column',
        'align-items:center',
        'gap:8px',
        'z-index:2147483000',
        'pointer-events:none',
        'direction:rtl',
        'padding:0 12px',
      ].join(';')
    );
    document.body.appendChild(el);
  }
  return el;
}

/**
 * يعرض تنبيهاً. `ms` مدة البقاء؛ الأخطاء تبقى أطول لأنها تحتاج قراءة.
 * يعيد دالة تُغلقه فوراً.
 */
export function notify(kind: ToastKind, message: string, ms?: number): () => void {
  const parent = host();
  if (!parent) return () => {};
  const p = PALETTE[kind] || PALETTE.info;
  const duration = ms ?? (kind === 'error' ? 6500 : 3200);

  const box = document.createElement('div');
  box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.setAttribute(
    'style',
    [
      `background:${p.bg}`,
      `border:1px solid ${p.border}`,
      `color:${p.text}`,
      'border-radius:14px',
      'box-shadow:0 8px 24px rgba(15,23,42,.16)',
      'padding:10px 12px',
      'display:flex',
      'align-items:flex-start',
      'gap:8px',
      'max-width:560px',
      'width:100%',
      'font-family:inherit',
      'font-size:13px',
      'font-weight:700',
      'line-height:1.55',
      'pointer-events:auto',
      'opacity:0',
      'transform:translateY(-8px)',
      'transition:opacity .18s ease,transform .18s ease',
      'user-select:text',
    ].join(';')
  );

  const badge = document.createElement('span');
  badge.textContent = p.icon;
  badge.setAttribute(
    'style',
    [
      'flex:0 0 auto',
      'width:20px',
      'height:20px',
      'border-radius:999px',
      `background:${p.text}`,
      'color:#fff',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'font-size:12px',
      'font-weight:900',
      'margin-top:1px',
    ].join(';')
  );

  const text = document.createElement('span');
  text.textContent = message;
  text.setAttribute('style', 'flex:1 1 auto;white-space:pre-wrap;word-break:break-word');

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'إغلاق');
  close.setAttribute(
    'style',
    [
      'flex:0 0 auto',
      'background:transparent',
      'border:0',
      'color:inherit',
      'opacity:.65',
      'font-size:20px',
      'line-height:1',
      'cursor:pointer',
      'padding:0 2px',
    ].join(';')
  );

  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    box.style.opacity = '0';
    box.style.transform = 'translateY(-8px)';
    setTimeout(() => box.remove(), 200);
  };

  close.addEventListener('click', remove);
  box.append(badge, text, close);
  parent.appendChild(box);

  requestAnimationFrame(() => {
    box.style.opacity = '1';
    box.style.transform = 'translateY(0)';
  });

  const timer = setTimeout(remove, duration);
  box.addEventListener('mouseenter', () => clearTimeout(timer));
  box.addEventListener('mouseleave', () => setTimeout(remove, 1200));

  return remove;
}

export const toastSuccess = (m: string, ms?: number) => notify('success', m, ms);
export const toastError = (m: string, ms?: number) => notify('error', m, ms);
export const toastInfo = (m: string, ms?: number) => notify('info', m, ms);
export const toastWarn = (m: string, ms?: number) => notify('warn', m, ms);

/** بديل مباشر لـ`alert()` — نفس التوقيع، لكن بلا إيقاف التطبيق. */
export const appAlert = (message: string) => {
  notify('info', message, 4200);
};
