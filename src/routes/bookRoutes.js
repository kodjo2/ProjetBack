/**
 * @file bookRoutes.js
 * @description Routes HTTP pour la gestion des livres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     Book:
 *       type: object
 *       required:
 *         - id_book
 *         - title
 *         - inventory_code
 *         - id_author
 *       properties:
 *         id_book:
 *           type: integer
 *         title:
 *           type: string
 *         isbn:
 *           type: string
 *           nullable: true
 *         inventory_code:
 *           type: string
 *         publication_date:
 *           type: string
 *           format: date
 *           nullable: true
 *         category:
 *           type: string
 *           nullable: true
 *         id_author:
 *           type: integer
 *           description: References an existing author.
 *     BookInput:
 *       type: object
 *       required:
 *         - title
 *         - inventory_code
 *         - id_author
 *       properties:
 *         title:
 *           type: string
 *         isbn:
 *           type: string
 *           nullable: true
 *         inventory_code:
 *           type: string
 *           minLength: 1
 *           maxLength: 50
 *         publication_date:
 *           type: string
 *           format: date
 *           nullable: true
 *         category:
 *           type: string
 *           nullable: true
 *         id_author:
 *           type: integer
 *           minimum: 1
 *           description: ID of an existing author.
 *     ApiError:
 *       type: object
 *       required:
 *         - message
 *       properties:
 *         message:
 *           type: string
 */

const express = require('express');
const bookController = require('../controllers/bookController');
const { requireAuth, requireRoles } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(requireAuth, requireRoles('admin', 'librarian'));

/**
 * @openapi
 * /api/books:
 *   get:
 *     summary: List books
 *     tags:
 *       - Books
 *     responses:
 *       '200':
 *         description: Books returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - books
 *               properties:
 *                 books:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Book'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/', bookController.getAllBooks);

/**
 * @openapi
 * /api/books/search:
 *   get:
 *     summary: Search books by title or ISBN
 *     tags:
 *       - Books
 *     parameters:
 *       - name: q
 *         in: query
 *         required: true
 *         description: Search term matched against title and ISBN.
 *         schema:
 *           type: string
 *           minLength: 1
 *     responses:
 *       '200':
 *         description: Matching books returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 books:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Book'
 *       '400':
 *         description: Search term is missing or empty.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/search', bookController.searchBooks);

/**
 * @openapi
 * /api/books/available:
 *   get:
 *     summary: List available books
 *     description: Excludes books with an active, unreturned loan.
 *     tags:
 *       - Books
 *     responses:
 *       '200':
 *         description: Available books returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 books:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Book'
 */
router.get('/available', bookController.getAvailableBooks);

/**
 * @openapi
 * /api/books/{id}:
 *   get:
 *     summary: Get a book by ID
 *     tags:
 *       - Books
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer book ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Book returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - book
 *               properties:
 *                 book:
 *                   $ref: '#/components/schemas/Book'
 *       '400':
 *         description: The ID is not a positive safe integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Book not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/:id', bookController.getBookById);

/**
 * @openapi
 * /api/books:
 *   post:
 *     summary: Create a book
 *     tags:
 *       - Books
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BookInput'
 *     responses:
 *       '201':
 *         description: Book created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - id_book
 *               properties:
 *                 message:
 *                   type: string
 *                 id_book:
 *                   type: integer
 *       '400':
 *         description: The request body or required book fields are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post('/', bookController.createBook);

/**
 * @openapi
 * /api/books/{id}:
 *   put:
 *     summary: Update a book
 *     tags:
 *       - Books
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer book ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BookInput'
 *     responses:
 *       '200':
 *         description: Book updated, or no changes were made.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *               properties:
 *                 message:
 *                   type: string
 *       '400':
 *         description: The ID, request body, or required book fields are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Book not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.put('/:id', bookController.updateBook);

/**
 * @openapi
 * /api/books/{id}:
 *   delete:
 *     summary: Delete a book
 *     tags:
 *       - Books
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer book ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Book deleted successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *               properties:
 *                 message:
 *                   type: string
 *       '400':
 *         description: The ID is not a positive safe integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Book not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.delete('/:id', bookController.deleteBook);

module.exports = router;
