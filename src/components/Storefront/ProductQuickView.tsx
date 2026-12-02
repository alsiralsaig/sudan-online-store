import React from 'react';
import { X, Plus, ShoppingCart, Package, Tag, Ruler, Share2, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Product } from '../../types/index.ts';
import { PriceWithDiscount } from '../Common/PriceWithDiscount.tsx';
import { StarRating } from '../Common/StarRating.tsx';
import { api } from '../../lib/api.ts';

interface Props {
  product: Product;
  onClose: () => void;
  onAdd: (p: Product) => void;
  /** الخيار المختار (مقاس/لون) — يُمرَّر للسلة إن وُجد */
  onAddWithVariant?: (p: Product, variant: string) => void;
}

/**
 * صفحة الصنف للمتسوق — كما في المتاجر الكبيرة (شي إن وغيرها)، لكن محايدة
 * لنوع الصنف: حذاء، تلفون، كيس أرز، كرتونة مياه، مواد تموينية…
 * تُظهر: معرض الصور (حتى 4)، الاسم، السعر، الوصف، العبوة، والمقاسات
 * الاختيارية (تظهر فقط إذا كان للصنف مقاسات).
 */
export const ProductQuickView: React.FC<Props> = ({ product, onClose, onAdd, onAddWithVariant }) => {
  const gallery = React.useMemo(
    () => [product.imageUrl, ...(product.imageUrls || [])].filter(Boolean) as string[],
    [product.imageUrl, product.imageUrls]
  );
  const [index, setIndex] = React.useState(0);
  const [variant, setVariant] = React.useState<string>('');
  /* التقييمات: تُجلب من الخادم، ويمكن للمتسوّق إضافة تقييمه في الحال */
  const [summary, setSummary] = React.useState<{ average: number; count: number }>({ average: 0, count: 0 });
  const [myStars, setMyStars] = React.useState(0);
  const [sent, setSent] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    api
      .getProductReviews(product.id)
      .then((res) => { if (!cancelled) setSummary(res.summary || { average: 0, count: 0 }); })
      .catch(() => { /* بلا تقييمات حتى الآن */ });
    return () => { cancelled = true; };
  }, [product.id]);

  const submitRating = async (stars: number) => {
    setMyStars(stars);
    try {
      await api.addProductReview(product.id, { rating: stars, customerName: 'متسوّق' });
      const res = await api.getProductReviews(product.id);
      setSummary(res.summary || summary);
      setSent(true);
    } catch { /* لا نمنع المتسوّق من المتابعة */ }
  };
  const [added, setAdded] = React.useState(false);
  const active = gallery[index];

  const add = () => {
    if (variant && onAddWithVariant) onAddWithVariant(product, variant);
    else onAdd(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto overflow-x-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative">
          {/* المعرض */}
          <div className="relative aspect-[4/3] w-full bg-slate-100">
            {active ? (
              <img src={active} alt={product.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
                <Package className="h-8 w-8" />
                <span className="text-xs font-bold">لا توجد صورة</span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="absolute left-2 top-2 rounded-full bg-white/90 p-1.5 text-slate-700 shadow"
            >
              <X className="h-4 w-4" />
            </button>
            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="السابق"
                  onClick={() => setIndex((i) => (i - 1 + gallery.length) % gallery.length)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1.5 text-slate-700 shadow"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="التالي"
                  onClick={() => setIndex((i) => (i + 1) % gallery.length)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1.5 text-slate-700 shadow"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto p-2">
              {gallery.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${i === index ? 'border-emerald-600' : 'border-slate-200'}`}
                >
                  <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 p-3 sm:p-4">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Tag className="h-3 w-3" />
              <span>{product.category || 'عام'}</span>
              {product.unit && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-600">{product.unit}</span>}
            </div>
            <h3 className="mt-1 text-base font-black leading-snug text-slate-900">{product.name}</h3>
            <PriceWithDiscount price={product.sellingPriceSdg} compareAt={product.compareAtPriceSdg} size="lg" className="mt-1" />
            <StarRating rating={summary} size="sm" className="mt-1" />
          </div>

          {product.packaging && (
            <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-[12px] text-amber-900">
              <Package className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span><b>العبوة:</b> {product.packaging}</span>
            </div>
          )}

          {product.description && (
            <p className="whitespace-pre-line rounded-lg bg-slate-50 p-2 text-[12.5px] leading-relaxed text-slate-700">
              {product.description}
            </p>
          )}

          {product.variants && product.variants.length > 0 && (
            <div>
              <div className="mb-1 flex items-center gap-1 text-[12px] font-bold text-slate-700">
                <Ruler className="h-3.5 w-3.5" /> اختر المقاس/الخيار
              </div>
              <div className="flex flex-wrap gap-1.5">
                {product.variants.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariant(variant === v ? '' : v)}
                    className={`rounded-lg border px-2.5 py-1 text-[12px] font-bold ${
                      variant === v ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.productionDate || product.expiryDate ? (
            <p className="text-[11px] text-slate-500">
              {product.productionDate ? `الإنتاج: ${product.productionDate}` : ''}
              {product.productionDate && product.expiryDate ? ' · ' : ''}
              {product.expiryDate ? `الانتهاء: ${product.expiryDate}` : ''}
            </p>
          ) : null}

          <div className="rounded-xl border border-slate-200 p-2">
            <p className="mb-1 text-[11.5px] font-bold text-slate-700">
              {sent ? 'شكراً! تم تسجيل تقييمك.' : 'قيّم هذا الصنف:'}
            </p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void submitRating(s)}
                  aria-label={`${s} من 5`}
                  className={`text-lg leading-none ${s <= myStars ? 'text-amber-400' : 'text-slate-300'}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={add}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              {added ? <CheckCircle2 className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
              {added ? 'أُضيف للسلة' : 'أضف للسلة'}
            </button>
            <button
              type="button"
              onClick={() => { void navigator.clipboard?.writeText(`${product.name} — ${Number(product.sellingPriceSdg).toLocaleString()} ج.س`); }}
              className="rounded-xl border border-slate-300 p-2.5 text-slate-600"
              aria-label="نسخ بيانات الصنف"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => { add(); onClose(); }}
              className="rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="mr-1 inline h-4 w-4" /> اطلب الآن
            </button>
          </div>
          {product.variants && product.variants.length > 0 && !variant && (
            <p className="text-center text-[10.5px] text-slate-400">يمكنك الإضافة بلا تحديد مقاس، أو اختر أولاً.</p>
          )}
        </div>
      </div>
    </div>
  );
};
