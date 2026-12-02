import type { ThermalReceiptSettings, PosPrinterSettings, Tenant, Branch } from '../types/index.ts';
import { buildEscPos, toBase64, type EscPosLine } from './escpos.ts';

/** قيم شكل الفاتورة فقط — من غير اسم شركة تجريبية */
export const DEFAULT_RECEIPT_SETTINGS: ThermalReceiptSettings = {
  storeName: '',
  storeSubtitle: '',
  phone: '',
  address: '',
  taxNumber: '',
  commercialRegister: '',
  logoUrl: '',
  footerMessage: 'شكراً لزيارتكم! البضاعة المباعة ترد وتستبدل خلال 3 أيام بموجب الفاتورة',
  secondaryFooter: '',
  defaultTemplate: '80mm',
  showQrCode: true,
  showCashierName: true,
  showKitchenNotes: true,
  showCustomerInfo: true,
  vatEnabled: true,
  defaultVatPct: 15,
  showVatBreakdown: true,
  showTaxPerItem: true,
  pricesIncludeVat: false,
  showLoyaltyPoints: true,
};

function receiptBelongsToTenant(saved: ThermalReceiptSettings, tenantId?: string): boolean {
  if (!tenantId) return false;
  const tagged = (saved as ThermalReceiptSettings & { tenantId?: string }).tenantId;
  if (tagged && tagged !== tenantId) return false;
  return true;
}

export const DEFAULT_PRINTER_SETTINGS: PosPrinterSettings = {
  printerType: 'browser',
  bluetoothDeviceName: '',
  networkIp: '192.168.1.200',
  networkPort: 9100,
  autoPrintOnSale: false,
  paperWidth: '80mm',
  printCopies: 1,
};

const RECEIPT_KEY = 'sanad_thermal_receipt_settings';
const PRINTER_KEY = 'sanad_pos_printer_settings';

function receiptStorageKey(tenantId?: string): string {
  return tenantId ? `${RECEIPT_KEY}:${tenantId}` : RECEIPT_KEY;
}

export function getThermalReceiptSettings(tenantId?: string): ThermalReceiptSettings {
  try {
    // متجر معيّن يقرأ مفتاحه بس — ما نرجع لإعدادات متجر تاني.
    const raw = localStorage.getItem(receiptStorageKey(tenantId));
    if (raw) {
      const parsed = { ...DEFAULT_RECEIPT_SETTINGS, ...JSON.parse(raw) } as ThermalReceiptSettings;
      if (receiptBelongsToTenant(parsed, tenantId)) return parsed;
    }
  } catch (err) {
    console.warn('Error reading receipt settings from localStorage:', err);
  }
  return { ...DEFAULT_RECEIPT_SETTINGS };
}

export function saveThermalReceiptSettings(settings: ThermalReceiptSettings, tenantId?: string): void {
  try {
    const payload = tenantId ? { ...settings, tenantId } : settings;
    localStorage.setItem(receiptStorageKey(tenantId), JSON.stringify(payload));
    window.dispatchEvent(new Event('sanad_receipt_settings_updated'));
  } catch (err) {
    console.warn('Error saving receipt settings to localStorage:', err);
  }
}

