export function parse(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const src = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      i++;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function quoteField(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function stringify(rows) {
  return rows.map((row) => row.map(quoteField).join(',')).join('\n');
}

export function toGrid(workbook, sheetName) {
  const sheet = workbook.sheets.get(sheetName);
  if (!sheet) throw new Error(`no such sheet ${sheetName}`);
  let maxRow = -1;
  let maxCol = -1;
  for (const [pos] of sheet.cells) {
    const [row, col] = pos.split(':').map(Number);
    if (row > maxRow) maxRow = row;
    if (col > maxCol) maxCol = col;
  }
  const out = [];
  for (let r = 0; r <= maxRow; r++) {
    const row = [];
    for (let c = 0; c <= maxCol; c++) {
      const rec = sheet.cells.get(`${r}:${c}`);
      row.push(rec ? rec.input : '');
    }
    out.push(row);
  }
  return out;
}

export function fromGrid(workbook, sheetName, rows) {
  workbook.addSheet(sheetName);
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const value = rows[r][c];
      if (value === '' || value === null || value === undefined) continue;
      workbook.setCell(sheetName, r, c, value);
    }
  }
  workbook.recalculate({ full: true });
  return workbook;
}
