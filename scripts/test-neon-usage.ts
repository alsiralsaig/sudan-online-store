import assert from 'node:assert/strict';
import { parseUsage, runNeonUsage } from '../src/server/neonUsage.ts';
assert.equal(parseUsage({ data_transfer_bytes: 3_999_999_999 }).warning, false);
assert.equal(parseUsage({ data_transfer_bytes: 4_000_000_000 }).warning, true);
assert.equal(parseUsage({ data_transfer_bytes: 5_000_000_000 }).percent, 100);
for (const value of [undefined, null, '4000000000', -1, NaN]) {
  assert.throws(() => parseUsage({ data_transfer_bytes: value }));
}
process.env.NEON_API_KEY = 'test-key-not-real';
process.env.NEON_PROJECT_ID = 'test-project';
process.env.DATABASE_URL = 'postgres://test:test@ep-test-pooler.example/db';
process.env.NTFY_KINDS = 'all';
let sends = 0;
let status = 200;
let host = 'ep-test.example';
let bytes = 4_000_000_000;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const target = String(url);
  if (target.startsWith('https://ntfy.sh/')) {
    sends++;
    return new Response(JSON.stringify({ id: 'test' }), { status: 200 });
  }
  assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-key-not-real');
  return new Response(JSON.stringify(target.endsWith('/endpoints')
    ? { endpoints: [{ host }] } : { project: { data_transfer_bytes: bytes } }), { status });
}) as typeof fetch;
try {
  assert.equal((await runNeonUsage({ dryRun: true })).notification, 'DRY_RUN');
  assert.equal(sends, 0);
  assert.equal((await runNeonUsage()).notification, 'SENT');
  assert.equal(sends, 1);
  bytes = 0;
  assert.equal((await runNeonUsage()).notification, 'BELOW_THRESHOLD');
  assert.equal(sends, 1);
  host = 'another-project.example';
  assert.equal((await runNeonUsage()).error, 'NEON_PROJECT_DATABASE_MISMATCH');
  status = 401;
  assert.equal((await runNeonUsage()).error, 'NEON_API_HTTP_401');
  delete process.env.NEON_API_KEY;
  assert.equal((await runNeonUsage()).error, 'NEON_USAGE_NOT_CONFIGURED');
  console.log('PASS: threshold, invalid metrics, dry run, ntfy delivery, below threshold, project mismatch, API authorization, missing configuration');
} finally { globalThis.fetch = realFetch; }
