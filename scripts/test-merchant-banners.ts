/**
 * إدارة التاجر لبانرات واجهة الجمهور (طلب 2026-12-04):
 *   - التاجر يعدّل/يخفي/يحذف بانره فقط.
 *   - بانر تاجر آخر يُرفض (404) — لا تسريب ولا تعديل عابر.
 *   - بلا جلسة: 401. والإدارة تبقى محمية.
 *
 * يعمل على Express الحقيقي + PGlite معزول — لا يلمس الإنتاج.
 *   npx tsx scripts/test-merchant-banners.ts
 */
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { setSqlClient } from '../src/server/pg.ts';

process.env.SANAD_AUTH_SECRET = 'merchant-banners-test-secret-1234567890';
process.env.SANAD_ADMIN_PASSWORD = 'merchant-banners-test-admin';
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

const tenantA = schema.tenants[0];
const tenantB = schema.tenants[1] || schema.tenants[0];

const codeA = newMerchantCode();
db.setMerchantCode(tenantA.id, merchantCodeHash(codeA)!);
if (tenantB.id !== tenantA.id) {
  const codeB = newMerchantCode();
  db.setMerchantCode(tenantB.id, merchantCodeHash(codeB)!);
  (globalThis as any).__codeB = codeB;
}
(globalThis as any).__codeA = codeA;

const bannerA = db.createMarketBanner({
  title: 'بانر متجر أ',
  imageUrl: '/icons/sanad-icon-512.png',
  advertiserTenantId: tenantA.id,
  active: true,
  sortOrder: 1,
} as any);
const bannerB = db.createMarketBanner({
  title: 'بانر متجر ب',
  imageUrl: '/icons/sanad-icon-512.png',
  advertiserTenantId: tenantB.id,
  active: true,
  sortOrder: 2,
} as any);
db.commit();
await db.flush();

