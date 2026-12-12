import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, collectRefs, walk } from '../src/parser.js';
import { FormulaError } from '../src/tokenizer.js';

test('parses literals and groups', () => {
  assert.deepEqual(parse('=1'), { type: 'num', v: 1 });
  assert.deepEqual(parse('="a"'), { type: 'str', v: 'a' });
  assert.deepEqual(parse('=TRUE'), { type: 'bool', v: true });
  assert.equal(parse('=(1+2)').type, 'group');
});

test('applies operator precedence', () => {
  const ast = parse('=1+2*3');
  assert.equal(ast.op, '+');
  assert.equal(ast.right.op, '*');
  const power = parse('=2^3^2');
  assert.equal(power.op, '^');
  assert.equal(power.right.op, '^');
  const concat = parse('="a"&"b"="ab"');
  assert.equal(concat.op, '=');
  assert.equal(concat.left.op, '&');
});

test('unary minus binds tighter than multiply', () => {
  const ast = parse('=-2*3');
  assert.equal(ast.op, '*');
  assert.equal(ast.left.type, 'unary');
  assert.equal(ast.left.op, '-');
});

test('percent is postfix and repeats', () => {
  const ast = parse('=50%');
  assert.equal(ast.type, 'percent');
  assert.equal(ast.arg.v, 50);
  const twice = parse('=50%%');
  assert.equal(twice.type, 'percent');
  assert.equal(twice.arg.type, 'percent');
});

test('parses ranges from two references', () => {
  const ast = parse('=SUM(A1:B3)');
  const range = ast.args[0];
  assert.equal(range.type, 'range');
  assert.equal(range.r1, 0);
  assert.equal(range.r2, 2);
  assert.equal(range.c1, 0);
  assert.equal(range.c2, 1);
});

test('normalizes a reversed range', () => {
  const range = parse('=SUM(B3:A1)').args[0];
  assert.equal(range.r1, 0);
  assert.equal(range.c1, 0);
  assert.equal(range.r2, 2);
  assert.equal(range.c2, 1);
});

test('parses function calls with empty arguments', () => {
  const ast = parse('=IF(A1,,2)');
  assert.equal(ast.args.length, 3);
  assert.equal(ast.args[1].type, 'missing');
  const noArgs = parse('=TODAY()');
  assert.equal(noArgs.args.length, 0);
  const trailing = parse('=IF(A1,1,)');
  assert.equal(trailing.args[2].type, 'missing');
});

test('parses sheet qualified ranges', () => {
  const range = parse('=SUM(Sheet2!A1:A3)').args[0];
  assert.equal(range.sheet, 'Sheet2');
  assert.equal(range.r2, 2);
});

test('reports syntax errors', () => {
  assert.throws(() => parse('=1+'), FormulaError);
  assert.throws(() => parse('=SUM(1'), FormulaError);
  assert.throws(() => parse('=1 2'), FormulaError);
  assert.throws(() => parse('=)'), FormulaError);
});

test('collects references with the default sheet', () => {
  const ast = parse('=A1+SUM(B1:B3)+Sheet2!C1');
  const refs = collectRefs(ast, 'Sheet1');
  assert.equal(refs.cells.length, 2);
  assert.equal(refs.cells[0].sheet, 'Sheet1');
  assert.equal(refs.cells[1].sheet, 'Sheet2');
  assert.equal(refs.ranges.length, 1);
  assert.equal(refs.ranges[0].sheet, 'Sheet1');
});

test('walks every node', () => {
  const ast = parse('=SUM(A1:A2)*2+3');
  const types = [];
  walk(ast, (node) => types.push(node.type));
  assert.ok(types.includes('func'));
  assert.ok(types.includes('range'));
  assert.ok(types.includes('binary'));
});
