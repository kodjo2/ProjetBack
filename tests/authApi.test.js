require('dotenv').config();

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { TEST_DATABASE_NAME } = require('../src/config/testDatabase');
const { pool, testConnection } = require('../src/config/database');
const authors = require('../src/models/authorModel');
const books = require('../src/models/bookModel');
const members = require('../src/models/memberModel');
const userModel = require('../src/models/userModel');
const { app } = require('../src/server');
const { hashPassword } = require('../src/utils/passwords');

async function main() {
  const failures = [];
  const marker = randomUUID().replaceAll('-', '').slice(0, 20);
  const password = 'TestPassword123!';
  let adminId;
  let librarianId;
  let inactiveId;
  let createdUserId;
  let authorId;
  let bookId;
  let memberId;
  let loanId;
  let server;

  async function runTest(name, action) {
    try {
      await action();
      console.log(`PASS - ${name}`);
    } catch (error) {
      failures.push({ name, error });
      console.error(`FAIL - ${name}: ${error.message}`);
    }
  }

  try {
    assert.equal(process.env.DB_NAME, TEST_DATABASE_NAME);
    await testConnection();

    adminId = await userModel.createUser({
      first_name: 'Auth',
      last_name: 'Admin',
      email: `auth.admin.${marker}@example.com`,
      password_hash: await hashPassword(password),
      role: 'admin',
      status: 'Active',
    });
    librarianId = await userModel.createUser({
      first_name: 'Auth',
      last_name: 'Librarian',
      email: `auth.librarian.${marker}@example.com`,
      password_hash: await hashPassword(password),
      role: 'librarian',
      status: 'Active',
    });
    inactiveId = await userModel.createUser({
      first_name: 'Auth',
      last_name: 'Inactive',
      email: `auth.inactive.${marker}@example.com`,
      password_hash: await hashPassword(password),
      role: 'librarian',
      status: 'Inactive',
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function request(path, { method = 'GET', token, body, rawBody } = {}) {
      const headers = {};
      if (token) {
        headers.authorization = `Bearer ${token}`;
      }

      let requestBody;
      if (rawBody !== undefined) {
        headers['content-type'] = 'application/json';
        requestBody = rawBody;
      } else if (body !== undefined) {
        headers['content-type'] = 'application/json';
        requestBody = JSON.stringify(body);
      }

      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: requestBody,
      });
      return { status: response.status, body: await response.json() };
    }

    let adminToken;
    let librarianToken;

    await runTest('les routes métier refusent les requêtes anonymes', async () => {
      const response = await request('/api/books');
      assert.equal(response.status, 401);
    });

    await runTest('un jeton invalide est refusé', async () => {
      const response = await request('/api/books', { token: 'not-a-jwt' });
      assert.equal(response.status, 401);
    });

    await runTest('une connexion avec un mot de passe erroné échoue', async () => {
      const response = await request('/api/auth/login', {
        method: 'POST',
        body: {
          email: `auth.admin.${marker}@example.com`,
          password: 'WrongPassword123!',
        },
      });
      assert.equal(response.status, 401);
    });

    await runTest('un compte inactif ne peut pas se connecter', async () => {
      const response = await request('/api/auth/login', {
        method: 'POST',
        body: {
          email: `auth.inactive.${marker}@example.com`,
          password,
        },
      });
      assert.equal(response.status, 401);
    });

    await runTest('la connexion retourne un JWT sans hash', async () => {
      const response = await request('/api/auth/login', {
        method: 'POST',
        body: { email: `auth.admin.${marker}@example.com`, password },
      });
      assert.equal(response.status, 200);
      assert.equal(response.body.token_type, 'Bearer');
      assert.equal(typeof response.body.access_token, 'string');
      assert.equal('password_hash' in response.body.user, false);
      adminToken = response.body.access_token;
    });

    await runTest('le bibliothécaire peut accéder aux ressources métier', async () => {
      const login = await request('/api/auth/login', {
        method: 'POST',
        body: { email: `auth.librarian.${marker}@example.com`, password },
      });
      assert.equal(login.status, 200);
      librarianToken = login.body.access_token;

      const response = await request('/api/books', { token: librarianToken });
      assert.equal(response.status, 200);
      assert.ok(Array.isArray(response.body.books));
    });

    await runTest('les endpoints CRUD des auteurs, livres, membres et emprunts fonctionnent', async () => {
      const authorCreated = await request('/api/authors', {
        method: 'POST',
        token: librarianToken,
        body: { first_name: 'API', last_name: `Author${marker}` },
      });
      assert.equal(authorCreated.status, 201);
      authorId = authorCreated.body.id_author;

      const authorRead = await request(`/api/authors/${authorId}`, {
        token: librarianToken,
      });
      assert.equal(authorRead.status, 200);
      assert.equal(authorRead.body.author.last_name, `Author${marker}`);

      const authorUpdated = await request(`/api/authors/${authorId}`, {
        method: 'PUT',
        token: librarianToken,
        body: { first_name: 'API', last_name: `AuthorUpdated${marker}` },
      });
      assert.equal(authorUpdated.status, 200);

      const bookCreated = await request('/api/books', {
        method: 'POST',
        token: librarianToken,
        body: {
          title: `API book ${marker}`,
          inventory_code: `API-${marker}`,
          id_author: authorId,
        },
      });
      assert.equal(bookCreated.status, 201);
      bookId = bookCreated.body.id_book;

      const booksListed = await request('/api/books', { token: librarianToken });
      assert.equal(booksListed.status, 200);
      assert.ok(Array.isArray(booksListed.body.books));

      const bookUpdated = await request(`/api/books/${bookId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          title: `API book updated ${marker}`,
          inventory_code: `API-${marker}`,
          id_author: authorId,
        },
      });
      assert.equal(bookUpdated.status, 200);
      const bookRead = await request(`/api/books/${bookId}`, {
        token: librarianToken,
      });
      assert.equal(bookRead.body.book.title, `API book updated ${marker}`);

      const memberCreated = await request('/api/members', {
        method: 'POST',
        token: librarianToken,
        body: {
          first_name: 'API',
          last_name: 'Member',
          email: `auth.member.${marker}@example.com`,
          registration_date: '2026-01-01',
          status: 'Active',
        },
      });
      assert.equal(memberCreated.status, 201);
      memberId = memberCreated.body.id_member;

      const memberRead = await request(`/api/members/${memberId}`, {
        token: librarianToken,
      });
      assert.equal(memberRead.status, 200);

      const memberUpdated = await request(`/api/members/${memberId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          first_name: 'API',
          last_name: 'Member Updated',
          email: `auth.member.${marker}@example.com`,
          registration_date: '2026-01-01',
          status: 'Active',
        },
      });
      assert.equal(memberUpdated.status, 200);

      const loanCreated = await request('/api/loans', {
        method: 'POST',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
          id_user: adminId,
        },
      });
      assert.equal(loanCreated.status, 403);

      const attributedLoan = await request('/api/loans', {
        method: 'POST',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(attributedLoan.status, 201);
      loanId = attributedLoan.body.id_loan;

      const clientManagedDate = await request('/api/loans', {
        method: 'POST',
        token: librarianToken,
        body: {
          loan_date: '2026-02-01',
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(clientManagedDate.status, 400);

      const duplicateActiveLoan = await request('/api/loans', {
        method: 'POST',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(duplicateActiveLoan.status, 409);

      const deleteActiveLoan = await request(`/api/loans/${loanId}`, {
        method: 'DELETE',
        token: librarianToken,
      });
      assert.equal(deleteActiveLoan.status, 409);

      const loansListed = await request('/api/loans', {
        token: librarianToken,
      });
      assert.equal(loansListed.status, 200);
      assert.ok(Array.isArray(loansListed.body.loans));

      const loanRead = await request(`/api/loans/${loanId}`, {
        token: librarianToken,
      });
      assert.equal(loanRead.status, 200);
      const [expectedDates] = await pool.execute(
        `SELECT CURRENT_DATE AS loan_date,
                DATE_ADD(CURRENT_DATE, INTERVAL 14 DAY) AS due_date`,
      );
      assert.equal(
        loanRead.body.loan.loan_date.slice(0, 10),
        expectedDates[0].loan_date,
      );
      assert.equal(
        loanRead.body.loan.due_date.slice(0, 10),
        expectedDates[0].due_date,
      );
      assert.equal(loanRead.body.loan.id_user, librarianId);

      const clientManagedDateUpdate = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          loan_date: '2026-02-02',
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(clientManagedDateUpdate.status, 400);

      const forgedAttribution = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
          id_user: adminId,
        },
      });
      assert.equal(forgedAttribution.status, 403);

      const loanUpdated = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(loanUpdated.status, 200);

      const inconsistentStatusUpdate = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          status: 'Returned',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(inconsistentStatusUpdate.status, 400);

      const returnDateUpdate = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          status: 'Returned',
          id_member: memberId,
          id_book: bookId,
          return_date: '2026-02-03',
        },
      });
      assert.equal(returnDateUpdate.status, 400);

      const loanReturned = await request(`/api/loans/${loanId}/return`, {
        method: 'PATCH',
        token: librarianToken,
      });
      assert.equal(loanReturned.status, 200);
      const duplicateReturn = await request(`/api/loans/${loanId}/return`, {
        method: 'PATCH',
        token: librarianToken,
      });
      assert.equal(duplicateReturn.status, 409);

      const inactiveMember = await request(`/api/members/${memberId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          first_name: 'API',
          last_name: 'Member Updated',
          email: `auth.member.${marker}@example.com`,
          registration_date: '2026-01-01',
          status: 'Inactive',
        },
      });
      assert.equal(inactiveMember.status, 200);
      try {
        const inactiveBorrow = await request('/api/loans', {
          method: 'POST',
          token: librarianToken,
          body: {
            status: 'Borrowed',
            id_member: memberId,
            id_book: bookId,
          },
        });
        assert.equal(inactiveBorrow.status, 409);
      } finally {
        const activeMember = await request(`/api/members/${memberId}`, {
          method: 'PUT',
          token: librarianToken,
          body: {
            first_name: 'API',
            last_name: 'Member Updated',
            email: `auth.member.${marker}@example.com`,
            registration_date: '2026-01-01',
            status: 'Active',
          },
        });
        assert.equal(activeMember.status, 200);
      }

      const reopenReturnedLoan = await request(`/api/loans/${loanId}`, {
        method: 'PUT',
        token: librarianToken,
        body: {
          status: 'Borrowed',
          id_member: memberId,
          id_book: bookId,
        },
      });
      assert.equal(reopenReturnedLoan.status, 400);

      const returnedLoan = await request(`/api/loans/${loanId}`, {
        token: librarianToken,
      });
      assert.equal(returnedLoan.body.loan.status, 'Returned');
      assert.equal(returnedLoan.body.loan.id_user, librarianId);

      const loanDeleted = await request(`/api/loans/${loanId}`, {
        method: 'DELETE',
        token: librarianToken,
      });
      assert.equal(loanDeleted.status, 409);

      const loanAfterDeleteAttempt = await request(`/api/loans/${loanId}`, {
        token: librarianToken,
      });
      assert.equal(loanAfterDeleteAttempt.status, 200);
      assert.equal(loanAfterDeleteAttempt.body.loan.status, 'Returned');
    });

    await runTest('le bibliothécaire ne peut pas gérer les utilisateurs', async () => {
      const response = await request('/api/users', { token: librarianToken });
      assert.equal(response.status, 403);

      const createResponse = await request('/api/users', {
        method: 'POST',
        token: librarianToken,
        body: {
          first_name: 'Forbidden',
          last_name: 'User',
          email: `auth.forbidden.${marker}@example.com`,
          password,
          role: 'librarian',
          status: 'Active',
        },
      });
      assert.equal(createResponse.status, 403);
    });

    await runTest('seul un administrateur peut créer un utilisateur', async () => {
      const email = `auth.created.${marker}@example.com`;
      const response = await request('/api/users', {
        method: 'POST',
        token: adminToken,
        body: {
          first_name: 'Created',
          last_name: 'User',
          email,
          password,
          role: 'librarian',
          status: 'Active',
        },
      });
      assert.equal(response.status, 201);
      createdUserId = response.body.id_user;

      const usersListed = await request('/api/users', { token: adminToken });
      assert.equal(usersListed.status, 200);
      assert.ok(Array.isArray(usersListed.body.users));
      assert.ok(
        usersListed.body.users.every(
          (user) => !Object.hasOwn(user, 'password_hash'),
        ),
      );

      const userRead = await request(`/api/users/${createdUserId}`, {
        token: adminToken,
      });
      assert.equal(userRead.status, 200);
      assert.equal(userRead.body.user.email, email);

      const userUpdated = await request(`/api/users/${createdUserId}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          first_name: 'Updated',
          last_name: 'User',
          email,
          role: 'librarian',
          status: 'Active',
        },
      });
      assert.equal(userUpdated.status, 200);

      const savedUser = await userModel.getUserByEmail(email);
      assert.notEqual(savedUser.password_hash, password);
      assert.equal('password_hash' in response.body, false);

      const userDeleted = await request(`/api/users/${createdUserId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(userDeleted.status, 200);
      createdUserId = undefined;
    });

    await runTest('le client ne peut pas envoyer directement un hash', async () => {
      const response = await request('/api/users', {
        method: 'POST',
        token: adminToken,
        body: {
          first_name: 'Invalid',
          last_name: 'Hash',
          email: `auth.hash.${marker}@example.com`,
          password_hash: 'client-controlled-hash',
          role: 'librarian',
          status: 'Active',
        },
      });
      assert.equal(response.status, 400);
    });

    await runTest('les validations HTTP et les ressources absentes ont les bons statuts', async () => {
      const invalidAuthor = await request('/api/authors', {
        method: 'POST',
        token: librarianToken,
        body: { first_name: ' ', last_name: 'Invalid' },
      });
      assert.equal(invalidAuthor.status, 400);

      const invalidBook = await request('/api/books', {
        method: 'POST',
        token: librarianToken,
        body: { title: 'Invalid book', id_author: 0 },
      });
      assert.equal(invalidBook.status, 400);

      const invalidMember = await request('/api/members', {
        method: 'POST',
        token: librarianToken,
        body: {
          first_name: 'Invalid',
          last_name: 'Member',
          email: 'not-an-email',
          registration_date: '2026-01-01',
          status: 'Active',
        },
      });
      assert.equal(invalidMember.status, 400);

      const invalidLoan = await request('/api/loans', {
        method: 'POST',
        token: librarianToken,
        body: {
          loan_date: '2026-02-31',
          status: 'Borrowed',
          id_member: 1,
          id_book: 1,
          id_user: librarianId,
        },
      });
      assert.equal(invalidLoan.status, 400);

      const invalidId = await request('/api/books/not-an-id', {
        token: librarianToken,
      });
      assert.equal(invalidId.status, 400);

      const missingBook = await request('/api/books/2147483647', {
        token: librarianToken,
      });
      assert.equal(missingBook.status, 404);
    });

    await runTest('les erreurs JSON et les routes inconnues sont normalisées', async () => {
      const invalidJson = await request('/api/auth/login', {
        method: 'POST',
        rawBody: '{',
      });
      assert.equal(invalidJson.status, 400);
      assert.equal(typeof invalidJson.body.message, 'string');

      const missingRoute = await request('/api/does-not-exist');
      assert.equal(missingRoute.status, 404);
      assert.equal(typeof missingRoute.body.message, 'string');
    });
  } finally {
    if (server?.listening) {
      try {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      } catch (error) {
        failures.push({ name: 'fermeture du serveur de test', error });
        console.error(`FAIL - fermeture du serveur de test: ${error.message}`);
      }
    }

    if (loanId !== undefined) {
      try {
        // Teardown removes only this fixture; application logic keeps loan history.
        const [result] = await pool.execute(
          `DELETE FROM LOAN
           WHERE id_loan = ? AND id_member = ? AND id_book = ? AND id_user = ?`,
          [loanId, memberId, bookId, librarianId],
        );
        assert.equal(result.affectedRows, 1);
        console.log('PASS - nettoyage de l’emprunt de test');
      } catch (error) {
        failures.push({ name: 'nettoyage de l’emprunt de test', error });
        console.error(`FAIL - nettoyage de l’emprunt de test: ${error.message}`);
      }
    }
    if (bookId !== undefined) {
      try {
        await books.deleteBook(bookId);
        console.log('PASS - nettoyage du livre de test');
      } catch (error) {
        failures.push({ name: 'nettoyage du livre de test', error });
        console.error(`FAIL - nettoyage du livre de test: ${error.message}`);
      }
    }
    if (memberId !== undefined) {
      try {
        await members.deleteMember(memberId);
        console.log('PASS - nettoyage du membre de test');
      } catch (error) {
        failures.push({ name: 'nettoyage du membre de test', error });
        console.error(`FAIL - nettoyage du membre de test: ${error.message}`);
      }
    }
    if (authorId !== undefined) {
      try {
        await authors.deleteAuthor(authorId);
        console.log('PASS - nettoyage de l’auteur de test');
      } catch (error) {
        failures.push({ name: 'nettoyage de l’auteur de test', error });
        console.error(`FAIL - nettoyage de l’auteur de test: ${error.message}`);
      }
    }
    for (const id of [createdUserId, inactiveId, librarianId, adminId]) {
      if (id !== undefined) {
        try {
          await userModel.deleteUser(id);
          console.log(`PASS - nettoyage de l’utilisateur ${id}`);
        } catch (error) {
          failures.push({ name: `nettoyage de l’utilisateur ${id}`, error });
          console.error(`FAIL - nettoyage de l’utilisateur ${id}: ${error.message}`);
        }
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
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
