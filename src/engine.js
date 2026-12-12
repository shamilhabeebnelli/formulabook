import { parse, collectRefs, walk } from './parser.js';
import { FormulaError } from './tokenizer.js';
import { DependencyGraph } from './graph.js';
import { cellKey, parseKey, rangeKey, indexToCol, parseCellRef } from './address.js';
import * as V from './values.js';
import { getFunction, VOLATILE } from './library.js';

const LAZY = new Set(['IF', 'IFS', 'IFERROR', 'IFNA', 'SWITCH', 'AND', 'OR', 'CHOOSE']);
const MAX_RANGE_CELLS = 200000;

export class Workbook {
  constructor(options) {
    const opts = options || {};
    this.sheets = new Map();
    this.graph = new DependencyGraph();
    this.now = opts.now === undefined ? Date.now() : opts.now;
    this.volatileCells = new Set();
    this.dirty = new Set();
    this.stats = { evaluated: 0, dirty: 0, cycles: 0, recalculations: 0 };
    this.addSheet(opts.sheet || 'Sheet1');
  }

  addSheet(name) {
    if (this.sheets.has(name)) return this.sheets.get(name);
    const sheet = { name, cells: new Map() };
    this.sheets.set(name, sheet);
    return sheet;
  }

  sheetNames() {
    return [...this.sheets.keys()];
  }

  hasSheet(name) {
    return this.sheets.has(name);
  }

  sheet(name) {
    return this.sheets.get(name);
  }

  getCellRecord(sheetName, row, col) {
    const sheet = this.sheets.get(sheetName);
    if (!sheet) return null;
    return sheet.cells.get(`${row}:${col}`) || null;
  }

  getCell(sheetName, row, col) {
    const rec = this.getCellRecord(sheetName, row, col);
    if (!rec) return V.blank();
    return rec.value || V.blank();
  }

  getA1(sheetName, a1) {
    const ref = parseCellRef(a1);
    if (!ref) throw new Error(`bad cell address ${a1}`);
    return this.getCell(sheetName, ref.row, ref.col);
  }

  getDisplay(sheetName, row, col) {
    return V.display(this.getCell(sheetName, row, col));
  }

  setA1(sheetName, a1, input) {
    const ref = parseCellRef(a1);
    if (!ref) throw new Error(`bad cell address ${a1}`);
    return this.setCell(sheetName, ref.row, ref.col, input);
  }

  clearCell(sheetName, row, col) {
    return this.setCell(sheetName, row, col, '');
  }

  setCell(sheetName, row, col, input) {
    const sheet = this.sheets.get(sheetName);
    if (!sheet) throw new Error(`no such sheet ${sheetName}`);
    const key = cellKey(sheetName, row, col);
    const pos = `${row}:${col}`;
    const raw = input === null || input === undefined ? '' : String(input);
    if (raw === '') {
      sheet.cells.delete(pos);
      this.graph.unlink(key);
      this.volatileCells.delete(key);
      this.dirty.add(key);
      return this;
    }
    const record = { input: raw, row, col, sheet: sheetName, value: V.blank() };
    if (raw[0] === '=') {
      record.formula = true;
      try {
        record.ast = parse(raw);
      } catch (e) {
        if (!(e instanceof FormulaError)) throw e;
        record.ast = null;
        record.parseError = e.message;
        record.value = V.error('#ERROR!');
      }
      if (record.ast) {
        this.linkFormula(sheetName, key, record);
      } else {
        this.graph.unlink(key);
        this.volatileCells.delete(key);
      }
    } else {
      record.value = V.parseLiteral(raw);
      this.graph.unlink(key);
      this.volatileCells.delete(key);
    }
    sheet.cells.set(pos, record);
    this.dirty.add(key);
    return this;
  }

