import { AdminDatabaseGate } from './components/Admin/AdminDatabaseGate';
import { AnalyticsConsent } from './components/Common/AnalyticsConsent';
import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header.tsx';
import { pushNavState, readNavHash } from './lib/navHistory.ts';
import { PosView } from './components/POS/PosView.tsx';
import { ProductDetailsModal } from './components/Inventory/ProductDetailsModal.tsx';
import { ShiftsView } from './components/Shifts/ShiftsView.tsx';
import { LinksView } from './components/Links/LinksView.tsx';
import { InventoryView } from './components/Inventory/InventoryView.tsx';
import { TransfersView } from './components/Transfers/TransfersView.tsx';
import { SalesView } from './components/Sales/SalesView.tsx';
import { PurchasesExpensesView } from './components/PurchasesExpenses/PurchasesExpensesView.tsx';
import { ReportsView } from './components/Reports/ReportsView.tsx';
import { CurrenciesView } from './components/Currencies/CurrenciesView.tsx';
import { BranchesEmployeesView } from './components/BranchesEmployees/BranchesEmployeesView.tsx';
import { StorefrontView } from './components/Storefront/StorefrontView.tsx';
import { SubscriptionView } from './components/Subscription/SubscriptionView.tsx';
import { StoreProfileView } from './components/Merchant/StoreProfileView.tsx';
import { MerchantAdsView } from './components/Merchant/MerchantAdsView.tsx';
import { PromotionsSettingsView } from './components/Merchant/PromotionsSettingsView.tsx';
import { MerchantHomeDashboard } from './components/Merchant/MerchantHomeDashboard.tsx';
import { SanadContactSection } from './components/Common/SanadContactSection.tsx';
import { SanadWhatsAppFab } from './components/Common/SanadWhatsAppFab.tsx';
import { SanadErrorBoundary } from './components/Common/SanadErrorBoundary.tsx';
import { CentralAdminView } from './components/Admin/CentralAdminView.tsx';
import { MerchantLogin, AdminLogin } from './components/MerchantLogin.tsx';
import { ThemeSwitcher } from './components/Common/ThemeSwitcher.tsx';
import { KitchenDisplayView } from './components/Kitchen/KitchenDisplayView.tsx';
import { InventoryAuditModal } from './components/Inventory/InventoryAuditModal.tsx';
import { SanadClientApp } from './SanadClientApp/SanadClientApp.tsx';
import { InAppAlertBanner } from './components/Common/InAppAlertBanner.tsx';
import { SanadAIAssistant } from './components/Common/SanadAIAssistant.tsx';
import { SanadAppModeBar, type PlatformAppMode } from './components/Common/SanadAppModeBar.tsx';
import { MerchantCloudModal } from './components/Common/MerchantCloudModal.tsx';
import { PullToRefresh } from './components/Common/PullToRefresh.tsx';

