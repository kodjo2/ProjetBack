const { timingSafeEqual } = require('node:crypto');

const recoveryLockName = 'library_manager:first-admin-recovery';
const validEmailPattern =
  /^[^\s@.]+(?:\.[^\s@.]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

class AdminRecoveryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AdminRecoveryError';
    this.code = code;
  }
}

function normalizeEmail(email) {
  if (
    typeof email !== 'string' ||
    email.trim() === '' ||
    Array.from(email.trim()).length > 255 ||
    !validEmailPattern.test(email.trim())
  ) {
    throw new AdminRecoveryError(
      'INVALID_EMAIL',
      'Une adresse e-mail valide est requise.',
    );
  }

  return email.trim().toLowerCase();
}

function isRecoveryTokenValid(token) {
  return typeof token === 'string' && /^[a-f\d]{64}$/i.test(token);
}

function verifyRecoveryToken(expectedToken, providedToken) {
  if (
    !isRecoveryTokenValid(expectedToken) ||
    !isRecoveryTokenValid(providedToken)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(expectedToken, 'hex'),
    Buffer.from(providedToken, 'hex'),
  );
}

async function recoverFirstAdmin(
  pool,
  { email, expectedToken, providedToken },
) {
  const normalizedEmail = normalizeEmail(email);
  if (!verifyRecoveryToken(expectedToken, providedToken)) {
    throw new AdminRecoveryError(
      'RECOVERY_UNAUTHORIZED',
      'La clé de récupération est absente ou invalide.',
    );
  }

  const connection = await pool.getConnection();
  let lockAcquired = false;
  let transactionStarted = false;
  let connectionDestroyed = false;
  let operationError;

  try {
    const [lockRows] = await connection.execute(
      'SELECT GET_LOCK(?, 10) AS acquired',
      [recoveryLockName],
    );
    if (Number(lockRows[0]?.acquired) !== 1) {
      throw new AdminRecoveryError(
        'RECOVERY_LOCK_UNAVAILABLE',
        'Une autre récupération administrateur est en cours.',
      );
    }
    lockAcquired = true;

    await connection.beginTransaction();
    transactionStarted = true;

    const [admins] = await connection.execute(
      "SELECT id_user FROM `USER` WHERE LOWER(role) = 'admin' FOR UPDATE",
    );
    if (admins.length > 0) {
      throw new AdminRecoveryError(
        'ADMIN_ALREADY_EXISTS',
        'Un compte administrateur existe déjà; la récupération est refusée.',
      );
    }

    const [users] = await connection.execute(
      'SELECT id_user, role, status FROM `USER` WHERE email = ? FOR UPDATE',
      [normalizedEmail],
    );
    if (users.length === 0) {
      throw new AdminRecoveryError(
        'USER_NOT_FOUND',
        'Aucun compte correspondant n’a été trouvé.',
      );
    }

    const user = users[0];
    if (String(user.status).toLowerCase() !== 'active') {
      throw new AdminRecoveryError(
        'USER_NOT_ACTIVE',
        'Le compte sélectionné n’est pas actif.',
      );
    }
    if (String(user.role).toLowerCase() !== 'librarian') {
      throw new AdminRecoveryError(
        'USER_NOT_ELIGIBLE',
        'Seul un compte librarian actif peut être promu.',
      );
    }

    const [result] = await connection.execute(
      `UPDATE \`USER\`
       SET role = ?
       WHERE id_user = ? AND LOWER(role) = ? AND LOWER(status) = ?`,
      ['admin', user.id_user, 'librarian', 'active'],
    );
    if (result.affectedRows !== 1) {
      throw new AdminRecoveryError(
        'USER_CHANGED',
        'Le compte a changé pendant la récupération; aucune promotion effectuée.',
      );
    }

    await connection.commit();
    transactionStarted = false;
    return user.id_user;
  } catch (error) {
    operationError = error;
    if (transactionStarted) {
      try {
        await connection.rollback();
        transactionStarted = false;
      } catch (rollbackError) {
        connection.destroy();
        connectionDestroyed = true;
        throw new AggregateError(
          [error, rollbackError],
          'La récupération et son rollback ont échoué.',
        );
      }
    }
    throw error;
  } finally {
    if (!connectionDestroyed) {
      try {
        if (lockAcquired) {
          const [releaseRows] = await connection.execute(
            'SELECT RELEASE_LOCK(?) AS released',
            [recoveryLockName],
          );
          if (Number(releaseRows[0]?.released) !== 1) {
            throw new AdminRecoveryError(
              'RECOVERY_LOCK_RELEASE_FAILED',
              'Impossible de libérer le verrou de récupération.',
            );
          }
        }
      } catch (releaseError) {
        connection.destroy();
        connectionDestroyed = true;
        if (operationError) {
          throw new AggregateError(
            [operationError, releaseError],
            'La récupération a échoué et le verrou n’a pas pu être libéré.',
          );
        }
        throw releaseError;
      } finally {
        if (!connectionDestroyed) {
          connection.release();
        }
      }
    }
  }
}

module.exports = {
  AdminRecoveryError,
  isRecoveryTokenValid,
  normalizeEmail,
  recoverFirstAdmin,
  verifyRecoveryToken,
};
