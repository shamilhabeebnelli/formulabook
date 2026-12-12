import test from 'node:test';
import assert from 'node:assert/strict';
import { Workbook } from '../src/engine.js';
import { toJSON, fromJSON, serialize, deserialize, FILE_VERSION } from '../src/workbook.js';

function sample() {
  const wb = new Workbook({ now: Date.UTC(2026, 11, 12) });
  wb.addSheet('Costs');
  wb.setA1('Sheet1', 'A1', '10');
  wb.setA1('Sheet1', 'A2', '=A1*2');
  wb.setA1('Sheet1', 'A3', 'text');
  wb.setA1('Costs', 'B2', '=Sheet1!A2+5');
  wb.recalculate({ full: true });
  return wb;
}

test('serializes sheets and cells', () => {
  const data = toJSON(sample());
  assert.equal(data.version, FILE_VERSION);
  assert.equal(data.sheets.length, 2);
  assert.equal(data.sheets[0].name, 'Sheet1');
  assert.deepEqual(data.sheets[0].cells[0], { row: 0, col: 0, input: '10' });
  assert.equal(data.sheets[0].cells[1].input, '=A1*2');
});

test('round trips a workbook', () => {
  const text = serialize(sample());
  const back = deserialize(text);
  assert.equal(back.getDisplay('Sheet1', 1, 0), '20');
  assert.equal(back.getDisplay('Costs', 1, 1), '25');
  assert.equal(back.getDisplay('Sheet1', 2, 0), 'text');
});

test('recalculates after loading', () => {
  const wb = fromJSON({
    version: 1,
    sheets: [{ name: 'S', cells: [{ row: 0, col: 0, input: '4' }, { row: 0, col: 1, input: '=A1^2' }] }],
  });
  assert.equal(wb.getDisplay('S', 0, 1), '16');
});

test('rejects bad payloads', () => {
  assert.throws(() => fromJSON(null), /object/);
  assert.throws(() => fromJSON({ version: 99, sheets: [] }), /version/);
  assert.throws(() => fromJSON({ version: 1, sheets: [] }), /sheet/);
  assert.throws(() => fromJSON({ version: 1, sheets: [{ name: '', cells: [] }] }), /name/);
});

test('keeps empty cells out of the payload', () => {
  const wb = new Workbook();
  wb.setA1('Sheet1', 'A1', '1');
  wb.setA1('Sheet1', 'A1', '');
  const data = toJSON(wb);
  assert.equal(data.sheets[0].cells.length, 0);
});
