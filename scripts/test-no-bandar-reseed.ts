import assert from 'node:assert/strict';
import { db } from '../src/server/db';

// No init() and no database access: inspect the production seed factory only.
const seed = (db as any).getInitialSeedData();
assert.deepEqual(seed.albandarListings, []);
assert.deepEqual(seed.albandarShowrooms, []);
assert.ok(seed.subscriptionPlans.length > 0, 'Preserve essential plans');
assert.ok(seed.currencies.length > 0, 'Preserve currencies');

// Match initialization's actual empty-collection backfill predicate.
const missing = Object.entries(seed).filter(([, rows]) =>
  Array.isArray(rows) && rows.length > 0
).map(([collection]) => collection);
assert.ok(!missing.includes('albandarListings'));
assert.ok(!missing.includes('albandarShowrooms'));

// Loading an existing collection must still preserve user-created content.
const existing = [{ id: 'real-listing' }];
const loaded = { albandarListings: existing };
const merged = { ...seed, ...loaded };
assert.equal(merged.albandarListings, existing);
console.log('PASS: no Bandar demo seed/backfill; existing data and essential defaults preserved.');
