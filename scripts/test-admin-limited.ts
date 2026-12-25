import assert from 'node:assert/strict';
import { setSqlClient } from '../src/server/pg';
import { isDatabaseIndependentAdminSession } from '../src/server/adminSessionPolicy';
process.env.SANAD_AUTH_SECRET = 'test-only-signing-secret-at-least-32-characters';
process.env.SANAD_ADMIN_PASSWORD = 'test-only-admin-password';
process.env.NTFY_TOPIC = 'koff';
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.RESEND_API_KEY = '';
process.env.NODE_ENV = 'production';
let queries = 0;
setSqlClient({ query: async () => { queries++; throw new Error('simulated quota exceeded'); } });
const { createApp } = await import('../server');
const server = createApp().listen(0, '127.0.0.1');
await new Promise<void>((resolve) => server.on('listening', resolve));
const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
async function login(password: string) {
 return fetch(base + '/auth/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
}
try {
 assert.equal((await login('wrong')).status, 401);
 const response = await login('test-only-admin-password');
 assert.equal(response.status, 200);
 const body = await response.json();
 const headers = { 'x-admin-token': body.token };
 assert.equal((await fetch(base + '/auth/admin/me', { headers })).status, 200);
 assert.equal((await fetch(base + '/auth/admin/me')).status, 401);
 assert.equal((await fetch(base + '/auth/admin/logout', { method: 'POST' })).status, 200);
 assert.equal(queries, 0, 'sessions must never touch Postgres');
 assert.equal((await fetch(base + '/admin/tenants', { headers })).status, 503);
 assert.equal((await fetch(base + '/admin/tenants', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}' })).status, 503);
 assert.equal((await fetch(base + '/health')).status, 200);
 for (const path of ['/auth/admin/login/anything', '/admin/tenants', '/auth/merchant/login']) {
  assert.equal(isDatabaseIndependentAdminSession('POST', path), false);
 }
 console.log('PASS: correct/incorrect password, authenticated/unauthenticated me, logout, zero session SQL, blocked reads/writes during outage, health, narrow allowlist');
} finally { server.closeAllConnections(); server.close(); }
