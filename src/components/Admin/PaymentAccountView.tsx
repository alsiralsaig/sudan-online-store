import React, { useEffect, useState } from 'react';
import { CreditCard, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../lib/api.ts';

/**
 * بيانات حساب سداد الاشتراك — تُدار من هنا لا من الكود.
 * ---------------------------------------------------------------------------
 * كانت الأرقام مكتوبة داخل الواجهة كقيم تجريبية (9918234 / 0912000099)،
 * فتظهر لكل تاجر ولا يمكن تغييرها إلا بنشر جديد. الآن المالك يكتبها مرة
 * واحدة هنا، وتظهر فوراً لجميع التجار في نافذة السداد.
 */
export const PaymentAccountView: React.FC = () => {
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [transferPhone, setTransferPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getSubscriptionPaymentAccount()
      .then((res) => {
        setBankName(res.bankName || '');
        setAccountNumber(res.accountNumber || '');
        setAccountName(res.accountName || '');
        setTransferPhone(res.transferPhone || '');
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.saveSubscriptionPaymentAccount({ bankName, accountNumber, accountName, transferPhone });
      setMessage('تم الحفظ — ستظهر هذه البيانات لكل التجار فوراً في نافذة سداد الاشتراك.');
    } catch (err: any) {
      setError(err?.message || 'تعذّر الحفظ.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-xl border border-slate-300 px-3 py-2 text-[13px] focus:ring-2 focus:ring-emerald-500';
  const label = 'mb-1 block text-[12px] font-bold text-slate-700';

  return (
    <form onSubmit={save} className="max-w-xl space-y-3" dir="rtl">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-emerald-700" />
          <h3 className="text-sm font-black text-slate-900">حساب سداد الاشتراك</h3>
        </div>
        <p className="mb-3 text-[11.5px] leading-relaxed text-slate-600">
          هذه البيانات تظهر في نافذة «سداد اشتراك» لكل تاجر. اكتب بياناتك الحقيقية —
          ولو تركتها فارغة سيرى التاجر رسالة «تواصل مع الدعم» بدل رقم خاطئ.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="pay-account-number">رقم الحساب</label>
            <input
              id="pay-account-number"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              inputMode="numeric"
              placeholder="مثال: 1234567"
              className={`${field} font-mono`}
            />
          </div>
          <div>
            <label className={label} htmlFor="pay-bank">البنك</label>
            <input id="pay-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="بنك الخرطوم" className={field} />
          </div>
          <div>
            <label className={label} htmlFor="pay-phone">هاتف التحويل</label>
            <input id="pay-phone" value={transferPhone} onChange={(e) => setTransferPhone(e.target.value)} inputMode="tel" placeholder="09xxxxxxxx" className={`${field} font-mono`} />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="pay-name">اسم صاحب الحساب</label>
            <input id="pay-name" value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="الاسم كما هو في البنك" className={field} />
          </div>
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
