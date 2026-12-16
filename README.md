# Library Manager API

API REST pour gérer une bibliothèque.

## Technologies

- Node.js
- Express
- MySQL
- Swagger pour la documentation de l'API

## Configuration et lancement

1. Installer les dépendances avec `npm ci`.
2. Copier `.env.example` vers `.env`, puis renseigner les paramètres MySQL.
3. Générer un secret JWT avec `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` et le placer dans `JWT_SECRET`. Il doit rester privé et ne jamais être commité.
4. Créer le schéma MySQL depuis `Library_Manager_API_MLD.sql`.
5. Lancer l'API avec `npm run dev` en développement ou `npm start` autrement.

La documentation interactive est disponible sur `http://localhost:3000/api-docs`.

## Authentification et rôles

Toutes les routes `/api/authors`, `/api/books`, `/api/members`, `/api/loans` et `/api/users` nécessitent un jeton Bearer JWT. Seule la connexion est publique :

```http
POST /api/auth/login
Content-Type: application/json

{"email":"bibliothecaire@example.com","password":"mot-de-passe"}
```

Le jeton retourné expire après une heure. Les comptes inactifs ne peuvent pas se connecter. Les rôles acceptés sont `admin` et `librarian` : les deux gèrent les auteurs, livres, membres et emprunts; seul `admin` gère les comptes utilisateur et leurs rôles. L'inscription n'est pas publique.

Pour créer le premier administrateur, renseigner temporairement `BOOTSTRAP_ADMIN_FIRST_NAME`, `BOOTSTRAP_ADMIN_LAST_NAME`, `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD` dans `.env`, puis exécuter `npm run bootstrap:admin`. Le script refuse de créer ce compte si la table `USER` contient déjà un utilisateur. Supprimer ensuite la variable du mot de passe de `.env`.

Un administrateur crée les comptes suivants avec `POST /api/users`. Le corps contient `first_name`, `last_name`, `email`, `password`, `role` et `status`; le mot de passe est haché par l'API avant stockage. Ne jamais envoyer de `password_hash`.

## Règles des emprunts

L'échéance est calculée 14 jours après la date d'emprunt. Un livre ne peut avoir qu'un emprunt non retourné à la fois; un nouvel emprunt est possible après l'enregistrement effectif du retour avec `PATCH /api/loans/{id}/return`. Un emprunt actif ne peut pas être supprimé. L'utilisateur responsable est toujours celui du jeton authentifié.

## Tests

`npm test` exécute les tests des modèles et les tests HTTP d'authentification/autorisation. Ils nécessitent une base MySQL `library_manager` configurée dans `.env`.
