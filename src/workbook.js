import { Workbook } from './engine.js';

export const FILE_VERSION = 1;

export function toJSON(workbook) {
  const sheets = [];
  for (const [name, sheet] of workbook.sheets) {
    const cells = [];
    for (const [pos, rec] of sheet.cells) {
      const [row, col] = pos.split(':').map(Number);
      cells.push({ row, col, input: rec.input });
    }
    cells.sort((a, b) => (a.row - b.row) || (a.col - b.col));
    sheets.push({ name, cells });
  }
  return { version: FILE_VERSION, sheets };
}

export function fromJSON(data, options) {
  if (!data || typeof data !== 'object') throw new Error('workbook data must be an object');
  if (data.version !== FILE_VERSION) throw new Error(`unsupported workbook version ${data.version}`);
  if (!Array.isArray(data.sheets) || data.sheets.length === 0) throw new Error('workbook needs at least one sheet');
  const wb = new Workbook(options);
  wb.sheets.clear();
  for (const sheet of data.sheets) {
    if (typeof sheet.name !== 'string' || sheet.name === '') throw new Error('sheet needs a name');
    wb.addSheet(sheet.name);
    for (const cell of sheet.cells || []) {
      wb.setCell(sheet.name, cell.row, cell.col, cell.input);
    }
  }
  wb.recalculate({ full: true });
  return wb;
}

export function serialize(workbook) {
  return JSON.stringify(toJSON(workbook), null, 2);
}

export function deserialize(text, options) {
  return fromJSON(JSON.parse(text), options);
}
