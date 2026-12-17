const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { TEST_DATABASE_NAME } = require('../src/config/testDatabase');
const { pool } = require('../src/config/database');
const authors = require('../src/models/authorModel');
const books = require('../src/models/bookModel');
const members = require('../src/models/memberModel');
const {
  getAllLoans,
  getLoanById,
  createLoan,
  updateLoan,
  returnLoan,
  deleteLoan,
} = require('../src/models/loanModel');

function formatSqlDate(value) {
  if (value instanceof Date) {
    const pad = (part) => String(part).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

async function main() {
  const failures = [];
  let authorId;
  let bookId;
  let secondBookId;
  let memberId;
  let userId;
  let loanId;
  let secondLoanId;
  let reborrowedLoanIds = [];
  let initialLoanDates;
  const marker = randomUUID().replaceAll('-', '').slice(0, 20);

  async function runTest(name, action) {
    try {
      await action();
      console.log(`PASS - ${name}`);
      return true;
    } catch (error) {
      failures.push({ name, error });
      console.error(`FAIL - ${name}: ${error.message}`);
      return false;
    }
  }

  function makeValidLoan() {
    assert.ok(Number.isInteger(memberId) && memberId > 0);
    assert.ok(Number.isInteger(bookId) && bookId > 0);
    assert.ok(Number.isInteger(userId) && userId > 0);
    return {
      status: ' Borrowed ',
      id_member: memberId,
      id_book: bookId,
      id_user: userId,
    };
  }

  try {
    const databaseIsCorrect = await runTest(
      'configuration de la base de test isolée',
      async () => {
        assert.equal(process.env.DB_NAME, TEST_DATABASE_NAME);
      },
    );

    if (databaseIsCorrect) {
      await runTest('getAllLoans retourne une liste', async () => {
        const loans = await getAllLoans();
        assert.ok(Array.isArray(loans));
      });

      await runTest('création de l’auteur de référence', async () => {
        authorId = await authors.createAuthor({
          first_name: `Loan${marker}`,
          last_name: 'Test',
        });
        assert.ok(Number.isInteger(authorId) && authorId > 0);
      });

      await runTest('création du livre de référence', async () => {
        assert.ok(authorId);
        bookId = await books.createBook({
          title: `Loan test ${marker}`,
          isbn: marker,
          inventory_code: `LOAN-${marker}`,
          id_author: authorId,
        });
        assert.ok(Number.isInteger(bookId) && bookId > 0);
      });

      await runTest('création du second livre de référence', async () => {
        assert.ok(authorId);
        secondBookId = await books.createBook({
          title: `Loan test second ${marker}`,
          isbn: `${marker.slice(0, 18)}B`,
          inventory_code: `LOAN2-${marker}`,
          id_author: authorId,
        });
        assert.ok(Number.isInteger(secondBookId) && secondBookId > 0);
      });

      await runTest('création du membre de référence', async () => {
        memberId = await members.createMember({
          first_name: `Loan${marker}`,
          last_name: 'Test',
          email: `loan.${marker}@example.com`,
          registration_date: '2024-01-01',
          status: 'Active',
        });
        assert.ok(Number.isInteger(memberId) && memberId > 0);
      });

      await runTest('création de l’utilisateur de référence', async () => {
        const [result] = await pool.execute(
          `INSERT INTO \`USER\` (first_name, last_name, email, password_hash, role, status)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `Loan${marker}`,
            'Test',
            `loan.user.${marker}@example.com`,
            `test-hash-${marker}`,
            'Test',
            'Active',
          ],
        );
        userId = result.insertId;
        assert.ok(Number.isInteger(userId) && userId > 0);
      });

      await runTest('createLoan calcule due_date à 14 jours', async () => {
        loanId = await createLoan({
          ...makeValidLoan(),
          loan_date: '2024-02-20',
        });
        assert.ok(Number.isInteger(loanId) && loanId > 0);

        const loan = await getLoanById(loanId);
        const [dates] = await pool.execute(
          `SELECT CURRENT_DATE AS loan_date,
                  DATE_ADD(CURRENT_DATE, INTERVAL 14 DAY) AS due_date`,
        );
        initialLoanDates = {
          loan_date: formatSqlDate(dates[0].loan_date),
          due_date: formatSqlDate(dates[0].due_date),
        };
        assert.equal(formatSqlDate(loan.loan_date), initialLoanDates.loan_date);
        assert.equal(formatSqlDate(loan.due_date), initialLoanDates.due_date);
        assert.equal(loan.status, 'Borrowed');
        assert.equal(loan.return_date, null);
      });

      await runTest('getLoanById retrouve l’emprunt créé', async () => {
        assert.ok(loanId);
        const loan = await getLoanById(loanId);
        assert.equal(loan.id_loan, loanId);
        assert.equal(loan.id_member, memberId);
        assert.equal(loan.id_book, bookId);
        assert.equal(loan.id_user, userId);
      });

      await runTest('un livre déjà emprunté refuse un nouvel emprunt', async () => {
        await assert.rejects(
          () => createLoan(makeValidLoan()),
          (error) => error.code === 'ACTIVE_LOAN_EXISTS',
        );
      });

      await runTest('deleteLoan refuse un emprunt non clôturé', async () => {
        assert.ok(loanId);
        await assert.rejects(
          () => deleteLoan(loanId),
          (error) => error.code === 'LOAN_DELETION_DISABLED',
        );
      });

      await runTest('création d’un emprunt actif pour un autre livre', async () => {
        assert.ok(secondBookId);
        secondLoanId = await createLoan({
          ...makeValidLoan(),
          id_book: secondBookId,
        });
        assert.ok(Number.isInteger(secondLoanId) && secondLoanId > 0);
      });

      await runTest('updateLoan refuse un livre déjà emprunté', async () => {
        assert.ok(loanId);
        assert.ok(secondBookId);
        await assert.rejects(
          () => updateLoan(loanId, {
            ...makeValidLoan(),
            id_book: secondBookId,
          }),
          (error) => error.code === 'ACTIVE_LOAN_EXISTS',
        );
      });

      await runTest('updateLoan modifie l’emprunt sans modifier ses dates', async () => {
        assert.ok(loanId);
        assert.equal(
          await updateLoan(loanId, {
            ...makeValidLoan(),
            status: 'Renewed',
          }),
          true,
        );

        const loan = await getLoanById(loanId);
        assert.equal(formatSqlDate(loan.loan_date), initialLoanDates.loan_date);
        assert.equal(formatSqlDate(loan.due_date), initialLoanDates.due_date);
        assert.equal(loan.status, 'Renewed');
      });

      await runTest('returnLoan renseigne la date et le statut', async () => {
        assert.ok(loanId);
        assert.equal(await returnLoan(loanId), true);

        const loan = await getLoanById(loanId);
        const [rows] = await pool.execute(
          'SELECT CURRENT_DATE AS today',
        );
        assert.equal(formatSqlDate(loan.return_date), formatSqlDate(rows[0].today));
        assert.equal(loan.status, 'Returned');
      });

      await runTest('returnLoan refuse un deuxième retour', async () => {
        assert.ok(loanId);
        assert.equal(await returnLoan(loanId), false);
      });

      await runTest('createLoan refuse un membre inactif', async () => {
        const member = await members.getMemberById(memberId);
        assert.ok(member);

        try {
          await members.updateMember(memberId, { ...member, status: 'Inactive' });
          await assert.rejects(
            () => createLoan(makeValidLoan()),
            (error) => error.code === 'MEMBER_INACTIVE',
          );
        } finally {
          await members.updateMember(memberId, { ...member, status: 'Active' });
        }
      });

      await runTest('un livre peut être réemprunté après un retour effectif', async () => {
        const originalGetConnection = pool.getConnection;
        const acquiredConnections = [];
        let releaseBarrier;
        const connectionsAcquired = new Promise((resolve) => {
          releaseBarrier = resolve;
        });

        pool.getConnection = async function (...args) {
          const connection = await originalGetConnection.apply(this, args);
          acquiredConnections.push(connection);
          if (acquiredConnections.length === 2) {
            releaseBarrier();
          }
          await connectionsAcquired;
          return connection;
        };

        try {
          const attempts = await Promise.allSettled([
            createLoan(makeValidLoan()),
            createLoan(makeValidLoan()),
          ]);
          const created = attempts.filter((result) => result.status === 'fulfilled');
          const conflicts = attempts.filter((result) => result.status === 'rejected');
          reborrowedLoanIds = created.map((result) => result.value);

          assert.equal(acquiredConnections.length, 2);
          assert.notStrictEqual(acquiredConnections[0], acquiredConnections[1]);
          assert.equal(created.length, 1);
          assert.equal(conflicts.length, 1);
          assert.equal(conflicts[0].reason.code, 'ACTIVE_LOAN_EXISTS');
        } finally {
          pool.getConnection = originalGetConnection;
        }
      });

      await runTest('un rollback échoué détruit la connexion et conserve les erreurs', async () => {
        const originalGetConnection = pool.getConnection;
        const queryError = new Error('Échec de la requête.');
        const rollbackError = new Error('Échec du rollback.');
        const connectionCalls = [];
        let queryCount = 0;

        pool.getConnection = async () => ({
          beginTransaction: async () => {},
          execute: async () => {
            queryCount += 1;
            if (queryCount === 1) {
              return [[{ id_book: bookId }], []];
            }
            if (queryCount === 2) {
              return [[], []];
            }
            if (queryCount === 3) {
              return [[{ status: 'Active' }], []];
            }
            throw queryError;
          },
          rollback: async () => {
            connectionCalls.push('rollback');
            throw rollbackError;
          },
          destroy: () => connectionCalls.push('destroy'),
          release: () => connectionCalls.push('release'),
        });

        try {
          await assert.rejects(
            () => createLoan(makeValidLoan()),
            (error) => {
              assert.ok(error instanceof AggregateError);
              assert.deepEqual(error.errors, [queryError, rollbackError]);
              return true;
            },
          );
          assert.deepEqual(connectionCalls, ['rollback', 'destroy']);
        } finally {
          pool.getConnection = originalGetConnection;
        }
      });

      await runTest('updateLoan refuse un état de retour incohérent', async () => {
        assert.ok(loanId);
        await assert.rejects(
          () => updateLoan(loanId, {
            ...makeValidLoan(),
            status: 'Returned',
            return_date: null,
          }),
          (error) =>
            error instanceof TypeError && /return_date et status/.test(error.message),
        );
      });

      await runTest('deleteLoan conserve l’historique d’un emprunt retourné', async () => {
        assert.ok(loanId);
        await assert.rejects(
          () => deleteLoan(loanId),
          (error) => error.code === 'LOAN_DELETION_DISABLED',
        );
        const loan = await getLoanById(loanId);
        assert.ok(loan);
        assert.equal(loan.status, 'Returned');
      });

      await runTest('createLoan rejette un id_member invalide', async () => {
        await assert.rejects(
          () => createLoan({ ...makeValidLoan(), id_member: 0 }),
          (error) =>
            error instanceof TypeError && /id_member/.test(error.message),
        );
      });

      await runTest('createLoan rejette un id_book invalide', async () => {
        await assert.rejects(
          () => createLoan({ ...makeValidLoan(), id_book: 1.5 }),
          (error) =>
            error instanceof TypeError && /id_book/.test(error.message),
        );
      });

      await runTest('createLoan rejette un id_user invalide', async () => {
        await assert.rejects(
          () => createLoan({ ...makeValidLoan(), id_user: '1' }),
          (error) =>
            error instanceof TypeError && /id_user/.test(error.message),
        );
      });

      await runTest('createLoan rejette un statut vide', async () => {
        await assert.rejects(
          () => createLoan({ ...makeValidLoan(), status: '   ' }),
          (error) =>
            error instanceof TypeError && /status/.test(error.message),
        );
      });

      await runTest('createLoan refuse un emprunt déjà retourné', async () => {
        await assert.rejects(
          () => createLoan({ ...makeValidLoan(), status: 'Returned' }),
          (error) =>
            error instanceof TypeError && /déjà retourné/.test(error.message),
        );
      });
    }
  } finally {
    for (const [id, label] of [
      [loanId, 'nettoyage de l’emprunt de test'],
      [secondLoanId, 'nettoyage du second emprunt de test'],
      ...reborrowedLoanIds.map((id) => [id, 'nettoyage du réemprunt de test']),
    ]) {
      if (id === undefined) {
        continue;
      }

      try {
        // Teardown removes only this fixture; application logic keeps loan history.
        const [result] = await pool.execute(
          `DELETE FROM LOAN
           WHERE id_loan = ? AND id_member = ? AND id_book IN (?, ?) AND id_user = ?`,
          [id, memberId, bookId, secondBookId, userId],
        );
        assert.equal(result.affectedRows, 1);
        console.log(`PASS - ${label}`);
      } catch (error) {
        failures.push({ name: label, error });
        console.error(`FAIL - ${label}: ${error.message}`);
      }
    }

    if (memberId !== undefined) {
      try {
        const member = await members.getMemberById(memberId);
        if (member !== null) {
          await members.deleteMember(memberId);
        }
        console.log('PASS - nettoyage du membre de test');
      } catch (error) {
        failures.push({ name: 'nettoyage du membre de test', error });
        console.error(`FAIL - nettoyage du membre de test: ${error.message}`);
      }
    }

    if (bookId !== undefined) {
      try {
        const book = await books.getBookById(bookId);
        if (book !== null) {
          await books.deleteBook(bookId);
        }
        console.log('PASS - nettoyage du livre de test');
      } catch (error) {
        failures.push({ name: 'nettoyage du livre de test', error });
        console.error(`FAIL - nettoyage du livre de test: ${error.message}`);
      }
    }

    if (secondBookId !== undefined) {
      try {
        const book = await books.getBookById(secondBookId);
        if (book !== null) {
          await books.deleteBook(secondBookId);
        }
        console.log('PASS - nettoyage du second livre de test');
      } catch (error) {
        failures.push({ name: 'nettoyage du second livre de test', error });
        console.error(`FAIL - nettoyage du second livre de test: ${error.message}`);
      }
    }

    if (authorId !== undefined) {
      try {
        const author = await authors.getAuthorById(authorId);
        if (author !== null) {
          await authors.deleteAuthor(authorId);
        }
        console.log('PASS - nettoyage de l’auteur de test');
      } catch (error) {
        failures.push({ name: 'nettoyage de l’auteur de test', error });
        console.error(`FAIL - nettoyage de l’auteur de test: ${error.message}`);
      }
    }

    if (userId !== undefined) {
      try {
        await pool.execute('DELETE FROM `USER` WHERE id_user = ?', [userId]);
        console.log('PASS - nettoyage de l’utilisateur de test');
      } catch (error) {
        failures.push({ name: 'nettoyage de l’utilisateur de test', error });
        console.error(`FAIL - nettoyage de l’utilisateur de test: ${error.message}`);
      }
    }

    try {
      await pool.end();
    } catch (error) {
      failures.push({ name: 'fermeture du pool MySQL', error });
      console.error(`FAIL - fermeture du pool MySQL: ${error.message}`);
    }
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} test(s) en échec.`);
    process.exitCode = 1;
  } else {
    console.log('\nTous les tests ont réussi.');
  }
}

main().catch((error) => {
  console.error(`Échec inattendu des tests: ${error.message}`);
  process.exitCode = 1;
});
