import test from 'node:test';
import assert from 'node:assert/strict';
import { evalFormula as ev } from './helpers.js';
import { dateToSerial, serialToDate } from '../src/functions-date.js';

test('aggregates numbers', () => {
  assert.equal(ev('=SUM(1,2,3)'), '6');
  assert.equal(ev('=SUM(A1:A3)', { sheet: { A1: '1', A2: '2', A3: '3' } }), '6');
  assert.equal(ev('=SUM(A1:A2,10)', { sheet: { A1: '1', A2: '2' } }), '13');
  assert.equal(ev('=PRODUCT(2,3,4)'), '24');
  assert.equal(ev('=AVERAGE(2,4,6)'), '4');
  assert.equal(ev('=MIN(5,2,9)'), '2');
  assert.equal(ev('=MAX(5,2,9)'), '9');
  assert.equal(ev('=MEDIAN(1,2,3,4)'), '2.5');
  assert.equal(ev('=COUNT(1,"a",TRUE,A1)', { sheet: { A1: '4' } }), '2');
  assert.equal(ev('=COUNTA(1,"a",TRUE,A1)', { sheet: { A1: '4' } }), '4');
  assert.equal(ev('=SUMSQ(3,4)'), '25');
});

test('ignores text inside ranges when summing', () => {
  assert.equal(ev('=SUM(A1:A3)', { sheet: { A1: '1', A2: 'oops', A3: '2' } }), '3');
  assert.equal(ev('=AVERAGE(A1:A3)', { sheet: { A1: '2', A2: 'x', A3: '4' } }), '3');
});

test('rounds like a spreadsheet', () => {
  assert.equal(ev('=ROUND(2.5,0)'), '3');
  assert.equal(ev('=ROUND(-2.5,0)'), '-3');
  assert.equal(ev('=ROUND(1.2345,2)'), '1.23');
  assert.equal(ev('=ROUNDUP(1.231,2)'), '1.24');
  assert.equal(ev('=ROUNDDOWN(1.239,2)'), '1.23');
  assert.equal(ev('=INT(-1.5)'), '-2');
  assert.equal(ev('=TRUNC(-1.9)'), '-1');
  assert.equal(ev('=MROUND(7,5)'), '5');
  assert.equal(ev('=CEILING(7,5)'), '10');
  assert.equal(ev('=FLOOR(7,5)'), '5');
});

test('arithmetic operators and errors', () => {
  assert.equal(ev('=1/0'), '#DIV/0!');
  assert.equal(ev('=0/0'), '#DIV/0!');
  assert.equal(ev('=1+"2"'), '3');
  assert.equal(ev('=1+"a"'), '#VALUE!');
  assert.equal(ev('=2^10'), '1024');
  assert.equal(ev('=(-8)^0.5'), '#NUM!');
  assert.equal(ev('=MOD(-3,2)'), '1');
  assert.equal(ev('=MOD(3,0)'), '#DIV/0!');
  assert.equal(ev('=10%'), '0.1');
  assert.equal(ev('=2*50%'), '1');
});

test('text operators concatenate', () => {
  assert.equal(ev('="a"&"b"'), 'ab');
  assert.equal(ev('="n="&5'), 'n=5');
  assert.equal(ev('="x"&TRUE'), 'xTRUE');
  assert.equal(ev('=1&2'), '12');
});

test('comparisons order mixed types', () => {
  assert.equal(ev('=1<2'), 'TRUE');
  assert.equal(ev('=1=1'), 'TRUE');
  assert.equal(ev('=1<>1'), 'FALSE');
  assert.equal(ev('="a"="A"'), 'TRUE');
  assert.equal(ev('=1="1"'), 'FALSE');
  assert.equal(ev('="z"<1'), 'FALSE');
  assert.equal(ev('=TRUE>1'), 'TRUE');
});

test('IF only evaluates the branch it takes', () => {
  assert.equal(ev('=IF(TRUE,1,2)'), '1');
  assert.equal(ev('=IF(FALSE,1,2)'), '2');
  assert.equal(ev('=IF(A1=0,"zero",1/A1)', { sheet: { A1: '0' } }), 'zero');
  assert.equal(ev('=IF(A1=0,"zero",1/A1)', { sheet: { A1: '4' } }), '0.25');
  assert.equal(ev('=IF("TRUE",1,2)'), '1');
  assert.equal(ev('=IF("x",1,2)'), '#VALUE!');
});

