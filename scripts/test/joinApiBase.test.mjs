import assert from 'node:assert/strict';
import { joinApiBase } from '../../src/lib/joinApiBase.js';

assert.equal(joinApiBase('', '/api/x'), '/api/x');                                  // web 同源
assert.equal(joinApiBase('https://uvera.ai', '/api/x'), 'https://uvera.ai/api/x');  // app
assert.equal(joinApiBase('https://uvera.ai/', '/api/x'), 'https://uvera.ai/api/x'); // base 尾斜杠
assert.equal(joinApiBase('https://uvera.ai', 'api/x'), 'https://uvera.ai/api/x');   // path 无前斜杠
console.log('joinApiBase: all pass');
