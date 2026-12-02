/**
 * @file bookRoutes.js
 * @description Routes HTTP pour la gestion des livres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const express = require('express');
const bookController = require('../controllers/bookController');

const router = express.Router();

router.get('/', bookController.getAllBooks);
router.get('/:id', bookController.getBookById);
router.post('/', bookController.createBook);
router.put('/:id', bookController.updateBook);
router.delete('/:id', bookController.deleteBook);

module.exports = router;
