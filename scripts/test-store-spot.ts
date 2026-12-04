/**
 * اشتراك ظهور المتاجر في الشريط الرفيع (طلب المستخدم 2026-12-04):
 *   • الشريط الرفيع يعرض متاجر لا منتجات، والتحكّم للإدارة، وله اشتراك مستقل.
 *   • تاجر بلا اشتراك: بانره لا يظهر للجمهور.
 *   • بعد اعتماد الإدارة: يظهر، ويمتد من آخر نهاية عند التجديد.
 *   • التاجر لا يستطيع إنشاء/تعديل/حذف بانرات بنفسه (المسارات أُزيلت).
 */
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { setSqlClient } from '../src/server/pg.ts';

process.env.SANAD_AUTH_SECRET = 'store-spot-test-secret-1234567890abcd';
process.env.SANAD_ADMIN_PASSWORD = 'store-spot-admin';
process.env.NODE_ENV = 'test';
delete process.env.NTFY_TOPIC;
delete process.env.TELEGRAM_BOT_TOKEN;

const pglite = new PGlite();
setSqlClient({
  query: async (text: string, params?: any[]) => {
    const res = await pglite.query(text, params);
    return { rows: res.rows as any[], rowCount: res.affectedRows ?? null };
  },
});

const { createApp } = await import('../server.ts');
const { db } = await import('../src/server/db.ts');
const { newMerchantCode, merchantCodeHash } = await import('../src/server/securitySessions.ts');

await db.init();
const schema = db.getSchema() as any;
const tenant = schema.tenants[0];
const future = new Date(Date.now() + 120 * 86400000).toISOString();
/* ملاحظة: getTenant يُرجع الكائن الحيّ المستخدم في الطلبات — لا schema.tenants */
(db.getTenant(tenant.id) as any).subscriptionExpiresAt = future; // باقة المنصة سارية
const code = newMerchantCode();
db.setMerchantCode(tenant.id, merchantCodeHash(code)!);
db.commit();
await db.flush();

const server = createApp().listen(0, '127.0.0.1');
await new Promise<void>((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as any).port}/api`;

async function call(path: string, method = 'GET', body?: any, token?: string) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

let passed = 0;
const ok = (name: string, cond: unknown, detail?: unknown) => {
  assert.ok(cond, `${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
  passed++; console.log(`  ✅ ${name}`);
};

