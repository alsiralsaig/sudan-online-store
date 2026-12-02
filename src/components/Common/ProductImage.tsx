import React from 'react';
import { Link2 } from 'lucide-react';
import type { Product } from '../../types/index.ts';

interface Props {
  product: Product;
  /** حبّة/كرتونة/كجم… تُعرض كشريحة صغيرة فوق الصورة */
  showUnit?: boolean;
  className?: string;
}

/**
 * صورة صنف واحدة لكل أنواع المتاجر.
 * ---------------------------------------------------------------------------
 * سبب وجودها: كانت الصورة مقصوصة في إطار ضيّق (aspect-square + padding +
 * border + زوايا) فتظهر كأنها محبوسة داخل «برواز» يأكل مساحتها. صورة
 * المنتج هي أهم شيء في البطاقة، فصارت:
 *   • أكبر مقاس ممكن (4:3) وبلا قصّ للجزء المهم (object-contain إن كانت
 *     الصورة كاملة، object-cover للصور الفوتوغرافية).
 *   • حواف علوية فقط، وبلا حدود داخلية — البرواز يصبح خطاً رقيقاً بين
 *     البطاقات كما طلب المستخدم.
 *   • تعمل مع أي نوع صنف: حذاء، كيس أرز، تلفون، قلم… (لا افتراض عن الشكل).
 */
export const ProductImage: React.FC<Props> = ({ product, showUnit = true, className = '' }) => {
  const [failed, setFailed] = React.useState(false);
  const url = product.imageUrl || '';

  return (
    <div
      className={`relative w-full aspect-[4/3] bg-slate-100 overflow-hidden ${className}`}
      /* خلفية بيضاء: صور المنتجات غالباً بخلفية بيضاء فتمتزج بلا إطار */
      style={{ backgroundColor: '#f8fafc' }}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={product.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          /* cover يملأ المساحة بلا فراغات؛ لا تكبير مبالغ به عند اللمس */
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-400">
          <span className="text-[13px] font-black">
            {(product.name || '؟').trim().slice(0, 2)}
          </span>
          <span className="text-[9px]">لا توجد صورة</span>
        </div>
      )}

      {showUnit && product.unit ? (
        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
          {product.unit}
        </span>
      ) : null}

      {/* شريحة «مرتبط بالمورد» — مفيدة للبقالة والمواد التموينية والجملة */}
      {product.linkedToItemId ? (
        <span
          className="absolute top-1.5 right-1.5 rounded bg-sky-600/90 px-1 py-0.5 text-[9px] font-black text-white"
          title="الصنف مرتبط بصنف المورد — يتحدّث تلقائياً"
        >
          <Link2 className="inline w-2.5 h-2.5" /> مرتبط
        </span>
      ) : null}
    </div>
  );
};
