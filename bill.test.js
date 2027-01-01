import test from 'node:test';
import assert from 'node:assert/strict';
import { split } from './bill.js';

test('everyone pays the same', () => {
  assert.deepEqual(split(9000, 3), [3000, 3000, 3000]);
});
