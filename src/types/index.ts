/**
 * 'past_due' = المتجر يعمل لكن عليه مبلغ تمديد مؤجل يُسدَّد لاحقاً.
 * لا يوجد حالة «منتهٍ = موقوف»: طلب المالك أن تبقى الخدمة تعمل دائماً.
 */
export type TenantStatus = 'active' | 'trial' | 'past_due' | 'suspended';

export interface TenantSettings {
  /**
   * عدّاد «مشاهدات المعروضات» — كم مرة فُتحت صفحة معروضات المتجر في تطبيق
   * الجمهور. يُجمَّع في القاعدة لا في المتصفح حتى يراه التاجر من أي جهاز.
   */
  storeViews?: number;
  storeViewsLastAt?: string;
  receiptHeader: string;
  receiptFooter: string;
  allowNegativeStock: boolean;
  defaultMaxDiscountPct: number;
  zatcaQrEnabled: boolean;
  taxNumber?: string;
  commercialRegNo?: string;
  bankakAccount?: string;
  bankakAccountName?: string;
  bankakPhone?: string;
  costingMethod: 'weighted_average' | 'fifo';
  // VAT / Sales Tax settings
  vatEnabled?: boolean;
  defaultVatPct?: number; // e.g. 15%
  taxIdentificationNumber?: string;
  pricesIncludeVat?: boolean; // true = tax inclusive, false = tax added at checkout
  showVatBreakdown?: boolean;
  showTaxPerItem?: boolean;
  loyaltyRateSdgPerPoint?: number; // e.g. 1000 SDG = 1 point
  featuredProductIds?: string[];
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  tradeName: string;
  /** صاحب المتجر كما كتبه في طلب التسجيل — يُستخدم في شريط المستخدم */
  ownerName?: string;
  logo?: string;
  taxNumber?: string;
  phone: string;
  city: string;
  address: string;
  currency: string; // Base currency: 'SDG'
  /** نوع الحساب (يحدد الطبقة ومن يرى البضاعة). المتاجر القديمة تُعامل كقطاعي. */
  accountSegment?: AccountSegment;
  /** باقة VIP: تفتح للقطاعي التعامل مع المورد مباشرة */
  isVip?: boolean;
  /** نوع النشاط التجاري (بقالات، ملابس، مستلزمات...) — يُعرض بخط صغير تحت اسم المتجر */
  businessType?: string;
  status: TenantStatus;
  subscriptionPlanId: string;
  subscriptionExpiresAt: string;
  settings: TenantSettings;
  /**
   * جهات اتصال هذا المتجر: أرقامه وبريده وحساباته.
   * فارغة ⇒ تُعرض جهات اتصال المنصة كما هي (توافق خلفي).
   */
  contact?: {
    phones?: Array<{ raw: string; display: string; label: string }>;
    emails?: Array<{ address: string; label: string }>;
    socials?: Array<{ key: string; name: string; handle: string; url: string; accent: string; badge: string }>;
    updatedAt?: string;
  };
  createdAt: string;
  /** Hashed store access code — never store plaintext. */
  merchantCodeHash?: string;
  merchantCodeIssuedAt?: string;
  merchantCodeIssuedBy?: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  monthlyPriceSdg: number;
  maxBranches: number;
  maxEmployees: number;
  features: string[];
  isPopular?: boolean;
}

export type PaymentMethod = 'cash' | 'bankak' | 'fawry' | 'syberpay' | 'split';

export interface SubscriptionPayment {
  id: string;
  tenantId: string;
  planId: string;
  amountSdg: number;
  paymentMethod: 'bankak' | 'syberpay' | 'fawry';
  paymentRef: string;
  bankTransferSlipUrl?: string;
  status: 'pending_review' | 'approved' | 'rejected';
  /** أيام التمديد المطلوبة (افتراضي 30) — نظام التمديد بلا إيقاف */
  days?: number;
  /** الأيام التي أُضيفت فعلاً عند الاعتماد */
  approvedDays?: number;
  /** قيمة الأيام التي عمل فيها المتجر بعد الانتهاء وأُجّلت للخصم */
  deferredAmountSdg?: number;
  note?: string;
  submittedAt: string;
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: string;
}

