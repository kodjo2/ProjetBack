require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const mysql = require('mysql2/promise');
const { assertTestDatabaseName } = require('../src/config/testDatabase');

const unitTestFiles = [
  'adminRecovery.test.js',
  'testDatabaseConfig.test.js',
];

const integrationTestFiles = [
  'authorModel.test.js',
  'bookModel.test.js',
  'memberModel.test.js',
  'loanModel.test.js',
  'userModel.test.js',
  'authApi.test.js',
];

function connectionOptions(databaseName) {
  return {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: databaseName,
    multipleStatements: true,
  };
}

function testSchemaSql() {
  const mldPath = path.join(__dirname, '..', 'Library_Manager_API_MLD.sql');
  const source = fs.readFileSync(mldPath, 'utf8');
  const withoutDatabaseSelection = source
    .replace(
      /^\s*CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS\s+`?library_manager`?(?:\s+CHARACTER\s+SET\s+\w+)?(?:\s+COLLATE\s+\w+)?\s*;\s*$/im,
      '',
    )
    .replace(/^\s*USE\s+`?library_manager`?\s*;\s*$/im, '');

  const containsDatabaseSelection =
    /\b(?:USE\s+`?[\w]+`?\s*;|CREATE\s+DATABASE\b)/i.test(
      withoutDatabaseSelection,
    );
  if (containsDatabaseSelection) {
    throw new Error('Le schéma de test contient une sélection de base non sûre.');
  }
  return withoutDatabaseSelection;
}

function runTestFiles(testFiles, databaseName) {
  for (const testFile of testFiles) {
    const testPath = path.join(__dirname, '..', 'tests', testFile);
    const result = spawnSync(process.execPath, [testPath], {
      env: {
        ...process.env,
        DB_NAME: databaseName,
        NODE_ENV: 'test',
        TEST_DB_NAME: databaseName,
      },
      stdio: 'inherit',
    });

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
      return false;
    }
  }
  return true;
}

async function main() {
  let databaseName;
  let connection;

  try {
    databaseName = assertTestDatabaseName(process.env.TEST_DB_NAME);
    if (!runTestFiles(unitTestFiles, databaseName)) {
      return;
    }

    const schemaSql = testSchemaSql();
    connection = await mysql.createConnection(connectionOptions(databaseName));

    const [databaseRows] = await connection.query(
      'SELECT DATABASE() AS database_name',
    );
    if (databaseRows[0]?.database_name !== databaseName) {
      throw new Error('La base isolée de test n’est pas sélectionnée.');
    }

    await connection.query(schemaSql);
    console.log(`Schéma de test réinitialisé dans ${databaseName}.`);
    await connection.end();
    connection = undefined;
    runTestFiles(integrationTestFiles, databaseName);
  } catch (error) {
    console.error(
      `Échec de la suite sur la base de test isolée ${databaseName || '(non configurée)'} ` +
        `(code: ${error.code || 'inconnu'}): ${error.message}`,
    );
    process.exitCode = 1;
  } finally {
    if (connection) {
      try {
        await connection.end();
      } catch (error) {
        console.error(
          `Impossible de fermer la connexion de test (code: ${error.code || 'inconnu'}).`,
        );
        process.exitCode = 1;
      }
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(
      `Erreur inattendue du runner de tests (code: ${error.code || 'inconnu'}).`,
    );
    process.exitCode = 1;
  });
}

module.exports = { testSchemaSql };
