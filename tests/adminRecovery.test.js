const assert = require('node:assert/strict');
const test = require('node:test');
const { confirmEmail } = require('../scripts/recoverAdmin');
const { recoverFirstAdmin } = require('../src/services/adminRecoveryService');

const recoveryToken = 'a'.repeat(64);

function createUser(id, overrides = {}) {
  return {
    id_user: id,
    first_name: `User${id}`,
    last_name: 'Test',
    email: `user${id}@example.com`,
    password_hash: `bcrypt-hash-${id}`,
    role: 'librarian',
    status: 'Active',
    ...overrides,
  };
}

function createFakePool(
  initialUsers,
  { lockAcquired = 1, updateError, rollbackError } = {},
) {
  let users = structuredClone(initialUsers);
  let transactionSnapshot;
  const queries = [];
  const calls = [];

  const connection = {
    async beginTransaction() {
      calls.push('begin');
      transactionSnapshot = structuredClone(users);
    },
    async execute(sql, parameters = []) {
      queries.push({ sql, parameters });
      if (sql.includes('GET_LOCK')) {
        return [[{ acquired: lockAcquired }], []];
      }
      if (sql.includes('RELEASE_LOCK')) {
        return [[{ released: 1 }], []];
      }
      if (sql.includes("LOWER(role) = 'admin'")) {
        return [
          users
            .filter((user) => user.role.toLowerCase() === 'admin')
            .map(({ id_user }) => ({ id_user })),
          [],
        ];
      }
      if (sql.includes('WHERE email = ? FOR UPDATE')) {
        const user = users.find((item) => item.email === parameters[0]);
        return [
          user
            ? [{
              id_user: user.id_user,
              role: user.role,
              status: user.status,
            }]
            : [],
          [],
        ];
      }
      if (sql.includes('UPDATE `USER`')) {
        if (updateError) {
          throw updateError;
        }

        const [role, id, requiredRole, requiredStatus] = parameters;
        const user = users.find(
          (item) =>
            item.id_user === id &&
            item.role.toLowerCase() === requiredRole &&
            item.status.toLowerCase() === requiredStatus,
        );
        if (!user) {
          return [{ affectedRows: 0 }, []];
        }
        user.role = role;
        return [{ affectedRows: 1 }, []];
      }
      throw new Error(`Unexpected SQL in fake test database: ${sql}`);
    },
    async commit() {
      calls.push('commit');
      transactionSnapshot = undefined;
    },
    async rollback() {
      calls.push('rollback');
      if (rollbackError) {
        throw rollbackError;
      }
      users = transactionSnapshot;
      transactionSnapshot = undefined;
    },
    release() {
      calls.push('release');
    },
    destroy() {
      calls.push('destroy');
    },
  };

  return {
    pool: {
      async getConnection() {
        calls.push('getConnection');
        return connection;
      },
    },
    calls,
    queries,
    users: () => structuredClone(users),
  };
}

function recoveryOptions(email, overrides = {}) {
  return {
    email,
    expectedToken: recoveryToken,
    providedToken: recoveryToken,
    ...overrides,
  };
}

test('requires an exact normalized email confirmation', () => {
  assert.equal(
    confirmEmail(' Candidate@example.com ', 'candidate@example.com'),
    'candidate@example.com',
  );
  assert.throws(
    () => confirmEmail('candidate@example.com', 'other@example.com'),
    /confirmation de l’adresse e-mail ne correspond pas/,
  );
});

test('promotes only the selected active librarian and preserves all other data', async () => {
  const target = createUser(10, { email: 'admin-candidate@example.com' });
  const other = createUser(11);
  const database = createFakePool([target, other]);

  const id = await recoverFirstAdmin(
    database.pool,
    recoveryOptions(' ADMIN-CANDIDATE@example.com '),
  );

  assert.equal(id, target.id_user);
  assert.deepEqual(database.users(), [
    { ...target, role: 'admin' },
    other,
  ]);
  assert.deepEqual(database.calls, [
    'getConnection',
    'begin',
    'commit',
    'release',
  ]);
  assert.ok(database.queries.every(({ sql }) => !/password_hash/i.test(sql)));
});

test('refuses an unauthorized recovery before acquiring a connection', async () => {
  let connectionRequested = false;
  const pool = {
    async getConnection() {
      connectionRequested = true;
      throw new Error('The database must not be used.');
    },
  };

  await assert.rejects(
    recoverFirstAdmin(
      pool,
      recoveryOptions('user@example.com', {
        providedToken: 'b'.repeat(64),
      }),
    ),
    { code: 'RECOVERY_UNAUTHORIZED' },
  );
  assert.equal(connectionRequested, false);
});

