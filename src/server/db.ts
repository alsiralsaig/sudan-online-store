import {
  isDbEnabled,
  acquireWriteLock,
  closePool,
} from './pg.ts';
import { newId } from './ids.ts';
import { query } from './pg.ts';
import {
  ensureSchema,
  loadAll,
  persistAll,
  persistDiff,
  buildBaseline,
  type TableDef,
  type Baseline,
} from './repository.ts';
import type { AtomicContext } from './posAtomic.ts';
import type {
  CurrencyRatesSnapshot,
  MarketAuction,
  ItemLink,
  SupplyOrder,
  Tenant,
  SubscriptionPlan,
  SubscriptionPayment,
  StoreSpotPayment,
  Branch,
  Employee,
  Product,
  BranchInventory,
  StockMovement,
  BranchTransfer,
  CashierShift,
  Sale,
  ReturnRecord,
  CurrencyConfig,
  CurrencyRateHistory,
  StorefrontOrder,
  Expense,
  Purchase,
  AuditLog,
  AlbandarListing,
  AlbandarShowroom,
  Customer,
  KitchenTicket,
  KitchenStatus,
  RecurringExpense,
  PromotionRule,
  InventoryAlert,
  InventoryAudit,
  InventoryAuditItem,
  MarketAd,
  TenantApplication,
  AppNotification,
  MarketBanner,
  PushSubscriptionRecord,
  ProductReviewRecord,
} from '../types/index.ts';

export interface DatabaseSchema {
  tenants: Tenant[];
  subscriptionPlans: SubscriptionPlan[];
  subscriptionPayments: SubscriptionPayment[];
  /** سجل دفعات اشتراك ظهور المتاجر في الشريط الرفيع (منفصل عن اشتراك المنصة). */
  storeSpotPayments: StoreSpotPayment[];
  branches: Branch[];
  employees: Employee[];
  products: Product[];
  branchInventories: BranchInventory[];
  stockMovements: StockMovement[];
  branchTransfers: BranchTransfer[];
  cashierShifts: CashierShift[];
  sales: Sale[];
  returns: ReturnRecord[];
  customers: Customer[];
  currencies: CurrencyConfig[];
  currencyRateHistory: CurrencyRateHistory[];
  /**
   * Single-row collection holding the last successful parallel-market pull.
   * (The store persists arrays only — an object here would silently vanish.)
   */
  currencyRatesSnapshot: Array<CurrencyRatesSnapshot & { id: string }>;
  /** One row per currency per day that already triggered a move alert. */
  currencyRateAlerts: Array<{ id: string; code: string; day: string; percent: number; rate: number }>;
  storefrontOrders: StorefrontOrder[];
  supplyOrders: SupplyOrder[];
  expenses: Expense[];
  purchases: Purchase[];
  auditLogs: AuditLog[];
  albandarListings: AlbandarListing[];
  /** تقييمات المتسوّقين — مصدر واحد يقرأه متجر الجمهور وكاشير العرض */
  productReviews: ProductReviewRecord[];
  albandarShowrooms: AlbandarShowroom[];
  kitchenTickets: KitchenTicket[];
  recurringExpenses: RecurringExpense[];
  promotions: PromotionRule[];
  inventoryAlerts: InventoryAlert[];
  inventoryAudits: InventoryAudit[];
  marketAds: MarketAd[];
  /** مزادات السوق — اختياري للتوافق مع ملفات البيانات القديمة */
  marketAuctions?: MarketAuction[];
  /** روابط الأصناف بين الطبقات: مورد ← جملة ← قطاعي */
  itemLinks: ItemLink[];
  tenantApplications: TenantApplication[];
  notifications: AppNotification[];
  /**
   * إعدادات المنصة العامة (صف واحد): بيانات حساب سداد الاشتراك.
   * سبب وجودها: كانت أرقام الحساب مكتوبة في الكود كقيم تجريبية
   * (9918234 / 0912000099) فتظهر لكل تاجر ولا يمكن تغييرها بلا نشر جديد.
   */
  platformSettings: Array<{
    id: string;
    /** حسابان للسداد: بنكك (بنك الخرطوم) وساهل (بنك النيل) */
    subscriptionBankName?: string;
    subscriptionAccountNumber?: string;
    subscriptionAccountName?: string;
    subscriptionTransferPhone?: string;
    subscriptionBankName2?: string;
    subscriptionAccountNumber2?: string;
    subscriptionAccountName2?: string;
    subscriptionTransferPhone2?: string;
    /** أرقام تُرسل إليها إشعارات التحويل */
    subscriptionNotifyPhones?: string[];
    updatedAt?: string;
    /** جهات اتصال عامة تُدار من لوحة الإدارة (كانت مكتوبة في الكود) */
    contactPhones?: Array<{ raw: string; display: string; label: string }>;
    contactEmails?: Array<{ address: string; label: string }>;
    contactSocials?: Array<{ key: string; name: string; handle: string; url: string; accent: string; badge: string }>;
    contactUpdatedAt?: string;
    /**
     * أيام السماح قبل احتساب مبلغ مؤجل. المهم: لا إيقاف للخدمة في أي حال —
     * هذا الرقم يحدد متى يبدأ تراكم «المبلغ المؤجل» فقط.
     */
    subscriptionGraceDays?: number;
  }>;
  pushSubscriptions: PushSubscriptionRecord[];
  pushKeys: { id: string; publicKey: string; privateKey: string; createdAt: string }[];
  /** طلبات تصريح المالك لإضافة الموظفين */
  ownerApprovals?: {
    id: string;
    tenantId: string;
    requestedBy: string;
    requestedById: string;
    employeeName: string;
    employeeRole: string;
    permissions: string[];
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'used';
    createdAt: string;
    expiresAt: string;
    approvedAt?: string;
    approvedBy?: string;
    usedAt?: string;
  }[];
  marketBanners: MarketBanner[];
}

// Initial seed data for Sudanese market
const INITIAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_starter',
    name: 'باقة التاجر المبتدئ (Starter)',
    description: 'مثالية للمتاجر الصغيرة والدكاكين الفردية',
    monthlyPriceSdg: 75000,
    maxBranches: 1,
    maxEmployees: 3,
    features: ['فرع واحد فقط', 'حتى 3 موظفين', 'نقطة بيع POS تعمل دون إنترنت', 'إدارة المخزون والباركود', 'تقارير المبيعات اليومية'],
  },
  {
    id: 'plan_growth',
    name: 'باقة الأعمال والنمو (Growth)',
    description: 'الأنسب للشركات ومحلات التجزئة ذات الفروع المتعددة',
    monthlyPriceSdg: 180000,
    maxBranches: 4,
    maxEmployees: 15,
    features: [
      'حتى 4 فروع مستقلة',
      'حتى 15 موظفاً مع صلاحيات مخصصة',
      'تحويلات المخزون بين الفروع مع محاضر الاستلام',
      'متجر إلكتروني عام مع استقبال طلبات الزبائن',
      'تعدد العملات وتكلفة البضاعة بدقة',
      'ربط الدفع الإلكتروني وبنكك',
    ],
    isPopular: true,
  },
  {
    id: 'plan_enterprise',
    name: 'باقة الشركات والمؤسسات (Enterprise)',
    description: 'شاملة لكبرى المؤسسات وسلاسل السوبرماركت',
    monthlyPriceSdg: 350000,
    maxBranches: 20,
    maxEmployees: 100,
    features: [
      'فروع غير محدودة (حتى 20 فرعاً)',
      'موظفون غير محدودين',
      'تقارير محاسبية تفصيلية وقوائم الأرباح والخسائر',
      'إدارة الورديات وتدقيق العجز والفائض المتقدم',
      'دعم فني مخصص على مدار 24 ساعة',
      'نسخ احتياطي فوري وسحابي آمن',
    ],
  },
];