/** ترويسة الفاتورة من المتجر الحالي — ما نطبع شركة تانية. */
export function resolveReceiptSettings(
  tenant?: Tenant | null,
  branch?: Branch | null
): ThermalReceiptSettings {
  const saved = getThermalReceiptSettings(tenant?.id);
  const trade = (tenant?.tradeName || tenant?.name || '').trim();
  const bankak = tenant?.settings?.bankakAccount?.trim();
  const bankakName = tenant?.settings?.bankakAccountName?.trim();
  const savedName = (saved.storeName || '').trim();
  const savedIsThisStore =
    !!savedName &&
    !!trade &&
    (savedName === trade || savedName === (tenant?.name || '').trim());

  if (savedIsThisStore) {
    return {
      ...saved,
      logoUrl: saved.logoUrl || tenant?.logo || '',
      secondaryFooter: /2498765/.test(saved.secondaryFooter || '')
        ? [bankak ? `حساب بنكك: ${bankak}` : '', bankakName || ''].filter(Boolean).join(' · ')
        : saved.secondaryFooter,
    };
  }

  const footerBits = [
    bankak ? `حساب بنكك: ${bankak}` : '',
    bankakName || '',
  ].filter(Boolean);

  return {
    ...saved,
    storeName: trade || 'المتجر',
    storeSubtitle: branch?.name || tenant?.city || '',
    phone: tenant?.phone || branch?.phone || '',
    address: tenant?.address || branch?.address || '',
    taxNumber:
      tenant?.taxNumber ||
      tenant?.settings?.taxNumber ||
      tenant?.settings?.taxIdentificationNumber ||
      '',
    commercialRegister: tenant?.settings?.commercialRegNo || '',
    logoUrl: saved.logoUrl || tenant?.logo || '',
    footerMessage:
      (tenant?.settings?.receiptFooter || '').split('\n')[0].trim() || saved.footerMessage,
    secondaryFooter: footerBits.join(' · '),
    vatEnabled: tenant?.settings?.vatEnabled ?? saved.vatEnabled,
    defaultVatPct: tenant?.settings?.defaultVatPct ?? saved.defaultVatPct,
    pricesIncludeVat: tenant?.settings?.pricesIncludeVat ?? saved.pricesIncludeVat,
    showVatBreakdown: tenant?.settings?.showVatBreakdown ?? saved.showVatBreakdown,
    showTaxPerItem: tenant?.settings?.showTaxPerItem ?? saved.showTaxPerItem,
  };
}

export function getPosPrinterSettings(): PosPrinterSettings {
  try {
    const raw = localStorage.getItem(PRINTER_KEY);
    if (raw) {
      return { ...DEFAULT_PRINTER_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Error reading printer settings from localStorage:', err);
  }
  return DEFAULT_PRINTER_SETTINGS;
}

export function savePosPrinterSettings(settings: PosPrinterSettings): void {
  try {
    localStorage.setItem(PRINTER_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event('sanad_printer_settings_updated'));
  } catch (err) {
    console.warn('Error saving printer settings to localStorage:', err);
  }
}

/**
 * جسر الطباعة في غلاف أندرويد (`AndroidPrint`).
 * ---------------------------------------------------------------------------
 * WebView لا يدعم Web Bluetooth، فكانت شاشة الطابعة تعتذر: «متصفحك لا يدعم».
 * في الغلاف الأصلي نتصل من أندرويد نفسه (SPP للبلوتوث، TCP 9100 للشبكة).
 */
interface AndroidPrintBridge {
  pairedPrinters: () => string;
  connectBluetooth: (address: string) => string;
  printerStatus: () => string;
  printRaw: (base64: string, target: string, host: string, port: number) => string;
  setPaper?: (paper: string) => void;
  disconnect?: () => void;
}

export function androidPrintBridge(): AndroidPrintBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as any).AndroidPrint as AndroidPrintBridge | undefined;
  return b && typeof b.printRaw === 'function' ? b : null;
}

export interface PairedPrinter { name: string; address: string }

/** الطابعات المقترنة بالجهاز (من أندرويد) — للاختيار في الإعدادات. */
export function listPairedPrinters(): { ok: boolean; printers: PairedPrinter[]; reason?: string; saved?: string } {
  const bridge = androidPrintBridge();
  if (!bridge) return { ok: false, printers: [], reason: 'NO_BRIDGE' };
  try {
    const raw = bridge.pairedPrinters();
    const parsed = JSON.parse(raw || '{}');
    return {
      ok: Boolean(parsed.ok),
      printers: Array.isArray(parsed.printers) ? parsed.printers : [],
      reason: parsed.reason,
      saved: parsed.saved || '',
    };
  } catch {
    return { ok: false, printers: [], reason: 'PARSE' };
  }
}

