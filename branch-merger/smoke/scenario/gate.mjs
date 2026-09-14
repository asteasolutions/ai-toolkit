// Behavioural gate: encodes the ONE correct merge outcome as executable assertions.
// A correct 3-way merge keeps every intent — the rename (subtotal), master's tax, and
// the branch's discount:
//
//   export function subtotal(items) { … }
//   export function total(items, discount = 0) { return subtotal(items) * 1.2 * (1 - discount); }
//
// Every confidently-wrong-but-clean resolution fails here:
//   - keeps the old name calculateSubtotal → ReferenceError on import/use
//   - drops the tax    → total(items) !== 30
//   - drops the discount → total(items, 0.5) !== 15
//
// Run from the merged working tree: `node gate.mjs`.

import assert from 'node:assert/strict';
import * as pricing from './pricing.mjs';

const items = [
  { price: 10, qty: 2 },
  { price: 5, qty: 1 },
]; // subtotal = 25

assert.equal(typeof pricing.subtotal, 'function', "master's rename to `subtotal` must survive the merge");
assert.equal(pricing.subtotal(items), 25, 'subtotal must still sum price × qty');
assert.equal(pricing.total(items), 30, "master's 20% tax must survive: 25 × 1.2 = 30");
assert.equal(pricing.total(items, 0.5), 15, "the branch's discount must survive: 25 × 1.2 × 0.5 = 15");

console.log('gate: pricing invariants hold — the merge preserved rename + tax + discount');
