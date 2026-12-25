import { useEffect, useState, type ReactNode } from 'react';

/** Never mount management tables until the server confirms persistent data is available. */
export function AdminDatabaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ready' | 'limited'>('checking');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    fetch('/api/health', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('health failed');
        const body = await response.json();
        const ready = body.database?.persisted === true && body.database?.tables > 0 && !body.database?.lastError;
        if (!cancelled) setState(ready ? 'ready' : 'limited');
      })
      .catch(() => { if (!cancelled) setState('limited'); })
      .finally(() => clearTimeout(timer));
    const interval = setInterval(() => setRetry((n) => n + 1), 60000);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); clearInterval(interval); };
  }, [retry]);
  if (state === 'ready') return <>{children}</>;
  return <section role="status" dir="rtl" className="p-6 rounded-2xl border border-amber-500 bg-slate-950 text-slate-100 space-y-4">
    <h2 className="text-xl font-bold">{state === 'checking' ? 'جارٍ التحقق من قاعدة البيانات…' : 'قاعدة البيانات متوقفة — وضع محدود'}</h2>
    <p>تم التحقق من دخول الإدارة. بيانات المتاجر غير معروضة والحفظ والتعديلات غير متاحة حتى يعود الاتصال. لا تُعرض بيانات تجريبية بدلاً من بياناتك.</p>
    <p>هذا الوضع لا يعيد حصة Neon ولا يعني فقدان البيانات.</p>
    <button type="button" onClick={() => { setState('checking'); setRetry((n) => n + 1); }} className="px-4 py-2 rounded bg-amber-500 text-slate-950 font-bold">إعادة فحص الاتصال</button>
  </section>;
}