import type {
  Tenant,
  Branch,
  Employee,
  Product,
  BranchTransfer,
  CashierShift,
  Sale,
  CurrencyConfig,
  InventoryAlert,
} from './types/index.ts';
import { api } from './lib/api.ts';
import { resolveActorPerms } from './lib/staffPermissions.ts';
import {
  Users,
  Globe,
  Sparkles,
  ChevronDown,
  Building,
  RotateCcw,
  CheckCircle,
  AlertCircle,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('welcome');

  /*
   * كل تنقّل بين التبويبات يُسجَّل خطوة في السجل، فيرجع زر التلفون خطوة
   * واحدة للخلف بدل الخروج من التطبيق (شكوى المستخدم).
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    pushNavState({ app: appModeRef.current, tab: currentTab });
  }, [currentTab]);

  // Deep links from notifications: /?app=merchant&tab=storefront
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (!tab) return;
    const timer = setTimeout(() => {
      setCurrentTab(tab);
      window.dispatchEvent(new CustomEvent('sanad:open-tab', { detail: tab }));
      // Clean the URL so a refresh does not re-apply an old tab
      params.delete('tab');
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }, 400);
    return () => clearTimeout(timer);
  }, []);

  // 3-App Architecture: 'client' (Shopper/Public), 'merchant' (Store POS), 'super_admin' (Central SaaS Admin)
  const [appMode, setAppMode] = useState<PlatformAppMode>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const appParam = params.get('app');
      // Shared content from another app always lands in the shopper catalog
      if (params.get('share-target') === '1' || params.has('shared')) return 'client';
      if (appParam === 'super_admin' || appParam === 'saas') return 'super_admin';
      if (appParam === 'client' || window.location.hash === '#client') return 'client';
      if (appParam === 'merchant' || appParam === 'pos' || appParam === 'admin') return 'merchant';

      const saved = localStorage.getItem('sanad_app_mode') as PlatformAppMode;
      if (saved && (saved === 'client' || saved === 'merchant' || saved === 'super_admin')) {
        return saved;
      }
    }
    return 'client';
  });

  /* مرجع حيّ لوضع التطبيق — يقرأه سجل التنقّل بلا إعادة إنشاء التأثير */
  const appModeRef = useRef<PlatformAppMode>(appMode);
  appModeRef.current = appMode;

  const switchAppMode = (mode: PlatformAppMode, opts?: { replace?: boolean }) => {
    setAppMode(mode);
    localStorage.setItem('sanad_app_mode', mode);
    if (typeof window !== 'undefined') {
      const url = `?app=${mode}`;
      if (opts?.replace) window.history.replaceState({ app: mode }, '', url);
      else window.history.pushState({ app: mode }, '', url);
      /* خطوة تنقّل في الـhash أيضاً: زر الرجوع في التلفون يقرأها */
      pushNavState({ app: mode }, !!opts?.replace);
    }
  };

  /*
   * زر الرجوع في أندرويد → خطوة للخلف داخل التطبيق، لا خروج.
   * ---------------------------------------------------------------------
   * المشكلة: التنقّل (تطبيق/تبويب) كان حالة React فقط، وسجل الـWebView
   * بخطوة واحدة، فيخرج المستخدم من التطبيق عند أول ضغطة رجوع.
   * الآن كل تنقّل يضيف خطوة (#n=...)، وعند الرجوع نستعيد الخطوة السابقة:
   * التطبيق ثم التبويب. أول خطوة في التطبيق تُثبَّت بـreplaceState
   * فلا تُصبح «رجوع بلا معنى».
   */
  useEffect(() => {
    const applyNav = (nav: { app?: string; tab?: string }) => {
      if (nav.app && ['client','merchant','super_admin'].includes(nav.app)) {
        setAppMode(nav.app as PlatformAppMode);
        localStorage.setItem('sanad_app_mode', nav.app);
        const url = `?app=${nav.app}`;
        try { window.history.replaceState({ app: nav.app }, '', url + window.location.hash); } catch { /* تجاهل */ }
      }
      if (typeof nav.tab === 'string' && nav.tab) setCurrentTab(nav.tab);
    };

    const onPop = (e: PopStateEvent) => {
      /* أولاً: خطوة الـhash (تعمل في كل إصدارات WebView) */
      const fromHash = readNavHash(window.location.hash) || (e.state as any);
      if (fromHash && (fromHash.app || fromHash.tab)) {
        applyNav(fromHash);
        return;
      }
      const stateApp = (e.state as any)?.app as PlatformAppMode | undefined;
      if (stateApp && ['client','merchant','super_admin'].includes(stateApp)) {
        setAppMode(stateApp);
        localStorage.setItem('sanad_app_mode', stateApp);
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const appParam = params.get('app') as PlatformAppMode | null;
      if (appParam && ['client','merchant','super_admin'].includes(appParam)) {
        setAppMode(appParam);
        localStorage.setItem('sanad_app_mode', appParam);
      }
    };
    // سجل الحالة الأولى
    if (typeof window !== 'undefined') {
      const cur = `?app=${appMode}`;
      if (!window.history.state?.app) window.history.replaceState({ app: appMode }, '', cur);
      /* ثبّت الخطوة الأولى (تطبيق + تبويب) بدل إضافة خطوة وهمية */
      pushNavState({ app: appMode, tab: 'welcome' }, true);
      window.addEventListener('popstate', onPop);
      return () => window.removeEventListener('popstate', onPop);
    }
  }, []);

  // Application Data States
  const [tenant, setTenant] = useState<Tenant | null>(null);
  /*
   * صنف مفتوح من شبكة الكاشير للتعديل أو الحذف المباشر.
   * الحذف يستخدم نفس نافذة تفاصيل الصنف (فيها زر الحذف وتأكيده) مع فتح
   * تأكيد الحذف فوراً، فلا يوجد مسار حذف ثانٍ يختلف عن الأول.
   */
  const [quickProduct, setQuickProduct] = useState<any | null>(null);
  const [quickDelete, setQuickDelete] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [transfers, setTransfers] = useState<BranchTransfer[]>([]);
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [activeShift, setActiveShift] = useState<CashierShift | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyConfig[]>([]);

  // Actor / Role state for testing and permissions
  const [actor, setActor] = useState<{ id: string; name: string; role: string }>(api.getActor());

  // Offline / Network States
  const [isOffline, setIsOffline] = useState<boolean>(api.isOffline());
  const [isSimulatingOffline, setIsSimulatingOffline] = useState<boolean>(api.isSimulatingOffline());
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0);
  const [isCloudOpen, setIsCloudOpen] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => localStorage.getItem('sanad_last_sync') || null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'warning' | 'info'; text: string } | null>(null);

  // Auth gates
  const [merchantAuthed, setMerchantAuthed] = useState<boolean | null>(null);
  const [adminAuthed, setAdminAuthed] = useState<boolean | null>(null);
  const [authChecking, setAuthChecking] = useState(false);

  // Available tenants for demo switching — admin only (merchant sees only own store)
  const [tenantsList, setTenantsList] = useState<any[]>([]);

  /* تفعيل متجر بكود الدخول — لم يكن له أي مكان في الواجهة من قبل */
  const [isActivateOpen, setIsActivateOpen] = useState(false);
  /**
   * موظفو المتجر الجديد: يُدخلون مع كود التفعيل ثم يُنشأون بعد نجاح التفعيل.
   * ليه: صاحب المتجر كان لازم يفعّل، ثم يروح لتبويب الموظفين ويضيف واحداً
   * واحداً. الآن يضيفهم في نفس شاشة الإنشاء.
   */
  const [newStoreEmployees, setNewStoreEmployees] = useState<
    { name: string; phone: string; role: string; pin: string }[]
  >([]);
  const [activateCode, setActivateCode] = useState('');
  const [activateState, setActivateState] = useState<'idle' | 'working' | 'ok' | 'fail'>('idle');
  const [activateMsg, setActivateMsg] = useState('');
  /* كود دخول المتجر الصادر من الخادم بعد التفعيل — يُعرض مرة واحدة */
  const [issuedMerchantCode, setIssuedMerchantCode] = useState('');

  const handleActivateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = activateCode.trim().toUpperCase();
    if (code.length < 6) {
      setActivateState('fail');
      setActivateMsg('اكتب كود الدخول كما وصلك من الإدارة (مثال: SND-XXXX-XXXX).');
      return;
    }
    const employeeRows = newStoreEmployees.filter((row) => row.name.trim());
    const hasWeakEmployeePin = employeeRows.some((row) => {
      const pin = row.pin.trim();
      const digits = pin.split('').map(Number);
      const ascending = digits.length >= 4 && digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 1) % 10);
      const descending = digits.length >= 4 && digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 9) % 10);
      return !/^\d{4,6}$/.test(pin) || /^([0-9])\1+$/.test(pin) || ascending || descending ||
        ['0000', '1234', '4321', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '123456', '654321', '1122', '1212', '2580'].includes(pin);
    });
    if (hasWeakEmployeePin) {
      setActivateState('fail');
      setActivateMsg('رمز كل موظف يجب أن يكون من 4 إلى 6 أرقام، وغير متكرر أو متسلسل أو شائع.');
      return;
    }
    setActivateState('working');
    setActivateMsg('');
    try {
      let res: any;
      try {
        res = await api.activateTenantStore(code);
      } catch (firstErr: any) {
        /*
         * تفعيل سابق بلا كود (متاجر قبل الإصلاح): كود الطلب معتمد والمتجر
         * موجود لكن بلا كود دخول — نسترجع الكود بدل عرض خطأ.
         */
        try {
          const recovered: any = await api.getStoreAccessCode(code);
          if (recovered?.merchantCode) {
            res = { success: true, created: false, tenant: recovered.tenant, merchantCode: recovered.merchantCode };
          } else if (recovered?.tenant) {
            res = { success: true, created: false, tenant: recovered.tenant };
          } else {
            throw firstErr;
          }
        } catch {
          throw firstErr;
        }
      }
      setActivateState('ok');
      if (res.merchantCode) setIssuedMerchantCode(res.merchantCode);
      setActivateMsg(
        res.created
          ? `تم تفعيل متجر «${res.tenant?.name}». صار بإمكانك العمل عليه الآن.`
          : `المتجر «${res.tenant?.name}» مفعّل من قبل — فتحناه لك.`
      );
      /* نضيفه للقائمة وننتقل إليه فوراً */
      setTenantsList((prev) =>
        prev.some((t) => t.id === res.tenant?.id) ? prev : [...prev, res.tenant]
      );
      if (res.tenant?.id) {
        api.setTenantId(res.tenant.id);

        /* إنشاء الموظفين الذين أدخلهم المالك في نفس الشاشة */
        const rows = newStoreEmployees.filter((r) => r.name.trim());
        let added = 0;
        const failures: string[] = [];
        for (const row of rows) {
          try {
            await api.createEmployee({
              name: row.name.trim(),
              phone: row.phone.trim(),
              role: row.role as any,
              pin: row.pin.trim(),
              permissions: [],
              maxDiscountPct: row.role === 'cashier' ? 10 : 20,
              isActive: true,
            } as any);
            added += 1;
          } catch (err) {
            failures.push(`${row.name.trim()}: ${(err as Error).message || 'فشل'}`);
          }
        }
        if (rows.length) {
          setActivateMsg(
            (prev) =>
              `${prev} ${added ? `وأُضيف ${added} موظف.` : ''} ${
                failures.length ? `تعذّر: ${failures.join(' · ')}` : ''
              }`
          );
        }
        await loadPrimaryData();
      }
      /* لو صدر كود دخول نُبقي الشاشة مفتوحة ليقرأه ويكوپيهه */
      if (!res.merchantCode) {
        setTimeout(
          () => {
            setIsActivateOpen(false);
            setActivateCode('');
            setActivateState('idle');
            setNewStoreEmployees([]);
            setActivateMsg('');
          },
          newStoreEmployees.filter((r) => r.name.trim()).length ? 4500 : 2200
        );
      }
    } catch (err) {
      setActivateState('fail');
      setActivateMsg((err as Error).message || 'تعذّر التفعيل — تحقق من الكود والاتصال.');
      /* لا نمسح الموظفين المدخلين — يعيد المحاولة بلا إعادة كتابة */
    }
  };

  // Shift Modal Open Trigger
  const [isShiftModalRequested, setIsShiftModalRequested] = useState(false);

  // Auth checks
  const checkMerchantAuth = async () => {
    setAuthChecking(true);
    try {
      await api.merchantMe();
      setMerchantAuthed(true);
      return true;
    } catch {
      setMerchantAuthed(false);
      return false;
    } finally { setAuthChecking(false); }
  };
  const checkAdminAuth = async () => {
    setAuthChecking(true);
    try { await api.adminMe(); setAdminAuthed(true); return true; } catch { setAdminAuthed(false); return false; } finally { setAuthChecking(false); }
  };

  // Load primary data
  const loadPrimaryData = async () => {
    try {
      const [curTenantRes, brRes, empRes, prodRes, shiftsRes, currRes, salesRes, trfRes] =
        await Promise.allSettled([
          api.getCurrentTenant(),
          api.getBranches(),
          api.getEmployees(),
          api.getProducts(),
          api.getShifts(),
          api.getCurrencies(),
          api.getSales(),
          api.getTransfers(),
        ]);

      if (curTenantRes.status === 'fulfilled') setTenant(curTenantRes.value.tenant);

      if (brRes.status === 'fulfilled') {
        setBranches(brRes.value.branches);
        const savedBranchId = api.getBranchId();
        const activeBr =
          brRes.value.branches.find((b) => b.id === savedBranchId) || brRes.value.branches[0] || null;
        setCurrentBranch(activeBr);
        if (activeBr) api.setBranchId(activeBr.id);
      }

      if (empRes.status === 'fulfilled') {
        setEmployees(empRes.value.employees);
        /*
         * المالك في شريط المستخدم كان ثابتاً على مالك المتجر التجريبي في كل
         * المتاجر. الآن: الاسم يأتي من صاحب المتجر الحالي (من سجل الموظفين
         * بدور owner)، ولا نغيّر اختيار المستخدم لأي دور آخر.
         */
        setActor((prev) => {
          if (prev.role !== 'owner') return prev;
          const owner = (empRes.value.employees || []).find((e: any) => e.role === 'owner');
          if (!owner || owner.name === prev.name) return prev;
          const next = { id: owner.id, name: owner.name, role: 'owner' };
          api.setActor(next);
          return next;
        });
      }
      if (prodRes.status === 'fulfilled') setProducts(prodRes.value.products);
      if (shiftsRes.status === 'fulfilled') {
        setShifts(shiftsRes.value.shifts);
        const openS = shiftsRes.value.shifts.find((s) => s.status === 'open');
        setActiveShift(openS || null);
      }
      if (currRes.status === 'fulfilled') setCurrencies(currRes.value.currencies);
      if (salesRes.status === 'fulfilled') setSales(salesRes.value.sales);
      if (trfRes.status === 'fulfilled') setTransfers(trfRes.value.transfers);

      // Check pending offline queue count
      const offlineCount = await api.getPendingOfflineCount();
      setPendingOfflineCount(offlineCount);
    } catch (err) {
      console.warn('Initialization error:', err);
    }
  };

  useEffect(() => {
    // Auth-gated data load
    if (appMode === 'merchant') {
      checkMerchantAuth().then((ok) => { if (ok) loadPrimaryData(); });
    } else if (appMode === 'super_admin') {
      checkAdminAuth().then((ok) => { if (ok) { /* admin loads its own data via CentralAdminView */ } });
    } else {
      // client/public: no auth needed
    }

    // Listen to network status changes
    const unsub = api.onNetworkStatusChange((offline) => {
      setIsOffline(offline);
      setIsSimulatingOffline(api.isSimulatingOffline());

      if (!offline) {
        // Attempt background auto-sync when online returns
        handleSyncOffline();
      }
    });

    return () => unsub();
  }, [appMode]);

  // Background Sync Trigger
  const handleSyncOffline = async () => {
    if (isSyncing) return;
    setIsSyncing(true);

    try {
      const res = await api.syncPendingOfflineSales();
      const now = new Date().toISOString();
      setLastSyncAt(now);
      try { localStorage.setItem('sanad_last_sync', now); } catch { /* ignore */ }
      if (res.syncedCount > 0) {
        setNotification({
          type: 'success',
          text: `تمت بنجاح مزامنة (${res.syncedCount}) فواتير بيع من الدرج إلى الخادم السحابي!`,
        });
        loadPrimaryData();
      }
      const count = await api.getPendingOfflineCount();
      setPendingOfflineCount(count);
    } catch (err: any) {
      setNotification({
        type: 'warning',
        text: 'تعذر إتمام مزامنة بعض الفواتير حالياً، سيتم إعادة المحاولة تلقائياً.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Triggered by the Service Worker on Background Sync / Periodic Sync
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'SANAD_SYNC_REQUEST') {
        handleSyncOffline();
      }
    };

    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSyncing]);

  // Toggle offline simulation
  const handleToggleSimulateOffline = () => {
    const isSim = api.toggleSimulateOffline();
    setIsOffline(isSim);
    setIsSimulatingOffline(isSim);

    if (isSim) {
      setNotification({
        type: 'warning',
        text: 'تم تفعيل وضع محاكاة انقطاع الإنترنت! يمكنك الآن تجربة البيع دون اتصال وسيتم تخزين الفواتير محلياً في IndexedDB.',
      });
    } else {
      setNotification({
        type: 'info',
        text: 'تمت استعادة الاتصال بالإنترنت! جاري ترحيل الفواتير المعلقة...',
      });
      handleSyncOffline();
    }
  };

  // On sale completed in POS
  const handleSaleCompleted = async (sale: Sale, isOfflineSale?: boolean) => {
    if (isOfflineSale) {
      const count = await api.getPendingOfflineCount();
      setPendingOfflineCount(count);
      setNotification({
        type: 'warning',
        text: `تم حفظ الفاتورة ${sale.invoiceNumber} محلياً دون اتصال. ستُرفع تلقائياً عند الاتصال.`,
      });
    } else {
      setNotification({
        type: 'success',
        text: `تم إصدار وحفظ الفاتورة ${sale.invoiceNumber} بنجاح.`,
      });
    }
    loadPrimaryData();
  };

  const roleLabel = (role: string) => {
    switch (role) {
      case 'owner':
        return 'المالك';
      case 'branch_manager':
        return 'مدير فرع';
      case 'cashier':
        return 'كاشير';
      case 'inventory_officer':
        return 'مسؤول مخزون';
      case 'accountant':
        return 'محاسب';
      default:
        return 'موظف';
    }
  };

  const visibleEmployees = employees.filter(
    (e) => e.isActive !== false && e.role !== 'super_admin'
  );

  const handleActorSwitch = (employeeId: string) => {
    const found = visibleEmployees.find((e) => e.id === employeeId);
    if (!found) return;
    const newActor = { id: found.id, name: found.name, role: found.role };
    setActor(newActor);
    api.setActor(newActor);
  };

  const matchingEmployee =
    employees.find((e) => e.id === actor.id) || employees.find((e) => e.role === actor.role) || null;
  const actorPerms = resolveActorPerms(actor.role, matchingEmployee);

  // Branch Switcher
  const handleBranchSwitch = (branchId: string) => {
    const found = branches.find((b) => b.id === branchId);
    if (found) {
      setCurrentBranch(found);
      api.setBranchId(found.id);
      loadPrimaryData();
    }
  };

  // Tenant Switcher
  /* عنوان التبويب يحمل اسم المتجر الحالي — كان «سند» فقط في كل الحالات */
  useEffect(() => {
    const name = tenant?.tradeName || tenant?.name;
    document.title = name ? `${name} — سند` : 'سند — منظومة التجارة ونقاط البيع';
  }, [tenant?.tradeName, tenant?.name]);

  /** اسم مالك المتجر الحالي — من بيانات المتجر ثم من سجل الموظفين */
  const ownerDisplayName =
    (tenant as any)?.ownerName ||
    employees.find((e: any) => e.role === 'owner')?.name ||
    'مالك المتجر';

  const handleTenantSwitch = (tenantId: string) => {
    api.setTenantId(tenantId);
    api.setBranchId('');
    loadPrimaryData();
  };

  if (appMode === 'client') {
    return (
      <PullToRefresh theme="light">
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans antialiased text-slate-900">
        {/* The app-switcher bar is a platform-admin tool: shoppers and
            merchants must never see links into the other apps. */}
        {/* SanadClientApp renders its own assistant (with branch context) —
            rendering a second one here produced duplicate floating buttons. */}
        <SanadErrorBoundary appName="تطبيق الجمهور">
          <AnalyticsConsent />
          <SanadClientApp />
        </SanadErrorBoundary>
        <SanadWhatsAppFab offset="above-nav" app="client" />
      </div>
      </PullToRefresh>
    );
  }

  if (appMode === 'super_admin') {
    if (authChecking) return <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-400 text-sm">جارٍ التحقق...</div>;
    if (!adminAuthed) return <AdminLogin onSuccess={() => { setAdminAuthed(true); }} />;
    return (
      <PullToRefresh theme="dark">
      <div className="super-admin-shell min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans antialiased select-none" dir="rtl">
        <InAppAlertBanner app="admin" />
        <SanadAppModeBar
          currentApp="super_admin"
          onSwitchApp={(app) => switchAppMode(app)}
        />
        <div className="flex-1 p-4 sm:p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="super-hero bg-slate-950 p-6 rounded-3xl border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-right">
                <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full text-xs font-bold font-mono">
                  SaaS Platform Super Admin
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-white">
                  رابط المنصة الإداري المركزي (سند SaaS)
                </h1>
                <p className="text-xs text-slate-400">
                  إدارة كافة التجار والمتاجر المسجلة في السودان، نسب العمولات، الاشتراكات الشهرية والسنوية، والتحكم في إعلانات السوق.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <ThemeSwitcher compact />
                <button onClick={async()=>{ await api.adminLogout(); setAdminAuthed(false); }} className="px-3 py-2 bg-slate-800 text-slate-200 rounded-xl text-xs border border-slate-700">خروج الإدارة</button>
                <button
                  onClick={() => switchAppMode('client')}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all border border-slate-700"
                >
                  فتح تطبيق المتسوقين
                </button>
              </div>
            </div>

            <SanadErrorBoundary appName="لوحة الإدارة">
              <AdminDatabaseGate><CentralAdminView /></AdminDatabaseGate>
            </SanadErrorBoundary>
            <SanadContactSection variant="dark" title="تواصل مع فريق سند" tenantId={tenant?.id} />
          </div>
        </div>
        <SanadWhatsAppFab app="admin" />
        <SanadAIAssistant
          currentMode="admin"
          onSwitchMode={(m) => switchAppMode(m as any)}
          tenantName={tenant?.tradeName || tenant?.name}
          branchName={currentBranch?.name}
        />
      </div>
      </PullToRefresh>
    );
  }

  // Merchant Mode (Store POS & Management)
  if (authChecking) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">جارٍ التحقق من جلسة المتجر...</div>;
  if (!merchantAuthed) return <MerchantLogin onSuccess={async()=>{ setMerchantAuthed(true); await checkMerchantAuth(); await loadPrimaryData(); }} />;
  /*
   * الدخول بكود واحد فقط: كود المتجر. اختيار الموظف ورمز PIN يُدار من داخل
   * التطبيق (شريط «المستخدم الحالي»)، لا كبوابة إضافية — بناءً على طلب صاحب
   * المنصة: كل خطوة زيادة على التاجر الجديد = توقف.
   */

  return (
    <PullToRefresh theme="dark">
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none antialiased merchant-shell">
      {/* Phone-style alert that drops from the top for any new notification */}
      <InAppAlertBanner
        app="merchant"
        onNavigate={(tab) => setCurrentTab(tab as typeof currentTab)}
      />

      {/* No app-switcher bar here: merchants open their own app, and the
          platform console is reachable through its URL only. */}

      {/* One-time nudge so phone notifications actually get enabled */}
      <div className="px-3 pt-3">
      </div>

      {/* Top Notification Toast */}
      {notification && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs flex items-center gap-3 transition-all animate-in fade-in slide-in-from-top-4 ${
            notification.type === 'success'
              ? 'bg-emerald-800 text-white border-emerald-700'
              : notification.type === 'warning'
              ? 'bg-amber-800 text-white border-amber-700'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {notification.type === 'success' && <CheckCircle className="w-4 h-4 text-emerald-300 shrink-0" />}
          {notification.type === 'warning' && <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />}
          {notification.type === 'info' && <Clock className="w-4 h-4 text-blue-300 shrink-0" />}
          <span>{notification.text}</span>
          <button onClick={() => setNotification(null)} className="text-white/70 hover:text-white p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isActivateOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" dir="rtl">
          <form
            onSubmit={handleActivateStore}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">تفعيل متجر بكود الدخول</h3>
              <button
                type="button"
                onClick={() => { setIsActivateOpen(false); setIssuedMerchantCode(''); }}
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600"
              >
                إغلاق
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-600">
              اكتب <b>كود الطلب</b> الذي وصلك بعد الموافقة
              (<span className="font-mono font-bold">SND-XXXX-XXXX</span> — قصير).
              بعد التفعيل يظهر لك <b>كود الدخول</b> الطويل
              (<span className="font-mono font-bold">SND-…</span> ٤٤ خانة) — ذاك هو اللي تستخدمه في شاشة «دخول المتجر».
            </p>

            <input
              value={activateCode}
              onChange={(e) => setActivateCode(e.target.value)}
              placeholder="SND-XXXX-XXXX"
              dir="ltr"
              className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center font-mono text-base tracking-widest focus:border-emerald-500 focus:outline-none"
            />

            {activateMsg && (
              <p
                className={`rounded-xl px-3 py-2 text-[11px] font-bold ${
                  activateState === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : activateState === 'fail'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-50 text-slate-700'
                }`}
              >
                {activateMsg}
              </p>
            )}

            {/* كود دخول المتجر — أهم شيء بعد التفعيل، يُعرض بارزاً مع زر نسخ */}
            {issuedMerchantCode && (
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-3 space-y-2">
                <p className="text-[11px] font-black text-emerald-900 text-center">
                  ✅ كود دخول متجرك — احفظه الآن (لن يظهر مرة أخرى)
                </p>
                <div className="flex items-center gap-2">
                  <code
                    dir="ltr"
                    className="flex-1 rounded-xl bg-white border border-emerald-200 px-3 py-2.5 text-center font-mono text-[13px] font-bold text-slate-900 break-all"
                  >
                    {issuedMerchantCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(issuedMerchantCode).catch(() => {});
                    }}
                    className="shrink-0 rounded-xl bg-emerald-700 px-3 py-2.5 text-[11px] font-bold text-white"
                  >
                    نسخ
                  </button>
                </div>
                <p className="text-[10.5px] leading-relaxed text-emerald-800">
                  استخدم هذا الكود في شاشة «دخول المتجر» (وليس كود الطلب). بعد الدخول تختار اسمك وتُدخل رمزك السري.
                </p>
              </div>
            )}

            {/* موظفو المتجر — تُضاف أثناء الإنشاء بدل الرجوع لتبويب الموظفين */}
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-slate-800">
                  موظفون يفتحون المتجر معك (اختياري)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setNewStoreEmployees((prev) => [
                      ...prev,
                      { name: '', phone: '', role: 'cashier', pin: '' },
                    ])
                  }
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  + موظف
                </button>
              </div>

              {newStoreEmployees.length === 0 && (
                <p className="text-[10.5px] leading-relaxed text-slate-500">
                  كاشير، مدير فرع، محاسب… أضفهم الآن وسيُفتح لهم المتجر بعد التفعيل.
                  تقدر تضيفهم لاحقاً من تبويب الموظفين.
                </p>
              )}

              {newStoreEmployees.map((row, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-white p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      value={row.name}
                      onChange={(e) =>
                        setNewStoreEmployees((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                        )
                      }
                      placeholder="اسم الموظف"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setNewStoreEmployees((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] font-bold text-rose-700"
                      title="حذف السطر"
                    >
                      حذف
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={row.phone}
                      onChange={(e) =>
                        setNewStoreEmployees((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, phone: e.target.value } : r))
                        )
                      }
                      placeholder="الهاتف"
                      inputMode="tel"
                      dir="ltr"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] focus:border-emerald-500 focus:outline-none"
                    />
                    <select
                      value={row.role}
                      onChange={(e) =>
                        setNewStoreEmployees((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r))
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-[11px] focus:outline-none"
                    >
                      <option value="cashier">كاشير</option>
                      <option value="branch_manager">مدير فرع</option>
                      <option value="accountant">محاسب</option>
                      <option value="inventory_officer">أمين مخزن</option>
                    </select>
                    <input
                      type="password"
                      value={row.pin}
                      onChange={(e) =>
                        setNewStoreEmployees((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, pin: e.target.value.replace(/\D/g, '').slice(0, 6) } : r))
                        )
                      }
                      placeholder="PIN 4-6"
                      inputMode="numeric"
                      maxLength={6}
                      dir="ltr"
                      className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-[11px] font-mono focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={activateState === 'working'}
              className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-black text-white disabled:opacity-60"
            >
              {activateState === 'working'
                ? 'جارٍ التفعيل…'
                : newStoreEmployees.filter((r) => r.name.trim()).length
                ? 'فعّل المتجر وأنشئ الموظفين'
                : 'فعّل المتجر'}
            </button>
          </form>
        </div>
      )}

      {/* Global Header */}
      <Header
        currentTab={currentTab}
        onTabChange={setCurrentTab}
        tenantName={tenant?.tradeName || tenant?.name || 'منصة سند'}
        branchName={currentBranch?.name || 'الفرع الرئيسي'}
        actor={actor}
        isOffline={isOffline}
        isSimulatingOffline={isSimulatingOffline}
        onToggleSimulateOffline={handleToggleSimulateOffline}
        pendingOfflineCount={pendingOfflineCount}
        onSyncOffline={handleSyncOffline}
        isSyncing={isSyncing}
        onOpenStorefront={() => setCurrentTab('store_orders')}
        onSwitchToClientApp={() => switchAppMode('client')}
        onOpenCloud={() => setIsCloudOpen(true)}
      />

      <MerchantCloudModal
        isOpen={isCloudOpen}
        onClose={() => setIsCloudOpen(false)}
        tenantName={tenant?.tradeName || tenant?.name || 'متجرك'}
        branchName={currentBranch?.name || 'الفرع الرئيسي'}
        isOffline={isOffline}
        isSyncing={isSyncing}
        pendingOfflineCount={pendingOfflineCount}
        lastSyncAt={lastSyncAt}
        onUpload={() => { handleSyncOffline(); }}
        onRefreshFromServer={() => { loadPrimaryData(); setIsCloudOpen(false); }}
      />

      {/* Store name is already shown in the header; keep only four compact controls here. */}
      <div className="theme-context-bar border-b border-sky-200 bg-sky-50 px-2 py-2 text-xs text-slate-700">
        <div className="mx-auto grid max-w-7xl grid-cols-4 gap-1.5 sm:gap-2">
          <label title={`فرع العمل: ${currentBranch?.name || 'الفرع الرئيسي'}`} className="ctx-chip relative flex h-11 min-w-0 items-center justify-center gap-1 overflow-hidden rounded-xl border border-sky-200 bg-white px-1.5">
            <Building className="h-3.5 w-3.5 shrink-0 text-sky-700" />
            <span className="truncate text-[10px] font-bold text-slate-800 sm:text-xs">فرع</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <select aria-label={`اختيار الفرع، الحالي: ${currentBranch?.name || 'الفرع الرئيسي'}`} value={currentBranch?.id || ''} onChange={(e) => handleBranchSwitch(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label title={`المستخدم الحالي: ${visibleEmployees.find((e) => e.id === actor.id)?.name || ownerDisplayName || 'المالك'}`} className="ctx-chip relative flex h-11 min-w-0 items-center justify-center gap-1 overflow-hidden rounded-xl border border-sky-200 bg-white px-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-sky-700" />
            <span className="truncate text-[10px] font-bold text-slate-800 sm:text-xs">مالك</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <select aria-label={`اختيار المستخدم، الحالي: ${visibleEmployees.find((e) => e.id === actor.id)?.name || ownerDisplayName || 'المالك'}`} value={visibleEmployees.some((e) => e.id === actor.id) ? actor.id : visibleEmployees[0]?.id || ''} onChange={(e) => handleActorSwitch(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
              {visibleEmployees.length === 0 ? <option value="">{ownerDisplayName || 'المالك'}</option> : visibleEmployees.map((e) => <option key={e.id} value={e.id}>{e.name} — {roleLabel(e.role)}</option>)}
            </select>
          </label>
          <span title="العملة الافتراضية: الجنيه السوداني" className="ctx-chip flex h-11 min-w-0 items-center justify-center rounded-xl border border-sky-200 bg-white px-1 text-[10px] font-bold text-slate-700 sm:text-xs">SDG · ج.س</span>
          <button onClick={async () => { try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager.getSubscription(); if (sub) await api.unsubscribePush(sub.endpoint); } catch {} await api.merchantLogout(); api.clearLocalSession(); setMerchantAuthed(false); }} title="خروج المتجر" className="ctx-chip flex h-11 min-w-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-1 text-[10px] font-bold text-slate-700 sm:text-xs">خروج</button>
        </div>
        {pendingOfflineCount > 0 && <div className="mx-auto mt-1.5 max-w-7xl text-center text-[10px] font-bold text-amber-800">فواتير معلقة: {pendingOfflineCount}</div>}
      </div>

      {/* Main Content Viewport */}
      <SanadErrorBoundary appName="تطبيق التاجر">
      <main className="flex-1 overflow-auto">
        {currentTab === 'welcome' && (
          <MerchantHomeDashboard
            tenantName={tenant?.tradeName || tenant?.name}
            branchName={currentBranch?.name}
            products={products}
            featuredProductIds={tenant?.settings?.featuredProductIds || []}
            canManageFeatured={actor.role === 'owner'}
            onSaveFeatured={async (ids) => {
              if (!tenant) throw new Error('بيانات المتجر غير جاهزة');
              const result = await api.updateCurrentTenant({
                settings: { ...tenant.settings, featuredProductIds: ids },
              });
              setTenant(result.tenant);
            }}
            onNavigateTab={(tab) => setCurrentTab(tab)}
          />
        )}

        {currentTab === 'pos' && (
          <PosView
            products={products}
            currentBranch={currentBranch}
            activeShift={activeShift}
            currencies={currencies}
            onRefreshShift={loadPrimaryData}
            onOpenShiftModal={() => setCurrentTab('shifts')}
            onOpenKitchen={() => setCurrentTab('kitchen')}
            isOffline={isOffline}
            onSaleCompleted={handleSaleCompleted}
            tenant={tenant}
            onEditProduct={(p) => { setQuickDelete(false); setQuickProduct(p); }}
            onDeleteProduct={(p) => { setQuickDelete(true); setQuickProduct(p); }}
          />
        )}

        {/* نافذة الصنف السريعة من الكاشير: تعديل أو حذف */}
        {quickProduct && (
          <ProductDetailsModal
            key={quickProduct.id}
            product={quickProduct}
            branch={currentBranch || null}
            stock={0}
            stockReady
            canEdit
            canViewCogs
            initialConfirmDelete={quickDelete}
            onClose={() => { setQuickProduct(null); setQuickDelete(false); }}
            onChanged={() => { setQuickProduct(null); setQuickDelete(false); void loadPrimaryData(); }}
          />
        )}

        {currentTab === 'kitchen' && (
          <KitchenDisplayView
            branches={branches}
            currentBranch={currentBranch}
          />
        )}

        {currentTab === 'shifts' && (
          <ShiftsView
            shifts={shifts}
            currentBranch={currentBranch}
            activeShift={activeShift}
            onRefresh={loadPrimaryData}
            actor={actor}
          />
        )}

        {currentTab === 'links' && (
          <LinksView onRefresh={loadPrimaryData} />
        )}

        {currentTab === 'inventory' && (
          <InventoryView
            products={products}
            branches={branches}
            currentBranch={currentBranch}
            onRefresh={loadPrimaryData}
            canViewCogs={actorPerms.viewCogs}
            canEditPrices={actorPerms.editPrices}
          />
        )}

        {currentTab === 'inventory_audit' && (
          <div className="space-y-4">
            <InventoryView
              products={products}
              branches={branches}
              currentBranch={currentBranch}
              onRefresh={loadPrimaryData}
              canViewCogs={actorPerms.viewCogs}
              canEditPrices={actorPerms.editPrices}
            />
            <InventoryAuditModal
              isOpen={true}
              onClose={() => setCurrentTab('inventory')}
              branch={currentBranch}
              branches={branches}
              products={products}
              onAuditCompleted={loadPrimaryData}
            />
          </div>
        )}

        {currentTab === 'transfers' && (
          <TransfersView
            transfers={transfers}
            branches={branches}
            products={products}
            onRefresh={loadPrimaryData}
          />
        )}

        {currentTab === 'sales' && (
          <SalesView
            sales={sales}
            branches={branches}
            currentBranch={currentBranch}
            onRefresh={loadPrimaryData}
          />
        )}

        {currentTab === 'purchases_expenses' && (
          <PurchasesExpensesView
            branches={branches}
            currentBranch={currentBranch}
            currencies={currencies}
            onRefresh={loadPrimaryData}
          />
        )}

        {currentTab === 'reports' && (
          <ReportsView branches={branches} currentBranch={currentBranch} canViewProfits={actorPerms.viewProfits} canViewCogs={actorPerms.viewCogs} />
        )}

        {currentTab === 'branches_employees' && (
          <BranchesEmployeesView
            branches={branches}
            employees={employees}
            onRefresh={loadPrimaryData}
          />
        )}

        {currentTab === 'currencies' && (
          <CurrenciesView currencies={currencies} onRefresh={loadPrimaryData} />
        )}

        {currentTab === 'store_orders' && (
          <StorefrontView
            tenant={tenant}
            branches={branches}
            products={products}
            onRefresh={loadPrimaryData}
          />
        )}

        {currentTab === 'store_profile' && (
          <StoreProfileView tenant={tenant} onRefresh={loadPrimaryData} />
        )}

        {currentTab === 'subscription' && (
          <SubscriptionView tenant={tenant} onRefresh={loadPrimaryData} />
        )}

        {currentTab === 'my_ads' && (
          <div className="p-4 sm:p-6">
            <MerchantAdsView
              storeName={tenant?.tradeName || tenant?.name || ''}
              storePhone={tenant?.phone || ''}
            />
          </div>
        )}
        {currentTab === 'promotions' && (
          <div className="p-4 sm:p-6">
            <PromotionsSettingsView products={products} />
          </div>
        )}
        {currentTab === 'admin' && <div className="p-6 text-center text-slate-400 text-xs">إدارة المنصة متاحة فقط عبر تطبيق الإدارة (?app=super_admin) بعد تسجيل دخول الإدارة.</div>}
      </main>
      </SanadErrorBoundary>

      {/* Reach-us: phones / WhatsApp / e-mail / social pages */}
      <footer className="mt-6 px-4 pb-6 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <SanadContactSection variant="light" tenantId={tenant?.id} />
        </div>
      </footer>

      <SanadWhatsAppFab app="merchant" />

      {/* Floating Sudanese AI Assistant for Admin Mode */}
      <SanadAIAssistant
        currentMode="admin"
        onNavigateTab={(tab) => setCurrentTab(tab)}
        onSwitchMode={(m) => switchAppMode(m as any)}
        tenantName={tenant?.tradeName || tenant?.name}
        branchName={currentBranch?.name}
      />
    </div>
    </PullToRefresh>
  );
              }
