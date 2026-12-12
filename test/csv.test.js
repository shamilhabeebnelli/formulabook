import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, stringify, toGrid, fromGrid } from '../src/csv.js';
import { Workbook } from '../src/engine.js';

test('parses simple rows', () => {
  assert.deepEqual(parse('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parse('a,b'), [['a', 'b']]);
  assert.deepEqual(parse(''), []);
});

test('handles quoted fields', () => {
  assert.deepEqual(parse('"a,b",c'), [['a,b', 'c']]);
  assert.deepEqual(parse('"say ""hi""",x'), [['say "hi"', 'x']]);
  assert.deepEqual(parse('"line\nbreak",x'), [['line\nbreak', 'x']]);
});

test('handles crlf and empty fields', () => {
  assert.deepEqual(parse('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parse('a,,c'), [['a', '', 'c']]);
  assert.deepEqual(parse(',,'), [['', '', '']]);
});

test('quotes only when needed', () => {
  assert.equal(stringify([['a', 'b'], ['1', '2']]), 'a,b\n1,2');
  assert.equal(stringify([['a,b']]), '"a,b"');
  assert.equal(stringify([['say "hi"']]), '"say ""hi"""');
});

test('round trips through stringify and parse', () => {
  const rows = [['name', 'note'], ['pen', 'blue, fine'], ['book', 'says "hello"']];
  assert.deepEqual(parse(stringify(rows)), rows);
});

test('exports a sheet as a grid', () => {
  const wb = new Workbook();
  wb.setA1('Sheet1', 'A1', '1');
  wb.setA1('Sheet1', 'B2', '2');
  assert.deepEqual(toGrid(wb, 'Sheet1'), [['1', ''], ['', '2']]);
});

test('imports a grid into a sheet', () => {
  const wb = new Workbook();
  fromGrid(wb, 'Sheet1', [['1', '2'], ['=A1+B1', '']]);
  assert.equal(wb.getDisplay('Sheet1', 1, 0), '3');
  assert.deepEqual(toGrid(wb, 'Sheet1'), [['1', '2'], ['=A1+B1', '']]);
});
