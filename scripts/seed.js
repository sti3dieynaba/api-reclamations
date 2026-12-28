// Comptes et réclamation de démonstration (développement uniquement).
const { bcryptRounds } = require('../src/config/env');
const bcrypt = require('bcrypt');
const { pool, transaction } = require('../src/config/db');

const MOT_DE_PASSE = 'Demo@2026';
const COMPTES = [
  ['Admin', 'Awa', 'admin@demo.test', 'ADMINISTRATEUR'],
  ['Superviseur', 'Samuel', 'superviseur@demo.test', 'SUPERVISEUR'],
  ['Technicien', 'Thierry', 'technicien@demo.test', 'TECHNICIEN'],
  ['Technicienne', 'Tina', 'technicien2@demo.test', 'TECHNICIEN'],
  ['Utilisateur', 'Urbain', 'utilisateur@demo.test', 'UTILISATEUR'],
];

transaction(async (c) => {
  for (const [nom, prenom, email, role] of COMPTES) {
    // Une empreinte par compte : bcrypt tire un sel différent à chaque appel.
    const hash = await bcrypt.hash(MOT_DE_PASSE, bcryptRounds);
    await c.query(
      `INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role_id)
       SELECT $1, $2, $3, $4, id FROM roles WHERE nom = $5
       ON CONFLICT (email) DO NOTHING`,
      [nom, prenom, email, hash, role]);
  }
  const { rows } = await c.query('SELECT count(*)::int AS n FROM reclamations');
  if (rows[0].n === 0) {
    await c.query(
      `WITH r AS (
         INSERT INTO reclamations (titre, description, categorie, localisation, auteur_id)
         SELECT 'Wifi indisponible', 'Aucune connexion au wifi depuis ce matin.', 'RESEAU', 'Salle B12', id
         FROM utilisateurs WHERE email = 'utilisateur@demo.test' RETURNING id, auteur_id)
       INSERT INTO historique (reclamation_id, acteur_id, action, nouvelle_valeur)
       SELECT id, auteur_id, 'CREATION', 'OUVERTE' FROM r`);
  }
})
  .then(() => console.log(`Données de démonstration prêtes. Comptes : ${COMPTES.map((c) => c[2]).join(', ')}`))
  .catch((e) => { console.error('Échec :', e.message || e.code); process.exitCode = 1; })
  .finally(() => pool.end());
