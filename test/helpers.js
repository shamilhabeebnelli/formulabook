import { Workbook } from '../src/engine.js';

export function evalFormula(formula, options) {
  const wb = new Workbook({ now: (options && options.now) || Date.UTC(2026, 11, 12) });
  if (options && options.sheet) {
    for (const [addr, value] of Object.entries(options.sheet)) wb.setA1('Sheet1', addr, value);
  }
  wb.setA1('Sheet1', 'Z100', formula);
  wb.recalculate({ full: true });
  return wb.getDisplay('Sheet1', 99, 25);
}

export function evalRaw(formula, options) {
  const wb = new Workbook({ now: (options && options.now) || Date.UTC(2026, 11, 12) });
  if (options && options.sheet) {
    for (const [addr, value] of Object.entries(options.sheet)) wb.setA1('Sheet1', addr, value);
  }
  wb.setA1('Sheet1', 'Z100', formula);
  wb.recalculate({ full: true });
  return wb.getA1('Sheet1', 'Z100');
}

export function workbookWith(rows) {
  const wb = new Workbook({ now: Date.UTC(2026, 11, 12) });
  rows.forEach((row, r) => row.forEach((value, c) => {
    if (value !== null && value !== undefined && value !== '') wb.setCell('Sheet1', r, c, value);
  }));
  wb.recalculate({ full: true });
  return wb;
}
