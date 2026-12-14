import React, { useState, useEffect, useRef } from 'react';
import {
  Package,
  Plus,
  AlertTriangle,
  History,
  Search,
  Filter,
  Layers,
  ArrowUpDown,
  Barcode,
  X,
  CheckCircle,
  AlertCircle,
  ShoppingCart,
  Truck,
  FileText,
  CheckCircle2,
  DollarSign,
  Clock,
  ArrowRight,
  Sparkles,
  Smartphone,
  Image as ImageIcon,
  Video,
  Loader2,
  Camera,
  ChevronDown,
  Upload,
} from 'lucide-react';
import type { Product, Branch, BranchInventory, StockMovement } from '../../types/index.ts';
import { api } from '../../lib/api.ts';
import {
  EMPTY_MARKET_RATES,
  loadMarketRates,
  marketRateFor,
  fmtRate,
  type MarketRates,
} from '../../lib/marketRates.ts';
import { RateSourceLine } from '../Common/RateSourceLine.tsx';
import { PRODUCT_UNITS, mergeUnit } from '../../lib/units.ts';
import { InventoryAuditModal } from './InventoryAuditModal.tsx';
import { CsvImportModal } from './CsvImportModal.tsx';
import { CopyBarcodeButton } from '../Common/CopyBarcodeButton.tsx';
import { LiveCameraSheet } from '../Common/LiveCameraSheet.tsx';
import { CameraBarcodeScanner } from '../POS/CameraBarcodeScanner.tsx';
import { ProductDetailsModal } from './ProductDetailsModal.tsx';
import { ProductImagePicker } from '../Common/ProductImagePicker.tsx';
import { looksLikeBarcode, normalizeBarcode, pastedBarcode, productMatchesSearch } from '../../lib/barcodeMatch.ts';
import { uploadProductImage, uploadProductVideo, PRODUCT_VIDEO_MAX_SECONDS } from '../../lib/uploadProductMedia.ts';
import { toastError, toastSuccess, toastInfo, toastWarn } from '../../lib/toast.ts';