test('refuses an invalid email before acquiring a connection', async () => {
  let connectionRequested = false;
  const pool = {
    async getConnection() {
      connectionRequested = true;
      throw new Error('The database must not be used.');
    },
  };

  await assert.rejects(
    recoverFirstAdmin(pool, recoveryOptions('not-an-email')),
    { code: 'INVALID_EMAIL' },
  );
  assert.equal(connectionRequested, false);
});

test('refuses promotion when the target account does not exist', async () => {
  const database = createFakePool([]);

  await assert.rejects(
    recoverFirstAdmin(
      database.pool,
      recoveryOptions('missing@example.com'),
    ),
    { code: 'USER_NOT_FOUND' },
  );
  assert.ok(database.calls.includes('rollback'));
});

test('refuses an inactive account', async () => {
  const database = createFakePool([
    createUser(10, { status: 'Inactive' }),
  ]);

  await assert.rejects(
    recoverFirstAdmin(database.pool, recoveryOptions('user10@example.com')),
    { code: 'USER_NOT_ACTIVE' },
  );
  assert.equal(database.users()[0].role, 'librarian');
});

test('refuses accounts that are not librarians', async () => {
  const database = createFakePool([
    createUser(10, { role: 'auditor' }),
  ]);

  await assert.rejects(
    recoverFirstAdmin(database.pool, recoveryOptions('user10@example.com')),
    { code: 'USER_NOT_ELIGIBLE' },
  );
  assert.equal(database.users()[0].role, 'auditor');
});

test('refuses recovery if an administrator already exists', async () => {
  const database = createFakePool([
    createUser(10, { role: 'admin' }),
    createUser(11),
  ]);

  await assert.rejects(
    recoverFirstAdmin(database.pool, recoveryOptions('user11@example.com')),
    { code: 'ADMIN_ALREADY_EXISTS' },
  );
  assert.equal(database.users()[1].role, 'librarian');
});

test('a second recovery cannot create another administrator', async () => {
  const database = createFakePool([
    createUser(10, { email: 'first@example.com' }),
    createUser(11, { email: 'second@example.com' }),
  ]);

  await recoverFirstAdmin(
    database.pool,
    recoveryOptions('first@example.com'),
  );
  await assert.rejects(
    recoverFirstAdmin(
      database.pool,
      recoveryOptions('second@example.com'),
    ),
    { code: 'ADMIN_ALREADY_EXISTS' },
  );

  assert.equal(database.users().filter((user) => user.role === 'admin').length, 1);
  assert.equal(database.users()[1].role, 'librarian');
});

test('rolls back a failed SQL update and releases the connection', async () => {
  const initialUsers = [createUser(10)];
  const database = createFakePool(initialUsers, {
    updateError: new Error('Simulated SQL failure'),
  });

  await assert.rejects(
    recoverFirstAdmin(
      database.pool,
      recoveryOptions('user10@example.com'),
    ),
    /Simulated SQL failure/,
  );

  assert.deepEqual(database.users(), initialUsers);
  assert.ok(database.calls.includes('rollback'));
  assert.ok(database.calls.includes('release'));
  assert.ok(!database.calls.includes('commit'));
});

test('destroys the connection if rollback fails', async () => {
  const database = createFakePool([createUser(10)], {
    updateError: new Error('Simulated SQL failure'),
    rollbackError: new Error('Simulated rollback failure'),
  });

  await assert.rejects(
    recoverFirstAdmin(
      database.pool,
      recoveryOptions('user10@example.com'),
    ),
    AggregateError,
  );

  assert.ok(database.calls.includes('rollback'));
  assert.ok(database.calls.includes('destroy'));
  assert.ok(!database.calls.includes('release'));
});

test('refuses recovery when the advisory lock cannot be acquired', async () => {
  const database = createFakePool([createUser(10)], { lockAcquired: 0 });

  await assert.rejects(
    recoverFirstAdmin(
      database.pool,
      recoveryOptions('user10@example.com'),
    ),
    { code: 'RECOVERY_LOCK_UNAVAILABLE' },
  );
  assert.ok(!database.calls.includes('begin'));
  assert.ok(database.calls.includes('release'));
});
