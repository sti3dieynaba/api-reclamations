# Script de la vidéo de démonstration (environ 8 minutes)

**Avant d'enregistrer** : `npm run db:init -- --force` (efface la base de démonstration), `npm run db:seed`, `npm run dev`. Ouvrir Swagger (http://localhost:3000/api/docs), Postman et VS Code. Fermer le fichier `.env`. Pour filmer l'écran sous Windows : Outil Capture d'écran (Win + Maj + R).

| Durée | À l'écran | À dire |
|---|---|---|
| 0:00 – 0:40 | Page de garde du rapport | Se présenter, rappeler le besoin : signaler un problème et suivre son traitement. |
| 0:40 – 1:40 | VS Code : dossier `src` | Suivre une requête : route, validation, contrôleur, service, PostgreSQL. |
| 1:40 – 2:20 | `sql/schema.sql` | Présenter les tables et le lien entre rôles et permissions. |
| 2:20 – 3:10 | Swagger : `POST /auth/connexion` avec utilisateur@demo.test, puis Authorize | Le mot de passe est comparé avec bcrypt ; l'API renvoie un jeton JWT signé. |
| 3:10 – 4:00 | `POST /reclamations`, puis ajout d'une pièce jointe | Statut OUVERTE et référence générée. Noter l'id de la réclamation. |
| 4:00 – 4:50 | Connexion superviseur : `GET /techniciens`, `PATCH …/priorite`, `POST …/affectation` | Le superviseur choisit le technicien le moins chargé. |
| 4:50 – 5:50 | Connexion technicien : statut EN_COURS, commentaire, note interne, statut RESOLUE | Montrer qu'un passage direct à CLOTUREE est refusé (409). |
| 5:50 – 6:30 | Connexion utilisateur : notifications, commentaires, statut CLOTUREE | La note interne n'apparaît pas. L'auteur valide la résolution. |
| 6:30 – 7:10 | Connexion superviseur : `GET …/historique`, `GET /statistiques`, `GET /statistiques/techniciens` | Chaque action est tracée ; les indicateurs sont calculés en SQL. |
| 7:10 – 7:50 | Postman : Run collection | Les cas normaux et les refus (400, 401, 403, 404, 409, 415) sont vérifiés. |
| 7:50 – 8:10 | Dépôt Git | Conclure avec une limite et une amélioration possible. |

## Questions probables de l'enseignant

- **Pourquoi JWT ?** Le serveur ne garde pas de session : le client présente un jeton signé à chaque requête.
- **Un jeton reste-t-il valable si le compte est désactivé ?** Non, le compte est relu en base à chaque requête.
- **Différence entre 401 et 403 ?** 401 : l'API ne sait pas qui vous êtes. 403 : elle le sait, mais vous n'avez pas le droit.
- **Pourquoi 404 pour la réclamation d'un autre ?** Pour ne pas révéler qu'elle existe.
- **Comment éviter l'injection SQL ?** Les valeurs passent par des paramètres (`$1`, `$2`), jamais dans le texte de la requête.
- **Si deux techniciens prennent la même réclamation ?** `SELECT … FOR UPDATE` verrouille la ligne : un seul réussit, l'autre reçoit 409.
