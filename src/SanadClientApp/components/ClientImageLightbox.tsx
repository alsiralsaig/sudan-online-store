import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronRight, ChevronLeft, Share2, MessageCircle } from 'lucide-react';

/**
 * عرض صورة البضاعة بملء الشاشة
 * -------------------------------------------------------------------------
 * الشكوى: «عند عرض البضاعة تظهر مقصوصة، عاوز لما أضغط عليها تظهر بملء الشاشة».
 * البطاقات في الشبكة تستخدم object-cover فيُقتطع من الصورة ما لا يتّسع له
 * المربّع. هنا تُعرض الصورة كاملة (object-contain) على خلفية سوداء مع:
 *   - تكبير بإصبعين / عجلة الفأرة / النقر المزدوج
 *   - سحب عند التكبير
 *   - تنقّل يمين/يسار بين صور نفس المتجر
 *   - زر طلب واتساب جاهز من داخل العرض
 *   - إغلاق بـX أو زر الرجوع في التلفون (history) بدل الخروج من التطبيق
 */
export interface LightboxItem {
  id: string;
  imageUrl?: string;
  name: string;
  price?: number;
  category?: string;
  compareAtPrice?: number;
  /** رابط واتساب جاهز (اختياري) */
  waHref?: string;
}

interface Props {
  items: LightboxItem[];
  startIndex: number;
  onClose: () => void;
  /** نص زر المشاركة/الطلب إن أردت تخصيصه */
  orderLabel?: string;
}

export const ClientImageLightbox: React.FC<Props> = ({ items, startIndex, onClose, orderLabel = 'اطلب واتساب' }) => {
  const [index, setIndex] = useState(Math.min(Math.max(startIndex, 0), Math.max(items.length - 1, 0)));
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const item = items[index];

  /* زر الرجوع في التلفون يقفل العرض بدل الخروج من التطبيق */
  useEffect(() => {
    const onPop = () => onClose();
    window.history.pushState({ lightbox: true }, '');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [onClose]);

  /* قفل تمرير الخلفية */
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  /* لوحة المفاتيح */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') next();
      if (e.key === 'ArrowRight') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const next = () => { setZoom(1); setOffset({ x: 0, y: 0 }); setIndex((i) => (i + 1) % Math.max(items.length, 1)); };
  const prev = () => { setZoom(1); setOffset({ x: 0, y: 0 }); setIndex((i) => (i - 1 + items.length) % Math.max(items.length, 1)); };

  const toggleZoom = () => {
    if (zoom > 1) { setZoom(1); setOffset({ x: 0, y: 0 }); }
    else setZoom(2.2);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (zoom === 1) {
      const t = e.touches[0];
      dragRef.current = { x: t.clientX, y: t.clientY, ox: 0, oy: 0 };
      return;
    }
    const t = e.touches[0];
    dragRef.current = { x: t.clientX, y: t.clientY, ox: offset.x, oy: offset.y };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const t = e.touches[0];
    const dx = t.clientX - d.x;
    const dy = t.clientY - d.y;
    if (zoom > 1) {
      setOffset({ x: d.ox + dx, y: d.oy + dy });
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || zoom > 1 || items.length < 2) return;
    /* سحب أفقي واضح ⇒ تنقّل */
    const t = e.changedTouches[0];
    const dx = t.clientX - d.x;
    const dy = t.clientY - d.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      /* RTL: السحب لليمين = التالي بصرياً */
      if (dx > 0) next(); else prev();
    }
  };

  if (!item) return null;

  const price = Number(item.price || 0);
  const cmp = Number(item.compareAtPrice || 0);
  const discount = cmp > price && price > 0 ? Math.round(((cmp - price) / cmp) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-[300] bg-black/95 flex flex-col"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      {/* شريط علوي */}
      <div className="flex items-center justify-between px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-white shrink-0">
        <button onClick={onClose} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
        <div className="text-center min-w-0 px-2">
          <p className="text-[12px] font-black truncate">{item.name}</p>
          {items.length > 1 && (
            <p className="text-[10px] text-white/60 font-mono">{index + 1} / {items.length}</p>
          )}
        </div>
        <button onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }} aria-label="إعادة الضبط" className="w-10 h-10 rounded-full bg-white/10 active:bg-white/20 flex items-center justify-center text-[10px] font-bold">
          {zoom > 1 ? '1x' : '🔍'}
        </button>
      </div>

      {/* الصورة كاملة بلا اقتصاص */}
      <div
        className="flex-1 min-h-0 relative overflow-hidden touch-none"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onDoubleClick={toggleZoom}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain transition-transform duration-150"
            style={{
              transform: `scale(${zoom}) translate(${offset.x / zoom}px, ${offset.y / zoom}px)`,
            }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-white/40 text-sm">لا توجد صورة لهذا الصنف</div>
        )}

        {items.length > 1 && (
          <>
            <button onClick={prev} aria-label="السابق" className="absolute start-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center active:bg-black/60">
              <ChevronRight className="w-6 h-6" />
            </button>
            <button onClick={next} aria-label="التالي" className="absolute end-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center active:bg-black/60">
              <ChevronLeft className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* شريط سفلي: السعر + واتساب */}
      <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 space-y-2 bg-gradient-to-t from-black to-black/40">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          {price > 0 && (
            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-[13px] font-black text-emerald-300">
              {price.toLocaleString('en-US')} ج.س
            </span>
          )}
          {discount > 0 && (
            <span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white">-{discount}%</span>
          )}
          {item.category && (
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-white/80">{item.category}</span>
          )}
        </div>
        {item.waHref && (
          <a
            href={item.waHref}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-[13px] font-black text-white active:scale-[0.99]"
          >
            <MessageCircle className="w-4 h-4" />
            {orderLabel}
          </a>
        )}
        <p className="text-center text-[10px] text-white/40">اسحب لليسار/اليمين للتنقّل · انقر مرتين للتكبير</p>
      </div>
    </div>
  );
};
