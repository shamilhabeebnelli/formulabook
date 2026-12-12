import {
  number, text, bool, blank, error, isError, isNumber, isText, isBool, isBlank,
  isRange, isArray, toNumber, toText, toBool, scalar, compare, sameValue, typeRank,
} from './values.js';

const defs = new Map();

function def(name, minArgs, maxArgs, fn) {
  defs.set(name, { name, minArgs, maxArgs, fn });
}

export function getFunction(name) {
  return defs.get(name);
}

export function functionNames() {
  return [...defs.keys()].sort();
}

function firstError(values) {
  for (const v of values) if (isError(v)) return v;
  return null;
}

function iterValues(args) {
  const out = [];
  for (const a of args) {
    if (isRange(a)) {
      for (const row of a.values) for (const v of row) out.push(v);
    } else if (isArray(a)) {
      for (const row of a.values) for (const v of row) out.push(v);
    } else {
      out.push(a);
    }
  }
  return out;
}

function numbersFrom(args, opts) {
  const options = opts || {};
  const nums = [];
  for (const a of args) {
    if (isError(a)) return a;
    if (isRange(a) || isArray(a)) {
      for (const v of iterValues([a])) {
        if (isError(v)) return v;
        if (isNumber(v)) nums.push(v.v);
        else if (isBool(v) && options.bools) nums.push(v.v ? 1 : 0);
      }
      continue;
    }
    if (isNumber(a)) nums.push(a.v);
    else if (isBlank(a)) {
      if (options.blanks) nums.push(0);
    } else if (isBool(a)) {
      if (options.bools) nums.push(a.v ? 1 : 0);
      else return error('#VALUE!');
    } else if (isText(a)) {
      const n = toNumber(a);
      if (isError(n)) {
        if (options.strict) return n;
      } else {
        nums.push(n.v);
      }
    }
  }
  return nums;
}

function argNum(args, i) {
  const v = args[i];
  if (v === undefined) return number(0);
  const s = isRange(v) ? scalar(v) : v;
  return toNumber(s);
}

function argText(args, i) {
  const v = args[i];
  if (v === undefined) return text('');
  const s = isRange(v) ? scalar(v) : v;
  return toText(s);
}

function roundTo(x, digits, mode) {
  const f = Math.pow(10, digits);
  const scaled = x * f;
  let r;
  if (mode === 'up') r = scaled >= 0 ? Math.ceil(scaled) : Math.floor(scaled);
  else if (mode === 'down') r = scaled >= 0 ? Math.floor(scaled) : Math.ceil(scaled);
  else r = Math.round(Math.abs(scaled)) * (scaled < 0 ? -1 : 1);
  return r / f;
}

def('SUM', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  let total = 0;
  for (const n of nums) total += n;
  return number(total);
});

def('PRODUCT', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length === 0) return number(0);
  let total = 1;
  for (const n of nums) total *= n;
  return number(total);
});

def('SUMSQ', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  let total = 0;
  for (const n of nums) total += n * n;
  return number(total);
});

def('SUMPRODUCT', 1, 255, (args) => {
  const arrays = args.map((a) => (isRange(a) || isArray(a) ? iterValues([a]) : [a]));
  const len = arrays[0].length;
  for (const a of arrays) if (a.length !== len) return error('#VALUE!');
  let total = 0;
  for (let i = 0; i < len; i++) {
    let prod = 1;
    for (const a of arrays) {
      const n = toNumber(a[i]);
      if (isError(n)) return n;
      prod *= n.v;
    }
    total += prod;
  }
  return number(total);
});

def('ABS', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  return number(Math.abs(n.v));
});

def('SIGN', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  return number(Math.sign(n.v));
});

def('SQRT', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  if (n.v < 0) return error('#NUM!');
  return number(Math.sqrt(n.v));
});

def('POWER', 2, 2, (args) => {
  const a = argNum(args, 0);
  if (isError(a)) return a;
  const b = argNum(args, 1);
  if (isError(b)) return b;
  const r = Math.pow(a.v, b.v);
  if (!Number.isFinite(r)) return error('#NUM!');
  return number(r);
});

