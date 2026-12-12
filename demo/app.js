import { Workbook, cellName, indexToCol, parseCSV, toCSV, toGrid, fromGrid } from '../src/index.js';
import { SAMPLE_ROWS } from './sample.js';

const ROWS = 60;
const COLS = 12;

const state = {
  workbook: new Workbook(),
  row: 0,
  col: 0,
  editing: false,
};

const grid = document.getElementById('grid');
const addrEl = document.getElementById('addr');
const formulaEl = document.getElementById('formula');
const statusEl = document.getElementById('status');

function buildGrid() {
  const thead = grid.querySelector('thead');
  const tbody = grid.querySelector('tbody');
  thead.innerHTML = '';
  tbody.innerHTML = '';
  const headRow = document.createElement('tr');
  const corner = document.createElement('th');
  corner.className = 'corner';
  headRow.appendChild(corner);
  for (let c = 0; c < COLS; c++) {
    const th = document.createElement('th');
    th.textContent = indexToCol(c);
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  for (let r = 0; r < ROWS; r++) {
    const tr = document.createElement('tr');
    const num = document.createElement('td');
    num.className = 'rownum';
    num.textContent = String(r + 1);
    tr.appendChild(num);
    for (let c = 0; c < COLS; c++) {
      const td = document.createElement('td');
      td.className = 'cell';
      td.dataset.row = String(r);
      td.dataset.col = String(c);
      td.addEventListener('mousedown', () => select(r, c));
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

function cellElement(row, col) {
  return grid.querySelector(`td.cell[data-row="${row}"][data-col="${col}"]`);
}

function render() {
  const sheet = state.workbook.sheet('Sheet1');
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const td = cellElement(r, c);
      if (!td) continue;
      const rec = sheet.cells.get(`${r}:${c}`);
      const value = state.workbook.getCell('Sheet1', r, c);
      td.classList.remove('num', 'err', 'bool', 'sel', 'formula');
      td.textContent = value.t === 'z' ? '' : displayValue(value);
      if (value.t === 'n') td.classList.add('num');
      if (value.t === 'e') td.classList.add('err');
      if (value.t === 'b') td.classList.add('bool');
      if (rec && rec.formula) td.classList.add('formula');
      if (r === state.row && c === state.col) td.classList.add('sel');
    }
  }
  addrEl.textContent = cellName(state.row, state.col);
  const rec = sheet.cells.get(`${state.row}:${state.col}`);
  formulaEl.value = rec ? rec.input : '';
}

function displayValue(value) {
  if (value.t === 'e') return value.v;
  if (value.t === 'b') return value.v ? 'TRUE' : 'FALSE';
  if (value.t === 'n') return formatNumber(value.v);
  return value.v;
}

function formatNumber(n) {
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toPrecision(12)));
}

function select(row, col) {
  state.row = Math.max(0, Math.min(ROWS - 1, row));
  state.col = Math.max(0, Math.min(COLS - 1, col));
  render();
  formulaEl.focus();
}

function commit(value) {
  state.workbook.setCell('Sheet1', state.row, state.col, value);
  const stats = state.workbook.recalculate();
  render();
  statusEl.textContent = `recalculated ${stats.evaluated} formula${stats.evaluated === 1 ? '' : 's'} of ${stats.dirty} dirty node${stats.dirty === 1 ? '' : 's'}`;
}

function commitAndMove(rowDelta, colDelta) {
  const value = formulaEl.value;
  const row = state.row;
  const col = state.col;
  commit(value);
  select(row + rowDelta, col + colDelta);
}

formulaEl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    commitAndMove(1, 0);
  } else if (event.key === 'Escape') {
    render();
  } else if (event.key === 'Tab') {
    event.preventDefault();
    commitAndMove(0, event.shiftKey ? -1 : 1);
  }
});

document.addEventListener('keydown', (event) => {
  if (document.activeElement === formulaEl) return;
  if (event.key === 'ArrowDown') { event.preventDefault(); select(state.row + 1, state.col); }
  else if (event.key === 'ArrowUp') { event.preventDefault(); select(state.row - 1, state.col); }
  else if (event.key === 'ArrowLeft') { event.preventDefault(); select(state.row, state.col - 1); }
  else if (event.key === 'ArrowRight') { event.preventDefault(); select(state.row, state.col + 1); }
  else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    commit('');
  } else if (event.key.length === 1 || event.key === '=') {
    formulaEl.focus();
    formulaEl.value = event.key;
  }
});

document.getElementById('commit').addEventListener('click', () => commitAndMove(1, 0));

document.getElementById('clear').addEventListener('click', () => {
  state.workbook = new Workbook();
  render();
  statusEl.textContent = 'cleared';
});

document.getElementById('sample').addEventListener('click', () => {
  loadSample();
});

document.getElementById('export').addEventListener('click', () => {
  const csv = toCSV(toGrid(state.workbook, 'Sheet1'));
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sheet.csv';
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = 'exported sheet.csv';
});

document.getElementById('import').addEventListener('click', () => {
  document.getElementById('file').click();
});

document.getElementById('file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const text = await file.text();
  const rows = parseCSV(text);
  state.workbook = new Workbook();
  fromGrid(state.workbook, 'Sheet1', rows);
  render();
  statusEl.textContent = `imported ${rows.length} rows`;
  event.target.value = '';
});

function loadSample() {
  const wb = new Workbook();
  fromGrid(wb, 'Sheet1', SAMPLE_ROWS);
  state.workbook = wb;
  state.row = 1;
  state.col = 3;
  render();
  statusEl.textContent = `sample loaded: ${wb.stats.evaluated} formulas evaluated`;
}

buildGrid();
loadSample();
formulaEl.focus();
