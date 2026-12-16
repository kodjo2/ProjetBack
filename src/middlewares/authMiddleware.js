const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');
const { getJwtSecret } = require('../utils/jwt');

function sendUnauthorized(res) {
  return res.status(401).json({ message: 'Authentification requise.' });
}

async function requireAuth(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  if (!match) {
    return sendUnauthorized(res);
  }

  try {
    const payload = jwt.verify(match[1], getJwtSecret(), {
      algorithms: ['HS256'],
    });
    if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
      return sendUnauthorized(res);
    }

    const userId = Number(payload.sub);
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      String(userId) !== payload.sub
    ) {
      return sendUnauthorized(res);
    }

    const user = await userModel.getUserById(userId);
    if (!user || String(user.status).toLowerCase() !== 'active') {
      return sendUnauthorized(res);
    }

    req.authenticatedUser = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return sendUnauthorized(res);
    }

    console.error('Erreur lors de la vérification du jeton:', error);
    return res.status(500).json({ message: 'Erreur interne du serveur.' });
  }
}

function requireRoles(...roles) {
  const allowedRoles = new Set(roles.map((role) => role.toLowerCase()));

  return (req, res, next) => {
    const userRole = req.authenticatedUser?.role;
    if (
      typeof userRole !== 'string' ||
      !allowedRoles.has(userRole.toLowerCase())
    ) {
      return res.status(403).json({ message: 'Accès interdit.' });
    }

    return next();
  };
}

module.exports = { requireAuth, requireRoles };