const server = createApp().listen(0, '127.0.0.1');
await new Promise<void>((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as any).port}/api`;

async function call(path: string, method = 'GET', body?: any, token?: string) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

let passed = 0;
function ok(name: string, condition: unknown, detail?: unknown) {
  assert.ok(condition, `${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`);
  passed++;
  console.log(`  ✅ ${name}`);
}

try {
  console.log('\n١. بلا جلسة لا يُسمح بشيء');
  {
    const del = await call(`/merchant/market-banners/${bannerA.id}`, 'DELETE');
    ok('حذف بلا جلسة → 401', del.status === 401, del.status);
    const upd = await call(`/merchant/market-banners/${bannerA.id}`, 'PUT', { title: 'اختراق' });
    ok('تعديل بلا جلسة → 401', upd.status === 401, upd.status);
    const adm = await call('/admin/market-banners');
    ok('مسارات الإدارة ما زالت محمية → 401', adm.status === 401, adm.status);
  }

  const login = await call('/auth/merchant/login', 'POST', { code: (globalThis as any).__codeA });
  const token = login.body?.token;
  ok('دخول التاجر أ نجح', !!token, login.status);

  console.log('\n٢. التاجر يرى بانره فقط');
  {
    const mine = await call('/merchant/market-banners', 'GET', undefined, token);
    ok('GET قائمته → 200', mine.status === 200, mine.status);
    const ids = (mine.body?.banners || []).map((b: any) => b.id);
    ok('قائمته تحوي بانره', ids.includes(bannerA.id), ids);
    if (tenantB.id !== tenantA.id) ok('ولا تحوي بانر غيره', !ids.includes(bannerB.id), ids);
  }

  console.log('\n٣. بانر تاجر آخر مرفوض');
  if (tenantB.id !== tenantA.id) {
    const stolen = await call(`/merchant/market-banners/${bannerB.id}`, 'DELETE', undefined, token);
    ok('حذف بانر غيره → 404', stolen.status === 404, stolen.status);
    const still = db.getMarketBanners().find((b: any) => b.id === bannerB.id);
    ok('وبانر غيره ما زال موجوداً', !!still, still?.title);
  }

  console.log('\n٤. يعدّل عنوان بانره');
  {
    const upd = await call(`/merchant/market-banners/${bannerA.id}`, 'PUT', { title: 'عنوان محدَّث من التاجر' }, token);
    ok('PUT → 200', upd.status === 200, upd.body);
    ok('العنوان تغيّر', upd.body?.banner?.title === 'عنوان محدَّث من التاجر', upd.body?.banner?.title);
  }

  console.log('\n٥. عنوان قصير أو صورة فارغة مرفوضان');
  {
    const short = await call(`/merchant/market-banners/${bannerA.id}`, 'PUT', { title: 'ا' }, token);
    ok('عنوان قصير → 400', short.status === 400, short.status);
    const noImg = await call(`/merchant/market-banners/${bannerA.id}`, 'PUT', { imageUrl: '' }, token);
    ok('صورة فارغة → 400', noImg.status === 400, noImg.status);
  }

  console.log('\n٦. يخفي بانره ثم يحذفه');
  {
    const hide = await call(`/merchant/market-banners/${bannerA.id}`, 'PUT', { active: false }, token);
    ok('إخفاء → 200 و active=false', hide.status === 200 && hide.body?.banner?.active === false, hide.body?.banner?.active);
    const pub = await call('/market-banners');
    const ids = (pub.body?.banners || []).map((b: any) => b.id);
    ok('لا يظهر للجمهور بعد الإخفاء', !ids.includes(bannerA.id), ids);
    const del = await call(`/merchant/market-banners/${bannerA.id}`, 'DELETE', undefined, token);
    ok('حذف → 200', del.status === 200, del.status);
    const again = await call(`/merchant/market-banners/${bannerA.id}`, 'DELETE', undefined, token);
    ok('حذفه مرة ثانية → 404', again.status === 404, again.status);
  }

  console.log('\n٧. التاجر ينشئ بانره بنفسه');
  {
    const made = await call('/merchant/market-banners', 'POST', {
      title: 'بانر جديد من التاجر',
      subtitle: 'خصم 20%',
      imageUrl: '/icons/sanad-icon-512.png',
    }, token);
    ok('POST → 200', made.status === 200, made.body);
    ok('البانر منسوب لمتجره', made.body?.banner?.advertiserTenantId === tenantA.id, made.body?.banner?.advertiserTenantId);
    const pub = await call('/market-banners');
    const ids = (pub.body?.banners || []).map((b: any) => b.id);
    ok('يظهر فوراً في واجهة الجمهور', ids.includes(made.body?.banner?.id), ids.length);

    const bad = await call('/merchant/market-banners', 'POST', { title: 'ا', imageUrl: 'x' }, token);
    ok('عنوان قصير → 400', bad.status === 400, bad.status);
    const noImg = await call('/merchant/market-banners', 'POST', { title: 'عنوان سليم' }, token);
    ok('بلا صورة → 400', noImg.status === 400, noImg.status);

    /* الحد ٥ بانرات */
    for (let i = 0; i < 4; i++) {
      await call('/merchant/market-banners', 'POST', { title: `بانر رقم ${i + 2}`, imageUrl: '/icons/sanad-icon-192.png' }, token);
    }
    const sixth = await call('/merchant/market-banners', 'POST', { title: 'بانر زائد', imageUrl: '/icons/sanad-icon-192.png' }, token);
    ok('البانر السادس مرفوض (الحد ٥)', sixth.status === 400 && sixth.body?.error === 'TOO_MANY_BANNERS', sixth.body);
  }

  console.log('\n٨. مشاهدات المعروضات تُحتسب عند فتح صفحة المتجر');
  {
    /* صفحة المعروضات العامة تُخدم للقطاعي النشط فقط — نختار متجراً مطابقاً */
    const retail = schema.tenants.find(
      (t: any) => t.status === 'active' && ((t as any).accountSegment || 'retailer') === 'retailer'
    ) || tenantA;
    const slug = retail.slug;
    const before = Number((db.getTenantBySlug(slug)?.settings as any)?.storeViews || 0);
    const r1 = await call(`/storefront/${slug}`, 'GET');
    ok('فتح صفحة المتجر → 200', r1.status === 200, r1.status);
    const after1 = Number((db.getTenantBySlug(slug)?.settings as any)?.storeViews || 0);
    ok('العدّاد زاد واحداً', after1 === before + 1, { before, after1 });
    ok('يظهر في رد الصفحة', Number(r1.body?.store?.views) === after1, r1.body?.store?.views);
    /* ذاكرة القاعدة تُحدَّث فوراً، لكن القراءة المباشرة قد تسبق flush — ننتظر قليلاً */
    await new Promise((r) => setTimeout(r, 300));
    await call(`/storefront/${slug}`, 'GET');
    await new Promise((r) => setTimeout(r, 300));
    const after2 = Number((db.getTenantBySlug(slug)?.settings as any)?.storeViews || 0);
    ok('وفتح ثانٍ يزيده', after2 === after1 + 1, { after1, after2 });
  }

  console.log(`\n🎉 نجحت ${passed} التحقّقات كلها.`);
} catch (err) {
  console.error('\n❌ خطأ غير متوقّع:', err);
  server.close();
  process.exit(1);
} finally {
  server.close();
}
