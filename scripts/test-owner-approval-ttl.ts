/**
 * صلاحية تصريح المالك: ١٥ دقيقة قبل الموافقة، ١٠ دقائق بعدها، وأحادي الاستخدام.
 * يُشغَّل داخل CI: `npm run test:owner-approval`.
 */
import { db } from '../src/server/db.ts';
import {
  createApprovalRequest, approve, consumeApproval, listPending,
} from '../src/server/ownerApproval.ts';

const results: { name: string; pass: boolean; detail?: string }[] = [];
function ok(name: string, pass: boolean, detail?: any) {
  results.push({ name, pass, detail: detail === undefined ? '' : JSON.stringify(detail) });
  console.log(`  ${pass ? '✅' : '❌'} ${name}${pass ? '' : ` — ${JSON.stringify(detail)}`}`);
}

// لا نحتاج إنشاء متجر فعلياً: التصاريح تُقرأ من مصفوفة ownerApprovals وحدها،
// والاستعلامات تفلتر بـ tenantId. (db.createTenant غير موجود في هذه الطبقة.)
const TENANT = 'tn_ttl_test';

function makeReq(name = 'موظف الاختبار') {
  return createApprovalRequest({
    tenantId: TENANT,
    requestedBy: 'المالك',
    requestedById: 'emp_owner',
    employeeName: name,
    employeeRole: 'owner',
    permissions: ['staff.manage'],
    reason: 'اختبار صلاحية التصريح',
  });
}

const expected = (name = 'موظف الاختبار') => ({
  requestedById: 'emp_owner',
  employeeName: name,
  employeeRole: 'owner',
  permissions: ['staff.manage'],
});

console.log('\n١. مدة الطلب = ١٥ دقيقة');
{
  const rec = makeReq('أحمد');
  const mins = (new Date(rec.expiresAt).getTime() - new Date(rec.createdAt).getTime()) / 60000;
  ok('الطلب صالح ١٥ دقيقة', Math.round(mins) === 15, mins);
}

console.log('\n٢. المنتظر لا يُستهلك قبل الموافقة');
{
  const rec = makeReq('بدر');
  const res = consumeApproval(TENANT, rec.id, expected('بدر'));
  ok('مرفوض قبل الموافقة', !res.ok, res.error);
  ok('يبقى في قائمة المنتظر', listPending(TENANT).some((r) => r.id === rec.id));
}

console.log('\n٣. بعد الموافقة: نافذة ١٠ دقائق لا ساعة');
{
  const rec = makeReq('حسن');
  const approved = approve(TENANT, rec.id, 'المالك');
  ok('الموافقة تنجح', !!approved);
  // نُقدّم وقت الموافقة ١١ دقيقة للخلف ⇒ يجب أن يُعدّ منتهياً
  const rows = (db.getSchema() as any).ownerApprovals as any[];
  const row = rows.find((r) => r.id === rec.id);
  row.approvedAt = new Date(Date.now() - 11 * 60000).toISOString();
  const res = consumeApproval(TENANT, rec.id, expected('حسن'));
  ok('منتهٍ بعد ١٠ دقائق من الموافقة', !res.ok, res.error);
}

console.log('\n٤. التصريح أحادي الاستخدام');
{
  const rec = makeReq('سارة');
  approve(TENANT, rec.id, 'المالك');
  const first = consumeApproval(TENANT, rec.id, expected('سارة'));
  ok('الاستخدام الأول ينجح', first.ok, first.error);
  const second = consumeApproval(TENANT, rec.id, expected('سارة'));
  ok('الاستخدام الثاني مرفوض', !second.ok, second.error);
  const third = consumeApproval(TENANT, rec.id, expected('سارة'));
  ok('والمحاولة الثالثة أيضاً', !third.ok, third.error);
}

console.log('\n٥. طلب منتهٍ لا يمكن الموافقة عليه');
{
  const rec = makeReq('ليلى');
  const rows = (db.getSchema() as any).ownerApprovals as any[];
  const row = rows.find((r) => r.id === rec.id);
  row.expiresAt = new Date(Date.now() - 1000).toISOString();
  ok('الموافقة على منتهٍ تُرفض', approve(TENANT, rec.id, 'المالك') === null);
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${failed.length === 0 ? '🎉' : '⚠️'} نجحت ${results.length - failed.length} من ${results.length} التحقّقات.`);
if (failed.length) process.exit(1);
