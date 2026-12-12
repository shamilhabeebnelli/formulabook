import { def, argNum } from './functions.js';
import { number, error, isError, isRange, isArray, toNumber } from './values.js';

const DAY_MS = 86400000;
const EPOCH = Date.UTC(1899, 11, 30);
const LEAP_BUG = Date.UTC(1900, 2, 1);

export function dateToSerial(date) {
  const t = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  let serial = Math.round((t - EPOCH) / DAY_MS);
  if (t < LEAP_BUG) serial -= 1;
  return serial;
}

export function serialToDate(serial) {
  if (serial === 60) return null;
  const shift = serial < 60 ? serial + 1 : serial;
  return new Date(EPOCH + shift * DAY_MS);
}

function serialArg(v) {
  const n = isRange(v) || isArray(v) ? error('#VALUE!') : toNumber(v);
  if (isError(n)) return n;
  const serial = Math.trunc(n.v);
  if (serial < 0) return error('#NUM!');
  return number(serial);
}

def('DATE', 3, 3, (args) => {
  const y = argNum(args, 0);
  if (isError(y)) return y;
  const m = argNum(args, 1);
  if (isError(m)) return m;
  const d = argNum(args, 2);
  if (isError(d)) return d;
  let year = Math.trunc(y.v);
  if (year < 1900 && year >= 0 && year < 1900) year += 1900;
  if (year < 0 || year > 9999) return error('#NUM!');
  const base = Date.UTC(year, 0, 1);
  const target = new Date(base);
  target.setUTCFullYear(year + Math.floor((Math.trunc(m.v) - 1) / 12));
  target.setUTCMonth(((Math.trunc(m.v) - 1) % 12 + 12) % 12);
  target.setUTCDate(1);
  target.setUTCDate(Math.trunc(d.v));
  const serial = dateToSerial(target);
  if (serial < 0) return error('#NUM!');
  return number(serial);
});

def('YEAR', 1, 1, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  return number(d.getUTCFullYear());
});

def('MONTH', 1, 1, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  return number(d.getUTCMonth() + 1);
});

def('DAY', 1, 1, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  return number(d.getUTCDate());
});

def('TODAY', 0, 0, (args, ctx) => {
  const now = new Date(ctx.now);
  return number(dateToSerial(now));
});

def('NOW', 0, 0, (args, ctx) => {
  const now = new Date(ctx.now);
  const serial = dateToSerial(now);
  const frac = (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds()) / 86400;
  return number(serial + frac);
});

def('WEEKDAY', 1, 2, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  const type = args.length > 1 ? Math.trunc(argNum(args, 1).v) : 1;
  const dow = d.getUTCDay();
  if (type === 1) return number(dow + 1);
  if (type === 2) return number(dow === 0 ? 7 : dow);
  if (type === 3) return number(dow === 0 ? 6 : dow - 1);
  return error('#NUM!');
});

def('DAYS', 2, 2, (args) => {
  const end = serialArg(args[0]);
  if (isError(end)) return end;
  const start = serialArg(args[1]);
  if (isError(start)) return start;
  return number(end.v - start.v);
});

def('EDATE', 2, 2, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const months = argNum(args, 1);
  if (isError(months)) return months;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  const day = d.getUTCDate();
  const target = new Date(d.getTime());
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + Math.trunc(months.v));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return number(dateToSerial(target));
});

def('EOMONTH', 2, 2, (args) => {
  const s = serialArg(args[0]);
  if (isError(s)) return s;
  const months = argNum(args, 1);
  if (isError(months)) return months;
  const d = serialToDate(s.v);
  if (!d) return error('#NUM!');
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(months.v) + 1, 0));
  return number(dateToSerial(target));
});

def('DATEVALUE', 1, 1, (args) => {
  const v = args[0];
  if (isRange(v) || isArray(v)) return error('#VALUE!');
  if (v.t === 'n') return v;
  if (v.t !== 's') return error('#VALUE!');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.v.trim());
  if (!m) return error('#VALUE!');
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return error('#VALUE!');
  return number(dateToSerial(d));
});
