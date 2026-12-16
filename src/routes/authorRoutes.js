/**
 * @file authorRoutes.js
 * @description Routes HTTP pour la gestion des auteurs.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     Author:
 *       type: object
 *       required:
 *         - id_author
 *         - first_name
 *         - last_name
 *       properties:
 *         id_author:
 *           type: integer
 *         first_name:
 *           type: string
 *         last_name:
 *           type: string
 *         date_of_birth:
 *           type: string
 *           format: date
 *           nullable: true
 *         nationality:
 *           type: string
 *           nullable: true
 *     AuthorInput:
 *       type: object
 *       required:
 *         - first_name
 *         - last_name
 *       properties:
 *         first_name:
 *           type: string
 *         last_name:
 *           type: string
 *         date_of_birth:
 *           type: string
 *           format: date
 *           nullable: true
 *         nationality:
 *           type: string
 *           nullable: true
 *     AuthorError:
 *       type: object
 *       required:
 *         - message
 *       properties:
 *         message:
 *           type: string
 */

const express = require('express');
const authorController = require('../controllers/authorController');
const { requireAuth, requireRoles } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(requireAuth, requireRoles('admin', 'librarian'));

/**
 * @openapi
 * /api/authors:
 *   get:
 *     summary: List authors
 *     tags:
 *       - Authors
 *     responses:
 *       '200':
 *         description: Authors returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - authors
 *               properties:
 *                 authors:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Author'
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 */
router.get('/', authorController.getAllAuthors);

/**
 * @openapi
 * /api/authors/{id}:
 *   get:
 *     summary: Get an author by ID
 *     tags:
 *       - Authors
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive integer author ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Author returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - author
 *               properties:
 *                 author:
 *                   $ref: '#/components/schemas/Author'
 *       '400':
 *         description: The ID is not a positive integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '404':
 *         description: Author not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 */
router.get('/:id', authorController.getAuthorById);

/**
 * @openapi
 * /api/authors:
 *   post:
 *     summary: Create an author
 *     tags:
 *       - Authors
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AuthorInput'
 *     responses:
 *       '201':
 *         description: Author created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - id_author
 *               properties:
 *                 message:
 *                   type: string
 *                 id_author:
 *                   type: integer
 *       '400':
 *         description: The request body or author names are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 */
router.post('/', authorController.createAuthor);

/**
 * @openapi
 * /api/authors/{id}:
 *   put:
 *     summary: Update an author
 *     tags:
 *       - Authors
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive integer author ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AuthorInput'
 *     responses:
 *       '200':
 *         description: Author updated, or no changes were made.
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
 *         description: The ID, request body, or author names are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '404':
 *         description: Author not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 */
router.put('/:id', authorController.updateAuthor);

/**
 * @openapi
 * /api/authors/{id}:
 *   delete:
 *     summary: Delete an author
 *     tags:
 *       - Authors
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive integer author ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Author deleted successfully.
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
 *         description: The ID is not a positive integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '404':
 *         description: Author not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthorError'
 */
router.delete('/:id', authorController.deleteAuthor);

module.exports = router;
