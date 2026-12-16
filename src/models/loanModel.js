const { pool } = require('../config/database');

class ActiveLoanConflictError extends Error {
  constructor() {
    super('Ce livre fait déjà l’objet d’un emprunt non clôturé.');
    this.name = 'ActiveLoanConflictError';
    this.code = 'ACTIVE_LOAN_EXISTS';
  }
}

async function withAvailableBookLock(bookId, excludedLoanId, action) {
  const connection = await pool.getConnection();
  let connectionDestroyed = false;

  try {
    await connection.beginTransaction();

    try {
      await connection.execute(
        'SELECT id_book FROM BOOK WHERE id_book = ? FOR UPDATE',
        [bookId],
      );

      const query = excludedLoanId === null
        ? `SELECT id_loan FROM LOAN
           WHERE id_book = ? AND return_date IS NULL
           LIMIT 1 FOR UPDATE`
        : `SELECT id_loan FROM LOAN
           WHERE id_book = ? AND return_date IS NULL AND id_loan <> ?
           LIMIT 1 FOR UPDATE`;
      const params = excludedLoanId === null
        ? [bookId]
        : [bookId, excludedLoanId];
      const [activeLoans] = await connection.execute(query, params);

      if (activeLoans.length > 0) {
        throw new ActiveLoanConflictError();
      }

      const result = await action(connection);
      await connection.commit();
      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        connectionDestroyed = true;
        connection.destroy();
        throw new AggregateError(
          [error, rollbackError],
          'La transaction et son rollback ont échoué.',
        );
      }
      throw error;
    }
  } finally {
    if (!connectionDestroyed) {
      connection.release();
    }
  }
}

function getLoanDates(loanDate) {
  if (
    typeof loanDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(loanDate)
  ) {
    throw new TypeError('loan_date doit être une date valide au format YYYY-MM-DD.');
  }

  const parsedDate = new Date(`${loanDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== loanDate
  ) {
    throw new TypeError('loan_date doit être une date valide au format YYYY-MM-DD.');
  }

  const dueDate = new Date(parsedDate.getTime());
  dueDate.setUTCDate(dueDate.getUTCDate() + 14);
  if (dueDate.getUTCFullYear() > 9999) {
    throw new TypeError('due_date calculée est hors de la plage autorisée.');
  }

  return {
    loanDate: parsedDate.toISOString().slice(0, 10),
    dueDate: dueDate.toISOString().slice(0, 10),
  };
}

function validateLoan(loan) {
  if (!loan || typeof loan !== 'object') {
    throw new TypeError('loan doit être un objet valide.');
  }

  const dates = getLoanDates(loan.loan_date);

  for (const field of ['id_member', 'id_book', 'id_user']) {
    if (!Number.isInteger(loan[field]) || loan[field] <= 0) {
      throw new TypeError(`${field} doit être un entier positif.`);
    }
  }

  if (typeof loan.status !== 'string' || loan.status.trim() === '') {
    throw new TypeError('status doit être une chaîne non vide.');
  }

  return dates;
}

async function getAllLoans() {
  const [rows] = await pool.execute('SELECT * FROM LOAN');
  return rows;
}

async function getLoanById(id) {
  const [rows] = await pool.execute(
    'SELECT * FROM LOAN WHERE id_loan = ?',
    [id],
  );
  return rows[0] ?? null;
}

async function createLoan(loan) {
  const { loanDate, dueDate } = validateLoan(loan);
  if (loan.status.trim().toLowerCase() === 'returned') {
    throw new TypeError('Un emprunt ne peut pas être créé comme déjà retourné.');
  }

  const [result] = await withAvailableBookLock(
    loan.id_book,
    null,
    (connection) => connection.execute(
      `INSERT INTO LOAN (loan_date, due_date, return_date, status, id_member, id_book, id_user)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        loanDate,
        dueDate,
        null,
        loan.status.trim(),
        loan.id_member,
        loan.id_book,
        loan.id_user,
      ],
    ),
  );
  return result.insertId;
}

async function updateLoan(id, loan) {
  const { loanDate, dueDate } = validateLoan(loan);
  const returnDate = loan.return_date ?? null;
  const isReturned = loan.status.trim().toLowerCase() === 'returned';

  if ((returnDate !== null) !== isReturned) {
    throw new TypeError('return_date et status doivent indiquer le même état de retour.');
  }

  const update = (executor) => executor.execute(
    `UPDATE LOAN
     SET loan_date = ?, due_date = ?,
         status = CASE WHEN return_date IS NULL THEN ? ELSE 'Returned' END,
         id_member = ?, id_book = ?, id_user = ?
     WHERE id_loan = ?`,
    [
      loanDate,
      dueDate,
      loan.status.trim(),
      loan.id_member,
      loan.id_book,
      loan.id_user,
      id,
    ],
  );

  const [result] = returnDate === null
    ? await withAvailableBookLock(loan.id_book, id, update)
    : await update(pool);
  return result.affectedRows > 0;
}

async function returnLoan(id) {
  const [result] = await pool.execute(
    `UPDATE LOAN
     SET return_date = CURRENT_DATE, status = ?
     WHERE id_loan = ? AND return_date IS NULL AND LOWER(status) <> ?`,
    ['Returned', id, 'returned'],
  );
  return result.affectedRows > 0;
}

async function deleteLoan(id) {
  const [result] = await pool.execute(
    'DELETE FROM LOAN WHERE id_loan = ? AND return_date IS NOT NULL',
    [id],
  );
  return result.affectedRows > 0;
}

module.exports = {
  getAllLoans,
  getLoanById,
  createLoan,
  updateLoan,
  returnLoan,
  deleteLoan,
};
