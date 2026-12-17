const { pool } = require('../config/database');

class ActiveLoanConflictError extends Error {
  constructor() {
    super('Ce livre fait déjà l’objet d’un emprunt non clôturé.');
    this.name = 'ActiveLoanConflictError';
    this.code = 'ACTIVE_LOAN_EXISTS';
  }
}

class MemberInactiveError extends Error {
  constructor() {
    super('Un membre inactif ne peut pas effectuer un emprunt.');
    this.name = 'MemberInactiveError';
    this.code = 'MEMBER_INACTIVE';
  }
}

class LoanDeletionDisabledError extends Error {
  constructor() {
    super('La suppression des emprunts est désactivée afin de préserver l’historique.');
    this.name = 'LoanDeletionDisabledError';
    this.code = 'LOAN_DELETION_DISABLED';
  }
}

async function withAvailableBookLock(bookId, excludedLoanId, action) {
  const connection = await pool.getConnection();
  let connectionDestroyed = false;

  try {
    await connection.beginTransaction();

    try {
      const [books] = await connection.execute(
        'SELECT id_book FROM BOOK WHERE id_book = ? FOR UPDATE',
        [bookId],
      );
      if (books.length === 0) {
        const error = new Error('Livre introuvable.');
        error.code = 'BOOK_NOT_FOUND';
        throw error;
      }

      const query = excludedLoanId === null
        ? `SELECT id_loan FROM LOAN
           WHERE id_book = ? AND return_date IS NULL AND LOWER(status) <> 'returned'
           LIMIT 1 FOR UPDATE`
        : `SELECT id_loan FROM LOAN
           WHERE id_book = ? AND return_date IS NULL
             AND LOWER(status) <> 'returned' AND id_loan <> ?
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

function validateLoan(loan) {
  if (!loan || typeof loan !== 'object') {
    throw new TypeError('loan doit être un objet valide.');
  }

  for (const field of ['id_member', 'id_book', 'id_user']) {
    if (!Number.isInteger(loan[field]) || loan[field] <= 0) {
      throw new TypeError(`${field} doit être un entier positif.`);
    }
  }

  if (typeof loan.status !== 'string' || loan.status.trim() === '') {
    throw new TypeError('status doit être une chaîne non vide.');
  }
}

async function assertMemberActive(connection, memberId) {
  const [members] = await connection.execute(
    'SELECT status FROM MEMBER WHERE id_member = ? FOR UPDATE',
    [memberId],
  );

  if (members.length === 0) {
    const error = new Error('Membre introuvable.');
    error.code = 'MEMBER_NOT_FOUND';
    throw error;
  }

  if (String(members[0].status).toLowerCase() !== 'active') {
    throw new MemberInactiveError();
  }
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

async function getActiveLoans() {
  const [rows] = await pool.execute(
    `SELECT * FROM LOAN
     WHERE return_date IS NULL AND LOWER(status) <> 'returned'`,
  );
  return rows;
}

async function getOverdueLoans() {
  const [rows] = await pool.execute(
    `SELECT * FROM LOAN
     WHERE return_date IS NULL
       AND LOWER(status) <> 'returned'
       AND due_date < CURRENT_DATE`,
  );
  return rows;
}

async function createLoan(loan) {
  validateLoan(loan);
  if (loan.status.trim().toLowerCase() === 'returned') {
    throw new TypeError('Un emprunt ne peut pas être créé comme déjà retourné.');
  }

  const [result] = await withAvailableBookLock(
    loan.id_book,
    null,
    async (connection) => {
      await assertMemberActive(connection, loan.id_member);
      return connection.execute(
      `INSERT INTO LOAN (loan_date, due_date, return_date, status, id_member, id_book, id_user)
       VALUES (CURRENT_DATE, DATE_ADD(CURRENT_DATE, INTERVAL 14 DAY), NULL, ?, ?, ?, ?)`,
      [
        loan.status.trim(),
        loan.id_member,
        loan.id_book,
        loan.id_user,
      ],
      );
    },
  );
  return result.insertId;
}

async function updateLoan(id, loan) {
  validateLoan(loan);
  const returnDate = loan.return_date ?? null;
  const isReturned = loan.status.trim().toLowerCase() === 'returned';

  if ((returnDate !== null) !== isReturned) {
    throw new TypeError('return_date et status doivent indiquer le même état de retour.');
  }

  const update = (executor) => executor.execute(
    `UPDATE LOAN
     SET status = CASE WHEN return_date IS NULL THEN ? ELSE 'Returned' END,
         id_member = ?, id_book = ?, id_user = ?
     WHERE id_loan = ?`,
    [
      loan.status.trim(),
      loan.id_member,
      loan.id_book,
      loan.id_user,
      id,
    ],
  );

  const [result] = returnDate === null
    ? await withAvailableBookLock(loan.id_book, id, async (connection) => {
      await assertMemberActive(connection, loan.id_member);
      return update(connection);
    })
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
  throw new LoanDeletionDisabledError();
}

module.exports = {
  getAllLoans,
  getActiveLoans,
  getOverdueLoans,
  getLoanById,
  createLoan,
  updateLoan,
  returnLoan,
  deleteLoan,
};
