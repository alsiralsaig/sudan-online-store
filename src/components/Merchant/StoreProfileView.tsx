import React, { useEffect, useMemo, useState } from 'react';
import { Phone, MessageCircle, Save, AlertCircle, CheckCircle, Store, MapPin, User } from 'lucide-react';
import type { Tenant } from '../../types/index.ts';
import { api } from '../../lib/api.ts';
import { normalizeSudanPhone, formatSudanPhone, toWhatsAppDigits } from '../../lib/sudanPhone.ts';
import { ContactEditor, type ContactDraft } from '../Common/ContactEditor.tsx';

/**
 * «بيانات المتجر والتواصل» — صاحب المتجر يغيّر رقم هاتفه بنفسه.
 * ---------------------------------------------------------------------------
 * المشكلة: الرقم يُسجَّل عند إنشاء المتجر، ولا شاشة لتغييره، فالتاجر الذي
 * يغيّر شريحته يبقى برقم ميت: لا تصله إشعارات التحويل ولا يتصل به أحد.
 *
 * القواعد:
 *   • الرقم يُقبل بأي صيغة (0912… · 912… · +249…) ويُخزَّن موحّداً.
 *   • لا يُقبل رقم متجر آخر (التحقق في الخادم أيضاً).
 *   • التغيير فوري ويظهر في المتجر وفي إشعارات التحويل.
 */
interface StoreProfileViewProps {
  tenant: Tenant | null;
  onRefresh: () => void;
}

interface FormState {
  phone: string;
  whatsapp: string;
  ownerName: string;
  tradeName: string;
  city: string;
  address: string;
  /* حساب بنكك الذي يحوّل عليه الزبون — يُكتب هنا لا في الكود */
  bankakAccount: string;
  bankakAccountName: string;
  bankakPhone: string;
}

const emptyForm: FormState = {
  phone: '', whatsapp: '', ownerName: '', tradeName: '', city: '', address: '',
  bankakAccount: '', bankakAccountName: '', bankakPhone: '',
};

