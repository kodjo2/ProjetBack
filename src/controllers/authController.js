const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');
const { verifyPassword } = require('../utils/passwords');
const { getJwtSecret } = require('../utils/jwt');

function isActive(user) {
  return String(user.status).toLowerCase() === 'active';
}

async function login(req, res) {
  if (
    !req.body ||
    typeof req.body !== 'object' ||
    Array.isArray(req.body) ||
    typeof req.body.email !== 'string' ||
    typeof req.body.password !== 'string'
  ) {
    return res.status(400).json({
      message: 'email et password sont requis.',
    });
  }

  try {
    const user = await userModel.getUserByEmail(req.body.email);
    if (
      !user ||
      !isActive(user) ||
      !(await verifyPassword(req.body.password, user.password_hash))
    ) {
      return res.status(401).json({ message: 'Identifiants invalides.' });
    }

    const accessToken = jwt.sign({}, getJwtSecret(), {
      algorithm: 'HS256',
      subject: String(user.id_user),
      expiresIn: '1h',
    });

    return res.status(200).json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id_user: user.id_user,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      return res.status(400).json({ message: 'Adresse e-mail invalide.' });
    }

    console.error('Erreur lors de la connexion:', error);
    return res.status(500).json({ message: 'Erreur interne du serveur.' });
  }
}

module.exports = { login };