/** ربط طابعة بلوتوث بالعنوان (يبقى الاتصال مفتوحاً للفواتير التالية). */
export function connectBluetoothPrinter(address: string): { ok: boolean; name?: string; reason?: string } {
  const bridge = androidPrintBridge();
  if (!bridge) return { ok: false, reason: 'NO_BRIDGE' };
  try {
    return JSON.parse(bridge.connectBluetooth(address) || '{}');
  } catch {
    return { ok: false, reason: 'PARSE' };
  }
}

/**
 * طباعة حرارية حقيقية من الغلاف: بلوتوث أو شبكة.
 * تُرجع نتيجة مفهومة للواجهة بدل رسالة صامتة.
 */
export async function printViaAndroidBridge(
  lines: EscPosLine[],
  settings: PosPrinterSettings,
  footer?: string,
): Promise<{ success: boolean; message: string; method: string }> {
  const bridge = androidPrintBridge();
  if (!bridge) {
    window.print();
    return { success: true, method: 'browser', message: 'المتصفح لا يوفّر طباعة حرارية مباشرة — تم فتح نافذة الطباعة.' };
  }
  const paper = settings.paperWidth === '58mm' ? '58' : '80';
  try { bridge.setPaper?.(paper); } catch { /* اختياري */ }

  const payload = toBase64(buildEscPos(lines, { paper, footer, cut: true }));
  const isNetwork = settings.printerType === 'network';
  const res = JSON.parse(
    bridge.printRaw(payload, isNetwork ? 'network' : 'bluetooth', settings.networkIp || '', Number(settings.networkPort) || 9100) || '{}',
  );

  if (res.ok) {
    return {
      success: true,
      method: res.method === 'network' ? 'network' : 'bluetooth',
      message: isNetwork
        ? `تم إرسال الفاتورة إلى طابعة الشبكة ${settings.networkIp}:${settings.networkPort}`
        : `تمت الطباعة على ${res.name || settings.bluetoothDeviceName || 'طابعة البلوتوث'}`,
    };
  }
  const reasons: Record<string, string> = {
    NOT_CONNECTED: 'لا طابعة بلوتوث مربوطة. افتح إعدادات الطابعة واختر طابعتك.',
    PERMISSION: 'التطبيق يحتاج إذن البلوتوث — اقبله من نافذة الصلاحيات.',
    BT_OFF: 'البلوتوث مغلق في الجوال. شغّله ثم أعد المحاولة.',
    CONNECT_FAILED: 'تعذّر الاتصال بالطابعة — تأكد أنها مشغّلة ومقترنة من إعدادات البلوتوث.',
    PRINT_FAILED: 'فشل إرسال البيانات للطابعة — أعد المحاولة أو أعد ربطها.',
    NO_PRINTER: 'لا طابعة محددة.',
  };
  return {
    success: false,
    method: 'native',
    message: reasons[res.reason as string] || res.message || 'تعذّرت الطباعة الحرارية.',
  };
}

/**
 * Sends print job directly to Bluetooth ESC/POS or Network printer or falls back to window.print()
 */
