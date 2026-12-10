import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, lineOfSight, cellCentre, cellOf, WET } from '../src/nav.js';

test('dry grid: clear line', () => {
  assert.ok(lineOfSight(createGrid(), cellCentre(5, 5), cellCentre(50, 30)));
});

test('wet cell on the line blocks it; off the line does not', () => {
  const g = createGrid();
  const a = cellCentre(5, 10), b = cellCentre(55, 10);
  g.cells[30 + 20 * g.w] = WET;
  assert.ok(lineOfSight(g, a, b));
  g.cells[30 + 10 * g.w] = WET;
  assert.ok(!lineOfSight(g, a, b));
});

test('the ignored (own) cell may be wet', () => {
  const g = createGrid();
  const a = cellCentre(5, 10), b = cellCentre(55, 10);
  const { i, j } = cellOf(a);
  g.cells[i + j * g.w] = WET;
  assert.ok(!lineOfSight(g, a, b));
  assert.ok(lineOfSight(g, a, b, i + j * g.w));
});
