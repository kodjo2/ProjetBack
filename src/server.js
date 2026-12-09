require('dotenv').config();

const cors = require('cors');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { testConnection } = require('./config/database');
const swaggerSpec = require('./config/swagger');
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
app.use('/api/users', userRoutes);
app.use('/api/authors', authorRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/loans', loanRoutes);

async function startServer() {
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

startServer();
