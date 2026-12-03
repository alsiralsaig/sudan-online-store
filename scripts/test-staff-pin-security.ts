import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  createStaffPinHash,
  verifyStaffPinHash,
  verifyAndMigrateEmployeePin,
  normalizeStaffPin,
  consumeStaffPinAttempt,
  clearStaffPinAttempts,
  peekStaffPinLock,
  registerStaffPinFailure,
  pinAttemptScope,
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


/* ------------------------------------------------------------------ */
/* (١) المحاولة الصحيحة لا تستهلك العدّاد                              */
/* ------------------------------------------------------------------ */
{
  const t = 'peek-test-' + randomBytes(8).toString('hex');
  const e = 'emp-' + randomBytes(8).toString('hex');
  for (let i = 0; i < 20; i++) {
    assert.equal((await peekStaffPinLock(t, e)).allowed, true, 'peeking must never consume an attempt');
  }
  assert.equal((await peekStaffPinLock(t, e)).retryAfterSeconds, 0, 'no lock should be pending after peeks only');
}

/* ------------------------------------------------------------------ */
/* (٢) القفل يُستهلك عند الفشل فقط، والخمسة تُقفل                       */
/* ------------------------------------------------------------------ */
{
  const t = 'fail-test-' + randomBytes(8).toString('hex');
  const e = 'emp-' + randomBytes(8).toString('hex');
  for (let i = 0; i < 4; i++) {
    const r = await registerStaffPinFailure(t, e);
    assert.equal(r.locked, false, 'the first four failures must not lock the account');
  }
  const fifth = await registerStaffPinFailure(t, e);
  assert.equal(fifth.locked, true, 'the fifth failure must lock the account');
  assert.ok(fifth.retryAfterSeconds > 0, 'a locked account must report a retry delay');
  assert.equal((await peekStaffPinLock(t, e)).allowed, false, 'a locked account must be blocked before verification');
}

/* ------------------------------------------------------------------ */
/* (٣) عزل الأجهزة: جهاز آخر لا يُقفل بسبب محاولات جهاز أول             */
/* ------------------------------------------------------------------ */
{
  const t = 'scope-test-' + randomBytes(8).toString('hex');
  const e = 'emp-' + randomBytes(8).toString('hex');
  const cashier = pinAttemptScope('10.1.1.1');
  const owner = pinAttemptScope('10.2.2.2');
  assert.notEqual(cashier, owner, 'different devices must produce different scopes');
  assert.equal(pinAttemptScope(''), pinAttemptScope(null), 'missing IP must map to a stable scope');
  for (let i = 0; i < 5; i++) await registerStaffPinFailure(t, e, cashier);
  assert.equal((await peekStaffPinLock(t, e, cashier)).allowed, false, 'the offending device must be locked');
  assert.equal((await peekStaffPinLock(t, e, owner)).allowed, true, 'another device must stay usable (no internal DoS)');
  await clearStaffPinAttempts(t, e, cashier);
}

/* ------------------------------------------------------------------ */
/* (٤) الرمز القديم الضعيف: يُقبل مرة واحدة ثم يُطلب تغييره             */
/* ------------------------------------------------------------------ */
{
  const weakLegacy: any = { id: 'emp-weak', tenantId: 't1', name: 'كاشير', role: 'cashier', pin: '0000', isActive: true };
  assert.equal(normalizeStaffPin(weakLegacy.pin), null, 'legacy weak PIN must be flagged as weak');
  const strongLegacy: any = { id: 'emp-strong', tenantId: 't1', name: 'مالك', role: 'owner', pin: '5837', isActive: true };
  assert.equal(normalizeStaffPin(strongLegacy.pin), '5837', 'a non-obvious legacy PIN must not be flagged');
}

console.log('PASS: peeking never locks, failures lock on the fifth attempt, per-device scope holds, and weak legacy PINs are detected');

console.log('PASS: scrypt hashing, salt uniqueness, weak PIN rejection, legacy migration, and attempt lockout');
