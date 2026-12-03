/**
 * تدقيق تشغيلي (قراءة فقط) على القاعدة الحقيقية:
 * هل بقي أي إيصال دفع «خاص» له رابط عام في Vercel Blob؟
 *
 * لا يحذف ولا يعدّل شيئاً: يطبع تقريراً فقط، فالتنظيف التلقائي يقع في
 * `revokeLegacyPrivateBlobUrls` عند أول طلب يلمس الإعلام.
 *
 * التشغيل:
 *   DATABASE_URL="postgres://…" npx tsx scripts/media-revoke-audit.ts
 *   # أو بلا DATABASE_URL فيقرأ .env.local
 */
import { config } from 'dotenv';
config({ path: '.env.local' });
config({ path: '.env' });

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
if (!url || !/^postgres(ql)?:\/\//.test(url)) {
  console.error('❌ لا يوجد DATABASE_URL صالح. مرّر عنوان قاعدة الإنتاج:');
  console.error('   DATABASE_URL="postgres://user:pass@host/db?sslmode=require" npx tsx scripts/media-revoke-audit.ts');
  process.exit(2);
}

const { query } = await import('../src/server/pg.ts');

const summary = await query(
  `SELECT
     COUNT(*)::int AS total,
     COUNT(*) FILTER (WHERE is_private)::int AS private_total,
     COUNT(*) FILTER (WHERE is_private AND url IS NOT NULL AND url <> '')::int AS private_with_public_url,
     COUNT(*) FILTER (WHERE is_private AND (url IS NULL OR url = ''))::int AS private_clean,
     COUNT(*) FILTER (WHERE NOT is_private AND url IS NOT NULL)::int AS public_with_url
   FROM sanad_media`,
);

const row: any = summary.rows[0] || {};
const dangerous = Number(row.private_with_public_url || 0);

console.log('\n=== تدقيق إيصالات الدفع (sanad_media) ===');
console.log(`  إجمالي الملفات:                 ${row.total ?? 0}`);
console.log(`  إيصالات خاصة:                   ${row.private_total ?? 0}`);
console.log(`  ✅ خاصة نظيفة (بلا رابط عام):   ${row.private_clean ?? 0}`);
console.log(`  🔴 خاصة ما زال لها رابط عام:    ${dangerous}`);
console.log(`  (ملفات عامة لها رابط:           ${row.public_with_url ?? 0})`);

if (dangerous > 0) {
  const rows = await query(
    `SELECT id, kind, mime, bytes, substr(url, 1, 60) AS url_head
       FROM sanad_media
      WHERE is_private AND url IS NOT NULL AND url <> ''
      ORDER BY id
      LIMIT 20`,
  );
  console.log('\nأول 20 صفاً يحتاج إبطالاً:');
  for (const r of rows.rows as any[]) {
    console.log(`  - ${r.id} · ${r.kind}/${r.mime} · ${r.bytes}B · ${r.url_head}…`);
  }
  console.log('\n⚠️ هذي الملفات تُبطل تلقائياً عند أول طلب يمسّ الإعلام (revokeLegacyPrivateBlobUrls).');
  console.log('   أعِد تشغيل هذا التدقيق بعد نشر الإصلاح وأول زيارة للموقع لتتأكد أنها صفر.');
  process.exit(1);
}

console.log('\n✅ لا يوجد أي إيصال خاص برابط عام. الإصلاح مُطبَّق على القاعدة الحقيقية.');
