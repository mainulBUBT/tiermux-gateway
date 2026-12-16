// Unit tests for the D1 statement splitter.
//
// The D1 binding has no exec()-style multi-statement call the migrations can
// use directly, so migrate.js hands the SQL through splitStatements. This is
// the one place a migration's prose can break the product: seen live, a
// semicolon INSIDE a comment ("must never overwrite this; see src/config.js")
// was split first and commented never, so "see src/config.js." opened the next
// statement and every request the worker served returned 500.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { splitStatements } from '../src/store/d1-store.js';

test('a semicolon inside a comment does not split or leak', () => {
  const parts = splitStatements(
    '-- fetch must never overwrite this; see src/config.js.\n' +
    'CREATE TABLE config (id INTEGER PRIMARY KEY);\n'
  );
  assert.equal(parts.length, 1, 'the comment and its statement are one piece');
  assert.match(parts[0], /^CREATE TABLE config/);
  assert.ok(!/see src/.test(parts[0]), 'no comment prose may reach the statement');
});

test('statement bodies and plain SQL still split on the terminator', () => {
  const parts = splitStatements(
    "CREATE TABLE a (v TEXT);\nINSERT INTO a VALUES ('x-y');\n"
  );
  assert.deepEqual(parts.length, 2);
  assert.match(parts[1], /INSERT INTO a/);
});

test('empty input and comment-only input produce nothing to run', () => {
  assert.deepEqual(splitStatements(''), []);
  assert.deepEqual(splitStatements('-- only a comment; with a semicolon\n'), []);
});
