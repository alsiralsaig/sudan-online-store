import { useEffect, useState } from 'react';
import { analyticsConsent, setAnalyticsConsent, setClientAnalyticsActive, trackContact } from '../../lib/analytics';

export function AnalyticsConsent() {
  const [expanded, setExpanded] = useState(() => analyticsConsent() === null);
  const [consent, setConsent] = useState(analyticsConsent);
  useEffect(() => {
    setClientAnalyticsActive(true);
    const contact = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (/^tel:/i.test(href)) trackContact('phone');
      else if (/^https:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)(\/|$)/i.test(href)) trackContact('whatsapp');
    };
    document.addEventListener('click', contact, true);
    return () => { setClientAnalyticsActive(false); document.removeEventListener('click', contact, true); };
  }, []);
  const choose = (accept: boolean) => {
    setAnalyticsConsent(accept);
    setConsent(analyticsConsent());
    setExpanded(false);
  };
  return <section dir="rtl" aria-label="خصوصية التحليلات" className="bg-white text-slate-900 border-b border-slate-200 p-3 text-sm">
    <button type="button" onClick={() => setExpanded(!expanded)} className="underline font-bold">خصوصية التحليلات</button>
    {expanded && <div className="mx-auto max-w-2xl space-y-3 mt-2">
      <p>بموافقتك نستخدم PostHog لإحصاءات الجهاز والمتصفح والموقع الجغرافي التقريبي، والزيارات المتكررة ومشاهدة المنتجات وضغط التواصل. نحتفظ بمعرّف عشوائي في متصفحك، ولا نرسل اسمك أو هاتفك أو محتوى رسائلك أو روابط الصفحات، ولا نسجل الجلسات. يستقبل مزوّد التحليلات عنوان IP لمعالجة الموقع التقريبي.</p>
      <p>الرفض لا يؤثر على المتجر. يمكنك تغيير القرار أو سحب الموافقة هنا في أي وقت. سحب الموافقة يوقف الجمع القادم ويحذف معرّف التحليلات المحلي، ولا يحذف الأحداث السابقة تلقائياً.</p>
      <p>اختيارك: {consent === 'accepted' ? 'موافق' : consent === 'rejected' ? 'رافض' : 'لم تختر بعد'}</p>
      <div className="flex gap-3"><button type="button" onClick={() => choose(true)} className="border rounded px-4 py-2">قبول التحليلات</button><button type="button" onClick={() => choose(false)} className="border rounded px-4 py-2">{consent === 'accepted' ? 'سحب الموافقة' : 'رفض'}</button></div>
    </div>}
  </section>;
}
