import React, { useEffect, useState } from 'react';
import { Send, Loader2, CheckCircle2, AlertCircle, Copy, RefreshCw, Bot, Phone } from 'lucide-react';
import { api } from '../../lib/api.ts';

/**
 * ربط قناة تلجرام — الشاشة التي يستخدمها المالك بدل سطر الأوامر.
 * ---------------------------------------------------------------------------
 * لماذا تلجرام: إنشاء بوت عبر @BotFather مجاني تماماً، بلا فيزا ولا اشتراك
 * ولا تحقق تجاري، ولا تكلفة على أي رسالة. وهذا مهم في السودان حيث لا
 * تتوفر بطاقات الدفع للبوابات المدفوعة.
 *
 * الخطوات الثلاث هنا كافية ومرئية:
 *   1) أنشئ بوتاً عند @BotFather وخذ التوكن.
 *   2) أرسل /start للبوت ثم اضغط «اكتشف المحادثات» لنجلب chat id.
 *   3) اضغط «إرسال رسالة تجريبية» — لو وصلت، التنبيهات صارت عندك على الجوال.
 */
export const TelegramSettingsView: React.FC = () => {
  const [status, setStatus] = useState<{ configured: boolean; chats: number; kinds: string[] } | null>(null);
  const [chats, setChats] = useState<{ id: string; name: string; username?: string }[]>([]);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState<'load' | 'discover' | 'test' | 'photo' | null>('load');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  /* نتيجة فحص التوكن من تلجرام (getMe) — تُملأ بعد اختبار الصورة */
  const [token, setToken] = useState<{ valid: boolean; botUsername?: string; error?: string; remedy?: string } | null>(null);

  const loadStatus = async () => {
    try {
      const res = await api.getTelegramStatus();
      setStatus(res);
    } catch (e) {
      setError((e as Error).message || 'تعذّر قراءة حالة تلجرام.');
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => { void loadStatus(); }, []);

  const discover = async () => {
    setBusy('discover');
    setError('');
    setMessage('');
    try {
      const res = await api.discoverTelegramChats();
      setChats(res.chats || []);
      setHint(res.hint || '');
      if (!res.ok) setError(res.hint || 'تليجرام رفض الطلب.');
    } catch (e) {
      setError((e as Error).message || 'فشل الاتصال بتليجرام.');
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    setError('');
    setMessage('');
    try {
      const res = await api.testTelegram();
      if (res.success) setMessage('وصلت الرسالة التجريبية ✅ — التنبيهات ستصلك على تلجرام من الآن.');
      else setError((res as any).message || `لم تُرسل الرسالة (${(res as any).skipped || 'سبب غير معروف'}).`);
      await loadStatus();
    } catch (e) {
      setError((e as Error).message || 'تعذّر إرسال الرسالة التجريبية.');
    } finally {
      setBusy(null);
    }
  };

  /**
   * اختبار الإرفاق: يرسل صورة صغيرة حقيقية إلى تلجرام.
   * الرسالة النصية وحدها لا تكفي — إشعارات تحويل العملاء تصل **كصورة**،
   * ولو انكسر مسار sendPhoto لا يظهر ذلك إلا عند أول تحويل حقيقي.
   */
  const testPhoto = async () => {
    setBusy('photo');
    setError('');
    setMessage('');
    try {
      /* صورة 1×1 بكسل — أصغر ما يمكن، الهدف إثبات مسار الإرفاق فقط */
      const dot =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
      const res = await api.testTelegramPhoto(dot);
      const t = (res as any).token;
      if (t) setToken(t);
      if (res.success) setMessage('وصلت الصورة التجريبية ✅ — إشعارات التحويل ستصل مرفقة كصورة.');
      else setError((res as any).message || `لم تُرسل الصورة (${(res as any).skipped || 'سبب غير معروف'}).`);
    } catch (e) {
      setError((e as Error).message || 'تعذّر إرسال الصورة التجريبية.');
    } finally {
      setBusy(null);
    }
  };

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setMessage('تم النسخ.');
    setTimeout(() => setMessage(''), 1500);
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/*
        تشخيص صريح لحالة التوكن — يظهر بعد أي اختبار.
        الفائدة: بعد /revoke يبقى كل إرسال فاشلاً برسالة عامة؛ هذا السطر
        يقول للمالك «التوكن مُلغى، ضع الجديد» بدل تخمين السبب.
      */}
      {token && (
        <div
          className={`rounded-xl border p-3 text-[11.5px] font-bold ${
            token.valid
              ? 'border-emerald-300 bg-white text-emerald-800'
              : 'border-rose-300 bg-rose-50 text-rose-800'
          }`}
        >
          {token.valid ? (
            <>✓ التوكن صالح — البوت: @{token.botUsername || '—'}</>
          ) : (
            <>
              ✕ {token.error || 'التوكن غير صالح'} 
              {token.remedy ? <p className="mt-1 font-normal leading-relaxed">{token.remedy}</p> : null}
            </>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex items-center gap-2">
          <Send className="h-5 w-5 text-emerald-700" />
          <h3 className="text-sm font-black text-emerald-900">تنبيهات تلجرام (القناة المعتمدة)</h3>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-emerald-900/80">
          كل تنبيه — بيع، مخزون منخفض، فاتورة، طلب جديد، حركة سعر — يصلك على تلجرام مجاناً.
          إشعارات المتصفح أُلغيت ولم يبقَ منها شيء، والإشعارات داخل التطبيق تبقى في الجرس.
        </p>
        {status && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className={`rounded-full px-2 py-0.5 ${status.configured ? 'bg-emerald-700 text-white' : 'bg-rose-600 text-white'}`}>
              {status.configured ? 'مربوط' : 'غير مربوط'}
            </span>
            <span className="text-emerald-900/70">محادثات: {status.chats}</span>
            <span className="text-emerald-900/70">الأنواع: {status.kinds.join('، ') || '—'}</span>
            <button type="button" onClick={() => { setBusy('load'); void loadStatus(); }} className="ms-auto flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-emerald-800">
              <RefreshCw className={`h-3 w-3 ${busy === 'load' ? 'animate-spin' : ''}`} /> تحديث
            </button>
          </div>
        )}
      </div>

      {/* الخطوات */}
      <ol className="space-y-2 text-[12px] leading-relaxed text-slate-700">
        <li className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="flex items-center gap-1"><Bot className="h-4 w-4 text-sky-600" /> 1) أنشئ بوتاً</b>
          <p className="mt-1 text-slate-600">
            افتح <b>@BotFather</b> في تلجرام ⟹ <code className="rounded bg-slate-100 px-1">/newbot</code> ⟹ اختر اسماً ⟹
            انسخ <b>التوكن</b> وضعه في إعدادات الخادم باسم <code className="rounded bg-slate-100 px-1">TELEGRAM_BOT_TOKEN</code>.
          </p>
        </li>
        <li className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="flex items-center gap-1"><Phone className="h-4 w-4 text-emerald-600" /> 2) أرسل /start للبوت</b>
          <p className="mt-1 text-slate-600">ثم اضغط «اكتشف المحادثات» — نجلب الـ chat id ونضعه في <code className="rounded bg-slate-100 px-1">TELEGRAM_CHAT_IDS</code>.</p>
          <button
            type="button"
            onClick={() => void discover()}
            disabled={busy === 'discover'}
            className="mt-2 flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-60"
          >
            {busy === 'discover' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            اكتشف المحادثات
          </button>
          {!!chats.length && (
            <div className="mt-2 space-y-1">
              {chats.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-[11px]">
                  <span className="min-w-0 truncate">{c.name} {c.username ? `(@${c.username})` : ''}</span>
                  <button type="button" onClick={() => copy(c.id)} className="flex shrink-0 items-center gap-1 font-mono text-emerald-700">
                    <Copy className="h-3 w-3" /> {c.id}
                  </button>
                </div>
              ))}
            </div>
          )}
          {hint ? <p className="mt-1 text-[11px] text-slate-500">{hint}</p> : null}
        </li>
        <li className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="flex items-center gap-1"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> 3) جرّب الآن</b>
          <p className="mt-1 text-slate-600">رسالة تجريبية حقيقية — لو وصلت، الربط مكتمل.</p>
          <button
            type="button"
            onClick={() => void test()}
            disabled={busy === 'test'}
            className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-60"
          >
            {busy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            إرسال رسالة تجريبية
          </button>

          {/*
            اختبار منفصل للإرفاق: رسالة نصية ناجحة لا تعني أن الصور تصل —
            وإشعارات تحويل العملاء تصل **مرفقة كصورة** لا كنص رابط.
          */}
          <button
            type="button"
            onClick={() => void testPhoto()}
            disabled={busy === 'photo'}
            className="mt-2 flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-60"
          >
            {busy === 'photo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            اختبار إرسال صورة (كإشعار التحويل)
          </button>
        </li>
      </ol>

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

      <div className="security-note rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
        <b>ملاحظة أمنية:</b> لا تضع التوكن في الكود ولا في المحادثات — مكانه الوحيد متغيّرات بيئة الخادم.
      </div>
    </div>
  );
};