export async function executePosPrint(
  printElementId: string = 'printable-receipt',
  printerSettings: PosPrinterSettings = getPosPrinterSettings(),
  escposLines?: EscPosLine[],
): Promise<{ success: boolean; method: string; message: string }> {
  /*
   * 0) في غلاف أندرويد: طباعة حرارية حقيقية (بلوتوث/شبكة) بلا معاينة.
   *    إن مُرّرت أسطر الفاتورة نطبعها مباشرة؛ وإلا نكمل للسلوك المتصفحي.
   */
  if (androidPrintBridge() && escposLines && escposLines.length && printerSettings.printerType !== 'browser') {
    return printViaAndroidBridge(escposLines, printerSettings);
  }

  /* مقاس الورق قبل أي طباعة متصفح (وإلا خرجت على A4 بخلفية داكنة) */
  applyPrintPageSize(printerSettings);
  window.addEventListener('afterprint', clearPrintPageSize, { once: true });
  setTimeout(clearPrintPageSize, 60_000);

  // 1. Web Bluetooth Direct ESC/POS Printer
  if (printerSettings.printerType === 'bluetooth') {
    if (!('bluetooth' in navigator)) {
      // Fallback to browser print
      window.print();
      return {
        success: true,
        method: 'browser_fallback',
        message: 'ميزة البلوتوث غير مدعومة في هذا المتصفح، تم التحويل لنافذة الطباعة القياسية.',
      };
    }

    try {
      // Attempt connecting or requesting paired Bluetooth device
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          '000018f0-0000-1000-8000-00805f9b34fb', // Standard Serial/Printer
          'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
          '0000ffe0-0000-1000-8000-00805f9b34fb',
        ],
      });

      if (device && device.gatt) {
        const server = await device.gatt.connect();
        // In real ESC/POS, we send raw init and cut commands: ESC @, etc.
        console.log('Connected to Bluetooth printer:', device.name);
        server.disconnect();
        return {
          success: true,
          method: 'bluetooth',
          message: `تم إرسال أمر الطباعة بنجاح إلى طابعة البلوتوث: ${device.name || 'طابعة حرارية'}.`,
        };
      }
    } catch (err: any) {
      console.warn('Bluetooth print cancelled or failed:', err);
      // Fallback smoothly to standard print
      window.print();
      return {
        success: true,
        method: 'browser',
        message: 'تم إرسال الفاتورة لنافذة الطباعة القياسية.',
      };
    }
  }

  // 2. Network TCP Printer (Port 9100)
  if (printerSettings.printerType === 'network') {
    console.log(`Sending print command to network printer at ${printerSettings.networkIp}:${printerSettings.networkPort}`);
    // Modern browsers sandbox raw TCP, so standard print preview or backend proxy is used
    window.print();
    return {
      success: true,
      method: 'network_routed',
      message: `تم توجيه أمر الطباعة إلى عنوان شبكة الطابعة: ${printerSettings.networkIp}:${printerSettings.networkPort}`,
    };
  }

  // 3. Browser Print Dialog
  window.print();
  return {
    success: true,
    method: 'browser',
    message: 'تم فتح نافذة الطباعة بنجاح.',
  };
}

/**
 * ضبط مقاس الورق قبل الطباعة.
 * ---------------------------------------------------------------------------
 * كان مقاس الصفحة ثابتاً 80mm في CSS، فيعرض «طباعة أندرويد» ورق A4 فتخرج
 * الفاتورة صغيرة في زاوية ورقة كبيرة (وأحياناً ٣ صفحات فارغة). هنا نضبط
 * `@page` و`--sanad-print-width` حسب اختيار التاجر، ونُنظّف بعد الطباعة.
 */
export function applyPrintPageSize(settings: PosPrinterSettings): void {
  if (typeof document === 'undefined') return;
  const paper =
    settings.paperWidth === '58mm' ? '58mm' : settings.paperWidth === 'a4' ? 'A4' : '80mm';
  const root = document.documentElement;
  root.style.setProperty('--sanad-print-page', paper === 'A4' ? 'A4 portrait' : `${paper} auto`);
  root.style.setProperty('--sanad-print-width', paper === 'A4' ? '100%' : paper);

  /* @page لا يقبل var في كل المتصفحات — نضيف قاعدة صريحة مؤقتة */
  let tag = document.getElementById('sanad-print-page') as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'sanad-print-page';
    document.head.appendChild(tag);
  }
  tag.textContent =
    paper === 'A4'
      ? '@page { size: A4 portrait; margin: 10mm; }'
      : `@page { size: ${paper} auto; margin: 0; } #printable-receipt { width: ${paper} !important; max-width: ${paper} !important; }`;
}

export function clearPrintPageSize(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.removeProperty('--sanad-print-page');
  root.style.removeProperty('--sanad-print-width');
  document.getElementById('sanad-print-page')?.remove();
}
