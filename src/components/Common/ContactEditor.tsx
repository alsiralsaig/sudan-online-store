import React from 'react';
import { Phone, Mail, Share2, Plus, Trash2, Wand2 } from 'lucide-react';
import { normalizeSudanPhone } from '../../lib/sudanPhone.ts';

/**
 * محرّر جهات الاتصال (أرقام · بريد · شبكات).
 * ---------------------------------------------------------------------------
 * كان مستخدَماً في لوحة الإدارة فقط. صار مكوّناً مشتركاً ليستخدمه **صاحب
 * المتجر** أيضاً: الأرقام التي تظهر أسفل متجره كانت أرقام مالك المنصة، ولا
 * خيار لتغييرها. الآن كل متجر يكتب أرقامه وبريده وحساباته بنفسه.
 */
export interface ContactPhone { raw: string; display: string; label: string }
export interface ContactEmail { address: string; label: string }
export interface ContactSocial { key: string; name: string; handle: string; url: string; accent: string; badge: string }
export interface ContactDraft {
  phones: ContactPhone[];
  emails: ContactEmail[];
  socials: ContactSocial[];
}

interface Props {
  value: ContactDraft;
  onChange: (next: ContactDraft) => void;
  /** يظهر في لوحة الإدارة: تحذير أن هذه أرقام المنصة العامة */
  platformHint?: boolean;
}

const input =
  'w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[12px] focus:border-emerald-500 focus:outline-none';

/* بناء رابط الشبكة من الاسم + المعرّف — حتى لا يُطلب من التاجر رابط كامل */
const buildSocialUrl = (name: string, handle: string): string => {
  const slug = handle.trim().replace(/^@/, '');
  if (!slug) return '';
  const n = name.toLowerCase();
  if (n.includes('تيك') || n.includes('tiktok')) return `https://www.tiktok.com/@${slug}`;
  if (n.includes('انست') || n.includes('insta')) return `https://www.instagram.com/${slug}`;
  if (n.includes('فيسبوك') || n.includes('face')) return `https://www.facebook.com/${slug}`;
  if (n.includes('يوتيوب') || n.includes('youtu')) return `https://www.youtube.com/@${slug}`;
  if (n.includes('تلجرام') || n.includes('teleg')) return `https://t.me/${slug}`;
  if (n.includes('سناب') || n.includes('snap')) return `https://www.snapchat.com/add/${slug}`;
  if (n.includes('اكس') || n.includes('x') || n.includes('تويتر') || n.includes('twitter')) return `https://x.com/${slug}`;
  return '';
};

