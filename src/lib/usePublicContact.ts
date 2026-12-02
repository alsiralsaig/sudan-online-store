import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { SANAD_PHONES, SANAD_EMAILS, SANAD_SOCIALS, type ContactPhone, type ContactEmail, type SocialChannel } from './contact.ts';

/**
 * جهات الاتصال المعروضة للجمهور.
 * ---------------------------------------------------------------------------
 * تقرأ ما يحفظه المالك في لوحة الإدارة (`/api/platform/contact`)، وتسقط إلى
 * القيم المنشورة في `contact.ts` إن لم يُحفظ شيء أو تعذّر الجلب. فالسلوك
 * الافتراضي لا يتغيّر، وما يُحفظ يُطبَّق على كل الشاشات فوراً بلا نشر.
 */
export function usePublicContact(): {
  phones: ContactPhone[];
  emails: ContactEmail[];
  socials: SocialChannel[];
  loading: boolean;
} {
  const [phones, setPhones] = useState<ContactPhone[]>(SANAD_PHONES);
  const [emails, setEmails] = useState<ContactEmail[]>(SANAD_EMAILS);
  const [socials, setSocials] = useState<SocialChannel[]>(SANAD_SOCIALS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .getPlatformContact()
      .then((res) => {
        if (cancelled) return;
        if (res.phones?.length) setPhones(res.phones);
        if (res.emails?.length) setEmails(res.emails);
        if (res.socials?.length) setSocials(res.socials as SocialChannel[]);
      })
      .catch(() => {
        /* الافتراضي المنشور يبقى */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { phones, emails, socials, loading };
}
