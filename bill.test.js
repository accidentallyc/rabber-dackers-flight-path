import test from 'node:test';
import assert from 'node:assert/strict';
import { split } from './bill.js';

test('everyone pays the same', () => {
  assert.deepEqual(split(90, 3), [30, 30, 30]);
});