/** كل دفعة/تجديد لاشتراك ظهور متجر في الشريط الرفيع. */
export interface StoreSpotPayment {
  id: string;
  tenantId: string;
  bannerId?: string;
  planId: string;
  days: number;
  amountSdg: number;
  paymentRef?: string;
  slipUrl?: string;
  status: 'pending_review' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  note?: string;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  isMain: boolean;
  isActive: boolean;
  createdAt: string;
}

export type EmployeeRole =
  | 'owner'
  | 'branch_manager'
  | 'cashier'
  | 'inventory_officer'
  | 'accountant'
  | 'auditor'
  | 'super_admin';

export interface Employee {
  id: string;
  tenantId: string;
  branchId?: string; // If undefined or 'all', can access all branches
  name: string;
  email: string;
  phone: string;
  role: EmployeeRole;
  /** Legacy plaintext field retained only for one-time lazy migration. */
  pin?: string;
  /** scrypt hash of the staff PIN. */
  pinHash?: string;
  pinVersion?: number;
  pinUpdatedAt?: string;
  /** هل استُخدم الرمز القديم الضعيف مرة واحدة (يُمنع بعدها حتى يُغيَّر)؟ */
  pinWasUsedOnce?: boolean;
  permissions: string[];
  maxDiscountPct: number;
  isActive: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  tenantId: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string; // e.g. 'حبة' | 'دستة' | 'كرتونة' | 'كجم' | 'لتر'
  purchaseCost: number;
  costCurrency: string; // e.g. 'SDG' | 'USD' | 'SAR'
  sellingPriceSdg: number;
  minStockAlert: number;
  minimumStock?: number; // alias for minStockAlert
  imageUrl?: string;
  /** فيديو قصير جداً للصنف (اختياري) */
  videoUrl?: string;
  isActive: boolean;
  isTaxExempt?: boolean; // Whether product is exempt from VAT
  customTaxRate?: number; // Custom VAT % override (if undefined, uses tenant default)
  /** false = service / non-stock item: never checked or deducted against inventory. Defaults to true. */
  trackInventory?: boolean;
  currentStock?: number;
  isPreOrderAllowed?: boolean;
  allowPreOrder?: boolean;
  costPriceSdg?: number;
  /** وصف الصنف — يُنسخ من صنف المصدر عند الربط */
  description?: string;
  /** صور إضافية (حتى 3 مع الأساسية = 4) — كل صنف: حذاء، تلفون، كيس أرز… */
  imageUrls?: string[];
  /** العبوة/التعبئة كما تُبيعها: «كرتونة 24 حبة»، «كيس 5 كجم»، «علبة 12» */
  packaging?: string;
  /** المقاسات/الخيارات (اختياري، للأحذية والملابس أساساً): «40,41,42» أو «أحمر،أزرق» */
  variants?: string[];
  /**
   * السعر قبل الخصم (ج.س) — إن كان أكبر من سعر البيع يُحسب الخصم تلقائياً
   * ويظهر مشطوباً بجانب السعر مع نسبة مئوية. لا يُستخدم في المحاسبة:
   * الفاتورة والتحصيل يعتمدان sellingPriceSdg فقط.
   */
  compareAtPriceSdg?: number;
  /** تاريخ الانتهاء/الصلاحية — يُنسخ من صنف المصدر عند الربط */
  expiryDate?: string;
  /** تاريخ الإنتاج — يُدخل عند إضافة الصنف ويُعرض مع تاريخ الانتهاء */
  productionDate?: string;
  /** أقل كمية مسموحة في طلب التوريد لهذا الصنف (0/غير محدد = بلا حد) */
  minOrderQty?: number;
  /** للقطاعي: الصنف مرتبط بمصدر (يُدار تلقائياً) */
  linkedToItemId?: string;
  /** معرّف سجل الربط إن وُجد */
  linkId?: string;
  createdAt: string;
}

/**
 * ربط صنف بين طبقتين (B2B Item Sync)
 * ---------------------------------------------------------------------------
 * التاجر الأدنى (retailer) يربط صنفه بصنف عند تاجر أعلى (wholesaler/supplier)
 * ويحدد هامش ربح نسبة %. بعد ذلك:
 *   • الاسم/الوصف/الوحدة/التصنيف/الصورة/تاريخ الصلاحية تُنسخ من المصدر تلقائياً.
 *   • سعر البيع = سعر المصدر + الهامش % (يتحدث مع أي تغيير عند المصدر).
 *   • لو عدّل التاجر سعره بيده: يبقى تعديله (priceMode='manual') ولا يُدهس،
 *     ويظهر له «معدّل يدوياً» مع زر إرجاع للسعر التلقائي.
 */
