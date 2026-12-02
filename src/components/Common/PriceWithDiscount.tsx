import React from 'react';

/**
 * سعر البيع + (اختياري) السعر قبل الخصم مشطوباً + شارة نسبة الخصم.
 * ---------------------------------------------------------------------------
 * القاعدة: الخصم **عرض فقط**. الحسابات كلها (الفاتورة، التحصيل، الربح)
 * تبقى على sellingPriceSdg كما هي. لو لم يكن compareAtPriceSdg أكبر من
 * سعر البيع فلا يُعرض شيء إضافي — لا شطب ولا نسبة.
 */
export const discountPercent = (price: number, compareAt?: number): number => {
  const cmp = Number(compareAt || 0);
  const now = Number(price || 0);
  if (!Number.isFinite(cmp) || !Number.isFinite(now) || cmp <= now || now <= 0) return 0;
  return Math.round(((cmp - now) / cmp) * 100);
};

interface Props {
  price: number;
  compareAt?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const PriceWithDiscount: React.FC<Props> = ({ price, compareAt, size = 'sm', className = '' }) => {
  const pct = discountPercent(price, compareAt);
  const priceClass =
    size === 'lg' ? 'text-lg' : size === 'md' ? 'text-sm' : 'text-xs';
  const oldClass = size === 'lg' ? 'text-[12px]' : 'text-[10px]';
  const badgeClass = size === 'lg' ? 'text-[11px] px-1.5 py-0.5' : 'text-[9.5px] px-1 py-0.5';

  return (
    <div className={`flex flex-wrap items-baseline gap-1.5 ${className}`}>
      <span className={`font-mono font-black tabular-nums text-emerald-700 ${priceClass}`}>
        {Number(price || 0).toLocaleString()} ج.س
      </span>
      {pct > 0 && (
        <>
          <span className={`font-mono text-slate-400 line-through ${oldClass}`}>
            {Number(compareAt).toLocaleString()}
          </span>
          <span className={`rounded bg-rose-600 font-black text-white ${badgeClass}`}>-{pct}%</span>
        </>
      )}
    </div>
  );
};