  linkFormula(sheetName, key, record) {
    const refs = collectRefs(record.ast, sheetName);
    const cellKeys = [];
    for (const ref of refs.cells) {
      if (!this.sheets.has(ref.sheet)) {
        record.missingSheet = true;
      }
      cellKeys.push(cellKey(ref.sheet, ref.row, ref.col));
    }
    const rangeEntries = [];
    for (const r of refs.ranges) {
      if (!this.sheets.has(r.sheet)) {
        record.missingSheet = true;
      }
      const area = (r.r2 - r.r1 + 1) * (r.c2 - r.c1 + 1);
      if (area > MAX_RANGE_CELLS) {
        record.tooBig = true;
        continue;
      }
      const cells = [];
      for (let row = r.r1; row <= r.r2; row++) {
        for (let col = r.c1; col <= r.c2; col++) {
          cells.push(cellKey(r.sheet, row, col));
        }
      }
      rangeEntries.push({ key: rangeKey(r.sheet, r.r1, r.c1, r.r2, r.c2), sheet: r.sheet, r1: r.r1, c1: r.c1, r2: r.r2, c2: r.c2, cells });
    }
    this.graph.link(key, cellKeys, rangeEntries);
    let isVolatile = false;
    walk(record.ast, (node) => {
      if (node.type === 'func' && VOLATILE.has(node.name)) isVolatile = true;
    });
    if (isVolatile) this.volatileCells.add(key);
    else this.volatileCells.delete(key);
  }

  recalculate(options) {
    const opts = options || {};
    const seeds = new Set(opts.full ? this.allCellKeys() : this.dirty);
    for (const v of this.volatileCells) seeds.add(v);
    const closure = this.graph.dirtyClosure(seeds);
    const { order, cycles } = this.graph.order(closure);
    let evaluated = 0;
    for (const key of order) {
      if (cycles.has(key)) {
        const rec = this.recordFor(key);
        if (rec) rec.value = V.error('#CYCLE!');
        continue;
      }
      if (this.evaluateCell(key)) evaluated++;
    }
    for (const key of cycles) {
      if (!order.includes(key)) {
        const rec = this.recordFor(key);
        if (rec) rec.value = V.error('#CYCLE!');
      }
    }
    this.stats = {
      evaluated,
      dirty: closure.size,
      cycles: cycles.size,
      recalculations: (this.stats.recalculations || 0) + 1,
    };
    this.dirty.clear();
    return this.stats;
  }

  allCellKeys() {
    const keys = [];
    for (const [name, sheet] of this.sheets) {
      for (const [pos] of sheet.cells) {
        const [row, col] = pos.split(':').map(Number);
        keys.push(cellKey(name, row, col));
      }
    }
    return keys;
  }

  recordFor(key) {
    const parsed = parseKey(key);
    if (parsed.range) return null;
    return this.getCellRecord(parsed.sheet, parsed.row, parsed.col);
  }

  evaluateCell(key) {
    const parsed = parseKey(key);
    const rec = this.getCellRecord(parsed.sheet, parsed.row, parsed.col);
    if (!rec) return false;
    if (!rec.formula) return false;
    if (!rec.ast) {
      rec.value = V.error('#ERROR!');
      return true;
    }
    const ctx = {
      workbook: this,
      sheet: parsed.sheet,
      row: parsed.row,
      col: parsed.col,
      now: this.now,
    };
    let value;
    try {
      value = this.evaluateNode(rec.ast, ctx);
    } catch (e) {
      value = V.error('#ERROR!');
    }
    if (V.isRange(value)) {
      value = value.rows === 1 && value.cols === 1 ? value.values[0][0] : V.error('#VALUE!');
    }
    if (V.isArray(value)) {
      value = value.rows === 1 && value.cols === 1 ? value.values[0][0] : V.error('#VALUE!');
    }
    rec.value = value;
    return true;
  }

  evaluateNode(node, ctx) {
    switch (node.type) {
      case 'num':
        return V.number(node.v);
      case 'str':
        return V.text(node.v);
      case 'bool':
        return V.bool(node.v);
      case 'err':
        return V.error(node.v);
      case 'missing':
        return V.blank();
      case 'group':
        return this.evaluateNode(node.arg, ctx);
      case 'name':
        return V.error('#NAME?');
      case 'ref':
        return this.refValue(node, ctx);
      case 'range':
        return this.rangeValue(node, ctx);
      case 'badrange':
        return V.error('#REF!');
      case 'unary': {
        const v = this.evaluateNode(node.arg, ctx);
        const n = V.toNumber(V.isRange(v) ? V.scalar(v) : v);
        if (V.isError(n)) return n;
        return node.op === '-' ? V.number(-n.v) : n;
      }
      case 'percent': {
        const v = this.evaluateNode(node.arg, ctx);
        const n = V.toNumber(V.isRange(v) ? V.scalar(v) : v);
        if (V.isError(n)) return n;
        return V.number(n.v / 100);
      }
      case 'binary':
        return this.binary(node, ctx);
      case 'func':
        return this.callFunction(node, ctx);
      default:
        return V.error('#ERROR!');
    }
  }

