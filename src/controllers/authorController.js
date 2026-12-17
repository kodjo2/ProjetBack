/**
 * @file authorController.js
 * @description Gestion des requêtes HTTP liées aux auteurs.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const authorModel = require('../models/authorModel');

function parseAuthorId(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function respondWithError(res, error, action) {
  if (error instanceof TypeError) {
    return res.status(400).json({ message: error.message });
  }

  if (error?.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ message: 'Cet auteur possède des livres associés.' });
  }

  console.error(`Erreur lors de ${action}:`, error);
  return res.status(500).json({ message: 'Erreur interne du serveur.' });
}

function getValidatedId(req, res) {
  const id = parseAuthorId(req.params?.id);

  if (id === null) {
    res.status(400).json({
      message: 'id doit être un entier strictement positif.',
    });
    return null;
  }

  return id;
}

/** Retourne la liste des auteurs. */
async function getAllAuthors(req, res) {
  try {
    const authors = await authorModel.getAllAuthors();
    return res.status(200).json({ authors });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les auteurs');
  }
}

/** Retourne un auteur par son identifiant ou une réponse 404. */
async function getAuthorById(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const author = await authorModel.getAuthorById(id);
    if (author === null) {
      return res.status(404).json({ message: 'Auteur introuvable.' });
    }

    return res.status(200).json({ author });
  } catch (error) {
    return respondWithError(res, error, 'récupérer l’auteur');
  }
}

/** Crée un auteur à partir des données JSON de la requête. */
async function createAuthor(req, res) {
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
    const id = await authorModel.createAuthor(req.body);
    return res.status(201).json({
      message: 'Auteur créé avec succès.',
      id_author: id,
    });
  } catch (error) {
    return respondWithError(res, error, 'créer l’auteur');
  }
}

/**
 * Met à jour un auteur après avoir vérifié son existence.
 * Une mise à jour sans changement reste une opération réussie (HTTP 200).
 */
async function updateAuthor(req, res) {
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
    const existingAuthor = await authorModel.getAuthorById(id);
    if (existingAuthor === null) {
      return res.status(404).json({ message: 'Auteur introuvable.' });
    }

    const updated = await authorModel.updateAuthor(id, req.body);
    return res.status(200).json({
      message: updated
        ? 'Auteur mis à jour avec succès.'
        : 'Aucune modification n’a été effectuée.',
    });
  } catch (error) {
    return respondWithError(res, error, 'mettre à jour l’auteur');
  }
}

/** Supprime un auteur par son identifiant. */
async function deleteAuthor(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const deleted = await authorModel.deleteAuthor(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Auteur introuvable.' });
    }

    return res.status(200).json({ message: 'Auteur supprimé avec succès.' });
  } catch (error) {
    return respondWithError(res, error, 'supprimer l’auteur');
  }
}

module.exports = {
  getAllAuthors,
  getAuthorById,
  createAuthor,
  updateAuthor,
  deleteAuthor,
};
