# Library Manager API

API REST pour gérer une bibliothèque.

## Technologies

- Node.js
- Express
- MySQL
- Swagger pour la documentation de l'API

## Configuration et lancement

1. Installer les dépendances avec `npm ci`.
2. Copier `.env.example` vers `.env`, puis renseigner `DB_HOST`, `DB_USER`, `DB_PASSWORD` et `DB_NAME` avec la configuration MySQL de l'application. L'exemple utilise `root`; choisissez un compte MySQL adapté à votre environnement.
3. Générer un secret JWT avec `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` et le placer dans `JWT_SECRET`. Il doit contenir au moins 32 octets, rester privé et ne jamais être commité.
4. Pour une base neuve uniquement, créer le schéma MySQL depuis `Library_Manager_API_MLD.sql`.
5. Lancer l'API avec `npm run dev` en développement ou `npm start` autrement.

Ne relancez pas `Library_Manager_API_MLD.sql` sur une base existante : ce script contient des `DROP TABLE`. Pour faire évoluer une base existante, sauvegardez-la et vérifiez les précontrôles de `migrations/20261203_book_inventory_isbn.sql` : la première requête doit renvoyer `0` et la seconde ne doit renvoyer aucune ligne. Corrigez les valeurs NULL, vides ou en doublon avant d'exécuter la migration manuellement. Cette migration n'est pas appliquée automatiquement; vérifiez l'état de votre base avant toute opération.

La documentation interactive Swagger est disponible sur `http://localhost:3000/api-docs` (ou sur le port configuré par `PORT`). Cette page est servie sans authentification.

## Authentification et rôles

Les routes métier `/api/authors`, `/api/books`, `/api/members`, `/api/loans` et `/api/users` nécessitent un jeton Bearer JWT. La route fonctionnelle publique est la connexion :

```http
POST /api/auth/login
Content-Type: application/json

{"email":"bibliothecaire@example.com","password":"mot-de-passe"}
```

Le jeton retourné expire après une heure. Le middleware vérifie le jeton et relit le compte; un compte dont le statut n'est pas `Active` ne peut pas accéder aux routes protégées. Les rôles acceptés par l'API sont `admin` et `librarian` : les deux gèrent les auteurs, livres, membres et emprunts; seul `admin` gère les comptes utilisateur et leurs rôles. L'inscription n'est pas publique.

Pour créer le premier administrateur d'une base vide, renseigner temporairement `BOOTSTRAP_ADMIN_FIRST_NAME`, `BOOTSTRAP_ADMIN_LAST_NAME`, `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD` dans `.env`, puis exécuter `npm run bootstrap:admin`. Le script refuse de créer ce compte si la table `USER` contient déjà un utilisateur. Après l'opération, retirer les variables `BOOTSTRAP_ADMIN_*` temporaires de `.env`, notamment celle du mot de passe.

### Récupération contrôlée du premier administrateur

Cette procédure exceptionnelle sert lorsqu'aucun compte `admin` n'existe, mais que `USER` contient déjà des comptes et que le bootstrap initial est donc refusé. Elle promeut un compte existant; elle ne crée pas de compte et ne réinitialise aucun mot de passe. Elle ne doit pas être considérée comme automatique ni exécutée sans vérification préalable de l'identité et de l'autorisation de la personne concernée.

La récupération est une opération locale, réservée à une personne autorisée. Avant de commencer, vérifier que `.env` pointe vers la base voulue, puis confirmer l'identité du titulaire et faire approuver la promotion par le processus administratif hors bande prévu. Consigner cette approbation selon la procédure interne. Pour examiner les comptes sans afficher les hashes :

```sql
SELECT id_user, first_name, last_name, email, role, status
FROM `USER`
ORDER BY id_user;
```

Le compte ciblé doit exister, être `Active` et avoir le rôle `librarian`; aucun compte ne doit déjà avoir le rôle `admin`. Le script vérifie ces conditions et ne modifie que le rôle du compte sélectionné.

La clé de récupération doit avoir été générée et confiée au gestionnaire de secrets par une personne autorisée, séparément de l'opération. Si aucune clé pré-provisionnée n'est disponible, arrêter et faire autoriser sa provision. Ne pas générer une clé juste avant de lancer la récupération. Exemple de génération lors du provisionnement préalable :

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Dans un terminal PowerShell interactif autorisé, saisir la clé récupérée depuis le gestionnaire de secrets. La saisie est masquée. La commande exige que l'adresse vérifiée soit fournie deux fois :

```powershell
$secure = Read-Host 'Clé de récupération depuis le gestionnaire de secrets' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:ADMIN_RECOVERY_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
try {
  npm run recover:admin -- --email "compte@example.com" --confirm-email "compte@example.com"
} finally {
  Remove-Item Env:ADMIN_RECOVERY_TOKEN -ErrorAction SilentlyContinue
}
```

