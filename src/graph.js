import { parseKey, isRangeKey, cellKey } from './address.js';

export class DependencyGraph {
  constructor() {
    this.precedents = new Map();
    this.dependents = new Map();
  }

  link(cell, cells, ranges) {
    this.unlink(cell);
    const entry = { cells: new Set(cells), ranges: new Map() };
    for (const c of cells) {
      this.addDependent(c, cell);
    }
    for (const r of ranges) {
      const key = r.key;
      entry.ranges.set(key, r);
      this.addDependent(key, cell);
      for (const inside of r.cells) {
        this.addDependent(inside, key);
      }
    }
    this.precedents.set(cell, entry);
  }

  unlink(cell) {
    const entry = this.precedents.get(cell);
    if (!entry) return;
    for (const c of entry.cells) this.removeDependent(c, cell);
    for (const key of entry.ranges.keys()) {
      this.removeDependent(key, cell);
    }
    this.precedents.delete(cell);
  }

  addDependent(from, to) {
    let set = this.dependents.get(from);
    if (!set) {
      set = new Set();
      this.dependents.set(from, set);
    }
    set.add(to);
  }

  removeDependent(from, to) {
    const set = this.dependents.get(from);
    if (!set) return;
    set.delete(to);
    if (set.size === 0) this.dependents.delete(from);
  }

  dependentsOf(key) {
    return this.dependents.get(key) || new Set();
  }

  precedentsOf(cell) {
    const entry = this.precedents.get(cell);
    if (!entry) return { cells: [], ranges: [] };
    return { cells: [...entry.cells], ranges: [...entry.ranges.values()] };
  }

  dirtyClosure(seeds) {
    const dirty = new Set();
    const stack = [];
    for (const s of seeds) {
      if (!dirty.has(s)) {
        dirty.add(s);
        stack.push(s);
      }
    }
    while (stack.length > 0) {
      const key = stack.pop();
      for (const dep of this.dependentsOf(key)) {
        if (!dirty.has(dep)) {
          dirty.add(dep);
          stack.push(dep);
        }
      }
    }
    return dirty;
  }

  order(dirty) {
    const state = new Map();
    const stack = [];
    const order = [];
    const cycles = new Set();

    const visit = (key) => {
      const s = state.get(key);
      if (s === 2) return;
      if (s === 1) {
        const at = stack.indexOf(key);
        for (let i = at; i < stack.length; i++) cycles.add(stack[i]);
        return;
      }
      state.set(key, 1);
      stack.push(key);
      const prec = this.precedents.get(key);
      if (prec) {
        for (const c of prec.cells) {
          if (dirty.has(c)) visit(c);
        }
        for (const r of prec.ranges.values()) {
          for (const inside of r.cells) {
            if (dirty.has(inside)) visit(inside);
          }
        }
      }
      stack.pop();
      state.set(key, 2);
      order.push(key);
    };

    for (const key of dirty) visit(key);
    return { order, cycles };
  }

  rangeKeysFor(sheet, row, col) {
    const out = [];
    for (const [key, set] of this.dependents) {
      if (!isRangeKey(key)) continue;
      const parsed = parseKey(key);
      if (parsed.sheet !== sheet) continue;
      if (row < parsed.r1 || row > parsed.r2) continue;
      if (col < parsed.c1 || col > parsed.c2) continue;
      out.push(key);
    }
    return out;
  }

  static cellsInBox(box) {
    const out = [];
    for (let r = box.r1; r <= box.r2; r++) {
      for (let c = box.c1; c <= box.c2; c++) {
        out.push(cellKey(box.sheet, r, c));
      }
    }
    return out;
  }
}
