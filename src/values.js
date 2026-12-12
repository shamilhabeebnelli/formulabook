export const ERROR_CODES = [
  '#DIV/0!',
  '#N/A',
  '#NAME?',
  '#NUM!',
  '#REF!',
  '#VALUE!',
  '#NULL!',
  '#CYCLE!',
  '#ERROR!',
];

const ERROR_SET = new Set(ERROR_CODES);

export function number(v) {
  if (!Number.isFinite(v)) return v > 0 ? error('#NUM!') : error('#NUM!');
  return { t: 'n', v };
}

export function text(v) {
  return { t: 's', v: String(v) };
}

export function bool(v) {
  return { t: 'b', v: !!v };
}

export function blank() {
  return { t: 'z' };
}

export function error(code) {
  return { t: 'e', v: ERROR_SET.has(code) ? code : '#ERROR!' };
}

export function isError(v) {
  return v && v.t === 'e';
}

export function isNumber(v) {
  return v && v.t === 'n';
}

export function isText(v) {
  return v && v.t === 's';
}

export function isBool(v) {
  return v && v.t === 'b';
}

export function isBlank(v) {
  return !v || v.t === 'z';
}

export function isRange(v) {
  return v && v.t === 'r';
}

export function isArray(v) {
  return v && v.t === 'a';
}

export function parseErrorLiteral(s) {
  return ERROR_SET.has(s) ? error(s) : null;
}

const NUMERIC = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export function parseLiteral(raw) {
  if (raw === null || raw === undefined) return blank();
  if (typeof raw === 'number') return number(raw);
  if (typeof raw === 'boolean') return bool(raw);
  const s = String(raw).trim();
  if (s === '') return blank();
  const upper = s.toUpperCase();
  if (upper === 'TRUE') return bool(true);
  if (upper === 'FALSE') return bool(false);
  if (ERROR_SET.has(upper)) return error(upper);
  if (s.endsWith('%') && NUMERIC.test(s.slice(0, -1).trim())) {
    return number(Number(s.slice(0, -1).trim()) / 100);
  }
  if (NUMERIC.test(s)) return number(Number(s));
  return text(String(raw));
}

export function toNumber(v) {
  if (isError(v)) return v;
  if (!v || v.t === 'z') return number(0);
  if (v.t === 'n') return v;
  if (v.t === 'b') return number(v.v ? 1 : 0);
  if (v.t === 's') {
    const s = v.v.trim();
    if (s === '') return number(0);
    if (NUMERIC.test(s)) return number(Number(s));
    if (s.endsWith('%') && NUMERIC.test(s.slice(0, -1).trim())) {
      return number(Number(s.slice(0, -1).trim()) / 100);
    }
    return error('#VALUE!');
  }
  return error('#VALUE!');
}

export function formatNumber(n) {
  if (!Number.isFinite(n)) return '#NUM!';
  if (Number.isInteger(n)) {
    if (Math.abs(n) < 1e15) return String(n);
    return n.toExponential(10).replace(/\.?0+e/, 'e');
  }
  let s = n.toPrecision(15);
  if (s.indexOf('e') === -1) {
    s = s.replace(/0+$/, '').replace(/\.$/, '');
  } else {
    s = Number(s).toString();
  }
  return s;
}

export function toText(v) {
  if (isError(v)) return v;
  if (!v || v.t === 'z') return text('');
  if (v.t === 's') return v;
  if (v.t === 'b') return text(v.v ? 'TRUE' : 'FALSE');
  if (v.t === 'n') return text(formatNumber(v.v));
  return error('#VALUE!');
}

export function toBool(v) {
  if (isError(v)) return v;
  if (!v || v.t === 'z') return bool(false);
  if (v.t === 'b') return v;
  if (v.t === 'n') return bool(v.v !== 0);
  if (v.t === 's') {
    const s = v.v.trim().toUpperCase();
    if (s === 'TRUE') return bool(true);
    if (s === 'FALSE') return bool(false);
    return error('#VALUE!');
  }
  return error('#VALUE!');
}

export function scalar(v) {
  if (isRange(v)) {
    if (v.rows === 1 && v.cols === 1) return v.values[0][0];
    return error('#VALUE!');
  }
  return v;
}

export function typeRank(v) {
  if (isBlank(v)) return 0;
  if (isNumber(v)) return 1;
  if (isText(v)) return 2;
  if (isBool(v)) return v.v ? 4 : 3;
  return 5;
}

export function compare(a, b) {
  if (isError(a)) return a;
  if (isError(b)) return b;
  if (isBlank(a) && isBlank(b)) return number(0);
  if (isBlank(a)) a = blankCompareValue(b);
  if (isBlank(b)) b = blankCompareValue(a);
  const ra = typeRank(a);
  const rb = typeRank(b);
  if (ra !== rb) return number(ra - rb);
  if (isNumber(a)) return number(a.v - b.v);
  if (isText(a)) {
    const x = a.v.toLowerCase();
    const y = b.v.toLowerCase();
    return number(x < y ? -1 : x > y ? 1 : 0);
  }
  if (isBool(a)) return number((a.v ? 1 : 0) - (b.v ? 1 : 0));
  return number(0);
}

function blankCompareValue(other) {
  if (isNumber(other)) return number(0);
  if (isText(other)) return text('');
  if (isBool(other)) return bool(false);
  return number(0);
}

export function sameValue(a, b) {
  if (isError(a) || isError(b)) return false;
  if (isBlank(a) && isBlank(b)) return true;
  const ra = typeRank(a);
  const rb = typeRank(b);
  if (ra !== rb) return false;
  if (isNumber(a)) return a.v === b.v;
  if (isText(a)) return a.v.toLowerCase() === b.v.toLowerCase();
  if (isBool(a)) return a.v === b.v;
  return false;
}

export function display(v) {
  if (isError(v)) return v.v;
  if (isBlank(v)) return '';
  if (isRange(v)) return display(v.values[0][0]);
  if (isArray(v)) return display(v.values[0][0]);
  const t = toText(v);
  return isError(t) ? t.v : t.v;
}
