const bcrypt = require('bcryptjs');

const minimumPasswordLength = 8;
const maximumPasswordBytes = 72;
const passwordCost = 12;

function validateNewPassword(password) {
  if (
    typeof password !== 'string' ||
    Array.from(password).length < minimumPasswordLength ||
    Buffer.byteLength(password, 'utf8') > maximumPasswordBytes
  ) {
    throw new TypeError(
      'Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.',
    );
  }
}

async function hashPassword(password) {
  validateNewPassword(password);
  return bcrypt.hash(password, passwordCost);
}

async function verifyPassword(password, passwordHash) {
  if (
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') > maximumPasswordBytes ||
    typeof passwordHash !== 'string'
  ) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}

module.exports = { hashPassword, verifyPassword };
