import { def, firstError, iterValues } from './functions.js';
import { number, text, bool, blank, error, isError, isRange, isArray, toBool } from './values.js';

const force = (a) => (typeof a === 'function' ? a() : a);

function truthy(v) {
  if (isError(v)) return v;
  if (isRange(v) || isArray(v)) return error('#VALUE!');
  return toBool(v);
}

def('IF', 2, 3, (args) => {
  const cond = truthy(force(args[0]));
  if (isError(cond)) return cond;
  if (cond.v) return args[1] === undefined ? bool(true) : force(args[1]);
  return args[2] === undefined ? bool(false) : force(args[2]);
});

def('IFS', 2, 255, (args) => {
  if (args.length % 2 !== 0) return error('#N/A');
  for (let i = 0; i < args.length; i += 2) {
    const cond = truthy(force(args[i]));
    if (isError(cond)) return cond;
    if (cond.v) return force(args[i + 1]);
  }
  return error('#N/A');
});

def('IFERROR', 2, 2, (args) => {
  const first = force(args[0]);
  if (isError(first)) return force(args[1]);
  return first;
});

def('IFNA', 2, 2, (args) => {
  const first = force(args[0]);
  if (isError(first) && first.v === '#N/A') return force(args[1]);
  return first;
});

def('AND', 1, 255, (args) => {
  let seen = false;
  for (const v of iterValues(args.map(force))) {
    if (isError(v)) return v;
    if (!seen && (v.t === 'b' || v.t === 'n')) seen = true;
    const b = toBool(v);
    if (isError(b)) continue;
    if (!b.v) return bool(false);
  }
  return bool(seen);
});

def('OR', 1, 255, (args) => {
  let seen = false;
  for (const v of iterValues(args.map(force))) {
    if (isError(v)) return v;
    if (!seen && (v.t === 'b' || v.t === 'n')) seen = true;
    const b = toBool(v);
    if (isError(b)) continue;
    if (b.v) return bool(true);
  }
  return bool(false);
});

def('XOR', 1, 255, (args) => {
  let count = 0;
  for (const v of iterValues(args.map(force))) {
    if (isError(v)) return v;
    const b = toBool(v);
    if (isError(b)) continue;
    if (b.v) count++;
  }
  return bool(count % 2 === 1);
});

def('NOT', 1, 1, (args) => {
  const b = truthy(force(args[0]));
  if (isError(b)) return b;
  return bool(!b.v);
});

def('SWITCH', 3, 255, (args) => {
  const subject = force(args[0]);
  let i = 1;
  for (; i + 1 < args.length; i += 2) {
    const candidate = force(args[i]);
    const a = isRange(subject) ? error('#VALUE!') : subject;
    const b = isRange(candidate) ? error('#VALUE!') : candidate;
    if (isError(a)) return a;
    if (isError(b)) return b;
    const same = a.t === b.t && JSON.stringify(a) === JSON.stringify(b);
    if (same || (a.t === 's' && b.t === 's' && a.v.toLowerCase() === b.v.toLowerCase())) {
      return force(args[i + 1]);
    }
  }
  if (i < args.length) return force(args[i]);
  return error('#N/A');
});

def('TRUE', 0, 0, () => bool(true));

def('FALSE', 0, 0, () => bool(false));

def('NA', 0, 0, () => error('#N/A'));

def('CHOOSE', 2, 255, (args) => {
  const idx = isRange(args[0]) ? error('#VALUE!') : force(args[0]);
  if (isError(idx)) return idx;
  const n = idx.t === 'n' ? idx.v : Number(idx.v);
  if (!Number.isFinite(n)) return error('#VALUE!');
  const i = Math.trunc(n);
  if (i < 1 || i >= args.length) return error('#VALUE!');
  return force(args[i]);
});

def('ISBLANK', 1, 1, (args) => {
  const v = args[0];
  return bool(!isRange(v) && !isArray(v) && v.t === 'z');
});

def('ISERROR', 1, 1, (args) => bool(isError(args[0])));

def('ISERR', 1, 1, (args) => bool(isError(args[0]) && args[0].v !== '#N/A'));

def('ISNA', 1, 1, (args) => bool(isError(args[0]) && args[0].v === '#N/A'));

def('ISNUMBER', 1, 1, (args) => bool(args[0].t === 'n'));

def('ISTEXT', 1, 1, (args) => bool(args[0].t === 's'));

def('ISLOGICAL', 1, 1, (args) => bool(args[0].t === 'b'));

def('ERROR.TYPE', 1, 1, (args) => {
  if (!isError(args[0])) return error('#N/A');
  const table = {
    '#NULL!': 1, '#DIV/0!': 2, '#VALUE!': 3, '#REF!': 4, '#NAME?': 5,
    '#NUM!': 6, '#N/A': 7, '#CYCLE!': 8, '#ERROR!': 9,
  };
  return number(table[args[0].v] || 9);
});
