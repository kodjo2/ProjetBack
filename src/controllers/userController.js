/**
 * @file userController.js
 * @description Gestion des requêtes HTTP liées aux utilisateurs.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const userModel = require('../models/userModel');

/** Valide et convertit un identifiant utilisateur reçu dans l’URL. */
function parseUserId(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new TypeError(
      'id doit être une chaîne composée de chiffres représentant un entier sûr strictement positif.',
    );
  }

  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new TypeError(
      'id doit être une chaîne composée de chiffres représentant un entier sûr strictement positif.',
    );
  }

  return id;
}

/** Convertit les erreurs du modèle sans révéler les erreurs internes au client. */
function respondWithError(res, error, action) {
  if (error instanceof TypeError) {
    return res.status(400).json({ message: error.message });
  }

  console.error(`Erreur lors de ${action}:`, error);
  return res.status(500).json({ message: 'Erreur interne du serveur.' });
}

/** Récupère l’identifiant de route et traite proprement ses erreurs de validation. */
function getValidatedId(req, res) {
  try {
    return parseUserId(req.params?.id);
  } catch (error) {
    respondWithError(res, error, 'valider l’identifiant utilisateur');
    return null;
  }
}

/** Retourne la liste des utilisateurs sans hash de mot de passe. */
async function getAllUsers(req, res) {
  try {
    const users = await userModel.getAllUsers();
    return res.status(200).json({ users });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les utilisateurs');
  }
}

/** Retourne un utilisateur public par son identifiant ou une réponse 404. */
async function getUserById(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const user = await userModel.getUserById(id);
    if (user === null) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    return res.status(200).json({ user });
  } catch (error) {
    return respondWithError(res, error, 'récupérer l’utilisateur');
  }
}

/** Crée un utilisateur à partir des données reçues, incluant le hash déjà calculé. */
async function createUser(req, res) {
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
    const id = await userModel.createUser(req.body);
    return res.status(201).json({
      message: 'Utilisateur créé avec succès.',
      id_user: id,
    });
  } catch (error) {
    return respondWithError(res, error, 'créer l’utilisateur');
  }
}

/**
 * Met à jour un utilisateur existant sans renvoyer de données sensibles.
 * Un échec de mise à jour est signalé comme une ressource introuvable.
 */
async function updateUser(req, res) {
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
    const existingUser = await userModel.getUserById(id);
    if (existingUser === null) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    const updated = await userModel.updateUser(id, req.body);
    if (!updated) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    return res.status(200).json({
      message: 'Utilisateur mis à jour avec succès.',
    });
  } catch (error) {
    return respondWithError(res, error, 'mettre à jour l’utilisateur');
  }
}

/** Supprime un utilisateur par son identifiant. */
async function deleteUser(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const deleted = await userModel.deleteUser(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    return res.status(200).json({
      message: 'Utilisateur supprimé avec succès.',
    });
  } catch (error) {
    return respondWithError(res, error, 'supprimer l’utilisateur');
  }
}

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
};
