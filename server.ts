import { isDatabaseIndependentAdminSession } from './src/server/adminSessionPolicy.ts';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './src/server/routes.ts';
import { db } from './src/server/db.ts';
import { isDbEnabled, dbTarget, lastDbError, recordDbError } from './src/server/pg.ts';
import { storageMode } from './src/server/storage.ts';
import { channelsConfigured } from './src/server/alerts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Process-level mutex.
 *
 * A single Lambda instance serves concurrent requests on one shared in-memory
 * snapshot: request B's `refresh()` can wipe a row that request A just created
 * before A has flushed it. Row-level diffing fixes cross-instance races, but
 * within one process the read-modify-write cycle must be serialised.
 *
 * Requests are short (~0.3s), so the throughput cost is negligible.
 */
let tail: Promise<void> = Promise.resolve();
const MAX_HOLD_MS = 25_000;

function withInstanceLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = tail.then(fn, fn);
  tail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  /* ------------------------------------------------------------------ */
  /*  Database lifecycle middleware                                      */
  /*                                                                     */
  /*  Each request starts from a fresh snapshot, and any mutation is      */
  /*  written back *before* the response is sent — on Vercel a lambda     */
  /*  can be frozen the moment the response leaves, so flushing after     */
  /*  the response would silently lose data.                             */
  /* ------------------------------------------------------------------ */
  app.use('/api', async (req, res, next) => {
    // Bypass persistence only; original password/session checks remain mandatory.
    if (isDatabaseIndependentAdminSession(req.method, req.path)) return next();
    // Media is stored in its own table and never enters the in-memory
    // snapshot, so it does not need the refresh/flush cycle.
    if (req.path === '/cron/neon-usage' || req.path === '/media' || req.path.startsWith('/media/') || req.path.startsWith('/barcode-lookup/')) {
      return next();
    }

    if (!isDbEnabled()) {
      return next();
    }

    const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);

    /*
     * حماية من «النجاح الكاذب» عند تعطّل القاعدة.
     * ---------------------------------------------------------------------
     * لما تنتهي حصة Neon، `db.init()` يفشل وتبقى الذاكرة على البذرة
     * التجريبية. قبل هذا الحارس كانت الكتابة تُجيب 200 ثم تضيع (شفنا مزاداً
     * أُنشئ واختفى). والأخطر: عمليات إنتاجية (بيع في الكاشير، صنف جديد) تبدو
     * ناجحة للتاجر وهي في الحقيقة لم تُحفظ.
     *
     * الآن: أي طلب كتابة والقاعدة غير جاهزة ⇒ 503 برسالة واضحة، فيعرف
     * التاجر أن ما كتبه لم يُحفظ بدل أن يظن أن كل شيء تمام.
     * لا تُعرض البذرة كبيانات إنتاج عند تعطل القاعدة.
     */
    if (isMutation && isDbEnabled() && !db.isPersisting()) {
      /* نحاول تهيئة مرة أخيرة قبل أن نحكم */
      let ready = db.isPersisting();
      if (!ready) {
        try {
          await db.init();
          ready = db.isPersisting();
        } catch {
          ready = false;
        }
      }
      if (!ready) {
        return res.status(503).json({
          error: 'DB_UNAVAILABLE',
          message: 'قاعدة البيانات متوقفة مؤقتاً — لم يُحفظ ما أدخلته. حاول بعد قليل، ولا تعتمد على هذا الحفظ.',
        });
      }
    }

    if (isMutation) {
      const originalJson = res.json.bind(res);
      let flushed = false;

      res.json = ((body: any) => {
        if (flushed) return originalJson(body);
        flushed = true;

        db.flush({ lock: false })
          .then(() => originalJson(body))
          .catch((err) => {
            // Never report success for a write that did not reach Postgres:
            // the POS keeps unsynced sales in IndexedDB and will retry.
            const message = (err as Error).message;
            console.error('[DB] Flush failed:', message);
            recordDbError(err);

            res.status(/timeout/i.test(message) ? 503 : 500);
            originalJson({
              error: 'DB_WRITE_FAILED',
              message: 'تعذر حفظ البيانات في قاعدة البيانات، يرجى إعادة المحاولة.',
              detail: message,
            });
          });

        return res;
      }) as typeof res.json;
    }

    // The critical section covers refresh → handler → flush → response.
    // Everything inside shares one in-memory snapshot, so it must not overlap
    // with another request in this process.
    withInstanceLock(async () => {
      let bootstrapFailed = false;
      try {
        await db.init();
        /*
         * حصة Neon: لا نقرأ ٤٠ جدولاً على كل طلب.
         *  • الطلبات القرائية (GET) تقبل ذاكرة عمرها ثوانٍ — الجرس والأسعار
         *    يسألان كل ٦٠ ثانية، وقراءة القاعدة كاملة لكل سؤال هي التي
         *    أنهت الحصة الشهرية (٥ جيجا).
         *  • الطلبات الكاتبة تُجبر القراءة الكاملة حتى لا يُحسب فوق بيانات
         *    قديمة — مسار البيع والمخزون يبقى دقيقاً ١٠٠٪.
         * يمكن تعطيله بـ SANAD_DB_CACHE_MS=0 أو ضبطه برقم آخر.
         */
        const cacheMs = Number(process.env.SANAD_DB_CACHE_MS ?? 15000);
        await db.refresh(
          isMutation
            ? { force: true }
            : { maxAgeMs: Number.isFinite(cacheMs) && cacheMs > 0 ? cacheMs : 0 }
        );
      } catch (err) {
        recordDbError(err);
        bootstrapFailed = true;
        console.error('[DB] Request bootstrap failed:', (err as Error).message);
      }

      // Do not expose seeded/stale snapshots as real data after a failed refresh.
      if (req.path !== '/health' && (bootstrapFailed || !db.isPersisting())) {
        res.status(503).json({ error: 'DB_UNAVAILABLE', message: 'قاعدة البيانات متوقفة — البيانات الحقيقية غير متاحة، والحفظ معطّل مؤقتاً.' });
        return;
      }

      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(guard);
          resolve();
        };

        const guard = setTimeout(finish, MAX_HOLD_MS);
        if (typeof guard.unref === 'function') guard.unref();

        res.on('finish', finish);
        res.on('close', finish);

        next();
      });
    }).catch((err) => {
      console.error('[API] Request failed:', (err as Error).message);
      if (!res.headersSent) next(err);
    });
  });

  // API routes (must come first)
  app.use('/api', apiRouter);

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'Sanad POS',
      timestamp: new Date().toISOString(),
      database: {
        enabled: isDbEnabled(),
        target: dbTarget(),
        tables: db.tableCount(),
        persisted: db.isPersisting(),
        lastError: lastDbError,
      },
      // الملفات فين بتتخزن، والتنبيهات مفعّلة ولا لأ — من نظرة واحدة.
      media: { storage: storageMode() },
      alerts: { channels: channelsConfigured() },
    });
  });

  /*
   * مسار API غير معروف يجب أن يُرَد عليه فوراً 404.
   * قبل ذلك كان يمرّ إلى `app.get('*')` (صفحة HTML) ولا يجد ميدلوير قاعدة
   * البيانات ما ينهي الطلب، فينتظر حتى MAX_HOLD_MS ثم تنتهي مدة Vercel
   * برسالة 504 بعد ٣٠ ثانية — وهو ما جعل طلبات بسيطة تبدو كأن الخادم معطّل.
   */
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'المسار المطلوب غير موجود في هذه النسخة من الخادم.' });
  });

  // Static assets from public/
  app.use('/assets', express.static(path.resolve(__dirname, 'public/assets')));
  app.use('/icons', express.static(path.resolve(__dirname, 'public/icons')));

  // Serve Vite built static files
  app.use(express.static(path.resolve(__dirname, 'dist')));

  // SPA fallback - everything else returns index.html
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
  });

  return app;
}

// Vercel serverless export
export default async function handler(req: any, res: any) {
  const app = createApp();
  return new Promise<void>((resolve) => {
    app(req, res, () => resolve());
  });
}
