import { def, iterValues, argNum } from './functions.js';
import { number, text, bool, error, isError, isRange, isArray, toText, toNumber } from './values.js';

function asText(v) {
  if (isError(v)) return v;
  if (isRange(v) || isArray(v)) return error('#VALUE!');
  return toText(v);
}

def('LEN', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  return number(s.v.length);
});

def('LEFT', 1, 2, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const n = args.length > 1 ? argNum(args, 1) : number(1);
  if (isError(n)) return n;
  if (n.v < 0) return error('#VALUE!');
  return text(s.v.slice(0, Math.trunc(n.v)));
});

def('RIGHT', 1, 2, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const n = args.length > 1 ? argNum(args, 1) : number(1);
  if (isError(n)) return n;
  if (n.v < 0) return error('#VALUE!');
  const k = Math.trunc(n.v);
  return text(k === 0 ? '' : s.v.slice(-k));
});

def('MID', 3, 3, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const start = argNum(args, 1);
  if (isError(start)) return start;
  const len = argNum(args, 2);
  if (isError(len)) return len;
  if (start.v < 1 || len.v < 0) return error('#VALUE!');
  const from = Math.trunc(start.v) - 1;
  return text(s.v.substr(from, Math.trunc(len.v)));
});

def('LOWER', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  return text(s.v.toLowerCase());
});

def('UPPER', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  return text(s.v.toUpperCase());
});

def('PROPER', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  return text(s.v.replace(/[A-Za-z]+/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()));
});

def('TRIM', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  return text(s.v.replace(/\s+/g, ' ').trim());
});

def('REPT', 2, 2, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const n = argNum(args, 1);
  if (isError(n)) return n;
  if (n.v < 0) return error('#VALUE!');
  const out = s.v.repeat(Math.trunc(n.v));
  if (out.length > 32767) return error('#VALUE!');
  return text(out);
});

def('CONCAT', 1, 255, (args) => {
  let out = '';
  for (const v of iterValues(args)) {
    const s = toText(v);
    if (isError(s)) return s;
    out += s.v;
  }
  return text(out);
});

def('CONCATENATE', 1, 255, (args) => {
  let out = '';
  for (const a of args) {
    if (isRange(a) || isArray(a)) return error('#VALUE!');
    const s = toText(a);
    if (isError(s)) return s;
    out += s.v;
  }
  return text(out);
});

def('TEXTJOIN', 3, 255, (args) => {
  const sep = asText(args[0]);
  if (isError(sep)) return sep;
  const skip = args[1];
  const skipEmpty = skip.t === 'b' ? skip.v : true;
  const parts = [];
  for (let i = 2; i < args.length; i++) {
    for (const v of iterValues([args[i]])) {
      const s = toText(v);
      if (isError(s)) return s;
      if (skipEmpty && s.v === '') continue;
      parts.push(s.v);
    }
  }
  return text(parts.join(sep.v));
});

def('SUBSTITUTE', 3, 4, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const find = asText(args[1]);
  if (isError(find)) return find;
  const repl = asText(args[2]);
  if (isError(repl)) return repl;
  if (find.v === '') return s;
  if (args.length === 4) {
    const which = argNum(args, 3);
    if (isError(which)) return which;
    let count = 0;
    let out = '';
    let i = 0;
    while (i < s.v.length) {
      if (s.v.startsWith(find.v, i)) {
        count++;
        if (count === Math.trunc(which.v)) out += repl.v;
        else out += find.v;
        i += find.v.length;
        continue;
      }
      out += s.v[i];
      i++;
    }
    return text(out);
  }
  return text(s.v.split(find.v).join(repl.v));
});

def('REPLACE', 4, 4, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  const start = argNum(args, 1);
  if (isError(start)) return start;
  const len = argNum(args, 2);
  if (isError(len)) return len;
  const repl = asText(args[3]);
  if (isError(repl)) return repl;
  if (start.v < 1 || len.v < 0) return error('#VALUE!');
  const from = Math.trunc(start.v) - 1;
  return text(s.v.slice(0, from) + repl.v + s.v.slice(from + Math.trunc(len.v)));
});

function findImpl(args, caseSensitive) {
  const needle = asText(args[0]);
  if (isError(needle)) return needle;
  const hay = asText(args[1]);
  if (isError(hay)) return hay;
  const start = args.length > 2 ? argNum(args, 2) : number(1);
  if (isError(start)) return start;
  if (start.v < 1) return error('#VALUE!');
  const h = caseSensitive ? hay.v : hay.v.toLowerCase();
  const n = caseSensitive ? needle.v : needle.v.toLowerCase();
  const at = h.indexOf(n, Math.trunc(start.v) - 1);
  if (at === -1) return error('#VALUE!');
  return number(at + 1);
}

def('FIND', 2, 3, (args) => findImpl(args, true));
def('SEARCH', 2, 3, (args) => findImpl(args, false));

def('EXACT', 2, 2, (args) => {
  const a = asText(args[0]);
  if (isError(a)) return a;
  const b = asText(args[1]);
  if (isError(b)) return b;
  return bool(a.v === b.v);
});

def('VALUE', 1, 1, (args) => {
  const s = args[0];
  if (isRange(s) || isArray(s)) return error('#VALUE!');
  if (s.t === 'n') return s;
  return toNumber(s);
});

def('CHAR', 1, 1, (args) => {
  const n = argNum(args, 0);
  if (isError(n)) return n;
  if (n.v < 1 || n.v > 255) return error('#VALUE!');
  return text(String.fromCharCode(Math.trunc(n.v)));
});

def('CODE', 1, 1, (args) => {
  const s = asText(args[0]);
  if (isError(s)) return s;
  if (s.v.length === 0) return error('#VALUE!');
  return number(s.v.charCodeAt(0));
});

def('T', 1, 1, (args) => {
  const v = args[0];
  if (isRange(v) || isArray(v)) return error('#VALUE!');
  return v.t === 's' ? v : text('');
});