export const StoreProfileView: React.FC<StoreProfileViewProps> = ({ tenant, onRefresh }) => {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  /*
   * جهات اتصال المتجر: أرقامه وبريده وحساباته. تبدأ فارغة، وإن لم يضف شيئاً
   * تبقى أرقام المنصة معروضة (لا يظهر فراغ). أول ما يضيف رقماً، يُستبدل
   * عرض المنصة بأرقامه هو في تذييل متجره.
   */
  const [contact, setContact] = useState<ContactDraft>({ phones: [], emails: [], socials: [] });
  const [contactLoaded, setContactLoaded] = useState(false);

  useEffect(() => {
    if (!tenant) return;
    setForm({
      phone: formatSudanPhone(tenant.phone || ''),
      whatsapp: formatSudanPhone((tenant.settings as any)?.bankakPhone || tenant.phone || ''),
      ownerName: tenant.ownerName || '',
      tradeName: tenant.tradeName || tenant.name || '',
      city: tenant.city || '',
      address: tenant.address || '',
      bankakAccount: (tenant.settings as any)?.bankakAccount || '',
      bankakAccountName: (tenant.settings as any)?.bankakAccountName || '',
      bankakPhone: formatSudanPhone((tenant.settings as any)?.bankakPhone || ''),
    });
  }, [tenant]);

  useEffect(() => {
    if (!tenant) return;
    const own = (tenant as any).contact;
    setContact({
      phones: Array.isArray(own?.phones) ? own.phones : [],
      emails: Array.isArray(own?.emails) ? own.emails : [],
      socials: Array.isArray(own?.socials) ? own.socials : [],
    });
    setContactLoaded(true);
  }, [tenant]);

  const phoneNormalized = useMemo(() => normalizeSudanPhone(form.phone), [form.phone]);
  const phoneChanged = useMemo(
    () => phoneNormalized !== null && phoneNormalized !== normalizeSudanPhone(tenant?.phone || ''),
    [phoneNormalized, tenant?.phone],
  );

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [k]: e.target.value }));
    setOk(null);
    setError(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (!phoneNormalized) {
      setError('اكتب رقم الهاتف بشكل صحيح: 09XXXXXXXX أو +2499XXXXXXXX.');
      return;
    }
    const wa = form.whatsapp.trim() ? normalizeSudanPhone(form.whatsapp) : '';
    if (form.whatsapp.trim() && !wa) {
      setError('رقم الواتساب غير صحيح — اتركه فارغاً إن كان نفسه رقم الهاتف.');
      return;
    }
    setSaving(true);
    try {
      await api.updateCurrentTenant({
        phone: phoneNormalized,
        ownerName: form.ownerName.trim(),
        tradeName: form.tradeName.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        settings: {
          bankakPhone: form.bankakPhone ? normalizeSudanPhone(form.bankakPhone) || '' : wa || phoneNormalized,
          /*
           * حساب المتجر البنكي — أهم حقل في الشاشة: هو الرقم الذي يحوّل عليه
           * الزبون في الفاتورة. كان يُكتب في الكود (3109844) فيظهر لكل تاجر
           * كأنه حسابه. الآن يكتبه صاحبه، وإن تركه فارغاً يظهر تنبيه لا رقم.
           */
          bankakAccount: form.bankakAccount.replace(/[^0-9]/g, '').slice(0, 24),
          bankakAccountName: form.bankakAccountName.trim().slice(0, 80),
        } as any,
        contact: {
          phones: contact.phones
            .filter((p) => normalizeSudanPhone(p.raw))
            .map((p) => {
              const n = normalizeSudanPhone(p.raw)!;
              return { raw: `249${n}`, display: p.display.trim() || `+249 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`, label: p.label.trim() };
            }),
          emails: contact.emails.filter((e) => /.+@.+\..+/.test(e.address)),
          socials: contact.socials.filter((sc) => sc.url.trim() || sc.handle.trim()),
        },
      } as any);
      setOk(phoneChanged ? 'تم تحديث رقم الهاتف — ستصله عليه إشعارات التحويل والاتصالات.' : 'تم حفظ بيانات المتجر وجهات الاتصال.');
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'تعذّر الحفظ، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-4">
      <div className="flex items-start gap-2">
        <Store className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
        <div>
          <h2 className="text-base font-bold text-slate-900">بيانات المتجر والتواصل</h2>
          <p className="text-[11px] text-slate-500">
            رقم الهاتف يظهر للزبائن وله تُرسل إشعارات التحويل — يمكنك تغييره في أي وقت.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11.5px] font-bold text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{error}</span>
        </div>
      )}
      {ok && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[11.5px] font-bold text-emerald-800">
          <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{ok}</span>
        </div>
      )}

      <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Phone className="w-3.5 h-3.5" /> رقم الهاتف الأساسي
          </label>
          <input
            type="tel"
            inputMode="tel"
            dir="ltr"
            value={form.phone}
            onChange={set('phone')}
            placeholder="0912345678"
            className={`w-full rounded-xl border px-3 py-2 text-left font-mono text-sm ${
              form.phone && !phoneNormalized ? 'border-rose-300 bg-rose-50' : 'border-slate-300'
            }`}
          />
          <p className="text-[10.5px] text-slate-500">
            {form.phone && !phoneNormalized
              ? 'الرقم غير مكتمل — ٩ أرقام بعد الصفر.'
              : `يُحفظ بصيغة: ${phoneNormalized ? `0${phoneNormalized}` : '0912345678'} · يمكن الكتابة بـ +249 أيضاً.`}
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <MessageCircle className="w-3.5 h-3.5" /> رقم الواتساب (إن اختلف)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={form.whatsapp}
              onChange={set('whatsapp')}
              placeholder="اتركه فارغاً إن كان نفسه رقم الهاتف"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-left font-mono text-sm"
            />
            {toWhatsAppDigits(form.whatsapp || form.phone) && (
              <a
                href={`https://wa.me/${toWhatsAppDigits(form.whatsapp || form.phone)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800"
              >
                تجربة الرقم
              </a>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <User className="w-3.5 h-3.5" /> اسم صاحب المتجر
            </label>
            <input
              type="text"
              value={form.ownerName}
              onChange={set('ownerName')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">اسم المتجر التجاري</label>
            <input
              type="text"
              value={form.tradeName}
              onChange={set('tradeName')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <MapPin className="w-3.5 h-3.5" /> المدينة
            </label>
            <input
              type="text"
              value={form.city}
              onChange={set('city')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">العنوان</label>
            <input
              type="text"
              value={form.address}
              onChange={set('address')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* ---------------- حساب بنكك / التحويل ---------------- */}
        <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
          <h3 className="text-xs font-black text-rose-900">حساب التحويل الذي يدفع عليه الزبون (بنكك)</h3>
          <p className="text-[10.5px] leading-relaxed text-rose-800">
            هذا الرقم يظهر في نافذة الدفع على الكاشير وأسفل فاتورة الزبون. إن تركته فارغاً
            سيظهر تنبيه «لا يوجد رقم حساب» بدل رقم لا يخصّك.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-rose-900">رقم حساب بنكك</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={form.bankakAccount}
                onChange={set('bankakAccount')}
                placeholder="مثال: 1234567"
                className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-left font-mono text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-rose-900">اسم صاحب الحساب</label>
              <input
                type="text"
                value={form.bankakAccountName}
                onChange={set('bankakAccountName')}
                placeholder="الاسم كما هو في بنكك"
                className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-bold text-rose-900">رقم التحويل/الواتساب لاستلام الإشعارات (اختياري)</label>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={form.bankakPhone}
                onChange={set('bankakPhone')}
                placeholder="اتركه فارغاً لاستخدام رقم المتجر"
                className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-left font-mono text-sm"
              />
            </div>
          </div>
          {form.bankakAccount && (
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, bankakAccount: '' }))}
              className="text-[10.5px] font-bold text-rose-700 underline"
            >
              حذف الرقم (لن يظهر أي رقم للزبون)
            </button>
          )}
          {!form.bankakAccount && (
            <p className="rounded-lg bg-white px-2 py-1.5 text-[10.5px] font-bold text-amber-800">
              ⚠ لا يوجد رقم حساب — الزبون لن يتمكن من التحويل حتى تكتبه هنا.
            </p>
          )}
        </div>

        <div className="border-t border-slate-200 pt-3">
          <div className="mb-2">
            <h3 className="text-xs font-black text-slate-800">أرقام التواصل والشبكات الظاهرة في متجرك</h3>
            <p className="text-[10.5px] text-slate-500">
              ما تكتبه هنا يظهر أسفل متجرك بدل أرقام المنصة العامة. اتركه فارغاً لتبقى أرقام المنصة.
            </p>
          </div>
          {contactLoaded && <ContactEditor value={contact} onChange={setContact} />}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
        >
          <Save className="w-4 h-4" /> {saving ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}
        </button>
      </form>

      {phoneChanged && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
          ستغيّر رقم المتجر من <strong className="font-mono">{formatSudanPhone(tenant?.phone || '')}</strong> إلى{' '}
          <strong className="font-mono">{form.phone}</strong>. لا يحتاج التغيير موافقة الإدارة، ويُسجَّل في سجل التدقيق.
        </div>
      )}
    </div>
  );
};
