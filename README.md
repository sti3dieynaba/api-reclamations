# Dieynaba Ba – API REST de gestion des réclamations et incidents

Réalisé par **Dieynaba Ba**. Projet d'Architectures Orientées Services 1. Node.js, Express, PostgreSQL (`pg`), JWT, bcrypt, Swagger et Postman.

## Installation

Prérequis : Node.js 20 ou plus récent, PostgreSQL.

```
npm install
copy .env.example .env
```

Dans `.env`, renseigner `PGPASSWORD` (mot de passe PostgreSQL) et `JWT_SECRET` (la commande pour le générer est dans le fichier), puis :

```
npm run db:init
npm run db:seed
npm run dev
```

- API : http://localhost:3000/api
- Documentation Swagger : http://localhost:3000/api/docs

`npm run db:init -- --force` efface toutes les données et recrée les tables.

## Comptes de démonstration

Créés par `npm run db:seed`, à ne pas utiliser en production. Mot de passe commun : `Demo@2026`.

| Email | Rôle |
|---|---|
| admin@demo.test | ADMINISTRATEUR |
| superviseur@demo.test | SUPERVISEUR |
| technicien@demo.test, technicien2@demo.test | TECHNICIEN |
| utilisateur@demo.test | UTILISATEUR |

## Tests

API démarrée et données de démonstration chargées :

```
npm run test:postman
```

Dans l'application Postman : importer `postman/collection.json`, puis « Run collection ». Pour les deux requêtes d'envoi de fichier, sélectionner `postman/exemple.txt` et `postman/refuse.html`.

La connexion est bloquée après 20 échecs en 15 minutes ; redémarrer l'API remet le compteur à zéro.

## Structure

```
sql/schema.sql     tables, rôles et permissions
scripts/           création de la base, données de démonstration
src/routes         URL et droits d'accès
src/validators     contrôle des données reçues
src/controllers    lecture de la requête, envoi de la réponse
src/services       règles métier et requêtes SQL
src/middlewares    authentification, validation, fichiers, erreurs
src/docs           spécification OpenAPI
postman/           collection de tests
docs/              rapport et script de la vidéo
```
