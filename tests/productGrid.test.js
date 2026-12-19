import test from 'node:test';
import assert from 'node:assert/strict';
import { getProductGridColumns } from '../utils/productGrid.js';

test('product grid keeps cards readable as the available width changes', () => {
  assert.equal(getProductGridColumns(290), 2);
  assert.equal(getProductGridColumns(512), 3);
  assert.equal(getProductGridColumns(768), 5);
  assert.equal(getProductGridColumns(1200), 6);
});

test('product grid falls back to two columns for an unmeasured width', () => {
  assert.equal(getProductGridColumns(0), 2);
  assert.equal(getProductGridColumns(Number.NaN), 2);
});
