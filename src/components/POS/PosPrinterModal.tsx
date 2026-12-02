import React, { useState, useEffect } from 'react';
import {
  Printer,
  Bluetooth,
  Network,
  Monitor,
  Check,
  X,
  Sparkles,
  Settings,
  HelpCircle,
  FileText,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { PosPrinterSettings } from '../../types/index.ts';
import {
  getPosPrinterSettings,
  savePosPrinterSettings,
  executePosPrint,
  androidPrintBridge,
  listPairedPrinters,
  connectBluetoothPrinter,
  type PairedPrinter,
} from '../../lib/printerSettings.ts';
import { toastError, toastSuccess, toastInfo, toastWarn } from '../../lib/toast.ts';

interface PosPrinterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PosPrinterModal: React.FC<PosPrinterModalProps> = ({ isOpen, onClose }) => {
  const [settings, setSettings] = useState<PosPrinterSettings>(getPosPrinterSettings());
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  /*
   * ثلاث حالات مختلفة كان النظام يخلطها في رسالة واحدة:
   *   native  = داخل تطبيق أندرويد ← طباعة حرارية حقيقية متاحة.
   *   web     = متصفح يدعم Web Bluetooth (كروم على الكمبيوتر/أندرويد حديث).
   *   none    = متصفح بلا دعم ← الطباعة عبر نافذة النظام فقط.
   * الرسالة القديمة «متصفحك لا يدعم» كانت تظهر داخل التطبيق نفسه رغم أن
   * الجهاز يستطيع — لأن WebView لا يوفّر Web Bluetooth.
   */
  const [btMode, setBtMode] = useState<'native' | 'web' | 'none'>('none');
  const [paired, setPaired] = useState<PairedPrinter[]>([]);
  const [btReason, setBtReason] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setSettings(getPosPrinterSettings());
    setTestResult(null);
    setPaired([]);
    setBtReason('');

    if (androidPrintBridge()) {
      setBtMode('native');
      /* في التطبيق: نعرض الطابعات المقترنة فعلاً بالجهاز */
      const res = listPairedPrinters();
      if (res.ok) {
        setPaired(res.printers);
      } else if (res.reason === 'PERMISSION') {
        setBtReason('التطبيق يحتاج إذن البلوتوث — اقبله من نافذة الصلاحيات ثم أعد المحاولة.');
      } else if (res.reason === 'BT_OFF') {
        setBtReason('البلوتوث مغلق في الجوال. شغّله من شريط الإعدادات.');
      } else if (res.reason === 'NO_BLUETOOTH') {
        setBtReason('هذا الجهاز لا يحتوي بلوتوث — استخدم طابعة شبكة أو طباعة النظام.');
      } else {
        setBtReason('لم أجد طابعات مقترنة. اقترن بالطابعة من إعدادات بلوتوث الجوال أولاً.');
      }
      return;
    }
    if ('bluetooth' in navigator) {
      setBtMode('web');
      return;
    }
    setBtMode('none');
  }, [isOpen]);

  const handleSave = () => {
    savePosPrinterSettings(settings);
    onClose();
  };

  const handleTestPrint = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await executePosPrint('printable-receipt', settings);
      setTestResult(res.message);
    } catch (err: any) {
      setTestResult('فشل اختبار الطباعة: ' + (err?.message || 'خطأ غير متوقع'));
    } finally {
      setIsTesting(false);
    }
  };

  /** ربط طابعة من قائمة الطابعات المقترنة بالجهاز (داخل التطبيق). */
  const pairNativePrinter = (p: PairedPrinter) => {
    const res = connectBluetoothPrinter(p.address);
    if (res.ok) {
      setSettings((prev) => ({ ...prev, printerType: 'bluetooth', bluetoothDeviceName: res.name || p.name }));
      toastSuccess(`تم ربط الطابعة: ${res.name || p.name}`);
      setTestResult(`متصلة الآن: ${res.name || p.name}`);
    } else {
      const msg =
        res.reason === 'PERMISSION'
          ? 'اسمح لإذن البلوتوث من نافذة الصلاحيات ثم أعد المحاولة.'
          : res.reason === 'BT_OFF'
            ? 'شغّل البلوتوث من إعدادات الجوال.'
            : 'تعذّر الاتصال بالطابعة — تأكد أنها مشغّلة ومقترنة.';
      toastError(msg);
      setTestResult(msg);
    }
  };

  /** إعادة قراءة قائمة الطابعات (بعد اقتران طابعة جديدة من إعدادات الجوال). */
  const refreshNativePrinters = () => {
    const res = listPairedPrinters();
    if (res.ok) {
      setPaired(res.printers);
      setBtReason(res.printers.length ? '' : 'لم أجد طابعات مقترنة بعد.');
    } else {
      setBtReason('تعذّرت قراءة قائمة الطابعات — تحقق من إذن البلوتوث.');
    }
  };

  const pairBluetooth = async () => {
    if (!('bluetooth' in navigator)) {
      toastError('خاصية Web Bluetooth غير مدعومة في هذا المتصفح. استخدم متصفح Chrome أو Edge على Android/PC.');
      return;
    }
    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          '000018f0-0000-1000-8000-00805f9b34fb',
          'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
          '0000ffe0-0000-1000-8000-00805f9b34fb',
        ],
      });
      if (device) {
        setSettings((prev) => ({
          ...prev,
          printerType: 'bluetooth',
          bluetoothDeviceName: device.name || 'طابعة بلوتوث حرارية',
        }));
        setTestResult(`تم اقتران الطابعة: ${device.name || 'طابعة حرارية'}`);
      }
    } catch (err: any) {
      if (err.name !== 'NotFoundError') {
        console.warn('Bluetooth pairing error:', err);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl border border-slate-200 flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">إعدادات الطابعة الافتراضية للفواتير</h3>
              <p className="text-xs text-slate-400">تخصيص نمط توجيه أوامر الطباعة المباشرة من الكاشير</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 overflow-y-auto max-h-[75vh]">
          {/* Printer Mode Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-2">
              اختر نوع الطابعة الافتراضية:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Option 1: Browser default */}
              <button
                type="button"
                onClick={() => setSettings({ ...settings, printerType: 'browser' })}
                className={`p-3 rounded-xl border text-right transition-all flex flex-col justify-between ${
                  settings.printerType === 'browser'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Monitor
                    className={`w-5 h-5 ${
                      settings.printerType === 'browser' ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  />
                  {settings.printerType === 'browser' && (
                    <Check className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">طابعة النظام / المتصفح</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    نافذة الطباعة الافتراضية لنظام التشغيل (USB / Driver)
                  </div>
                </div>
              </button>

              {/* Option 2: Bluetooth Thermal Printer */}
              <button
                type="button"
                onClick={() => setSettings({ ...settings, printerType: 'bluetooth' })}
                className={`p-3 rounded-xl border text-right transition-all flex flex-col justify-between ${
                  settings.printerType === 'bluetooth'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Bluetooth
                    className={`w-5 h-5 ${
                      settings.printerType === 'bluetooth' ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  />
                  {settings.printerType === 'bluetooth' && (
                    <Check className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">طابعة بلوتوث حرارية</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    اتصال مباشر بطابعات Bluetooth ESC/POS المتنقلة
                  </div>
                </div>
              </button>

              {/* Option 3: Network Printer */}
              <button
                type="button"
                onClick={() => setSettings({ ...settings, printerType: 'network' })}
                className={`p-3 rounded-xl border text-right transition-all flex flex-col justify-between ${
                  settings.printerType === 'network'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Network
                    className={`w-5 h-5 ${
                      settings.printerType === 'network' ? 'text-purple-600' : 'text-slate-500'
                    }`}
                  />
                  {settings.printerType === 'network' && (
                    <Check className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">طابعة شبكة (IP LAN/WiFi)</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    إرسال لمنفذ الطباعة عبر الشبكة المحلية (Port 9100)
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Configuration fields for selected type */}
          {settings.printerType === 'bluetooth' && (
            <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-blue-950">طابعة البلوتوث:</span>
                  <p className="text-[11px] text-blue-800 mt-0.5 break-words">
                    {settings.bluetoothDeviceName || 'لم يتم ربط طابعة بعد'}
                  </p>
                </div>
                {btMode === 'native' ? (
                  <button
                    type="button"
                    onClick={refreshNativePrinters}
                    className="shrink-0 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    <span>بحث عن طابعات</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={pairBluetooth}
                    className="shrink-0 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    <span>{settings.bluetoothDeviceName ? 'تغيير الطابعة' : 'اقتران طابعة'}</span>
                  </button>
                )}
              </div>

              {/* داخل التطبيق: الطابعات المقترنة بالجوال — اختيار بضغطة */}
              {btMode === 'native' && paired.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-bold text-blue-900">طابعات مقترنة بجهازك — اختر واحدة:</p>
                  {paired.map((p) => {
                    const active = settings.bluetoothDeviceName === p.name;
                    return (
                      <button
                        key={p.address}
                        type="button"
                        onClick={() => pairNativePrinter(p)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-right ${
                          active
                            ? 'border-emerald-500 bg-white ring-1 ring-emerald-500/30'
                            : 'border-blue-200 bg-white hover:bg-blue-50'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {active ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> : <Printer className="w-3.5 h-3.5 shrink-0 text-slate-500" />}
                          <span className="truncate font-bold text-slate-800">{p.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[9.5px] text-slate-400" dir="ltr">{p.address}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* حالة مفهومة بدل «متصفحك لا يدعم» */}
              {btMode === 'native' && btReason && (
                <div className="flex items-start gap-1.5 rounded bg-white/80 p-2 text-[11px] text-slate-700">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  <span>{btReason} — للاقتران: إعدادات الجوال ← بلوتوث ← اقترن بالطابعة، ثم اضغط «بحث عن طابعات».</span>
                </div>
              )}
              {btMode === 'native' && (
                <p className="text-[10px] font-bold text-emerald-800">
                  ✓ الطباعة الحرارية متاحة داخل التطبيق (ESC/POS عبر البلوتوث) — بلا معاينة وبلا اختيار طابعة كل مرة.
                </p>
              )}
              {btMode === 'web' && (
                <p className="rounded bg-white/80 p-2 text-[10.5px] text-slate-700">
                  متصفحك يدعم Web Bluetooth — سنطلب منك اختيار الطابعة عند أول طباعة.
                </p>
              )}
              {btMode === 'none' && (
                <div className="flex items-start gap-1.5 rounded bg-amber-100/80 p-2 text-[11px] text-amber-900">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    هذا المتصفح لا يوفّر طباعة بلوتوث مباشرة. داخل تطبيق سند على أندرويد تعمل الطابعة كاملة —
                    وإن كنت في المتصفح فاختر «طباعة النظام» أو «طابعة الشبكة».
                  </span>
                </div>
              )}
            </div>
          )}

          {settings.printerType === 'network' && (
            <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold text-purple-950 mb-1">
                    عنوان IP الطابعة (LAN/WiFi):
                  </label>
                  <input
                    type="text"
                    value={settings.networkIp || ''}
                    onChange={(e) => setSettings({ ...settings, networkIp: e.target.value })}
                    placeholder="192.168.1.200"
                    className="w-full px-3 py-2 border border-purple-200 rounded-lg bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-purple-950 mb-1">المنفذ (Port):</label>
                  <input
                    type="number"
                    value={settings.networkPort || 9100}
                    onChange={(e) =>
                      setSettings({ ...settings, networkPort: Number(e.target.value) || 9100 })
                    }
                    placeholder="9100"
                    className="w-full px-3 py-2 border border-purple-200 rounded-lg bg-white font-mono"
                  />
                </div>
              </div>
              <p className="text-[11px] text-purple-800">
                منفذ 9100 هو المنفذ القياسي لطابعات إيصالات الشبكة الحرارية (Epson, Bixolon, Xprinter).
              </p>
            </div>
          )}

          {/* Paper Width & Copies */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                عرض ورق الفاتورة الحرارية:
              </label>
              <select
                value={settings.paperWidth}
                onChange={(e) =>
                  setSettings({ ...settings, paperWidth: e.target.value as '80mm' | '58mm' | 'a4' })
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="80mm">80 ملم (طابعات كاشير قياسية - عريض)</option>
                <option value="58mm">58 ملم (طابعات فواتير صغيرة متنقلة)</option>
                <option value="a4">ورق A4 كامل (طباعة من الجوال / حفظ PDF)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                عدد النسخ المطبوعة:
              </label>
              <select
                value={settings.printCopies}
                onChange={(e) =>
                  setSettings({ ...settings, printCopies: Number(e.target.value) || 1 })
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value={1}>نسخة واحدة (للعميل)</option>
                <option value={2}>نسختان (نسخة عميل + نسخة محاسبة/مطبخ)</option>
              </select>
            </div>
          </div>

          {/* Auto Print Toggle */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoPrintOnSale}
                onChange={(e) => setSettings({ ...settings, autoPrintOnSale: e.target.checked })}
                className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  طباعة الفاتورة تلقائياً فور تأكيد البيع
                </span>
                <span className="text-[11px] text-slate-500">
                  إرسال أمر الطباعة إلى الطابعة الافتراضية مباشرة بعد إتمام الدفع دون الحاجة للنقر على زر الطباعة.
                </span>
              </div>
            </label>
          </div>

          {/* Test Print Result Banner */}
          {testResult && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{testResult}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={handleTestPrint}
            disabled={isTesting}
            className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isTesting ? 'جاري الاختبار...' : 'طباعة صفحة تجريبية'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm transition-colors"
            >
              حفظ كطابعة افتراضية
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
