/**
 * @file userModel.js
 * @description Accès aux données et opérations CRUD sur la table USER.
 * @author Attivon Kodjo
 * @date 2026-11-25
 */

const { pool } = require("../config/database");

const publicUserColumns = "id_user, first_name, last_name, email, role, status";

function characterLength(value) {
  return Array.from(value).length;
}

function normalizeEmail(email) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";

  if (
    typeof email !== "string" ||
    characterLength(normalizedEmail) > 255 ||
    !/^[^\s@.]+(?:\.[^\s@.]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(
      normalizedEmail,
    )
  ) {
    throw new TypeError(
      "email doit être une adresse e-mail valide de 255 caractères maximum.",
    );
  }

  return normalizedEmail;
}

function validateId(id) {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new TypeError("id doit être un entier strictement positif.");
  }
}

function validateRequiredString(value, field, maxLength) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new TypeError(`${field} doit être une chaîne non vide.`);
  }

  const normalizedValue = value.trim();
  if (characterLength(normalizedValue) > maxLength) {
    throw new TypeError(
      `${field} ne doit pas dépasser ${maxLength} caractères.`,
    );
  }

  return normalizedValue;
}

function validateUser(user, { requirePasswordHash = true } = {}) {
  if (!user || typeof user !== "object") {
    throw new TypeError("user doit être un objet valide.");
  }

  const validatedUser = {
    first_name: validateRequiredString(user.first_name, "first_name", 100),
    last_name: validateRequiredString(user.last_name, "last_name", 100),
    email: normalizeEmail(user.email),
    role: validateRequiredString(user.role, "role", 30),
    status: validateRequiredString(user.status, "status", 30),
  };

  if (requirePasswordHash || user.password_hash !== undefined) {
    if (
      typeof user.password_hash !== "string" ||
      user.password_hash.trim() === ""
    ) {
      throw new TypeError("password_hash doit être une chaîne non vide.");
    }

    const passwordHash = user.password_hash.trim();
    if (characterLength(passwordHash) > 255) {
      throw new TypeError(
        "password_hash ne doit pas dépasser 255 caractères.",
      );
    }

    validatedUser.password_hash = passwordHash;
  }

  return validatedUser;
}

/** Récupère la liste des utilisateurs sans leur hash de mot de passe. */
async function getAllUsers() {
  const [rows] = await pool.execute(
    `SELECT ${publicUserColumns} FROM \`USER\``,
  );
  return rows;
}

/** Récupère un utilisateur par identifiant, sans son hash de mot de passe. */
async function getUserById(id) {
  validateId(id);
  const [rows] = await pool.execute(
    `SELECT ${publicUserColumns} FROM \`USER\` WHERE id_user = ?`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Recherche un utilisateur pour une vérification interne d'authentification.
 * Le résultat contient password_hash et ne doit jamais être exposé au client.
 */
async function getUserByEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  const [rows] = await pool.execute(
    `SELECT id_user, first_name, last_name, email, password_hash, role, status
     FROM \`USER\` WHERE email = ?`,
    [normalizedEmail],
  );
  return rows[0] ?? null;
}

/**
 * Crée un utilisateur à partir d'un password_hash déjà produit en amont.
 * La fonction ne reçoit ni ne stocke de mot de passe en clair.
 */
async function createUser(user) {
  const validUser = validateUser(user);
  const [result] = await pool.execute(
    `INSERT INTO \`USER\` (first_name, last_name, email, password_hash, role, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      validUser.first_name,
      validUser.last_name,
      validUser.email,
      validUser.password_hash,
      validUser.role,
      validUser.status,
    ],
  );
  return result.insertId;
}

/**
 * Met à jour les informations utilisateur. password_hash est facultatif;
 * lorsqu'il est absent, le hash existant n'est pas modifié.
 */
async function updateUser(id, user) {
  validateId(id);
  const validUser = validateUser(user, { requirePasswordHash: false });

  if (validUser.password_hash === undefined) {
    const [result] = await pool.execute(
      `UPDATE \`USER\`
       SET first_name = ?, last_name = ?, email = ?, role = ?, status = ?
       WHERE id_user = ?`,
      [
        validUser.first_name,
        validUser.last_name,
        validUser.email,
        validUser.role,
        validUser.status,
        id,
      ],
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.execute(
    `UPDATE \`USER\`
     SET first_name = ?, last_name = ?, email = ?, password_hash = ?, role = ?, status = ?
     WHERE id_user = ?`,
    [
      validUser.first_name,
      validUser.last_name,
      validUser.email,
      validUser.password_hash,
      validUser.role,
      validUser.status,
      id,
    ],
  );
  return result.affectedRows > 0;
}

/** Supprime un utilisateur par identifiant. */
async function deleteUser(id) {
  validateId(id);
  const [result] = await pool.execute("DELETE FROM `USER` WHERE id_user = ?", [
    id,
  ]);
  return result.affectedRows > 0;
}

module.exports = {
  getAllUsers,
  getUserById,
  getUserByEmail,
  createUser,
  updateUser,
  deleteUser,
};