try {
  console.log('\n١. التاجر يطلب الظهور مع إثبات دفع');
  const login = await call('/auth/merchant/login', 'POST', { code });
  const token = login.body?.token;
  ok('دخول التاجر', !!token, login.status);

  const plans = await call('/merchant/store-spot/plans');
  ok('الباقات متاحة', (plans.body?.plans || []).length === 3, plans.body?.plans?.length);

  {
    const state = await call('/merchant/store-spot', 'GET', undefined, token);
    ok('الأهلية: باقة المنصة سارية', state.body?.eligibility?.ok === true, state.body?.eligibility);
    ok('التاجر يرى اقتراح الاسم من سجله', !!state.body?.suggestion?.title, state.body?.suggestion);
    ok('ورابط صفحة متجره مقترح', String(state.body?.suggestion?.linkUrl || '').startsWith('/store/'), state.body?.suggestion?.linkUrl);
  }

  const noProof = await call('/merchant/store-spot/subscribe', 'POST', { planId: 'spot_month' }, token);
  ok('بلا إثبات دفع → 400', noProof.status === 400, noProof.status);

  const req = await call('/merchant/store-spot/subscribe', 'POST', {
    planId: 'spot_month', paymentRef: 'TRX-123',
    title: 'متجر النور للإلكترونيات',
    subtitle: 'إلكترونيات وأجهزة منزلية',
    imageUrl: 'https://cdn.example.com/cover.jpg',
  }, token);
  ok('الطلب أُرسل → 200', req.status === 200, req.body);
  const bannerId = req.body?.payment?.bannerId;
  ok('أُنشئ بانر للتاجر', !!bannerId, bannerId);

  console.log('\n٢. قبل الاعتماد: لا يظهر للجمهور');
  {
    const pub = await call('/market-banners');
    const ids = (pub.body?.banners || []).map((b: any) => b.id);
    ok('غير ظاهر في الشريط الرفيع', !ids.includes(bannerId), ids);
  }

  console.log('\n٣. الإدارة تعتمد فيظهر');
  {
    const adm = await call('/auth/admin/login', 'POST', { password: process.env.SANAD_ADMIN_PASSWORD });
    const adminToken = adm.body?.token;
    ok('دخول الإدارة', !!adminToken, adm.status);

    const queue = await call('/admin/store-spots', 'GET', undefined, adminToken);
    ok('الطلب في طابور الإدارة', (queue.body?.requests || []).some((r: any) => r.id === req.body?.payment?.id));
    {
      const row = (queue.body?.requests || []).find((r: any) => r.id === req.body?.payment?.id);
      ok('الإدارة ترى الاسم الظاهر المطلوب', row?.title === 'متجر النور للإلكترونيات', row?.title);
      ok('الإدارة ترى سطر التعريف', row?.subtitle === 'إلكترونيات وأجهزة منزلية', row?.subtitle);
      ok('الإدارة ترى صورة الغلاف', row?.imageUrl === 'https://cdn.example.com/cover.jpg', row?.imageUrl);
    }

    const rev = await call(`/admin/store-spots/${req.body?.payment?.id}/review`, 'POST', { decision: 'approve' }, adminToken);
    ok('اعتماد → 200', rev.status === 200, rev.body);
    const endsAt = rev.body?.endsAt;
    ok('تاريخ نهاية مستقبلي', new Date(endsAt).getTime() > Date.now(), endsAt);

    const pub = await call('/market-banners');
    const ids = (pub.body?.banners || []).map((b: any) => b.id);
    ok('صار ظاهراً للجمهور', ids.includes(bannerId), ids);
    {
      const shown = (pub.body?.banners || []).find((b: any) => b.id === bannerId);
      ok('يظهر بالاسم المطلوب', shown?.title === 'متجر النور للإلكترونيات', shown?.title);
      ok('يظهر بالسطر التعريفي', shown?.subtitle === 'إلكترونيات وأجهزة منزلية', shown?.subtitle);
      ok('يظهر بصورة الغلاف المرفوعة', shown?.imageUrl === 'https://cdn.example.com/cover.jpg', shown?.imageUrl);
    }

    const again = await call(`/admin/store-spots/${req.body?.payment?.id}/review`, 'POST', { decision: 'approve' }, adminToken);
    ok('إعادة المراجعة مرفوضة', again.status === 400, again.status);

    console.log('\n٤. التجديد يمتد من آخر نهاية ولا يُخفي البانر');
    const renew = await call('/merchant/store-spot/subscribe', 'POST', { planId: 'spot_week', paymentRef: 'TRX-456' }, token);
    {
      const pub = await call('/market-banners');
      const ids = (pub.body?.banners || []).map((b: any) => b.id);
      ok('يبقى ظاهراً أثناء انتظار الاعتماد', ids.includes(bannerId), ids);
    }
    const rev2 = await call(`/admin/store-spots/${renew.body?.payment?.id}/review`, 'POST', { decision: 'approve' }, adminToken);
    const newEnd = new Date(rev2.body?.endsAt).getTime();
    const oldEnd = new Date(endsAt).getTime();
    ok('النهاية الجديدة = القديمة + ٧ أيام', Math.abs(newEnd - (oldEnd + 7 * 86400000)) < 5000, { oldEnd, newEnd });
  }

  console.log('\n٥. التاجر لا يدير البانرات بنفسه (التحكّم للإدارة)');
  {
    for (const [method, path] of [
      ['POST', '/merchant/market-banners'],
      ['PUT', `/merchant/market-banners/${bannerId}`],
      ['DELETE', `/merchant/market-banners/${bannerId}`],
    ] as const) {
      const r = await call(path, method, method === 'DELETE' ? undefined : { title: 'محاولة', imageUrl: 'x' }, token);
      ok(`${method} ${path.split('/')[2]} غير متاح (404)`, r.status === 404, r.status);
    }
  }

  console.log('\n٦. شرط الأهلية: باقة المنصة منتهية ⇒ لا طلب ظهور');
  {
    (db.getTenant(tenant.id) as any).subscriptionExpiresAt = new Date(Date.now() - 3 * 86400000).toISOString();
    db.commit();
    await db.flush();
    const blocked = await call('/merchant/store-spot/subscribe', 'POST', {
      planId: 'spot_week', paymentRef: 'TRX-999',
    }, token);
    ok('مرفوض 403 (PLATFORM_SUBSCRIPTION_REQUIRED)', blocked.status === 403 && blocked.body?.error === 'PLATFORM_SUBSCRIPTION_REQUIRED', blocked.body?.error);

    const state = await call('/merchant/store-spot', 'GET', undefined, token);
    ok('التاجر يرى أنه غير مؤهل', state.body?.eligibility?.ok === false, state.body?.eligibility);
  }

  console.log('\n٧. الترتيب: الباقة الأعلى تتقدّم (ربع > شهر > أسبوع)');
  {
    (db.getTenant(tenant.id) as any).subscriptionExpiresAt = new Date(Date.now() + 120 * 86400000).toISOString();
    db.commit();
    await db.flush();
    const adm = await call('/auth/admin/login', 'POST', { password: process.env.SANAD_ADMIN_PASSWORD });
    const adminToken = adm.body?.token;
    const order: any[] = [];
    for (const planId of ['spot_week', 'spot_quarter'] as const) {
      const r = await call('/merchant/store-spot/subscribe', 'POST', { planId, paymentRef: `TRX-${planId}` }, token);
      const rv = await call(`/admin/store-spots/${r.body?.payment?.id}/review`, 'POST', { decision: 'approve' }, adminToken);
      order.push({ planId, sortOrder: rv.body?.banner?.sortOrder });
    }
    const week = order.find((o) => o.planId === 'spot_week')?.sortOrder;
    const quarter = order.find((o) => o.planId === 'spot_quarter')?.sortOrder;
    ok('ربع سنوي يتقدّم على أسبوعي', quarter < week, { quarter, week });

    const pub = await call('/market-banners');
    const sorted = (pub.body?.banners || []).map((b: any) => b.sortOrder ?? 99);
    ok('الشريط مرتّب تصاعدياً', sorted.every((v: number, i: number) => i === 0 || sorted[i - 1] <= v), sorted);
  }

  console.log(`\n🎉 نجحت ${passed} التحقّقات كلها.`);
} catch (err) {
  console.error('\n❌', err);
  process.exitCode = 1;
} finally {
  server.close();
}
