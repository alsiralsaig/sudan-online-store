import React, { useEffect, useState } from 'react';
import { Share2, Save, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ContactEditor, type ContactDraft } from '../Common/ContactEditor.tsx';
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
  /* نبدأ بالمنشور في الكود، ويحلّ محله ما هو محفوظ في قاعدة البيانات */
  const [draft, setDraft] = useState<ContactDraft>({
    phones: SANAD_PHONES.map(fromPhone),
    emails: SANAD_EMAILS.map((e) => ({ ...e })),
    socials: SANAD_SOCIALS.map(fromSocial),
  });
  const [busy, setBusy] = useState<'load' | 'save' | null>('load');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savedOnce, setSavedOnce] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res: any = await api.getPlatformContact();
        /* ما حُفظ سابقاً يحلّ محلّ الافتراضي؛ وما لم يُحفظ يبقى ظاهراً */
        setDraft((prev) => ({
          phones: res.phones?.length ? res.phones : prev.phones,
          emails: res.emails?.length ? res.emails : prev.emails,
          socials: res.socials?.length ? res.socials : prev.socials,
        }));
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
      const res: any = await api.savePlatformContact(draft);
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

      <ContactEditor value={draft} onChange={setDraft} platformHint />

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
