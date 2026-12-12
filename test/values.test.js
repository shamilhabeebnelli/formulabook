import test from 'node:test';
import assert from 'node:assert/strict';
import {
  number, text, bool, blank, error, isError, isNumber, isText, isBool, isBlank,
  parseLiteral, toNumber, toText, toBool, compare, sameValue, display, formatNumber,
  scalar, ERROR_CODES,
} from '../src/values.js';

test('parses literals the way a sheet does', () => {
  assert.equal(parseLiteral('42').t, 'n');
  assert.equal(parseLiteral('42').v, 42);
  assert.equal(parseLiteral('-3.5').v, -3.5);
  assert.equal(parseLiteral('25%').v, 0.25);
  assert.equal(parseLiteral('TRUE').v, true);
  assert.equal(parseLiteral('false').v, false);
  assert.equal(parseLiteral('hello').t, 's');
  assert.equal(parseLiteral('').t, 'z');
  assert.equal(parseLiteral('#N/A').t, 'e');
});

test('coerces to numbers', () => {
  assert.equal(toNumber(text('12')).v, 12);
  assert.equal(toNumber(bool(true)).v, 1);
  assert.equal(toNumber(blank()).v, 0);
  assert.equal(toNumber(text(' 7 ')).v, 7);
  assert.equal(toNumber(text('10%')).v, 0.1);
  assert.equal(toNumber(text('abc')).v, '#VALUE!');
});

test('coerces to text', () => {
  assert.equal(toText(number(1.5)).v, '1.5');
  assert.equal(toText(number(1000000)).v, '1000000');
  assert.equal(toText(bool(false)).v, 'FALSE');
  assert.equal(toText(blank()).v, '');
  assert.equal(toText(error('#REF!')).v, '#REF!');
});

test('coerces to booleans', () => {
  assert.equal(toBool(number(0)).v, false);
  assert.equal(toBool(number(-1)).v, true);
  assert.equal(toBool(text('TRUE')).v, true);
  assert.equal(toBool(text('nope')).v, '#VALUE!');
  assert.equal(toBool(blank()).v, false);
});

test('orders mixed types like a spreadsheet', () => {
  assert.ok(compare(number(1), text('a')).v < 0);
  assert.ok(compare(text('a'), bool(false)).v < 0);
  assert.ok(compare(bool(false), bool(true)).v < 0);
  assert.ok(compare(text('abc'), text('ABD')).v < 0);
  assert.equal(compare(number(2), number(2)).v, 0);
});

test('blank cells compare as their neighbours type', () => {
  assert.equal(compare(blank(), number(0)).v, 0);
  assert.equal(compare(blank(), text('')).v, 0);
  assert.equal(compare(blank(), bool(false)).v, 0);
});

test('errors survive comparison', () => {
  const r = compare(error('#DIV/0!'), number(1));
  assert.equal(r.t, 'e');
  assert.equal(r.v, '#DIV/0!');
});

test('sameValue is type strict', () => {
  assert.equal(sameValue(number(1), number(1)), true);
  assert.equal(sameValue(number(1), text('1')), false);
  assert.equal(sameValue(text('a'), text('A')), true);
  assert.equal(sameValue(blank(), blank()), true);
  assert.equal(sameValue(error('#N/A'), error('#N/A')), false);
});

test('formats numbers without float noise', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0.3');
  assert.equal(formatNumber(1 / 3), '0.333333333333333');
  assert.equal(formatNumber(-0.5), '-0.5');
  assert.equal(formatNumber(12), '12');
  assert.equal(formatNumber(1e20), '1e+20');
});

test('display renders every value kind', () => {
  assert.equal(display(number(3)), '3');
  assert.equal(display(text('x')), 'x');
  assert.equal(display(bool(true)), 'TRUE');
  assert.equal(display(blank()), '');
  assert.equal(display(error('#NUM!')), '#NUM!');
  assert.equal(display({ t: 'r', rows: 1, cols: 1, values: [[number(5)]] }), '5');
});

test('scalar rejects multi cell ranges', () => {
  assert.equal(scalar({ t: 'r', rows: 1, cols: 1, values: [[number(5)]] }).v, 5);
  assert.equal(scalar({ t: 'r', rows: 2, cols: 1, values: [[number(5)], [number(6)]] }).v, '#VALUE!');
});

test('every error code is recognised', () => {
  for (const code of ERROR_CODES) {
    assert.equal(isError(error(code)), true);
    assert.equal(error(code).v, code);
  }
  assert.equal(error('#NOPE').v, '#ERROR!');
  assert.equal(isNumber(number(1)), true);
  assert.equal(isText(text('a')), true);
  assert.equal(isBool(bool(true)), true);
  assert.equal(isBlank(blank()), true);
});
