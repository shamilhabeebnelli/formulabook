import './functions.js';
import './functions-logic.js';
import './functions-text.js';
import './functions-lookup.js';
import './functions-date.js';

export { getFunction, functionNames } from './functions.js';

export const VOLATILE = new Set(['TODAY', 'NOW', 'RAND', 'RANDBETWEEN']);
