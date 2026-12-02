import React, { useEffect, useState } from 'react';
import { Phone, Mail, Share2, Plus, Trash2, Save, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { SANAD_PHONES, SANAD_EMAILS, SANAD_SOCIALS } from '../../lib/contact.ts';

/**
 * أرقام التواصل والشبكات — تُعدَّل من لوحة الإدارة بلا نشر جديد.
 * ---------------------------------------------------------------------------
 * المشكلة: الأرقام والبريد وحسابات الشبكات كانت مكتوبة في الكود
 * (`src/lib/contact.ts`) فتظهر في كل متجر على المنصة، وتنتمي لمالك المنصة
 * وحده، ولا يمكن تغييرها إلا بتعديل الكود ونشر جديد. وأي تاجر يريد أرقامه
 * هو لا أرقام المنصة.
 *
 * الحل: القيم المنشورة تبقى **افتراضاً معروضاً** هنا (لا تختفي)، وما يحفظه
 * المالك يصبح المعروض لكل الزوار فوراً. لا حاجة لأي نشر — الحفظ يذهب
 * لقاعدة البيانات.
 */
type PhoneRow = { raw: string; display: string; label: string };
type EmailRow = { address: string; label: string };
type SocialRow = { key: string; name: string; handle: string; url: string; accent: string; badge: string };

const fromPhone = (p: { raw: string; display: string; label: string }): PhoneRow => ({ ...p });
const fromSocial = (s: any): SocialRow => ({
  key: s.key || '', name: s.name || '', handle: s.handle || '',
  url: s.url || '', accent: s.accent || 'text-slate-600', badge: s.badge || '',
});

export const ContactInfoView: React.FC = () => {
  const [phones, setPhones] = useState<PhoneRow[]>(SANAD_PHONES.map(fromPhone));
  const [emails, setEmails] = useState<EmailRow[]>(SANAD_EMAILS.map((e) => ({ ...e })));
  const [socials, setSocials] = useState<SocialRow[]>(SANAD_SOCIALS.map(fromSocial));
  const [busy, setBusy] = useState<'load' | 'save' | null>('load');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savedOnce, setSavedOnce] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res: any = await (api as any).getPlatformContact();
        /* ما حُفظ سابقاً يحلّ محلّ الافتراضي؛ وما لم يُحفظ يبقى ظاهراً */
        if (Array.isArray(res.phones) && res.phones.length) setPhones(res.phones);
        if (Array.isArray(res.emails) && res.emails.length) setEmails(res.emails);
        if (Array.isArray(res.socials) && res.socials.length) setSocials(res.socials);
        if (res.updatedAt) setSavedOnce(true);
      } catch {
        /* الافتراضي المنشور يبقى معروضاً */
      } finally {
        setBusy(null);
      }
    })();
  }, []);

  const save = async () => {
    setBusy('save');
    setError('');
    setMessage('');
    try {
      const res: any = await (api as any).savePlatformContact({ phones, emails, socials });
      if (res?.success) {
        setMessage('تم الحفظ — الأرقام الجديدة تظهر لكل الزوار الآن، بلا حاجة لإعادة نشر.');
        setSavedOnce(true);
      } else {
        setError((res as any)?.message || 'لم يُحفظ التغيير.');
      }
    } catch (e: any) {
      setError(e?.message || 'تعذّر الحفظ.');
    } finally {
      setBusy(null);
    }
  };

  const input = 'w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[12px]';

  return (
    <div className="space-y-4" dir="rtl">
      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
        <h3 className="flex items-center gap-2 text-sm font-black text-sky-900">
          <Share2 className="h-4 w-4" /> أرقام التواصل والشبكات
        </h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-sky-900/80">
          هذه هي البيانات التي تظهر في «تواصل معنا» أسفل كل متجر وفي تذييل التطبيق.
          {savedOnce
            ? ' ما تراه الآن محفوظ في قاعدة البيانات ويظهر للزوار.'
            : ' ما تراه الآن هو الافتراضي المكتوب في الكود — احفظ مرة واحدة لتتحكم فيه من هنا.'}
        </p>
      </div>

      {/* الهواتف */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-[13px] font-black text-slate-800">
            <Phone className="h-4 w-4 text-emerald-600" /> أرقام الهاتف
          </h4>
          <button
            type="button"
            onClick={() => setPhones((p) => [...p, { raw: '', display: '', label: '' }])}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
          >
            <Plus className="h-3 w-3" /> إضافة رقم
          </button>
        </div>
        <div className="space-y-2">
          {phones.map((p, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <input className={`${input} col-span-3`} value={p.label} placeholder="التسمية (الخط الرئيسي)"
                onChange={(e) => setPhones((prev) => prev.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input className={`${input} col-span-4 font-mono`} dir="ltr" value={p.raw} placeholder="249912345678"
                onChange={(e) => setPhones((prev) => prev.map((x, j) => (j === i ? { ...x, raw: e.target.value } : x)))} />
              <input className={`${input} col-span-4`} dir="ltr" value={p.display} placeholder="+249 91 234 5678"
                onChange={(e) => setPhones((prev) => prev.map((x, j) => (j === i ? { ...x, display: e.target.value } : x)))} />
              <button type="button" onClick={() => setPhones((prev) => prev.filter((_, j) => j !== i))}
                className="col-span-1 flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10.5px] text-slate-500">
          الرقم بصيغة دولية بلا + (مثال 249912345678) — يُستخدم في زرّي «اتصال» و«واتساب».
        </p>
      </section>

      {/* البريد */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-[13px] font-black text-slate-800">
            <Mail className="h-4 w-4 text-sky-600" /> البريد الإلكتروني
          </h4>
          <button type="button" onClick={() => setEmails((p) => [...p, { address: '', label: '' }])}
            className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white">
            <Plus className="h-3 w-3" /> إضافة بريد
          </button>
        </div>
        <div className="space-y-2">
          {emails.map((e, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <input className={`${input} col-span-4`} value={e.label} placeholder="التسمية"
                onChange={(ev) => setEmails((prev) => prev.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)))} />
              <input className={`${input} col-span-7 font-mono`} dir="ltr" value={e.address} placeholder="name@example.com"
                onChange={(ev) => setEmails((prev) => prev.map((x, j) => (j === i ? { ...x, address: ev.target.value } : x)))} />
              <button type="button" onClick={() => setEmails((prev) => prev.filter((_, j) => j !== i))}
                className="col-span-1 flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* الشبكات */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-[13px] font-black text-slate-800">
            <Share2 className="h-4 w-4 text-fuchsia-600" /> حسابات التواصل
          </h4>
          <button type="button"
            onClick={() => setSocials((p) => [...p, { key: '', name: '', handle: '', url: '', accent: 'text-slate-600', badge: '' }])}
            className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
            <Plus className="h-3 w-3" /> إضافة حساب
          </button>
        </div>
        <div className="space-y-2">
          {socials.map((sc, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <input className={`${input} col-span-2`} value={sc.name} placeholder="الاسم"
                onChange={(e) => setSocials((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className={`${input} col-span-3 font-mono`} dir="ltr" value={sc.handle} placeholder="@handle"
                onChange={(e) => setSocials((prev) => prev.map((x, j) => (j === i ? { ...x, handle: e.target.value } : x)))} />
              <input className={`${input} col-span-6 font-mono`} dir="ltr" value={sc.url} placeholder="https://..."
                onChange={(e) => setSocials((prev) => prev.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
              <button type="button" onClick={() => setSocials((prev) => prev.filter((_, j) => j !== i))}
                className="col-span-1 flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10.5px] text-slate-500">الروابط التي لا تبدأ بـ https:// تُرفض عند الحفظ.</p>
      </section>

      {message ? (
        <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </p>
      ) : null}
      {error ? (
        <p className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] font-bold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      ) : null}

      <button type="button" onClick={() => void save()} disabled={busy === 'save'}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-[12.5px] font-black text-white disabled:opacity-60">
        {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        حفظ جهات الاتصال
      </button>
    </div>
  );
};
