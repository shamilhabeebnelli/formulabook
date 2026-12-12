import { tokenize, FormulaError } from './tokenizer.js';

const BINARY = {
  '=': 10, '<>': 10, '<': 10, '>': 10, '<=': 10, '>=': 10,
  '&': 20,
  '+': 30, '-': 30,
  '*': 40, '/': 40,
  '^': 50,
};

const RIGHT_ASSOC = new Set(['^']);

export function parse(formula) {
  let src = formula;
  if (src[0] === '=') src = src.slice(1);
  const tokens = tokenize(src);
  let pos = 0;

  function peek() {
    return tokens[pos];
  }

  function next() {
    const t = tokens[pos];
    pos++;
    return t;
  }

  function parseExpression(minPrec) {
    let left = parseUnary();
    for (;;) {
      const t = peek();
      if (t.type === 'colon') {
        if (90 < minPrec) break;
        next();
        const right = parseUnary();
        left = makeRange(left, right);
        continue;
      }
      if (t.type !== 'op') break;
      const prec = BINARY[t.value];
      if (prec === undefined || prec < minPrec) break;
      next();
      const nextMin = RIGHT_ASSOC.has(t.value) ? prec : prec + 1;
      const right = parseExpression(nextMin);
      left = { type: 'binary', op: t.value, left, right };
    }
    return left;
  }

  function parseUnary() {
    const t = peek();
    if (t.type === 'op' && (t.value === '-' || t.value === '+')) {
      next();
      const arg = parseUnary();
      return { type: 'unary', op: t.value, arg };
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let node = parsePrimary();
    for (;;) {
      const t = peek();
      if (t.type === 'op' && t.value === '%') {
        next();
        node = { type: 'percent', arg: node };
        continue;
      }
      break;
    }
    return node;
  }

  function parsePrimary() {
    const t = peek();
    if (t.type === 'num') {
      next();
      return { type: 'num', v: t.value };
    }
    if (t.type === 'str') {
      next();
      return { type: 'str', v: t.value };
    }
    if (t.type === 'bool') {
      next();
      return { type: 'bool', v: t.value };
    }
    if (t.type === 'err') {
      next();
      return { type: 'err', v: t.value };
    }
    if (t.type === 'ref') {
      next();
      return { type: 'ref', sheet: t.sheet, row: t.row, col: t.col, absRow: t.absRow, absCol: t.absCol };
    }
    if (t.type === 'name') {
      next();
      return { type: 'name', name: t.value };
    }
    if (t.type === 'func') {
      next();
      const args = parseArgs();
      return { type: 'func', name: t.value, args };
    }
    if (t.type === 'lparen') {
      next();
      const inner = parseExpression(0);
      const close = peek();
      if (close.type !== 'rparen') throw new FormulaError('expected )', close.start);
      next();
      return { type: 'group', arg: inner };
    }
    throw new FormulaError('unexpected token', t.start);
  }

  function parseArgs() {
    const open = peek();
    if (open.type !== 'lparen') throw new FormulaError('expected (', open.start);
    next();
    const args = [];
    if (peek().type === 'rparen') {
      next();
      return args;
    }
    for (;;) {
      if (peek().type === 'comma') {
        args.push({ type: 'missing' });
        next();
        continue;
      }
      if (peek().type === 'rparen') {
        args.push({ type: 'missing' });
        next();
        break;
      }
      args.push(parseExpression(0));
      const t = peek();
      if (t.type === 'comma') {
        next();
        continue;
      }
      if (t.type === 'rparen') {
        next();
        break;
      }
      throw new FormulaError('expected , or )', t.start);
    }
    return args;
  }

  const ast = parseExpression(0);
  const tail = peek();
  if (tail.type !== 'eof') throw new FormulaError('unexpected trailing input', tail.start);
  return ast;
}

function makeRange(left, right) {
  if (left.type !== 'ref' || right.type !== 'ref') {
    return { type: 'badrange' };
  }
  const sheet = left.sheet || right.sheet || null;
  if (left.sheet && right.sheet && left.sheet !== right.sheet) {
    return { type: 'badrange' };
  }
  return {
    type: 'range',
    sheet,
    r1: Math.min(left.row, right.row),
    c1: Math.min(left.col, right.col),
    r2: Math.max(left.row, right.row),
    c2: Math.max(left.col, right.col),
    absR1: left.absRow,
    absC1: left.absCol,
    absR2: right.absRow,
    absC2: right.absCol,
  };
}

export function walk(node, visit) {
  if (!node) return;
  visit(node);
  switch (node.type) {
    case 'binary':
      walk(node.left, visit);
      walk(node.right, visit);
      break;
    case 'unary':
      walk(node.arg, visit);
      break;
    case 'percent':
      walk(node.arg, visit);
      break;
    case 'group':
      walk(node.arg, visit);
      break;
    case 'func':
      for (const a of node.args) walk(a, visit);
      break;
    default:
      break;
  }
}

export function collectRefs(ast, defaultSheet) {
  const cells = [];
  const ranges = [];
  walk(ast, (node) => {
    if (node.type === 'ref') {
      cells.push({
        sheet: node.sheet || defaultSheet,
        row: node.row,
        col: node.col,
        absRow: node.absRow,
        absCol: node.absCol,
      });
    } else if (node.type === 'range') {
      ranges.push({
        sheet: node.sheet || defaultSheet,
        r1: node.r1,
        c1: node.c1,
        r2: node.r2,
        c2: node.c2,
      });
    }
  });
  return { cells, ranges };
}

export function dependsOnSheet(ast, defaultSheet) {
  const names = new Set();
  walk(ast, (node) => {
    if (node.type === 'ref') names.add(node.sheet || defaultSheet);
    if (node.type === 'range') names.add(node.sheet || defaultSheet);
  });
  return [...names];
}
