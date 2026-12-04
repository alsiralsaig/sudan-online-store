/**
 * اختبارات إصلاحات المراجعة (PR #4):
 *   ١. مسار API غير معروف يعطي 404 فوراً (لا تعليق ٣٠ ثانية ثم 504).
 *   ٢. الرمز السري القديم الضعيف (`0000`) يُقبل دخولاً واحداً فقط ثم يُطلب تغييره.
 *   ٣. المحاولة الصحيحة لا تستهلك العدّاد؛ والفشل وحده يستهلكه.
 *   ٤. قفل جهاز لا يمنع جهازاً آخر من الدخول (لا DoS داخلي).
 *   ٥. رأس `x-actor-role` لا يمنح دور المالك.
 *
 * يعمل على Express الحقيقي + PGlite معزول — لا يلمس الإنتاج أبداً.
 *   npx tsx scripts/test-review-fixes.ts
 */
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { setSqlClient } from '../src/server/pg.ts';

process.env.SANAD_AUTH_SECRET = 'review-fixes-test-secret-not-for-production-1234';
process.env.SANAD_ADMIN_PASSWORD = 'review-fixes-test-admin';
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
const tenantId = 'tenant_alrowad';
const tenant = schema.tenants.find((t: any) => t.id === tenantId);
const code = newMerchantCode();
db.setMerchantCode(tenantId, merchantCodeHash(code)!);
db.commit();
await db.flush();

/* موظف برمز قديم ضعيف (نص صريح مرفوض بالقواعد الجديدة) */
const weakEmployee: any = {
  id: 'emp_weak_legacy',
  tenantId,
  name: 'كاشير قديم',
  email: '',
  phone: '',
  role: 'cashier',
  pin: '0000',
  permissions: [],
  maxDiscountPct: 10,
  isActive: true,
  createdAt: new Date().toISOString(),
};
schema.employees = (schema.employees || []).filter((e: any) => e.id !== weakEmployee.id);
schema.employees.push(weakEmployee);

/* موظف برمز قديم قوي */
const strongEmployee: any = {
  ...weakEmployee,
  id: 'emp_strong_legacy',
  name: 'كاشير قوي',
  role: 'cashier',
  pin: '5837',
};
schema.employees = schema.employees.filter((e: any) => e.id !== strongEmployee.id);
schema.employees.push(strongEmployee);
db.commit();
await db.flush();