def('EXP', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  return number(Math.exp(n.v));
});

def('LN', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  if (n.v <= 0) return error('#NUM!');
  return number(Math.log(n.v));
});

def('LOG10', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  if (n.v <= 0) return error('#NUM!');
  return number(Math.log10(n.v));
});

def('LOG', 1, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const base = args.length > 1 ? argNum(args, 1) : number(10);
  if (isError(base)) return base;
  if (n.v <= 0 || base.v <= 0 || base.v === 1) return error('#NUM!');
  return number(Math.log(n.v) / Math.log(base.v));
});

def('MOD', 2, 2, (args) => {
  const a = argNum(args, 0);
  if (isError(a)) return a;
  const b = argNum(args, 1);
  if (isError(b)) return b;
  if (b.v === 0) return error('#DIV/0!');
  const r = a.v - b.v * Math.floor(a.v / b.v);
  return number(r);
});

def('QUOTIENT', 2, 2, (args) => {
  const a = argNum(args, 0);
  if (isError(a)) return a;
  const b = argNum(args, 1);
  if (isError(b)) return b;
  if (b.v === 0) return error('#DIV/0!');
  return number(Math.trunc(a.v / b.v));
});

def('INT', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  return number(Math.floor(n.v));
});

def('TRUNC', 1, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const digits = args.length > 1 ? argNum(args, 1) : number(0);
  if (isError(digits)) return digits;
  return number(roundTo(n.v, digits.v, 'down'));
});

def('ROUND', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const digits = argNum(args, 1);
  if (isError(digits)) return digits;
  return number(roundTo(n.v, digits.v, 'half'));
});

def('ROUNDUP', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const digits = argNum(args, 1);
  if (isError(digits)) return digits;
  return number(roundTo(n.v, digits.v, 'up'));
});

def('ROUNDDOWN', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const digits = argNum(args, 1);
  if (isError(digits)) return digits;
  return number(roundTo(n.v, digits.v, 'down'));
});

def('CEILING', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const sig = argNum(args, 1);
  if (isError(sig)) return sig;
  if (sig.v === 0) return number(0);
  return number(Math.ceil(n.v / sig.v) * sig.v);
});

def('FLOOR', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const sig = argNum(args, 1);
  if (isError(sig)) return sig;
  if (sig.v === 0) return error('#DIV/0!');
  return number(Math.floor(n.v / sig.v) * sig.v);
});

def('MROUND', 2, 2, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  const m = argNum(args, 1);
  if (isError(m)) return m;
  if (m.v === 0) return number(0);
  return number(Math.round(n.v / m.v) * m.v);
});

def('PI', 0, 0, () => number(Math.PI));

def('GCD', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  let g = 0;
  for (const n of nums) g = gcd(g, Math.abs(Math.trunc(n)));
  return number(g);
});

def('LCM', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  let l = 1;
  for (const n of nums) {
    const v = Math.abs(Math.trunc(n));
    if (v === 0) return number(0);
    l = (l * v) / gcd(l, v);
  }
  return number(l);
});

def('AVERAGE', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length === 0) return error('#DIV/0!');
  let total = 0;
  for (const n of nums) total += n;
  return number(total / nums.length);
});

def('MIN', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length === 0) return number(0);
  return number(Math.min(...nums));
});

def('MAX', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length === 0) return number(0);
  return number(Math.max(...nums));
});

def('MEDIAN', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length === 0) return error('#NUM!');
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return number(sorted[mid]);
  return number((sorted[mid - 1] + sorted[mid]) / 2);
});

def('COUNT', 0, 255, (args) => {
  let count = 0;
  for (const v of iterValues(args)) if (isNumber(v)) count++;
  return number(count);
});

def('COUNTA', 0, 255, (args) => {
  let count = 0;
  for (const v of iterValues(args)) if (!isBlank(v)) count++;
  return number(count);
});

def('COUNTBLANK', 1, 1, (args) => {
  let count = 0;
  for (const v of iterValues(args)) if (isBlank(v) || (isText(v) && v.v === '')) count++;
  return number(count);
});

