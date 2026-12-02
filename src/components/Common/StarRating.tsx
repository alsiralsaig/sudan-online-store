import React from 'react';
import { Star } from 'lucide-react';

/**
 * نجوم التقييم الموحّدة — تُستخدم في متجر الجمهور والكاشير والمتجر العام.
 * تقبل أي مصدر تقييم: مراجعة محفوظة (localStorage) أو حقل reviewSummary
 * القادم من الخادم، فلا يعتمد العرض على وجود سجلات كاملة.
 */
export interface RatingInfo {
  average: number;
  count: number;
}

/** متوسط التقييم من قائمة مراجعات خام */
export const ratingFromReviews = (
  reviews: Array<{ productId: string; rating: number }>,
  productId: string
): RatingInfo => {
  const list = reviews.filter((r) => r.productId === productId);
  if (list.length === 0) return { average: 0, count: 0 };
  return { average: list.reduce((s, r) => s + r.rating, 0) / list.length, count: list.length };
};

/** تحويل ملخص الخادم إلى الشكل الموحّد */
export const ratingFromSummary = (summary?: { average?: number; count?: number } | null): RatingInfo => ({
  average: Number(summary?.average || 0),
  count: Number(summary?.count || 0),
});

interface Props {
  rating: RatingInfo;
  size?: 'xs' | 'sm';
  /** إظهار «(12 تقييم)» بجانب النجوم */
  showCount?: boolean;
  className?: string;
}

export const StarRating: React.FC<Props> = ({ rating, size = 'xs', showCount = true, className = '' }) => {
  const { average, count } = rating;
  if (!count) return null;
  const starClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const textClass = size === 'sm' ? 'text-[12px]' : 'text-[10.5px]';

  return (
    <div className={`flex items-center gap-1 ${className}`} aria-label={`التقييم ${average.toFixed(1)} من 5 — ${count} تقييم`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`${starClass} ${s <= Math.round(average) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
        />
      ))}
      <span className={`font-mono font-bold text-slate-800 ${textClass}`}>{average.toFixed(1)}</span>
      {showCount ? <span className={`font-mono text-slate-400 ${textClass}`}>({count} تقييم)</span> : null}
    </div>
  );
};
