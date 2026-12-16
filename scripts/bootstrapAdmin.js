require('dotenv').config();

const { pool } = require('../src/config/database');
const userModel = require('../src/models/userModel');
const { hashPassword } = require('../src/utils/passwords');

async function bootstrapAdmin() {
  const firstName = process.env.BOOTSTRAP_ADMIN_FIRST_NAME;
  const lastName = process.env.BOOTSTRAP_ADMIN_LAST_NAME;
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (![firstName, lastName, email, password].every(Boolean)) {
    throw new Error('Les variables BOOTSTRAP_ADMIN_* sont toutes requises.');
  }

  const users = await userModel.getAllUsers();
  if (users.length > 0) {
    throw new Error(
      'Le bootstrap est refusé : la table USER contient déjà un compte.',
    );
  }

  const id = await userModel.createUser({
    first_name: firstName,
    last_name: lastName,
    email,
    password_hash: await hashPassword(password),
    role: 'admin',
    status: 'Active',
  });

  console.log(`Compte administrateur initial créé (id_user=${id}).`);
}

bootstrapAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
