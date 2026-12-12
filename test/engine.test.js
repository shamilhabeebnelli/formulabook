import test from 'node:test';
import assert from 'node:assert/strict';
import { Workbook, cellName } from '../src/engine.js';
import { workbookWith } from './helpers.js';

test('calculates a chain in dependency order', () => {
  const wb = workbookWith([
    ['2', '3', '=A1+B1', '=C1*2'],
  ]);
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '5');
  assert.equal(wb.getDisplay('Sheet1', 0, 3), '10');
});

test('recalculates forward references set out of order', () => {
  const wb = new Workbook();
  wb.setA1('Sheet1', 'C1', '=B1+1');
  wb.setA1('Sheet1', 'B1', '=A1+1');
  wb.setA1('Sheet1', 'A1', '1');
  wb.recalculate({ full: true });
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '3');
});

test('only recalculates the dirty part of the graph', () => {
  const wb = workbookWith([
    ['1', '=A1+1', '=B1+1', '100', '=D1+1'],
  ]);
  wb.recalculate({ full: true });
  const stats = wb.recalculate();
  assert.equal(stats.evaluated, 0);
  wb.setA1('Sheet1', 'A1', '5');
  const after = wb.recalculate();
  assert.equal(after.evaluated, 2);
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '6');
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '7');
  assert.equal(wb.getDisplay('Sheet1', 0, 4), '101');
});

test('a cell inside a range marks the range dependents dirty', () => {
  const wb = workbookWith([
    ['1', '2', '3'],
    ['=SUM(A1:C1)'],
  ]);
  assert.equal(wb.getDisplay('Sheet1', 1, 0), '6');
  wb.setA1('Sheet1', 'B1', '20');
  wb.recalculate();
  assert.equal(wb.getDisplay('Sheet1', 1, 0), '24');
});

test('editing a formula that no longer depends on a cell stops recalculating', () => {
  const wb = workbookWith([['1', '=A1*2']]);
  wb.recalculate({ full: true });
  wb.setA1('Sheet1', 'B1', '=5*5');
  wb.recalculate();
  const before = wb.recalculate().evaluated;
  wb.setA1('Sheet1', 'A1', '9');
  wb.recalculate();
  assert.equal(before, 0);
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '25');
});

test('detects a direct circular reference', () => {
  const wb = workbookWith([['=A1+1']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '#CYCLE!');
});

test('detects an indirect circular reference', () => {
  const wb = workbookWith([['=B1', '=C1', '=A1']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '#CYCLE!');
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '#CYCLE!');
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '#CYCLE!');
});

test('breaking a cycle recovers real values', () => {
  const wb = workbookWith([['=B1', '=A1']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '#CYCLE!');
  wb.setA1('Sheet1', 'B1', '4');
  wb.recalculate();
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '4');
});

test('spreads errors through dependents', () => {
  const wb = workbookWith([['1', '=A1/0', '=B1+1', '=IFERROR(B1,"caught")']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '#DIV/0!');
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '#DIV/0!');
  assert.equal(wb.getDisplay('Sheet1', 0, 3), 'caught');
});

test('unknown functions and names give #NAME?', () => {
  assert.equal(workbookWith([['=NOPE(1)']]).getDisplay('Sheet1', 0, 0), '#NAME?');
  assert.equal(workbookWith([['=nope']]).getDisplay('Sheet1', 0, 0), '#NAME?');
});

test('missing sheets give #REF!', () => {
  assert.equal(workbookWith([['=Ghost!A1']]).getDisplay('Sheet1', 0, 0), '#REF!');
});

test('broken formulas give #ERROR! without breaking the sheet', () => {
  const wb = workbookWith([['=1+', '=1+1']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '#ERROR!');
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '2');
});

test('cross sheet references work', () => {
  const wb = new Workbook();
  wb.addSheet('Costs');
  wb.setA1('Sheet1', 'A1', '10');
  wb.setA1('Costs', 'A1', '=Sheet1!A1*2');
  wb.setA1('Sheet1', 'B1', '=Costs!A1+1');
  wb.recalculate({ full: true });
  assert.equal(wb.getDisplay('Costs', 0, 0), '20');
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '21');
});

test('quoted sheet names survive spaces', () => {
  const wb = new Workbook();
  wb.addSheet('Q1 Plan');
  wb.setA1('Q1 Plan', 'A1', '7');
  wb.setA1('Sheet1', 'A1', "='Q1 Plan'!A1*3");
  wb.recalculate({ full: true });
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '21');
});

test('clearing a cell blanks it and updates dependents', () => {
  const wb = workbookWith([['3', '=A1*2']]);
  wb.clearCell('Sheet1', 0, 0);
  wb.recalculate();
  assert.equal(wb.getDisplay('Sheet1', 0, 0), '');
  assert.equal(wb.getDisplay('Sheet1', 0, 1), '0');
});

test('volatile cells recalculate every time', () => {
  const wb = new Workbook({ now: Date.UTC(2026, 11, 12) });
  wb.setA1('Sheet1', 'A1', '=TODAY()');
  wb.recalculate({ full: true });
  const first = wb.getDisplay('Sheet1', 0, 0);
  const stats = wb.recalculate();
  assert.ok(stats.evaluated >= 1);
  assert.equal(wb.getDisplay('Sheet1', 0, 0), first);
});

test('cellName formats coordinates', () => {
  assert.equal(cellName(0, 0), 'A1');
  assert.equal(cellName(9, 2), 'C10');
  assert.equal(cellName(0, 27), 'AB1');
});

test('a formula returning a range collapses to a value', () => {
  const wb = workbookWith([['1', '2', '=A1:B1']]);
  assert.equal(wb.getDisplay('Sheet1', 0, 2), '#VALUE!');
});
