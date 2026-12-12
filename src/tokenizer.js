import { parseCellRef } from './address.js';
import { ERROR_CODES } from './values.js';

const IDENT_START = /[A-Za-z_\\]/;
const IDENT_PART = /[A-Za-z0-9_.\\]/;
const DIGIT = /[0-9]/;

const TWO_CHAR_OPS = new Set(['<=', '>=', '<>']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '^', '&', '=', '<', '>', '%']);

export class FormulaError extends Error {
  constructor(message, position) {
    super(message);
    this.position = position;
  }
}

export function tokenize(input) {
  const src = input;
  const tokens = [];
  let i = 0;

  function push(type, value, extra) {
    tokens.push(Object.assign({ type, value, start: i }, extra || {}));
  }

  while (i < src.length) {
    const ch = src[i];

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      let out = '';
      while (j < src.length) {
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            out += '"';
            j += 2;
            continue;
          }
          break;
        }
        out += src[j];
        j++;
      }
      if (j >= src.length) throw new FormulaError('unterminated string', i);
      push('str', out);
      i = j + 1;
      continue;
    }

    if (ch === '#') {
      let matched = null;
      for (const code of ERROR_CODES) {
        if (src.slice(i, i + code.length).toUpperCase() === code) {
          if (!matched || code.length > matched.length) matched = code;
        }
      }
      if (!matched) throw new FormulaError('unknown error literal', i);
      push('err', matched);
      i += matched.length;
      continue;
    }

    if (DIGIT.test(ch) || (ch === '.' && DIGIT.test(src[i + 1] || ''))) {
      let j = i;
      while (j < src.length && DIGIT.test(src[j])) j++;
      if (src[j] === '.') {
        j++;
        while (j < src.length && DIGIT.test(src[j])) j++;
      }
      if (src[j] === 'e' || src[j] === 'E') {
        let k = j + 1;
        if (src[k] === '+' || src[k] === '-') k++;
        if (DIGIT.test(src[k] || '')) {
          while (k < src.length && DIGIT.test(src[k])) k++;
          j = k;
        }
      }
      const raw = src.slice(i, j);
      push('num', Number(raw));
      i = j;
      continue;
    }

    if (ch === "'") {
      let j = i + 1;
      let name = '';
      while (j < src.length) {
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            name += "'";
            j += 2;
            continue;
          }
          break;
        }
        name += src[j];
        j++;
      }
      if (j >= src.length) throw new FormulaError('unterminated sheet name', i);
      if (src[j + 1] !== '!') throw new FormulaError('expected ! after sheet name', j);
      const refStart = j + 2;
      const ref = readRefAt(src, refStart);
      if (!ref) throw new FormulaError('bad reference after sheet name', refStart);
      push('ref', null, {
        sheet: name,
        row: ref.row,
        col: ref.col,
        absRow: ref.absRow,
        absCol: ref.absCol,
      });
      i = ref.end;
      continue;
    }

    if (ch === '$' || IDENT_START.test(ch)) {
      const ref = readRefAt(src, i);
      if (ref) {
        push('ref', null, {
          sheet: null,
          row: ref.row,
          col: ref.col,
          absRow: ref.absRow,
          absCol: ref.absCol,
        });
        i = ref.end;
        continue;
      }
      if (ch === '$') throw new FormulaError('bad reference', i);
      let j = i;
      while (j < src.length && IDENT_PART.test(src[j])) j++;
      const word = src.slice(i, j);
      if (src[j] === '!') {
        const ref2 = readRefAt(src, j + 1);
        if (!ref2) throw new FormulaError('bad reference after sheet name', j + 1);
        push('ref', null, {
          sheet: word,
          row: ref2.row,
          col: ref2.col,
          absRow: ref2.absRow,
          absCol: ref2.absCol,
        });
        i = ref2.end;
        continue;
      }
      const upper = word.toUpperCase();
      if (src[j] === '(') {
        push('func', upper);
        i = j;
        continue;
      }
      if (upper === 'TRUE' || upper === 'FALSE') {
        push('bool', upper === 'TRUE');
        i = j;
        continue;
      }
      push('name', upper);
      i = j;
      continue;
    }

    if (ch === '(') {
      push('lparen', '(');
      i++;
      continue;
    }
    if (ch === ')') {
      push('rparen', ')');
      i++;
      continue;
    }
    if (ch === ',') {
      push('comma', ',');
      i++;
      continue;
    }
    if (ch === ':') {
      push('colon', ':');
      i++;
      continue;
    }

    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      push('op', two);
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.has(ch)) {
      push('op', ch);
      i++;
      continue;
    }

    throw new FormulaError(`unexpected character ${ch}`, i);
  }

  tokens.push({ type: 'eof', value: null, start: i });
  return tokens;
}

function readRefAt(src, start) {
  let i = start;
  let absCol = false;
  if (src[i] === '$') {
    absCol = true;
    i++;
  }
  const colStart = i;
  while (i < src.length && /[A-Za-z]/.test(src[i])) i++;
  const letters = src.slice(colStart, i);
  if (letters.length === 0 || letters.length > 3) return null;
  let absRow = false;
  if (src[i] === '$') {
    absRow = true;
    i++;
  }
  const rowStart = i;
  while (i < src.length && DIGIT.test(src[i])) i++;
  if (i === rowStart) return null;
  const ref = parseCellRef(`${absCol ? '$' : ''}${letters}${absRow ? '$' : ''}${src.slice(rowStart, i)}`);
  if (!ref) return null;
  return {
    row: ref.row,
    col: ref.col,
    absRow,
    absCol,
    end: i,
  };
}
