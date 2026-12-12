# formulabook

A spreadsheet calculation engine: parse Excel formulas, build a dependency graph,
recalculate only what changed. It runs in Node and in the browser with no build
step and no dependencies.

Live demo: **https://shamilhabeebnelli.github.io/formulabook/**

Type in a cell, start with `=` for a formula, and watch the status bar tell you
how many formulas were recalculated for that edit. Editing one input in the
sample sheet recalculates four cells out of twenty, not the whole grid.

## Why another one

I read the field before writing anything:

- **HyperFormula** (Handsontable, 2,845 stars, ~99 MB repo) is the reference for
  correctness: its docs describe a dependency graph with a separate node per
  range plus optimizations for large ranges, and a long list of Excel-compatible
  value types. It is excellent and it is enormous.
- **fast-formula-parser** (525 stars, LL(1) parser, 280 functions, 291 KB
  minified) has been absorbed into the SheetXL project, and its own README now
  points people at the successor package.
- **Formula.js** (826 stars) is a function library. It has no graph and no
  recalculation, so evaluation order is your problem.
- **Luckysheet** (16.6k stars) is archived; **x-spreadsheet** (14.5k stars) last
  shipped in 2024.

So the choice is a whole spreadsheet application, a monorepo, or a bag of
functions. formulabook is the small middle: the calculation core alone, correct
about the things spreadsheets get wrong, small enough to read in an afternoon.

## What it does

```js
import { Workbook } from 'formulabook';

const wb = new Workbook();
wb.setA1('Sheet1', 'A1', '12');
wb.setA1('Sheet1', 'A2', '3.5');
wb.setA1('Sheet1', 'A3', '=A1*A2');
wb.setA1('Sheet1', 'A4', '=IF(A3>40,"bulk","single")');
wb.recalculate({ full: true });

wb.getDisplay('Sheet1', 2, 0);
```

The last edit reports what it touched:

```js
wb.setA1('Sheet1', 'A1', '100');
wb.recalculate();
```

```js
{ evaluated: 2, dirty: 4, cycles: 0, recalculations: 2 }
```

Four nodes in the dirty subgraph, two formulas actually re-evaluated. Literals
and unaffected branches cost nothing.

## Design

**Tokenizer** (`src/tokenizer.js`) reads numbers in every form, strings with
`""` escapes, cell references with `$` markers, sheet-qualified references
including quoted names with spaces, error literals, functions, booleans, and the
operator set `+ - * / ^ & % = <> < > <= >=`.

**Parser** (`src/parser.js`) is a precedence climbing parser: references bind
tightest, then negation, percent, power (right associative), multiply and divide,
add and subtract, concatenation, and comparisons last. Ranges are built from two
references and normalized, so `B3:A1` is the same box as `A1:B3`. It also
collects the references a formula depends on, which is what feeds the graph.

**Values** (`src/values.js`) models number, text, boolean, blank, error, range
and array, with the coercion rules that make spreadsheets feel like spreadsheets:
`1+"2"` is 3, `1+"a"` is `#VALUE!`, text sorts after numbers and before
booleans, `"1"=1` is FALSE, blanks compare as zero against numbers and as empty
text against text.

**Graph** (`src/graph.js`) keeps two kinds of node: cells and ranges. A formula
that reads `SUM(A1:A100)` depends on one range node, and each cell in that box
depends on the range node. Editing any cell in the box dirties the range, which
dirties the formula. That is how a 100 cell range stays cheap when one cell
changes, and it is the same trick HyperFormula documents.

**Engine** (`src/engine.js`) stores cells, links formulas to the graph, and
recalculates in topological order over the dirty subgraph only. A back edge in
that order is a cycle: every node on it gets `#CYCLE!`. Volatile functions
(`TODAY`, `NOW`) are tracked per cell and always recalculated. `IF`, `IFS`,
`IFERROR`, `IFNA`, `SWITCH`, `AND`, `OR` and `CHOOSE` take thunks, so the branch
that is not taken is never evaluated and its errors never leak:
`=IF(A1=0,"zero",1/A1)` returns `zero` when A1 is 0.

## Excel behaviours worth naming

- `#DIV/0!`, `#N/A`, `#NAME?`, `#NUM!`, `#REF!`, `#VALUE!`, `#NULL!`, `#CYCLE!`,
  `#ERROR!` as first class values that propagate through dependents.
- Operator precedence and the mixed type ordering used for comparisons.
- Lazy branches in `IF` and friends.
- `SUM` ignores text inside a range but converts a numeric string argument.
- The 1900 leap year bug: serial 1 is 1900-01-01, serial 59 is 1900-02-28,
  serial 60 does not exist, serial 61 is 1900-03-01.
- `ROUND` rounds half away from zero; `ROUNDUP` and `ROUNDDOWN` do not.

## API

```js
import { Workbook, fromGrid, toGrid, toCSV, parseCSV, serialize, deserialize } from 'formulabook';

const wb = new Workbook({ sheet: 'Sheet1', now: Date.now() });
wb.addSheet('Costs');
wb.setCell('Sheet1', row, col, input);
wb.setA1('Sheet1', 'B2', '=A1*2');
wb.getCell('Sheet1', 1, 1);
wb.getA1('Sheet1', 'B2');
wb.getDisplay('Sheet1', 1, 1);
wb.clearCell('Sheet1', 1, 1);
const stats = wb.recalculate();
```

- `recalculate({ full: true })` rebuilds every formula, otherwise only the dirty
  subgraph is recalculated.
- `serialize` and `deserialize` store a workbook as JSON with a version field.
- `toGrid`, `fromGrid`, `toCSV` and `parseCSV` move between sheets and text.

## Functions

101 of them. `ABS AND AVERAGE AVERAGEIF CEILING CHAR CHOOSE CODE COLUMN COLUMNS
CONCAT CONCATENATE COUNT COUNTA COUNTBLANK COUNTIF DATE DATEVALUE DAY DAYS EDATE
EOMONTH ERROR.TYPE EXACT EXP FALSE FIND FLOOR GCD HLOOKUP IF IFERROR IFNA IFS
INDEX INT ISBLANK ISERR ISERROR ISLOGICAL ISNA ISNUMBER ISTEXT LARGE LCM LEFT LEN
LN LOG LOG10 LOOKUP LOWER MATCH MAX MEDIAN MID MIN MOD MONTH MROUND NA NOT NOW OR
PI POWER PRODUCT PROPER QUOTIENT REPLACE REPT RIGHT ROUND ROUNDDOWN ROUNDUP ROW
ROWS SEARCH SIGN SMALL SQRT STDEV SUBSTITUTE SUM SUMIF SUMPRODUCT SUMSQ SWITCH T
TEXTJOIN TODAY TRIM TRUE TRUNC UPPER VALUE VAR VLOOKUP WEEKDAY XOR YEAR`

Adding one is a single call:

```js
import { define } from 'formulabook';
```

## Tests

```sh
node --test
```

91 tests, 380 assertions, covering the tokenizer, parser, address arithmetic,
value coercion, the graph, incremental recalculation, cycles, every function
group, CSV, workbook persistence, and the demo sheet itself.

## License

GPL-3.0-or-later. See `COPYING` and `COPYING.lesser`.

Copyright (C) 2026 Shamil Habeeb Nelli