def('LARGE', 2, 2, (args) => {
  const nums = numbersFrom([args[0]], {});
  if (isError(nums)) return nums;
  const k = argNum(args, 1);
  if (isError(k)) return k;
  const sorted = [...nums].sort((a, b) => b - a);
  if (k.v < 1 || k.v > sorted.length) return error('#NUM!');
  return number(sorted[Math.trunc(k.v) - 1]);
});

def('SMALL', 2, 2, (args) => {
  const nums = numbersFrom([args[0]], {});
  if (isError(nums)) return nums;
  const k = argNum(args, 1);
  if (isError(k)) return k;
  const sorted = [...nums].sort((a, b) => a - b);
  if (k.v < 1 || k.v > sorted.length) return error('#NUM!');
  return number(sorted[Math.trunc(k.v) - 1]);
});

def('VAR', 1, 255, (args) => {
  const nums = numbersFrom(args, {});
  if (isError(nums)) return nums;
  if (nums.length < 2) return error('#DIV/0!');
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const ss = nums.reduce((a, b) => a + (b - mean) * (b - mean), 0);
  return number(ss / (nums.length - 1));
});

def('STDEV', 1, 255, (args) => {
  const v = defs.get('VAR').fn(args);
  if (isError(v)) return v;
  return number(Math.sqrt(v.v));
});

function criteriaMatcher(criteria) {
  const c = isRange(criteria) ? scalar(criteria) : criteria;
  if (isError(c)) return () => false;
  if (isNumber(c)) return (v) => isNumber(v) && v.v === c.v;
  if (isBool(c)) return (v) => isBool(v) && v.v === c.v;
  const raw = toText(c);
  if (isError(raw)) return () => false;
  const s = raw.v;
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(s);
  const op = m[1] || '=';
  const operand = m[2];
  const asNum = operand.trim() === '' ? null : Number(operand);
  const numeric = asNum !== null && Number.isFinite(asNum) && operand.trim() !== '';
  return (v) => {
    let cmp;
    if (numeric) cmp = compare(v, number(asNum));
    else cmp = compare(v, text(operand));
    if (isError(cmp)) return false;
    switch (op) {
      case '=': return cmp.v === 0;
      case '<>': return cmp.v !== 0;
      case '<': return cmp.v < 0;
      case '>': return cmp.v > 0;
      case '<=': return cmp.v <= 0;
      case '>=': return cmp.v >= 0;
      default: return false;
    }
  };
}

function rangeValues(v) {
  if (isRange(v) || isArray(v)) return v.values;
  return [[v]];
}

def('COUNTIF', 2, 2, (args) => {
  const test = criteriaMatcher(args[1]);
  let count = 0;
  for (const row of rangeValues(args[0])) {
    for (const v of row) if (test(v)) count++;
  }
  return number(count);
});

def('SUMIF', 2, 3, (args) => {
  const test = criteriaMatcher(args[1]);
  const source = rangeValues(args[0]);
  const target = args.length > 2 ? rangeValues(args[2]) : source;
  let total = 0;
  for (let r = 0; r < source.length; r++) {
    for (let c = 0; c < source[r].length; c++) {
      if (!test(source[r][c])) continue;
      const t = target[r] && target[r][c];
      if (t === undefined) continue;
      const n = toNumber(t);
      if (isError(n)) return n;
      total += n.v;
    }
  }
  return number(total);
});

def('AVERAGEIF', 2, 3, (args) => {
  const test = criteriaMatcher(args[1]);
  const source = rangeValues(args[0]);
  const target = args.length > 2 ? rangeValues(args[2]) : source;
  let total = 0;
  let count = 0;
  for (let r = 0; r < source.length; r++) {
    for (let c = 0; c < source[r].length; c++) {
      if (!test(source[r][c])) continue;
      const t = target[r] && target[r][c];
      if (t === undefined) continue;
      const n = toNumber(t);
      if (isError(n)) return n;
      total += n.v;
      count++;
    }
  }
  if (count === 0) return error('#DIV/0!');
  return number(total / count);
});

export { def, firstError, iterValues, numbersFrom, argNum, argText, rangeValues, criteriaMatcher };
