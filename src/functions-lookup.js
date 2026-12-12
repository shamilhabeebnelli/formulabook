import { def, argNum, rangeValues } from './functions.js';
import {
  number, text, error, isError, isRange, isArray, isNumber, isText, isBlank,
  scalar, compare, toNumber, sameValue,
} from './values.js';

function rangeOf(v) {
  if (isRange(v) || isArray(v)) return v;
  return null;
}

function cellAt(range, row, col) {
  const rows = range.values;
  if (row < 0 || row >= rows.length) return error('#REF!');
  const r = rows[row];
  if (col < 0 || col >= r.length) return error('#REF!');
  return r[col];
}

function lookupValue(v) {
  return isRange(v) ? scalar(v) : v;
}

function matchesAt(hay, needle) {
  if (isError(hay) || isError(needle)) return false;
  if (isBlank(hay) && isBlank(needle)) return true;
  if (isNumber(needle) && isNumber(hay)) return hay.v === needle.v;
  if (isText(needle)) {
    if (isText(hay)) return hay.v.toLowerCase() === needle.v.toLowerCase();
    const asNum = toNumber(hay);
    if (!isError(asNum)) {
      const n = toNumber(needle);
      if (!isError(n)) return n.v === asNum.v;
    }
    return false;
  }
  if (isText(hay) && isNumber(needle)) {
    const n = toNumber(hay);
    if (!isError(n)) return n.v === needle.v;
  }
  return sameValue(hay, needle);
}

function compareForLookup(a, b) {
  const c = compare(a, b);
  return isError(c) ? 0 : c.v;
}

def('MATCH', 2, 3, (args) => {
  const needle = lookupValue(args[0]);
  if (isError(needle)) return needle;
  const table = rangeOf(args[1]);
  if (!table) return error('#N/A');
  const mode = args.length > 2 ? argNum(args, 2) : number(1);
  if (isError(mode)) return mode;
  const flat = [];
  for (const row of table.values) for (const v of row) flat.push(v);
  if (mode.v === 0) {
    for (let i = 0; i < flat.length; i++) {
      if (matchesAt(flat[i], needle)) return number(i + 1);
    }
    return error('#N/A');
  }
  let best = -1;
  for (let i = 0; i < flat.length; i++) {
    const c = compareForLookup(flat[i], needle);
    if (mode.v > 0 ? c <= 0 : c >= 0) best = i;
    else break;
  }
  if (best === -1) return error('#N/A');
  return number(best + 1);
});

def('VLOOKUP', 3, 4, (args) => {
  const needle = lookupValue(args[0]);
  if (isError(needle)) return needle;
  const table = rangeOf(args[1]);
  if (!table) return error('#VALUE!');
  const colNum = argNum(args, 2);
  if (isError(colNum)) return colNum;
  const col = Math.trunc(colNum.v);
  if (col < 1) return error('#VALUE!');
  if (col > table.cols) return error('#REF!');
  const approximate = args.length > 3 ? args[3].t === 'b' ? args[3].v : true : true;
  let found = -1;
  for (let r = 0; r < table.rows; r++) {
    const v = cellAt(table, r, 0);
    if (approximate) {
      const c = compareForLookup(v, needle);
      if (c <= 0) found = r;
      else break;
    } else if (matchesAt(v, needle)) {
      found = r;
      break;
    }
  }
  if (found === -1) return error('#N/A');
  return cellAt(table, found, col - 1);
});

def('HLOOKUP', 3, 4, (args) => {
  const needle = lookupValue(args[0]);
  if (isError(needle)) return needle;
  const table = rangeOf(args[1]);
  if (!table) return error('#VALUE!');
  const rowNum = argNum(args, 2);
  if (isError(rowNum)) return rowNum;
  const row = Math.trunc(rowNum.v);
  if (row < 1) return error('#VALUE!');
  if (row > table.rows) return error('#REF!');
  const approximate = args.length > 3 ? args[3].t === 'b' ? args[3].v : true : true;
  let found = -1;
  for (let c = 0; c < table.cols; c++) {
    const v = cellAt(table, 0, c);
    if (approximate) {
      const cmp = compareForLookup(v, needle);
      if (cmp <= 0) found = c;
      else break;
    } else if (matchesAt(v, needle)) {
      found = c;
      break;
    }
  }
  if (found === -1) return error('#N/A');
  return cellAt(table, row - 1, found);
});

def('INDEX', 2, 3, (args) => {
  const table = rangeOf(args[0]);
  if (!table) return error('#VALUE!');
  const rowNum = argNum(args, 1);
  if (isError(rowNum)) return rowNum;
  const row = Math.trunc(rowNum.v);
  const col = args.length > 2 ? Math.trunc(argNum(args, 2).v) : table.cols === 1 ? 1 : 1;
  if (isError(col)) return col;
  if (row === 0 && col === 0) return { t: 'a', values: table.values, rows: table.rows, cols: table.cols };
  if (row === 0) {
    const out = [];
    for (let r = 0; r < table.rows; r++) out.push([cellAt(table, r, col - 1)]);
    return { t: 'a', values: out, rows: out.length, cols: 1 };
  }
  if (col === 0) {
    const out = [table.values[row - 1] || []];
    return { t: 'a', values: out, rows: 1, cols: out[0].length };
  }
  if (row < 1 || col < 1) return error('#VALUE!');
  return cellAt(table, row - 1, col - 1);
});

def('LOOKUP', 2, 3, (args) => {
  const needle = lookupValue(args[0]);
  if (isError(needle)) return needle;
  const table = rangeOf(args[1]);
  if (!table) return error('#N/A');
  const flat = [];
  for (const row of table.values) for (const v of row) flat.push(v);
  let best = -1;
  for (let i = 0; i < flat.length; i++) {
    const c = compareForLookup(flat[i], needle);
    if (c <= 0) best = i;
    else break;
  }
  if (best === -1) return error('#N/A');
  if (args.length === 3) {
    const result = rangeOf(args[2]);
    if (!result) return error('#N/A');
    const out = [];
    for (const row of result.values) for (const v of row) out.push(v);
    if (best >= out.length) return error('#N/A');
    return out[best];
  }
  if (table.cols < 2) return error('#N/A');
  return cellAt(table, best, table.cols - 1);
});

def('ROW', 0, 1, (args, ctx) => {
  if (args.length === 0) return number(ctx.row + 1);
  const r = args[0];
  if (!isRange(r)) return error('#VALUE!');
  return number(r.r1 + 1);
});

def('COLUMN', 0, 1, (args, ctx) => {
  if (args.length === 0) return number(ctx.col + 1);
  const r = args[0];
  if (!isRange(r)) return error('#VALUE!');
  return number(r.c1 + 1);
});

def('ROWS', 1, 1, (args) => {
  const r = rangeOf(args[0]);
  if (!r) return number(1);
  return number(r.rows);
});

def('COLUMNS', 1, 1, (args) => {
  const r = rangeOf(args[0]);
  if (!r) return number(1);
  return number(r.cols);
});
