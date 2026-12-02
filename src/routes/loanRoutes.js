/**
 * @file loanRoutes.js
 * @description Routes HTTP pour la gestion des emprunts.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const express = require('express');
const loanController = require('../controllers/loanController');

const router = express.Router();

router.get('/', loanController.getAllLoans);
router.get('/:id', loanController.getLoanById);
router.post('/', loanController.createLoan);
router.put('/:id', loanController.updateLoan);
router.patch('/:id/return', loanController.returnLoan);
router.delete('/:id', loanController.deleteLoan);

module.exports = router;
