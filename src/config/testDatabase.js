const TEST_DATABASE_NAME = 'library_manager_test';

function assertTestDatabaseName(databaseName) {
  if (
    typeof databaseName !== 'string' ||
    databaseName !== TEST_DATABASE_NAME ||
    databaseName === 'library_manager'
  ) {
    throw new Error(
      `Les tests MySQL sont autorisés uniquement sur ${TEST_DATABASE_NAME}.`,
    );
  }

  return databaseName;
}

module.exports = { TEST_DATABASE_NAME, assertTestDatabaseName };