test('logical functions', () => {
  assert.equal(ev('=AND(TRUE,TRUE)'), 'TRUE');
  assert.equal(ev('=AND(TRUE,FALSE)'), 'FALSE');
  assert.equal(ev('=OR(FALSE,FALSE)'), 'FALSE');
  assert.equal(ev('=OR(FALSE,TRUE)'), 'TRUE');
  assert.equal(ev('=NOT(TRUE)'), 'FALSE');
  assert.equal(ev('=XOR(TRUE,TRUE)'), 'FALSE');
  assert.equal(ev('=XOR(TRUE,FALSE)'), 'TRUE');
  assert.equal(ev('=IFS(FALSE,1,TRUE,2)'), '2');
  assert.equal(ev('=IFS(FALSE,1)'), '#N/A');
  assert.equal(ev('=SWITCH(2,1,"one",2,"two","other")'), 'two');
  assert.equal(ev('=SWITCH(9,1,"one","other")'), 'other');
  assert.equal(ev('=CHOOSE(2,"a","b","c")'), 'b');
  assert.equal(ev('=CHOOSE(9,"a")'), '#VALUE!');
});

test('error handling functions', () => {
  assert.equal(ev('=IFERROR(1/0,"bad")'), 'bad');
  assert.equal(ev('=IFERROR(4/2,"bad")'), '2');
  assert.equal(ev('=IFNA(NA(),"missing")'), 'missing');
  assert.equal(ev('=ISERROR(1/0)'), 'TRUE');
  assert.equal(ev('=ISERROR(1)'), 'FALSE');
  assert.equal(ev('=ISERR(NA())'), 'FALSE');
  assert.equal(ev('=ISNA(NA())'), 'TRUE');
  assert.equal(ev('=ISBLANK(A9)'), 'TRUE');
  assert.equal(ev('=ISBLANK(A1)', { sheet: { A1: '1' } }), 'FALSE');
  assert.equal(ev('=ISNUMBER(1)'), 'TRUE');
  assert.equal(ev('=ISTEXT("a")'), 'TRUE');
  assert.equal(ev('=ISLOGICAL(TRUE)'), 'TRUE');
  assert.equal(ev('=ERROR.TYPE(1/0)'), '2');
  assert.equal(ev('=ERROR.TYPE(NA())'), '7');
});

test('text functions', () => {
  assert.equal(ev('=LEN("hello")'), '5');
  assert.equal(ev('=LEFT("hello",2)'), 'he');
  assert.equal(ev('=RIGHT("hello",2)'), 'lo');
  assert.equal(ev('=MID("hello",2,3)'), 'ell');
  assert.equal(ev('=UPPER("ab")'), 'AB');
  assert.equal(ev('=LOWER("AB")'), 'ab');
  assert.equal(ev('=PROPER("hello world")'), 'Hello World');
  assert.equal(ev('=TRIM("  a   b  ")'), 'a b');
  assert.equal(ev('=REPT("ab",3)'), 'ababab');
  assert.equal(ev('=SUBSTITUTE("a-b-c","-","+")'), 'a+b+c');
  assert.equal(ev('=SUBSTITUTE("a-b-c","-","+",2)'), 'a-b+c');
  assert.equal(ev('=REPLACE("abcdef",2,3,"X")'), 'aXef');
  assert.equal(ev('=FIND("b","abc")'), '2');
  assert.equal(ev('=FIND("B","abc")'), '#VALUE!');
  assert.equal(ev('=SEARCH("B","abc")'), '2');
  assert.equal(ev('=EXACT("a","A")'), 'FALSE');
  assert.equal(ev('=CONCAT("a",1,TRUE)'), 'a1TRUE');
  assert.equal(ev('=CONCATENATE("a",1)'), 'a1');
  assert.equal(ev('=TEXTJOIN("-",TRUE,"a","","b")'), 'a-b');
  assert.equal(ev('=VALUE("12.5")'), '12.5');
  assert.equal(ev('=VALUE("x")'), '#VALUE!');
  assert.equal(ev('=CHAR(65)'), 'A');
  assert.equal(ev('=CODE("A")'), '65');
});

