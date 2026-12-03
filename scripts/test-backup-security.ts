import assert from 'node:assert/strict';
import { decryptBackupPayload, encryptBackupPayload } from '../src/server/backup.ts';

const secret = 'test-backup-encryption-key-with-at-least-32-characters';
const original = Buffer.from(JSON.stringify({ tenant: 'tenant-demo', total: 1250, currency: 'SDG' }), 'utf8');
const encrypted = encryptBackupPayload(original, secret);

assert.notDeepEqual(encrypted, original, 'backup envelope must not expose plaintext');
assert.deepEqual(decryptBackupPayload(encrypted, secret), original, 'encrypted backup must round-trip');
assert.throws(() => decryptBackupPayload(encrypted, 'a-different-secret-that-is-also-long-enough'));
assert.throws(() => decryptBackupPayload(Buffer.from('not-a-backup'), secret));
assert.throws(() => encryptBackupPayload(original, 'short'));
console.log('PASS: backup encryption, authenticated decryption, wrong-key rejection and malformed-envelope rejection');
