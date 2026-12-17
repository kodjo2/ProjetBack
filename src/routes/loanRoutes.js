/**
 * @file loanRoutes.js
 * @description Routes HTTP pour la gestion des emprunts.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     Loan:
 *       type: object
 *       required:
 *         - id_loan
 *         - loan_date
 *         - due_date
 *         - return_date
 *         - status
 *         - id_member
 *         - id_book
 *         - id_user
 *       properties:
 *         id_loan:
 *           type: integer
 *         loan_date:
 *           type: string
 *           format: date
 *         due_date:
 *           type: string
 *           format: date
 *           description: Calculated as 14 days after loan_date.
 *         return_date:
 *           type: string
 *           format: date
 *           nullable: true
 *         status:
 *           type: string
 *         id_member:
 *           type: integer
 *           description: References an existing member.
 *         id_book:
 *           type: integer
 *           description: References an existing book.
 *         id_user:
 *           type: integer
 *           description: References an existing user.
 *     LoanInput:
 *       type: object
 *       required:
 *         - status
 *         - id_member
 *         - id_book
 *       properties:
 *         status:
 *           type: string
 *         id_member:
 *           type: integer
 *           minimum: 1
 *           description: ID of an existing member.
 *         id_book:
 *           type: integer
 *           minimum: 1
 *           description: ID of an existing book.
 *     LoanUpdateInput:
 *       allOf:
 *         - $ref: '#/components/schemas/LoanInput'
 *         - type: object
 *           description: id_user is assigned at creation and cannot be changed. Use the return endpoint to record a return.
 */

const express = require('express');
const loanController = require('../controllers/loanController');
const { requireAuth, requireRoles } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(requireAuth, requireRoles('admin', 'librarian'));

/**
 * @openapi
 * /api/loans:
 *   get:
 *     summary: List loans
 *     tags:
 *       - Loans
 *     responses:
 *       '200':
 *         description: Loans returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - loans
 *               properties:
 *                 loans:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Loan'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/', loanController.getAllLoans);

/**
 * @openapi
 * /api/loans/active:
 *   get:
 *     summary: List active loans
 *     description: Returns loans that have not been returned.
 *     tags:
 *       - Loans
 *     responses:
 *       '200':
 *         description: Active loans returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 loans:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Loan'
 */
router.get('/active', loanController.getActiveLoans);

/**
 * @openapi
 * /api/loans/overdue:
 *   get:
 *     summary: List overdue loans
 *     description: Returns unreturned loans whose due_date is before the current database date.
 *     tags:
 *       - Loans
 *     responses:
 *       '200':
 *         description: Overdue loans returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 loans:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Loan'
 */
router.get('/overdue', loanController.getOverdueLoans);

/**
 * @openapi
 * /api/loans/{id}:
 *   get:
 *     summary: Get a loan by ID
 *     tags:
 *       - Loans
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer loan ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Loan returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - loan
 *               properties:
 *                 loan:
 *                   $ref: '#/components/schemas/Loan'
 *       '400':
 *         description: The ID is not a positive safe integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Loan not found.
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
router.get('/:id', loanController.getLoanById);

/**
 * @openapi
 * /api/loans:
 *   post:
 *     summary: Create a loan
 *     description: Loan dates are generated by the server, and id_user is taken from the authenticated user.
 *     tags:
 *       - Loans
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoanInput'
 *     responses:
 *       '201':
 *         description: Loan created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - id_loan
 *               properties:
 *                 message:
 *                   type: string
 *                 id_loan:
 *                   type: integer
 *       '400':
 *         description: The request body or required loan fields are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '403':
 *         description: The authenticated user cannot be assigned to this loan.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '409':
 *         description: The book already has an active loan or the member is inactive.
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
router.post('/', loanController.createLoan);

/**
 * @openapi
 * /api/loans/{id}:
 *   put:
 *     summary: Update a loan
 *     tags:
 *       - Loans
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer loan ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoanUpdateInput'
 *     responses:
 *       '200':
 *         description: Loan updated, or no changes were made.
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
 *         description: The ID, request body, or required loan fields are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Loan not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '409':
 *         description: The target book already has an active loan.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '403':
 *         description: The loan attribution cannot be changed.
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
router.put('/:id', loanController.updateLoan);

/**
 * @openapi
 * /api/loans/{id}/return:
 *   patch:
 *     summary: Record the return of a loan
 *     description: Sets return_date to the current date and status to Returned.
 *     tags:
 *       - Loans
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer loan ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Loan return recorded successfully.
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
 *         description: Loan not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '409':
 *         description: Loan has already been returned.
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
router.patch('/:id/return', loanController.returnLoan);

/**
 * @openapi
 * /api/loans/{id}:
 *   delete:
 *     summary: Delete a loan
 *     tags:
 *       - Loans
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer loan ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Loan deleted successfully.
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
 *         description: Loan not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '409':
 *         description: Loan deletion is disabled to preserve loan history.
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
router.delete('/:id', loanController.deleteLoan);

module.exports = router;
