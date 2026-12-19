import { initAnalytics } from './lib/analytics';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ThemeProvider } from './lib/theme.tsx';

// Register PWA Service Worker
/*
 * داخل التطبيق الأصلي (APK) الملفات محلية أصلًا، وتسجيل عامل الخدمة على أصل
 * `https://localhost` قد يحجب التحديثات — لذلك لا نسجّله هناك.
 */
const IS_NATIVE_SHELL = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
if ('serviceWorker' in navigator && !IS_NATIVE_SHELL) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(async (reg) => {
        console.log('[PWA] ✅ Service Worker registered with scope:', reg.scope);

        // ---- Keep installed clients on the newest deploy -------------
        // A waiting worker means a new build is ready: activate it and
        // reload once so the user never stays on the old bundle.
        const activateWaiting = () => {
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        };

        activateWaiting();
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        let hasReloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (hasReloaded) return;
          hasReloaded = true;
          console.log('[PWA] 🔄 Updated to the latest version — reloading');
          window.location.reload();
        });

        const checkForUpdates = () => {
          reg.update().catch(() => {
            /* offline — the cached build keeps working */
          });
        };

        checkForUpdates();
        setInterval(checkForUpdates, 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdates();
        });
        window.addEventListener('online', checkForUpdates);

        // Ask for background sync rights so offline POS sales flush automatically
        try {
          if ('sync' in reg) {
            await (reg as any).sync.register('sanad-sync-sales');
            console.log('[PWA] ✅ Background Sync registered');
          }
        } catch (err) {
          console.log('[PWA] Background Sync unavailable:', err);
        }

        // Periodic catalog refresh (Chrome only, requires installed PWA)
        try {
          if ('periodicSync' in reg) {
            const status = await (navigator as any).permissions.query({ name: 'periodic-background-sync' });
            if (status.state === 'granted') {
              await (reg as any).periodicSync.register('sanad-refresh-catalog', {
                minInterval: 12 * 60 * 60 * 1000, // twice a day
              });
              console.log('[PWA] ✅ Periodic Background Sync registered');
            }
          }
        } catch (err) {
          console.log('[PWA] Periodic Background Sync unavailable:', err);
        }
      })
      .catch((err) => {
        console.error('[PWA] ❌ Service Worker registration failed:', err);
      });
  });
}

// Handle inventory files opened directly with the installed app (file_handlers)
const launchQueue = (window as any).launchQueue;
if (launchQueue && typeof launchQueue.setConsumer === 'function') {
  launchQueue.setConsumer(async (launchParams: any) => {
    if (!launchParams || !launchParams.files || launchParams.files.length === 0) return;

    const files: { name: string; size: number; type: string }[] = [];
    for (const handle of launchParams.files) {
      try {
        const file = await handle.getFile();
        files.push({ name: file.name, size: file.size, type: file.type });
      } catch (err) {
        console.warn('[PWA] Could not read launched file:', err);
      }
    }

    console.log('[PWA] Files launched into the app:', files);
    window.dispatchEvent(new CustomEvent('sanad-files-launched', { detail: files }));
  });
}

/*
 * إخفاء شاشة التحميل بعد أن يرسم التطبيق أول إطار كامل.
 * ننتظر إطارين (requestAnimationFrame) ثم خطوة قصيرة، مع سقف زمني (~8 ثوانٍ)
 * حتى لا تعلق الشاشة لو تعطّل شيء في التحميل.
 */
const BOOT_MIN_MS = 2200;   // أقل مدة تظهر فيها شاشة التحميل (لا تختفي بسرعة)
const BOOT_START = Date.now();

function hideBootSplash() {
  const el = document.getElementById('sanad-boot');
  if (!el) return;
  const wait = Math.max(0, BOOT_MIN_MS - (Date.now() - BOOT_START));
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        el.classList.add('sanad-boot--hide');
        setTimeout(() => el.remove(), 600);
      }, wait + 200);
    });
  });
}

createRoot(document.getElementById('root')!).render(<ThemeProvider><App /></ThemeProvider>);
hideBootSplash();
setTimeout(() => {
  const el = document.getElementById('sanad-boot');
  if (el && !el.classList.contains('sanad-boot--hide')) {
    el.classList.add('sanad-boot--hide');
    setTimeout(() => el.remove(), 450);
  }
}, 12000);

// Optional analytics is isolated from app rendering.
void initAnalytics();
