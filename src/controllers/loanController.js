/**
 * @file loanController.js
 * @description Gestion des requêtes HTTP liées aux emprunts.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const loanModel = require('../models/loanModel');

/** Convertit un paramètre de route en identifiant entier sûr strictement positif. */
function parseLoanId(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Convertit les erreurs du modèle sans révéler les erreurs SQL au client. */
function respondWithError(res, error, action) {
  if (error instanceof TypeError) {
    return res.status(400).json({ message: error.message });
  }

  console.error(`Erreur lors de ${action}:`, error);
  return res.status(500).json({ message: 'Erreur interne du serveur.' });
}

/** Valide l’identifiant de route et renvoie une réponse 400 s’il est invalide. */
function getValidatedId(req, res) {
  const id = parseLoanId(req.params?.id);

  if (id === null) {
    res.status(400).json({
      message: 'id doit être une chaîne représentant un entier sûr strictement positif.',
    });
    return null;
  }

  return id;
}

/** Retourne la liste des emprunts. */
async function getAllLoans(req, res) {
  try {
    const loans = await loanModel.getAllLoans();
    return res.status(200).json({ loans });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les emprunts');
  }
}

/** Retourne un emprunt par son identifiant ou une réponse 404. */
async function getLoanById(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const loan = await loanModel.getLoanById(id);
    if (loan === null) {
      return res.status(404).json({ message: 'Emprunt introuvable.' });
    }

    return res.status(200).json({ loan });
  } catch (error) {
    return respondWithError(res, error, 'récupérer l’emprunt');
  }
}

/** Crée un emprunt à partir des données JSON de la requête. */
async function createLoan(req, res) {
  if (
    !req.body ||
    typeof req.body !== 'object' ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      message: 'Le corps de la requête doit être un objet JSON valide.',
    });
  }

  try {
    const id = await loanModel.createLoan(req.body);
    return res.status(201).json({
      message: 'Emprunt créé avec succès.',
      id_loan: id,
    });
  } catch (error) {
    return respondWithError(res, error, 'créer l’emprunt');
  }
}

/**
 * Met à jour un emprunt après avoir vérifié son existence.
 * Une mise à jour sans changement reste une opération réussie (HTTP 200).
 */
async function updateLoan(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  if (
    !req.body ||
    typeof req.body !== 'object' ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      message: 'Le corps de la requête doit être un objet JSON valide.',
    });
  }

  try {
    const existingLoan = await loanModel.getLoanById(id);
    if (existingLoan === null) {
      return res.status(404).json({ message: 'Emprunt introuvable.' });
    }

    const updated = await loanModel.updateLoan(id, req.body);
    return res.status(200).json({
      message: updated
        ? 'Emprunt mis à jour avec succès.'
        : 'Aucune modification n’a été effectuée.',
    });
  } catch (error) {
    return respondWithError(res, error, 'mettre à jour l’emprunt');
  }
}

/**
 * Enregistre le retour d’un emprunt existant en déléguant au modèle.
 * La date de retour et le statut sont gérés par le modèle.
 */
async function returnLoan(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const existingLoan = await loanModel.getLoanById(id);
    if (existingLoan === null) {
      return res.status(404).json({ message: 'Emprunt introuvable.' });
    }

    const returned = await loanModel.returnLoan(id);
    if (!returned) {
      return res.status(404).json({ message: 'Emprunt introuvable.' });
    }

    return res.status(200).json({ message: 'Retour enregistré avec succès.' });
  } catch (error) {
    return respondWithError(res, error, 'enregistrer le retour de l’emprunt');
  }
}

/** Supprime un emprunt par son identifiant. */
async function deleteLoan(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const deleted = await loanModel.deleteLoan(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Emprunt introuvable.' });
    }

    return res.status(200).json({ message: 'Emprunt supprimé avec succès.' });
  } catch (error) {
    return respondWithError(res, error, 'supprimer l’emprunt');
  }
}

module.exports = {
  getAllLoans,
  getLoanById,
  createLoan,
  updateLoan,
  returnLoan,
  deleteLoan,
};
