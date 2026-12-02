import React, { useEffect, useState } from 'react';
import { CreditCard, Loader2, CheckCircle2, AlertCircle, Plus, Trash2, Lock, Phone } from 'lucide-react';
import { api } from '../../lib/api.ts';

interface Account {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

const EMPTY: Account = { bankName: '', accountNumber: '', accountName: '' };

/**
 * بيانات حساب سداد الاشتراك — للإدارة فقط.
 * ---------------------------------------------------------------------------
 * لماذا هذه الشاشة محمية: أرقام الحساب وأرقام «إشعارات التحويل» بيانات مالية
 * خاصة بالمالك. طلب المالك صراحةً: «ممكن للإدارة فقط». لذلك:
 *   • GET/PUT /subscriptions/payment-account محميّان بـadminAuthMiddleware.
 *   • التاجر يرى فقط GET /subscriptions/payment-details (أرقام حسابين، بلا هواتف).
 *
 * وكانت الأرقام مكتوبة في الكود كقيم تجريبية (9918234) فتظهر للجميع
 * ولا يمكن تغييرها إلا بنشر. الآن تُدار من هنا.
 */
export const PaymentAccountView: React.FC = () => {
  const [accounts, setAccounts] = useState<Account[]>([{ ...EMPTY }, { ...EMPTY }]);
  const [phones, setPhones] = useState<string[]>(['']);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getSubscriptionPaymentAccount()
      .then((res) => {
        const list = res.accounts?.length ? res.accounts : [{ ...EMPTY }, { ...EMPTY }];
        setAccounts([list[0] || { ...EMPTY }, list[1] || { ...EMPTY }]);
        setPhones(res.notifyPhones?.length ? res.notifyPhones : ['']);
      })
      .catch((e) => setError((e as Error).message || 'تعذّر تحميل البيانات.'));
  }, []);

  const setAccount = (i: number, patch: Partial<Account>) =>
    setAccounts((prev) => prev.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.saveSubscriptionPaymentAccount({
        accounts: accounts.filter((a) => a.accountNumber.trim()),
        notifyPhones: phones.filter((p) => p.trim()),
      });
      setMessage('تم الحفظ — يراها التجار فوراً في نافذة السداد. أرقام الإشعارات لا تظهر لأي تاجر.');
    } catch (err: any) {
      setError(err?.message || 'تعذّر الحفظ.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-xl border border-slate-300 px-3 py-2 text-[13px] focus:ring-2 focus:ring-emerald-500';
  const label = 'mb-1 block text-[12px] font-bold text-slate-700';

  return (
    <form onSubmit={save} className="max-w-2xl space-y-3" dir="rtl">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-emerald-700" />
          <h3 className="text-sm font-black text-slate-900">حسابات سداد الاشتراك</h3>
          <span className="ms-auto flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600">
            <Lock className="h-3 w-3" /> للإدارة فقط
          </span>
        </div>
        <p className="mb-3 text-[11.5px] leading-relaxed text-slate-600">
          يظهر للتاجر <b>رقم الحساب واسم البنك واسم صاحب الحساب</b> فقط. أما أرقام الهواتف فتبقى هنا ولا تُرسل للواجهة إطلاقاً.
        </p>

        {accounts.map((acc, i) => (
          <div key={i} className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 text-[11.5px] font-black text-slate-700">
              {i === 0 ? 'الحساب الأول (بنكك — بنك الخرطوم)' : 'الحساب الثاني (ساهل — بنك النيل)'}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor={`acc-num-${i}`}>رقم الحساب</label>
                <input
                  id={`acc-num-${i}`}
                  value={acc.accountNumber}
                  onChange={(e) => setAccount(i, { accountNumber: e.target.value })}
                  inputMode="numeric"
                  className={`${field} font-mono`}
                />
              </div>
              <div>
                <label className={label} htmlFor={`acc-bank-${i}`}>البنك</label>
                <input id={`acc-bank-${i}`} value={acc.bankName} onChange={(e) => setAccount(i, { bankName: e.target.value })} className={field} />
              </div>
              <div className="sm:col-span-2">
                <label className={label} htmlFor={`acc-name-${i}`}>اسم صاحب الحساب</label>
                <input id={`acc-name-${i}`} value={acc.accountName} onChange={(e) => setAccount(i, { accountName: e.target.value })} className={field} />
              </div>
            </div>
          </div>
        ))}

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-black text-amber-900">
            <Phone className="h-3.5 w-3.5" /> أرقام تُرسل إليها إشعارات التحويل
            <span className="ms-auto flex items-center gap-1 rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-black">
              <Lock className="h-3 w-3" /> مخفية عن التجار
            </span>
          </div>
          <div className="space-y-2">
            {phones.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={p}
                  onChange={(e) => setPhones((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
                  inputMode="tel"
                  dir="ltr"
                  placeholder="+249XXXXXXXXX"
                  className={`${field} font-mono`}
                />
                {phones.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPhones((prev) => prev.filter((_, idx) => idx !== i))}
                    className="shrink-0 rounded-lg border border-rose-300 bg-white p-2 text-rose-600"
                    aria-label="حذف الرقم"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {phones.length < 5 && (
            <button
              type="button"
              onClick={() => setPhones((prev) => [...prev, ''])}
              className="mt-2 flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900"
            >
              <Plus className="h-3.5 w-3.5" /> إضافة رقم
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-[13px] font-black text-white disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          {busy ? 'جارٍ الحفظ…' : 'حفظ البيانات'}
        </button>

        {message ? (
          <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] font-bold text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </p>
        ) : null}
      </div>
    </form>
  );
};
