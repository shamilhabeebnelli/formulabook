export const MAX_ROWS = 1048576;
export const MAX_COLS = 16384;

export function colToIndex(letters) {
  let n = 0;
  const s = letters.toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 65 || c > 90) return -1;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

export function indexToCol(index) {
  if (index < 0) return '';
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function parseCellRef(text) {
  const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})$/.exec(text.trim());
  if (!m) return null;
  const col = colToIndex(m[2]);
  const row = Number(m[4]) - 1;
  if (col < 0 || col >= MAX_COLS || row < 0 || row >= MAX_ROWS) return null;
  return { col, row, absCol: m[1] === '$', absRow: m[3] === '$' };
}

export function cellKey(sheet, row, col) {
  return `${sheet}!${row}:${col}`;
}

export function rangeKey(sheet, r1, c1, r2, c2) {
  return `${sheet}!${r1}:${c1}:${r2}:${c2}`;
}

export function isRangeKey(key) {
  return key.split('!')[1].split(':').length === 4;
}

export function parseKey(key) {
  const i = key.lastIndexOf('!');
  const sheet = key.slice(0, i);
  const parts = key.slice(i + 1).split(':').map(Number);
  if (parts.length === 2) return { sheet, row: parts[0], col: parts[1], range: false };
  return { sheet, r1: parts[0], c1: parts[1], r2: parts[2], c2: parts[3], range: true };
}

export function normalizeBox(box) {
  return {
    sheet: box.sheet,
    r1: Math.min(box.r1, box.r2),
    c1: Math.min(box.c1, box.c2),
    r2: Math.max(box.r1, box.r2),
    c2: Math.max(box.c1, box.c2),
  };
}

export function inBox(box, sheet, row, col) {
  return box.sheet === sheet && row >= box.r1 && row <= box.r2 && col >= box.c1 && col <= box.c2;
}

export function formatRef(ref) {
  return `${ref.absCol ? '$' : ''}${indexToCol(ref.col)}${ref.absRow ? '$' : ''}${ref.row + 1}`;
}

export function formatRange(range) {
  const a = `${range.absC1 ? '$' : ''}${indexToCol(range.c1)}${range.absR1 ? '$' : ''}${range.r1 + 1}`;
  const b = `${range.absC2 ? '$' : ''}${indexToCol(range.c2)}${range.absR2 ? '$' : ''}${range.r2 + 1}`;
  return `${a}:${b}`;
}

export function parseSheetName(text) {
  const s = text.trim();
  if (s.length > 1 && s[0] === "'" && s[s.length - 1] === "'") {
    return { name: s.slice(1, -1).replace(/''/g, "'"), rest: '' };
  }
  const bang = s.lastIndexOf('!');
  if (bang === -1) return { name: null, rest: s };
  return { name: s.slice(0, bang), rest: s.slice(bang + 1) };
}

export function sameCell(a, b) {
  return a.sheet === b.sheet && a.row === b.row && a.col === b.col;
}
