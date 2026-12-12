import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, FormulaError } from '../src/tokenizer.js';

test('tokenizes numbers in every form', () => {
  assert.equal(tokenize('1')[0].value, 1);
  assert.equal(tokenize('3.25')[0].value, 3.25);
  assert.equal(tokenize('.5')[0].value, 0.5);
  assert.equal(tokenize('1e3')[0].value, 1000);
  assert.equal(tokenize('2.5E-2')[0].value, 0.025);
  assert.equal(tokenize('1.5')[1].type, 'eof');
});

test('tokenizes strings with escaped quotes', () => {
  assert.equal(tokenize('"hello"')[0].value, 'hello');
  assert.equal(tokenize('"a""b"')[0].value, 'a"b');
  assert.equal(tokenize('""')[0].value, '');
  assert.throws(() => tokenize('"open'), FormulaError);
});

test('tokenizes cell references with absolute markers', () => {
  const t = tokenize('$A$1');
  assert.equal(t[0].type, 'ref');
  assert.equal(t[0].row, 0);
  assert.equal(t[0].col, 0);
  assert.equal(t[0].absRow, true);
  assert.equal(t[0].absCol, true);
  const mixed = tokenize('A$2');
  assert.equal(mixed[0].absCol, false);
  assert.equal(mixed[0].absRow, true);
  assert.equal(mixed[0].row, 1);
});

test('tokenizes sheet qualified references', () => {
  const plain = tokenize('Sheet2!B3');
  assert.equal(plain[0].sheet, 'Sheet2');
  assert.equal(plain[0].row, 2);
  assert.equal(plain[0].col, 1);
  const quoted = tokenize("'My Sheet'!C4");
  assert.equal(quoted[0].sheet, 'My Sheet');
  assert.equal(quoted[0].col, 2);
  const escaped = tokenize("'It''s'!A1");
  assert.equal(escaped[0].sheet, "It's");
});

test('tokenizes functions, names and booleans', () => {
  const t = tokenize('sum(A1)');
  assert.equal(t[0].type, 'func');
  assert.equal(t[0].value, 'SUM');
  assert.equal(tokenize('TRUE')[0].type, 'bool');
  assert.equal(tokenize('false')[0].value, false);
  assert.equal(tokenize('myname')[0].type, 'name');
});

test('tokenizes error literals', () => {
  assert.equal(tokenize('#DIV/0!')[0].value, '#DIV/0!');
  assert.equal(tokenize('#N/A')[0].value, '#N/A');
  assert.equal(tokenize('#REF!')[0].value, '#REF!');
});

test('tokenizes operators in priority order', () => {
  const t = tokenize('1<>2<=3>=4');
  const ops = t.filter((x) => x.type === 'op').map((x) => x.value);
  assert.deepEqual(ops, ['<>', '<=', '>=']);
});

test('rejects unexpected characters', () => {
  assert.throws(() => tokenize('1 @ 2'), FormulaError);
  assert.throws(() => tokenize('#NOPE'), FormulaError);
});
