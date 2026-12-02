/**
 * @file userRoutes.js
 * @description Routes HTTP pour la gestion des utilisateurs.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const express = require('express');
const userController = require('../controllers/userController');

const router = express.Router();

router.get('/', userController.getAllUsers);
router.get('/:id', userController.getUserById);
router.post('/', userController.createUser);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);

module.exports = router;