const INITIAL_TENANTS: Tenant[] = [
  {
    id: 'tenant_alrowad',
    slug: 'alrowad-trade',
    name: 'شركة الرواد للتجارة والمحاصيل',
    tradeName: 'الرواد ماركت وتوزيع الجملة',
    phone: '+249 91 234 5678',
    city: 'الخرطوم',
    address: 'السوق العربي - عمارة الرواد - الخرطوم',
    currency: 'SDG',
    /* بذرة تجريبية للتوزيع بالجملة: لا تُعرض في السوق العام (تطبيق الجمهور) */
    accountSegment: 'wholesaler',
    status: 'active',
    subscriptionPlanId: 'plan_growth',
    subscriptionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    settings: {
      receiptHeader: 'شركة الرواد للتجارة والمواد الاستهلاكية\nالخرطوم - هاتف: 0912345678',
      receiptFooter: 'شكراً لزيارتكم! البضاعة المباعة ترد وتستبدل خلال 3 أيام مع إبراز الفاتورة.\nرقم الشكاوى: 0123456789',
      allowNegativeStock: false,
      defaultMaxDiscountPct: 15,
      zatcaQrEnabled: true,
      taxNumber: '1004892348',
      commercialRegNo: 'SD-KHT-2021-998',
      bankakAccount: '',
      bankakAccountName: 'شركة الرواد للتجارة',
      bankakPhone: '',
      costingMethod: 'weighted_average',
      vatEnabled: true,
      defaultVatPct: 15,
      taxIdentificationNumber: '1004892348',
      pricesIncludeVat: false,
      showVatBreakdown: true,
      showTaxPerItem: true,
      loyaltyRateSdgPerPoint: 1000,
    },
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'tenant_nile_boutique',
    slug: 'nile-boutique',
    name: 'بوتيك النيل للملابس والأناقة',
    tradeName: 'النيل فاشون',
    phone: '+249 92 888 7777',
    city: 'بورتسودان',
    address: 'سوق ديم سواكن - شارع الميناء - بورتسودان',
    currency: 'SDG',
    status: 'active',
    subscriptionPlanId: 'plan_starter',
    subscriptionExpiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
    settings: {
      receiptHeader: 'بوتيك النيل للملابس والأناقة\nبورتسودان - ترحاباً بكم',
      receiptFooter: 'شكراً لاختياركم بوتيك النيل! تابعوا تشكيلتنا على الإنستغرام',
      allowNegativeStock: false,
      defaultMaxDiscountPct: 10,
      zatcaQrEnabled: true,
      taxNumber: '2005991823',
      commercialRegNo: 'SD-PSD-2023-412',
      /*
       * لا رقم حساب في بذرة العرض: «3109844» ظهر لأصحاب المتاجر الحقيقيين
       * في نافذة الدفع كأنه حساب المتجر (شكوى المالك) — لأن المتجر التجريبي
       * يزرع الحقل في القاعدة، والواجهة تعرضه متى كان موجوداً. الحقل فارغ.
       */
      bankakAccount: '',
      bankakAccountName: '',
      bankakPhone: '',
      costingMethod: 'fifo',
      vatEnabled: true,
      defaultVatPct: 15,
      taxIdentificationNumber: '2005991823',
      pricesIncludeVat: false,
      showVatBreakdown: true,
      showTaxPerItem: true,
      loyaltyRateSdgPerPoint: 1000,
    },
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'branch_kht_main',
    tenantId: 'tenant_alrowad',
    name: 'فرع الخرطوم الرئيسي (الرياض / المشتل)',
    code: 'KHT-01',
    city: 'الخرطوم',
    address: 'تقاطع شارع المشتل مع الجزار، الرياض',
    phone: '0912345678',
    isMain: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'branch_madani',
    tenantId: 'tenant_alrowad',
    name: 'فرع ود مدني (السوق الكبير)',
    code: 'MDN-02',
    city: 'ود مدني',
    address: 'السوق الكبير - بالقرب من البنك الأهلي المصري',
    phone: '0912345679',
    isMain: false,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'branch_psd_main',
    tenantId: 'tenant_nile_boutique',
    name: 'فرع بورتسودan الرئيسي',
    code: 'PSD-01',
    city: 'بورتسودان',
    address: 'شارع السيد علي الميرغني، وسط البلد',
    phone: '0928887777',
    isMain: true,
    isActive: true,
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'emp_owner_rowad',
    tenantId: 'tenant_alrowad',
    name: 'أحمد الطيب الرواد',
    email: 'ahmed@alrowad.sd',
    phone: '0912000001',
    role: 'owner',
    // Keep the legacy column in the inferred Postgres schema so migrations can write NULL and erase old plaintext values.
    pin: undefined,
    // يُنشئ العمود في القاعدة: علم «استُخدم الرمز الضعيف مرة واحدة» يجب أن يُحفظ،
    // وإلا عاد الرمز الضعيف صالحاً بعد كل إعادة تحميل للسجل.
    pinWasUsedOnce: false,
    permissions: ['all'],
    maxDiscountPct: 50,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'emp_mgr_kht',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    name: 'عثمان عبد الرحيم (مدير فرع الخرطوم)',
    email: 'osman@alrowad.sd',
    phone: '0912000002',
    role: 'branch_manager',
    permissions: ['pos:view', 'pos:sell', 'inventory:view', 'inventory:transfer', 'shifts:review', 'reports:view'],
    maxDiscountPct: 20,
    isActive: true,
    createdAt: new Date(Date.now() - 80 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'emp_cashier_kht',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    name: 'محمد عبد الله (كاشير - الخرطوم)',
    email: 'mohamed@alrowad.sd',
    phone: '0912000003',
    role: 'cashier',
    permissions: ['pos:view', 'pos:sell', 'shifts:manage'],
    maxDiscountPct: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 70 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'emp_inventory_rowad',
    tenantId: 'tenant_alrowad',
    name: 'إبراهيم علي (مسؤول المخزن)',
    email: 'ibrahim@alrowad.sd',
    phone: '0912000004',
    role: 'inventory_officer',
    permissions: ['inventory:view', 'inventory:edit', 'inventory:transfer', 'purchases:manage'],
    maxDiscountPct: 0,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'emp_accountant_rowad',
    tenantId: 'tenant_alrowad',
    name: 'سارة مصطفى (المحاسب المالي)',
    email: 'sara@alrowad.sd',
    phone: '0912000005',
    role: 'accountant',
    permissions: ['reports:view', 'expenses:manage', 'purchases:view', 'accounting:view'],
    maxDiscountPct: 0,
    isActive: true,
    createdAt: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod_sugar_kenana',
    tenantId: 'tenant_alrowad',
    name: 'سكر كنانة نقي فاخر 10 كجم',
    sku: 'SUG-KEN-10KG',
    barcode: '628100123001',
    category: 'المواد التموينية والأساسية',
    unit: 'كيس 10 كجم',
    purchaseCost: 26000,
    costCurrency: 'SDG',
    sellingPriceSdg: 31500,
    minStockAlert: 15,
    minimumStock: 15,
    imageUrl: '/assets/images/product_sugar_kenana_1792173270044.jpg',
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_cooking_oil',
    tenantId: 'tenant_alrowad',
    name: 'زيت صباح نقي للطهي 4.5 لتر',
    sku: 'OIL-SBH-4.5L',
    barcode: '628100123002',
    category: 'الزيوت والسمن',
    unit: 'جركن 4.5 لتر',
    purchaseCost: 19500,
    costCurrency: 'SDG',
    sellingPriceSdg: 23800,
    minStockAlert: 10,
    minimumStock: 10,
    imageUrl: '/assets/images/product_cooking_oil_1792173269992.jpg',
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_sayga_flour',
    tenantId: 'tenant_alrowad',
    name: 'دقيق سيقا مخصوص فاخر 1 كجم',
    sku: 'FLR-SYG-1KG',
    barcode: '628100123003',
    category: 'المواد التموينية والأساسية',
    unit: 'باكت 1 كجم',
    purchaseCost: 2100,
    costCurrency: 'SDG',
    sellingPriceSdg: 2650,
    minStockAlert: 30,
    minimumStock: 30,
    imageUrl: '/assets/images/product_sayga_flour_1792173271374.jpg',
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_tea_ghazal',
    tenantId: 'tenant_alrowad',
    name: 'شاي الغزالتين سيلاني فاخر 400 جم',
    sku: 'TEA-GHZ-400G',
    barcode: '628100123004',
    category: 'المشروبات والشاي',
    unit: 'علبة 400 جم',
    purchaseCost: 5800,
    costCurrency: 'SDG',
    sellingPriceSdg: 7200,
    minStockAlert: 15,
    minimumStock: 15,
    imageUrl: '/assets/images/product_tea_box_1792173271153.jpg',
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_kapo_milk',
    tenantId: 'tenant_alrowad',
    name: 'حليب كابو بودرة كامل الدسم 2.25 كجم',
    sku: 'MLK-KAPO-2.25K',
    barcode: '628100123005',
    category: 'الألبان ومشتقاتها',
    unit: 'علبة صفيح',
    purchaseCost: 32000,
    costCurrency: 'SDG',
    sellingPriceSdg: 37500,
    minStockAlert: 10,
    minimumStock: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_badr_soap',
    tenantId: 'tenant_alrowad',
    name: 'صابون غسيل البدر دستة (12 قطعة)',
    sku: 'SOP-BDR-12PC',
    barcode: '628100123006',
    category: 'المنظفات والعناية المنزلية',
    unit: 'دستة (12 قطعة)',
    purchaseCost: 6500,
    costCurrency: 'SDG',
    sellingPriceSdg: 8200,
    minStockAlert: 15,
    minimumStock: 15,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_coffee_beans',
    tenantId: 'tenant_alrowad',
    name: 'بن حبشي هرري درجة أولى 1 كجم',
    sku: 'COF-ETH-1KG',
    barcode: '628100123007',
    category: 'المشروبات والشاي',
    unit: 'كجم',
    purchaseCost: 11000,
    costCurrency: 'SDG',
    sellingPriceSdg: 14500,
    minStockAlert: 12,
    minimumStock: 12,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'prod_rice_prince',
    tenantId: 'tenant_alrowad',
    name: 'أرز مصري البرنس كامولينو 5 كجم',
    sku: 'RCE-PRN-5KG',
    barcode: '628100123008',
    category: 'المواد التموينية والأساسية',
    unit: 'كيس 5 كجم',
    purchaseCost: 13500,
    costCurrency: 'SDG',
    sellingPriceSdg: 16800,
    minStockAlert: 20,
    minimumStock: 20,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_INVENTORIES: BranchInventory[] = [
  // Branch Khartoum Main
  { id: 'inv_1', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_sugar_kenana', quantity: 45, minAlertQuantity: 15, lastUpdated: new Date().toISOString() },
  { id: 'inv_2', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_cooking_oil', quantity: 28, minAlertQuantity: 10, lastUpdated: new Date().toISOString() },
  { id: 'inv_3', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_sayga_flour', quantity: 120, minAlertQuantity: 30, lastUpdated: new Date().toISOString() },
  { id: 'inv_4', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_tea_ghazal', quantity: 6, minAlertQuantity: 15, lastUpdated: new Date().toISOString() }, // Low stock: 6 <= 15
  { id: 'inv_5', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_kapo_milk', quantity: 18, minAlertQuantity: 10, lastUpdated: new Date().toISOString() },
  { id: 'inv_6', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_badr_soap', quantity: 50, minAlertQuantity: 15, lastUpdated: new Date().toISOString() },
  { id: 'inv_7', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_coffee_beans', quantity: 4, minAlertQuantity: 12, lastUpdated: new Date().toISOString() }, // Low stock: 4 <= 12
  { id: 'inv_8', tenantId: 'tenant_alrowad', branchId: 'branch_kht_main', productId: 'prod_rice_prince', quantity: 8, minAlertQuantity: 20, lastUpdated: new Date().toISOString() }, // Low stock: 8 <= 20

  // Branch Wad Madani
  { id: 'inv_9', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_sugar_kenana', quantity: 20, minAlertQuantity: 10, lastUpdated: new Date().toISOString() },
  { id: 'inv_10', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_cooking_oil', quantity: 14, minAlertQuantity: 8, lastUpdated: new Date().toISOString() },
  { id: 'inv_11', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_sayga_flour', quantity: 55, minAlertQuantity: 20, lastUpdated: new Date().toISOString() },
  { id: 'inv_12', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_tea_ghazal', quantity: 5, minAlertQuantity: 15, lastUpdated: new Date().toISOString() }, // Low stock: 5 <= 15
  { id: 'inv_13', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_kapo_milk', quantity: 3, minAlertQuantity: 10, lastUpdated: new Date().toISOString() }, // Low stock: 3 <= 10
  { id: 'inv_14', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_badr_soap', quantity: 25, minAlertQuantity: 10, lastUpdated: new Date().toISOString() },
  { id: 'inv_15', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_coffee_beans', quantity: 2, minAlertQuantity: 12, lastUpdated: new Date().toISOString() }, // Low stock: 2 <= 12
  { id: 'inv_16', tenantId: 'tenant_alrowad', branchId: 'branch_madani', productId: 'prod_rice_prince', quantity: 18, minAlertQuantity: 20, lastUpdated: new Date().toISOString() },
];

const INITIAL_CURRENCIES: CurrencyConfig[] = [
  { code: 'SDG', name: 'جنيه سوداني', symbol: 'ج.س', rateToSdg: 1, isBase: true, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'USD', name: 'دولار أمريكي', symbol: '$', rateToSdg: 2750, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'SAR', name: 'ريال سعودي', symbol: 'ر.س', rateToSdg: 733.33, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  /*
   * الليرة التركية: لا ينشرها جدول السوق الموازي في المصدرين، وقيمتها
   * السابقة (82.5) كانت بيانات تجريبية قديمة تُنتج حسبات خاطئة (150 ليرة
   * = 12,375 ج.س فقط). القيمة الحقيقية تُشتق من سعر صرف الليرة مقابل
   * الدولار (≈ 42 ليرة) × سعر الدولار في السوق الموازي.
   */
  { code: 'TRY', name: 'ليرة تركية', symbol: '₺', rateToSdg: 245, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'EGP', name: 'جنيه مصري', symbol: 'ج.م', rateToSdg: 56.8, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'AED', name: 'درهم إماراتي', symbol: 'د.إ', rateToSdg: 748.5, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'EUR', name: 'يورو أوروبي', symbol: '€', rateToSdg: 2980, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
  { code: 'QAR', name: 'ريال قطري', symbol: 'ر.ق', rateToSdg: 755, isBase: false, isActive: true, lastUpdated: new Date().toISOString() },
];

const INITIAL_SHIFTS: CashierShift[] = [
  {
    id: 'shift_kht_001',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي (الرياض / المشتل)',
    cashierId: 'emp_cashier_kht',
    cashierName: 'محمد عبد الله (كاشير - الخرطوم)',
    openedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
    openingCashSdg: 50000,
    expectedCashSdg: 144500,
    status: 'open',
    totalSalesSdg: 236000,
    totalCashSalesSdg: 94500,
    totalBankakSalesSdg: 121500,
    totalCardSalesSdg: 20000,
    salesCount: 6,
    refundsCount: 0,
    refundsTotalSdg: 0,
  },
];

const INITIAL_SALES: Sale[] = [
  {
    id: 'sale_demo_1',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    shiftId: 'shift_kht_001',
    invoiceNumber: 'INV-2026-00101',
    customerName: 'الأستاذ هاشم ميرغني',
    customerPhone: '0912111222',
    items: [
      {
        productId: 'prod_sugar_kenana',
        productName: 'سكر كنانة نقي فاخر 10 كجم',
        unit: 'كيس 10 كجم',
        quantity: 2,
        unitPriceSdg: 31500,
        discountSdg: 0,
        totalSdg: 63000,
        costPerUnitSdg: 26000,
      },
      {
        productId: 'prod_cooking_oil',
        productName: 'زيت صباح نقي للطهي 4.5 لتر',
        unit: 'جركن 4.5 لتر',
        quantity: 1,
        unitPriceSdg: 23800,
        discountSdg: 0,
        totalSdg: 23800,
        costPerUnitSdg: 19500,
      },
    ],
    subtotalSdg: 86800,
    discountTotalSdg: 0,
    taxTotalSdg: 0,
    grandTotalSdg: 86800,
    paymentMethod: 'bankak',
    paymentReference: 'BNK-TXN-8849201',
    status: 'completed',
    cashierId: 'emp_cashier_kht',
    cashierName: 'محمد عبد الله',
    isOfflineCreated: false,
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'sale_demo_2',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    shiftId: 'shift_kht_001',
    invoiceNumber: 'INV-2026-00102',
    customerName: 'عميل نقدي',
    items: [
      {
        productId: 'prod_tea_ghazal',
        productName: 'شاي الغزالتين سيلاني فاخر 400 جم',
        unit: 'علبة 400 جم',
        quantity: 3,
        unitPriceSdg: 7200,
        discountSdg: 600,
        totalSdg: 21000,
        costPerUnitSdg: 5800,
      },
      {
        productId: 'prod_sayga_flour',
        productName: 'دقيق سيقا مخصوص فاخر 1 كجم',
        unit: 'باكت 1 كجم',
        quantity: 5,
        unitPriceSdg: 2650,
        discountSdg: 0,
        totalSdg: 13250,
        costPerUnitSdg: 2100,
      },
    ],
    subtotalSdg: 34850,
    discountTotalSdg: 600,
    taxTotalSdg: 0,
    grandTotalSdg: 34250,
    paymentMethod: 'cash',
    status: 'completed',
    cashierId: 'emp_cashier_kht',
    cashierName: 'محمد عبد الله',
    isOfflineCreated: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust_01',
    tenantId: 'tenant_alrowad',
    name: 'م. عبد العظيم الفاتح',
    phone: '0912389441',
    email: 'abdelazim.f@gmail.com',
    city: 'الخرطوم',
    address: 'الرياض - شارع المشتل',
    loyaltyPoints: 340,
    totalPurchasesSdg: 485000,
    invoicesCount: 6,
    notes: 'عميل دائم - يفضل التوصيل السريع للمنزل',
    createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'cust_02',
    tenantId: 'tenant_alrowad',
    name: 'د. فاطمة عثمان أحمد',
    phone: '0911223344',
    email: 'dr.fatima@hotmail.com',
    city: 'الخرطوم',
    address: 'المعمورة - مربع 69',
    loyaltyPoints: 185,
    totalPurchasesSdg: 230000,
    invoicesCount: 3,
    notes: 'طبيبة بالعيادات المجمعة - تسوق دوري للسلع المنزلية',
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'cust_03',
    tenantId: 'tenant_alrowad',
    name: 'شركة الأفق للاستشارات الهندسية',
    phone: '0123998877',
    email: 'procurement@alofuq.sd',
    city: 'الخرطوم',
    address: 'العمارات - شارع 15',
    taxNumber: '1008823194',
    loyaltyPoints: 850,
    totalPurchasesSdg: 1250000,
    invoicesCount: 12,
    notes: 'مشتريات مكتبية ومواد ضيافة بفواتير ضريبية معتمدة للشركة',
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'cust_04',
    tenantId: 'tenant_alrowad',
    name: 'الأستاذ هاشم ميرغني',
    phone: '0912111222',
    email: 'hashem.m@yahoo.com',
    city: 'الخرطوم',
    address: 'الصحافة شرق',
    loyaltyPoints: 120,
    totalPurchasesSdg: 165000,
    invoicesCount: 2,
    notes: 'عميل أستاذ جامعي',
    createdAt: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
  {
    id: 'cust_05',
    tenantId: 'tenant_nile_boutique',
    name: 'سارة خالد البدوي',
    phone: '0912556677',
    email: 'sara.kh@gmail.com',
    city: 'بورتسودان',
    address: 'حي الشاطئ',
    loyaltyPoints: 95,
    totalPurchasesSdg: 140000,
    invoicesCount: 2,
    createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
    lastPurchaseAt: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
  },
];

const INITIAL_TRANSFERS: BranchTransfer[] = [
  {
    id: 'trf_001',
    tenantId: 'tenant_alrowad',
    transferNumber: 'TRF-2026-001',
    sourceBranchId: 'branch_kht_main',
    sourceBranchName: 'فرع الخرطوم الرئيسي',
    targetBranchId: 'branch_madani',
    targetBranchName: 'فرع ود مدني',
    status: 'received',
    items: [
      { productId: 'prod_sugar_kenana', productName: 'سكر كنانة نقي فاخر 10 كجم', requestedQty: 10, dispatchedQty: 10, receivedQty: 10 },
      { productId: 'prod_cooking_oil', productName: 'زيت صباح نقي للطهي 4.5 لتر', requestedQty: 5, dispatchedQty: 5, receivedQty: 5 },
    ],
    notes: 'تعزيز مخزون فرع ود مدني لمواكبة الطلب الأسبوعي',
    createdBy: 'أحمد الطيب الرواد',
    dispatchedBy: 'إبراهيم علي',
    receivedBy: 'عبد القادر موسى',
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    dispatchedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    receivedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_EXPENSES: Expense[] = [
  {
    id: 'exp_001',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    category: 'كهرباء ومياه',
    amountSdg: 45000,
    description: 'شراء كروت كهرباء تجارية للمحل والإنارة والثلاجات',
    paidBy: 'عثمان عبد الرحيم',
    receiptNumber: 'ELEC-2026-90',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'exp_002',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    category: 'نقل وتفريغ',
    amountSdg: 30000,
    description: 'عتالة وتنزيل شحنة سكر وزيوت من المستودع المركزي',
    paidBy: 'إبراهيم علي',
    receiptNumber: 'LOG-771',
    createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_RECURRING_EXPENSES: RecurringExpense[] = [
  {
    id: 'recexp_01',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    title: 'إيجار العقار والمقر التجاري الرئيسي',
    category: 'إيجار',
    amountSdg: 350000,
    frequency: 'monthly',
    dayOfMonth: 1,
    nextDueDate: new Date(Date.now() + 12 * 24 * 3600 * 1000).toISOString().split('T')[0],
    lastPostedDate: new Date(Date.now() - 18 * 24 * 3600 * 1000).toISOString().split('T')[0],
    autoPost: true,
    isActive: true,
    notes: 'تحويل الحساب للمالك عبر تطبيق بنكك أول كل شهر ميلادي',
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'recexp_02',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    title: 'رواتب موظفي وعمال الفرع الشهري',
    category: 'رواتب',
    amountSdg: 850000,
    frequency: 'monthly',
    dayOfMonth: 28,
    nextDueDate: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().split('T')[0],
    lastPostedDate: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString().split('T')[0],
    autoPost: true,
    isActive: true,
    notes: 'مسير الرواتب لعدد 5 موظفين وكاشير وعمال النظافة',
    createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'recexp_03',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    title: 'اشتراك فايبر إنترنت وسيرفر نقاط البيع (كانار/سوداني)',
    category: 'إنترنت واتصالات',
    amountSdg: 45000,
    frequency: 'monthly',
    dayOfMonth: 5,
    nextDueDate: new Date(Date.now() + 16 * 24 * 3600 * 1000).toISOString().split('T')[0],
    lastPostedDate: new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString().split('T')[0],
    autoPost: false,
    isActive: true,
    notes: 'اشتراك إنترنت النطاق العريض غير المحدود مع خط احتياطي شريحة 4G',
    createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'recexp_04',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    title: 'شحن كروت كهرباء تجاري 3 فاز أسبوعي',
    category: 'كهرباء ومياه',
    amountSdg: 30000,
    frequency: 'weekly',
    dayOfWeek: 0,
    nextDueDate: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().split('T')[0],
    lastPostedDate: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString().split('T')[0],
    autoPost: true,
    isActive: true,
    notes: 'شحن عداد الدفع المسبق لضمان عمل أجهزة التبريد والثلاجات المستمر',
    createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
  },
];

const INITIAL_PROMOTIONS: PromotionRule[] = [
  {
    id: 'promo_01',
    tenantId: 'tenant_alrowad',
    title: 'عرض الصباح: اشترِ 2 واحصل على 1 مجاناً',
    description: 'عند شراء قطعتين من شاي الغزالتين الأصلي احصل على الثالثة مجاناً',
    type: 'buy_x_get_y',
    buyProductId: 'prod_tea_ghazalteen',
    buyProductName: 'شاي الغزالتين الأصلي 450 جم',
    buyQuantity: 2,
    freeProductId: 'prod_tea_ghazalteen',
    freeProductName: 'شاي الغزالتين الأصلي 450 جم',
    freeQuantity: 1,
    isActive: true,
    createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'promo_02',
    tenantId: 'tenant_alrowad',
    title: 'خصم الجملة: 10% عند شراء أكثر من 5 عبوات',
    description: 'خصم فوري 10% على كل عبوة زيت صباح نقي عند شراء 5 قطع أو أكثر',
    type: 'qty_discount_pct',
    productId: 'prod_cooking_oil',
    productName: 'زيت صباح نقي للطهي 4.5 لتر',
    minQuantity: 5,
    discountPct: 10,
    isActive: true,
    createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'promo_03',
    tenantId: 'tenant_alrowad',
    title: 'مكافأة السلة الكبيرة: خصم 5,000 ج.س عند تجاوز 100,000 ج.س',
    description: 'خصم مقطوع ومباشر 5,000 جنيه سوداني على إجمالي الفاتورة عند وصول السلة إلى 100,000 جنيه',
    type: 'cart_fixed_discount',
    minCartTotalSdg: 100000,
    discountAmountSdg: 5000,
    isActive: true,
    createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
  },
];

const INITIAL_KITCHEN_TICKETS: KitchenTicket[] = [
  {
    id: 'kds_01',
    saleId: 'sale_demo_01',
    invoiceNumber: 'INV-2026-0001',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    customerName: 'م. عبد العظيم الفاتح',
    orderType: 'quick_order',
    status: 'preparing',
    items: [
      {
        id: 'kds_item_1',
        productId: 'prod_sugar_kenana',
        productName: 'سكر كنانة نقي فاخر 10 كجم',
        quantity: 2,
        unit: 'كيس 10 كجم',
        notes: 'طلب سريع - تجهيز للتسليم المباشر بالسيارة',
        status: 'ready',
      },
      {
        id: 'kds_item_2',
        productId: 'prod_tea_ghazalteen',
        productName: 'شاي الغزالتين الأصلي 450 جم',
        quantity: 3,
        unit: 'باكت',
        notes: 'عرض اشتر 2 واحصل على 1 مجاناً - تغليف هدية',
        status: 'preparing',
      },
    ],
    createdAt: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  },
  {
    id: 'kds_02',
    saleId: 'sale_demo_02',
    invoiceNumber: 'INV-2026-0002',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    customerName: 'د. منى الطاهر',
    orderType: 'takeaway',
    status: 'pending',
    items: [
      {
        id: 'kds_item_3',
        productId: 'prod_cooking_oil',
        productName: 'زيت صباح نقي للطهي 4.5 لتر',
        quantity: 1,
        unit: 'جركانة',
        notes: 'طلب سريع - بدون شطة سفري / وضع في كيس مزدوج مقوى',
        status: 'pending',
      },
    ],
    createdAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  },
];

const INITIAL_PURCHASES: Purchase[] = [
  {
    id: 'purch_001',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    supplierName: 'شركة السكر السودانية المحدودة',
    invoiceNumber: 'SUP-SUG-8821',
    currency: 'SDG',
    exchangeRate: 1,
    items: [
      {
        productId: 'prod_sugar_kenana',
        productName: 'سكر كنانة نقي فاخر 10 كجم',
        quantity: 100,
        costInCurrency: 26000,
        currency: 'SDG',
        exchangeRate: 1,
        costSdg: 2600000,
      },
    ],
    totalCostSdg: 2600000,
    paymentStatus: 'paid',
    notes: 'شراء دفعة شهرية مباشرة من المورد',
    createdBy: 'أحمد الطيب الرواد',
    createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'purch_002',
    tenantId: 'tenant_alrowad',
    branchId: 'branch_kht_main',
    branchName: 'فرع الخرطوم الرئيسي',
    supplierName: 'مؤسسة الشاي العالمية (دبي)',
    invoiceNumber: 'IMP-TEA-2026',
    currency: 'AED',
    exchangeRate: 748.5,
    items: [
      {
        productId: 'prod_tea_ghazal',
        productName: 'شاي الغزالتين سيلاني فاخر 400 جم',
        quantity: 100,
        costInCurrency: 7.75, // 7.75 AED * 748.5 = ~5800 SDG
        currency: 'AED',
        exchangeRate: 748.5,
        costSdg: 580087.5,
      },
    ],
    totalCostSdg: 580087.5,
    paymentStatus: 'paid',
    notes: 'استيراد بالدرهم الإماراتي مع قيد سعر الصرف التاريخي الفعلي',
    createdBy: 'أحمد الطيب الرواد',
    createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_STORE_ORDERS: StorefrontOrder[] = [
  {
    id: 'ord_101',
    tenantId: 'tenant_alrowad',
    orderNumber: 'ORD-2026-901',
    customerName: 'فاطمة عبد المنعم',
    customerPhone: '0912445566',
    deliveryMethod: 'delivery',
    deliveryAddress: 'حي الصفا، الخرطوم - قرب مسجد النور',
    items: [
      { productId: 'prod_cooking_oil', productName: 'زيت صباح نقي للطهي 4.5 لتر', quantity: 1, unitPriceSdg: 23800, totalSdg: 23800 },
      { productId: 'prod_sugar_kenana', productName: 'سكر كنانة نقي فاخر 10 كجم', quantity: 1, unitPriceSdg: 31500, totalSdg: 31500 },
    ],
    totalSdg: 55300,
    status: 'new',
    paymentStatus: 'paid_bankak',
    bankakRef: 'BNK-APP-998231',
    notes: 'يرجى الاتصال قبل الوصول للتسليم',
    createdAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
  },
];

const INITIAL_PAYMENTS: SubscriptionPayment[] = [
  {
    id: 'pay_sub_01',
    tenantId: 'tenant_alrowad',
    planId: 'plan_growth',
    amountSdg: 180000,
    paymentMethod: 'bankak',
    paymentRef: 'BNK-TXN-1099238',
    bankTransferSlipUrl: '/assets/images/sanad_pos_hero_1792173270140.jpg',
    status: 'approved',
    submittedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(),
    reviewedBy: 'إدارة منصة سند المركزية',
    reviewNote: 'تم التحقق من مطابقة الحساب والإيداع وتفعيل الاشتراك لمدة شهر إضافي',
    reviewedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'pay_sub_02',
    tenantId: 'tenant_nile_boutique',
    planId: 'plan_starter',
    amountSdg: 75000,
    paymentMethod: 'bankak',
    paymentRef: 'BNK-TXN-2049182',
    status: 'pending_review',
    submittedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud_1',
    tenantId: 'tenant_alrowad',
    actorId: 'emp_owner_rowad',
    actorName: 'أحمد الطيب الرواد',
    action: 'DISPATCH_TRANSFER',
    entity: 'BranchTransfer',
    entityId: 'trf_001',
    details: 'إرسال شحنة بضاعة من فرع الخرطوم إلى فرع ود مدني بعد المعاينة',
    timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'aud_2',
    tenantId: 'tenant_alrowad',
    actorId: 'emp_cashier_kht',
    actorName: 'محمد عبد الله',
    action: 'OPEN_SHIFT',
    entity: 'CashierShift',
    entityId: 'shift_kht_001',
    details: 'افتتاح وردية الصباح برصيد نقدي أولي قدره 50,000 ج.س',
    timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
  },
];

const INITIAL_ALBANDAR_SHOWROOMS: AlbandarShowroom[] = [
  {
    id: 'shw_albandar_motors',
    name: 'معرض البندر الدولي للسيارات والمعدات',
    tradeName: 'البندر موتورز - بورتسودان',
    category: 'سيارات ومركبات',
    city: 'بورتسودان',
    address: 'شارع ديم سواكن - بجوار الميناء الجنوبي',
    phone: '+249912300456',
    whatsapp: '+249912300456',
    logo: '/assets/images/albander_hyundai_car_1792184093653.jpg',
    bannerImage: '/assets/images/albander_pickup_truck_1792184123630.jpg',
    verified: true,
    rating: 4.9,
    listingsCount: 28,
    bio: 'معرض معتمد لبيع وشراء كافة أنواع السيارات، البكاسي، الركشات والشاحنات وارد الخليج والوكيل.',
    bankakAccount: '',
  },
  {
    id: 'shw_alrowad',
    name: 'مؤسسة الرواد التجارية والاستيراد',
    tradeName: 'الرواد للمواد التموينية والجملة',
    category: 'سلع ومواد تموينية',
    city: 'عطبرة',
    address: 'السوق الكبير - مجمع الرواد التجاري',
    phone: '+249912345678',
    whatsapp: '+249912345678',
    logo: '/assets/images/product_sugar_kenana_1792173270044.jpg',
    bannerImage: '/assets/images/sanad_pos_hero_1792173270140.jpg',
    verified: true,
    rating: 4.8,
    listingsCount: 45,
    bio: 'وكلاء كبرى الشركات الغذائية (كنانة، صباح، سيقا، الغزالتين) - بيع جملة وتجزئة لكافة ولايات السودان.',
    bankakAccount: '',
    tenantSlug: 'alrowad-co',
  },
  {
    id: 'shw_neelain_tech',
    name: 'مركز النيلين للتقنية والطاقة الشمسية',
    tradeName: 'النيلين إلكترونكس',
    category: 'هواتف وإلكترونيات',
    city: 'كسلا',
    address: 'السوق الشعبي - شارع المدارس',
    phone: '+249900112233',
    whatsapp: '+249900112233',
    logo: '/assets/images/albander_macbook_laptop_1792184108039.jpg',
    bannerImage: 'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=1200&q=80',
    verified: true,
    rating: 4.9,
    listingsCount: 34,
    bio: 'أحدث الهواتف الذكية، أجهزة الكمبيوتر، ومنظومات الطاقة الشمسية الهجينة والبطاريات عالية الكفاءة.',
    bankakAccount: '',
  },
  {
    id: 'shw_gedaref_crops',
    name: 'وكالة القضارف للمحاصيل والثروة الحيوانية',
    tradeName: 'بورصة محاصيل الفشقة',
    category: 'محاصيل وثروة حيوانية',
    city: 'القضارف',
    address: 'بورصة أسواق المحاصيل - القضارف',
    phone: '+249915556677',
    whatsapp: '+249915556677',
    logo: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=400&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=1200&q=80',
    verified: true,
    rating: 4.7,
    listingsCount: 19,
    bio: 'توريد وتصدير السمسم الأبيض والأحمر، الصمغ العربي، الفول السوداني والمواشي الحية بأسعار البورصة.',
    bankakAccount: '',
  },
];

const INITIAL_ALBANDAR_LISTINGS: AlbandarListing[] = [
  {
    id: 'alb_car_01',
    title: 'هيونداي أفانتي HD موديل 2018 خالية من الملاحظات وارد الخليج',
    description: 'عربية شاذة وكرت، ترخيص بورتسودان جمرك كامل، مكيف ثلاجة، قير أوتوماتيك، شاشة وكاميرا، كفرات جديدة مع بطارية زيرو، السعر قابل للتفاوض البسيط بعد المعاينة.',
    category: 'cars',
    categoryNameAr: 'سيارات ومركبات',
    priceSdg: 18500000,
    priceUsd: 6850,
    city: 'بورتسودان',
    state: 'البحر الأحمر',
    condition: 'مستعمل بحالة ممتازة',
    imageUrl: '/assets/images/albander_hyundai_car_1792184093653.jpg',
    sellerName: 'معرض البندر للسيارات',
    sellerType: 'showroom',
    sellerPhone: '+249912300456',
    sellerWhatsapp: '+249912300456',
    isVerifiedMerchant: true,
    viewsCount: 1420,
    featured: true,
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    locationDetails: 'حي المطار - شارع ديم سواكن الرئيسي',
    bankakAccount: '',
  },
  {
    id: 'alb_car_02',
    title: 'تويوتا هايلوكس دبل كابينة موديل 2022 GLX ديزل أصلية',
    description: 'بوكس دبل كاب ما شاء الله صلاة النبي، دفع رباعي 4x4، مكنة كبيرة ديزل تيربو، استهلاك وقود ممتاز، مفحوصة ومجمركة بالكامل في القضارف جاهزة للتحويل.',
    category: 'cars',
    categoryNameAr: 'سيارات ومركبات',
    priceSdg: 52000000,
    priceUsd: 19250,
    city: 'القضارف',
    state: 'القضارف',
    condition: 'وارد دبي',
    imageUrl: '/assets/images/albander_pickup_truck_1792184123630.jpg',
    sellerName: 'شركة القضارف للتجارة والآليات',
    sellerType: 'merchant',
    sellerPhone: '+249123456789',
    sellerWhatsapp: '+249123456789',
    isVerifiedMerchant: true,
    viewsCount: 980,
    featured: true,
    createdAt: new Date(Date.now() - 7 * 3600 * 1000).toISOString(),
    locationDetails: 'المنطقة الصناعية - القضارف',
    bankakAccount: '',
  },
  {
    id: 'alb_elec_01',
    title: 'أبل ماك بوك برو M3 Pro سعة 512 جيجابايت كرتونة زيرو',
    description: 'Apple MacBook Pro M3 Pro Chip, 18GB Unified Memory, 512GB SSD, Retina XDR Display. جهاز جديد لم يُفتح وارد الوكيل، ضمان سنة كاملة، بطارية تدوم حتى 22 ساعة.',
    category: 'electronics',
    categoryNameAr: 'هواتف وإلكترونيات',
    priceSdg: 4200000,
    priceUsd: 1550,
    city: 'عطبرة',
    state: 'نهر النيل',
    condition: 'جديد بالكرتونة',
    imageUrl: '/assets/images/albander_macbook_laptop_1792184108039.jpg',
    sellerName: 'متجر النيلين للتقنية والأجهزة',
    sellerType: 'showroom',
    sellerPhone: '+249900112233',
    sellerWhatsapp: '+249900112233',
    isVerifiedMerchant: true,
    viewsCount: 760,
    featured: true,
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    locationDetails: 'السوق الكبير - عمارة السلام',
    bankakAccount: '',
  },
  {
    id: 'alb_prop_01',
    title: 'شقة مفروشة راقية VIP للإيجار الشهري واليومي حي المطار',
    description: 'شقة سوبر ديلوكس 3 غرف وصالة وهول كبير، 2 حمام، مطبخ مجهز بكافة الأجهزة الكهربائية، مكيفات سبليت في كل الغرف، مولد كهربائي أوتوماتيكي ومياه متوفرة 24 ساعة، حراسة ومصعد.',
    category: 'real_estate',
    categoryNameAr: 'عقارات وأراضي',
    priceSdg: 950000,
    priceUsd: 350,
    city: 'بورتسودان',
    state: 'البحر الأحمر',
    condition: 'مفروشة بالكامل',
    imageUrl: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
    sellerName: 'الدار للخدمات العقارية',
    sellerType: 'merchant',
    sellerPhone: '+249911223344',
    sellerWhatsapp: '+249911223344',
    isVerifiedMerchant: true,
    viewsCount: 2310,
    featured: true,
    createdAt: new Date(Date.now() - 15 * 3600 * 1000).toISOString(),
    locationDetails: 'بورتسودان - حي المطار جوار صالة كبار الزوار',
  },
  {
    id: 'alb_crops_01',
    title: 'سمسم القضارف الأبيض درجة أولى للتصدير (جوال 100 كجم)',
    description: 'سمسم أبيض نخب أول غربلة وتعبئة حديثة، مواصفات قياسية للتصدير والمعاصر، خالي من الشوائب بنسبة 99.5%، متوفر كميات كبيرة من المخزن مباشرة للتسليم.',
    category: 'livestock_crops',
    categoryNameAr: 'محاصيل وثروة حيوانية',
    priceSdg: 185000,
    priceUsd: 68,
    city: 'القضارف',
    state: 'القضارف',
    condition: 'إنتاج محلي نخب أول',
    imageUrl: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
    sellerName: 'وكالة محاصيل الفشقة',
    sellerType: 'merchant',
    sellerPhone: '+249915556677',
    sellerWhatsapp: '+249915556677',
    isVerifiedMerchant: true,
    viewsCount: 890,
    featured: false,
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    locationDetails: 'مخازن المنطقة الصناعية بالقضارف',
  },
  {
    id: 'alb_groc_01',
    title: 'سكر كنانة نقي فاخر عبوة 10 كجم و50 كجم جملة للمتاجر',
    description: 'سكر كنانة نقي أبيض بلورات فاخرة، الكميات متوفرة في كافة فروعنا مع إمكانية التوصيل والشحن لكافة مدن ولاية البحر الأحمر ونهر النيل، دفع عبر بنكك مباشرة.',
    category: 'groceries',
    categoryNameAr: 'سلع ومواد تموينية',
    priceSdg: 31500,
    priceUsd: 12,
    city: 'عطبرة',
    state: 'نهر النيل',
    condition: 'جديد إنتاج كنانة',
    imageUrl: '/assets/images/product_sugar_kenana_1792173270044.jpg',
    sellerName: 'مؤسسة الرواد التجارية (المتجر المعتمد)',
    sellerType: 'merchant',
    sellerPhone: '+249912345678',
    sellerWhatsapp: '+249912345678',
    isVerifiedMerchant: true,
    viewsCount: 3120,
    featured: true,
    createdAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
    locationDetails: 'سوق عطبرة الكبير - مجمع الرواد',
    bankakAccount: '',
  },
  {
    id: 'alb_elec_02',
    title: 'سامسونج جالكسي S24 ألترا 512 جيجابايت تيتانيوم كرتونة',
    description: 'Samsung Galaxy S24 Ultra 512GB Titanium Grey, شريحتين Nano-SIM + eSIM، قلم S-Pen مدمج، يدعم الذكاء الاصطناعي Galaxy AI بالكامل، ملحقات أصلية كاملة.',
    category: 'electronics',
    categoryNameAr: 'هواتف وإلكترونيات',
    priceSdg: 2950000,
    priceUsd: 1090,
    city: 'كسلا',
    state: 'كسلا',
    condition: 'جديد كرتونة',
    imageUrl: 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80',
    sellerName: 'البرنس للموبايل والإلكترونيات',
    sellerType: 'individual',
    sellerPhone: '+249918765432',
    sellerWhatsapp: '+249918765432',
    isVerifiedMerchant: false,
    viewsCount: 1140,
    featured: false,
    createdAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
    locationDetails: 'كسلا - السوق الشعبي',
  },
  {
    id: 'alb_prop_02',
    title: 'منزل لودبيرنق مسلح تشطيب سوبر ديلوكس حي النهضة',
    description: 'مساحة 400 متر مربع، مبني لودبيرنق يركب طابقين إضافية، 4 غرف، صالون كبير، 3 حمامات، حوش واسع سيراميك، جاهز للسكن الفوري، شهادة بحث ملك حر.',
    category: 'real_estate',
    categoryNameAr: 'عقارات وأراضي',
    priceSdg: 48000000,
    priceUsd: 17800,
    city: 'عطبرة',
    state: 'نهر النيل',
    condition: 'جديد',
    imageUrl: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=800&q=80',
    sellerName: 'مكتب الوفاق العقاري',
    sellerType: 'merchant',
    sellerPhone: '+249922334455',
    sellerWhatsapp: '+249922334455',
    isVerifiedMerchant: true,
    viewsCount: 1890,
    featured: false,
    createdAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
    locationDetails: 'عطبرة - حي النهضة مربع 4',
  },
  {
    id: 'alb_fash_01',
    title: 'ثياب سودانية توتال سويسري حرير كريب مع تطريز شك يدوي',
    description: 'أرقى تشكيلة ثياب مناسبات وأعراس، قماش توتال سويسري أصلي بارد وثابت، تطريز حرير وشك خرز يدوي فاخر، ألوان زاهية وكميات حصرية للأناقة السودانية.',
    category: 'fashion',
    categoryNameAr: 'أزياء وموضة',
    priceSdg: 450000,
    priceUsd: 165,
    city: 'بورتسودان',
    state: 'البحر الأحمر',
    condition: 'جديد أصلي',
    imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
    sellerName: 'بوتيك النيلين للأزياء الراقية',
    sellerType: 'merchant',
    sellerPhone: '+249912987654',
    sellerWhatsapp: '+249912987654',
    isVerifiedMerchant: true,
    viewsCount: 650,
    featured: false,
    createdAt: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
    locationDetails: 'بورتسودان - شارع البلدية',
  },
  {
    id: 'alb_serv_01',
    title: 'خدمات تخليص جمركي وترحيل بضائع ميناء بورتسودان',
    description: 'تخليص ومناولة كافة الحاويات والبضائع بالميناء الجنوبي والشمالي، سرعة في الإجراءات الجمركية، تأمين أساطيل شاحنات للنقل والتوزيع لكافة الولايات.',
    category: 'services',
    categoryNameAr: 'خدمات وأعمال',
    priceSdg: 120000,
    priceUsd: 45,
    city: 'بورتسودان',
    state: 'البحر الأحمر',
    condition: 'خدمة معتمدة',
    imageUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80',
    sellerName: 'مكتب البندر للخدمات اللوجستية والتخليص',
    sellerType: 'showroom',
    sellerPhone: '+249911998877',
    sellerWhatsapp: '+249911998877',
    isVerifiedMerchant: true,
    viewsCount: 1350,
    featured: true,
    createdAt: new Date(Date.now() - 20 * 3600 * 1000).toISOString(),
    locationDetails: 'بورتسودان - قرب رئاسة هيئة الموانئ البحرية',
  },
];


/** Ads that ship with the platform so the market is never empty. */
const INITIAL_MARKET_BANNERS: MarketBanner[] = [
  {
    id: 'bnr_cars',
    title: 'أعلن عن معرض سياراتك هنا',
    subtitle: 'كن من أوائل المعلنين في سوق سند',
    badge: '★★★★★',
    imageUrl: '/assets/images/albander_hyundai_car_1792184093653.jpg',
    active: true,
    sortOrder: 1,
    advertiserName: 'معرض السيارات المعتمد',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'bnr_appliances',
    title: 'عروض الأجهزة الكهربائية والمكيفات',
    subtitle: 'أفضل الأسعار مع ضمان معتمد وتركيب فوري',
    badge: 'ضمان معتمد',
    imageUrl: '/assets/aistudio/Screenshot_________________9bd493de.jpg',
    active: true,
    sortOrder: 2,
    advertiserName: 'معرض الأجهزة المنزلية',
    createdAt: '2026-10-01T08:05:00.000Z',
  },
  {
    id: 'bnr_groceries',
    title: 'تسوق من المتاجر الكبرى المعتمدة',
    subtitle: 'مواد تموينية وغذائية بالجملة والدفع ببنكك',
    badge: 'توصيل سريع',
    imageUrl: '/assets/images/sanad_pos_hero_1792173270140.jpg',
    active: true,
    sortOrder: 3,
    advertiserName: 'منصة سند',
    createdAt: '2026-10-01T08:10:00.000Z',
  },
];

const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'ntf_seed_ad',
    app: 'admin',
    kind: 'new_ad',
    title: 'إعلان جديد بانتظار الموافقة',
    body: 'لابتوب وماك بوك مستعمل بحالة ممتازة — رسوم النشر مجانية.',
    linkTab: 'market_ads',
    read: false,
    createdAt: '2026-10-20T08:30:00.000Z',
  },
  {
    id: 'ntf_seed_store',
    app: 'admin',
    kind: 'new_store_request',
    title: 'طلب متجر جديد',
    body: 'مطعم نيل كسلا (كسلا) — فرعان، قيمة التسجيل 50,000 ج.س.',
    linkTab: 'tenant_requests',
    read: false,
    createdAt: '2026-10-20T07:10:00.000Z',
  },
  {
    id: 'ntf_seed_order',
    app: 'merchant',
    kind: 'new_order',
    title: 'طلب شراء جديد من تطبيق الجمهور',
    body: 'طلب ORD-2026-101 بقيمة 45,000 ج.س — جاهز للتجهيز.',
    linkTab: 'storefront',
    read: false,
    createdAt: '2026-10-20T09:05:00.000Z',
  },
  {
    id: 'ntf_seed_client',
    app: 'client',
    kind: 'order_status',
    title: 'طلبك في الطريق',
    body: 'طلبك ORD-2026-101 خرج للتوصيل، يرجى الاستعداد لاستلامه.',
    linkTab: 'track_order',
    read: false,
    createdAt: '2026-10-20T09:40:00.000Z',
  },
];

const INITIAL_TENANT_APPLICATIONS: TenantApplication[] = [
  {
    id: 'tapp_demo_pending',
    storeName: 'مطعم نيل كسلا',
    ownerName: 'عثمان إدريس',
    wilaya: 'كسلا',
    city: 'كسلا',
    phone: '0913224455',
    email: 'nile.kassala@example.com',
    branchesCount: 2,
    businessType: 'مطاعم وكافيهات',
    notes: 'نرغب في ربط فرعين ونقطة بيع واحدة في البداية.',
    source: 'client',
    status: 'pending',
    registrationFeeSdg: 50000,
    createdAt: '2026-10-15T09:20:00.000Z',
  },
  {
    id: 'tapp_demo_approved',
    storeName: 'بقالة البركة',
    ownerName: 'فاطمة عبد الرحمن',
    wilaya: 'الخرطوم',
    city: 'أم درمان',
    phone: '0922334455',
    branchesCount: 1,
    businessType: 'بقالات ومواد غذائية',
    source: 'merchant',
    status: 'approved',
    registrationFeeSdg: 50000,
    activationCode: 'SND-7K2M-9Q4P',
    codeSentVia: 'whatsapp',
    codeSentAt: '2026-10-12T11:05:00.000Z',
    reviewedBy: 'إدارة سند',
    reviewedAt: '2026-10-12T11:05:00.000Z',
    createdAt: '2026-10-11T08:00:00.000Z',
  },
];

const INITIAL_MARKET_ADS: MarketAd[] = [
  {
    id: 'mkt_ad_aircon',
    title: 'مكيفات آيس فخامة وجودة',
    category: 'الإلكترونيات',
    priceSdg: 1350000,
    location: 'الخرطوم',
    phone: '0912345678',
    whatsapp: '0912345678',
    description: 'مكيفات ماء كرتين أصلية وموفرة للطاقة مع كفالة سنتين وتركيب فوري.',
    imageUrl: '/assets/images/product_cooking_oil_1792173269992.jpg',
    isVip: true,
    publisherName: 'معرض الأجهزة المعتمد',
    ownerToken: 'seed-owner-aircon',
    feeSdg: 5000,
    status: 'approved',
    reviewedBy: 'إدارة سند',
    reviewedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
  },
  {
    id: 'mkt_ad_car',
    title: 'أعلن عن معرض سياراتك هنا',
    category: 'السيارات والمركبات',
    priceSdg: 0,
    location: 'الخرطوم',
    phone: '0913009060',
    whatsapp: '0913009060',
    description: 'كن من أوائل المعلنين في البندر وسند.',
    imageUrl: '/assets/images/albander_hyundai_car_1792184093653.jpg',
    isVip: false,
    publisherName: 'منصة سند',
    ownerToken: 'seed-owner-cars',
    feeSdg: 0,
    status: 'approved',
    reviewedBy: 'إدارة سند',
    reviewedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 30 * 3600 * 1000).toISOString(),
  },
  {
    id: 'mkt_ad_laptop',
    title: 'لابتوب وماك بوك مستعمل بحالة ممتازة',
    category: 'الإلكترونيات',
    priceSdg: 850000,
    location: 'بورتسودان',
    phone: '0912556677',
    description: 'ماك بوك برو 2021، ذاكرة 16 جيجا، بطارية أصلية.',
    imageUrl: '/assets/images/albander_macbook_laptop_1792184108039.jpg',
    isVip: false,
    publisherName: 'سارة خالد',
    ownerToken: 'seed-owner-laptop',
    feeSdg: 0,
    status: 'pending',
    createdAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
  },
];

class Database {
  private data: DatabaseSchema;
  private tableDefs: TableDef[] = [];
  private ready: Promise<void> | null = null;
  private dirty = false;
  /** Fallback counters only when no persistent database is configured. */
  private documentSequences = new Map<string, number>();
  /** Row-level snapshot of what Postgres already holds. */
  private baseline: Baseline = new Map();
  /** آخر مرة قُرئت الجداول من القاعدة (لتفادي قراءة كاملة على كل طلب). */
  private lastRefreshAt = 0;

  constructor() {
    // Synchronous seed so the API still answers if the database is unreachable.
    this.data = this.getInitialSeedData();
  }

  /* ------------------------------------------------------------------ */
  /*  Postgres lifecycle                                                */
  /* ------------------------------------------------------------------ */

  /** Create the schema (once per process) and make sure seed data exists. */
  public async init(): Promise<void> {
    if (!isDbEnabled()) {
      console.warn('[DB] DATABASE_URL not set — running in memory-only mode. Data will NOT persist.');
      return;
    }

    if (!this.ready) {
      this.ready = (async () => {
        const seed = this.getInitialSeedData() as unknown as Record<string, any[]>;
        this.tableDefs = await ensureSchema(seed);
        /* أعمدة جديدة في جداول موجودة (بدون فقدان بيانات) */
        await this.ensureRowColumns();

        const loaded = await loadAll(this.tableDefs);
        const hasTenants = (loaded.tenants || []).length > 0;

        if (hasTenants) {
          this.data = { ...this.data, ...loaded } as DatabaseSchema;

          // A collection added after the database was first created starts
          // empty; seed it so new features ship with sensible defaults.
          const missing = Object.entries(seed).filter(
            ([collection, rows]) =>
              rows.length > 0 && (loaded[collection] || []).length === 0
          );
          for (const [collection, rows] of missing) {
            (this.data as any)[collection] = rows;
          }
          if (missing.length > 0) {
            await persistAll(
              this.tableDefs,
              this.data as unknown as Record<string, any[]>,
              new Set(missing.map(([c]) => c))
            );
            for (const [collection] of missing) {
              loaded[collection] = (this.data as any)[collection];
            }
            console.log('[DB] Seeded new collections:', missing.map(([c]) => c).join(', '));
          }

          /* بيانات الطبقات المحفوظة قديماً في __extra تعود لأعمدتها */
          this.repairSegmentColumns();

          /*
           * إزالة متجر العرض التجريبي من قاعدة حيّة.
           * كانت البذرة تُزرع عند أول إقلاع ثم تبقى للأبد وتظهر في السوق
           * العام كمتجر يعمل. التنظيف هنا مرة واحدة بعد التحميل مباشرة،
           * وقبل أي طلب يستعلم عن المتاجر.
           */
          try {
            const prune = this.pruneDemoSeed();
            if (Object.keys(prune.removed).length > 0) console.log('[DB] demo seed removed:', JSON.stringify(prune.removed));
            if (prune.kept.length) console.warn('[DB] demo tenant kept — has real user activity:', prune.kept.join(','));
          } catch (err) {
            console.warn('[DB] demo prune skipped:', err instanceof Error ? err.message : String(err));
          }

          /* الليرة التركية: لا ينشرها المصدر، فتبقى على رقم البذرة بلا نهاية */
          try { this.repairTryRate(); } catch (err) {
            console.warn('[DB] TRY repair skipped:', err instanceof Error ? err.message : String(err));
          }

          this.captureBaseline();
          console.log('[DB] Loaded from Postgres:', Object.entries(loaded)
            .map(([k, v]) => `${k}=${v.length}`)
            .join(' '));
        } else {
          this.data = seed as unknown as DatabaseSchema;
          await persistAll(this.tableDefs, seed);
          console.log('[DB] Empty database — seeded initial Sanad data.');
        }
      })();

      this.ready.catch((err) => {
        console.error('[DB] Init failed, continuing with in-memory seed:', (err as Error).message);
        this.ready = null;
      });
    }

    await this.ready;
  }

  /**
   * إعادة قراءة كل الجداول.
   * ---------------------------------------------------------------------
   * ⚠️ حصة Neon (٥ جيجا نقل شهرياً) كانت تنتهي في منتصف الشهر.
   * السبب: `refresh()` تُنفَّذ في **كل** طلب API، و`loadAll` تقرأ ٤٠ جدولاً
   * كاملة في استعلام واحد. التطبيق يسأل باستمرار (جرس الإشعارات كل ٦٠ ثانية،
   * أسعار الصرف كل ٦٠ ثانية، ...) ⇒ آلاف الطلبات يومياً × حجم القاعدة كاملاً
   * = الجيجابايتات تتآكل بسرعة.
   *
   * الحل: ذاكرة صالحة لثوانٍ بدل قراءة كاملة لكل طلب.
   *  • القراءات (GET) تستخدم الذاكرة إن كان عمرها أقل من `maxAgeMs`.
   *  • الكتابات (POST/PATCH/DELETE) تُجبر القراءة الكاملة — فلا تُحسب فوق
   *    بيانات قديمة، وهذا مسار البيع/المخزون الحسّاس.
   *  • الكتابة على هذه النسخة تُصفّر العمر فوراً (flush) فلا نقرأ ما كتبناه.
   *
   * لو القاعدة خارج نطاق التغطية أو فشلت القراءة، نرمي الخطأ كما كان.
   */
  public async refresh(options: { force?: boolean; maxAgeMs?: number } = {}): Promise<void> {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;

    const maxAgeMs = options.maxAgeMs ?? 0;
    const fresh = this.lastRefreshAt > 0 && Date.now() - this.lastRefreshAt < maxAgeMs;

    if (!options.force && fresh) {
      /* الذاكرة ما زالت صالحة — نوفّر قراءة القاعدة كاملة */
      return;
    }

    const loaded = await loadAll(this.tableDefs);
    this.data = { ...this.data, ...loaded } as DatabaseSchema;
    this.captureBaseline();
    this.lastRefreshAt = Date.now();
  }

  /**
   * إعادة قراءة جدول واحد فقط بدل الأربعين.
   * ---------------------------------------------------------------------
   * شاشة الإشعارات تسأل كل فترة؛ قراءة القاعدة كلها من أجل جدول واحد هي
   * بالضبط ما استهلك حصة Neon. هذه الدالة تقرأ الجدول المطلوب فقط وتدمجه
   * في الذاكرة (بلا فقدان ما في الذاكرة)، ثم تحدّث بصمة هذا الجدول وحده.
   */
  public async refreshCollection(collection: string): Promise<void> {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    const def = this.tableDefs.find((d) => d.collection === collection);
    if (!def) return;
    const loaded = await loadAll([def]);
    const rows = loaded[collection];
    if (Array.isArray(rows)) {
      (this.data as any)[collection] = rows;
      const partial = buildBaseline([def], this.data as unknown as Record<string, any[]>);
      for (const [name, snapshot] of partial) this.baseline.set(name, snapshot);
    }
  }

  /** Remember exactly which rows Postgres already holds. */
  private captureBaseline(): void {
    this.baseline = buildBaseline(
      this.tableDefs,
      this.data as unknown as Record<string, any[]>
    );
  }

  /** Flush the in-memory snapshot back to Postgres. Serialised by an advisory
   *  lock so concurrent lambdas cannot overwrite each other. */
  public async flush(options: { lock?: boolean } = {}): Promise<void> {
    const useLock = options.lock !== false;
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    if (!this.dirty) return;

    const release = useLock ? await acquireWriteLock() : async () => {};
    try {
      const result = await persistDiff(
        this.tableDefs,
        this.data as unknown as Record<string, any[]>,
        this.baseline
      );

      this.dirty = false;
      /* كتبنا الآن على القاعدة، فالذاكرة والقاعدة متطابقتان */
      this.lastRefreshAt = Date.now();

      if (result.upserts || result.deletes) {
        // Re-snapshot only the collections we just wrote.
        const partial = buildBaseline(
          this.tableDefs.filter((d) => result.collections.includes(d.collection)),
          this.data as unknown as Record<string, any[]>
        );
        for (const [collection, rows] of partial) {
          this.baseline.set(collection, rows);
        }
      }
    } finally {
      await release();
    }
  }

  /**
   * إعادة قراءة جدول الإشعارات من Postgres فقط.
   * ---------------------------------------------------------------------
   * ليه: منع تكرار التنبيهات على قنوات خارجية (تلجرام). مفتاح «أُرسل اليوم»
   * يُكتب في نسخة Vercel التي نفّذت الطلب؛ النسخة التالية كان دماغها فارغاً
   * فترسل نفس التنبيه مرة أخرى. بقراءة الجدول قبل الفحص نضمن أن كل نسخة ترى
   * ما كتبته الأخريات. خفيفة: جدول واحد ومحدود بـ300 صف.
   */
  public async reloadNotifications(): Promise<void> {
    if (!isDbEnabled() || this.tableDefs.length === 0) return;
    const def = this.tableDefs.find((d) => d.collection === 'notifications');
    if (!def) return;
    try {
      const loaded = await loadAll([def]);
      const rows = loaded.notifications;
      if (Array.isArray(rows) && rows.length > 0) {
        /* دمج بلا فقدان: أي إشعار في الذاكرة وغير موجود في القراءة يبقى */
        const byId = new Map<string, any>();
        for (const row of rows) byId.set(row.id, row);
        for (const row of this.data.notifications || []) if (!byId.has(row.id)) byId.set(row.id, row);
        this.data.notifications = [...byId.values()].sort(
          (a: any, b: any) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
        ).slice(0, 300);
      }
    } catch (err) {
      console.warn('[db] reloadNotifications failed:', (err as Error)?.message);
    }
  }

  /**
   * Atomic document counter. The advisory lock around the whole snapshot flush
   * is not enough for numbering: two instances can read the same max before
   * either flushes. This counter is incremented inside Postgres itself.
   */
  public async nextDocumentSequence(key: string, atLeast: number): Promise<number> {
    if (!isDbEnabled()) {
      const current = Number((this.documentSequences.get(key) || 0));
      const next = Math.max(current + 1, atLeast);
      this.documentSequences.set(key, next);
      return next;
    }
    await query('CREATE TABLE IF NOT EXISTS sanad_document_sequences (key text PRIMARY KEY, value double precision NOT NULL)');
    const { rows } = await query(
      `INSERT INTO sanad_document_sequences AS seq (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = GREATEST(seq.value + 1, EXCLUDED.value)
       RETURNING value`,
      [key, atLeast],
    );
    return Number(rows[0].value);
  }

  /** Table definition lookup for the atomic POS path. */
  public tableDefFor(collection: string): TableDef | undefined {
    return this.tableDefs.find((d) => d.collection === collection);
  }

  /**
   * Marks a row as already written by an atomic transaction, so the generic
   * snapshot flush does not overwrite it with a stale in-memory value.
   */
  public markRowPersisted(collection: string, id: string): void {
    const rows = (this.data as any)[collection];
    if (!Array.isArray(rows)) return;
    const row = rows.find((r: any) => String(r?.id) === String(id));
    if (!row) return;
    let map = this.baseline.get(collection);
    if (!map) { map = new Map(); this.baseline.set(collection, map); }
    map.set(String(id), JSON.stringify(row));
  }

  /** Context handed to the atomic POS helpers. */
  public atomicContext(): AtomicContext {
    return {
      data: this.data,
      tableDefFor: (c) => this.tableDefFor(c),
      markRowPersisted: (c, id) => this.markRowPersisted(c, id),
    };
  }

  public async shutdown(): Promise<void> {
    await closePool();
  }

  /* ------------------------------------------------------------------ */
  /*  Market ads (public listings with admin moderation)                 */
  /* ------------------------------------------------------------------ */

  public getMarketAds(): MarketAd[] {
    return this.data.marketAds || [];
  }

  public getMarketAd(id: string): MarketAd | undefined {
    return (this.data.marketAds || []).find((a) => a.id === id);
  }

  /** New ads always enter as `pending` — nothing reaches the market unreviewed. */
  public createMarketAd(
    input: Omit<MarketAd, 'id' | 'status' | 'createdAt'>
  ): MarketAd {
    const ad: MarketAd = {
      ...input,
      id: newId('mkt'),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    this.data.marketAds = [ad, ...(this.data.marketAds || [])];
    this.save();
    return ad;
  }

  public reviewMarketAd(
    id: string,
    decision: {
      decision: 'approved' | 'rejected';
      note?: string;
      reviewedBy?: string;
      paymentConfirmed?: boolean;
    }
  ): MarketAd | null {
    const ad = this.getMarketAd(id);
    if (!ad) return null;

    ad.status = decision.decision;
    ad.reviewedBy = decision.reviewedBy || 'إدارة سند';
    ad.reviewedAt = new Date().toISOString();

    if (decision.decision === 'rejected') {
      ad.rejectionReason = decision.note || 'لم يستوف الإعلان شروط النشر.';
    } else {
      ad.rejectionReason = undefined;
      if (decision.paymentConfirmed) {
        ad.paymentRef = ad.paymentRef || `PAID-${new Date().toISOString().slice(0, 10)}`;
      }
    }

    this.save();
    return ad;
  }

  /**
   * Deletion rules:
   *  - the publisher must present the token issued to their device
   *  - an admin can delete anything
   */
  /**
   * تعديل إعلان يملكه صاحب الجهاز الذي نشره.
   * لا يغيّر الحالة ولا الرسوم — التصحيح فقط (عنوان/صورة/سعر/وصف).
   */
  public updateMarketAd(
    id: string,
    auth: { ownerToken?: string },
    patch: Partial<{
      title: string;
      category: string;
      priceSdg: number;
      location: string;
      phone: string;
      whatsapp: string;
      description: string;
      imageUrl: string;
      videoUrl?: string;
    }>
  ): { ok: boolean; reason?: 'NOT_FOUND' | 'FORBIDDEN'; ad?: any } {
    const ad = this.getMarketAd(id);
    if (!ad) return { ok: false, reason: 'NOT_FOUND' };

    const isOwner = !!auth.ownerToken && ad.ownerToken === auth.ownerToken;
    if (!isOwner) return { ok: false, reason: 'FORBIDDEN' };

    Object.assign(ad, patch);
    ad.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, ad };
  }

  public deleteMarketAd(
    id: string,
    auth: { ownerToken?: string; admin?: boolean }
  ): { ok: boolean; reason?: 'NOT_FOUND' | 'FORBIDDEN' } {
    const ad = this.getMarketAd(id);
    if (!ad) return { ok: false, reason: 'NOT_FOUND' };

    const isOwner = !!auth.ownerToken && ad.ownerToken === auth.ownerToken;
    if (!isOwner && !auth.admin) {
      return { ok: false, reason: 'FORBIDDEN' };
    }

    this.data.marketAds = (this.data.marketAds || []).filter((a) => a.id !== id);
    this.save();
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /*  Store applications (شops asking to join the platform)              */
  /* ------------------------------------------------------------------ */

  public getTenantApplications(): TenantApplication[] {
    return this.data.tenantApplications || [];
  }

  public getTenantApplication(id: string): TenantApplication | undefined {
    return (this.data.tenantApplications || []).find((a) => a.id === id);
  }

  /** Applications always start as `pending` — the admin decides. */
  public createTenantApplication(
    input: Omit<TenantApplication, 'id' | 'status' | 'createdAt' | 'activationCode'>
  ): TenantApplication {
    const application: TenantApplication = {
      ...input,
      id: newId('tapp'),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    this.data.tenantApplications = [application, ...(this.data.tenantApplications || [])];
    this.save();
    return application;
  }

  public reviewTenantApplication(
    id: string,
    decision: {
      decision: 'approved' | 'rejected';
      note?: string;
      reviewedBy?: string;
      registrationFeeSdg?: number;
      activationCode?: string;
      codeSentVia?: 'whatsapp' | 'sms' | 'email';
    }
  ): TenantApplication | null {
    const application = this.getTenantApplication(id);
    if (!application) return null;

    application.status = decision.decision;
    application.reviewedBy = decision.reviewedBy || 'إدارة سند';
    application.reviewedAt = new Date().toISOString();

    if (typeof decision.registrationFeeSdg === 'number' && decision.registrationFeeSdg >= 0) {
      application.registrationFeeSdg = decision.registrationFeeSdg;
    }

    if (decision.decision === 'rejected') {
      application.rejectionReason = decision.note || 'لم يستوف طلب المتجر شروط الانضمام.';
      application.activationCode = undefined;
    } else {
      application.rejectionReason = undefined;
      application.activationCode = decision.activationCode || application.activationCode;
      if (decision.codeSentVia) {
        application.codeSentVia = decision.codeSentVia;
        application.codeSentAt = new Date().toISOString();
      }
    }

    this.save();
    return application;
  }

  public markTenantApplicationCodeSent(
    id: string,
    via: 'whatsapp' | 'sms' | 'email'
  ): TenantApplication | null {
    const application = this.getTenantApplication(id);
    if (!application || !application.activationCode) return null;
    application.codeSentVia = via;
    application.codeSentAt = new Date().toISOString();
    this.save();
    return application;
  }

  public deleteTenantApplication(id: string): boolean {
    const before = (this.data.tenantApplications || []).length;
    this.data.tenantApplications = (this.data.tenantApplications || []).filter((a) => a.id !== id);
    const removed = this.data.tenantApplications.length !== before;
    if (removed) this.save();
    return removed;
  }

  /* ------------------------------------------------------------------ */
  /*  Notifications                                                      */
  /* ------------------------------------------------------------------ */

  public getNotifications(filter: {
    app: 'client' | 'merchant' | 'admin';
    ownerToken?: string;
    tenantId?: string;
    limit?: number;
  }): AppNotification[] {
    const all = this.data.notifications || [];
    const rows = all
      .filter((n) => n.app === filter.app)
      .filter((n) => {
        // Device-targeted notifications only go to their owner
        if (n.recipientToken) return !!filter.ownerToken && n.recipientToken === filter.ownerToken;
        return true;
      })
      .filter((n) => {
        /*
         * إشعارات بدون متجر:
         *  • إشعارات العرض التجريبية (ntf_seed_*) لا تُعرض لتاجر حقيقي — كانت
         *    تظهر «إشعار تجريبي» و«طلب شراء جديد» في جرس كل متجر.
         *  • أي إعلان عام حقيقي (system) يظل يظهر للجميع.
         */
        if (!n.tenantId) {
          if (filter.tenantId && String(n.id).startsWith('ntf_seed_')) return false;
          return true;
        }
        return !filter.tenantId || n.tenantId === filter.tenantId;
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    return filter.limit ? rows.slice(0, filter.limit) : rows;
  }

  /* ---------------- Market auctions ---------------- */

  public getMarketAuctions(): MarketAuction[] {
    return this.data.marketAuctions || [];
  }

  public createMarketAuction(
    input: Omit<MarketAuction, 'id' | 'createdAt' | 'status'>
  ): MarketAuction {
    const auction: MarketAuction = {
      ...input,
      id: `auc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      /* لا نشر تلقائي: كل مزاد جديد يبدأ «قيد المراجعة» حتى تقرر الإدارة */
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data.marketAuctions = [auction, ...(this.data.marketAuctions || [])];
    this.save();
    return auction;
  }

  public placeBid(auctionId: string, amountSdg: number, bidder: string): MarketAuction | null {
    const list = this.data.marketAuctions || [];
    const idx = list.findIndex((a) => a.id === auctionId);
    if (idx < 0) return null;
    const current = list[idx];
    const floor = (current.topBidSdg ?? current.startPriceSdg) + current.minIncrementSdg;
    if (amountSdg < floor) return null;
    const updated: MarketAuction = {
      ...current,
      topBidSdg: amountSdg,
      topBidder: bidder,
    };
    list[idx] = updated;
    this.data.marketAuctions = list;
    this.save();
    return updated;
  }

  /** قرار الإدارة على مزاد: نشر أو رفض (مع سبب). */
  public reviewMarketAuction(
    id: string,
    decision: { decision: 'approved' | 'rejected'; note?: string; reviewedBy?: string }
  ): MarketAuction | null {
    const list = this.data.marketAuctions || [];
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    const updated: MarketAuction = {
      ...list[idx],
      status: decision.decision,
      rejectionReason: decision.decision === 'rejected' ? decision.note || '' : undefined,
      reviewedBy: decision.reviewedBy || 'إدارة سند',
      reviewedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.data.marketAuctions = list;
    this.save();
    return updated;
  }

  /** إغلاق المزادات المنتهية زمنياً — يُنادى عند كل قراءة. */
  public closeExpiredAuctions(): number {
    const list = this.data.marketAuctions || [];
    const now = Date.now();
    let n = 0;
    for (const a of list) {
      if (a.status === 'approved' && Date.parse(a.endsAt) < now) {
        a.status = 'closed';
        n++;
      }
    }
    if (n) this.save();
    return n;
  }

  public deleteMarketAuction(id: string, ownerToken: string): boolean {
    const list = this.data.marketAuctions || [];
    const target = list.find((a) => a.id === id);
    if (!target || target.ownerToken !== ownerToken) return false;
    this.data.marketAuctions = list.filter((a) => a.id !== id);
    this.save();
    return true;
  }

  public hasNotificationKey(key: string): boolean {
    return (this.data.notifications || []).some((n) => n.dedupeKey === key);
  }

  public getNotification(id: string): AppNotification | undefined {
    return (this.data.notifications || []).find((n) => n.id === id);
  }

  public getNotificationByDedupeKey(key: string): AppNotification | undefined {
    return (this.data.notifications || []).find((n) => n.dedupeKey === key);
  }

  public createNotification(
    input: Omit<AppNotification, 'id' | 'createdAt' | 'read'>
  ): AppNotification {
    if (input.dedupeKey) {
      const existing = (this.data.notifications || []).find((n) => n.dedupeKey === input.dedupeKey);
      if (existing) return existing;
    }
    const notification: AppNotification = {
      ...input,
      id: newId('ntf'),
      read: false,
      createdAt: new Date().toISOString(),
    };

    // Keep the feed bounded — old notifications are dropped automatically.
    this.data.notifications = [notification, ...(this.data.notifications || [])].slice(0, 300);
    this.save();
    return notification;
  }

  public markNotificationRead(id: string): boolean {
    const notification = (this.data.notifications || []).find((n) => n.id === id);
    if (!notification) return false;
    notification.read = true;
    this.save();
    return true;
  }

  public markAllNotificationsRead(filter: {
    app: 'client' | 'merchant' | 'admin';
    ownerToken?: string;
    tenantId?: string;
  }): number {
    let changed = 0;
    for (const n of this.data.notifications || []) {
      if (n.app !== filter.app || n.read) continue;
      if (n.recipientToken && n.recipientToken !== filter.ownerToken) continue;
      if (filter.tenantId && n.tenantId !== filter.tenantId) continue;
      n.read = true;
      changed++;
    }
    if (changed > 0) this.save();
    return changed;
  }

  public deleteNotification(id: string): boolean {
    const before = (this.data.notifications || []).length;
    this.data.notifications = (this.data.notifications || []).filter((n) => n.id !== id);
    const removed = this.data.notifications.length !== before;
    if (removed) this.save();
    return removed;
  }

  /* Push subscriptions (one row per device per app) */
  public savePushSubscription(
    input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>
  ): PushSubscriptionRecord {
    const all = this.data.pushSubscriptions || [];
    const existing = all.find((s) => s.endpoint === input.endpoint && s.app === input.app);

    if (existing) {
      existing.keys = input.keys;
      existing.ownerToken = input.ownerToken;
      existing.tenantId = input.tenantId;
      existing.lastSeenAt = new Date().toISOString();
      this.save();
      return existing;
    }

    const record: PushSubscriptionRecord = {
      ...input,
      id: newId('push'),
      createdAt: new Date().toISOString(),
    };
    this.data.pushSubscriptions = [record, ...all].slice(0, 500);
    this.save();
    return record;
  }

  public getPushSubscriptions(filter: { app?: string; ownerToken?: string; tenantId?: string }): PushSubscriptionRecord[] {
    return (this.data.pushSubscriptions || []).filter((s) => {
      if (filter.app && s.app !== filter.app) return false;
      if (filter.ownerToken && s.ownerToken !== filter.ownerToken) return false;
      if (filter.tenantId && s.tenantId !== filter.tenantId) return false;
      return true;
    });
  }

  /** VAPID keys live in the database so every serverless instance uses the same pair. */
  public getPushKeys(): { publicKey: string; privateKey: string } | null {
    const row = (this.data.pushKeys || [])[0];
    return row ? { publicKey: row.publicKey, privateKey: row.privateKey } : null;
  }

  public savePushKeys(keys: { publicKey: string; privateKey: string }): void {
    this.data.pushKeys = [
      { id: 'push_keys_main', ...keys, createdAt: new Date().toISOString() },
    ];
    this.save();
  }

  public deletePushSubscription(endpoint: string): boolean {
    const before = (this.data.pushSubscriptions || []).length;
    this.data.pushSubscriptions = (this.data.pushSubscriptions || []).filter(
      (s) => s.endpoint !== endpoint
    );
    const removed = this.data.pushSubscriptions.length !== before;
    if (removed) this.save();
    return removed;
  }

  /* ------------------------------------------------------------------ */
  /*  Market banners                                                     */
  /* ------------------------------------------------------------------ */

  public getMarketBanners(onlyActive = false): MarketBanner[] {
    return (this.data.marketBanners || [])
      .filter((b) => (onlyActive ? b.active : true))
      /*
       * الشريط الرفيع = إعلانات المتاجر باشتراك. لا يظهر البانر للجمهور إن
       * انتهى اشتراكه (يبقى في لوحة الإدارة للمراجعة والتجديد).
       * البانرات بلا placement تُعامل 'stores' (توافق خلفي).
       */
      .filter((b) => (b.placement || 'stores') === 'stores')
      .filter((b) => {
        const sub = (b as any).subscription;
        if (!sub) return true; // بانر إدارة/قديم بلا اشتراك
        return sub.status === 'active' && new Date(sub.endsAt).getTime() > Date.now();
      })
      .slice()
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  public createMarketBanner(
    input: Omit<MarketBanner, 'id' | 'createdAt'>
  ): MarketBanner {
    const banner: MarketBanner = {
      ...input,
      id: newId('bnr'),
      clicks: 0,
      impressions: 0,
      createdAt: new Date().toISOString(),
    };
    this.data.marketBanners = [...(this.data.marketBanners || []), banner];
    this.save();
    return banner;
  }

  public updateMarketBanner(
    id: string,
    patch: Partial<Omit<MarketBanner, 'id' | 'createdAt'>>
  ): MarketBanner | null {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    Object.assign(banner, patch);
    this.save();
    return banner;
  }

  public getMarketBanner(id: string): MarketBanner | null {
    return (this.data.marketBanners || []).find((b) => b.id === id) || null;
  }

  /** UTC day key — keeps reports stable across serverless instances. */
  private dayKey(d = new Date()): string {
    return d.toISOString().slice(0, 10);
  }

  private bumpDaily(banner: MarketBanner, field: 'i' | 'c', count = 1): void {
    const day = this.dayKey();
    if (!banner.daily) banner.daily = {};
    const row = banner.daily[day] || { i: 0, c: 0 };
    row[field] += count;
    banner.daily[day] = row;
    if (!banner.statsSince) banner.statsSince = day;
  }

  /** Counts one shopper tap. Cheap write — only the counter fields change. */
  public trackMarketBannerClick(id: string): MarketBanner | null {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.clicks = (banner.clicks || 0) + 1;
    banner.lastClickedAt = new Date().toISOString();
    this.bumpDaily(banner, 'c');
    this.save();
    return banner;
  }

  /** Counts one real on-screen view of a banner. */
  public trackMarketBannerImpression(id: string): MarketBanner | null {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.impressions = (banner.impressions || 0) + 1;
    banner.lastImpressionAt = new Date().toISOString();
    this.bumpDaily(banner, 'i');
    this.save();
    return banner;
  }

  /** Counts a whole rotation in one write (fewer Neon round-trips). */
  public trackMarketBannerImpressions(ids: string[]): number {
    const wanted = new Set(ids);
    let touched = 0;
    const now = new Date().toISOString();
    for (const banner of this.data.marketBanners || []) {
      if (!wanted.has(banner.id)) continue;
      banner.impressions = (banner.impressions || 0) + 1;
      banner.lastImpressionAt = now;
      this.bumpDaily(banner, 'i');
      touched += 1;
    }
    if (touched) this.save();
    return touched;
  }

  /** Zeroes both counters (a fresh campaign report). */
  public resetMarketBannerClicks(id: string): MarketBanner | null {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;
    banner.clicks = 0;
    banner.impressions = 0;
    banner.lastClickedAt = undefined;
    banner.lastImpressionAt = undefined;
    banner.daily = {};
    banner.statsSince = this.dayKey();
    this.save();
    return banner;
  }

  /**
   * Day-by-day performance for one banner, gaps filled with zeros so a report
   * never has holes. `toDay` is inclusive.
   */
  public getMarketBannerReport(
    id: string,
    fromDay?: string,
    toDay?: string
  ): {
    banner: MarketBanner;
    from: string;
    to: string;
    days: Array<{ date: string; impressions: number; clicks: number; ctr: number }>;
    totals: { impressions: number; clicks: number; ctr: number };
  } | null {
    const banner = (this.data.marketBanners || []).find((b) => b.id === id);
    if (!banner) return null;

    const today = this.dayKey();
    const keys = Object.keys(banner.daily || {}).sort();
    const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
    const to = toDay && DAY.test(toDay) ? toDay : today;
    const from = fromDay && DAY.test(fromDay) ? fromDay : keys[0] || banner.statsSince || to;

    const days: Array<{ date: string; impressions: number; clicks: number; ctr: number }> = [];
    const cursor = new Date(from + 'T00:00:00.000Z');
    const end = new Date(to + 'T00:00:00.000Z');
    // guard against absurd ranges (e.g. 1900 → today)
    for (let guard = 0; cursor <= end && guard < 400; guard++) {
      const key = cursor.toISOString().slice(0, 10);
      const row = (banner.daily || {})[key] || { i: 0, c: 0 };
      days.push({
        date: key,
        impressions: row.i,
        clicks: row.c,
        ctr: row.i ? Number(((row.c / row.i) * 100).toFixed(1)) : 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const impressions = days.reduce((a, d) => a + d.impressions, 0);
    const clicks = days.reduce((a, d) => a + d.clicks, 0);

    return {
      banner,
      from: days[0] ? days[0].date : from,
      to,
      days,
      totals: {
        impressions,
        clicks,
        ctr: impressions ? Number(((clicks / impressions) * 100).toFixed(1)) : 0,
      },
    };
  }

  /** Banners that belong to one merchant (linked tenant, or a name match as fallback). */
  public getMarketBannersForTenant(tenantId: string): MarketBanner[] {
    const tenant = this.getTenant(tenantId);
    const names = [tenant?.tradeName, tenant?.name]
      .filter((n): n is string => !!n)
      .map((n) => n.trim());
    return (this.data.marketBanners || [])
      .filter(
        (b) =>
          b.advertiserTenantId === tenantId ||
          (!b.advertiserTenantId && !!b.advertiserName && names.includes(b.advertiserName.trim()))
      )
      .slice()
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  public deleteMarketBanner(id: string): boolean {
    const before = (this.data.marketBanners || []).length;
    this.data.marketBanners = (this.data.marketBanners || []).filter((b) => b.id !== id);
    const removed = this.data.marketBanners.length !== before;
    if (removed) this.save();
    return removed;
  }

  public isDatabaseEnabled(): boolean {
    return isDbEnabled();
  }

  public tableCount(): number {
    return this.tableDefs.length;
  }

  /** True when the schema is live and writes are actually reaching Postgres. */
  public isPersisting(): boolean {
    return isDbEnabled() && this.tableDefs.length > 0 && this.ready !== null;
  }

  private getInitialSeedData(): DatabaseSchema {
    return {
      tenants: INITIAL_TENANTS,
      storeSpotPayments: [],
      subscriptionPlans: INITIAL_PLANS,
      subscriptionPayments: INITIAL_PAYMENTS,
      branches: INITIAL_BRANCHES,
      employees: INITIAL_EMPLOYEES,
      products: INITIAL_PRODUCTS,
      branchInventories: INITIAL_INVENTORIES,
      stockMovements: [],
      branchTransfers: INITIAL_TRANSFERS,
      cashierShifts: INITIAL_SHIFTS,
      sales: INITIAL_SALES,
      returns: [],
      customers: INITIAL_CUSTOMERS,
      currencies: INITIAL_CURRENCIES,
      currencyRateHistory: [],
      currencyRatesSnapshot: [],
      currencyRateAlerts: [],
      storefrontOrders: INITIAL_STORE_ORDERS,
      expenses: INITIAL_EXPENSES,
      purchases: INITIAL_PURCHASES,
      auditLogs: INITIAL_AUDIT_LOGS,
      // Never auto-seed marketplace demos: empty can mean intentionally deleted.
      // Existing persisted listings are loaded normally during initialization.
      albandarListings: [],
      productReviews: [],
      // Keep showroom demos out of both first boot and empty-table backfill.
      albandarShowrooms: [],
      recurringExpenses: INITIAL_RECURRING_EXPENSES,
      promotions: INITIAL_PROMOTIONS,
      kitchenTickets: INITIAL_KITCHEN_TICKETS,
      inventoryAlerts: [],
      inventoryAudits: [],
      marketAds: INITIAL_MARKET_ADS,
      tenantApplications: INITIAL_TENANT_APPLICATIONS,
      notifications: INITIAL_NOTIFICATIONS,
      /*
       * بيانات السداد المعتمدة (يملكها المالك، وتُعدَّل من لوحة الإدارة).
       * كانت الأرقام السابقة (9918234 / 0912000099) تجريبية وتظهر للجميع.
       */
      platformSettings: [
        {
          id: 'platform',
          subscriptionBankName: 'بنك الخرطوم (بنكك)',
          subscriptionAccountNumber: '2629085',
          subscriptionAccountName: 'سند — حساب الاشتراكات',
          subscriptionBankName2: 'بنك النيل (ساهل)',
          subscriptionAccountNumber2: '08050072907001',
          subscriptionAccountName2: 'سند — حساب الاشتراكات',
          subscriptionNotifyPhones: ['+249114537190', '+249913009060', '+24966704757'],
          updatedAt: new Date().toISOString(),
        },
      ],
      pushSubscriptions: [],
      pushKeys: [],
      ownerApprovals: [],
      marketBanners: INITIAL_MARKET_BANNERS,
      /* جداول جديدة: تُنشأ تلقائياً عند أول تشغيل بعد النشر */
      itemLinks: [],
      supplyOrders: [],
    };
  }

  /**
   * إصلاح ذاتي لبيانات الطبقات: أي متجر/طلب عنده accountSegment أو isVip
   * محفوظ داخل __extra (لأن العمود لم يكن موجوداً وقت الكتابة) يُنسخ إلى العمود
   * الصحيح مرة واحدة. يُستدعى عند الإقلاع.
   */
  public repairSegmentColumns(): number {
    const schema = this.data as any;
    let fixed = 0;

    const carry = (row: any) => {
      const extra = row?.__extra;
      if (!extra || typeof extra !== 'object') return;
      let touched = false;
      for (const key of ['accountSegment', 'isVip']) {
        if (row[key] === undefined && extra[key] !== undefined) {
          row[key] = extra[key];
          touched = true;
        }
      }
      if (touched) fixed += 1;
    };

    (schema.tenants || []).forEach(carry);
    (schema.tenantApplications || []).forEach(carry);
    (schema.branches || []).forEach(carry);
    if (fixed > 0) console.log('[DB] repaired segment columns on rows:', fixed);
    return fixed;
  }

  /**
   * تنظيف بذرة العرض التجريبي من قاعدة حقيقية.
   * -------------------------------------------------------------------------
   * المشكلة: `getInitialSeedData` تزرع متجراً كاملاً للعرض
   * («شركة الرواد للتجارة والمحاصيل») مع ٩ أصناف وفروع وموظفين ومبيعات
   * وأرصدة مخزون. كانت مقصودة كعيّنة تطوير، لكنها اليوم تظهر في
   * **السوق العام** إلى جانب متاجر حقيقية، بمدينة الخرطوم وهاتف
   * 0912345678 ورقم حساب بنكك 2498765. الزائر يراها متجراً يعمل، ويضغط
   * «اتصل» على رقم ليس لأحد، وقد يحوّل مالاً إلى حساب لا يخصّ تاجراً.
   *
   * لماذا الحذف لا الإخفاء: الإخفاء يترك الصفوف في التصدير والنسخ
   * الاحتياطي والتقارير. نحن لا نحتاج «متجراً مخفياً» — نحتاج ألا يوجد.
   *
   * الأمان: نتعامل مع البذرة **بمعرّفاتها المعروفة حصراً**، ولا نلمس أي
   * صف أنشأه مستخدم. ولو كان للمعرّف صفوف تابعة أُنشئت لاحقاً (مبيعات،
   * طلبات) نترك كل شيء ونكتفي بالتنبيه — الحذف الجزئي أخطر من الإبقاء.
   */
  public pruneDemoSeed(): { removed: Record<string, number>; kept: string[] } {
    const schema = this.data as any;
    const removed: Record<string, number> = {};
    const kept: string[] = [];

    const DEMO_TENANTS = ['tenant_alrowad'];
    const alive = DEMO_TENANTS.filter((id) => (schema.tenants || []).some((t: any) => t.id === id));
    if (alive.length === 0) return { removed, kept };

    /* بيانات المستخدم التي لا تُحذف أبداً — لو وُجدت نُبقي البذرة كما هي */
    const userActivity =
      (schema.storefrontOrders || []).filter((o: any) => alive.includes(o.tenantId)).length +
      (schema.marketAds || []).filter((a: any) => typeof a.ownerToken === 'string' && alive.some((id) => a.ownerToken === `tenant:${id}`)).length +
      (schema.subscriptionPayments || []).filter((p: any) => alive.includes(p.tenantId)).length +
      (schema.tenantApplications || []).filter((a: any) => alive.includes(a.tenantId)).length;
    if (userActivity > 0) {
      kept.push(...alive);
      return { removed, kept };
    }

    const drop = (table: string, pred: (row: any) => boolean) => {
      const rows = schema[table];
      if (!Array.isArray(rows)) return;
      const before = rows.length;
      schema[table] = rows.filter((row: any) => !pred(row));
      const n = before - schema[table].length;
      if (n > 0) removed[table] = (removed[table] || 0) + n;
    };

    const isDemoTenant = (id: any) => alive.includes(id);

    drop('sales', (r) => isDemoTenant(r.tenantId));
    drop('returns', (r) => isDemoTenant(r.tenantId));
    drop('stockMovements', (r) => isDemoTenant(r.tenantId));
    drop('branchInventories', (r) => isDemoTenant(r.tenantId));
    drop('inventoryAudits', (r) => isDemoTenant(r.tenantId));
    drop('inventoryAlerts', (r) => isDemoTenant(r.tenantId));
    drop('branchTransfers', (r) => isDemoTenant(r.tenantId));
    drop('cashierShifts', (r) => isDemoTenant(r.tenantId));
    drop('employees', (r) => isDemoTenant(r.tenantId));
    drop('branches', (r) => isDemoTenant(r.tenantId));
    drop('products', (r) => isDemoTenant(r.tenantId));
    drop('customers', (r) => isDemoTenant(r.tenantId));
    drop('expenses', (r) => isDemoTenant(r.tenantId));
    drop('purchases', (r) => isDemoTenant(r.tenantId));
    drop('recurringExpenses', (r) => isDemoTenant(r.tenantId));
    drop('promotions', (r) => isDemoTenant(r.tenantId));
    drop('kitchenTickets', (r) => isDemoTenant(r.tenantId));
    drop('productReviews', (r) => isDemoTenant(r.tenantId));
    drop('subscriptionPayments', (r) => isDemoTenant(r.tenantId));
    drop('storefrontOrders', (r) => isDemoTenant(r.tenantId));
    drop('tenants', (r) => isDemoTenant(r.id));

    /*
     * بذور لا تخصّ متجراً واحداً: إعلانات سوق بندر، غرف عرض، طلبات توظيف،
     * إشعارات، سجل تدقيق، وسوم إعلانات السوق. تُحذف بمعرّفاتها المعروفة.
     */
    const demoIds = (prefixes: string[]) => (r: any) =>
      prefixes.some((p) => String(r.id || '').startsWith(p));
    drop('albandarListings', (r) => String(r.id || '').startsWith('lst_') || String(r.id || '').startsWith('listing_'));
    drop('albandarShowrooms', (r) => String(r.id || '').startsWith('showroom_'));
    drop('marketAds', demoIds(['ad_']));
    drop('tenantApplications', (r) => !r.tenantId || isDemoTenant(r.tenantId));
    drop('notifications', (r) => isDemoTenant(r.tenantId));
    drop('auditLogs', (r) => isDemoTenant(r.tenantId));
    drop('marketBanners', (r) => String(r.id || '').startsWith('banner_'));

    if (Object.keys(removed).length > 0) {
      this.save();
      console.log('[DB] demo seed pruned:', JSON.stringify(removed));
    }
    return { removed, kept };
  }

  /** Mark the snapshot as changed; the request pipeline flushes it. */
  private save(_data?: DatabaseSchema) {
    this.dirty = true;
  }

  // Get raw schema (safe reference copy)
  public getSchema(): DatabaseSchema {
    return this.data;
  }

  public commit() {
    this.save();
  }

  /**
   * إضافة أي عمود جديد في الجداول القائمة.
   * ليه: الجداول تُنشأ مرة واحدة عند أول تشغيل، فأي حقل جديد (مثل accountSegment)
   * لم يكن يُنشأ كعمود ⇒ يُحفظ في JSON لكنه يرجع فارغاً من الصفوف الجديدة
   * (INSERT لا يذكر العمود) ⇒ تضيع بيانات الطبقات على الإنتاج.
   * نفحص information_schema ونضيف الناقص فقط. خفيفة ومرة واحدة لكل نسخة.
   */
  private async ensureRowColumns(): Promise<string[]> {
    if (!isDbEnabled() || this.tableDefs.length === 0) return [];
    const added: string[] = [];
    try {
      const wanted = this.tableDefs.flatMap((def) =>
        Object.entries(def.columns).map(([column, type]) => ({ table: def.table, column, type })),
      );
      const { rows } = await query(
        `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
      );
      const existing = new Set(rows.map((r: any) => `${r.table_name}.${r.column_name}`));
      for (const col of wanted) {
        if (existing.has(`${col.table}.${col.column}`)) continue;
        try {
          await query(`ALTER TABLE "${col.table}" ADD COLUMN IF NOT EXISTS "${col.column}" ${col.type}`);
          added.push(`${col.table}.${col.column}`);
        } catch (err) {
          console.warn('[DB] column add failed:', col.table, col.column, (err as Error).message);
        }
      }
    } catch (err) {
      console.warn('[DB] ensureRowColumns failed:', (err as Error).message);
    }
    if (added.length > 0) console.log('[DB] Added missing columns:', added.join(', '));
    return added;
  }

  /* ------------------------------------------------------------------ */
  /*  Parallel-market currency rates                                     */
  /* ------------------------------------------------------------------ */

  public getRatesSnapshot(): CurrencyRatesSnapshot | null {
    const row = (this.data.currencyRatesSnapshot || [])[0];
    return row || null;
  }

  /** Alert bookkeeping: one entry per currency per day. */
  public getRateAlertLog(): Array<{ id: string; code: string; day: string; percent: number; rate: number }> {
    return (this.data as any).currencyRateAlerts || [];
  }

  public markRateAlerted(
    code: string,
    percent: number,
    rate: number,
    meta: { previous?: number; source?: string } = {}
  ): void {
    const data: any = this.data;
    if (!Array.isArray(data.currencyRateAlerts)) data.currencyRateAlerts = [];
    const day = new Date().toISOString().slice(0, 10);
    data.currencyRateAlerts = [
      {
        id: `${code}_${day}`,
        code,
        day,
        percent,
        rate,
        previous: meta.previous,
        source: meta.source,
        at: new Date().toISOString(),
      },
      ...data.currencyRateAlerts.filter((a: any) => !(a.code === code && a.day === day)),
    ].slice(0, 200);
    this.commit();
  }

  public saveRatesSnapshot(snapshot: CurrencyRatesSnapshot): void {
    this.data.currencyRatesSnapshot = [{ id: 'latest', ...snapshot }];
    this.commit();
  }

  /**
   * Applies a fresh parallel-market snapshot to every configured currency.
   * The parallel number becomes the trading rate; the bank number is kept
   * alongside it for display. History rows are written so the audit trail
   * still shows who/what moved the rate.
   */
  /**
   * تصحيح الليرة التركية: الصيغة الصحيحة `TRY لكل دولار` (أي 1 USD = 42 TRY).
   * الخطأ الذي وقع: القيمة كانت تُقرأ كـ«ليرات لكل دولار» ثم تُخزَّن مقلوبة،
   * فصارت 295 ج.س لليرة (الدولار 12400) — أي حوالي 7 أضعاف سعرها الحقيقي،
   * والرقم الثابت 42 نفسه بائت (اليوم ≈ 42–44 ليرة للدولار في السوق).
   *
   * الآن: نشتق من **السوق الموازي الحقيقي** إن توفّر، وإلا من معامل بيئي،
   * ونضيف شارة «مشتق» مع ملاحظة المصدر حتى لا يُظن رقماً حياً.
   */
  public repairTryRate(tryPerUsd = Number(process.env.TRY_PER_USD || 0)): boolean {
    const currencies = this.data.currencies || [];
    const usd = currencies.find((c) => c.code === 'USD');
    const lira = currencies.find((c) => c.code === 'TRY');
    if (!usd || !lira || lira.isBase) return false;
    const usdRate = Number(usd.rateToSdg);
    let perUsd = Number(tryPerUsd);
    if (!Number.isFinite(usdRate) || usdRate <= 0 || !Number.isFinite(perUsd) || perUsd <= 1) return false;

    /*
     * المعامل: من لقطة السوق الموازي إن تضمّنت TRY، وإلا من المتغير البيئي،
     * وإلا نترك الرقم كما هو (لا نخمّن سعر صرف).
     */
    const snapshotTry = this.data.currencyRatesSnapshot?.[0]?.rates?.find(
      (r: any) => r.code === 'TRY',
    ) as any;
    if (!(perUsd > 1) && snapshotTry) {
      const usdLive = Number(
        (this.data.currencyRatesSnapshot?.[0]?.rates || []).find((r: any) => r.code === 'USD')?.parallel || 0,
      );
      const tryLive = Number(snapshotTry.parallel || snapshotTry.sell || 0);
      if (usdLive > 0 && tryLive > 0) perUsd = Math.round((usdLive / tryLive) * 100) / 100;
    }
    if (!(perUsd > 1)) return false;

    const target = Math.round((usdRate / perUsd) * 100) / 100;
    const current = Number(lira.rateToSdg);
    const drift = current > 0 ? Math.abs(current - target) / target : 1;
    /*
     * عتبة ٣٠٪ كانت تُبقي القيم المنحرفة بنسبة ٢٥٪ (مثل 295 مقابل 295.24
     * المحسوبة بعامل 42) — أي أن «الإصلاح» لم يكن يعمل على الحالة الواقعية.
     * العتبة الآن ٥٪ مع تجاهل أي تعديل يدوي واعٍ يزيد انحرافه عن ٢٠٠٪.
     */
    if (drift < 0.05) return false;

    lira.rateToSdg = target;
    lira.lastUpdated = new Date().toISOString();
    (lira as any).rateSource = 'derived';
    (lira as any).rateNote = `مشتق من الدولار (1 USD = ${perUsd} TRY) — المصدر لا ينشر الليرة`;
    this.save();
    console.log(`[DB] TRY rate repaired: ${current} → ${target} (USD ${usdRate} ÷ ${perUsd})`);
    return true;
  }

  public applyLiveRates(
    snapshot: CurrencyRatesSnapshot,
    actorName = 'تحديث تلقائي — السوق الموازي'
  ): { updated: number; skipped: string[] } {
    let updated = 0;
    const skipped: string[] = [];
    const now = new Date().toISOString();

    for (const currency of this.data.currencies) {
      if (currency.isBase) continue;
      const live = snapshot.rates.find((r) => r.code === currency.code);
      if (!live) {
        skipped.push(currency.code);
        continue;
      }

      const trading = live.parallel ?? live.official;
      if (!trading || trading <= 0) {
        skipped.push(currency.code);
        continue;
      }

      const oldRate = currency.rateToSdg;
      // The very first live reading is a baseline, not a "move" — otherwise the
      // seeded demo rates would fire six false alerts on first boot.
      const previousParallel = currency.parallelRate;
      const movePercent =
        previousParallel && previousParallel > 0
          ? Number((((trading - previousParallel) / previousParallel) * 100).toFixed(2))
          : 0;

      currency.rateToSdg = Math.round(trading * 100) / 100;
      /*
       * @deprecated: كان يُخزَّن **بدون إشارة** («حجم» التغيّر) فيظهر في
       * التنبيهات «انخفض» بينما السعر ارتفع. بقي للحقول القديمة فقط؛ التنبيه
       * الحقيقي صار يعتمد على مقارنة لقطتين (checkRateMovesBetween).
       */
      (currency as any).lastMovePercent = movePercent;
      if (live.official) currency.officialRate = live.official;
      if (live.parallel) currency.parallelRate = live.parallel;
      currency.rateSource = 'parallel';
      currency.lastUpdated = now;

      if (oldRate !== currency.rateToSdg) {
        this.data.currencyRateHistory.unshift({
          id: newId('crh'),
          tenantId: 'platform',
          currencyCode: currency.code,
          oldRate,
          newRate: currency.rateToSdg,
          updatedBy: actorName,
          timestamp: now,
        });
        updated += 1;
      }
    }

    /*
     * لا نستبدل لقطة أحدث بتاريخ أقدم.
     * ------------------------------------------------------------------
     * حدث فعلاً (3 نوفمبر): بقيت لقطة 8200 بتاريخ 2 نوفمبر في القاعدة، ولأن
     * طلب التحديث كان يقع في مهلة Vercel لم تُستبدل، فاستمر التطبيق يعرض
     * رقماً عمره يوم كامل. الآن: أي لقطة أقدم زمنياً من المخزّنة تُرفض،
     * فتظل القاعدة على الأحدث دائماً.
     */
    const stored = (this.data.currencyRatesSnapshot || [])[0];
    const storedAt = stored?.fetchedAt ? Date.parse(stored.fetchedAt) : 0;
    const incomingAt = snapshot.fetchedAt ? Date.parse(snapshot.fetchedAt) : Date.now();
    if (storedAt && Number.isFinite(storedAt) && incomingAt < storedAt) {
      return { updated: 0, skipped: ['STALE_SNAPSHOT'] };
    }

    this.data.currencyRatesSnapshot = [{ id: 'latest', ...snapshot }];
    this.commit();
    return { updated, skipped };
  }

  // Tenant helper
  public getTenant(tenantId: string): Tenant | undefined {
    return this.data.tenants.find((t) => t.id === tenantId);
  }

  public getTenantBySlug(slug: string): Tenant | undefined {
    return this.data.tenants.find((t) => t.slug === slug);
  }

  public findTenantByMerchantCodeHash(hash: string): Tenant | undefined {
    if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return undefined;
    return this.data.tenants.find((t: any) => (t as any).merchantCodeHash === hash);
  }

  /**
   * يخزّن بصمة الكود (للدخول) + بادئته (١٦ خانة) لمطابقة الأكواد المقتطعة.
   * البادئة ليست سراً: ١٦ من ٤٤ خانة لا تكفي لتخمين الكود، لكنها تنقذ التاجر
   * الذي ينسخ نصف الكود لأن الحقل يعرض ٢٤ حرفاً فقط.
   */
  public setMerchantCode(tenantId: string, hash: string, issuedBy?: string, plainCode?: string): Tenant | null {
    const tenant = this.getTenant(tenantId);
    if (!tenant) return null;
    if (!/^[0-9a-f]{64}$/.test(hash)) return null;
    (tenant as any).merchantCodeHash = hash;
    (tenant as any).merchantCodeIssuedAt = new Date().toISOString();
    if (issuedBy) (tenant as any).merchantCodeIssuedBy = issuedBy;
    if (plainCode) {
      const compact = String(plainCode).toUpperCase().replace(/[^A-Z0-9]/g, '');
      (tenant as any).merchantCodePrefix = compact.slice(0, 16);
      /*
       * نحتفظ بالكود نفسه (لا البصمة فقط) لأن المنصة تحتاج إعادة إظهاره
       * للتاجر. بدون ذلك: كل ضغطة على «إعادة إصدار رمز المتجر» تُلغي الكود
       * الذي بيد التاجر ولا يوجد أي مكان يعرف الكود الجديد بعد إغلاق النافذة
       * — فيبقى المتجر خارج التطبيق (هذا ما حدث فعلاً).
       */
      (tenant as any).merchantCodeDisplay = compact;
    } else {
      delete (tenant as any).merchantCodePrefix;
      delete (tenant as any).merchantCodeDisplay;
    }
    this.save();
    return tenant;
  }

  public clearMerchantCode(tenantId: string): boolean {
    const tenant = this.getTenant(tenantId);
    if (!tenant) return false;
    delete (tenant as any).merchantCodeHash;
    delete (tenant as any).merchantCodeIssuedAt;
    delete (tenant as any).merchantCodeIssuedBy;
    delete (tenant as any).merchantCodeDisplay;
    this.save();
    return true;
  }

  // Branch helper
  public getBranches(tenantId: string): Branch[] {
    return this.data.branches.filter((b) => b.tenantId === tenantId);
  }

  // Products helper
  public getProducts(tenantId: string): Product[] {
    return this.data.products.filter((p) => p.tenantId === tenantId);
  }

  // Inventory helper
  public getInventory(tenantId: string, branchId?: string): (BranchInventory & { product?: Product; branch?: Branch })[] {
    return this.data.branchInventories
      .filter((inv) => inv.tenantId === tenantId && (!branchId || inv.branchId === branchId))
      .map((inv) => {
        const product = this.data.products.find((p) => p.id === inv.productId);
        const branch = this.data.branches.find((b) => b.id === inv.branchId);
        return {
          ...inv,
          product,
          branch,
        };
      });
  }

  // Get stock for a specific branch and product
  public getProductStock(tenantId: string, branchId: string, productId: string): number {
    const inv = this.data.branchInventories.find(
      (i) => i.tenantId === tenantId && i.branchId === branchId && i.productId === productId
    );
    return inv ? inv.quantity : 0;
  }

  // Adjust stock atomically with reason and movement logging
  public adjustStock(params: {
    tenantId: string;
    branchId: string;
    productId: string;
    delta: number;
    type: StockMovement['type'];
    reason: string;
    actorName: string;
    referenceId?: string;
    /** Explicit negative-stock policy for this call (actor override / offline sync).
     *  Defaults to the merchant's allowNegativeStock setting. */
    allowNegative?: boolean;
  }): { success: boolean; newBalance: number; error?: string } {
    let inv = this.data.branchInventories.find(
      (i) => i.tenantId === params.tenantId && i.branchId === params.branchId && i.productId === params.productId
    );

    const product = this.data.products.find((p) => p.id === params.productId && p.tenantId === params.tenantId);
    const tenant = this.getTenant(params.tenantId);

    const currentQty = inv ? inv.quantity : 0;
    const newQty = currentQty + params.delta;

    // Negative stock is governed by the merchant policy, unless the caller
    // explicitly overrides it (actor with override_stock, or offline sync of a
    // sale that already happened). Keep this in ONE place so the pre-flight
    // check and the actual deduction can never disagree.
    const negativeAllowed = params.allowNegative ?? Boolean(tenant?.settings?.allowNegativeStock);
    if (newQty < 0 && !negativeAllowed) {
      return {
        success: false,
        newBalance: currentQty,
        error: `الرصيد المتاح غير كافٍ (${currentQty}) ولا يمكن خصم الكمية المطلوبة دون رصيد سالب.`,
      };
    }

    if (!inv) {
      inv = {
        id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tenantId: params.tenantId,
        branchId: params.branchId,
        productId: params.productId,
        quantity: newQty,
        minAlertQuantity: product ? product.minStockAlert : 5,
        lastUpdated: new Date().toISOString(),
      };
      this.data.branchInventories.push(inv);
    } else {
      inv.quantity = newQty;
      inv.lastUpdated = new Date().toISOString();
    }

    // Record movement
    const movement: StockMovement = {
      id: `mov_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tenantId: params.tenantId,
      branchId: params.branchId,
      productId: params.productId,
      productName: product?.name || 'غير معروف',
      type: params.type,
      quantityDelta: params.delta,
      balanceAfter: newQty,
      costPerUnitSdg: product?.purchaseCost || 0,
      totalValueSdg: Math.abs(params.delta) * (product?.purchaseCost || 0),
      referenceId: params.referenceId,
      actorName: params.actorName,
      reason: params.reason,
      timestamp: new Date().toISOString(),
    };
    this.data.stockMovements.unshift(movement);

    // Automated Reorder Point Alert Check
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    const threshold = product ? (product.minimumStock !== undefined ? product.minimumStock : product.minStockAlert) : 5;
    const branch = this.data.branches.find((b) => b.id === params.branchId);
    const branchName = branch ? branch.name : 'الفرع الرئيسي';

    if (newQty <= threshold) {
      const existingAlert = this.data.inventoryAlerts.find(
        (a) => a.tenantId === params.tenantId && a.branchId === params.branchId && a.productId === params.productId && a.status !== 'dismissed'
      );
      if (existingAlert) {
        existingAlert.currentQuantity = newQty;
        existingAlert.severity = newQty === 0 ? 'critical' : 'warning';
        existingAlert.status = 'unread';
      } else {
        this.data.inventoryAlerts.unshift({
          id: `alt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          tenantId: params.tenantId,
          branchId: params.branchId,
          branchName,
          productId: params.productId,
          productName: product?.name || 'منتج',
          sku: product?.sku || '',
          currentQuantity: newQty,
          reorderPoint: threshold,
          severity: newQty === 0 ? 'critical' : 'warning',
          status: 'unread',
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      // If stock has been replenished above the reorder point, clear active alerts for this product
      this.data.inventoryAlerts = this.data.inventoryAlerts.filter(
        (a) => !(a.tenantId === params.tenantId && a.branchId === params.branchId && a.productId === params.productId)
      );
    }

    this.commit();
    return { success: true, newBalance: newQty };
  }

  // Audit logging helper
  public logAudit(entry: Omit<AuditLog, 'id' | 'timestamp'>) {
    const log: AuditLog = {
      ...entry,
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    this.data.auditLogs.unshift(log);
    this.commit();
    return log;
  }

  // Albandar Marketplace Helpers
  public getAlbandarListings(): AlbandarListing[] {
    return this.data.albandarListings || [];
  }

  public addAlbandarListing(listing: AlbandarListing): AlbandarListing {
    if (!this.data.albandarListings) {
      this.data.albandarListings = [];
    }
    this.data.albandarListings.unshift(listing);
    this.commit();
    return listing;
  }

  public getAlbandarShowrooms(): AlbandarShowroom[] {
    return this.data.albandarShowrooms || [];
  }

  // Customer Management & Loyalty Points
  public getCustomers(tenantId: string, search?: string): Customer[] {
    let list = (this.data.customers || []).filter((c) => c.tenantId === tenantId);
    if (search) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.taxNumber && c.taxNumber.includes(q))
      );
    }
    return list;
  }

  public getCustomer(tenantId: string, id: string): Customer | undefined {
    return (this.data.customers || []).find((c) => c.id === id && c.tenantId === tenantId);
  }

  public addCustomer(customer: Customer): Customer {
    if (!this.data.customers) this.data.customers = [];
    this.data.customers.unshift(customer);
    this.commit();
    return customer;
  }

  public updateCustomer(tenantId: string, id: string, updates: Partial<Customer>): Customer | null {
    if (!this.data.customers) this.data.customers = [];
    const idx = this.data.customers.findIndex((c) => c.id === id && c.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.customers[idx] = { ...this.data.customers[idx], ...updates };
    this.commit();
    return this.data.customers[idx];
  }

  public recordCustomerSale(tenantId: string, customerId: string, saleGrandTotalSdg: number) {
    if (!this.data.customers) this.data.customers = [];
    const cust = this.data.customers.find((c) => c.id === customerId && c.tenantId === tenantId);
    if (cust) {
      const tenant = this.getTenant(tenantId);
      const rate = tenant?.settings?.loyaltyRateSdgPerPoint || 1000;
      const earnedPoints = Math.max(1, Math.floor(saleGrandTotalSdg / rate));
      cust.loyaltyPoints = (cust.loyaltyPoints || 0) + earnedPoints;
      cust.totalPurchasesSdg = (cust.totalPurchasesSdg || 0) + saleGrandTotalSdg;
      cust.invoicesCount = (cust.invoicesCount || 0) + 1;
      cust.lastPurchaseAt = new Date().toISOString();
      this.commit();
      return { cust, earnedPoints };
    }
    return null;
  }

  // ==========================================
  // Recurring Expenses (المصروفات الدورية)
  // ==========================================
  public getRecurringExpenses(tenantId: string, branchId?: string): RecurringExpense[] {
    let list = (this.data.recurringExpenses || []).filter((r) => r.tenantId === tenantId);
    if (branchId) {
      list = list.filter((r) => r.branchId === branchId);
    }
    return list;
  }

  public addRecurringExpense(item: RecurringExpense): RecurringExpense {
    if (!this.data.recurringExpenses) this.data.recurringExpenses = [];
    this.data.recurringExpenses.unshift(item);
    this.commit();
    return item;
  }

  public updateRecurringExpense(
    tenantId: string,
    id: string,
    updates: Partial<RecurringExpense>
  ): RecurringExpense | null {
    if (!this.data.recurringExpenses) this.data.recurringExpenses = [];
    const idx = this.data.recurringExpenses.findIndex((r) => r.id === id && r.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.recurringExpenses[idx] = { ...this.data.recurringExpenses[idx], ...updates };
    this.commit();
    return this.data.recurringExpenses[idx];
  }

  public deleteRecurringExpense(tenantId: string, id: string): boolean {
    if (!this.data.recurringExpenses) return false;
    const initialLen = this.data.recurringExpenses.length;
    this.data.recurringExpenses = this.data.recurringExpenses.filter(
      (r) => !(r.id === id && r.tenantId === tenantId)
    );
    if (this.data.recurringExpenses.length !== initialLen) {
      this.commit();
      return true;
    }
    return false;
  }

  public postRecurringExpenseNow(tenantId: string, id: string, actorName: string = 'النظام الآلي') {
    const rec = (this.data.recurringExpenses || []).find((r) => r.id === id && r.tenantId === tenantId);
    if (!rec) return null;

    const todayStr = new Date().toISOString().split('T')[0];
    const newExpense: Expense = {
      id: `exp_rec_${Date.now()}`,
      tenantId: rec.tenantId,
      branchId: rec.branchId,
      branchName: rec.branchName,
      category: rec.category,
      amountSdg: rec.amountSdg,
      description: `[مصروف دوري مجدول]: ${rec.title}`,
      paidBy: actorName,
      receiptNumber: `REC-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
    };

    if (!this.data.expenses) this.data.expenses = [];
    this.data.expenses.unshift(newExpense);

    // Advance nextDueDate
    const currDue = new Date(rec.nextDueDate);
    if (rec.frequency === 'weekly') {
      currDue.setDate(currDue.getDate() + 7);
    } else if (rec.frequency === 'yearly') {
      currDue.setFullYear(currDue.getFullYear() + 1);
    } else {
      // Monthly default
      currDue.setMonth(currDue.getMonth() + 1);
    }
    rec.lastPostedDate = todayStr;
    rec.nextDueDate = currDue.toISOString().split('T')[0];

    this.commit();
    return { expense: newExpense, recurring: rec };
  }

  // ==========================================
  // Promotions Management (العروض الترويجية)
  // ==========================================
  public getPromotions(tenantId: string): PromotionRule[] {
    return (this.data.promotions || []).filter((p) => p.tenantId === tenantId);
  }

  public addPromotion(promo: PromotionRule): PromotionRule {
    if (!this.data.promotions) this.data.promotions = [];
    this.data.promotions.unshift(promo);
    this.commit();
    return promo;
  }

  public updatePromotion(tenantId: string, id: string, updates: Partial<PromotionRule>): PromotionRule | null {
    if (!this.data.promotions) this.data.promotions = [];
    const idx = this.data.promotions.findIndex((p) => p.id === id && p.tenantId === tenantId);
    if (idx === -1) return null;
    this.data.promotions[idx] = { ...this.data.promotions[idx], ...updates };
    this.commit();
    return this.data.promotions[idx];
  }

  public deletePromotion(tenantId: string, id: string): boolean {
    if (!this.data.promotions) return false;
    const initialLen = this.data.promotions.length;
    this.data.promotions = this.data.promotions.filter((p) => !(p.id === id && p.tenantId === tenantId));
    if (this.data.promotions.length !== initialLen) {
      this.commit();
      return true;
    }
    return false;
  }

  // ==========================================
  // Kitchen Display System (KDS)
  // ==========================================
  public getKitchenTickets(tenantId: string, branchId?: string, status?: string): KitchenTicket[] {
    let list = (this.data.kitchenTickets || []).filter((t) => t.tenantId === tenantId);
    if (branchId) {
      list = list.filter((t) => t.branchId === branchId);
    }
    if (status && status !== 'all') {
      list = list.filter((t) => t.status === status);
    }
    return list;
  }

  public updateKitchenTicketStatus(ticketId: string, status: KitchenStatus): KitchenTicket | null {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    const ticket = this.data.kitchenTickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    ticket.status = status;
    ticket.updatedAt = new Date().toISOString();
    // Also update all items if ticket is marked completed or ready
    if (status === 'completed' || status === 'ready') {
      ticket.items.forEach((it) => {
        it.status = status;
      });
    }
    this.commit();
    return ticket;
  }

  public updateKitchenItemStatus(ticketId: string, itemId: string, status: KitchenStatus): KitchenTicket | null {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    const ticket = this.data.kitchenTickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    const it = ticket.items.find((i) => i.id === itemId);
    if (it) {
      it.status = status;
      ticket.updatedAt = new Date().toISOString();
      // If all items ready, mark ticket ready
      if (ticket.items.every((i) => i.status === 'completed')) {
        ticket.status = 'completed';
      } else if (ticket.items.every((i) => i.status === 'ready' || i.status === 'completed')) {
        ticket.status = 'ready';
      } else if (ticket.items.some((i) => i.status === 'preparing')) {
        ticket.status = 'preparing';
      }
      this.commit();
    }
    return ticket;
  }

  public createKitchenTicket(ticket: KitchenTicket): KitchenTicket {
    if (!this.data.kitchenTickets) this.data.kitchenTickets = [];
    this.data.kitchenTickets.unshift(ticket);
    this.commit();
    return ticket;
  }

  // ==========================================
  // Inventory Alerts (نظام تنبيهات حد إعادة الطلب)
  // ==========================================
  public getInventoryAlerts(tenantId: string, branchId?: string): InventoryAlert[] {
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    // Automatically make sure alerts are current
    this.syncInventoryAlerts(tenantId);
    return this.data.inventoryAlerts.filter(
      (a) => a.tenantId === tenantId && (!branchId || a.branchId === branchId)
    );
  }

  public dismissInventoryAlert(tenantId: string, alertId: string): boolean {
    if (!this.data.inventoryAlerts) return false;
    const alert = this.data.inventoryAlerts.find((a) => a.tenantId === tenantId && a.id === alertId);
    if (alert) {
      alert.status = 'dismissed';
      this.commit();
      return true;
    }
    return false;
  }

  public markInventoryAlertRead(tenantId: string, alertId: string): boolean {
    if (!this.data.inventoryAlerts) return false;
    const alert = this.data.inventoryAlerts.find((a) => a.tenantId === tenantId && a.id === alertId);
    if (alert && alert.status === 'unread') {
      alert.status = 'read';
      this.commit();
      return true;
    }
    return false;
  }

  public syncInventoryAlerts(tenantId: string): InventoryAlert[] {
    if (!this.data.inventoryAlerts) this.data.inventoryAlerts = [];
    const tenantProducts = this.getProducts(tenantId).filter((p) => p.isActive !== false);
    const tenantBranches = this.getBranches(tenantId);

    for (const br of tenantBranches) {
      for (const prod of tenantProducts) {
        const threshold = prod.minimumStock !== undefined ? prod.minimumStock : (prod.minStockAlert || 5);
        const inv = this.data.branchInventories.find(
          (i) => i.tenantId === tenantId && i.branchId === br.id && i.productId === prod.id
        );
        const currentQty = inv ? inv.quantity : 0;

        if (currentQty <= threshold) {
          const existing = this.data.inventoryAlerts.find(
            (a) => a.tenantId === tenantId && a.branchId === br.id && a.productId === prod.id && a.status !== 'dismissed'
          );
          if (existing) {
            existing.currentQuantity = currentQty;
            existing.severity = currentQty === 0 ? 'critical' : 'warning';
          } else {
            this.data.inventoryAlerts.unshift({
              id: `alt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              tenantId,
              branchId: br.id,
              branchName: br.name,
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              currentQuantity: currentQty,
              reorderPoint: threshold,
              severity: currentQty === 0 ? 'critical' : 'warning',
              status: 'unread',
              createdAt: new Date().toISOString(),
            });
          }
        } else {
          // If stock is above threshold, clear active alerts for this product
          this.data.inventoryAlerts = this.data.inventoryAlerts.filter(
            (a) => !(a.tenantId === tenantId && a.branchId === br.id && a.productId === prod.id)
          );
        }
      }
    }
    this.commit();
    return this.data.inventoryAlerts.filter((a) => a.tenantId === tenantId);
  }

  // ==========================================
  // CSV Products & Inventory Bulk Import (استيراد المنتجات والمخزون)
  // ==========================================
  public importProductsCsv(params: {
    tenantId: string;
    branchId: string;
    items: Array<{
      name: string;
      sku?: string;
      barcode?: string;
      category?: string;
      unit?: string;
      purchaseCost?: number;
      costCurrency?: string;
      sellingPriceSdg: number;
      minStockAlert?: number;
      initialStock?: number;
      isTaxExempt?: boolean;
      customTaxRate?: number;
    }>;
    actorName: string;
  }): { success: boolean; importedCount: number; errors: string[]; products: Product[] } {
    const importedProducts: Product[] = [];
    const errors: string[] = [];

    for (let i = 0; i < params.items.length; i++) {
      const item = params.items[i];
      if (!item.name || !item.name.trim()) {
        errors.push(`السطر ${i + 1}: اسم المنتج مفقود.`);
        continue;
      }
      const price = Number(item.sellingPriceSdg);
      if (isNaN(price) || price <= 0) {
        errors.push(`السطر ${i + 1} (${item.name}): سعر البيع غير صالح.`);
        continue;
      }

      const newProd: Product = {
        id: `prod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tenantId: params.tenantId,
        name: item.name.trim(),
        sku: item.sku && item.sku.trim() ? item.sku.trim() : `SKU-${Date.now().toString().slice(-5)}${i}`,
        barcode: item.barcode && item.barcode.trim() ? item.barcode.trim() : Math.floor(100000000000 + Math.random() * 900000000000).toString(),
        category: item.category && item.category.trim() ? item.category.trim() : 'عام',
        unit: item.unit && item.unit.trim() ? item.unit.trim() : 'حبة',
        purchaseCost: Number(item.purchaseCost) || 0,
        costCurrency: item.costCurrency || 'SDG',
        sellingPriceSdg: price,
        minStockAlert: Number(item.minStockAlert) || 5,
        minimumStock: Number(item.minStockAlert) || 5,
        isActive: true,
        isTaxExempt: Boolean(item.isTaxExempt),
        customTaxRate: item.customTaxRate !== undefined && item.customTaxRate !== null ? Number(item.customTaxRate) : undefined,
        createdAt: new Date().toISOString(),
      };

      this.data.products.push(newProd);
      importedProducts.push(newProd);

      const initStock = Number(item.initialStock);
      if (!isNaN(initStock) && initStock > 0 && params.branchId) {
        this.adjustStock({
          tenantId: params.tenantId,
          branchId: params.branchId,
          productId: newProd.id,
          delta: initStock,
          type: 'purchase_receive',
          reason: 'استيراد رصيد مخزون افتتاحي من ملف CSV',
          actorName: params.actorName,
        });
      }
    }

    if (importedProducts.length > 0) {
      this.syncInventoryAlerts(params.tenantId);
      this.commit();
      this.logAudit({
        tenantId: params.tenantId,
        actorId: 'system',
        actorName: params.actorName,
        action: 'IMPORT_CSV_PRODUCTS',
        entity: 'Product',
        entityId: `batch_${Date.now()}`,
        details: `استيراد جماعي لـ (${importedProducts.length}) منتج مع أرصدة المخزون عبر ملف CSV`,
      });
    }

    return {
      success: importedProducts.length > 0,
      importedCount: importedProducts.length,
      errors,
      products: importedProducts,
    };
  }

  // ==========================================
  // Smart Inventory Audit System (تدقيق وجرد المخزون الذكي)
  // ==========================================
  public getInventoryAudits(tenantId: string, branchId?: string): InventoryAudit[] {
    let audits = (this.data.inventoryAudits || []).filter((a) => a.tenantId === tenantId);
    if (branchId) {
      audits = audits.filter((a) => a.branchId === branchId);
    }
    return audits.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getInventoryAudit(tenantId: string, auditId: string): InventoryAudit | undefined {
    return (this.data.inventoryAudits || []).find(
      (a) => a.tenantId === tenantId && a.id === auditId
    );
  }

  public createInventoryAudit(params: {
    tenantId: string;
    branchId: string;
    title: string;
    auditorId: string;
    auditorName: string;
    auditorRole: string;
    scope?: 'all' | 'category' | 'partial';
    categoryFilter?: string;
    deviceInfo?: string;
    notes?: string;
  }): InventoryAudit {
    const branch = this.data.branches.find((b) => b.id === params.branchId && b.tenantId === params.tenantId);
    const branchName = branch ? branch.name : 'الفرع الرئيسي';

    let prods = this.data.products.filter((p) => p.tenantId === params.tenantId && p.isActive !== false);
    if (params.scope === 'category' && params.categoryFilter && params.categoryFilter !== 'الكل') {
      prods = prods.filter((p) => p.category === params.categoryFilter);
    }

    const items: InventoryAuditItem[] = prods.map((prod) => {
      const stock = this.getProductStock(params.tenantId, params.branchId, prod.id);
      return {
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        barcode: prod.barcode || '',
        category: prod.category || 'عام',
        unit: prod.unit || 'حبة',
        costPrice: prod.purchaseCost || 0,
        sellingPrice: prod.sellingPriceSdg || 0,
        systemQuantity: stock,
        actualQuantity: 0,
        difference: 0 - stock,
        differenceCostValue: (0 - stock) * (prod.purchaseCost || 0),
        status: 'uncounted',
        notes: '',
      };
    });

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const seq = (this.data.inventoryAudits?.length || 0) + 1;
    const auditNumber = `AUD-${dateStr}-${String(seq).padStart(3, '0')}`;

    const newAudit: InventoryAudit = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      tenantId: params.tenantId,
      branchId: params.branchId,
      branchName,
      auditNumber,
      title: params.title || `جرد مخزون ذكي - ${branchName}`,
      status: 'in_progress',
      startedAt: now.toISOString(),
      auditorId: params.auditorId,
      auditorName: params.auditorName,
      auditorRole: params.auditorRole,
      deviceInfo: params.deviceInfo || 'هاتف محمول ذكي',
      scope: params.scope || 'all',
      categoryFilter: params.categoryFilter,
      items,
      totalProductsCount: items.length,
      countedProductsCount: 0,
      matchedCount: 0,
      deficitCount: 0,
      surplusCount: 0,
      uncountedCount: items.length,
      totalDeficitValueSdg: 0,
      totalSurplusValueSdg: 0,
      netDiscrepancyCostSdg: 0,
      reconciled: false,
      notes: params.notes,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (!this.data.inventoryAudits) {
      this.data.inventoryAudits = [];
    }
    this.data.inventoryAudits.unshift(newAudit);
    this.commit();

    this.logAudit({
      tenantId: params.tenantId,
      actorId: params.auditorId,
      actorName: params.auditorName,
      action: 'START_INVENTORY_AUDIT',
      entity: 'InventoryAudit',
      entityId: newAudit.id,
      details: `بدء جلسة تدقيق وجرد مخزون رقم (${auditNumber}) لفرع [${branchName}] تشمل (${items.length}) صنف`,
    });

    return newAudit;
  }

  public updateInventoryAudit(
    tenantId: string,
    auditId: string,
    updates: Partial<InventoryAudit>
  ): InventoryAudit | null {
    if (!this.data.inventoryAudits) return null;
    const index = this.data.inventoryAudits.findIndex(
      (a) => a.tenantId === tenantId && a.id === auditId
    );
    if (index === -1) return null;

    const existing = this.data.inventoryAudits[index];
    const updated: InventoryAudit = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    if (updates.items) {
      updated.totalProductsCount = updated.items.length;
      updated.countedProductsCount = updated.items.filter((i) => i.status !== 'uncounted').length;
      updated.matchedCount = updated.items.filter((i) => i.status === 'matched').length;
      updated.deficitCount = updated.items.filter((i) => i.status === 'deficit').length;
      updated.surplusCount = updated.items.filter((i) => i.status === 'surplus').length;
      updated.uncountedCount = updated.items.filter((i) => i.status === 'uncounted').length;

      let deficitVal = 0;
      let surplusVal = 0;
      let netCost = 0;

      for (const item of updated.items) {
        if (item.status === 'uncounted') continue;
        const diff = item.actualQuantity - item.systemQuantity;
        item.difference = diff;
        item.differenceCostValue = diff * item.costPrice;

        if (diff === 0) {
          item.status = 'matched';
        } else if (diff < 0) {
          item.status = 'deficit';
          deficitVal += Math.abs(item.differenceCostValue);
        } else {
          item.status = 'surplus';
          surplusVal += item.differenceCostValue;
        }
        netCost += item.differenceCostValue;
      }

      updated.totalDeficitValueSdg = deficitVal;
      updated.totalSurplusValueSdg = surplusVal;
      updated.netDiscrepancyCostSdg = netCost;
    }

    this.data.inventoryAudits[index] = updated;
    this.commit();
    return updated;
  }

  public reconcileInventoryAudit(params: {
    tenantId: string;
    auditId: string;
    actorName: string;
    actorId: string;
  }): { success: boolean; audit?: InventoryAudit; adjustedCount: number; error?: string } {
    const audit = this.getInventoryAudit(params.tenantId, params.auditId);
    if (!audit) {
      return { success: false, adjustedCount: 0, error: 'جلسة الجرد غير موجودة' };
    }
    if (audit.reconciled) {
      return { success: false, adjustedCount: 0, error: 'تمت تسوية هذه الجلسة مسبقاً' };
    }

    let adjustedCount = 0;

    for (const item of audit.items) {
      // Reconcile items that were actually counted and have differences
      if (item.status !== 'uncounted' && item.difference !== 0) {
        const delta = item.difference;
        const reason = `تسوية جرد مخزني ذكي (${audit.auditNumber}): ${
          item.notes ? item.notes : delta < 0 ? 'عجز فعلي مسجل بالجرد' : 'فائض فعلي مسجل بالجرد'
        }`;

        const adjRes = this.adjustStock({
          tenantId: params.tenantId,
          branchId: audit.branchId,
          productId: item.productId,
          delta,
          type: delta < 0 ? 'damage_expired' : 'adjustment',
          reason,
          actorName: params.actorName,
          referenceId: audit.auditNumber,
        });

        if (adjRes.success) {
          adjustedCount++;
        }
      }
    }

    audit.reconciled = true;
    audit.status = 'completed';
    audit.completedAt = new Date().toISOString();
    audit.reconciledAt = new Date().toISOString();
    audit.reconciledBy = params.actorName;
    audit.updatedAt = new Date().toISOString();

    this.syncInventoryAlerts(params.tenantId);
    this.commit();

    this.logAudit({
      tenantId: params.tenantId,
      actorId: params.actorId,
      actorName: params.actorName,
      action: 'RECONCILE_INVENTORY_AUDIT',
      entity: 'InventoryAudit',
      entityId: audit.id,
      details: `اعتماد وتسوية جرد مخزني رقم (${audit.auditNumber}) لفرع [${audit.branchName}]. تم تعديل أرصدة (${adjustedCount}) صنف بصافي فروقات (${audit.netDiscrepancyCostSdg.toLocaleString()} ج.س)`,
    });

    return { success: true, audit, adjustedCount };
  }

  public cancelInventoryAudit(
    tenantId: string,
    auditId: string
  ): { success: boolean; error?: string } {
    const audit = this.getInventoryAudit(tenantId, auditId);
    if (!audit) {
      return { success: false, error: 'جلسة الجرد غير موجودة' };
    }
    if (audit.reconciled) {
      return { success: false, error: 'لا يمكن إلغاء جلسة جرد تم اعتمادها وتسويتها في النظام' };
    }

    audit.status = 'cancelled';
    audit.updatedAt = new Date().toISOString();
    this.commit();
    return { success: true };
  }
}

export const db = new Database();