test('lookup functions', () => {
  const sheet = {
    A1: 'pen', B1: '3',
    A2: 'book', B2: '7',
    A3: 'lamp', B3: '11',
  };
  assert.equal(ev('=VLOOKUP("book",A1:B3,2,FALSE)', { sheet }), '7');
  assert.equal(ev('=VLOOKUP("nope",A1:B3,2,FALSE)', { sheet }), '#N/A');
  assert.equal(ev('=VLOOKUP("lamp",A1:B3,3,FALSE)', { sheet }), '#REF!');
  assert.equal(ev('=MATCH("lamp",A1:A3,0)', { sheet }), '3');
  assert.equal(ev('=MATCH("nope",A1:A3,0)', { sheet }), '#N/A');
  assert.equal(ev('=INDEX(B1:B3,2)', { sheet }), '7');
  assert.equal(ev('=INDEX(B1:B3,9)', { sheet }), '#REF!');
  assert.equal(ev('=HLOOKUP("x",A1:C2,2,FALSE)', { sheet: { A1: 'x', B1: 'y', C1: 'z', A2: '1', B2: '2', C2: '3' } }), '1');
  assert.equal(ev('=ROWS(A1:B3)', { sheet }), '3');
  assert.equal(ev('=COLUMNS(A1:B3)', { sheet }), '2');
});

test('criteria functions', () => {
  const sheet = { A1: '5', A2: '15', A3: '25', B1: 'a', B2: 'b', B3: 'a' };
  assert.equal(ev('=COUNTIF(A1:A3,">10")', { sheet }), '2');
  assert.equal(ev('=COUNTIF(B1:B3,"a")', { sheet }), '2');
  assert.equal(ev('=COUNTIF(A1:A3,"<>15")', { sheet }), '2');
  assert.equal(ev('=SUMIF(A1:A3,">10")', { sheet }), '40');
  assert.equal(ev('=SUMIF(B1:B3,"a",A1:A3)', { sheet }), '30');
  assert.equal(ev('=AVERAGEIF(A1:A3,">10")', { sheet }), '20');
});

test('date functions', () => {
  assert.equal(ev('=DATE(2026,12,12)'), String(dateToSerial(new Date(Date.UTC(2026, 11, 12)))));
  assert.equal(ev('=YEAR(DATE(2026,12,12))'), '2026');
  assert.equal(ev('=MONTH(DATE(2026,12,12))'), '12');
  assert.equal(ev('=DAY(DATE(2026,12,12))'), '12');
  assert.equal(ev('=DAYS(DATE(2026,12,12),DATE(2026,12,1))'), '11');
  assert.equal(ev('=EOMONTH(DATE(2026,2,10),0)'), String(dateToSerial(new Date(Date.UTC(2026, 1, 28)))));
  assert.equal(ev('=EDATE(DATE(2026,1,31),1)'), String(dateToSerial(new Date(Date.UTC(2026, 1, 28)))));
  assert.equal(ev('=WEEKDAY(DATE(2026,12,12))'), '7');
  assert.equal(ev('=TODAY()'), String(dateToSerial(new Date(Date.UTC(2026, 11, 12)))));
});

test('serial dates keep the 1900 leap bug', () => {
  assert.equal(dateToSerial(new Date(Date.UTC(1900, 0, 1))), 1);
  assert.equal(dateToSerial(new Date(Date.UTC(1900, 1, 28))), 59);
  assert.equal(dateToSerial(new Date(Date.UTC(1900, 2, 1))), 61);
  assert.equal(serialToDate(60), null);
  assert.equal(serialToDate(61).toISOString().slice(0, 10), '1900-03-01');
  assert.equal(serialToDate(1).toISOString().slice(0, 10), '1900-01-01');
});

test('SUMPRODUCT multiplies ranges pairwise', () => {
  assert.equal(ev('=SUMPRODUCT(A1:A2,B1:B2)', { sheet: { A1: '2', A2: '3', B1: '4', B2: '5' } }), '23');
});

test('function arity is enforced', () => {
  assert.equal(ev('=ABS(1,2)'), '#VALUE!');
  assert.equal(ev('=SUM()'), '#VALUE!');
  assert.equal(ev('=LEN()'), '#VALUE!');
});
