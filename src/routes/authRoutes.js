const express = require('express');
const authController = require('../controllers/authController');

const router = express.Router();

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Log in and receive a JWT
 *     security: []
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 format: password
 *     responses:
 *       '200':
 *         description: Authenticated; the token expires after one hour.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [access_token, token_type, expires_in, user]
 *               properties:
 *                 access_token:
 *                   type: string
 *                 token_type:
 *                   type: string
 *                   example: Bearer
 *                 expires_in:
 *                   type: integer
 *                   example: 3600
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       '400':
 *         description: The credentials payload is invalid.
 *       '401':
 *         description: Credentials are invalid or the account is inactive.
 *       '500':
 *         description: Internal server or database error.
 */
router.post('/login', authController.login);

module.exports = router;
