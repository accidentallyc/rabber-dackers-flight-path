import test from 'node:test';
import assert from 'node:assert/strict';
import { split, addTip } from './bill.js';

test('everyone pays the same', () => {
  assert.deepEqual(split(9000, 3), [3000, 3000, 3000]);
});

test('the first people pay the leftover cents', () => {
  assert.deepEqual(split(10000, 3), [3334, 3333, 3333]);
});

test('the tip is rounded to a whole cent', () => {
  assert.equal(addTip(1999, 15), 2299);
});