  refValue(node, ctx) {
    const sheet = node.sheet || ctx.sheet;
    if (!this.sheets.has(sheet)) return V.error('#REF!');
    return this.getCell(sheet, node.row, node.col);
  }

  rangeValue(node, ctx) {
    const sheet = node.sheet || ctx.sheet;
    if (!this.sheets.has(sheet)) return V.error('#REF!');
    const rows = node.r2 - node.r1 + 1;
    const cols = node.c2 - node.c1 + 1;
    if (rows * cols > MAX_RANGE_CELLS) return V.error('#REF!');
    const values = [];
    for (let r = node.r1; r <= node.r2; r++) {
      const row = [];
      for (let c = node.c1; c <= node.c2; c++) {
        row.push(this.getCell(sheet, r, c));
      }
      values.push(row);
    }
    return { t: 'r', sheet, r1: node.r1, c1: node.c1, r2: node.r2, c2: node.c2, rows, cols, values };
  }

  binary(node, ctx) {
    const left = this.evaluateNode(node.left, ctx);
    const right = this.evaluateNode(node.right, ctx);
    const op = node.op;
    if (op === '&') {
      if (V.isError(left)) return left;
      if (V.isError(right)) return right;
      const a = V.toText(V.isRange(left) ? V.scalar(left) : left);
      if (V.isError(a)) return a;
      const b = V.toText(V.isRange(right) ? V.scalar(right) : right);
      if (V.isError(b)) return b;
      return V.text(a.v + b.v);
    }
    if (op === '=' || op === '<>' || op === '<' || op === '>' || op === '<=' || op === '>=') {
      const a = V.isRange(left) ? V.scalar(left) : left;
      const b = V.isRange(right) ? V.scalar(right) : right;
      const cmp = V.compare(a, b);
      if (V.isError(cmp)) return cmp;
      switch (op) {
        case '=': return V.bool(cmp.v === 0);
        case '<>': return V.bool(cmp.v !== 0);
        case '<': return V.bool(cmp.v < 0);
        case '>': return V.bool(cmp.v > 0);
        case '<=': return V.bool(cmp.v <= 0);
        default: return V.bool(cmp.v >= 0);
      }
    }
    const a = V.toNumber(V.isRange(left) ? V.scalar(left) : left);
    if (V.isError(a)) return a;
    const b = V.toNumber(V.isRange(right) ? V.scalar(right) : right);
    if (V.isError(b)) return b;
    let out;
    switch (op) {
      case '+': out = a.v + b.v; break;
      case '-': out = a.v - b.v; break;
      case '*': out = a.v * b.v; break;
      case '/':
        if (b.v === 0) return V.error('#DIV/0!');
        out = a.v / b.v;
        break;
      case '^':
        out = Math.pow(a.v, b.v);
        break;
      default:
        return V.error('#ERROR!');
    }
    if (!Number.isFinite(out)) return V.error('#NUM!');
    return V.number(out);
  }

  callFunction(node, ctx) {
    const fn = getFunction(node.name);
    if (!fn) return V.error('#NAME?');
    const count = node.args.length;
    if (count < fn.minArgs || count > fn.maxArgs) return V.error('#VALUE!');
    if (LAZY.has(node.name)) {
      const thunks = node.args.map((arg) => () => {
        const v = this.evaluateNode(arg, ctx);
        return V.isRange(v) ? (v.rows === 1 && v.cols === 1 ? v.values[0][0] : v) : v;
      });
      return fn.fn(thunks, ctx);
    }
    const args = node.args.map((arg) => this.evaluateNode(arg, ctx));
    return fn.fn(args, ctx);
  }
}

export function cellName(row, col) {
  return `${indexToCol(col)}${row + 1}`;
}