export type ItemLinkPriceMode = 'auto' | 'manual';

export interface ItemLink {
  id: string;
  /** تاجر القطاعي (المستفيد من الربط) */
  retailerId: string;
  /** صنف المصدر عند الجملة/المورد */
  sourceItemId: string;
  /** متجر المصدر */
  sourceTenantId: string;
  /** الصنف عند التاجر الأدنى (يُنشأ تلقائياً عند أول ربط) */
  retailerItemId: string;
  /** هامش الربح % فوق سعر المصدر */
  marginPercent: number;
  priceMode: ItemLinkPriceMode;
  lastSourcePriceSdg: number;
  lastSyncedPriceSdg: number;
  lastSyncedAt: string;
  createdAt: string;
  createdBy?: string;
}

export interface BranchInventory {
  id: string;
  tenantId: string;
  branchId: string;
  productId: string;
  quantity: number;
  minAlertQuantity: number;
  lastUpdated: string;
}

export interface InventoryAlert {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  productId: string;
  productName: string;
  sku: string;
  currentQuantity: number;
  reorderPoint: number;
  severity: 'critical' | 'warning';
  status: 'unread' | 'read' | 'dismissed';
  createdAt: string;
}

export type StockMovementType =
  | 'purchase_receive'
  | 'sale_deduction'
  | 'transfer_out'
  | 'transfer_in'
  | 'adjustment'
  | 'damage_expired'
  | 'return_refund';

export interface StockMovement {
  id: string;
  tenantId: string;
  branchId: string;
  productId: string;
  productName?: string;
  type: StockMovementType;
  quantityDelta: number; // can be positive or negative
  balanceAfter: number;
  costPerUnitSdg: number;
  totalValueSdg: number;
  referenceId?: string;
  actorName: string;
  reason: string;
  timestamp: string;
}

export type TransferStatus = 'requested' | 'dispatched' | 'received' | 'discrepancy_reported' | 'cancelled';

export interface TransferItem {
  productId: string;
  productName: string;
  requestedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  notes?: string;
}

export interface BranchTransfer {
  id: string;
  tenantId: string;
  transferNumber: string;
  sourceBranchId: string;
  sourceBranchName: string;
  targetBranchId: string;
  targetBranchName: string;
  status: TransferStatus;
  items: TransferItem[];
  notes?: string;
  createdBy: string;
  dispatchedBy?: string;
  receivedBy?: string;
  createdAt: string;
  dispatchedAt?: string;
  receivedAt?: string;
}

export type ShiftStatus = 'open' | 'closed' | 'reviewed';

export interface CashierShift {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingCashSdg: number;
  expectedCashSdg: number;
  actualCashSdg?: number;
  differenceSdg?: number; // actual - expected
  totalSalesSdg: number;
  totalCashSalesSdg: number;
  totalBankakSalesSdg: number;
  totalCardSalesSdg: number;
  salesCount: number;
  refundsCount: number;
  refundsTotalSdg: number;
  status: ShiftStatus;
  closeNotes?: string;
  supervisorReviewedBy?: string;
  supervisorReviewNotes?: string;
  reviewedAt?: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPriceSdg: number;
  discountSdg: number;
  totalSdg: number;
  costPerUnitSdg: number;
  notes?: string; // Quick order notes: 'بدون ثلج', 'تغليف هدايا', etc.
  isTaxExempt?: boolean;
  taxRate?: number;
  taxAmountSdg?: number;
  /** Actual amount paid for this line, VAT included, after invoice-level discount. */
  paidSdg?: number;
  invoiceDiscountShareSdg?: number;
}

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  city?: string;
  address?: string;
  taxNumber?: string; // الرقم الضريبي للعميل (للشركات)
  loyaltyPoints: number; // نقاط الولاء التراكمية
  totalPurchasesSdg: number; // إجمالي قيمة المشتريات
  invoicesCount: number; // عدد الفواتير
  notes?: string;
  createdAt: string;
  lastPurchaseAt?: string;
}

