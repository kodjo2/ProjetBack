const { pool } = require('../config/database');

function validateBook(book) {
  if (!book || typeof book.title !== 'string' || book.title.trim() === '') {
    throw new TypeError('title doit être une chaîne de caractères non vide.');
  }

  if (
    typeof book.inventory_code !== 'string' ||
    book.inventory_code.trim() === '' ||
    book.inventory_code.trim().length > 50
  ) {
    throw new TypeError('inventory_code doit être une chaîne non vide de 50 caractères maximum.');
  }

  if (!Number.isInteger(book.id_author) || book.id_author <= 0) {
    throw new TypeError('id_author doit être un entier positif.');
  }
}

async function getAllBooks() {
  const [rows] = await pool.execute('SELECT * FROM BOOK');
  return rows;
}

async function searchBooks(searchTerm) {
  if (typeof searchTerm !== 'string' || searchTerm.trim() === '') {
    throw new TypeError('q doit être une chaîne non vide.');
  }

  const searchPattern = `%${searchTerm.trim()}%`;
  const [rows] = await pool.execute(
    `SELECT * FROM BOOK
     WHERE title LIKE ? OR isbn LIKE ?`,
    [searchPattern, searchPattern],
  );
  return rows;
}

async function getAvailableBooks() {
  const [rows] = await pool.execute(
    `SELECT b.*
     FROM BOOK b
     WHERE NOT EXISTS (
       SELECT 1
       FROM LOAN l
       WHERE l.id_book = b.id_book
         AND l.return_date IS NULL
         AND LOWER(l.status) <> 'returned'
     )`,
  );
  return rows;
}

async function getBookById(id) {
  const [rows] = await pool.execute(
    'SELECT * FROM BOOK WHERE id_book = ?',
    [id],
  );
  return rows[0] ?? null;
}

async function createBook(book) {
  validateBook(book);

  const [result] = await pool.execute(
    `INSERT INTO BOOK (title, isbn, inventory_code, publication_date, category, id_author)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      book.title.trim(),
      book.isbn ?? null,
      book.inventory_code.trim(),
      book.publication_date ?? null,
      book.category ?? null,
      book.id_author,
    ],
  );
  return result.insertId;
}

async function updateBook(id, book) {
  validateBook(book);

  const [result] = await pool.execute(
    `UPDATE BOOK
     SET title = ?, isbn = ?, inventory_code = ?, publication_date = ?, category = ?, id_author = ?
     WHERE id_book = ?`,
    [
      book.title.trim(),
      book.isbn ?? null,
      book.inventory_code.trim(),
      book.publication_date ?? null,
      book.category ?? null,
      book.id_author,
      id,
    ],
  );
  return result.affectedRows > 0;
}

async function deleteBook(id) {
  const [result] = await pool.execute(
    'DELETE FROM BOOK WHERE id_book = ?',
    [id],
  );
  return result.affectedRows > 0;
}

module.exports = {
  getAllBooks,
  searchBooks,
  getAvailableBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
};
