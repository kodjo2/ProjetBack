const assert = require('node:assert/strict');
const test = require('node:test');
const {
  TEST_DATABASE_NAME,
  assertTestDatabaseName,
} = require('../src/config/testDatabase');
const { testSchemaSql } = require('../scripts/runTests');

test('allows only the explicitly authorized MySQL test database', () => {
  assert.equal(assertTestDatabaseName(TEST_DATABASE_NAME), TEST_DATABASE_NAME);

  for (const databaseName of [
    'library_manager',
    'library_manager_test_other',
    'another_test_database',
    undefined,
  ]) {
    assert.throws(() => assertTestDatabaseName(databaseName));
  }
});

test('test schema SQL cannot select or create another database', () => {
  const schemaSql = testSchemaSql();

  assert.doesNotMatch(schemaSql, /\bUSE\s+`?[\w]+`?\s*;/i);
  assert.doesNotMatch(schemaSql, /\bCREATE\s+DATABASE\b/i);
  assert.match(schemaSql, /DROP TABLE IF EXISTS LOAN/i);
});