export interface MultiCurrencyPayment {
  currencyCode: string;
  currencyName: string;
  currencySymbol: string;
  exchangeRate: number; // 1 Foreign = exchangeRate SDG
  totalForeign: number;
  amountReceivedForeign?: number;
  changeForeign?: number;
  changeSdg?: number;
}

export interface Sale {
  id: string; // UUID (generated client-side for offline resilience or server-side)
  tenantId: string;
  branchId: string;
  branchName: string;
  shiftId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  items: SaleItem[];
  subtotalSdg: number;
  discountTotalSdg: number;
  taxTotalSdg: number;
  grandTotalSdg: number;
  paymentMethod: PaymentMethod;
  splitDetails?: {
    cashAmountSdg: number;
    bankakAmountSdg: number;
    fawryAmountSdg: number;
    cardAmountSdg: number;
  };
  multiCurrency?: MultiCurrencyPayment;
  paymentReference?: string; // e.g. Bankak transaction reference
  /** صورة إشعار التحويل (بنكك/بنكي) — خاصة: لا تُقرأ إلا للتاجر صاحب البيع والإدارة */
  paymentSlipUrl?: string;
  status: 'completed' | 'refunded' | 'partially_refunded';
  refundedAmountSdg?: number;
  cashierId: string;
  cashierName: string;
  isOfflineCreated: boolean;
  offlineSyncedAt?: string;
  /** Provisional number printed on the offline receipt, kept for traceability. */
  offlineInvoiceNumber?: string;
  /** Set when an offline sale's printed totals differ from the server recomputation. */
  offlineTotalsMismatch?: { printedGrandTotalSdg: number; serverGrandTotalSdg: number };
  createdAt: string;
}

export interface ThermalReceiptSettings {
  storeName: string;
  storeSubtitle: string;
  phone: string;
  address: string;
  taxNumber: string;
  commercialRegister: string;
  logoUrl?: string;
  footerMessage: string;
  secondaryFooter: string;
  defaultTemplate: '80mm' | '58mm' | 'a4';
  showQrCode: boolean;
  showCashierName: boolean;
  showKitchenNotes: boolean;
  showCustomerInfo: boolean;
  // VAT receipt presentation
  vatEnabled?: boolean;
  defaultVatPct?: number;
  showVatBreakdown?: boolean;
  showTaxPerItem?: boolean;
  pricesIncludeVat?: boolean;
  showLoyaltyPoints?: boolean;
}

export interface PosPrinterSettings {
  printerType: 'browser' | 'bluetooth' | 'network';
  bluetoothDeviceName?: string;
  networkIp?: string;
  networkPort?: number;
  autoPrintOnSale: boolean;
  /** a4 = فاتورة ورق كامل (طباعة/PDF من الجوال) — 58/80 = ورق حراري */
  paperWidth: '80mm' | '58mm' | 'a4';
  printCopies: number;
}

export interface ReturnRecord {
  id: string;
  tenantId: string;
  saleId: string;
  invoiceNumber: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    refundAmountSdg: number;
    taxRefundSdg?: number;
    taxAmountSdg?: number;
  }[];
  totalRefundSdg: number;
  taxRefundSdg?: number;
  creditNoteNumber?: string;
  /** Client-generated idempotency key: the same key never issues two credit notes. */
  refundRequestId?: string;
  requestId?: string;
  reason: string;
  createdAt: string;
}

export interface CurrencyConfig {
  code: string; // 'SDG' | 'USD' | 'SAR' | 'AED' | 'EUR' | 'QAR'
  name: string;
  symbol: string;
  /** Live parallel-market rate: 1 foreign unit = rateToSdg SDG. */
  rateToSdg: number;
  isBase: boolean;
  isActive: boolean;
  lastUpdated: string;
  /** Official bank rate, kept for reference only. */
  officialRate?: number;
  /** Parallel-market rate, shown to the user as the real trading price. */
  parallelRate?: number;
  /** 'parallel' | 'manual' — where rateToSdg came from. */
  rateSource?: 'parallel' | 'manual';
  /** Percentage move of the parallel price on the last refresh. */
  lastMovePercent?: number;
}

