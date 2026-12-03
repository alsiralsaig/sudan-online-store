import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { isDbEnabled, query } from './pg.ts';

const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

type PinEmployee = {
  pin?: string;
  pinHash?: string;
  pinVersion?: number;
  pinUpdatedAt?: string;
};

export function normalizeStaffPin(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4,6}$/.test(value)) return null;
  if (/^(\d)\1+$/.test(value)) return null;
  if (['0000', '1234', '4321', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '123456', '654321', '1122', '1212', '2580'].includes(value)) return null;
  const digits = value.split('').map(Number);
  const ascending = digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 1) % 10);
  const descending = digits.every((digit, index) => index === 0 || digit === (digits[index - 1] + 9) % 10);
  if (ascending || descending) return null;
  return value;
}

function deriveHash(pin: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(pin, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 });
  return 'scrypt$' + SCRYPT_N + '$' + SCRYPT_R + '$' + SCRYPT_P + '$' + salt.toString('base64url') + '$' + derived.toString('base64url');
}

export function createStaffPinHash(value: unknown): string | null {
  const pin = normalizeStaffPin(value);
  return pin ? deriveHash(pin) : null;
}

export function verifyStaffPinHash(value: unknown, encoded: unknown): boolean {
  const pin = typeof value === 'string' && /^\d{4,6}$/.test(value) ? value : null;
  if (!pin || typeof encoded !== 'string' || encoded.length > 512) return false;
  const parts = encoded.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  if (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P) return false;
  try {
    const salt = Buffer.from(parts[4], 'base64url');
    const expected = Buffer.from(parts[5], 'base64url');
    if (salt.length !== 16 || expected.length !== KEY_LENGTH) return false;
    const actual = scryptSync(pin, salt, KEY_LENGTH, { N: n, r, p, maxmem: 64 * 1024 * 1024 });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function setEmployeeStaffPin(employee: PinEmployee, value: unknown): boolean {
  const hash = createStaffPinHash(value);
  if (!hash) return false;
  employee.pinHash = hash;
  employee.pinVersion = 1;
  employee.pinUpdatedAt = new Date().toISOString();
  delete employee.pin;
  // رمز جديد قوي ⇒ ينتهي منع الدخول الذي فُرض بعد استخدام رمز ضعيف قديم.
  delete (employee as any).pinWasUsedOnce;
  return true;
}

function safeLegacyEqual(input: string, stored: string): boolean {
  const a = createHash('sha256').update(input, 'utf8').digest();
  const b = createHash('sha256').update(stored, 'utf8').digest();
  return timingSafeEqual(a, b);
}

/** Verifies a modern hash or lazily migrates a legacy plaintext PIN after success. */
export function verifyAndMigrateEmployeePin(employee: PinEmployee, value: unknown): boolean {
  const pin = typeof value === 'string' && /^\d{4,6}$/.test(value) ? value : null;
  if (!pin) return false;
  if (employee.pinHash) return verifyStaffPinHash(pin, employee.pinHash);
  const legacy = typeof employee.pin === 'string' ? employee.pin : '';
  if (!/^\d{4,6}$/.test(legacy) || !safeLegacyEqual(pin, legacy)) return false;
  employee.pinHash = deriveHash(pin);
  employee.pinVersion = 1;
  employee.pinUpdatedAt = new Date().toISOString();
  delete employee.pin;
  return true;
}

/**
 * يمسح كل محاولات موظف في متجر بغض النظر عن نطاق الجهاز.
 * المفتاح يُبنى الآن كالتالي: `tenant:employee:scope-hash` مع بادئة يمكن
 * البحث بها (LIKE)، فيمكن للإدارة فكّ قفل الموظف دون معرفة جهازه.
 */
export async function clearAllStaffPinAttempts(tenantId: string, employeeId: string): Promise<void> {
  const prefix = attemptPrefix(tenantId, employeeId);
  if (!isDbEnabled()) {
    for (const key of Array.from(localAttempts.keys())) {
      if (key.startsWith(prefix)) localAttempts.delete(key);
    }
    return;
  }
  await ensureAttemptTable();
  await query('DELETE FROM sanad_staff_pin_attempts WHERE attempt_key LIKE $1', [prefix + '%']);
}

const localAttempts = new Map<string, { count: number; windowStartedAt: number; lockedUntil: number }>();
let tableReady: Promise<void> | null = null;
let localCalls = 0;

/**
 * بادئة قابلة للبحث: بصمة المتجر والموظف فقط (لا تُسرّب المعرّفات كما هي).
 * يليها نطاق الجهاز، فيمكن للإدارة حذف كل نطاقات موظف واحد بـLIKE prefix%.
 */
function attemptPrefix(tenantId: string, employeeId: string): string {
  return createHash('sha256')
    .update('sanad-staff-pin-v1:' + tenantId + ':' + employeeId, 'utf8')
    .digest('hex')
    .slice(0, 32) + ':';
}

function attemptKey(tenantId: string, employeeId: string, scope = ''): string {
  return attemptPrefix(tenantId, employeeId) + createHash('sha256')
    .update(String(scope || 'default'), 'utf8')
    .digest('hex')
    .slice(0, 16);
}

/** بصمة الجهاز (IP) — تُستخدم لتقليل تعطيل زملاء العمل عن طريق تعبئة العدّاد. */
export function pinAttemptScope(ip: string | undefined | null): string {
  const raw = String(ip || '').trim();
  if (!raw) return 'unknown';
  return createHash('sha256').update('sanad-staff-ip:' + raw, 'utf8').digest('hex').slice(0, 16);
}

async function ensureAttemptTable(): Promise<void> {
  if (!tableReady) {
    tableReady = query('CREATE TABLE IF NOT EXISTS sanad_staff_pin_attempts (' +
      'attempt_key text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, ' +
      'window_started_at bigint NOT NULL, locked_until bigint NOT NULL DEFAULT 0, updated_at bigint NOT NULL)'
    ).then(() => undefined).catch((err) => {
      tableReady = null;
      throw err;
    });
  }
  await tableReady;
}

/** Atomic cross-instance attempt gate. Five attempts trigger a 15-minute lock. */
/**
 * يتحقق من قفل المحاولات **بلا استهلاك** محاولة.
 * يُستدعى قبل التحقق: المحاولة الصحيحة لا تُحسب، والخطأ وحده يستهلك العدّاد
 * (سابقاً كان كل طلب — حتى الناجح — يستهلك محاولة).
 */
export async function peekStaffPinLock(tenantId: string, employeeId: string, scope = ''): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    const current = localAttempts.get(key);
    if (current?.lockedUntil && current.lockedUntil > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((current.lockedUntil - now) / 1000) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  await ensureAttemptTable();
  const { rows } = await query('SELECT locked_until FROM sanad_staff_pin_attempts WHERE attempt_key = $1', [key]);
  const lockedUntil = Number(rows[0]?.locked_until || 0);
  if (lockedUntil > now) return { allowed: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) };
  return { allowed: true, retryAfterSeconds: 0 };
}

/** يسجّل محاولة فاشلة (بعد رمز خاطئ) ويُرجع إن كان الحساب قد أُقفل الآن. */
export async function registerStaffPinFailure(tenantId: string, employeeId: string, scope = ''): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    const current = localAttempts.get(key);
    const state = !current || now - current.windowStartedAt >= WINDOW_MS
      ? { count: 0, windowStartedAt: now, lockedUntil: 0 }
      : current;
    state.count += 1;
    if (state.count >= MAX_ATTEMPTS) state.lockedUntil = now + LOCK_MS;
    localAttempts.set(key, state);
    return state.lockedUntil > now
      ? { locked: true, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000) }
      : { locked: false, retryAfterSeconds: 0 };
  }

  await ensureAttemptTable();
  const sql = 'INSERT INTO sanad_staff_pin_attempts (attempt_key, failures, window_started_at, locked_until, updated_at) ' +
    'VALUES ($1, 1, $2, 0, $2) ON CONFLICT (attempt_key) DO UPDATE SET ' +
    'failures = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.failures ' +
    'WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN 1 ELSE sanad_staff_pin_attempts.failures + 1 END, ' +
    'window_started_at = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.window_started_at ' +
    'WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN EXCLUDED.updated_at ELSE sanad_staff_pin_attempts.window_started_at END, ' +
    'locked_until = CASE WHEN sanad_staff_pin_attempts.locked_until > EXCLUDED.updated_at THEN sanad_staff_pin_attempts.locked_until ' +
    'WHEN sanad_staff_pin_attempts.window_started_at <= EXCLUDED.updated_at - $3 THEN 0 ' +
    'WHEN sanad_staff_pin_attempts.failures + 1 >= $4 THEN EXCLUDED.updated_at + $5 ELSE 0 END, ' +
    'updated_at = EXCLUDED.updated_at RETURNING failures, locked_until';
  const { rows } = await query(sql, [key, now, WINDOW_MS, MAX_ATTEMPTS, LOCK_MS]);
  const lockedUntil = Number(rows[0]?.locked_until || 0);
  if (lockedUntil > now) return { locked: true, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) };
  return { locked: false, retryAfterSeconds: 0 };
}

/** توافق خلفي: استهلاك محاولة (يُستخدم فقط عند تسجيل فشل). */
export async function consumeStaffPinAttempt(tenantId: string, employeeId: string, scope = ''): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const lock = await peekStaffPinLock(tenantId, employeeId, scope);
  if (!lock.allowed) return lock;
  const failure = await registerStaffPinFailure(tenantId, employeeId, scope);
  return failure.locked
    ? { allowed: false, retryAfterSeconds: failure.retryAfterSeconds }
    : { allowed: true, retryAfterSeconds: 0 };
}

export async function clearStaffPinAttempts(tenantId: string, employeeId: string, scope = ''): Promise<void> {
  const key = attemptKey(tenantId, employeeId, scope);
  if (!isDbEnabled()) {
    localAttempts.delete(key);
    return;
  }
  await ensureAttemptTable();
  await query('DELETE FROM sanad_staff_pin_attempts WHERE attempt_key = $1', [key]);
  localCalls += 1;
  if (localCalls % 100 === 0) {
    await query('DELETE FROM sanad_staff_pin_attempts WHERE updated_at < $1', [Date.now() - 24 * 60 * 60 * 1000]);
  }
}
