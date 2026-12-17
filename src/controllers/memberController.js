/**
 * @file memberController.js
 * @description Gestion des requêtes HTTP liées aux membres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const memberModel = require('../models/memberModel');

/** Convertit un paramètre de route en identifiant entier sûr strictement positif. */
function parseMemberId(value) {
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

  if (error?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'Un membre avec cet e-mail existe déjà.' });
  }

  if (error?.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ message: 'Ce membre est référencé par un historique d’emprunt.' });
  }

  console.error(`Erreur lors de ${action}:`, error);
  return res.status(500).json({ message: 'Erreur interne du serveur.' });
}

/** Valide l’identifiant de route et renvoie une réponse 400 s’il est invalide. */
function getValidatedId(req, res) {
  const id = parseMemberId(req.params?.id);

  if (id === null) {
    res.status(400).json({
      message: 'id doit être une chaîne représentant un entier sûr strictement positif.',
    });
    return null;
  }

  return id;
}

/** Retourne la liste des membres. */
async function getAllMembers(req, res) {
  try {
    const members = await memberModel.getAllMembers();
    return res.status(200).json({ members });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les membres');
  }
}

/** Retourne un membre par son identifiant ou une réponse 404. */
async function getMemberById(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const member = await memberModel.getMemberById(id);
    if (member === null) {
      return res.status(404).json({ message: 'Membre introuvable.' });
    }

    return res.status(200).json({ member });
  } catch (error) {
    return respondWithError(res, error, 'récupérer le membre');
  }
}

/** Crée un membre à partir des données JSON de la requête. */
async function createMember(req, res) {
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
    const id = await memberModel.createMember(req.body);
    return res.status(201).json({
      message: 'Membre créé avec succès.',
      id_member: id,
    });
  } catch (error) {
    return respondWithError(res, error, 'créer le membre');
  }
}

/**
 * Met à jour un membre après avoir vérifié son existence.
 * Une mise à jour sans changement reste une opération réussie (HTTP 200).
 */
async function updateMember(req, res) {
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
    const existingMember = await memberModel.getMemberById(id);
    if (existingMember === null) {
      return res.status(404).json({ message: 'Membre introuvable.' });
    }

    const updated = await memberModel.updateMember(id, req.body);
    return res.status(200).json({
      message: updated
        ? 'Membre mis à jour avec succès.'
        : 'Aucune modification n’a été effectuée.',
    });
  } catch (error) {
    return respondWithError(res, error, 'mettre à jour le membre');
  }
}

/** Supprime un membre par son identifiant. */
async function deleteMember(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const deleted = await memberModel.deleteMember(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Membre introuvable.' });
    }

    return res.status(200).json({ message: 'Membre supprimé avec succès.' });
  } catch (error) {
    return respondWithError(res, error, 'supprimer le membre');
  }
}

module.exports = {
  getAllMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember,
};