/** Snapshot of the parallel-market table pulled from the public sources. */
export interface CurrencyRatesSnapshot {
  rates: Array<{
    code: string;
    official: number | null;
    parallel: number | null;
    /** سعر البيع في السوق (الأعلى) */
    sell?: number;
    /** سعر الشراء في السوق (الأقل) */
    buy?: number;
  }>;
  source: string;
  /** رابط المقال الذي أُخذت منه الأرقام */
  sourceUrl: string;
  fetchedAt: string;
  /** وقت نشر المقال في المصدر — يفرّق «سعر اليوم» عن سعر أمس */
  sourceUpdatedAt?: string;
  stale?: boolean;
}

export interface CurrencyRateHistory {
  id: string;
  tenantId: string;
  currencyCode: string;
  oldRate: number;
  newRate: number;
  updatedBy: string;
  timestamp: string;
}

export interface StorefrontOrder {
  id: string;
  tenantId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: 'pickup' | 'delivery';
  pickupBranchId?: string;
  deliveryAddress?: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPriceSdg: number;
    totalSdg: number;
  }[];
  totalSdg: number;
  status: 'new' | 'preparing' | 'ready' | 'delivered' | 'cancelled';
  paymentStatus: 'unpaid' | 'paid_bankak' | 'paid_on_delivery';
  bankakRef?: string;
  notes?: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  category: 'رواتب' | 'إيجار' | 'كهرباء ومياه' | 'نقل وتفريغ' | 'صيانة' | 'إعاشة وضيافة' | 'إنترنت واتصالات' | 'أخرى';
  amountSdg: number;
  description: string;
  paidBy: string;
  receiptNumber?: string;
  createdAt: string;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  quantity: number;
  costInCurrency: number;
  currency: string;
  exchangeRate: number;
  costSdg: number;
}

export interface Purchase {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  supplierName: string;
  invoiceNumber: string;
  currency: string;
  exchangeRate: number;
  items: PurchaseItem[];
  totalCostSdg: number;
  paymentStatus: 'paid' | 'partial' | 'credit';
  notes?: string;
  createdBy: string;
  createdAt: string;
}

/**
 * طلب توريد بين متجرين (طبقات).
 * من التاجر (الأدنى) إلى المورد/الجملة (الأعلى): أصناف + كميات + سعر لحظة الطلب.
 * status: pending → accepted | rejected، ثم fulfilled عند وصول الطلب لمخزون الطالب.
 */
export interface SupplyOrderItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPriceSdg: number;
  totalSdg: number;
}

export interface SupplyOrder {
  id: string;
  orderNumber: string;
  buyerTenantId: string;
  buyerName: string;
  buyerPhone: string;
  sellerTenantId: string;
  sellerName: string;
  sellerSegment: AccountSegment;
  items: SupplyOrderItem[];
  totalSdg: number;
  status: 'pending' | 'accepted' | 'rejected' | 'fulfilled' | 'cancelled';
  note?: string;
  sellerNote?: string;
  /* طريقة ومكان الدفع + العملة (يحددها المشتري عند الطلب ويؤكدها المورد عند التسليم) */
  paymentMethod?: 'cash' | 'bankak' | 'bank_transfer' | 'credit';
  paymentCurrency?: string;
  paymentExchangeRate?: number;
  /** مصدر سعر الصرف: سوق موازي لحظة الإنشاء / جدول العملات / إدخال يدوي */
  paymentRateSource?: 'manual' | 'parallel' | 'table' | 'none';
  /* فاتورة المشتريات التي تُنشأ تلقائياً عند التسليم + وثيقة المورد */
  purchaseId?: string;
  /** رقم سند الموحّد، يُصدر مرة واحدة ويُعاد استخدامه في فاتورة المشتريات عند التسليم. */
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  /** مرجع قديم أدخله المورد؛ لا يستبدل رقم سند ولا رقم فاتورة المشتريات. */
  sellerInvoiceNumber?: string;
  sellerPhone?: string;
  sellerAddress?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export type AlbandarMainCategory =
  | 'cars'
  | 'real_estate'
  | 'electronics'
  | 'groceries'
  | 'livestock_crops'
  | 'furniture_home'
  | 'fashion'
  | 'services';

export interface AlbandarListing {
  id: string;
  title: string;
  description: string;
  category: AlbandarMainCategory;
  categoryNameAr: string;
  priceSdg: number;
  priceUsd?: number;
  city: string;
  state: string;
  condition: string;
  imageUrl: string;
  additionalImages?: string[];
  sellerName: string;
  sellerType: 'merchant' | 'individual' | 'showroom';
  sellerPhone: string;
  sellerWhatsapp: string;
  isVerifiedMerchant: boolean;
  tenantId?: string;
  branchId?: string;
  viewsCount: number;
  featured: boolean;
  createdAt: string;
  locationDetails?: string;
  bankakAccount?: string;
  /** بذرة تجريبية بلا بائع حقيقي — ما ينفتح واتساب كأنه محل */
  isDemo?: boolean;
}

export interface AlbandarShowroom {
  id: string;
  name: string;
  tradeName: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  whatsapp: string;
  logo: string;
  bannerImage: string;
  verified: boolean;
  rating: number;
  listingsCount: number;
  bio: string;
  bankakAccount?: string;
  tenantSlug?: string;
}

/** تقييم منتج — يُخزَّن على الخادم ليظهر لكل المتسوّقين لا في متصفح واحد */
export interface ProductReviewRecord {
  id: string;
  tenantId: string;
  productId: string;
  customerName: string;
  rating: number; // 1..5
  comment?: string;
  createdAt: string;
  isVerifiedPurchase: boolean;
}

// ==========================================
// Kitchen Display System (KDS) Types
// ==========================================
export type KitchenStatus = 'pending' | 'preparing' | 'ready' | 'completed';

export interface KitchenTicketItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  notes?: string;
  status: KitchenStatus;
}

