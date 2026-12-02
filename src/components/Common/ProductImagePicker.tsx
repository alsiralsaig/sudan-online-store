import React from 'react';
import { Loader2, ImagePlus, X, Camera } from 'lucide-react';
import { uploadProductImage } from '../../lib/uploadProductMedia.ts';
import { LiveCameraSheet } from './LiveCameraSheet.tsx';

export const MAX_PRODUCT_IMAGES = 4;

interface Props {
  /** الصورة الأساسية */
  primary: string;
  /** الصور الإضافية (حتى 3) */
  extras: string[];
  onPrimaryChange: (url: string) => void;
  onExtrasChange: (urls: string[]) => void;
  /** «الاستوديو» يفتح المعرض، و«تصوير» يفتح الكاميرا مباشرة */
  onError?: (message: string | null) => void;
}

/**
 * معرض صور الصنف: صورة أساسية + حتى 3 صور إضافية.
 * ---------------------------------------------------------------------------
 * المبرر من ملاحظة المستخدم: «المنصة تشمل أنواع أصناف مختلفة مش أحذية فقط»
 * — فالمعرض محايد: يعمل لحذاء (زوايا من فوق/جانب)، لتلفون (الوجه/الخلف/العلبة)،
 * ولكيس أرز أو كرتونة (العبوة/الملصق/الباركود). الصورة الأولى تبقى هي الظاهرة
 * في البطاقات، والبقية تظهر في صفحة الصنف للمتسوق.
 */
export const ProductImagePicker: React.FC<Props> = ({
  primary,
  extras,
  onPrimaryChange,
  onExtrasChange,
  onError,
}) => {
  const [busy, setBusy] = React.useState(false);
  /* الكاميرا المباشرة: زر «تصوير» كان input capture، وهو على أندرويد وكروم
     يفتح الاستوديو في كثير من الأجهزة بدل الكاميرا — فيظن المستخدم أن
     التصوير غير موجود. الآن نفتح كاميرا حقيقية داخل التطبيق. */
  const [cameraTarget, setCameraTarget] = React.useState<null | 'primary' | 'extra'>(null);

  const pick = async (file: File | null, asPrimary: boolean) => {
    if (!file) return;
    onError?.(null);
    setBusy(true);
    try {
      const url = await uploadProductImage(file);
      if (asPrimary) {
        /* الصورة الجديدة أساسية، والقديمة تنزل ضمن الإضافية إن كان هناك مكان */
        const next = primary && extras.length < MAX_PRODUCT_IMAGES - 1 ? [primary, ...extras] : extras;
        onPrimaryChange(url);
        onExtrasChange(next.slice(0, MAX_PRODUCT_IMAGES - 1));
      } else {
        if (extras.length >= MAX_PRODUCT_IMAGES - 1) return;
        onExtrasChange([...extras, url].slice(0, MAX_PRODUCT_IMAGES - 1));
      }
    } catch (err: any) {
      onError?.(err?.message || 'تعذر رفع الصورة');
    } finally {
      setBusy(false);
    }
  };

  const slots = MAX_PRODUCT_IMAGES - 1 - extras.length;

  return (
    <div className="space-y-2">
      {/* الصورة الأساسية */}
      <div className="flex items-start gap-2">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-slate-100">
          {primary ? (
            <img src={primary} alt="الصورة الأساسية" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : busy ? (
            <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-emerald-600" /></div>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-400">الأساسية</div>
          )}
          {primary && (
            <button
              type="button"
              onClick={() => onPrimaryChange('')}
              title="حذف الصورة الأساسية"
              className="absolute top-0.5 left-0.5 rounded bg-rose-600/90 p-0.5 text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <label className="flex min-h-[3rem] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50 px-1 py-1.5">
            <ImagePlus className="h-4 w-4 text-emerald-700" />
            <span className="text-[10.5px] font-bold text-emerald-900">استوديو</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { void pick(e.target.files?.[0] || null, !primary); e.target.value = ''; }}
            />
          </label>
          <button
            type="button"
            onClick={() => setCameraTarget(primary ? 'extra' : 'primary')}
            className="flex min-h-[3rem] flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-400 bg-slate-50 px-1 py-1.5"
          >
            <Camera className="h-4 w-4 text-slate-700" />
            <span className="text-[10.5px] font-bold text-slate-800">تصوير</span>
          </button>
        </div>
      </div>

      {/* الصور الإضافية */}
      <div className="grid grid-cols-3 gap-1.5">
        {extras.map((url, i) => (
          <div key={`${url}-${i}`} className="relative aspect-square overflow-hidden rounded-lg border border-slate-300 bg-slate-100">
            <img src={url} alt={`صورة ${i + 2}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onExtrasChange(extras.filter((_, idx) => idx !== i))}
              title="حذف الصورة"
              className="absolute top-0.5 left-0.5 rounded bg-rose-600/90 p-0.5 text-white"
            >
              <X className="h-3 w-3" />
            </button>
            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">{i + 2}</span>
          </div>
        ))}
        {Array.from({ length: slots }).map((_, i) => (
          <label
            key={`slot-${i}`}
            className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            <span className="text-[9.5px] font-bold">صورة {extras.length + i + 2}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { void pick(e.target.files?.[0] || null, false); e.target.value = ''; }}
            />
          </label>
        ))}
      </div>
      <p className="text-[10px] text-slate-500">
        حتى {MAX_PRODUCT_IMAGES} صور: الأولى تظهر في البطاقات، والبقية في صفحة الصنف بالمحل.
      </p>

      {cameraTarget && (
        <LiveCameraSheet
          title={cameraTarget === 'primary' ? 'تصوير الصورة الأساسية' : 'تصوير صورة إضافية'}
          onClose={() => setCameraTarget(null)}
          onCapture={(file) => {
            const asPrimary = cameraTarget === 'primary';
            setCameraTarget(null);
            void pick(file, asPrimary);
          }}
        />
      )}
    </div>
  );
};
