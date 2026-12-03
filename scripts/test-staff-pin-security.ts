import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  createStaffPinHash,
  verifyStaffPinHash,
  verifyAndMigrateEmployeePin,
  normalizeStaffPin,
  consumeStaffPinAttempt,
  clearStaffPinAttempts,
} from '../src/server/staffPinSecurity.ts';

const pin = '5837';
const hash = createStaffPinHash(pin);
assert.ok(hash, 'a non-obvious PIN should be accepted');
assert.notEqual(hash, createStaffPinHash(pin), 'each PIN hash must use a fresh salt');
assert.equal(verifyStaffPinHash(pin, hash), true, 'correct PIN should verify');
assert.equal(verifyStaffPinHash('5838', hash), false, 'incorrect PIN should not verify');
assert.equal(normalizeStaffPin('1234'), null, 'common PIN must be rejected for new assignments');
assert.equal(normalizeStaffPin('0000'), null, 'zero PIN must be rejected for new assignments');
assert.equal(normalizeStaffPin('1111'), null, 'repeated PIN must be rejected');
assert.equal(normalizeStaffPin('12345'), null, 'sequential PIN of any supported length must be rejected');
assert.equal(normalizeStaffPin('12a4'), null, 'non-numeric PIN must be rejected');

const legacy: { pin?: string; pinHash?: string; pinVersion?: number; pinUpdatedAt?: string } = { pin: '1234' };
assert.equal(verifyAndMigrateEmployeePin(legacy, '1234'), true, 'legacy weak PIN must remain usable for one-time migration');
assert.equal(legacy.pin, undefined, 'legacy plaintext PIN must be removed after migration');
assert.ok(legacy.pinHash, 'legacy PIN should be converted to a hash');
assert.equal(verifyStaffPinHash('1234', legacy.pinHash), true, 'migrated legacy PIN should continue to work');
assert.equal(verifyAndMigrateEmployeePin(legacy, '9999'), false, 'wrong PIN must fail');

delete process.env.DATABASE_URL;
const tenantId = 'pin-test-' + randomBytes(8).toString('hex');
const employeeId = 'employee-' + randomBytes(8).toString('hex');
for (let i = 0; i < 4; i++) {
  const attempt = await consumeStaffPinAttempt(tenantId, employeeId);
  assert.equal(attempt.allowed, true, 'first four attempts should be admitted');
}
const locked = await consumeStaffPinAttempt(tenantId, employeeId);
assert.equal(locked.allowed, false, 'fifth attempt should trigger a temporary lock');
assert.ok(locked.retryAfterSeconds > 0, 'lock response should include a retry delay');
await clearStaffPinAttempts(tenantId, employeeId);
assert.equal((await consumeStaffPinAttempt(tenantId, employeeId)).allowed, true, 'successful login reset should clear the lock counter');
await clearStaffPinAttempts(tenantId, employeeId);

console.log('PASS: scrypt hashing, salt uniqueness, weak PIN rejection, legacy migration, and attempt lockout');