interface InventoryViewProps {
  products: Product[];
  branches: Branch[];
  currentBranch: Branch | null;
  onRefresh: () => void;
  canViewCogs?: boolean;
  canEditPrices?: boolean;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  branches,
  currentBranch,
  onRefresh,
  canViewCogs = true,
  canEditPrices = true,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'movements'>('catalog');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(currentBranch?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  // Smart Inventory Audit modal state
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  // Side alert panel for reorder threshold deficit products
  const [isAlertPanelOpen, setIsAlertPanelOpen] = useState(false);

  // Direct Purchase Order Modal State
  interface PoItemState {
    productId: string;
    productName: string;
    unit: string;
    currentStock: number;
    reorderPoint: number;
    orderQuantity: number;
    unitCostSdg: number;
  }
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [poItems, setPoItems] = useState<PoItemState[]>([]);
  const [poSupplier, setPoSupplier] = useState('');
  /* موردون حقيقيون من المنصة (نفس قواعد الطبقات) بدل أسماء ثابتة في الكود */
  const [platformSuppliers, setPlatformSuppliers] = useState<any[]>([]);

  /* يقرأ متاجر المنصة الحيّة (مورد/جملة) — أي متجر جديد أو تغيير تصنيف يظهر تلقائياً */
  const loadPlatformSuppliers = React.useCallback(() => {
    api.getLinkSources()
      .then((res) => setPlatformSuppliers(res.sources || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPlatformSuppliers();
    /* تحديث كل دقيقة طول ما الشاشة مفتوحة، وعند عودة التطبيق للمقدمة */
    const timer = setInterval(loadPlatformSuppliers, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') loadPlatformSuppliers(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [loadPlatformSuppliers]);

  /* عند فتح أمر الشراء: نعيد القراءة فوراً حتى لا نعتمد على قائمة قديمة */
  useEffect(() => {
    if (isPoModalOpen) loadPlatformSuppliers();
  }, [isPoModalOpen, loadPlatformSuppliers]);
  const [poInvoiceNo, setPoInvoiceNo] = useState('');
  const [poBranchId, setPoBranchId] = useState(currentBranch?.id || branches[0]?.id || '');
  const [poPaymentStatus, setPoPaymentStatus] = useState<'paid' | 'partial' | 'credit'>('paid');
  const [poNotes, setPoNotes] = useState('أمر شراء وتوريد مباشر لتعزيز مخزون النواقص');
  /*
   * عملة الشراء وسعر الصرف: كان أمر الشراء يُسجّل دائماً بالجنيه بسعر 1،
   * فلا يمكن إدخال تكلفة بالدولار. السعر الآن **سعر الشراء من السوق** كما
   * ينشره جدول أخبار السودان (متغيّر — لا رقم في الكود).
   */
  const [poCurrency, setPoCurrency] = useState('SDG');
  const [poRate, setPoRate] = useState<number>(1);
  const [poRateTouched, setPoRateTouched] = useState(false);
  const [marketRates, setMarketRates] = useState<MarketRates>(EMPTY_MARKET_RATES);
  const [ratesRefreshing, setRatesRefreshing] = useState(false);
  const [isPoSubmitting, setIsPoSubmitting] = useState(false);

  // Inventories from server
  const [inventoryList, setInventoryList] = useState<
    (BranchInventory & { product?: Product; branch?: Branch })[]
  >([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Add Product Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [barcodeScannerTarget, setBarcodeScannerTarget] = useState<'search' | 'new' | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<Product | null>(null);
  const [newProductName, setNewProductName] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newBarcode, setNewBarcode] = useState('');
  const [newCategory, setNewCategory] = useState('المواد التموينية والأساسية');
  const [newUnit, setNewUnit] = useState('حبة');
  /* الوحدات: قائمة جاهزة + أي وحدة يضيفها المستخدم */
  const [unitList, setUnitList] = useState<string[]>(PRODUCT_UNITS);
  const [customUnit, setCustomUnit] = useState('');
  /* تقرير الصلاحية: المنتهية والقريبة من الانتهاء */
  const [expiryOpen, setExpiryOpen] = useState(false);
  const [expiryDays, setExpiryDays] = useState(30);
  const [expiryData, setExpiryData] = useState<any | null>(null);
  const [expiryLoading, setExpiryLoading] = useState(false);
  const [showUnitPicker, setShowUnitPicker] = useState(false);
  const [newPurchaseCost, setNewPurchaseCost] = useState('10000');
  const [newCostCurrency, setNewCostCurrency] = useState('SDG');
  const [newSellingPrice, setNewSellingPrice] = useState('12500');
  const [newMinAlert, setNewMinAlert] = useState('10');
  const [newInitialStock, setNewInitialStock] = useState('20');
  const [newIsTaxExempt, setNewIsTaxExempt] = useState(false);
  const [newTrackInventory, setNewTrackInventory] = useState(true);
  const [newCustomTaxRate, setNewCustomTaxRate] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  /** صور إضافية (حتى 3) + وصف + عبوة + مقاسات اختيارية */
  const [newImageUrls, setNewImageUrls] = useState<string[]>([]);
  const [newDescription, setNewDescription] = useState('');
  const [newPackaging, setNewPackaging] = useState('');
  const [newVariants, setNewVariants] = useState('');
  /* السعر قبل الخصم — عرض فقط، والخصم يُحسب تلقائياً */
  const [newCompareAt, setNewCompareAt] = useState('');
  /* تواريخ التتبع: الإنتاج والانتهاء (اختيارية لكن ظاهرة في كل صنف) */
  const [newProductionDate, setNewProductionDate] = useState('');
  const [newExpiryDate, setNewExpiryDate] = useState('');
  /* أقل كمية مسموحة في طلب التوريد لهذا الصنف */
  const [newMinOrderQty, setNewMinOrderQty] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [mediaBusy, setMediaBusy] = useState<null | 'image' | 'video'>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [lookupState, setLookupState] = useState<{ kind: 'loading' | 'found' | 'missing' | 'error' | 'existing'; message: string; source?: string; sourceUrl?: string } | null>(null);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const lookupSequenceRef = useRef(0);
  const currentBarcodeRef = useRef('');
  const suggestedRef = useRef({ name: '' });

  const updateNewBarcode = (value: string) => {
    if (value !== currentBarcodeRef.current) {
      lookupAbortRef.current?.abort();
      lookupSequenceRef.current += 1;
      setLookupState(null);
      const previous = suggestedRef.current;
      if (previous.name) setNewProductName((name) => name === previous.name ? '' : name);
      suggestedRef.current = { name: '' };
    }
    currentBarcodeRef.current = value;
    setNewBarcode(value);
  };

  useEffect(() => {
    if (!isAddModalOpen) {
      lookupAbortRef.current?.abort();
      lookupSequenceRef.current += 1;
      setLookupState(null);
    }
    return () => { lookupAbortRef.current?.abort(); };
  }, [isAddModalOpen]);

  const lookupBarcode = async (raw: string) => {
    const code = normalizeBarcode(raw);
    lookupAbortRef.current?.abort();
    const requestId = ++lookupSequenceRef.current;
    if (!code) {
      setLookupState({ kind: 'error', message: 'امسح الباركود أو اكتب رقمه أولاً.' });
      return;
    }
    const sameCode = (other: string) => {
      const a = normalizeBarcode(other);
      if (!a) return false;
      return a === code || (/^\d+$/.test(a) && /^\d+$/.test(code) && a.replace(/^0+/, '') === code.replace(/^0+/, ''));
    };
    const existing = products.find((product) => sameCode(product.barcode || ''));
    if (existing) {
      setLookupState({ kind: 'existing', message: `هذا الباركود مسجل مسبقاً باسم «${existing.name}». يمكنك فتحه في قائمة المخزون.` });
      return;
    }
    if (!/^(?:\d{8}|\d{12,14})$/.test(code)) {
      setLookupState({ kind: 'error', message: 'البحث الخارجي يدعم باركوداً رقمياً من 8 أو 12 إلى 14 رقماً. يمكنك إدخال بقية البيانات يدوياً.' });
      return;
    }
    const controller = new AbortController();
    lookupAbortRef.current = controller;
    setLookupState({ kind: 'loading', message: 'جارٍ البحث عن الصنف بالباركود...' });
    try {
      const response = await fetch(`/api/barcode-lookup/${encodeURIComponent(code)}`, { signal: controller.signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر البحث حالياً.');
      if (requestId !== lookupSequenceRef.current || controller.signal.aborted) return;
      if (!result.found || !result.product) {
        setLookupState({ kind: 'missing', message: 'لم نعثر على الصنف في المصادر المتاحة. أضف بياناته يدوياً.' });
        return;
      }
      const suggestion = result.product as { name: string; source: string; sourceUrl: string };
      // Never overwrite a name that the merchant already entered.
      setNewProductName((old) => {
        if (old.trim()) return old;
        suggestedRef.current.name = suggestion.name;
        return suggestion.name;
      });
      setLookupState({ kind: 'found', message: 'تم العثور على اسم الصنف. الأسعار والكميات لا تُجلب تلقائياً؛ أدخلها أو راجعها قبل الحفظ.', source: suggestion.source, sourceUrl: suggestion.sourceUrl });
    } catch (error: any) {
      if (controller.signal.aborted || requestId !== lookupSequenceRef.current) return;
      setLookupState({ kind: 'error', message: error.message || 'تعذر الاتصال للبحث. يمكنك إكمال البيانات يدوياً.' });
    }
  };

  // Adjust Stock Modal
  const [adjustingProduct, setAdjustingProduct] = useState<{
    product: Product;
    currentQty: number;
    branchId: string;
  } | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<string>('0');
  /* نافذة الاستيراد الجماعي — كانت مكتوبة بالكامل وغير موصولة بأي زر */
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [adjustReason, setAdjustReason] = useState('عجز جرد دوري ومطابقة رفوف');
  const [adjustType, setAdjustType] = useState<'adjustment' | 'damage_expired'>('adjustment');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load Inventory data
  const loadData = async () => {
    setIsLoading(true);
    try {
      const invRes = await api.getInventory(selectedBranchId || undefined);
      setInventoryList(invRes.inventory);

      if (activeTab === 'movements') {
        const movRes = await api.getStockMovements(selectedBranchId || undefined);
        setMovements(movRes.movements);
      }
    } catch (err: any) {
      console.warn('Failed loading inventory:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedBranchId, activeTab]);

  /* أسعار السوق للشراء (متغيّرة) — تُستخدم كسعر صرف افتراضي لأمر الشراء */
  const refreshMarketRates = React.useCallback(async (force = false) => {
    setRatesRefreshing(true);
    try {
      if (force) await api.refreshParallelRates().catch(() => null);
      setMarketRates(await loadMarketRates());
    } catch {
      /* نبقى على آخر أسعار معروفة */
    } finally {
      setRatesRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshMarketRates();
    /* ٥ دقائق بدل دقيقة — كل نداء يمرّ على القاعدة، والحصة الشهرية تنتهي بسرعة */
    const t = setInterval(() => void refreshMarketRates(), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [refreshMarketRates]);

  /* أي تغيير في عملة الشراء يعبّي سعر الشراء من السوق (إلا لو عدّله المستخدم) */
  useEffect(() => {
    if (poCurrency === 'SDG') {
      setPoRate(1);
      setPoRateTouched(false);
      return;
    }
    if (poRateTouched) return;
    const live = marketRateFor(marketRates, poCurrency, 'buy');
    if (live && live > 1) setPoRate(live);
  }, [poCurrency, marketRates, poRateTouched]);

  const categories = ['الكل', ...Array.from(new Set(products.map((p) => p.category)))];

  // Calculate alert statistics using minimumStock / minStockAlert threshold
  const totalStockRows = products.map((prod) => {
    const inv = inventoryList.find((i) => i.productId === prod.id && (!selectedBranchId || i.branchId === selectedBranchId));
    const qty = inv ? inv.quantity : 0;
    const minThreshold = prod.minimumStock !== undefined ? prod.minimumStock : prod.minStockAlert;
    const isOutOfStock = qty === 0;
    const isBelowMin = qty <= minThreshold;
    const isApproaching = qty > minThreshold && qty <= minThreshold * 1.4;
    const stockRatio = minThreshold > 0 ? Math.min(100, Math.round((qty / minThreshold) * 100)) : 100;

    return {
      product: prod,
      quantity: qty,
      minThreshold,
      isOutOfStock,
      isBelowMin,
      isApproaching,
      isAlert: isBelowMin,
      stockRatio,
    };
  });

  const outOfStockCount = totalStockRows.filter((r) => r.isOutOfStock).length;
  const belowMinCount = totalStockRows.filter((r) => r.isBelowMin).length;
  const totalAlertCount = outOfStockCount + belowMinCount;

  // Filtered rows
  const productStockRows = totalStockRows.filter((row) => {
    const matchesSearch = productMatchesSearch(row.product, searchQuery);
    const matchesCategory = selectedCategory === 'الكل' || row.product.category === selectedCategory;

    let matchesFilter = true;
    if (showLowStockOnly) {
      matchesFilter = row.isAlert;
    }

    return matchesSearch && matchesCategory && matchesFilter;
  });

  // Handle Add Product
  const loadExpiryReport = React.useCallback(async (days: number) => {
    setExpiryLoading(true);
    try {
      const res = await api.getExpiryReport(days);
      setExpiryData(res);
    } catch {
      setExpiryData(null);
    } finally {
      setExpiryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (expiryOpen) void loadExpiryReport(expiryDays);
  }, [expiryOpen, expiryDays, loadExpiryReport]);

  /**
   * طباعة/حفظ تقرير الصلاحية PDF.
   * نفتح نافذة طباعة بمحتوى مُنسّق (RTL، خط عربي واضح، ترويسة المتجر والتاريخ)
   * ثم أمر الطباعة — ومنها «حفظ كـ PDF». لا مكتبات خارجية ولا خطوط شبكة.
   */
  const printExpiryReport = () => {
    if (!expiryData) return;
    const rows = [...expiryData.expired, ...expiryData.soon];
    const money = (n: number) => Number(n || 0).toLocaleString('en-US');
    const storeName = (currentBranch as any)?.name || branches[0]?.name || '';
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />
      <title>تقرير الصلاحية — ${new Date().toLocaleDateString('ar-EG')}</title>
      <style>
        *{box-sizing:border-box}
        body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;margin:18px;color:#0f172a}
        h1{font-size:17px;margin:0 0 2px}
        .muted{color:#64748b;font-size:11px}
        .cards{display:flex;gap:8px;margin:12px 0}
        .card{flex:1;border:1px solid #e2e8f0;border-radius:8px;padding:8px;text-align:center}
        .card b{display:block;font-size:16px;margin-top:2px}
        table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}
        th,td{border:1px solid #cbd5e1;padding:5px 6px;text-align:right}
        th{background:#f1f5f9;font-weight:700}
        tr.expired td{background:#fef2f2}
        tr.soon td{background:#fffbeb}
        .tag{font-weight:700}
        .footer{margin-top:12px;font-size:10px;color:#64748b;display:flex;justify-content:space-between}
        @media print{ body{margin:8mm} .noprint{display:none} }
      </style></head><body>
      <h1>تقرير الصلاحية وقرب الانتهاء</h1>
      <div class="muted">
        ${storeName} · تاريخ التقرير: ${new Date().toLocaleString('ar-EG')} · الأفق: ${expiryData.days} يوم
      </div>
      <div class="cards">
        <div class="card">منتهية<b>${expiryData.totals.expired}</b></div>
        <div class="card">قريبة من الانتهاء<b>${expiryData.totals.soon}</b></div>
        <div class="card">قيمة معرّضة<b>${money(expiryData.totals.expiringValueSdg)} ج.س</b></div>
      </div>
      <table>
        <thead><tr>
          <th>#</th><th>الصنف</th><th>التصنيف</th><th>الوحدة</th><th>الرصيد</th>
          <th>الإنتاج</th><th>الانتهاء</th><th>الحالة</th><th>القيمة (ج.س)</th>
        </tr></thead>
        <tbody>
          ${rows
            .map(
              (r: any, i: number) => `<tr class="${r.state}">
                <td>${i + 1}</td>
                <td>${r.name}</td>
                <td>${r.category || '—'}</td>
                <td>${r.unit || '—'}</td>
                <td>${r.stock}</td>
                <td>${r.productionDate || '—'}</td>
                <td>${r.expiryDate}</td>
                <td class="tag">${r.state === 'expired' ? `منتهي منذ ${Math.abs(r.daysLeft)} يوم` : `باقي ${r.daysLeft} يوم`}</td>
                <td>${money(r.valueSdg)}</td>
              </tr>`,
            )
            .join('') || '<tr><td colspan="9" style="text-align:center">لا أصناف في هذه الفترة</td></tr>'}
        </tbody>
      </table>
      <div class="footer"><span>منصة سند — تقرير آلي</span><span>${rows.length} صنف</span></div>
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}</script>
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w) {
      toastWarn('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة ثم أعد المحاولة.');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMsg(null);

    try {
      const res = await api.createProduct({
        name: newProductName,
        sku: newSku,
        barcode: newBarcode,
        category: newCategory,
        unit: newUnit,
        purchaseCost: Number(newPurchaseCost),
        costCurrency: newCostCurrency,
        sellingPriceSdg: Number(newSellingPrice),
        minStockAlert: Number(newMinAlert),
        initialStock: Number(newInitialStock),
        branchId: selectedBranchId || branches[0]?.id,
        isTaxExempt: newIsTaxExempt,
        trackInventory: newTrackInventory,
        customTaxRate: newCustomTaxRate ? Number(newCustomTaxRate) : undefined,
        imageUrl: newImageUrl || undefined,
        imageUrls: newImageUrls.length ? newImageUrls : undefined,
        description: newDescription.trim() || undefined,
        packaging: newPackaging.trim() || undefined,
        variants: newVariants.split(/[,،]/).map((v) => v.trim()).filter(Boolean),
        compareAtPriceSdg: Number(newCompareAt) > Number(newSellingPrice) ? Number(newCompareAt) : undefined,
        videoUrl: newVideoUrl || undefined,
        productionDate: newProductionDate || undefined,
        expiryDate: newExpiryDate || undefined,
        minOrderQty: Number(newMinOrderQty) > 0 ? Number(newMinOrderQty) : undefined,
      });

      if (res.success) {
        setIsAddModalOpen(false);
        setNewProductName('');
        setNewSku('');
        updateNewBarcode('');
        suggestedRef.current = { name: '' };
        setNewIsTaxExempt(false);
        setNewTrackInventory(true);
        setNewCustomTaxRate('');
        setNewImageUrl('');
        setNewImageUrls([]);
        setNewDescription('');
        setNewPackaging('');
        setNewVariants('');
        setNewCompareAt('');
        setNewProductionDate('');
        setNewExpiryDate('');
        setNewMinOrderQty('');
        setNewVideoUrl('');
        setMediaError(null);
        onRefresh();
        loadData();
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'فشل إضافة المنتج' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const pickProductImage = async (file?: File | null) => {
    if (!file) return;
    setMediaError(null);
    setMediaBusy('image');
    try {
      const url = await uploadProductImage(file);
      setNewImageUrl(url);
    } catch (err: any) {
      setMediaError(err.message || 'تعذر رفع الصورة');
    } finally {
      setMediaBusy(null);
    }
  };

  const pickProductVideo = async (file?: File | null) => {
    if (!file) return;
    setMediaError(null);
    setMediaBusy('video');
    try {
      const url = await uploadProductVideo(file);
      setNewVideoUrl(url);
    } catch (err: any) {
      setMediaError(err.message || 'تعذر رفع الفيديو');
    } finally {
      setMediaBusy(null);
    }
  };

  // Handle Stock Adjustment
  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingProduct) return;
    setIsSubmitting(true);

    try {
      const res = await api.adjustInventory({
        branchId: adjustingProduct.branchId,
        productId: adjustingProduct.product.id,
        delta: Number(adjustDelta),
        reason: adjustReason,
        type: adjustType,
      });

      if (res.success) {
        setAdjustingProduct(null);
        loadData();
        onRefresh();
      }
    } catch (err: any) {
      alert(err.message || 'فشل تعديل المخزون');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Products that reached/exceeded reorder threshold (below or at minimum stock)
  const deficitProducts = totalStockRows.filter((r) => r.isBelowMin);

  // Open Direct Purchase Order for a single deficit product
  const openDirectPoForItem = (row: (typeof totalStockRows)[0]) => {
    const suggestedQty = Math.max(row.minThreshold, row.minThreshold * 2 - row.quantity);
    setPoItems([
      {
        productId: row.product.id,
        productName: row.product.name,
        unit: row.product.unit,
        currentStock: row.quantity,
        reorderPoint: row.minThreshold,
        orderQuantity: suggestedQty,
        unitCostSdg: row.product.purchaseCost,
      },
    ]);
    /* المورد الافتراضي: أول متجر مورد حقيقي — ولا يلمس اختيار المستخدم إن كان متجراً قائماً */
    setPoSupplier((prev) => {
      const stillExists = platformSuppliers.some((src) => src.name === prev.trim());
      if (prev.trim() && stillExists) return prev;
      return (
        platformSuppliers.find((src) => src.accountSegment === 'supplier')?.name ||
        platformSuppliers[0]?.name ||
        ''
      );
    });
    setPoInvoiceNo(`PO-${Date.now().toString().slice(-6)}`);
    setPoBranchId(selectedBranchId || branches[0]?.id || '');
    setIsPoModalOpen(true);
  };

  // Open Bulk Direct Purchase Order for all deficit products
  const openBulkPoForDeficitItems = () => {
    if (deficitProducts.length === 0) return;
    const items: PoItemState[] = deficitProducts.map((row) => ({
      productId: row.product.id,
      productName: row.product.name,
      unit: row.product.unit,
      currentStock: row.quantity,
      reorderPoint: row.minThreshold,
      orderQuantity: Math.max(row.minThreshold, row.minThreshold * 2 - row.quantity),
      unitCostSdg: row.product.purchaseCost,
    }));
    setPoItems(items);
    setPoSupplier('مجموعة الموردين المعتمدين - طلبيات تعزيز النواقص');
    setPoInvoiceNo(`PO-${Date.now().toString().slice(-6)}`);
    setPoBranchId(selectedBranchId || branches[0]?.id || '');
    setIsPoModalOpen(true);
  };

  // Handle direct purchase submission
  const handleSubmitDirectPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poItems.length || !poBranchId) return;
    setIsPoSubmitting(true);
    setMsg(null);
    try {
      const res = await api.createPurchase({
        branchId: poBranchId,
        supplierName: poSupplier,
        invoiceNumber: poInvoiceNo,
        currency: poCurrency,
        exchangeRate: poCurrency === 'SDG' ? 1 : poRate,
        items: poItems.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          quantity: it.orderQuantity,
          /* التكلفة تُدخَل بعملة الفاتورة، والجنيه يُحسب بسعر اليوم */
          costInCurrency: it.unitCostSdg,
          currency: poCurrency,
          exchangeRate: poCurrency === 'SDG' ? 1 : poRate,
          costSdg: poCurrency === 'SDG' ? it.unitCostSdg : it.unitCostSdg * poRate,
        })),
        paymentStatus: poPaymentStatus,
        notes: poNotes,
      });

      if (res.success) {
        setIsPoModalOpen(false);
        setIsAlertPanelOpen(false);
        setMsg({
          type: 'success',
          text: `تم بنجاح إصدار أمر الشراء (${res.purchase.invoiceNumber}) وتوريد الأصناف مباشرة وإضافتها لأرصدة الفرع!`,
        });
        loadData();
        onRefresh();
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'فشل إصدار أمر الشراء المباشر' });
    } finally {
      setIsPoSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Title & Top Tabs */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">إدارة المخزون والمنتجات</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            متابعة أرصدة الفروع، تنبيهات النواقص، تسويات الجرد، وسجل حركة الأصناف
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setActiveTab('catalog')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                activeTab === 'catalog' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              دليل الأصناف والأرصدة
            </button>
            <button
              onClick={() => setActiveTab('movements')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                activeTab === 'movements' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              سجل حركة المخزون
            </button>
          </div>

          {/* Side Alert Panel Trigger Button */}
          <button
            onClick={() => setIsAlertPanelOpen(!isAlertPanelOpen)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border shadow-xs ${
              isAlertPanelOpen
                ? 'bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-300'
                : totalAlertCount > 0
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
            }`}
          >
            <div className="relative">
              <AlertTriangle className={`w-4 h-4 ${isAlertPanelOpen ? 'text-white' : 'text-amber-600'}`} />
              {totalAlertCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-600 absolute -top-0.5 -right-0.5 animate-ping" />
              )}
            </div>
            <span>لوحة تنبيهات النواقص</span>
            <span
              className={`text-[11px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                isAlertPanelOpen ? 'bg-amber-800 text-white' : 'bg-amber-200 text-amber-950'
              }`}
            >
              {totalAlertCount}
            </span>
          </button>

          {canEditPrices && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف جديد</span>
          </button>
          )}

          {canEditPrices && (
          <button
            onClick={() => setIsImportOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
            title="أضف كل أصنافك دفعة واحدة: ملف Excel/CSV أو صور صفحة الدفتر"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            <span>إضافة أصناف دفعة واحدة</span>
          </button>
          )}

          {/* Smart Inventory Audit (Mobile Stocktaking) Button */}
          <button
            onClick={() => setIsAuditModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95"
            title="جرد المخزون السريع بالهاتف ومقارنة الأرصدة الفعلية مع النظام فورياً"
          >
            <Smartphone className="w-4 h-4 text-emerald-400" />
            <span>تدقيق وجرد بالهاتف</span>
          </button>
        </div>
      </div>

      {/* VISUAL ALERT BANNER: Highlights when products are reaching minimum threshold */}
      {totalAlertCount > 0 && (
        <div className="bg-amber-50/80 border border-amber-300/80 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-amber-950">
                  نظام التنبيه المبكر: توجد أصناف وصلت لحد الأمان الأدنى
                </h3>
                <span className="text-xs font-mono font-bold text-amber-900 bg-amber-200/70 px-2 py-0.5 rounded">
                  {totalAlertCount} أصناف حرجة
                </span>
              </div>
              <p className="text-xs text-amber-900/90 mt-0.5">
                {outOfStockCount > 0 && (
                  <span className="font-semibold text-rose-700">
                    {outOfStockCount} صنف نفد تماماً (رصيد 0)
                  </span>
                )}
                {outOfStockCount > 0 && belowMinCount > 0 && <span> · </span>}
                {belowMinCount > 0 && (
                  <span className="font-semibold text-amber-800">
                    {belowMinCount} صنف دون حد الطلب الأدنى المحدد
                  </span>
                )}
                <span> — يرجى تعزيز الرصيد أو طلب تحويل بين الفروع لتفادي توقف مبيعات الكاشير.</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
            <button
              onClick={() => setIsAlertPanelOpen(true)}
              className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors bg-amber-600 hover:bg-amber-700 text-white shadow-xs flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>لوحة النواقص والشراء المباشر ({deficitProducts.length})</span>
            </button>
            <button
              onClick={() => setExpiryOpen(true)}
              className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors bg-rose-600 hover:bg-rose-700 text-white shadow-xs flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>تقرير الصلاحية وقرب الانتهاء</span>
            </button>
            <button
              onClick={() => setShowLowStockOnly(!showLowStockOnly)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors border ${
                showLowStockOnly
                  ? 'bg-amber-700 text-white border-amber-700 shadow-xs'
                  : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
              }`}
            >
              {showLowStockOnly ? 'إلغاء التصفية (عرض الكل)' : 'حصر وعرض النواقص بالجدول'}
            </button>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Branch selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">الفرع:</span>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500"
            >
              <option value="">كافة الفروع المجمعة</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Category filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">التصنيف:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Dedicated Toggle Switch: Products needing reordering */}
          <label className={`flex items-center gap-2.5 text-xs font-semibold cursor-pointer select-none px-3 py-1.5 rounded-lg border transition-all ${
            showLowStockOnly
              ? 'bg-amber-50/90 border-amber-300 text-amber-950 shadow-xs'
              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
          }`}>
            <div className="relative inline-flex items-center">
              <input
                type="checkbox"
                role="switch"
                aria-checked={showLowStockOnly}
                checked={showLowStockOnly}
                onChange={(e) => setShowLowStockOnly(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-amber-600"></div>
            </div>
            <div className="flex items-center gap-1.5">
              <AlertTriangle className={`w-3.5 h-3.5 ${showLowStockOnly ? 'text-amber-600' : 'text-slate-400'}`} />
              <span>المنتجات التي تحتاج إعادة طلب فقط</span>
              <span className={`text-[11px] font-mono px-1.5 py-0.2 rounded font-bold ${
                showLowStockOnly ? 'bg-amber-200 text-amber-950' : 'bg-slate-200 text-slate-600'
              }`}>
                {totalAlertCount}
              </span>
            </div>
          </label>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 w-full md:w-96">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              placeholder="الصق الباركود أو ابحث بالاسم"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                const cleaned = pastedBarcode(text) || text.trim();
                if (!cleaned) return;
                e.preventDefault();
                setSearchQuery(cleaned);
              }}
              dir={looksLikeBarcode(searchQuery) ? 'ltr' : 'rtl'}
              className="w-full pr-9 pl-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
            />
          </div>
          <button
            type="button"
            onClick={() => setBarcodeScannerTarget('search')}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
            title="مسح باركود بالكاميرا"
          >
            <Camera className="w-4 h-4" />
            <span>مسح</span>
          </button>
        </div>
      </div>

      {/* Main Tab Content */}
      {activeTab === 'catalog' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {showLowStockOnly && (
            <div className="px-4 py-2.5 bg-amber-50/90 border-b border-amber-200 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-amber-900 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  تصفية نشطة: يتم الآن حصر وعرض{' '}
                  <strong className="font-bold text-amber-950">
                    «المنتجات التي تحتاج إعادة طلب»
                  </strong>{' '}
                  (المخزون مساوٍ أو أقل من حد الأمان). عدد الأصناف:{' '}
                  <span className="font-mono font-bold">{productStockRows.length}</span>
                </span>
              </div>
              <button
                onClick={() => setShowLowStockOnly(false)}
                className="text-amber-900 hover:text-amber-950 text-xs font-bold underline hover:no-underline"
              >
                إلغاء التصفية وعرض الكل
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">الصورة / الصنف</th>
                  <th className="py-3 px-4">التصنيف والوحدة</th>
                  <th className="py-3 px-4">الباركود (اضغط للنسخ)</th>
                  {canViewCogs && <th className="py-3 px-4">سعر التكلفة</th>}
                  <th className="py-3 px-4">سعر البيع (ج.س)</th>
                  <th className="py-3 px-4">الرصيد المتاح</th>
                  <th className="py-3 px-4">الحد الأدنى للأمان</th>
                  <th className="py-3 px-4">مقياس التوفر</th>
                  <th className="py-3 px-4">حالة المخزون والتنبيه</th>
                  <th className="py-3 px-4 text-center">الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {productStockRows.map(({ product, quantity, minThreshold, isOutOfStock, isBelowMin, isApproaching, stockRatio }) => {
                  // Determine row visual emphasis
                  const rowClass = isOutOfStock
                    ? 'bg-rose-50/50 hover:bg-rose-50/80 transition-colors'
                    : isBelowMin
                    ? 'bg-amber-50/40 hover:bg-amber-50/70 transition-colors'
                    : 'hover:bg-slate-50/70 transition-colors';

                  return (
                    <tr key={product.id} className={`${rowClass} cursor-pointer`} onClick={() => setDetailsProduct(product)} title="اضغط لعرض تفاصيل الصنف">
                      <td className="py-3 px-4">
                        <button type="button" onClick={(e) => { e.stopPropagation(); setDetailsProduct(product); }} className="flex items-center gap-3 text-right" aria-label={`تفاصيل ${product.name}`}>
                          <div className="w-10 h-10 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200 relative">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold">
                                {product.name.slice(0, 1)}
                              </div>
                            )}
                            {isOutOfStock && (
                              <div className="absolute inset-0 bg-rose-900/60 flex items-center justify-center text-white font-bold text-[9px]">
                                نفد
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 leading-tight">
                                {product.name}
                              </span>
                              {isBelowMin && (
                                <span
                                  title={`تنبيه: انخفض المخزون الحالي (${quantity}) عن حد الأمان (${minThreshold})`}
                                  className="inline-flex items-center text-red-600 shrink-0"
                                >
                                  <AlertCircle className="w-4 h-4 text-red-600" />
                                </span>
                              )}
                            </div>
                            {isBelowMin && (
                              <span className="text-[10px] text-red-700 font-medium block mt-0.5">
                                انخفض عن حد الأمان ({minThreshold}) · بحاجة لتوريد (+{Math.max(1, minThreshold - quantity)} {product.unit})
                              </span>
                            )}
                          </div>
                        </button>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-800 font-medium block">{product.category}</span>
                        <span className="text-[11px] text-slate-500 font-mono">({product.unit})</span>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-600" onClick={(e) => e.stopPropagation()}>
                        <CopyBarcodeButton code={product.barcode} className="text-slate-900" />
                        <div className="text-[10px] text-slate-400 select-none">{product.sku}</div>
                      </td>

                      {canViewCogs && (
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {product.purchaseCost.toLocaleString()} {product.costCurrency}
                      </td>
                      )}

                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-slate-900">{product.sellingPriceSdg.toLocaleString()} ج.س</div>
                        {product.isTaxExempt ? (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-sans font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            معفى ضريبياً
                          </span>
                        ) : (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-sans font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            خاضع {product.customTaxRate ? `${product.customTaxRate}%` : 'للضريبة'}
                          </span>
                        )}
                      </td>

                      {/* Current Stock */}
                      <td className="py-3 px-4 font-mono font-bold text-base">
                        <span
                          className={
                            isOutOfStock
                              ? 'text-rose-700'
                              : isBelowMin
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }
                        >
                          {quantity.toLocaleString()}
                        </span>
                        <span className="text-[11px] font-sans text-slate-500 mr-1 font-normal">
                          {product.unit}
                        </span>
                      </td>

                      {/* Minimum Stock Threshold */}
                      <td className="py-3 px-4 font-mono text-slate-700 font-semibold">
                        <span>{product.minStockAlert.toLocaleString()}</span>
                        <span className="text-[10px] font-sans text-slate-400 mr-1 font-normal">حد أدنى</span>
                      </td>

                      {/* Visual Stock Meter */}
                      <td className="py-3 px-4 min-w-[120px]">
                        <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isOutOfStock
                                ? 'w-0'
                                : isBelowMin
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(isOutOfStock ? 0 : 8, stockRatio))}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] font-mono mt-1 text-slate-500">
                          <span>{stockRatio}% من الحد</span>
                          {isBelowMin && (
                            <span className="text-amber-700 font-bold font-sans">ناقص</span>
                          )}
                        </div>
                      </td>

                      {/* Alert State with Explicit Badge */}
                      <td className="py-3 px-4">
                        {isOutOfStock ? (
                          <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                            <span>نفاد تام (رصيد 0)</span>
                          </div>
                        ) : isBelowMin ? (
                          <div className="flex items-center gap-1.5 text-amber-800 font-bold">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>دون الحد الأدنى</span>
                          </div>
                        ) : isApproaching ? (
                          <div className="text-slate-600 text-[11px]">
                            <span>يقترب من حد الطلب</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>رصيد آمن وكافٍ</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => {
                            // If low stock, prefill adjustment with the shortage delta
                            const suggestedDelta = isBelowMin || isOutOfStock ? product.minStockAlert * 2 - quantity : 10;
                            setAdjustDelta(suggestedDelta.toString());
                            setAdjustReason(
                              isBelowMin || isOutOfStock
                                ? `إعادة تعزيز المخزون لبلوغ حد الأمان (${product.minStockAlert})`
                                : 'تسوية جرد دوري'
                            );
                            setAdjustingProduct({
                              product,
                              currentQty: quantity,
                              branchId: selectedBranchId || branches[0]?.id || 'branch_kht_main',
                            });
                          }}
                          className={`px-2.5 py-1 text-xs rounded font-semibold whitespace-nowrap transition-colors ${
                            isOutOfStock
                              ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs'
                              : isBelowMin
                              ? 'bg-amber-600 text-white hover:bg-amber-700 shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isOutOfStock || isBelowMin ? 'تعزيز المخزون' : 'تسوية جردية'}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {productStockRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <p>ما في صنف مطابق للبحث.</p>
                      {looksLikeBarcode(searchQuery) && canEditPrices && (
                        <button
                          type="button"
                          onClick={() => {
                            updateNewBarcode(pastedBarcode(searchQuery));
                            setIsAddModalOpen(true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          <Plus className="w-4 h-4" />
                          أضف الصنف بباركود {pastedBarcode(searchQuery)}
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Movements Log */
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">التاريخ والوقت</th>
                  <th className="py-3 px-4">الصنف</th>
                  <th className="py-3 px-4">نوع الحركة</th>
                  <th className="py-3 px-4">الكمية</th>
                  <th className="py-3 px-4">الرصيد بعد الحركة</th>
                  <th className="py-3 px-4">المسؤول</th>
                  <th className="py-3 px-4">السبب / الملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {new Date(m.timestamp).toLocaleString('ar-SD')}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{m.productName}</td>
                    <td className="py-3 px-4">
                      {m.type === 'purchase_receive' && <span className="text-emerald-700">استلام مشتريات</span>}
                      {m.type === 'sale_deduction' && <span className="text-slate-600">بيع كاشير</span>}
                      {m.type === 'transfer_out' && <span className="text-amber-700">ترحيل صادر لفرع</span>}
                      {m.type === 'transfer_in' && <span className="text-blue-700">ترحيل وارد من فرع</span>}
                      {m.type === 'adjustment' && <span className="text-purple-700">تسوية جرد</span>}
                      {m.type === 'damage_expired' && <span className="text-rose-700">تالف / منتهي</span>}
                      {m.type === 'return_refund' && <span className="text-emerald-700">مرتجع مبيعات</span>}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold">
                      <span className={m.quantityDelta > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                        {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{m.balanceAfter}</td>
                    <td className="py-3 px-4 text-slate-700">{m.actorName}</td>
                    <td className="py-3 px-4 text-slate-500">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================================
          ADD PRODUCT MODAL
          ========================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddProduct}
            className="bg-white rounded-xl w-full max-w-lg overflow-hidden shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">إضافة صنف جديد لدليل المنتجات</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto overflow-x-hidden">
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2">
                <p className="font-bold text-emerald-600 flex items-center gap-1.5"><Barcode className="w-4 h-4" /> إضافة بالباركود</p>
                <p className="text-slate-500">امسح أو أدخل الباركود للبحث عن بيانات الصنف في قواعد عامة عبر الإنترنت.</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text" value={newBarcode} inputMode="numeric" autoComplete="off" autoCapitalize="off" autoCorrect="off" dir="ltr"
                    onChange={(e) => updateNewBarcode(e.target.value)}
                    onPaste={(e) => {
                      const code = pastedBarcode(e.clipboardData.getData('text'));
                      if (!code) return;
                      e.preventDefault(); updateNewBarcode(code); void lookupBarcode(code);
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void lookupBarcode(newBarcode); } }}
                    placeholder="رقم الباركود" aria-label="رقم الباركود"
                    className="min-w-0 flex-1 px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                  <button type="button" onClick={() => setBarcodeScannerTarget('new')} title="مسح الباركود بالكاميرا" aria-label="مسح الباركود بالكاميرا"
                    className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shrink-0"><Camera className="w-4 h-4" /></button>
                  <button type="button" onClick={() => void lookupBarcode(newBarcode)} disabled={lookupState?.kind === 'loading'}
                    className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold rounded-lg shrink-0">بحث</button>
                </div>
                {lookupState && <div role="status" className={`rounded-lg p-2 leading-relaxed ${lookupState.kind === 'found' ? 'bg-emerald-500/15 text-emerald-700' : lookupState.kind === 'existing' ? 'bg-amber-500/15 text-amber-700' : 'bg-slate-500/10 text-slate-600'}`}>
                  {lookupState.kind === 'loading' && <Loader2 className="w-3.5 h-3.5 inline animate-spin me-1" />}
                  {lookupState.message}
                  {lookupState.source && lookupState.sourceUrl && <> المصدر: <a className="underline" href={lookupState.sourceUrl} target="_blank" rel="noreferrer">{lookupState.source}</a>.</>}
                  {lookupState.kind === 'existing' && <button type="button" className="underline font-bold block mt-1" onClick={() => { setSearchQuery(newBarcode); setIsAddModalOpen(false); }}>عرض الصنف في المخزون</button>}
                </div>}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم المنتج التجاري الكامل:</label>
                <input
                  type="text"
                  required
                  value={newProductName}
                  onChange={(e) => setNewProductName(e.target.value)}
                  placeholder="مثال: زيت صباح نقي 4.5 لتر"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">التصنيف:</label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="relative">
                  <label className="block font-semibold text-slate-700 mb-1">الوحدة:</label>
                  <button
                    type="button"
                    onClick={() => setShowUnitPicker((v) => !v)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-right flex items-center justify-between"
                  >
                    <span className={newUnit ? 'text-slate-800' : 'text-slate-400'}>{newUnit || 'اختر الوحدة'}</span>
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${showUnitPicker ? 'rotate-180' : ''}`} />
                  </button>

                  {showUnitPicker && (
                    <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl">
                      <div className="max-h-48 overflow-y-auto p-1">
                        {unitList.map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => { setNewUnit(u); setShowUnitPicker(false); }}
                            className={`w-full text-right px-3 py-1.5 rounded-lg text-[12.5px] ${
                              newUnit === u ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-100 text-slate-700'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                      <div className="border-t border-slate-200 p-1.5 flex gap-1.5">
                        <input
                          value={customUnit}
                          onChange={(e) => setCustomUnit(e.target.value)}
                          placeholder="وحدة أخرى..."
                          className="flex-1 px-2 py-1.5 text-[12px] border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const v = customUnit.trim();
                            if (!v) return;
                            setUnitList((prev) => mergeUnit(prev, v));
                            setNewUnit(v);
                            setCustomUnit('');
                            setShowUnitPicker(false);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-[12px] font-bold"
                        >
                          إضافة
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">رمز SKU:</label>
                <input
                  type="text"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="توليد تلقائي"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {/* صف الأسعار: يلتف على الشاشات الضيقة بدل قص الأرقام */}
              <div className={canViewCogs ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                {canViewCogs && (
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">سعر التكلفة:</label>
                  <input
                    type="number"
                    required
                    inputMode="numeric"
                    value={newPurchaseCost}
                    onChange={(e) => setNewPurchaseCost(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-2 font-mono text-[13px] border border-slate-300 rounded-lg"
                  />
                </div>
                )}
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1 whitespace-nowrap">سعر البيع (ج.س):</label>
                  <input
                    type="number"
                    required
                    inputMode="numeric"
                    value={newSellingPrice}
                    onChange={(e) => setNewSellingPrice(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-2 font-mono text-[13px] font-bold text-emerald-800 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="min-w-0 col-span-2 sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1 whitespace-nowrap">حد تنبيه النواقص:</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={newMinAlert}
                    onChange={(e) => setNewMinAlert(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-2 font-mono text-[13px] border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">أقل كمية للطلب من هذا الصنف (اختياري):</label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={newMinOrderQty}
                  onChange={(e) => setNewMinOrderQty(e.target.value)}
                  placeholder="مثال: 10 — اتركه فارغاً لبلا حد"
                  className="w-full px-3 py-2 font-mono text-[13px] border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">الرصيد الافتتاحي في هذا الفرع:</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={newInitialStock}
                  onChange={(e) => setNewInitialStock(e.target.value)}
                  className="w-full px-3 py-2 font-mono text-[14px] border border-slate-300 rounded-lg"
                />
              </div>

              {/* تواريخ الإنتاج والانتهاء */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">تاريخ الإنتاج:</label>
                  <input
                    type="date"
                    value={newProductionDate}
                    onChange={(e) => setNewProductionDate(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-2 font-mono text-[12.5px] border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">تاريخ الانتهاء:</label>
                  <input
                    type="date"
                    value={newExpiryDate}
                    min={newProductionDate || undefined}
                    onChange={(e) => setNewExpiryDate(e.target.value)}
                    className="w-full min-w-0 px-2.5 py-2 font-mono text-[12.5px] border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
              {newProductionDate && newExpiryDate && (
                <p className="-mt-1 text-[10.5px] text-slate-500">
                  الصلاحية: {Math.max(0, Math.round((Date.parse(newExpiryDate) - Date.parse(newProductionDate)) / 86400000))} يوم
                </p>
              )}

              {/*
                على الجوال عمود واحد: الصور بعرض كامل والفيديو تحتها.
                كان `grid-cols-2` دائماً، فتزاحم عمودا الصور والفيديو في نصف
                الشاشة وتداخل نص «ستوديو/تصوير» مع عنوان «فيديو قصير».
              */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">صور الصنف (حتى 4):</label>
                  <ProductImagePicker
                    primary={newImageUrl}
                    extras={newImageUrls}
                    onPrimaryChange={setNewImageUrl}
                    onExtrasChange={setNewImageUrls}
                    onError={setMediaError}
                  />
                  {/* الوصف والعبوة والمقاسات: تعمل لكل الأصناف، والمقاسات اختيارية */}
                  <div className="mt-3 space-y-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">الوصف (اختياري):</label>
                      <textarea
                        value={newDescription}
                        onChange={(e) => setNewDescription(e.target.value)}
                        rows={2}
                        maxLength={1200}
                        placeholder="مثال: أرز مصري حبة طويلة، معبأ هذا الشهر، صلاحية 12 شهراً"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">العبوة/التعبئة (اختياري):</label>
                      <input
                        type="text"
                        value={newPackaging}
                        onChange={(e) => setNewPackaging(e.target.value)}
                        maxLength={120}
                        placeholder="كرتونة 24 حبة · كيس 5 كجم · علبة 12"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        السعر قبل الخصم (اختياري — يظهر مشطوباً مع نسبة الخصم):
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={newCompareAt}
                        onChange={(e) => setNewCompareAt(e.target.value)}
                        placeholder="اتركه فارغاً إن لم يكن هناك خصم"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">عرض فقط — الفاتورة والتحصيل يبقيان على سعر البيع.</p>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        المقاسات/الخيارات (اختياري — للأحذية والملابس أساساً):
                      </label>
                      <input
                        type="text"
                        value={newVariants}
                        onChange={(e) => setNewVariants(e.target.value)}
                        placeholder="40, 41, 42 أو أحمر، أزرق"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">اتركه فارغاً للأصناف التي لا تُقاس (بقالة، تلفونات، مواد تموينية).</p>
                    </div>
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">
                    فيديو قصير (حتى {PRODUCT_VIDEO_MAX_SECONDS} ثوانٍ):
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-2 py-3 cursor-pointer min-h-[7.5rem]">
                    {newVideoUrl ? (
                      <video src={newVideoUrl} className="max-h-24 w-full rounded-lg" muted playsInline />
                    ) : mediaBusy === 'video' ? (
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                    ) : (
                      <>
                        <Video className="w-6 h-6 text-emerald-600" />
                        <span className="font-bold text-slate-700 text-center leading-tight">اختر فيديو قصير جداً</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        pickProductVideo(e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {newVideoUrl && (
                    <button type="button" onClick={() => setNewVideoUrl('')} className="mt-1 text-[10px] text-rose-600 font-bold">
                      حذف الفيديو
                    </button>
                  )}
                </div>
              </div>
              {mediaError && (
                <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-800">
                  {mediaError}
                </p>
              )}

              {/* خدمة أم صنف مخزوني: الخدمة لا رصيد لها فلا تُخصم ولا يُرفض بيعها */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-slate-800 text-[11px]">تتبّع هذا الصنف في المخزون</span>
                  <input
                    type="checkbox"
                    checked={newTrackInventory}
                    onChange={(e) => setNewTrackInventory(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>
                <p className="text-[10px] text-slate-500 mt-1">
                  {newTrackInventory
                    ? 'يُخصم من رصيد الفرع عند كل بيعة، ويُمنع البيع عند نفاد الرصيد.'
                    : 'خدمة (استشارة، توصيل، اشتراك…): تُباع بلا رصيد ولا تُخصم من المخزون.'}
                </p>
              </div>

              {/* VAT (ضريبة القيمة المضافة) Settings per Product */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 text-[11px]">حالة ضريبة القيمة المضافة (VAT):</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newIsTaxExempt}
                      onChange={(e) => setNewIsTaxExempt(e.target.checked)}
                      className="w-4 h-4 accent-amber-600 rounded"
                    />
                    <span className="font-semibold text-amber-800 text-[11px]">معفى من ضريبة القيمة المضافة</span>
                  </label>
                </div>

                {!newIsTaxExempt ? (
                  <div className="flex items-center gap-2 text-[11px] text-slate-600 pt-1">
                    <span>نسبة الضريبة المخصصة % (اختياري، اترك فارغاً لتطبيق النسبة الافتراضية للمنشأة):</span>
                    <input
                      type="number"
                      placeholder="افتراضي (15%)"
                      value={newCustomTaxRate}
                      onChange={(e) => setNewCustomTaxRate(e.target.value)}
                      className="w-24 px-2 py-1 font-mono text-[11px] border border-slate-300 rounded bg-white"
                    />
                  </div>
                ) : (
                  <p className="text-[10px] text-amber-700">
                    هذا الصنف معفى بنسبة 0% ولن تُحتسب عليه أي ضريبة في فواتير الكاشير.
                  </p>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !!mediaBusy}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm disabled:opacity-50"
              >
                حفظ المنتج
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          STOCK ADJUSTMENT MODAL
          ========================================================================= */}
      {adjustingProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustStock}
            className="bg-white rounded-xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">تسوية رصيد مخزني</h3>
                <p className="text-[11px] text-slate-400">{adjustingProduct.product.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustingProduct(null)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex justify-between">
                <span className="text-slate-600 font-semibold">الرصيد الحالي المسجل بالفرع:</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {adjustingProduct.currentQty} {adjustingProduct.product.unit}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">نوع التسوية:</label>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="adjustment">تسوية جردية عامة (زيادة أو نقص)</option>
                  <option value="damage_expired">إتلاف بضاعة منتهية الصلاحية أو مكسورة</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  كمية التعديل (موجب للإضافة، سالب للخصم):
                </label>
                <input
                  type="number"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="مثال: -5 أو +10"
                  className="w-full px-3 py-2 text-base font-bold font-mono border border-slate-300 rounded-lg"
                />
                <span className="text-[11px] text-slate-500 mt-1 block">
                  الرصيد الجديد المتوقع سيكون:{' '}
                  <strong className="font-mono text-slate-900">
                    {adjustingProduct.currentQty + (Number(adjustDelta) || 0)}
                  </strong>
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">سبب التسوية الإلزامي:</label>
                <textarea
                  required
                  rows={2}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="اذكر السبب للتدقيق والرقابة المالية..."
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustingProduct(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm"
              >
                تطبيق التسوية
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          SIDE ALERT PANEL (لوحة تنبيهات النواقص وتجاوز حد إعادة الطلب)
          ========================================================================= */}
      {isAlertPanelOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Backdrop */}
          <div
            onClick={() => setIsAlertPanelOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
          />

          {/* Slide-in Drawer Container */}
          <div className="relative w-full max-w-lg bg-white h-full shadow-2xl flex flex-col z-10 border-s border-slate-200 animate-in slide-in-from-left duration-300">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm">لوحة تنبيهات النواقص وإعادة الطلب</h3>
                    <span className="text-[11px] font-mono bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded-full">
                      {deficitProducts.length} أصناف
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    الأصناف التي تجاوزت حد الأمان وبحاجة لإصدار أمر شراء عاجل
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAlertPanelOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Bulk Action Banner */}
            <div className="p-4 bg-amber-50/90 border-b border-amber-200 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-amber-950">
                <span className="font-bold block">إجراء توريد سريع:</span>
                <span className="text-[11px] text-amber-900">
                  يمكنك إنشاء أمر شراء مجمع لكافة الأصناف الناقصة دفعة واحدة.
                </span>
              </div>
              <button
                onClick={openBulkPoForDeficitItems}
                disabled={deficitProducts.length === 0}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>طلب شراء جماعي</span>
              </button>
            </div>

            {/* Products List in Side Panel */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {deficitProducts.length === 0 ? (
                <div className="py-16 text-center text-slate-400 space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">المخزون في حالة ممتازة!</p>
                  <p className="text-xs">لا توجد حالياً أي منتجات تجاوزت حد إعادة الطلب الأدنى.</p>
                </div>
              ) : (
                deficitProducts.map((row) => {
                  const prod = row.product;
                  const shortage = Math.max(1, row.minThreshold - row.quantity);
                  const suggestedOrder = Math.max(row.minThreshold, row.minThreshold * 2 - row.quantity);
                  const estCost = suggestedOrder * prod.purchaseCost;

                  return (
                    <div
                      key={prod.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-amber-400 hover:shadow-sm transition-all space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200 relative">
                          {prod.imageUrl ? (
                            <img src={prod.imageUrl} alt={prod.name} className="w-full h-full object-cover"  referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-bold text-slate-400">
                              {prod.name.slice(0, 1)}
                            </div>
                          )}
                          {row.isOutOfStock && (
                            <div className="absolute inset-0 bg-rose-900/70 flex items-center justify-center text-white font-bold text-[9px]">
                              نفد
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-bold text-xs text-slate-900 truncate">{prod.name}</h4>
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          </div>
                          <div className="mt-0.5">
                            <CopyBarcodeButton code={prod.barcode} compact className="text-slate-800" />
                          </div>
                        </div>
                      </div>

                      {/* Stock stats grid */}
                      <div className="grid grid-cols-3 gap-2 p-2 bg-slate-50 rounded-lg text-center font-mono text-[11px] border border-slate-100">
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">الرصيد المتاح</span>
                          <span className={`font-bold ${row.isOutOfStock ? 'text-rose-700' : 'text-amber-700'}`}>
                            {row.quantity} {prod.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">حد إعادة الطلب</span>
                          <span className="font-bold text-slate-700">
                            {row.minThreshold} {prod.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-sans">مقدار النقص</span>
                          <span className="font-bold text-rose-700">
                            -{shortage} {prod.unit}
                          </span>
                        </div>
                      </div>

                      {/* Cost & Direct Purchase Action */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="text-[11px]">
                          <span className="text-slate-500 block">التكلفة التقديرية للتعزيز:</span>
                          <span className="font-mono font-bold text-slate-900">
                            {estCost.toLocaleString()} ج.س
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono mr-1">
                            ({suggestedOrder} {prod.unit})
                          </span>
                        </div>

                        <button
                          onClick={() => openDirectPoForItem(row)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إنشاء أمر شراء مباشر</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          DIRECT PURCHASE ORDER MODAL (إنشاء أمر شراء مباشر)
          ========================================================================= */}
      {isPoModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDirectPo}
            className="bg-white rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-emerald-800 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-sm">إنشاء أمر شراء وتوريد مباشر للمخزون</h3>
                  <p className="text-[11px] text-emerald-200 mt-0.5">
                    سيتم قيد أمر الشراء واستلام الأصناف مباشرة وإضافتها لأرصدة الفرع
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPoModalOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Fields */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Branch selection */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الفرع المستلم:</label>
                  <select
                    value={poBranchId}
                    onChange={(e) => setPoBranchId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* PO / Invoice Number */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">رقم أمر الشراء / الفاتورة:</label>
                  <input
                    type="text"
                    required
                    value={poInvoiceNo}
                    onChange={(e) => setPoInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 font-mono font-semibold border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* عملة الشراء + سعر الصرف من السوق */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">عملة فاتورة المورد:</label>
                  <select
                    value={poCurrency}
                    onChange={(e) => setPoCurrency(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
                  >
                    <option value="SDG">جنيه سوداني (SDG)</option>
                    {Object.keys(marketRates.buy)
                      .concat(Object.keys(marketRates.sell))
                      .filter((c, i, a) => c !== 'SDG' && a.indexOf(c) === i)
                      .sort()
                      .map((c) => (
                        <option key={c} value={c}>
                          {c} — شراء {fmtRate(marketRateFor(marketRates, c, 'buy'))} ج.س
                        </option>
                      ))}
                  </select>
                </div>
                {poCurrency !== 'SDG' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      سعر الصرف (ج.س لكل 1 {poCurrency}) — سعر الشراء من السوق:
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={poRate || ''}
                      onChange={(e) => {
                        setPoRateTouched(true);
                        setPoRate(Number(e.target.value) || 0);
                      }}
                      className="w-full px-3 py-2 font-mono font-bold border border-slate-300 rounded-lg"
                    />
                    <div className="mt-1 flex items-center gap-1">
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-black ${
                          poRateTouched ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {poRateTouched ? 'إدخال يدوي' : 'سعر السوق تلقائي'}
                      </span>
                      {poRateTouched && (
                        <button
                          type="button"
                          onClick={() => {
                            setPoRateTouched(false);
                            const live = marketRateFor(marketRates, poCurrency, 'buy');
                            if (live) setPoRate(live);
                          }}
                          className="rounded bg-sky-100 px-1 py-0.5 text-[9px] font-black text-sky-800 underline"
                        >
                          رجوع لسعر السوق
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <RateSourceLine
                meta={marketRates.meta}
                refreshing={ratesRefreshing}
                onRefresh={() => void refreshMarketRates(true)}
              />

              {/* Supplier Selection */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم المورد / شركة التوريد:</label>
                <input
                  type="text"
                  required
                  value={poSupplier}
                  onChange={(e) => setPoSupplier(e.target.value)}
                  placeholder="أدخل اسم المورد أو اختر من المقترحات أدناه..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] text-slate-400">متاجر المنصة (توريد):</span>
                  <button
                    type="button"
                    onClick={loadPlatformSuppliers}
                    className="text-[10px] text-sky-700 font-bold underline"
                  >
                    تحديث
                  </button>
                  {platformSuppliers.length === 0 ? (
                    <span className="text-[10px] text-slate-500">
                      لا يوجد مورد/جملة متاح لحسابك الآن — يُضاف عندما تُصنَّف المتاجر من لوحة المنصة.
                    </span>
                  ) : (
                    platformSuppliers.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setPoSupplier(src.name)}
                        className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                          poSupplier === src.name
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {src.name}
                        <span className="opacity-70"> · {src.accountSegment === 'supplier' ? 'مورد' : 'جملة'}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Items List Table */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  أصناف التوريد والكميات المطلوبة ({poItems.length} أصناف):
                </label>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full min-w-[560px] text-right text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">الصنف</th>
                        <th className="py-2 px-3">الرصيد / الحد</th>
                        <th className="py-2 px-3 w-24">الكمية المطلوبة</th>
                        <th className="py-2 px-3 w-28">
                          سعر التكلفة ({poCurrency === 'SDG' ? 'ج.س' : poCurrency})
                        </th>
                        <th className="py-2 px-3">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {poItems.map((item, idx) => (
                        <tr key={item.productId} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {item.productName}
                            <span className="text-[10px] text-slate-400 block font-normal">({item.unit})</span>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                            <span className="text-rose-700 font-bold">{item.currentStock}</span> / {item.reorderPoint}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min="1"
                              required
                              value={item.orderQuantity}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value) || 1);
                                setPoItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, orderQuantity: val } : it))
                                );
                              }}
                              className="w-20 px-2 py-1 text-center font-mono font-bold border border-slate-300 rounded"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min="0"
                              required
                              value={item.unitCostSdg}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setPoItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, unitCostSdg: val } : it))
                                );
                              }}
                              className="w-24 max-w-full px-2 py-1 text-center font-mono font-bold border border-slate-300 rounded"
                            />
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {(item.orderQuantity * item.unitCostSdg).toLocaleString()}{' '}
                            {poCurrency === 'SDG' ? 'ج.س' : poCurrency}
                            {poCurrency !== 'SDG' && poRate > 1 && (
                              <span className="block text-[10px] font-normal text-slate-500">
                                = {(Math.round(item.orderQuantity * item.unitCostSdg * poRate)).toLocaleString()} ج.س
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Total Order Summary */}
              <div className="bg-slate-900 text-white p-3.5 rounded-xl flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-xs text-slate-300 block">إجمالي قيمة أمر الشراء:</span>
                  <span className="text-[11px] text-slate-400">
                    {poItems.reduce((acc, it) => acc + it.orderQuantity, 0)} قطعة / عبوة إجمالية
                  </span>
                </div>
                <div className="font-mono text-lg sm:text-xl font-bold text-emerald-400 whitespace-nowrap">
                  {poItems.reduce((acc, it) => acc + it.orderQuantity * it.unitCostSdg, 0).toLocaleString()}{' '}
                  {poCurrency === 'SDG' ? 'ج.س' : poCurrency}
                  {poCurrency !== 'SDG' && poRate > 1 && (
                    <span className="block text-[11px] font-normal text-emerald-200">
                      = {(Math.round(poItems.reduce((acc, it) => acc + it.orderQuantity * it.unitCostSdg, 0) * poRate)).toLocaleString()} ج.س
                    </span>
                  )}
                </div>
              </div>

              {/* Payment Status & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">حالة السداد للمورد:</label>
                  <select
                    value={poPaymentStatus}
                    onChange={(e) => setPoPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="paid">مدفوع نقداً / تحويل فوري</option>
                    <option value="partial">سداد جزئي</option>
                    <option value="credit">آجل على الحساب (Credit)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ملاحظات أمر التوريد:</label>
                  <input
                    type="text"
                    value={poNotes}
                    onChange={(e) => setPoNotes(e.target.value)}
                    placeholder="ملاحظات التسليم أو رقم السند..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsPoModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isPoSubmitting}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isPoSubmitting ? 'جاري تأكيد التوريد...' : 'تأكيد واستلام أمر الشراء بالمخزون'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* تقرير الصلاحية */}
      {expiryOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="bg-rose-700 text-white px-4 py-3 flex items-center justify-between">
              <div>
                <h3 className="text-[13.5px] font-black">تقرير الصلاحية</h3>
                <p className="text-[10.5px] text-rose-100 mt-0.5">الأصناف المنتهية والقريبة من الانتهاء</p>
              </div>
              <button onClick={() => setExpiryOpen(false)} className="rounded-lg bg-white/15 p-1.5" aria-label="إغلاق">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-700">خلال</span>
              {[7, 30, 60, 90].map((d) => (
                <button
                  key={d}
                  onClick={() => setExpiryDays(d)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                    expiryDays === d ? 'bg-rose-700 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {d} يوم
                </button>
              ))}
              <button onClick={() => void loadExpiryReport(expiryDays)} className="text-[11px] font-bold text-sky-700 underline">
                تحديث
              </button>
              <button
                onClick={printExpiryReport}
                className="mr-auto rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[11px] font-black flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" /> طباعة / PDF
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {expiryLoading ? (
                <p className="text-center text-[12px] text-slate-500 py-8">جاري التحضير…</p>
              ) : !expiryData ? (
                <p className="text-center text-[12px] text-slate-500 py-8">تعذّر تحميل التقرير.</p>
              ) : expiryData.expired.length + expiryData.soon.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-[12.5px] font-bold text-emerald-800">لا أصناف منتهية أو قريبة من الانتهاء خلال {expiryDays} يوم.</p>
                  {expiryData.totals?.noDate > 0 && (
                    <p className="text-[10.5px] text-slate-500 mt-1">{expiryData.totals.noDate} صنف بلا تاريخ انتهاء — أضف التواريخ ليظهر في التقرير.</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2 text-center">
                      <div className="text-[10px] font-bold text-rose-800">منتهية</div>
                      <div className="font-mono text-[15px] font-black text-rose-700">{expiryData.totals.expired}</div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2 text-center">
                      <div className="text-[10px] font-bold text-amber-800">قريبة</div>
                      <div className="font-mono text-[15px] font-black text-amber-700">{expiryData.totals.soon}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-center">
                      <div className="text-[10px] font-bold text-slate-700">قيمة معرّضة</div>
                      <div className="font-mono text-[12px] font-black text-slate-800">
                        {Number(expiryData.totals.expiringValueSdg || 0).toLocaleString('en-US')} ج.س
                      </div>
                    </div>
                  </div>

                  {[...expiryData.expired, ...expiryData.soon].map((r: any) => (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-2 ${r.state === 'expired' ? 'border-rose-300 bg-rose-50/60' : 'border-amber-300 bg-amber-50/60'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12px] font-black text-slate-900 truncate">{r.name}</div>
                          <div className="text-[10px] text-slate-600">
                            {r.category || '—'} · {r.unit || '—'} · رصيد {r.stock}
                          </div>
                          <div className="text-[10px] text-slate-600">
                            إنتاج: {r.productionDate || '—'} · انتهاء: {r.expiryDate}
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-lg px-1.5 py-0.5 text-[10px] font-black ${
                          r.state === 'expired' ? 'bg-rose-700 text-white' : 'bg-amber-600 text-white'
                        }`}>
                          {r.state === 'expired' ? `منتهي منذ ${Math.abs(r.daysLeft)} يوم` : `باقي ${r.daysLeft} يوم`}
                        </span>
                      </div>
                    </div>
                  ))}
                  {expiryData.totals?.noDate > 0 && (
                    <p className="text-[10px] text-slate-500 text-center pt-1">
                      {expiryData.totals.noDate} صنف بلا تاريخ انتهاء غير مشمول.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {detailsProduct && (() => {
        const branch = branches.find((b) => b.id === (selectedBranchId || currentBranch?.id)) || branches[0] || null;
        const stock = inventoryList.find((i) => i.productId === detailsProduct.id && i.branchId === branch?.id)?.quantity ?? 0;
        return <ProductDetailsModal key={detailsProduct.id} product={detailsProduct} branch={branch} stock={stock} stockReady={!isLoading} canEdit={canEditPrices} canViewCogs={canViewCogs}
          onClose={() => setDetailsProduct(null)} onChanged={() => { setDetailsProduct(null); onRefresh(); void loadData(); }} />;
      })()}

      {/* الاستيراد الجماعي للأصناف (CSV / لصق / صور دفتر) */}
      <CsvImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        branches={branches}
        currentBranch={currentBranch}
        onSuccess={(count) => {
          setIsImportOpen(false);
          onRefresh();
          void loadData();
          if (count > 0) setMsg({ type: 'success', text: `تم استيراد ${count} صنفاً بنجاح.` });
        }}
      />

      {/* Smart Inventory Audit Modal */}
      <InventoryAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        branch={currentBranch}
        branches={branches}
        products={products}
        onAuditCompleted={() => {
          loadData();
          onRefresh();
        }}
      />
      {liveCameraOpen && (
        <LiveCameraSheet
          onClose={() => setLiveCameraOpen(false)}
          onCapture={(file) => {
            setLiveCameraOpen(false);
            void pickProductImage(file);
          }}
        />
      )}
      <CameraBarcodeScanner
        isOpen={barcodeScannerTarget !== null}
        onClose={() => setBarcodeScannerTarget(null)}
        onScanSuccess={(code) => {
          if (barcodeScannerTarget === 'new') {
            updateNewBarcode(code);
            void lookupBarcode(code);
          } else if (barcodeScannerTarget === 'search') {
            setSearchQuery(code);
          }
          setBarcodeScannerTarget(null);
        }}
        submitLabel="اعتماد الكود"
      />
    </div>
  );
};
