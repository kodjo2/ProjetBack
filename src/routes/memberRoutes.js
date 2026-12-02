/**
 * @file memberRoutes.js
 * @description Routes HTTP pour la gestion des membres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const express = require('express');
const memberController = require('../controllers/memberController');

const router = express.Router();

router.get('/', memberController.getAllMembers);
router.get('/:id', memberController.getMemberById);
router.post('/', memberController.createMember);
router.put('/:id', memberController.updateMember);
router.delete('/:id', memberController.deleteMember);

module.exports = router;
