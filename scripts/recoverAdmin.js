require('dotenv').config();

const { isRecoveryTokenValid, normalizeEmail, recoverFirstAdmin } = require(
  '../src/services/adminRecoveryService',
);

function parseArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];
    if (
      !['--email', '--confirm-email'].includes(option) ||
      typeof value !== 'string' ||
      value.startsWith('--') ||
      Object.hasOwn(options, option)
    ) {
      throw new Error(
        'Usage: npm run recover:admin -- --email <email> --confirm-email <email>',
      );
    }
    options[option] = value;
  }

  if (!options['--email'] || !options['--confirm-email']) {
    throw new Error(
      'Usage: npm run recover:admin -- --email <email> --confirm-email <email>',
    );
  }

  return {
    email: options['--email'],
    confirmedEmail: options['--confirm-email'],
  };
}

function confirmEmail(email, confirmedEmail) {
  const normalizedEmail = normalizeEmail(email);
  if (normalizeEmail(confirmedEmail) !== normalizedEmail) {
    throw new Error('La confirmation de l’adresse e-mail ne correspond pas.');
  }
  return normalizedEmail;
}

function readRecoveryToken(input = process.stdin, output = process.stderr) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('La récupération doit être lancée depuis un terminal local.');
  }

  return new Promise((resolve, reject) => {
    let token = '';

    const cleanup = () => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
    };

    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Récupération interrompue.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(token);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          token = Array.from(token).slice(0, -1).join('');
          continue;
        }
        token += character;
      }
    };

    output.write('Clé de récupération (saisie masquée) : ');
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function main() {
  let pool;

  try {
    const { email, confirmedEmail } = parseArguments(process.argv.slice(2));
    const normalizedEmail = confirmEmail(email, confirmedEmail);

    const expectedToken = process.env.ADMIN_RECOVERY_TOKEN;
    if (!isRecoveryTokenValid(expectedToken)) {
      throw new Error(
        'ADMIN_RECOVERY_TOKEN doit contenir une clé de 64 caractères hexadécimaux.',
      );
    }

    const providedToken = await readRecoveryToken();
    ({ pool } = require('../src/config/database'));

    const userId = await recoverFirstAdmin(pool, {
      email: normalizedEmail,
      expectedToken,
      providedToken,
    });
    console.log(`Récupération terminée pour le compte (id_user=${userId}).`);
  } catch (error) {
    if (error instanceof AggregateError) {
      console.error(error.message);
    } else if (error?.code && typeof error.code === 'string') {
      console.error(`${error.message} (code: ${error.code})`);
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  } finally {
    if (pool) {
      try {
        await pool.end();
      } catch (error) {
        console.error(`Impossible de fermer le pool MySQL (code: ${error.code || 'inconnu'}).`);
        process.exitCode = 1;
      }
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = { confirmEmail, main, parseArguments, readRecoveryToken };
