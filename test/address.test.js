import test from 'node:test';
import assert from 'node:assert/strict';
import {
  colToIndex, indexToCol, parseCellRef, cellKey, rangeKey, parseKey,
  normalizeBox, inBox, formatRef, formatRange, isRangeKey,
} from '../src/address.js';

test('converts column letters both ways', () => {
  assert.equal(colToIndex('A'), 0);
  assert.equal(colToIndex('Z'), 25);
  assert.equal(colToIndex('AA'), 26);
  assert.equal(colToIndex('AZ'), 51);
  assert.equal(colToIndex('BA'), 52);
  assert.equal(indexToCol(0), 'A');
  assert.equal(indexToCol(25), 'Z');
  assert.equal(indexToCol(26), 'AA');
  assert.equal(indexToCol(701), 'ZZ');
  assert.equal(indexToCol(702), 'AAA');
});

test('round trips every column in a range', () => {
  for (let i = 0; i < 2000; i += 7) {
    assert.equal(colToIndex(indexToCol(i)), i);
  }
});

test('parses references with absolute markers', () => {
  const plain = parseCellRef('B3');
  assert.deepEqual(plain, { col: 1, row: 2, absCol: false, absRow: false });
  const full = parseCellRef('$D$12');
  assert.deepEqual(full, { col: 3, row: 11, absCol: true, absRow: true });
  const mixed = parseCellRef('E$7');
  assert.deepEqual(mixed, { col: 4, row: 6, absCol: false, absRow: true });
});

test('rejects malformed references', () => {
  assert.equal(parseCellRef('A'), null);
  assert.equal(parseCellRef('1'), null);
  assert.equal(parseCellRef('A0'), null);
  assert.equal(parseCellRef('AAAA1'), null);
  assert.equal(parseCellRef(''), null);
});

test('builds and parses cell keys', () => {
  const key = cellKey('Sheet1', 3, 2);
  assert.equal(key, 'Sheet1!3:2');
  const parsed = parseKey(key);
  assert.equal(parsed.sheet, 'Sheet1');
  assert.equal(parsed.row, 3);
  assert.equal(parsed.col, 2);
  assert.equal(parsed.range, false);
});

test('builds and parses range keys', () => {
  const key = rangeKey('Sheet1', 0, 0, 4, 2);
  assert.equal(isRangeKey(key), true);
  assert.equal(isRangeKey(cellKey('Sheet1', 0, 0)), false);
  const parsed = parseKey(key);
  assert.equal(parsed.r2, 4);
  assert.equal(parsed.c2, 2);
  assert.equal(parsed.range, true);
});

test('normalizes boxes and tests membership', () => {
  const box = normalizeBox({ sheet: 'S', r1: 5, c1: 4, r2: 1, c2: 2 });
  assert.equal(box.r1, 1);
  assert.equal(box.r2, 5);
  assert.equal(box.c1, 2);
  assert.equal(box.c2, 4);
  assert.equal(inBox(box, 'S', 3, 3), true);
  assert.equal(inBox(box, 'S', 0, 3), false);
  assert.equal(inBox(box, 'T', 3, 3), false);
});

test('formats references back to A1 text', () => {
  assert.equal(formatRef({ col: 0, row: 0, absCol: false, absRow: false }), 'A1');
  assert.equal(formatRef({ col: 1, row: 2, absCol: true, absRow: true }), '$B$3');
  assert.equal(formatRange({ c1: 0, r1: 0, c2: 1, r2: 2, absC1: false, absR1: false, absC2: false, absR2: false }), 'A1:B3');
});
