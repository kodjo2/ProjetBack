/**
 * @file bookController.js
 * @description Gestion des requêtes HTTP liées aux livres.
 * @author Attivon Kodjo
 * @date 2026-12-02
 */

const bookModel = require('../models/bookModel');

/** Convertit un paramètre de route en identifiant entier sûr strictement positif. */
function parseBookId(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Convertit les erreurs du modèle en réponses HTTP sans révéler les erreurs SQL. */
function respondWithError(res, error, action) {
  if (error instanceof TypeError) {
    return res.status(400).json({ message: error.message });
  }

  if (error?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'Un livre avec cet inventory_code existe déjà.' });
  }

  if (error?.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ message: 'Ce livre est référencé par un historique d’emprunt.' });
  }

  if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(404).json({ message: 'Auteur introuvable.' });
  }

  console.error(`Erreur lors de ${action}:`, error);
  return res.status(500).json({ message: 'Erreur interne du serveur.' });
}

/** Valide l’identifiant de route et renvoie une réponse 400 s’il est invalide. */
function getValidatedId(req, res) {
  const id = parseBookId(req.params?.id);

  if (id === null) {
    res.status(400).json({
      message: 'id doit être une chaîne représentant un entier sûr strictement positif.',
    });
    return null;
  }

  return id;
}

/** Retourne la liste des livres. */
async function getAllBooks(req, res) {
  try {
    const books = await bookModel.getAllBooks();
    return res.status(200).json({ books });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les livres');
  }
}

async function searchBooks(req, res) {
  try {
    const books = await bookModel.searchBooks(req.query?.q);
    return res.status(200).json({ books });
  } catch (error) {
    return respondWithError(res, error, 'rechercher les livres');
  }
}

async function getAvailableBooks(req, res) {
  try {
    const books = await bookModel.getAvailableBooks();
    return res.status(200).json({ books });
  } catch (error) {
    return respondWithError(res, error, 'récupérer les livres disponibles');
  }
}

/** Retourne un livre par son identifiant ou une réponse 404. */
async function getBookById(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const book = await bookModel.getBookById(id);
    if (book === null) {
      return res.status(404).json({ message: 'Livre introuvable.' });
    }

    return res.status(200).json({ book });
  } catch (error) {
    return respondWithError(res, error, 'récupérer le livre');
  }
}

/** Crée un livre à partir des données JSON de la requête. */
async function createBook(req, res) {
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
    const id = await bookModel.createBook(req.body);
    return res.status(201).json({
      message: 'Livre créé avec succès.',
      id_book: id,
    });
  } catch (error) {
    return respondWithError(res, error, 'créer le livre');
  }
}

/**
 * Met à jour un livre après avoir vérifié son existence.
 * Une mise à jour sans changement reste une opération réussie (HTTP 200).
 */
async function updateBook(req, res) {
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
    const existingBook = await bookModel.getBookById(id);
    if (existingBook === null) {
      return res.status(404).json({ message: 'Livre introuvable.' });
    }

    const updated = await bookModel.updateBook(id, req.body);
    return res.status(200).json({
      message: updated
        ? 'Livre mis à jour avec succès.'
        : 'Aucune modification n’a été effectuée.',
    });
  } catch (error) {
    return respondWithError(res, error, 'mettre à jour le livre');
  }
}

/** Supprime un livre par son identifiant. */
async function deleteBook(req, res) {
  const id = getValidatedId(req, res);
  if (id === null) {
    return;
  }

  try {
    const deleted = await bookModel.deleteBook(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Livre introuvable.' });
    }

    return res.status(200).json({ message: 'Livre supprimé avec succès.' });
  } catch (error) {
    return respondWithError(res, error, 'supprimer le livre');
  }
}

module.exports = {
  getAllBooks,
  searchBooks,
  getAvailableBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
};
