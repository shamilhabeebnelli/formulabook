import test from 'node:test';
import assert from 'node:assert/strict';
import { Workbook, fromGrid, toGrid } from '../src/index.js';
import { SAMPLE_ROWS } from '../demo/sample.js';

function sampleWorkbook() {
  const wb = new Workbook({ now: Date.UTC(2026, 11, 12) });
  fromGrid(wb, 'Sheet1', SAMPLE_ROWS);
  return wb;
}

test('the demo workbook calculates without errors', () => {
  const wb = sampleWorkbook();
  assert.equal(wb.getDisplay('Sheet1', 1, 3), '42');
  assert.equal(wb.getDisplay('Sheet1', 2, 3), '88');
  assert.equal(wb.getDisplay('Sheet1', 3, 3), '36');
  assert.equal(wb.getDisplay('Sheet1', 4, 3), '7.2');
  assert.equal(wb.getDisplay('Sheet1', 1, 4), 'bulk');
  assert.equal(wb.getDisplay('Sheet1', 4, 4), 'single');
});

test('the demo totals add up', () => {
  const wb = sampleWorkbook();
  assert.equal(wb.getDisplay('Sheet1', 6, 3), '173.2');
  assert.equal(wb.getDisplay('Sheet1', 7, 3), '31.18');
  assert.equal(wb.getDisplay('Sheet1', 8, 3), '204.38');
  assert.equal(wb.getDisplay('Sheet1', 10, 3), '43.3');
  assert.equal(wb.getDisplay('Sheet1', 11, 3), '88');
  assert.equal(wb.getDisplay('Sheet1', 12, 3), '3');
});

test('the demo shows an error and a recovered error', () => {
  const wb = sampleWorkbook();
  assert.equal(wb.getDisplay('Sheet1', 14, 3), '1.2');
  assert.equal(wb.getDisplay('Sheet1', 15, 3), '#DIV/0!');
  assert.equal(wb.getDisplay('Sheet1', 16, 3), 'no division by zero');
  assert.equal(wb.getDisplay('Sheet1', 17, 3), '4 lines');
});

test('editing a demo input recalculates the chain', () => {
  const wb = sampleWorkbook();
  wb.setA1('Sheet1', 'B2', '100');
  wb.recalculate();
  assert.equal(wb.getDisplay('Sheet1', 1, 3), '350');
  assert.equal(wb.getDisplay('Sheet1', 6, 3), '481.2');
  assert.equal(wb.getDisplay('Sheet1', 8, 3), '567.82');
});

test('the demo grid round trips through the csv writer', () => {
  const wb = sampleWorkbook();
  const grid = toGrid(wb, 'Sheet1');
  assert.equal(grid[0][0], 'item');
  assert.equal(grid[1][3], '=B2*C2');
  assert.equal(grid.length, SAMPLE_ROWS.length);
});