export const ContactEditor: React.FC<Props> = ({ value, onChange, platformHint = false }) => {
  const setPhones = (fn: (p: ContactPhone[]) => ContactPhone[]) => onChange({ ...value, phones: fn(value.phones) });
  const setEmails = (fn: (p: ContactEmail[]) => ContactEmail[]) => onChange({ ...value, emails: fn(value.emails) });
  const setSocials = (fn: (p: ContactSocial[]) => ContactSocial[]) => onChange({ ...value, socials: fn(value.socials) });

  return (
    <div className="space-y-3">
      {/* ---------------- الهواتف ---------------- */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-[12.5px] font-black text-slate-800">
            <Phone className="h-4 w-4 text-emerald-600" /> أرقام الهاتف
          </h4>
          <button
            type="button"
            onClick={() => setPhones((p) => [...p, { raw: '', display: '', label: '' }])}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-bold text-white"
          >
            <Plus className="h-3 w-3" /> إضافة
          </button>
        </div>
        <div className="space-y-2">
          {value.phones.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[10.5px] font-bold text-amber-900">
              لا أرقام — أضف رقمك ليظهر للزبائن.
            </p>
          )}
          {value.phones.map((p, i) => {
            const ok = !p.raw || normalizeSudanPhone(p.raw) !== null;
            return (
              <div key={i} className="rounded-xl border border-slate-200 p-2 space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    className={`${input} ${ok ? '' : 'border-rose-300 bg-rose-50'}`}
                    dir="ltr"
                    inputMode="tel"
                    value={p.raw}
                    placeholder="0912345678"
                    onChange={(e) => setPhones((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, raw: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    onClick={() => setPhones((prev) => prev.filter((_, j) => j !== i))}
                    className="shrink-0 rounded-lg px-2 text-rose-600 hover:bg-rose-50"
                    aria-label="حذف الرقم"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    className={input}
                    value={p.label}
                    placeholder="التسمية (الخط الرئيسي)"
                    onChange={(e) => setPhones((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  />
                  <input
                    className={`${input} font-mono`}
                    dir="ltr"
                    value={p.display}
                    placeholder="+249 91 234 5678"
                    onChange={(e) => setPhones((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, display: e.target.value } : x)))}
                  />
                </div>
                {!ok && <p className="text-[10px] font-bold text-rose-700">رقم غير مكتمل — ٩ أرقام بعد الصفر.</p>}
              </div>
            );
          })}
        </div>
        <p className="mt-1.5 text-[10px] text-slate-500">
          اكتب الرقم بأي صيغة (0912… · +249… · 912…) — يُوحَّد تلقائياً. خانة العرض اختيارية وتُملأ تلقائياً.
        </p>
      </section>

      {/* ---------------- البريد ---------------- */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-[12.5px] font-black text-slate-800">
            <Mail className="h-4 w-4 text-sky-600" /> البريد الإلكتروني
          </h4>
          <button
            type="button"
            onClick={() => setEmails((p) => [...p, { address: '', label: '' }])}
            className="flex items-center gap-1 rounded-lg bg-sky-600 px-2 py-1 text-[10.5px] font-bold text-white"
          >
            <Plus className="h-3 w-3" /> إضافة
          </button>
        </div>
        <div className="space-y-1.5">
          {value.emails.map((e, i) => (
            <div key={i} className="flex gap-1.5">
              <input
                className={`${input} font-mono`}
                dir="ltr"
                value={e.address}
                placeholder="name@example.com"
                onChange={(ev) => setEmails((prev) =>
                  prev.map((x, j) => (j === i ? { ...x, address: ev.target.value } : x)))}
              />
              <input
                className={`${input} max-w-[38%]`}
                value={e.label}
                placeholder="التسمية"
                onChange={(ev) => setEmails((prev) =>
                  prev.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)))}
              />
              <button
                type="button"
                onClick={() => setEmails((prev) => prev.filter((_, j) => j !== i))}
                className="shrink-0 rounded-lg px-2 text-rose-600 hover:bg-rose-50"
                aria-label="حذف البريد"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- الشبكات ---------------- */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-[12.5px] font-black text-slate-800">
            <Share2 className="h-4 w-4 text-fuchsia-600" /> حسابات التواصل
          </h4>
          <button
            type="button"
            onClick={() => setSocials((p) => [...p, { key: '', name: '', handle: '', url: '', accent: 'text-slate-600', badge: '' }])}
            className="flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] font-bold text-white"
          >
            <Plus className="h-3 w-3" /> إضافة
          </button>
        </div>
        <div className="space-y-1.5">
          {value.socials.map((sc, i) => {
            const auto = buildSocialUrl(sc.name, sc.handle);
            return (
              <div key={i} className="rounded-xl border border-slate-200 p-2 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    className={input}
                    value={sc.name}
                    placeholder="تيك توك · انستقرام · فيسبوك"
                    onChange={(e) => setSocials((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  />
                  <input
                    className={`${input} font-mono`}
                    dir="ltr"
                    value={sc.handle}
                    placeholder="@username"
                    onChange={(e) => setSocials((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, handle: e.target.value } : x)))}
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    className={`${input} font-mono`}
                    dir="ltr"
                    value={sc.url}
                    placeholder="رابط الحساب (يُبنى تلقائياً من المعرّف)"
                    onChange={(e) => setSocials((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                  />
                  {auto && sc.url !== auto && (
                    <button
                      type="button"
                      onClick={() => setSocials((prev) =>
                        prev.map((x, j) => (j === i ? { ...x, url: auto } : x)))}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-2 text-[10px] font-bold text-slate-700"
                      title={auto}
                    >
                      <Wand2 className="h-3 w-3" /> تلقائي
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSocials((prev) => prev.filter((_, j) => j !== i))}
                    className="shrink-0 rounded-lg px-2 text-rose-600 hover:bg-rose-50"
                    aria-label="حذف الحساب"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-1.5 text-[10px] text-slate-500">
          اكتب اسم الشبكة والمعرّف (@name) فقط — يُبنى الرابط تلقائياً. الروابط الخارجية تحتاج https://.
        </p>
      </section>

      {platformHint && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[10.5px] text-sky-900">
          هذه هي جهات الاتصال العامة للمنصة — ما تُدخله يظهر أسفل كل متجر لم يضبط أرقامه بنفسه.
        </p>
      )}
    </div>
  );
};