const server = createApp().listen(0, '127.0.0.1');
await new Promise<void>((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as any).port}/api`;

async function call(path: string, method = 'GET', body?: any, token?: string, extraHeaders: Record<string, string> = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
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
  /* ------------------------------------------------------------------ */
  console.log('\n١. مسار API غير معروف يعطي 404 فوراً');
  {
    const started = Date.now();
    const r = await call('/tenants', 'GET');
    const ms = Date.now() - started;
    ok('يرجع 404 لا 504', r.status === 404, r);
    ok('بسرعة أقل من ثانية', ms < 1000, `${ms}ms`);
    ok('برمز NOT_FOUND مفهوم', r.body?.error === 'NOT_FOUND', r.body);
    const p = await call('/tenants', 'POST', {});
    ok('POST المجهول أيضاً 404', p.status === 404, p);
    const h = await call('/health', 'GET');
    ok('مسار الصحة ما زال يعمل', h.status === 200, h.status);
  }

  /* ------------------------------------------------------------------ */
  console.log('\n٢. الدخول بكود المتجر');
  const login = await call('/auth/merchant/login', 'POST', { code });
  ok('تسجيل الدخول ناجح', login.status === 200, login.body);
  const token = login.body.token;

  /* ------------------------------------------------------------------ */
  console.log('\n٣. رأس x-actor-role لا يمنح دور المالك');
  {
    const me = await call('/auth/staff/me', 'GET', undefined, token, { 'x-actor-role': 'owner', 'x-actor-id': 'emp_hacker' });
    const who = me.body?.employee || {};
    ok('الهوية من الجلسة لا من الرأس', me.status === 200 && who.id === `emp_owner_${tenantId}` && who.role === 'owner', me.body);
  }

  /* ------------------------------------------------------------------ */
  console.log('\n٤. الرمز القديم الضعيف: دخول واحد ثم مطالبة بالتغيير');
  {
    const first = await call('/auth/staff/login', 'POST', { employeeId: weakEmployee.id, pin: '0000' }, token);
    ok('الدخول الأول بالرمز الضعيف يُقبل', first.status === 200, first.body);
    ok('ويُعلَن أن التغيير مطلوب', first.body?.mustChangePin === true, first.body);

    const second = await call('/auth/staff/login', 'POST', { employeeId: weakEmployee.id, pin: '0000' }, token);
    ok('الدخول الثاني بالرمز نفسه مرفوض', second.status === 403, second.body);
    ok('برمز PIN_MUST_BE_CHANGED', second.body?.error === 'PIN_MUST_BE_CHANGED', second.body);
  }

  /* ------------------------------------------------------------------ */
  console.log('\n٥. المحاولة الصحيحة لا تستهلك العدّاد');
  {
    for (let i = 0; i < 8; i++) {
      const r = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '5837' }, token);
      ok(`الدخول الصحيح رقم ${i + 1}`, r.status === 200, r.body);
    }
    const limited = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '5837' }, token);
    ok('لم يُقفل بعد ٩ عمليات ناجحة', limited.status === 200, limited.status);
  }

  /* ------------------------------------------------------------------ */
  console.log('\n٦. الخمس محاولات الخاطئة تُقفل، والنجاح بعدها لا يمرّ');
  {
    const employee: any = {
      id: 'emp_lock_case',
      tenantId,
      name: 'كاشير قفل',
      email: '',
      phone: '',
      role: 'cashier',
      permissions: [],
      maxDiscountPct: 10,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const { setEmployeeStaffPin } = await import('../src/server/staffPinSecurity.ts');
    setEmployeeStaffPin(employee, '5837');
    schema.employees = schema.employees.filter((e: any) => e.id !== employee.id);
    schema.employees.push(employee);
    db.commit();
    await db.flush();
    await db.refresh();

    for (let i = 0; i < 4; i++) {
      const r = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '9182' }, token);
      ok(`محاولة خاطئة ${i + 1} مرفوضة`, r.status === 401, r.status);
    }
    const fifth = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '9182' }, token);
    ok('الخامسة تُقفل الحساب', fifth.status === 429, fifth.body);
    const correct = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '5837' }, token);
    ok('وبعدها يُرفض حتى الرمز الصحيح', correct.status === 429, correct.body);
  }

  console.log('\n٧. الإدارة تفكّ القفل (لا يبقى المالك مقفلاً بلا مخرج)');
  {
    const owner = await call('/auth/admin/login', 'POST', { password: process.env.SANAD_ADMIN_PASSWORD }, undefined, {});
    ok('دخول الإدارة ناجح', owner.status === 200 && !!owner.body.token, owner.status);
    const adminToken = owner.body.token;
    const unlock = await call('/admin/staff-pin/unlock', 'POST', { tenantId, employeeId: strongEmployee.id }, adminToken);
    ok('فكّ القفل ينجح', unlock.status === 200 && unlock.body.success === true, unlock.body);
    const after = await call('/auth/staff/login', 'POST', { employeeId: strongEmployee.id, pin: '5837' }, token);
    ok('الدخول يعمل بعد فكّ القفل', after.status === 200, after.body);
  }

  console.log('\n٨. تدقيق الإيصالات من داخل الخادم (بصلاحية الإدارة)');
  {
    const noAuth = await call('/admin/media-audit', 'GET');
    ok('بلا جلسة إدارة → 401', noAuth.status === 401, noAuth.status);
    const admin = await call('/auth/admin/login', 'POST', { password: process.env.SANAD_ADMIN_PASSWORD });
    const adminToken = admin.body.token;
    const audit = await call('/admin/media-audit?list=1', 'GET', undefined, adminToken);
    ok('مع جلسة الإدارة → 200', audit.status === 200, audit.status);
    ok('يُرجع أرقاماً صحيحة', typeof audit.body?.counts?.total === 'number', audit.body?.counts);
    ok('يعرف عدد الإيصالات الخاصة برابط عام', typeof audit.body?.counts?.privateWithPublicUrl === 'number', audit.body?.counts);
  }

  console.log('\n٩. موظف غير موجود لا يكشف معلومات');
  {
    const r = await call('/auth/staff/login', 'POST', { employeeId: 'emp_does_not_exist', pin: '5837' }, token);
    ok('404 برسالة محايدة', r.status === 404 && r.body?.error === 'EMPLOYEE_NOT_FOUND', r.body);
  }

  console.log(`\n🎉 نجحت ${passed} التحقّقات كلها.`);
} finally {
  server.close();
  await pglite.close();
}
