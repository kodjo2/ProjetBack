require('dotenv').config();

const cors = require('cors');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { testConnection } = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const swaggerSpec = require('./config/swagger');
const { getJwtSecret } = require('./utils/jwt');
const userRoutes = require('./routes/userRoutes');
const authorRoutes = require('./routes/authorRoutes');
const bookRoutes = require('./routes/bookRoutes');
const memberRoutes = require('./routes/memberRoutes');
const loanRoutes = require('./routes/loanRoutes');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/authors', authorRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/loans', loanRoutes);

app.use((req, res) => {
  return res.status(404).json({ message: 'Route introuvable.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status =
    Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;

  if (status >= 500) {
    console.error('Erreur HTTP non gérée:', error);
  }

  return res.status(status).json({
    message:
      status === 400
        ? 'Le corps JSON de la requête est invalide.'
        : status === 413
          ? 'La requête est trop volumineuse.'
          : 'Erreur interne du serveur.',
  });
});

async function startServer() {
  try {
    getJwtSecret();
  } catch (error) {
    console.error('Démarrage annulé : JWT_SECRET doit contenir au moins 32 octets.');
    process.exitCode = 1;
    return;
  }

  try {
    await testConnection();
  } catch {
    console.error('Démarrage annulé : connexion à MySQL impossible.');
    process.exitCode = 1;
    return;
  }

  app.listen(port, () => {
    console.log(`Library Manager API listening on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