Le script redemande la clé sans l'afficher et compare les deux saisies. Il prend un verrou MySQL pour sérialiser les tentatives et utilise une transaction. En cas d'erreur pendant la transaction, il tente un rollback; si le rollback échoue, la connexion est détruite et l'erreur est signalée. Le message de réussite n'affiche que l'identifiant interne, ni l'adresse e-mail ni le hash.

La vérification de l'identité humaine et la protection de la clé restent des contrôles organisationnels : le script ne peut pas authentifier à lui seul la personne derrière un terminal local. Restreindre l'accès au poste, aux identifiants MySQL et au secret de récupération; sans ces garanties, ne pas lancer la procédure.

Après l'opération autorisée, vérifier qu'un seul compte a le rôle `admin` :

```sql
SELECT COUNT(*) AS admin_count FROM `USER` WHERE LOWER(role) = 'admin';
```

Le résultat doit être `1`. Le titulaire peut ensuite se connecter normalement via `POST /api/auth/login` avec son adresse e-mail et son mot de passe existant. Cette procédure ne permet pas de récupérer un mot de passe oublié.

Le corps de `POST /api/users` contient `first_name`, `last_name`, `email`, `password`, `role` et `status`. L'API hache le mot de passe avec `bcryptjs` avant stockage; il doit contenir au moins 8 caractères et au maximum 72 octets UTF-8. Les réponses publiques n'incluent pas `password_hash`; le client ne doit jamais envoyer ce champ.

## Règles des emprunts

La date d'emprunt est attribuée par MySQL avec `CURRENT_DATE` et l'échéance est calculée 14 jours plus tard. Les dates envoyées par le client sont refusées. Un membre inactif ne peut pas emprunter. Un livre ne peut avoir qu'un emprunt non retourné à la fois; il peut être réemprunté après l'enregistrement du retour avec `PATCH /api/loans/{id}/return`. La suppression d'un emprunt est désactivée afin de préserver l'historique. L'utilisateur responsable est toujours celui du jeton authentifié et ne peut pas être remplacé par le client.

## Livres et emprunts

- `GET /api/books/search?q=...` recherche le terme dans le titre ou l'ISBN.
- `GET /api/books/available` retourne les livres sans emprunt en cours.
- `POST /api/books` et `PUT /api/books/{id}` exigent un `inventory_code` unique et non vide. Plusieurs exemplaires peuvent partager le même ISBN.
- `GET /api/loans/active` retourne les emprunts non retournés.
- `GET /api/loans/overdue` retourne les emprunts non retournés dont l'échéance est dépassée.
- Pour créer un emprunt, envoyer `status`, `id_member` et `id_book`; ne pas envoyer `loan_date`, `due_date` ou `return_date`.

Exemple de recherche : `GET /api/books/search?q=978...` ou `GET /api/books/search?q=Le%20titre`.

## Tests

Les tests d'intégration utilisent une base dédiée précréée, `library_manager_test`. Dans `.env`, conserver `DB_NAME=library_manager` pour l'application et définir `TEST_DB_NAME=library_manager_test`, comme dans `.env.example`. Le runner n'accepte que ce nom exact, se connecte directement à cette base, vérifie `DATABASE()` avant tout DDL, puis y réinitialise les tables depuis le MLD. `library_manager` et tout autre nom sont refusés. Le runner ne crée ni ne supprime la base elle-même.

Un administrateur MySQL doit créer une fois le schéma dédié et accorder au compte utilisé par les tests les privilèges nécessaires, limités à ce schéma. Dans l'exemple ci-dessous, `dev_user` est un nom de compte fictif : remplacez-le par la valeur de `DB_USER` réellement configurée dans `.env`. Le compte indiqué doit déjà exister; adaptez également `localhost` à l'hôte MySQL associé à ce compte. Par exemple, `.env.example` utilise `root`, alors la cible du `GRANT` doit correspondre au compte MySQL `root` réellement utilisé :

```sql
CREATE DATABASE IF NOT EXISTS `library_manager_test`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, INDEX, REFERENCES
ON `library_manager_test`.*
TO 'dev_user'@'localhost';
```

Cette base ne doit contenir que des données jetables de test. À chaque exécution de `npm test`, le runner exécute le MLD, qui supprime puis recrée les tables de cette base; ne lui confiez donc aucune donnée à conserver. Chaque suite supprime également ses fixtures dans un bloc `finally`; le nettoyage des emprunts est limité aux lignes créées par les tests. Les privilèges `CREATE` et `DROP` de l'exemple concernent uniquement les tables de `library_manager_test`; aucun privilège global (`ON *.*`) ni droit de créer/supprimer des bases n'est requis pour le compte des tests. `npm test` exécute d'abord les tests unitaires sans MySQL, puis les tests d'intégration sur `library_manager_test`.
