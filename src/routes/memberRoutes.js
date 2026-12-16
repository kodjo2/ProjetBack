/**
 * @file memberRoutes.js
 * @description Routes HTTP pour la gestion des membres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     Member:
 *       type: object
 *       required:
 *         - id_member
 *         - first_name
 *         - last_name
 *         - email
 *         - registration_date
 *         - status
 *       properties:
 *         id_member:
 *           type: integer
 *         first_name:
 *           type: string
 *         last_name:
 *           type: string
 *         email:
 *           type: string
 *         phone:
 *           type: string
 *           nullable: true
 *         registration_date:
 *           type: string
 *           format: date
 *         status:
 *           type: string
 *     MemberInput:
 *       type: object
 *       required:
 *         - first_name
 *         - last_name
 *         - email
 *         - registration_date
 *         - status
 *       properties:
 *         first_name:
 *           type: string
 *         last_name:
 *           type: string
 *         email:
 *           type: string
 *         phone:
 *           type: string
 *           nullable: true
 *         registration_date:
 *           type: string
 *           format: date
 *         status:
 *           type: string
 */

const express = require('express');
const memberController = require('../controllers/memberController');
const { requireAuth, requireRoles } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(requireAuth, requireRoles('admin', 'librarian'));

/**
 * @openapi
 * /api/members:
 *   get:
 *     summary: List members
 *     tags:
 *       - Members
 *     responses:
 *       '200':
 *         description: Members returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - members
 *               properties:
 *                 members:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Member'
 *       '500':
 *         description: Internal server or database error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/', memberController.getAllMembers);

/**
 * @openapi
 * /api/members/{id}:
 *   get:
 *     summary: Get a member by ID
 *     tags:
 *       - Members
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer member ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Member returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - member
 *               properties:
 *                 member:
 *                   $ref: '#/components/schemas/Member'
 *       '400':
 *         description: The ID is not a positive safe integer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Member not found.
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
router.get('/:id', memberController.getMemberById);

/**
 * @openapi
 * /api/members:
 *   post:
 *     summary: Create a member
 *     tags:
 *       - Members
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MemberInput'
 *     responses:
 *       '201':
 *         description: Member created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - id_member
 *               properties:
 *                 message:
 *                   type: string
 *                 id_member:
 *                   type: integer
 *       '400':
 *         description: The request body or required member fields are invalid.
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
router.post('/', memberController.createMember);

/**
 * @openapi
 * /api/members/{id}:
 *   put:
 *     summary: Update a member
 *     tags:
 *       - Members
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer member ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MemberInput'
 *     responses:
 *       '200':
 *         description: Member updated, or no changes were made.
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
 *         description: The ID, request body, or required member fields are invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       '404':
 *         description: Member not found.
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
router.put('/:id', memberController.updateMember);

/**
 * @openapi
 * /api/members/{id}:
 *   delete:
 *     summary: Delete a member
 *     tags:
 *       - Members
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Positive safe integer member ID.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Member deleted successfully.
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
 *         description: Member not found.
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
router.delete('/:id', memberController.deleteMember);

module.exports = router;
