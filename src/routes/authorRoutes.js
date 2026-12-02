/**
 * @file authorRoutes.js
 * @description Routes HTTP pour la gestion des auteurs.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const express = require('express');
const authorController = require('../controllers/authorController');

const router = express.Router();

router.get('/', authorController.getAllAuthors);
router.get('/:id', authorController.getAuthorById);
router.post('/', authorController.createAuthor);
router.put('/:id', authorController.updateAuthor);
router.delete('/:id', authorController.deleteAuthor);

module.exports = router;
