const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { TEST_DATABASE_NAME } = require('../src/config/testDatabase');
const { pool, testConnection } = require('../src/config/database');
const {
  getAllUsers,
  getUserById,
  getUserByEmail,
  createUser,
  updateUser,
  deleteUser,
} = require('../src/models/userModel');

async function main() {
  const failures = [];
  let userId;
  const marker = randomUUID().replaceAll('-', '').slice(0, 20);
  const initialUser = {
    first_name: `Test${marker}`,
    last_name: 'User',
    email: `test.user.${marker}@example.com`,
    password_hash: `test-hash-${marker}`,
    role: 'Test',
    status: 'Active',
  };
  const updatedUser = {
    first_name: `Updated${marker}`,
    last_name: 'User',
    email: initialUser.email,
    role: 'Updated',
    status: 'Active',
  };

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

  try {
    const databaseIsCorrect = await runTest(
      'connexion à la base de test isolée',
      async () => {
        assert.equal(process.env.DB_NAME, TEST_DATABASE_NAME);
        await testConnection();
      },
    );

    if (databaseIsCorrect) {
      await runTest('createUser crée un utilisateur de test', async () => {
        userId = await createUser(initialUser);
        assert.ok(Number.isInteger(userId) && userId > 0);
      });

      await runTest('getAllUsers retourne une liste publique', async () => {
        const users = await getAllUsers();
        assert.ok(Array.isArray(users));
        const user = users.find((item) => item.id_user === userId);
        assert.ok(user);
        assert.equal('password_hash' in user, false);
      });

      await runTest('getUserById retrouve l’utilisateur sans hash', async () => {
        assert.ok(userId);
        const user = await getUserById(userId);
        assert.equal(user.first_name, initialUser.first_name);
        assert.equal(user.last_name, initialUser.last_name);
        assert.equal(user.email, initialUser.email);
        assert.equal('password_hash' in user, false);
      });

      await runTest('getUserByEmail retrouve l’utilisateur pour authentification', async () => {
        const user = await getUserByEmail(initialUser.email);
        assert.equal(user.id_user, userId);
        assert.equal(user.email, initialUser.email);
        assert.equal(user.password_hash, initialUser.password_hash);
      });

      await runTest(
        'updateUser modifie le profil sans modifier password_hash',
        async () => {
          assert.ok(userId);
          assert.equal(await updateUser(userId, updatedUser), true);

          const user = await getUserByEmail(updatedUser.email);
          assert.equal(user.first_name, updatedUser.first_name);
          assert.equal(user.last_name, updatedUser.last_name);
          assert.equal(user.role, updatedUser.role);
          assert.equal(user.password_hash, initialUser.password_hash);
        },
      );

      await runTest('updateUser modifie password_hash', async () => {
        assert.ok(userId);
        const newPasswordHash = `updated-hash-${marker}`;
        assert.equal(
          await updateUser(userId, {
            ...updatedUser,
            password_hash: newPasswordHash,
          }),
          true,
        );

        const user = await getUserByEmail(updatedUser.email);
        assert.equal(user.password_hash, newPasswordHash);
      });

      await runTest('deleteUser supprime l’utilisateur', async () => {
        assert.ok(userId);
        assert.equal(await deleteUser(userId), true);
      });

      await runTest('getUserById retourne null après suppression', async () => {
        assert.ok(userId);
        assert.equal(await getUserById(userId), null);
      });

      await runTest('getUserById rejette un ID invalide', async () => {
        await assert.rejects(() => getUserById(0), TypeError);
      });

      await runTest('updateUser rejette un ID invalide', async () => {
        await assert.rejects(
          () => updateUser(0, updatedUser),
          TypeError,
        );
      });

      await runTest('getUserByEmail rejette un e-mail invalide', async () => {
        await assert.rejects(
          () => getUserByEmail('invalid-email'),
          TypeError,
        );
      });

      await runTest('createUser rejette un e-mail invalide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, email: 'invalid-email' }),
          TypeError,
        );
      });

      await runTest('createUser rejette un prénom vide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, first_name: '   ' }),
          TypeError,
        );
      });

      await runTest('createUser rejette un nom vide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, last_name: '' }),
          TypeError,
        );
      });

      await runTest('createUser rejette un rôle vide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, role: '' }),
          TypeError,
        );
      });

      await runTest('createUser rejette un statut vide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, status: '' }),
          TypeError,
        );
      });

      await runTest('createUser rejette un password_hash vide', async () => {
        await assert.rejects(
          () => createUser({ ...initialUser, password_hash: '   ' }),
          TypeError,
        );
      });

      await runTest(
        'createUser rejette un password_hash trop long',
        async () => {
          await assert.rejects(
            () =>
              createUser({
                ...initialUser,
                password_hash: 'h'.repeat(256),
              }),
            TypeError,
          );
        },
      );
    }
  } finally {
    if (userId !== undefined) {
      try {
        const user = await getUserById(userId);
        if (user !== null) {
          await deleteUser(userId);
        }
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
  console.error(`Échec inattendu du test: ${error.message}`);
  process.exitCode = 1;
});