export interface KitchenTicket {
  id: string;
  saleId: string;
  invoiceNumber: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  customerName?: string;
  orderType: 'dine_in' | 'takeaway' | 'quick_order' | 'delivery';
  items: KitchenTicketItem[];
  status: KitchenStatus;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// Recurring Expenses (المصروفات الدورية)
// ==========================================
export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface RecurringExpense {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  title: string;
  category: 'رواتب' | 'إيجار' | 'كهرباء ومياه' | 'نقل وتفريغ' | 'صيانة' | 'إعاشة وضيافة' | 'إنترنت واتصالات' | 'أخرى';
  amountSdg: number;
  frequency: RecurringFrequency;
  dayOfMonth?: number; // e.g. 1st or 25th of month
  dayOfWeek?: number; // 0=Sunday, 6=Saturday
  nextDueDate: string; // ISO date string YYYY-MM-DD
  lastPostedDate?: string;
  autoPost: boolean; // Automatically post to expenses on due date
  isActive: boolean;
  notes?: string;
  createdAt: string;
}

// ==========================================
// Promotional Offers System (العروض الترويجية)
// ==========================================
export type PromotionType = 'buy_x_get_y' | 'qty_discount_pct' | 'cart_fixed_discount';

export interface PromotionRule {
  id: string;
  tenantId: string;
  title: string;
  description?: string;
  type: PromotionType;
  // Rule details
  buyProductId?: string;
  buyProductName?: string;
  buyQuantity?: number;
  freeProductId?: string;
  freeProductName?: string;
  freeQuantity?: number;
  // Tier / Quantity discount rule
  productId?: string;
  productName?: string;
  minQuantity?: number;
  discountPct?: number;
  // Cart total discount rule
  minCartTotalSdg?: number;
  discountAmountSdg?: number;
  // Validity & Status
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  createdAt: string;
}

// ==========================================
// Smart Inventory Audit System (تدقيق وجرد المخزون الذكي بالهاتف)
// ==========================================
export type InventoryAuditStatus = 'in_progress' | 'completed' | 'cancelled';
export type InventoryDiscrepancyStatus = 'matched' | 'deficit' | 'surplus' | 'uncounted';

export interface InventoryAuditItem {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  systemQuantity: number;      // الكمية المسجلة بالنظام
  actualQuantity: number;      // الكمية الفعلية المحصية
  difference: number;          // actualQuantity - systemQuantity (عجز بالسالب، زيادة بالموجب)
  differenceCostValue: number; // difference * costPrice
  status: InventoryDiscrepancyStatus;
  notes?: string;              // تالف، منتهي، خطأ إدخال سابق، مفقود...
  lastScannedAt?: string;
}

export interface InventoryAudit {
  id: string;
  tenantId: string;
  branchId: string;
  branchName: string;
  auditNumber: string;         // e.g. AUD-20261019-001
  title: string;               // e.g. "جرد دوري سريع بالهاتف"
  status: InventoryAuditStatus;
  startedAt: string;
  completedAt?: string;
  auditorId: string;
  auditorName: string;
  auditorRole: string;
  deviceInfo?: string;         // e.g. "هاتف محمول ذكي"
  scope: 'all' | 'category' | 'partial';
  categoryFilter?: string;
  items: InventoryAuditItem[];
  totalProductsCount: number;
  countedProductsCount: number;
  matchedCount: number;
  deficitCount: number;
  surplusCount: number;
  uncountedCount: number;
  totalDeficitValueSdg: number;
  totalSurplusValueSdg: number;
  netDiscrepancyCostSdg: number;
  reconciled: boolean;         // تم اعتماد وتسوية المخزون في النظام
  reconciledAt?: string;
  reconciledBy?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/* =========================================================================
   Market ads (public marketplace listings) with admin moderation
   ========================================================================= */

export type MarketAdStatus = 'pending' | 'approved' | 'rejected';

export interface MarketAd {
  id: string;
  title: string;
  category: string;
  /** Price of the goods being advertised, in SDG. */
  priceSdg: number;
  location: string;
  phone: string;
  whatsapp?: string;
  description?: string;
  imageUrl: string;
  videoUrl?: string;
  isVip: boolean;
  publisherName?: string;
  /** اسم المحل من سجل التاجر — يظهر في بطاقة الإعلان تلقائي */
  storeName?: string;
  /** Secret held by the publisher's device — required to delete the ad. */
  ownerToken: string;
  /** Publishing fee charged for this ad, in SDG. */
  feeSdg: number;
  /** Subscription plan the publisher bought (monthly / 6 months / yearly). */
  planId?: AdPlanId;
  planLabel?: string;
  /** How long the ad stays live once approved. */
  durationDays?: number;
  /** The ad drops out of the market automatically after this moment. */
  expiresAt?: string;
  /** Last edit by the owner (title/image/price fixes). */
  updatedAt?: string;
  /** Payment reference supplied by the publisher (bank transfer, etc.). */
  paymentRef?: string;
  status: MarketAdStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  /** Device token of the applicant, so the outcome can reach their phone. */
  applicantToken?: string;
}

export type AdPlanId = 'monthly' | 'quarterly' | 'biannual' | 'yearly';

/** One publishing subscription plan, mirroring the reference market app. */
export interface AdPlan {
  id: AdPlanId;
  label: string;
  /** How long the ad runs, in days. */
  days: number;
  /** Plan price in SDG (VIP add-on is charged separately). */
  priceSdg: number;
  /** Available for purchase right now? */
  available: boolean;
  /** Shown instead of a price when the plan is not sellable yet. */
  note?: string;
}

/**
 * مزاد في السوق — ينشئه أي متسوّق أو متجر.
 * يدعم صوراً متعددة وفيديو واحد (نفس مدخلات الإعلان العادي).
 */
export interface MarketAuction {
  id: string;
  title: string;
  category: string;
  description?: string;
  /** سعر الافتتاح بالجنيه السوداني */
  startPriceSdg: number;
  /** أقل زيادة مسموحة بين المزايدات */
  minIncrementSdg: number;
  /** صور متعددة (الأولى هي الغلاف) */
  images: string[];
  /** فيديو قصير اختياري */
  videoUrl?: string;
  city: string;
  phone: string;
  whatsapp?: string;
  storeName?: string;
  ownerToken: string;
  status: 'pending' | 'approved' | 'rejected' | 'closed';
  /** متى يبدأ المزاد ومتى ينتهي (ISO) */
  startsAt: string;
  endsAt: string;
  createdAt: string;
  /** أعلى مزايدة مسجلة */
  topBidSdg?: number;
  topBidder?: string;
  /** سبب الرفض (يظهر لصاحب المزاد فقط) */
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface MarketAdPricing {
  standardFeeSdg: number;
  vipFeeSdg: number;
  currency: string;
  plans: AdPlan[];
}

/* ------------------------------------------------------------------ */
/*  Store (tenant) applications — a shop asks to join the platform     */
/* ------------------------------------------------------------------ */

export type TenantApplicationStatus = 'pending' | 'approved' | 'rejected';

/**
 * نوع حساب المتجر — ثلاث طبقات:
 *   supplier   (مورد):   بضاعته تظهر لتجار الجملة فقط.
 *   wholesaler (جملة):   يشتري من المورد، وبضاعته تظهر لتجار القطاعي.
 *   retailer   (قطاعي):  يشتري من الجملة (أو من المورد بباقة VIP) ويبيع للجمهور.
 */
export type AccountSegment = 'supplier' | 'wholesaler' | 'retailer';

export interface TenantApplication {
  id: string;
  storeName: string;
  ownerName: string;
  wilaya: string;
  city: string;
  phone: string;
  email?: string;
  branchesCount: number;
  businessType: string;
  /** نوع الحساب المختار في الطلب: قطاعي / جملة / مورد */
  accountSegment?: AccountSegment;
  notes?: string;
  /** Which app the request came from, for reporting. */
  source: 'client' | 'merchant';
  status: TenantApplicationStatus;
  /** Registration fee quoted to the applicant (set by the admin on approval). */
  registrationFeeSdg: number;
  /** Issued only after approval: the code used to log in and register the store. */
  activationCode?: string;
  /** Set when the applicant actually activates the store with the code. */
  tenantId?: string;
  activatedAt?: string;
  codeSentVia?: 'whatsapp' | 'sms' | 'email';
  codeSentAt?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/*  Notifications — in-app feed + web push                             */
/* ------------------------------------------------------------------ */

export type NotificationApp = 'client' | 'merchant' | 'admin';

export type NotificationKind =
  | 'new_ad'
  | 'ad_reviewed'
  | 'new_store_request'
  | 'store_request_reviewed'
  | 'new_order'
  | 'order_status'
  | 'invoice_copy'
  | 'low_stock'
  | 'subscription'
  | 'system';

export interface AppNotification {
  id: string;
  /** Which app(s) should see it. */
  app: NotificationApp;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Optional in-app destination, e.g. `market_ads` or `track_order`. */
  linkTab?: string;
  /** Restricts delivery to one device (the shopper who owns the ad/order). */
  recipientToken?: string;
  tenantId?: string;
  /** Used to avoid repeating the same automatic alert (e.g. per product/day). */
  dedupeKey?: string;
  read: boolean;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  app: NotificationApp;
  /** Merchant devices are bound to the authenticated store, never a client-supplied id. */
  tenantId?: string;
  ownerToken?: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
  lastSeenAt?: string;
}

/* ------------------------------------------------------------------ */
/*  Market banners — the rotating hero on the shopper landing page     */
/* ------------------------------------------------------------------ */

export interface MarketBanner {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl: string;
  /** Where a tap should lead. */
  linkUrl?: string;
  active: boolean;
  /** Lower number shows first. */
  sortOrder: number;
  /** Shown to the admin, not to shoppers. */
  advertiserName?: string;
  /** Which merchant owns this banner — drives the «إعلاناتي» page. */
  advertiserTenantId?: string;
  /** How many shoppers tapped the banner (advertiser reporting). */
  clicks?: number;
  lastClickedAt?: string;
  /** How many times the banner was actually on screen (CTR = clicks / impressions). */
  impressions?: number;
  lastImpressionAt?: string;
  /** Per-day counters (UTC 'YYYY-MM-DD') so monthly reports are real. */
  daily?: Record<string, { i: number; c: number }>;
  /** First day the counters started recording. */
  statsSince?: string;
  /**
   * موضع البانر. المستخدم (2026-12-04) ميّز بين شريطين:
   *   'stores' (الرفيع فوق) = إعلانات المتاجر بأسمائها — **باشتراك مستقل**.
   *   'products' (العريض)   = تلقائي من معروضات المتاجر VIP، لا بانرات.
   * البانرات القديمة (بلا موضع) تُعامل 'stores'.
   */
  placement?: 'stores' | 'products';
  /**
   * اشتراك ظهور المتجر في الشريط الرفيع — منفصل تماماً عن إعلانات السوق.
   * لا يظهر البانر للجمهور إلا إذا كان `active` و`subscriptionEndsAt` مستقبلي.
   */
  subscription?: {
    planId: string;
    startsAt: string;
    endsAt: string;
    amountSdg: number;
    paymentRef?: string;
    slipUrl?: string;
    status: 'pending_review' | 'active' | 'expired' | 'rejected';
    approvedBy?: string;
    approvedAt?: string;
    note?: string;
  };
  createdAt: string;
}
